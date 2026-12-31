using System.Text.Json;
using System.Text.RegularExpressions;
using StockBloxFruit.Api.Models;
using StockBloxFruit.Api.Services;

namespace StockBloxFruit.Api.Providers;

public sealed partial class GamersbergStockProvider(
    HttpClient httpClient,
    ILogger<GamersbergStockProvider> logger) : IStockSourceProvider
{
    private const string StockUrl = "https://www.gamersberg.com/blox-fruits/stock";
    private const string UserAgent = "BloxFruitStockTracker/1.0 (+https://github.com/local/stock-blox-fruit; ASP.NET Core 9)";

    public string SourceName => "gamersberg";
    public int Priority => 2;

    public async Task<StockFetchResult> FetchAsync(CancellationToken ct = default)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, StockUrl);
        request.Headers.TryAddWithoutValidation("User-Agent", UserAgent);
        request.Headers.TryAddWithoutValidation("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8");

        using var response = await httpClient.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct);
        if (!response.IsSuccessStatusCode)
        {
            throw new HttpRequestException(
                $"Gamersberg returned HTTP {(int)response.StatusCode} ({response.ReasonPhrase}).",
                null,
                response.StatusCode);
        }

        var html = await response.Content.ReadAsStringAsync(ct);
        if (string.IsNullOrWhiteSpace(html))
        {
            throw new InvalidOperationException("Gamersberg returned an empty response body.");
        }

        var normal = ExtractFromEmbeddedArray(html, NormalStockArrayRegex());
        var mirage = ExtractFromEmbeddedArray(html, MirageStockArrayRegex());

        // Fallback to <noscript> summary text if embedded JSON format changes
        if (normal.Count == 0)
        {
            normal = ExtractFromNoscriptSummary(html, NormalSummaryRegex());
        }

        if (mirage.Count == 0)
        {
            mirage = ExtractFromNoscriptSummary(html, MirageSummaryRegex());
        }

        if (normal.Count == 0 && mirage.Count == 0)
        {
            throw new InvalidOperationException("Could not parse Normal or Mirage stock from Gamersberg page.");
        }

        var nowUtc = DateTime.UtcNow;
        logger.LogInformation(
            "Gamersberg parsed {NormalCount} normal fruits and {MirageCount} mirage fruits.",
            normal.Count,
            mirage.Count);

        return new StockFetchResult(
            SourceName: SourceName,
            NormalFruitNames: normal,
            MirageFruitNames: mirage,
            NextNormalResetUtc: FruitCatalog.ComputeNextResetUtc(nowUtc, 4),
            NextMirageResetUtc: FruitCatalog.ComputeNextResetUtc(nowUtc, 2),
            FetchedAtUtc: nowUtc);
    }

    private static List<string> ExtractFromEmbeddedArray(string html, Regex pattern)
    {
        var match = pattern.Match(html);
        if (!match.Success)
        {
            return [];
        }

        var rawArray = match.Groups[1].Value.Replace("\\\"", "\"");
        var jsonArray = $"[{rawArray}]";

        try
        {
            using var doc = JsonDocument.Parse(jsonArray);
            if (doc.RootElement.ValueKind != JsonValueKind.Array)
            {
                return [];
            }

            var results = new List<string>();
            foreach (var item in doc.RootElement.EnumerateArray())
            {
                if (item.ValueKind != JsonValueKind.Object)
                {
                    continue;
                }

                if (item.TryGetProperty("onSale", out var onSaleEl) &&
                    onSaleEl.ValueKind == JsonValueKind.False)
                {
                    continue;
                }

                if (!item.TryGetProperty("name", out var nameEl) || nameEl.ValueKind != JsonValueKind.String)
                {
                    continue;
                }

                var rawName = nameEl.GetString();
                if (string.IsNullOrWhiteSpace(rawName))
                {
                    continue;
                }

                var cleanedName = DeduplicateHyphenatedName(rawName);
                if (FruitCatalog.TryResolve(cleanedName, out var fruit))
                {
                    results.Add(fruit.Name);
                }
            }

            return results.Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        }
        catch (JsonException)
        {
            return [];
        }
    }

    private static List<string> ExtractFromNoscriptSummary(string html, Regex pattern)
    {
        var match = pattern.Match(html);
        if (!match.Success)
        {
            return [];
        }

        var rawList = match.Groups[1].Value;
        return rawList
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(token => FruitCatalog.TryResolve(token, out var fruit) ? fruit.Name : null)
            .Where(name => name is not null)
            .Select(name => name!)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    /// <summary>
    /// Gamersberg formats Roblox dealer names as "Rocket-Rocket", "T-Rex-T-Rex", etc.
    /// </summary>
    private static string DeduplicateHyphenatedName(string rawName)
    {
        var trimmed = rawName.Trim();
        if (trimmed.Length >= 3 && trimmed.Length % 2 == 1)
        {
            var mid = trimmed.Length / 2;
            if (trimmed[mid] == '-')
            {
                var left = trimmed[..mid];
                var right = trimmed[(mid + 1)..];
                if (left.Equals(right, StringComparison.OrdinalIgnoreCase))
                {
                    return left;
                }
            }
        }

        return trimmed;
    }

    [GeneratedRegex(@"\\?""normalStock\\?"":\[(.*?)\]", RegexOptions.Singleline)]
    private static partial Regex NormalStockArrayRegex();

    [GeneratedRegex(@"\\?""mirageStock\\?"":\[(.*?)\]", RegexOptions.Singleline)]
    private static partial Regex MirageStockArrayRegex();

    [GeneratedRegex(@"Normal(?:<!--\s*-->|\s)*Stock:</b>(?:<!--\s*-->|\s)*([^<]+)</p>", RegexOptions.IgnoreCase)]
    private static partial Regex NormalSummaryRegex();

    [GeneratedRegex(@"Mirage(?:<!--\s*-->|\s)*Stock:</b>(?:<!--\s*-->|\s)*([^<]+)</p>", RegexOptions.IgnoreCase)]
    private static partial Regex MirageSummaryRegex();
}
