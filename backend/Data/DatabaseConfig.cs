using Npgsql;

namespace StockBloxFruit.Api.Data;

public sealed record DatabaseConfig(
    bool IsPostgreSql,
    string ProviderName,
    string ConnectionString)
{
    public static DatabaseConfig Resolve(IConfiguration configuration)
    {
        var envDatabaseUrl = Environment.GetEnvironmentVariable("DATABASE_URL");
        var raw = !string.IsNullOrWhiteSpace(envDatabaseUrl)
            ? envDatabaseUrl.Trim()
            : configuration.GetConnectionString("DefaultConnection")?.Trim();

        if (string.IsNullOrWhiteSpace(raw))
        {
            return new DatabaseConfig(
                IsPostgreSql: false,
                ProviderName: "sqlite",
                ConnectionString: "Data Source=stock_blox_fruit.db");
        }

        if (IsPostgresUri(raw))
        {
            return new DatabaseConfig(
                IsPostgreSql: true,
                ProviderName: "postgresql",
                ConnectionString: ConvertPostgresUriToConnectionString(raw));
        }

        if (raw.Contains("Host=", StringComparison.OrdinalIgnoreCase))
        {
            var builder = new NpgsqlConnectionStringBuilder(raw)
            {
                Pooling = true,
                KeepAlive = 30
            };
            return new DatabaseConfig(
                IsPostgreSql: true,
                ProviderName: "postgresql",
                ConnectionString: builder.ConnectionString);
        }

        return new DatabaseConfig(
            IsPostgreSql: false,
            ProviderName: "sqlite",
            ConnectionString: raw);
    }

    private static bool IsPostgresUri(string value) =>
        value.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) ||
        value.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase);

    private static string ConvertPostgresUriToConnectionString(string uriString)
    {
        var uri = new Uri(uriString);
        var userInfo = uri.UserInfo.Split(':', 2);
        var username = userInfo.Length > 0 ? Uri.UnescapeDataString(userInfo[0]) : string.Empty;
        var password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty;
        var database = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/'));

        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = database,
            Username = username,
            Password = password,
            SslMode = SslMode.Require,
            Pooling = true,
            KeepAlive = 30,
            Timeout = 15,
            CommandTimeout = 30
        };

        var query = uri.Query.TrimStart('?');
        if (!string.IsNullOrWhiteSpace(query))
        {
            foreach (var pair in query.Split('&', StringSplitOptions.RemoveEmptyEntries))
            {
                var kv = pair.Split('=', 2);
                if (kv.Length != 2)
                {
                    continue;
                }

                var key = Uri.UnescapeDataString(kv[0]).Trim().ToLowerInvariant();
                var val = Uri.UnescapeDataString(kv[1]).Trim().ToLowerInvariant();

                switch (key)
                {
                    case "sslmode":
                        builder.SslMode = val switch
                        {
                            "disable" => SslMode.Disable,
                            "allow" => SslMode.Allow,
                            "prefer" => SslMode.Prefer,
                            "verify-ca" => SslMode.VerifyCA,
                            "verify-full" => SslMode.VerifyFull,
                            _ => SslMode.Require
                        };
                        break;

                    case "channel_binding":
                        builder.ChannelBinding = val switch
                        {
                            "disable" => ChannelBinding.Disable,
                            "require" => ChannelBinding.Require,
                            _ => ChannelBinding.Prefer
                        };
                        break;
                }
            }
        }

        return builder.ConnectionString;
    }
}
