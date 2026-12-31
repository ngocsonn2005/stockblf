using StockBloxFruit.Api.Models;

namespace StockBloxFruit.Api.Providers;

public sealed class StockProviderOrchestrator(
    IEnumerable<IStockSourceProvider> providers,
    ILogger<StockProviderOrchestrator> logger)
{
    private readonly IReadOnlyList<IStockSourceProvider> _orderedProviders =
        providers.OrderBy(p => p.Priority).ToList();

    public async Task<StockFetchResult> FetchLatestWithFallbackAsync(CancellationToken ct = default)
    {
        var errors = new List<string>();

        foreach (var provider in _orderedProviders)
        {
            try
            {
                logger.LogInformation(
                    "Fetching Blox Fruits stock from provider '{Source}' (priority {Priority})...",
                    provider.SourceName,
                    provider.Priority);

                var result = await provider.FetchAsync(ct);
                if (result.NormalFruitNames.Count > 0 || result.MirageFruitNames.Count > 0)
                {
                    return result;
                }

                var msg = $"Provider '{provider.SourceName}' returned no fruits.";
                logger.LogWarning(msg);
                errors.Add(msg);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex)
            {
                var msg = $"Provider '{provider.SourceName}' failed: {ex.Message}";
                logger.LogWarning(ex, "Provider '{Source}' failed; falling back to next provider if available.", provider.SourceName);
                errors.Add(msg);
            }
        }

        throw new InvalidOperationException(
            $"All stock source providers failed: {string.Join(" | ", errors)}");
    }
}
