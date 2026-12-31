using StockBloxFruit.Api.Models;

namespace StockBloxFruit.Api.Services;

public static class FruitCatalog
{
    public static readonly IReadOnlyList<FruitCatalogItem> All =
    [
        // Common
        new("rocket", "Rocket", "Common", "Natural", 5_000, 50),
        new("spin", "Spin", "Common", "Natural", 7_500, 75),
        new("blade", "Blade", "Common", "Natural", 30_000, 100),
        new("spring", "Spring", "Common", "Natural", 60_000, 180),
        new("bomb", "Bomb", "Common", "Natural", 80_000, 220),
        new("smoke", "Smoke", "Common", "Elemental", 100_000, 250),
        new("spike", "Spike", "Common", "Natural", 180_000, 380),

        // Uncommon
        new("flame", "Flame", "Uncommon", "Elemental", 250_000, 550),
        new("ice", "Ice", "Uncommon", "Elemental", 350_000, 750),
        new("sand", "Sand", "Uncommon", "Elemental", 420_000, 850),
        new("dark", "Dark", "Uncommon", "Elemental", 500_000, 950),
        new("eagle", "Eagle", "Uncommon", "Beast", 550_000, 975),
        new("diamond", "Diamond", "Uncommon", "Natural", 600_000, 1_000),

        // Rare
        new("light", "Light", "Rare", "Elemental", 650_000, 1_100),
        new("rubber", "Rubber", "Rare", "Natural", 750_000, 1_200),
        new("ghost", "Ghost", "Rare", "Natural", 940_000, 1_275),
        new("magma", "Magma", "Rare", "Elemental", 960_000, 1_300),

        // Legendary
        new("quake", "Quake", "Legendary", "Natural", 1_000_000, 1_500),
        new("buddha", "Buddha", "Legendary", "Beast", 1_200_000, 1_650),
        new("love", "Love", "Legendary", "Natural", 1_300_000, 1_700),
        new("creation", "Creation", "Legendary", "Natural", 1_400_000, 1_750),
        new("spider", "Spider", "Legendary", "Natural", 1_500_000, 1_800),
        new("sound", "Sound", "Legendary", "Natural", 1_700_000, 1_900),
        new("phoenix", "Phoenix", "Legendary", "Beast", 1_800_000, 2_000),
        new("portal", "Portal", "Legendary", "Natural", 1_900_000, 2_000),
        new("lightning", "Lightning", "Legendary", "Elemental", 2_100_000, 2_100),
        new("pain", "Pain", "Legendary", "Natural", 2_300_000, 2_200),
        new("blizzard", "Blizzard", "Legendary", "Elemental", 2_400_000, 2_250),

        // Mythical
        new("gravity", "Gravity", "Mythical", "Natural", 2_500_000, 2_300),
        new("mammoth", "Mammoth", "Mythical", "Beast", 2_700_000, 2_350),
        new("t-rex", "T-Rex", "Mythical", "Beast", 2_700_000, 2_350),
        new("dough", "Dough", "Mythical", "Elemental", 2_800_000, 2_400),
        new("shadow", "Shadow", "Mythical", "Natural", 2_900_000, 2_425),
        new("venom", "Venom", "Mythical", "Natural", 3_000_000, 2_450),
        new("gas", "Gas", "Mythical", "Elemental", 3_200_000, 2_500),
        new("spirit", "Spirit", "Mythical", "Natural", 3_400_000, 2_550),
        new("tiger", "Tiger", "Mythical", "Beast", 5_000_000, 3_000),
        new("yeti", "Yeti", "Mythical", "Beast", 5_000_000, 3_000),
        new("magnet", "Magnet", "Mythical", "Natural", 6_000_000, 3_500),
        new("kitsune", "Kitsune", "Mythical", "Beast", 8_000_000, 4_000),
        new("control", "Control", "Mythical", "Natural", 9_000_000, 4_000),
        new("dragon", "Dragon", "Mythical", "Beast", 15_000_000, 5_000),
    ];

    private static readonly Dictionary<string, FruitCatalogItem> ById =
        All.ToDictionary(f => f.Id, StringComparer.OrdinalIgnoreCase);

    private static readonly Dictionary<string, string> Aliases = new(StringComparer.OrdinalIgnoreCase)
    {
        ["kilo"] = "rocket",
        ["chop"] = "blade",
        ["falcon"] = "eagle",
        ["revive"] = "ghost",
        ["barrier"] = "creation",
        ["string"] = "spider",
        ["door"] = "portal",
        ["rumble"] = "lightning",
        ["paw"] = "pain",
        ["soul"] = "spirit",
        ["leopard"] = "tiger",
        ["trex"] = "t-rex",
        ["t rex"] = "t-rex",
        ["dragon east"] = "dragon",
        ["dragon west"] = "dragon",
        ["dragon (east)"] = "dragon",
        ["dragon (west)"] = "dragon",
    };

    public static string NormalizeId(string rawName)
    {
        var cleaned = rawName.Trim();
        if (cleaned.EndsWith(" Fruit", StringComparison.OrdinalIgnoreCase))
        {
            cleaned = cleaned[..^6].Trim();
        }
        else if (cleaned.EndsWith("-Fruit", StringComparison.OrdinalIgnoreCase))
        {
            cleaned = cleaned[..^6].Trim();
        }

        cleaned = cleaned.ToLowerInvariant();
        if (Aliases.TryGetValue(cleaned, out var canonical))
        {
            return canonical;
        }

        return cleaned;
    }

    public static bool TryResolve(string rawName, out FruitCatalogItem fruit)
    {
        var id = NormalizeId(rawName);
        return ById.TryGetValue(id, out fruit!);
    }

    public static StockFruitItem ToStockItem(string rawName)
    {
        if (TryResolve(rawName, out var item))
        {
            return new StockFruitItem(
                item.Id,
                item.Name,
                item.Rarity,
                item.Type,
                item.BeliPrice,
                item.RobuxPrice);
        }

        var id = NormalizeId(rawName);
        var displayName = string.IsNullOrWhiteSpace(rawName) ? id : rawName.Trim();
        return new StockFruitItem(id, displayName, "Unknown", "Unknown", null, null);
    }

    /// <summary>
    /// Computes the next UTC boundary reset time for Normal (every 4h) or Mirage (every 2h) stock.
    /// </summary>
    public static DateTime ComputeNextResetUtc(DateTime utcNow, int intervalHours)
    {
        var normalizedUtc = utcNow.Kind == DateTimeKind.Utc ? utcNow : utcNow.ToUniversalTime();
        var currentBlockHour = (normalizedUtc.Hour / intervalHours) * intervalHours;
        var currentBlockStart = new DateTime(
            normalizedUtc.Year,
            normalizedUtc.Month,
            normalizedUtc.Day,
            currentBlockHour,
            0,
            0,
            DateTimeKind.Utc);
        return currentBlockStart.AddHours(intervalHours);
    }
}
