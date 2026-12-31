using System.Security.Cryptography;
using System.Text;

namespace StockBloxFruit.Api.Services;

public static class SnapshotHasher
{
    public static string ComputeHash(IEnumerable<string> fruitNames)
    {
        var sortedNormalized = fruitNames
            .Where(name => !string.IsNullOrWhiteSpace(name))
            .Select(FruitCatalog.NormalizeId)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(id => id, StringComparer.OrdinalIgnoreCase)
            .ToArray();

        var canonical = string.Join('|', sortedNormalized);
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(canonical));
        return Convert.ToHexStringLower(bytes);
    }
}
