using System.Text.Json;
using System.Text.RegularExpressions;
using HtmlAgilityPack;
using StockBloxFruit.Api.Models;
using StockBloxFruit.Api.Services;

namespace StockBloxFruit.Api.Providers;

public sealed partial class FruityBloxStockProvider(
    HttpClient httpClient,
    ILogger<FruityBloxStockProvider> logger) : IStockSourceProvider
{
    private const string StockUrl = "https://fruityblox.com/stock";

    public string SourceName => "fruityblox";
    public int Priority => 1;

    public async Task<StockFetchResult> FetchAsync(CancellationToken ct = default)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, StockUrl);
        request.Headers.TryAddWithoutValidation(
            "User-Agent",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36");
        request.Headers.TryAddWithoutValidation(
            "Accept",
            "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8");
        request.Headers.TryAddWithoutValidation("Accept-Language", "en-US,en;q=0.9");

        using var response = await httpClient.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct);
        if (!response.IsSuccessStatusCode)
        {
            throw new HttpRequestException(
                $"FruityBlox returned HTTP {(int)response.StatusCode} ({response.ReasonPhrase}).",
                null,
                response.StatusCode);
        }

        var html = await response.Content.ReadAsStringAsync(ct);
        if (string.IsNullOrWhiteSpace(html))
        {
            throw new InvalidOperationException("FruityBlox returned an empty response body.");
        }

        var (normal, mirage) = ParseHtml(html);

        if (normal.Count == 0 && mirage.Count == 0)
        {
            throw new InvalidOperationException("Could not parse any stock items from FruityBlox HTML.");
        }

        var nowUtc = DateTime.UtcNow;
        logger.LogInformation(
            "FruityBlox parsed {NormalCount} normal fruits and {MirageCount} mirage fruits.",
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

    private static (List<string> Normal, List<string> Mirage) ParseHtml(string html)
    {
        var doc = new HtmlDocument();
        doc.LoadHtml(html);

        var normal = new List<string>();
        var mirage = new List<string>();

        // Strategy 1: Parse Next.js __NEXT_DATA__ JSON if present
        var nextDataNode = doc.DocumentNode.SelectSingleNode("//script[@id='__NEXT_DATA__']");
        if (nextDataNode is not null && !string.IsNullOrWhiteSpace(nextDataNode.InnerText))
        {
            TryExtractFromJson(nextDataNode.InnerText, normal, mirage);
            if (normal.Count > 0 || mirage.Count > 0)
            {
                return (Deduplicate(normal), Deduplicate(mirage));
            }
        }

        // Strategy 2: Parse DOM sections containing "Normal Stock" and "Mirage Stock" headings
        var headings = doc.DocumentNode.SelectNodes("//h1|//h2|//h3|//h4");
        if (headings is not null)
        {
            foreach (var heading in headings)
            {
                var headingText = HtmlEntity.DeEntitize(heading.InnerText).Trim();
                var isMirage = headingText.Contains("Mirage", StringComparison.OrdinalIgnoreCase);
                var isNormal = headingText.Contains("Normal", StringComparison.OrdinalIgnoreCase)
                               || headingText.Contains("Current Stock", StringComparison.OrdinalIgnoreCase);

                if (!isMirage && !isNormal)
                {
                    continue;
                }

                var container = heading.ParentNode;
                if (container is null)
                {
                    continue;
                }

                var extracted = ExtractFruitNamesFromNode(container);
                if (isMirage)
                {
                    mirage.AddRange(extracted);
                }
                else
                {
                    normal.AddRange(extracted);
                }
            }
        }

        return (Deduplicate(normal), Deduplicate(mirage));
    }

    private static void TryExtractFromJson(string json, List<string> normal, List<string> mirage)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            WalkJson(doc.RootElement, null, normal, mirage);
        }
        catch (JsonException)
        {
            // Ignore malformed embedded JSON and fall through to DOM parser
        }
    }

    private static void WalkJson(JsonElement element, string? parentKey, List<string> normal, List<string> mirage)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.Object:
                foreach (var prop in element.EnumerateObject())
                {
                    WalkJson(prop.Value, prop.Name, normal, mirage);
                }
                break;

            case JsonValueKind.Array:
                var target = parentKey?.Contains("mirage", StringComparison.OrdinalIgnoreCase) == true
                    ? mirage
                    : parentKey?.Contains("normal", StringComparison.OrdinalIgnoreCase) == true
                      || parentKey?.Contains("stock", StringComparison.OrdinalIgnoreCase) == true
                        ? normal
                        : null;

                foreach (var item in element.EnumerateArray())
                {
                    if (target is not null && item.ValueKind == JsonValueKind.String)
                    {
                        var val = item.GetString();
                        if (!string.IsNullOrWhiteSpace(val) && FruitCatalog.TryResolve(val, out var fruit))
                        {
                            target.Add(fruit.Name);
                        }
                    }
                    else if (target is not null && item.ValueKind == JsonValueKind.Object)
                    {
                        if (item.TryGetProperty("name", out var nameEl) && nameEl.ValueKind == JsonValueKind.String)
                        {
                            var val = nameEl.GetString();
                            if (!string.IsNullOrWhiteSpace(val) && FruitCatalog.TryResolve(val, out var fruit))
                            {
                                target.Add(fruit.Name);
                            }
                        }
                    }
                    else
                    {
                        WalkJson(item, parentKey, normal, mirage);
                    }
                }
                break;
        }
    }

    private static List<string> ExtractFruitNamesFromNode(HtmlNode container)
    {
        var results = new List<string>();
        var candidates = container.SelectNodes(".//img[@alt] | .//a | .//p | .//span | .//div");
        if (candidates is null)
        {
            return results;
        }

        foreach (var node in candidates)
        {
            var raw = node.Name.Equals("img", StringComparison.OrdinalIgnoreCase)
                ? node.GetAttributeValue("alt", string.Empty)
                : node.ChildNodes.Count <= 1
                    ? HtmlEntity.DeEntitize(node.InnerText)
                    : string.Empty;

            if (string.IsNullOrWhiteSpace(raw) || raw.Length > 40)
            {
                continue;
            }

            var cleaned = WhitespaceRegex().Replace(raw, " ").Trim();
            if (FruitCatalog.TryResolve(cleaned, out var fruit))
            {
                results.Add(fruit.Name);
            }
        }

        return results;
    }

    private static List<string> Deduplicate(IEnumerable<string> names) =>
        names.Distinct(StringComparer.OrdinalIgnoreCase).ToList();

    [GeneratedRegex(@"\s+")]
    private static partial Regex WhitespaceRegex();
}
