using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using StockBloxFruit.Api.Data;
using StockBloxFruit.Api.Data.Entities;
using StockBloxFruit.Api.Models;
using StockBloxFruit.Api.Providers;
using StockBloxFruit.Api.Services;
using StockBloxFruit.Api.Workers;

var builder = WebApplication.CreateBuilder(args);

// Support cloud platforms (e.g. Render) that inject PORT without ASPNETCORE_URLS
var portEnv = Environment.GetEnvironmentVariable("PORT");
if (!string.IsNullOrWhiteSpace(portEnv) &&
    string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("ASPNETCORE_URLS")))
{
    builder.WebHost.UseUrls($"http://0.0.0.0:{portEnv.Trim()}");
}

var dbConfig = DatabaseConfig.Resolve(builder.Configuration);

builder.Services.AddDbContext<AppDbContext>(options =>
{
    if (dbConfig.IsPostgreSql)
    {
        options.UseNpgsql(dbConfig.ConnectionString, npgsql =>
            npgsql.EnableRetryOnFailure(
                maxRetryCount: 3,
                maxRetryDelay: TimeSpan.FromSeconds(5),
                errorCodesToAdd: null));
    }
    else
    {
        options.UseSqlite(dbConfig.ConnectionString);
    }
});

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin()
              .AllowAnyHeader()
              .AllowAnyMethod());
});

// Stock Source Providers (Provider Pattern with explicit timeouts & decompression)
builder.Services.AddHttpClient<FruityBloxStockProvider>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(15);
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler
{
    AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate | DecompressionMethods.Brotli
});

builder.Services.AddHttpClient<GamersbergStockProvider>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(15);
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler
{
    AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate | DecompressionMethods.Brotli
});

builder.Services.AddHttpClient<FandomWikiStockProvider>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(15);
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler
{
    AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate | DecompressionMethods.Brotli
});

builder.Services.AddTransient<IStockSourceProvider>(sp => sp.GetRequiredService<FruityBloxStockProvider>());
builder.Services.AddTransient<IStockSourceProvider>(sp => sp.GetRequiredService<GamersbergStockProvider>());
builder.Services.AddTransient<IStockSourceProvider>(sp => sp.GetRequiredService<FandomWikiStockProvider>());
builder.Services.AddTransient<StockProviderOrchestrator>();

// Push Notification Sender (Expo Push Service)
builder.Services.AddHttpClient<IPushNotificationSender, ExpoPushNotificationSender>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(15);
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler
{
    AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate
});

// Diff Engine, In-Memory Cache (prevents unnecessary Neon Postgres wakeups), & Polling Worker
builder.Services.AddSingleton<StockRuntimeCache>();
builder.Services.AddScoped<StockSyncService>();
builder.Services.AddHostedService<StockPollingWorker>();

var app = builder.Build();

// Ensure database & tables exist (enable WAL mode when running on SQLite) and hydrate in-memory cache once
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var startupLogger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("Startup");
    startupLogger.LogInformation("Initializing database using provider '{Provider}'.", dbConfig.ProviderName);

    await db.Database.EnsureCreatedAsync();
    if (!dbConfig.IsPostgreSql)
    {
        await db.Database.ExecuteSqlRawAsync("PRAGMA journal_mode=WAL;");
    }

    var syncService = scope.ServiceProvider.GetRequiredService<StockSyncService>();
    await syncService.HydrateCacheFromDbAsync();
}

app.UseCors();

var jsonOptions = new JsonSerializerOptions
{
    PropertyNamingPolicy = JsonNamingPolicy.CamelCase
};

// Lightweight health check: reads in-memory cache by default so cron-job.org keeps Render awake without waking Neon
app.MapGet("/health", async (bool? checkDb, StockRuntimeCache cache, IServiceProvider sp, CancellationToken ct) =>
{
    if (checkDb == true)
    {
        var db = sp.GetRequiredService<AppDbContext>();
        var liveSnapshots = await db.StockSnapshots.CountAsync(ct);
        var liveDevices = await db.DeviceSubscriptions.CountAsync(d => d.IsActive, ct);
        var liveLogs = await db.NotificationLogs.CountAsync(ct);
        cache.UpdateCounts(liveSnapshots, liveDevices, liveLogs);
    }

    var (snapshotCount, activeDevices, notificationLogCount) = cache.GetCounts();
    return Results.Ok(new
    {
        status = "ok",
        databaseProvider = dbConfig.ProviderName,
        utcNow = DateTime.UtcNow,
        snapshotCount,
        activeDevices,
        notificationLogCount
    });
});

// 1. GET /api/v1/stock/latest
app.MapGet("/api/v1/stock/latest", async (StockSyncService syncService, CancellationToken ct) =>
{
    var latest = await syncService.GetLatestStockAsync(ct);
    return Results.Ok(latest);
});

// 1b. GET /api/v1/stock/history?type=normal|mirage|all&limit=10
app.MapGet("/api/v1/stock/history", async (
    string? type,
    int? limit,
    StockSyncService syncService,
    CancellationToken ct) =>
{
    var normalizedType = string.IsNullOrWhiteSpace(type)
        ? StockTypes.Normal
        : type.Trim().ToLowerInvariant();

    if (normalizedType is not (StockTypes.Normal or StockTypes.Mirage or "all"))
    {
        return Results.BadRequest(new { error = "Invalid type. Allowed values: normal, mirage, all." });
    }

    var history = await syncService.GetStockHistoryAsync(normalizedType, limit ?? 10, ct);
    return Results.Ok(history);
});

// 2. GET /api/v1/fruits
app.MapGet("/api/v1/fruits", (string? rarity, string? search) =>
{
    IEnumerable<FruitCatalogItem> query = FruitCatalog.All;

    if (!string.IsNullOrWhiteSpace(rarity))
    {
        query = query.Where(f => f.Rarity.Equals(rarity.Trim(), StringComparison.OrdinalIgnoreCase));
    }

    if (!string.IsNullOrWhiteSpace(search))
    {
        var term = search.Trim();
        query = query.Where(f =>
            f.Name.Contains(term, StringComparison.OrdinalIgnoreCase) ||
            f.Id.Contains(term, StringComparison.OrdinalIgnoreCase));
    }

    var results = query.ToList();
    return Results.Ok(new
    {
        count = results.Count,
        fruits = results
    });
});

// 3. POST /api/v1/devices/subscribe
app.MapPost("/api/v1/devices/subscribe", async (
    DeviceSubscribeRequest request,
    AppDbContext db,
    StockRuntimeCache cache,
    CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(request.ExpoPushToken))
    {
        return Results.BadRequest(new { error = "expoPushToken is required." });
    }

    var token = request.ExpoPushToken.Trim();
    var normalizedWatchlist = (request.Watchlist ?? [])
        .Where(item => !string.IsNullOrWhiteSpace(item))
        .Select(item => FruitCatalog.TryResolve(item, out var fruit)
            ? fruit.Id
            : FruitCatalog.NormalizeId(item))
        .Distinct(StringComparer.OrdinalIgnoreCase)
        .OrderBy(id => id, StringComparer.OrdinalIgnoreCase)
        .ToList();

    var nowUtc = DateTime.UtcNow;
    var existing = await db.DeviceSubscriptions
        .FirstOrDefaultAsync(d => d.ExpoPushToken == token, ct);

    if (existing is null)
    {
        existing = new DeviceSubscription
        {
            ExpoPushToken = token,
            WatchlistJson = JsonSerializer.Serialize(normalizedWatchlist, jsonOptions),
            NotifyNormal = request.NotifyNormal,
            NotifyMirage = request.NotifyMirage,
            IsActive = request.IsActive,
            UpdatedAtUtc = nowUtc
        };
        db.DeviceSubscriptions.Add(existing);
    }
    else
    {
        existing.WatchlistJson = JsonSerializer.Serialize(normalizedWatchlist, jsonOptions);
        existing.NotifyNormal = request.NotifyNormal;
        existing.NotifyMirage = request.NotifyMirage;
        existing.IsActive = request.IsActive;
        existing.UpdatedAtUtc = nowUtc;
    }

    await db.SaveChangesAsync(ct);
    var activeDevicesCount = await db.DeviceSubscriptions.CountAsync(d => d.IsActive, ct);
    cache.UpdateCounts(activeDevices: activeDevicesCount);

    return Results.Ok(new DeviceSubscribeResponse(
        Id: existing.Id,
        ExpoPushToken: existing.ExpoPushToken,
        Watchlist: normalizedWatchlist,
        NotifyNormal: existing.NotifyNormal,
        NotifyMirage: existing.NotifyMirage,
        IsActive: existing.IsActive,
        UpdatedAtUtc: existing.UpdatedAtUtc));
});

// 4. POST /api/v1/admin/test-push
app.MapPost("/api/v1/admin/test-push", async (
    AdminTestPushRequest request,
    AppDbContext db,
    IPushNotificationSender pushSender,
    StockRuntimeCache cache,
    CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(request.ExpoPushToken))
    {
        return Results.BadRequest(new { error = "expoPushToken is required." });
    }

    var token = request.ExpoPushToken.Trim();
    var rawFruit = string.IsNullOrWhiteSpace(request.FruitName) ? "Kitsune" : request.FruitName.Trim();
    var fruitName = FruitCatalog.TryResolve(rawFruit, out var catalogFruit) ? catalogFruit.Name : rawFruit;
    var stockType = string.Equals(request.StockType, StockTypes.Normal, StringComparison.OrdinalIgnoreCase)
        ? StockTypes.Normal
        : StockTypes.Mirage;

    var stockLabel = stockType == StockTypes.Mirage ? "Mirage Stock" : "Normal Stock";
    var title = string.IsNullOrWhiteSpace(request.Title)
        ? $"[TEST] {stockLabel}: {fruitName}"
        : request.Title.Trim();
    var body = string.IsNullOrWhiteSpace(request.Body)
        ? $"{fruitName} vừa lên kệ {stockLabel}! (Thông báo kiểm thử)"
        : request.Body.Trim();

    var message = new PushMessage(
        To: token,
        Title: title,
        Body: body,
        Sound: "default",
        Priority: "high",
        ChannelId: "stock-alerts",
        Data: new
        {
            isTest = true,
            stockType,
            fruits = new[] { fruitName },
            sentAtUtc = DateTime.UtcNow
        });

    var deliveryResults = await pushSender.SendBatchAsync([message], ct);
    var delivery = deliveryResults[0];

    var device = await db.DeviceSubscriptions
        .AsNoTracking()
        .FirstOrDefaultAsync(d => d.ExpoPushToken == token, ct);

    db.NotificationLogs.Add(new NotificationLog
    {
        SnapshotId = null,
        DeviceId = device?.Id,
        MatchedFruitsJson = JsonSerializer.Serialize(new[] { fruitName }, jsonOptions),
        SentAtUtc = DateTime.UtcNow,
        Status = $"test:{delivery.Status}"
    });
    await db.SaveChangesAsync(ct);
    cache.AdjustCounts(notificationLogDelta: 1);

    return Results.Ok(new
    {
        simulatedFruit = fruitName,
        stockType,
        delivery
    });
});

// 5. GET /api/v1/admin/notification-logs?limit=20
app.MapGet("/api/v1/admin/notification-logs", async (
    int? limit,
    AppDbContext db,
    CancellationToken ct) =>
{
    var clampedLimit = Math.Clamp(limit ?? 20, 1, 100);

    var rawLogs = await db.NotificationLogs
        .AsNoTracking()
        .Include(l => l.Snapshot)
        .Include(l => l.Device)
        .OrderByDescending(l => l.SentAtUtc)
        .ThenByDescending(l => l.Id)
        .Take(clampedLimit)
        .ToListAsync(ct);

    var logs = rawLogs.Select(l =>
    {
        List<string> matchedFruits;
        try
        {
            matchedFruits = JsonSerializer.Deserialize<List<string>>(l.MatchedFruitsJson, jsonOptions) ?? [];
        }
        catch (JsonException)
        {
            matchedFruits = [];
        }

        var token = l.Device?.ExpoPushToken;
        var maskedToken = string.IsNullOrWhiteSpace(token)
            ? null
            : token.Length <= 24
                ? token
                : $"{token[..18]}...{token[^6..]}";

        return new
        {
            id = l.Id,
            snapshotId = l.SnapshotId,
            stockType = l.Snapshot?.StockType ?? (l.Status.StartsWith("test:", StringComparison.OrdinalIgnoreCase) ? "test" : null),
            deviceId = l.DeviceId,
            maskedToken,
            matchedFruits,
            sentAtUtc = DateTime.SpecifyKind(l.SentAtUtc, DateTimeKind.Utc),
            status = l.Status
        };
    }).ToList();

    return Results.Ok(new
    {
        limit = clampedLimit,
        count = logs.Count,
        logs
    });
});

// 6. POST /api/v1/admin/cleanup
app.MapPost("/api/v1/admin/cleanup", async (StockSyncService syncService, CancellationToken ct) =>
{
    var (deletedSnapshots, deletedLogs) = await syncService.CleanupAllOldDataAsync(ct);
    return Results.Ok(new
    {
        deletedSnapshots,
        deletedLogs,
        cleanedAtUtc = DateTime.UtcNow
    });
});

app.Run();
