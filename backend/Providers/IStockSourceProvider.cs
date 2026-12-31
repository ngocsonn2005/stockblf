using StockBloxFruit.Api.Models;

namespace StockBloxFruit.Api.Providers;

public interface IStockSourceProvider
{
    string SourceName { get; }
    int Priority { get; }
    Task<StockFetchResult> FetchAsync(CancellationToken ct = default);
}
