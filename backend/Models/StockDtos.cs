namespace StockBloxFruit.Api.Models;

public static class StockTypes
{
    public const string Normal = "normal";
    public const string Mirage = "mirage";
}

public sealed record FruitCatalogItem(
    string Id,
    string Name,
    string Rarity,
    string Type,
    long? BeliPrice,
    int? RobuxPrice);

public sealed record StockFruitItem(
    string Id,
    string Name,
    string Rarity,
    string Type,
    long? BeliPrice,
    int? RobuxPrice);

public sealed record StockFetchResult(
    string SourceName,
    IReadOnlyList<string> NormalFruitNames,
    IReadOnlyList<string> MirageFruitNames,
    DateTime NextNormalResetUtc,
    DateTime NextMirageResetUtc,
    DateTime FetchedAtUtc,
    string? Note = null);

public sealed record StockSectionDto(
    string StockType,
    IReadOnlyList<StockFruitItem> Items,
    string? SnapshotHash,
    string? SourceName,
    DateTime? FetchedAtUtc,
    DateTime NextResetUtc,
    bool Available);

public sealed record LatestStockResponse(
    StockSectionDto Normal,
    StockSectionDto Mirage,
    string SourceName,
    DateTime FetchedAtUtc,
    DateTime NextResetUtc);

public sealed record StockHistoryEntryDto(
    int Id,
    string StockType,
    IReadOnlyList<StockFruitItem> Items,
    string SourceName,
    DateTime FetchedAtUtc,
    string SnapshotHash);

public sealed record StockHistoryResponse(
    string Type,
    int Limit,
    int Count,
    IReadOnlyList<StockHistoryEntryDto> History);

public sealed record DeviceSubscribeRequest(
    string ExpoPushToken,
    IReadOnlyList<string>? Watchlist,
    bool NotifyNormal = true,
    bool NotifyMirage = true,
    bool IsActive = true);

public sealed record DeviceSubscribeResponse(
    int Id,
    string ExpoPushToken,
    IReadOnlyList<string> Watchlist,
    bool NotifyNormal,
    bool NotifyMirage,
    bool IsActive,
    DateTime UpdatedAtUtc);

public sealed record AdminTestPushRequest(
    string ExpoPushToken,
    string? FruitName = "Kitsune",
    string? StockType = StockTypes.Mirage,
    string? Title = null,
    string? Body = null);

public sealed record PushMessage(
    string To,
    string Title,
    string Body,
    string Sound = "default",
    string Priority = "high",
    string ChannelId = "stock-alerts",
    object? Data = null);

public sealed record PushDeliveryResult(
    string Token,
    bool Success,
    string Status,
    string? TicketId = null,
    string? ErrorMessage = null);
