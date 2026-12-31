using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using StockBloxFruit.Api.Data;
using StockBloxFruit.Api.Data.Entities;
using StockBloxFruit.Api.Models;
using StockBloxFruit.Api.Providers;

namespace StockBloxFruit.Api.Services;

public sealed class StockSyncService(
    AppDbContext db,
    StockProviderOrchestrator orchestrator,
    IPushNotificationSender pushSender,
    ILogger<StockSyncService> logger)
{
    private static readonly SemaphoreSlim SyncLock = new(1, 1);

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    public async Task SyncOnceAsync(CancellationToken ct = default)
    {
        await SyncLock.WaitAsync(ct);
        try
        {
            await SyncCoreAsync(ct);
        }
        finally
        {
            SyncLock.Release();
        }
    }

    private async Task SyncCoreAsync(CancellationToken ct)
    {
        var fetched = await orchestrator.FetchLatestWithFallbackAsync(ct);

        await ProcessStockTypeAsync(
            StockTypes.Normal,
            fetched.NormalFruitNames,
            fetched.SourceName,
            fetched.NextNormalResetUtc,
            fetched.FetchedAtUtc,
            ct);

        await ProcessStockTypeAsync(
            StockTypes.Mirage,
            fetched.MirageFruitNames,
            fetched.SourceName,
            fetched.NextMirageResetUtc,
            fetched.FetchedAtUtc,
            ct);
    }

    public async Task<LatestStockResponse> GetLatestStockAsync(CancellationToken ct = default)
    {
        var (normalSnapshot, mirageSnapshot) = await LoadLatestSnapshotsAsync(ct);

        if (normalSnapshot is null && mirageSnapshot is null)
        {
            await SyncLock.WaitAsync(ct);
            try
            {
                (normalSnapshot, mirageSnapshot) = await LoadLatestSnapshotsAsync(ct);
                if (normalSnapshot is null && mirageSnapshot is null)
                {
                    await SyncCoreAsync(ct);
                    (normalSnapshot, mirageSnapshot) = await LoadLatestSnapshotsAsync(ct);
                }
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "On-demand initial stock sync failed.");
            }
            finally
            {
                SyncLock.Release();
            }
        }

        var nowUtc = DateTime.UtcNow;
        var normalSection = MapSection(StockTypes.Normal, normalSnapshot, FruitCatalog.ComputeNextResetUtc(nowUtc, 4));
        var mirageSection = MapSection(StockTypes.Mirage, mirageSnapshot, FruitCatalog.ComputeNextResetUtc(nowUtc, 2));

        var sourceName = normalSnapshot?.SourceName
                         ?? mirageSnapshot?.SourceName
                         ?? "unavailable";

        var fetchedAtUtc = new[] { normalSnapshot?.FetchedAtUtc, mirageSnapshot?.FetchedAtUtc }
            .Where(d => d.HasValue)
            .Select(d => d!.Value)
            .DefaultIfEmpty(nowUtc)
            .Max();

        var nextResetUtc = normalSection.NextResetUtc <= mirageSection.NextResetUtc
            ? normalSection.NextResetUtc
            : mirageSection.NextResetUtc;

        return new LatestStockResponse(
            Normal: normalSection,
            Mirage: mirageSection,
            SourceName: sourceName,
            FetchedAtUtc: DateTime.SpecifyKind(fetchedAtUtc, DateTimeKind.Utc),
            NextResetUtc: DateTime.SpecifyKind(nextResetUtc, DateTimeKind.Utc));
    }

    public async Task<StockHistoryResponse> GetStockHistoryAsync(
        string type,
        int limit,
        CancellationToken ct = default)
    {
        var clampedLimit = Math.Clamp(limit, 1, 50);
        var normalizedType = string.IsNullOrWhiteSpace(type)
            ? StockTypes.Normal
            : type.Trim().ToLowerInvariant();

        var query = db.StockSnapshots.AsNoTracking();
        if (normalizedType != "all")
        {
            query = query.Where(s => s.StockType == normalizedType);
        }

        var snapshots = await query
            .OrderByDescending(s => s.FetchedAtUtc)
            .ThenByDescending(s => s.Id)
            .Take(clampedLimit)
            .ToListAsync(ct);

        var history = snapshots
            .Select(s => new StockHistoryEntryDto(
                Id: s.Id,
                StockType: s.StockType,
                Items: DeserializeStockItems(s.ItemsJson),
                SourceName: s.SourceName,
                FetchedAtUtc: DateTime.SpecifyKind(s.FetchedAtUtc, DateTimeKind.Utc),
                SnapshotHash: s.SnapshotHash))
            .ToList();

        return new StockHistoryResponse(
            Type: normalizedType,
            Limit: clampedLimit,
            Count: history.Count,
            History: history);
    }

    private async Task<(StockSnapshot? Normal, StockSnapshot? Mirage)> LoadLatestSnapshotsAsync(CancellationToken ct)
    {
        var normalSnapshot = await db.StockSnapshots
            .AsNoTracking()
            .Where(s => s.StockType == StockTypes.Normal)
            .OrderByDescending(s => s.Id)
            .FirstOrDefaultAsync(ct);

        var mirageSnapshot = await db.StockSnapshots
            .AsNoTracking()
            .Where(s => s.StockType == StockTypes.Mirage)
            .OrderByDescending(s => s.Id)
            .FirstOrDefaultAsync(ct);

        return (normalSnapshot, mirageSnapshot);
    }

    private async Task ProcessStockTypeAsync(
        string stockType,
        IReadOnlyList<string> rawFruitNames,
        string sourceName,
        DateTime nextResetUtc,
        DateTime fetchedAtUtc,
        CancellationToken ct)
    {
        if (rawFruitNames.Count == 0)
        {
            logger.LogDebug("Skipping {StockType} stock update because provider '{Source}' returned 0 items.", stockType, sourceName);
            return;
        }

        var items = rawFruitNames
            .Select(FruitCatalog.ToStockItem)
            .DistinctBy(i => i.Id, StringComparer.OrdinalIgnoreCase)
            .ToList();

        var snapshotHash = SnapshotHasher.ComputeHash(items.Select(i => i.Id));

        var latest = await db.StockSnapshots
            .AsNoTracking()
            .Where(s => s.StockType == stockType)
            .OrderByDescending(s => s.Id)
            .FirstOrDefaultAsync(ct);

        if (latest is not null && string.Equals(latest.SnapshotHash, snapshotHash, StringComparison.OrdinalIgnoreCase))
        {
            logger.LogInformation(
                "No change for {StockType} stock (hash={Hash}, source={Source}).",
                stockType,
                snapshotHash[..12],
                sourceName);
            return;
        }

        var snapshot = new StockSnapshot
        {
            StockType = stockType,
            ItemsJson = JsonSerializer.Serialize(items, JsonOptions),
            SnapshotHash = snapshotHash,
            SourceName = sourceName,
            NextResetUtc = DateTime.SpecifyKind(nextResetUtc, DateTimeKind.Utc),
            FetchedAtUtc = DateTime.SpecifyKind(fetchedAtUtc, DateTimeKind.Utc)
        };

        db.StockSnapshots.Add(snapshot);
        await db.SaveChangesAsync(ct);

        logger.LogInformation(
            "Saved new {StockType} stock snapshot #{SnapshotId} from '{Source}' with {Count} fruits: [{Fruits}] (hash={Hash}).",
            stockType,
            snapshot.Id,
            sourceName,
            items.Count,
            string.Join(", ", items.Select(i => i.Name)),
            snapshotHash[..12]);

        await NotifyMatchedDevicesAsync(snapshot, items, ct);
    }

    private async Task NotifyMatchedDevicesAsync(
        StockSnapshot snapshot,
        IReadOnlyList<StockFruitItem> stockItems,
        CancellationToken ct)
    {
        var stockById = stockItems.ToDictionary(i => i.Id, i => i.Name, StringComparer.OrdinalIgnoreCase);

        var candidateDevices = await db.DeviceSubscriptions
            .Where(d => d.IsActive &&
                        (snapshot.StockType == StockTypes.Normal ? d.NotifyNormal : d.NotifyMirage))
            .ToListAsync(ct);

        if (candidateDevices.Count == 0)
        {
            return;
        }

        var pendingDispatches = new List<(DeviceSubscription Device, List<string> MatchedFruits, PushMessage Message)>();
        var isMirage = snapshot.StockType == StockTypes.Mirage;
        var stockLabel = isMirage ? "Mirage Stock" : "Normal Stock";

        foreach (var device in candidateDevices)
        {
            var watchlist = DeserializeStringList(device.WatchlistJson);
            if (watchlist.Count == 0)
            {
                continue;
            }

            var matched = watchlist
                .Select(FruitCatalog.NormalizeId)
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .Where(id => stockById.ContainsKey(id))
                .Select(id => stockById[id])
                .ToList();

            if (matched.Count == 0)
            {
                continue;
            }

            var title = isMirage
                ? $"Mirage Stock Alert: {string.Join(", ", matched)}"
                : $"Normal Stock Alert: {string.Join(", ", matched)}";

            var body = $"{string.Join(", ", matched)} is now available in {stockLabel}!";

            var message = new PushMessage(
                To: device.ExpoPushToken,
                Title: title,
                Body: body,
                Sound: "default",
                Priority: "high",
                ChannelId: "stock-alerts",
                Data: new
                {
                    stockType = snapshot.StockType,
                    snapshotId = snapshot.Id,
                    fruits = matched,
                    nextResetUtc = snapshot.NextResetUtc
                });

            pendingDispatches.Add((device, matched, message));
        }

        if (pendingDispatches.Count == 0)
        {
            return;
        }

        var deliveryResults = await pushSender.SendBatchAsync(
            pendingDispatches.Select(p => p.Message).ToList(),
            ct);

        var sentAtUtc = DateTime.UtcNow;
        for (var i = 0; i < pendingDispatches.Count; i++)
        {
            var (device, matched, _) = pendingDispatches[i];
            var result = i < deliveryResults.Count
                ? deliveryResults[i]
                : new PushDeliveryResult(device.ExpoPushToken, false, "unknown");

            db.NotificationLogs.Add(new NotificationLog
            {
                SnapshotId = snapshot.Id,
                DeviceId = device.Id,
                MatchedFruitsJson = JsonSerializer.Serialize(matched, JsonOptions),
                SentAtUtc = sentAtUtc,
                Status = result.Status
            });
        }

        await db.SaveChangesAsync(ct);

        logger.LogInformation(
            "Sent {SentCount}/{TotalCount} push notifications for {StockType} snapshot #{SnapshotId}.",
            deliveryResults.Count(r => r.Success),
            pendingDispatches.Count,
            snapshot.StockType,
            snapshot.Id);
    }

    private static StockSectionDto MapSection(string stockType, StockSnapshot? snapshot, DateTime fallbackNextResetUtc)
    {
        if (snapshot is null)
        {
            return new StockSectionDto(
                StockType: stockType,
                Items: [],
                SnapshotHash: null,
                SourceName: null,
                FetchedAtUtc: null,
                NextResetUtc: fallbackNextResetUtc,
                Available: false);
        }

        var items = DeserializeStockItems(snapshot.ItemsJson);
        var nextReset = snapshot.NextResetUtc > DateTime.UtcNow
            ? DateTime.SpecifyKind(snapshot.NextResetUtc, DateTimeKind.Utc)
            : fallbackNextResetUtc;

        return new StockSectionDto(
            StockType: stockType,
            Items: items,
            SnapshotHash: snapshot.SnapshotHash,
            SourceName: snapshot.SourceName,
            FetchedAtUtc: DateTime.SpecifyKind(snapshot.FetchedAtUtc, DateTimeKind.Utc),
            NextResetUtc: nextReset,
            Available: items.Count > 0);
    }

    private static List<StockFruitItem> DeserializeStockItems(string json)
    {
        try
        {
            return JsonSerializer.Deserialize<List<StockFruitItem>>(json, JsonOptions) ?? [];
        }
        catch (JsonException)
        {
            return [];
        }
    }

    private static List<string> DeserializeStringList(string json)
    {
        try
        {
            return JsonSerializer.Deserialize<List<string>>(json, JsonOptions) ?? [];
        }
        catch (JsonException)
        {
            return [];
        }
    }
}
