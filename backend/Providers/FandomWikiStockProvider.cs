using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using HtmlAgilityPack;
using StockBloxFruit.Api.Models;
using StockBloxFruit.Api.Services;

namespace StockBloxFruit.Api.Providers;

public sealed partial class FandomWikiStockProvider(
    HttpClient httpClient,
    ILogger<FandomWikiStockProvider> logger) : IStockSourceProvider
{
    private const string StockParseApiUrl =
        "https://blox-fruits.fandom.com/api.php?action=parse&page=Stock&format=json";

    private const string StockHistoryCurrentMonthApiUrl =
        "https://blox-fruits.fandom.com/api.php?action=query&prop=revisions&titles=Module:Stock_History/Data/Current_Month&rvprop=content|timestamp&rvslots=main&format=json";

    private const string UserAgent =
        "BloxFruitStockTracker/1.0 (+https://github.com/local/stock-blox-fruit; ASP.NET Core 9)";

    public string SourceName => "fandom-wiki";
    public int Priority => 3;

    public async Task<StockFetchResult> FetchAsync(CancellationToken ct = default)
    {
        var nowUtc = DateTime.UtcNow;

        // Step 1: Primary Fandom MediaWiki parse API for the Stock page
        var (normal, mirage) = await TryFetchFromStockPageAsync(ct);
        string? note = null;

        // Step 2: If the Stock page has no active collapsible stock boxes (e.g. while wiki migrates to auto-entry),
        // fall back to Fandom MediaWiki's live-updated Module:Stock_History/Data/Current_Month.
        if (normal.Count == 0)
        {
            var historyResult = await TryFetchFromCurrentMonthHistoryAsync(ct);
            if (historyResult.Fruits.Count > 0)
            {
                normal = historyResult.Fruits;
                note = historyResult.SlotDescription;
                logger.LogInformation(
                    "Fandom Wiki Stock page has no active collapsible block; loaded {Count} Normal Stock fruits from Module:Stock_History/Data/Current_Month ({Slot}).",
                    normal.Count,
                    note);
            }
        }

        if (normal.Count == 0 && mirage.Count == 0)
        {
            throw new InvalidOperationException("Could not extract any stock fruits from Fandom Wiki MediaWiki API.");
        }

        logger.LogInformation(
            "Fandom Wiki parsed {NormalCount} normal fruits and {MirageCount} mirage fruits.",
            normal.Count,
            mirage.Count);

        return new StockFetchResult(
            SourceName: SourceName,
            NormalFruitNames: normal,
            MirageFruitNames: mirage,
            NextNormalResetUtc: FruitCatalog.ComputeNextResetUtc(nowUtc, 4),
            NextMirageResetUtc: FruitCatalog.ComputeNextResetUtc(nowUtc, 2),
            FetchedAtUtc: nowUtc,
            Note: note);
    }

    private async Task<(List<string> Normal, List<string> Mirage)> TryFetchFromStockPageAsync(CancellationToken ct)
    {
        var json = await GetStringAsync(StockParseApiUrl, ct);
        using var doc = JsonDocument.Parse(json);

        if (!doc.RootElement.TryGetProperty("parse", out var parseEl) ||
            !parseEl.TryGetProperty("text", out var textEl) ||
            !textEl.TryGetProperty("*", out var htmlEl))
        {
            return ([], []);
        }

        var html = htmlEl.GetString();
        if (string.IsNullOrWhiteSpace(html))
        {
            return ([], []);
        }

        var htmlDoc = new HtmlDocument();
        htmlDoc.LoadHtml(html);

        var normalNode = htmlDoc.DocumentNode.SelectSingleNode("//*[@id='mw-customcollapsible-Current']");
        var mirageNode = htmlDoc.DocumentNode.SelectSingleNode("//*[@id='mw-customcollapsible-CurrentMirage']");

        var normal = normalNode is not null ? ExtractFruitsFromStockBox(normalNode) : [];
        var mirage = mirageNode is not null ? ExtractFruitsFromStockBox(mirageNode) : [];

        return (normal, mirage);
    }

    private async Task<(List<string> Fruits, string? SlotDescription)> TryFetchFromCurrentMonthHistoryAsync(
        CancellationToken ct)
    {
        var json = await GetStringAsync(StockHistoryCurrentMonthApiUrl, ct);
        using var doc = JsonDocument.Parse(json);

        if (!doc.RootElement.TryGetProperty("query", out var queryEl) ||
            !queryEl.TryGetProperty("pages", out var pagesEl))
        {
            return ([], null);
        }

        string? luaContent = null;
        foreach (var pageProp in pagesEl.EnumerateObject())
        {
            if (pageProp.Value.TryGetProperty("revisions", out var revsEl) &&
                revsEl.ValueKind == JsonValueKind.Array &&
                revsEl.GetArrayLength() > 0)
            {
                var rev = revsEl[0];
                if (rev.TryGetProperty("slots", out var slotsEl) &&
                    slotsEl.TryGetProperty("main", out var mainEl) &&
                    mainEl.TryGetProperty("*", out var contentEl))
                {
                    luaContent = contentEl.GetString();
                    break;
                }
            }
        }

        if (string.IsNullOrWhiteSpace(luaContent))
        {
            return ([], null);
        }

        var monthMatch = MonthHeaderRegex().Match(luaContent);
        var year = DateTime.UtcNow.Year;
        var month = DateTime.UtcNow.Month;
        if (monthMatch.Success)
        {
            int.TryParse(monthMatch.Groups[1].Value, NumberStyles.Integer, CultureInfo.InvariantCulture, out year);
            int.TryParse(monthMatch.Groups[2].Value, NumberStyles.Integer, CultureInfo.InvariantCulture, out month);
        }

        DateTime? latestSlotUtc = null;
        List<string> latestFruits = [];
        string? latestSlotDesc = null;

        foreach (var rawLine in luaContent.Split('\n'))
        {
            var line = rawLine.Trim();
            var match = HistoryRowRegex().Match(line);
            if (!match.Success)
            {
                continue;
            }

            var fruitsRaw = match.Groups[3].Value.Trim();
            if (string.IsNullOrWhiteSpace(fruitsRaw) ||
                fruitsRaw.StartsWith("N/D", StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            var day = int.Parse(match.Groups[1].Value, CultureInfo.InvariantCulture);
            var timeParts = match.Groups[2].Value.Split(':');
            var hour = int.Parse(timeParts[0], CultureInfo.InvariantCulture);
            var minute = int.Parse(timeParts[1], CultureInfo.InvariantCulture);

            if (day < 1 || day > DateTime.DaysInMonth(year, month))
            {
                continue;
            }

            var slotUtc = new DateTime(year, month, day, hour, minute, 0, DateTimeKind.Utc);
            var parsedFruits = fruitsRaw
                .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Select(token => FruitCatalog.TryResolve(token, out var fruit) ? fruit.Name : null)
                .Where(name => name is not null)
                .Select(name => name!)
                .ToList();

            if (parsedFruits.Count == 0)
            {
                continue;
            }

            if (latestSlotUtc is null || slotUtc >= latestSlotUtc)
            {
                latestSlotUtc = slotUtc;
                latestFruits = parsedFruits;
                latestSlotDesc = $"{slotUtc:yyyy-MM-dd HH:mm} UTC";
            }
        }

        if (latestFruits.Count == 0)
        {
            return ([], null);
        }

        // Rocket and Spin are permanently in Normal Stock at the Blox Fruit Dealer and omitted from Stock History logs.
        var fullNormalStock = new List<string> { "Rocket", "Spin" };
        fullNormalStock.AddRange(latestFruits);

        var deduplicated = fullNormalStock
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        return (deduplicated, latestSlotDesc);
    }

    private static List<string> ExtractFruitsFromStockBox(HtmlNode boxNode)
    {
        var fruits = new List<string>();
        var nodes = boxNode.SelectNodes(".//a[@title] | .//img[@alt]");
        if (nodes is null)
        {
            return fruits;
        }

        foreach (var node in nodes)
        {
            var raw = node.Name.Equals("a", StringComparison.OrdinalIgnoreCase)
                ? node.GetAttributeValue("title", string.Empty)
                : node.GetAttributeValue("alt", string.Empty);

            raw = HtmlEntity.DeEntitize(raw).Trim();
            if (string.IsNullOrWhiteSpace(raw))
            {
                continue;
            }

            if (FruitCatalog.TryResolve(raw, out var fruit))
            {
                fruits.Add(fruit.Name);
            }
        }

        return fruits.Distinct(StringComparer.OrdinalIgnoreCase).ToList();
    }

    private async Task<string> GetStringAsync(string url, CancellationToken ct)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.TryAddWithoutValidation("User-Agent", UserAgent);
        request.Headers.TryAddWithoutValidation("Accept", "application/json");

        using var response = await httpClient.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct);
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadAsStringAsync(ct);
    }

    [GeneratedRegex(@"Month:\s*(\d{4})-(\d{1,2})")]
    private static partial Regex MonthHeaderRegex();

    [GeneratedRegex(@"^(\d{1,2})\s*\|\s*(\d{2}:\d{2})\s*\|\s*(.*)$")]
    private static partial Regex HistoryRowRegex();
}
