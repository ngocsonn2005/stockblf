using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using StockBloxFruit.Api.Models;

namespace StockBloxFruit.Api.Services;

public sealed class ExpoPushNotificationSender(
    HttpClient httpClient,
    ILogger<ExpoPushNotificationSender> logger) : IPushNotificationSender
{
    private const string ExpoPushEndpoint = "https://exp.host/--/api/v2/push/send";
    private const int MaxBatchSize = 100;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    public async Task<IReadOnlyList<PushDeliveryResult>> SendBatchAsync(
        IReadOnlyList<PushMessage> messages,
        CancellationToken ct = default)
    {
        if (messages.Count == 0)
        {
            return [];
        }

        var results = new List<PushDeliveryResult>(messages.Count);

        foreach (var chunk in messages.Chunk(MaxBatchSize))
        {
            try
            {
                var payloadJson = JsonSerializer.Serialize(chunk, JsonOptions);
                using var request = new HttpRequestMessage(HttpMethod.Post, ExpoPushEndpoint)
                {
                    Content = new StringContent(payloadJson, Encoding.UTF8, "application/json")
                };
                request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));

                using var response = await httpClient.SendAsync(request, ct);
                var body = await response.Content.ReadAsStringAsync(ct);

                if (!response.IsSuccessStatusCode)
                {
                    logger.LogWarning(
                        "Expo Push API returned HTTP {StatusCode}: {Body}",
                        (int)response.StatusCode,
                        body);

                    foreach (var msg in chunk)
                    {
                        results.Add(new PushDeliveryResult(
                            Token: msg.To,
                            Success: false,
                            Status: $"http_{(int)response.StatusCode}",
                            ErrorMessage: body));
                    }
                    continue;
                }

                results.AddRange(ParseExpoTickets(chunk, body));
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Failed to send batch of {Count} push notifications to Expo.", chunk.Length);
                foreach (var msg in chunk)
                {
                    results.Add(new PushDeliveryResult(
                        Token: msg.To,
                        Success: false,
                        Status: "exception",
                        ErrorMessage: ex.Message));
                }
            }
        }

        return results;
    }

    private static List<PushDeliveryResult> ParseExpoTickets(PushMessage[] chunk, string body)
    {
        var results = new List<PushDeliveryResult>(chunk.Length);

        try
        {
            using var doc = JsonDocument.Parse(body);
            if (!doc.RootElement.TryGetProperty("data", out var dataEl))
            {
                foreach (var msg in chunk)
                {
                    results.Add(new PushDeliveryResult(msg.To, false, "invalid_response", ErrorMessage: body));
                }
                return results;
            }

            if (dataEl.ValueKind == JsonValueKind.Array)
            {
                var idx = 0;
                foreach (var ticket in dataEl.EnumerateArray())
                {
                    var token = idx < chunk.Length ? chunk[idx].To : string.Empty;
                    results.Add(ParseSingleTicket(token, ticket));
                    idx++;
                }

                while (idx < chunk.Length)
                {
                    results.Add(new PushDeliveryResult(chunk[idx].To, false, "missing_ticket"));
                    idx++;
                }
            }
            else if (dataEl.ValueKind == JsonValueKind.Object && chunk.Length > 0)
            {
                results.Add(ParseSingleTicket(chunk[0].To, dataEl));
            }
        }
        catch (JsonException ex)
        {
            foreach (var msg in chunk)
            {
                results.Add(new PushDeliveryResult(msg.To, false, "parse_error", ErrorMessage: ex.Message));
            }
        }

        return results;
    }

    private static PushDeliveryResult ParseSingleTicket(string token, JsonElement ticket)
    {
        var status = ticket.TryGetProperty("status", out var sEl) ? sEl.GetString() ?? "unknown" : "unknown";
        if (string.Equals(status, "ok", StringComparison.OrdinalIgnoreCase))
        {
            var id = ticket.TryGetProperty("id", out var idEl) ? idEl.GetString() : null;
            return new PushDeliveryResult(token, true, "sent", TicketId: id);
        }

        var message = ticket.TryGetProperty("message", out var mEl) ? mEl.GetString() : null;
        string? errorCode = null;
        if (ticket.TryGetProperty("details", out var detailsEl) &&
            detailsEl.TryGetProperty("error", out var errEl))
        {
            errorCode = errEl.GetString();
        }

        var combinedStatus = string.IsNullOrWhiteSpace(errorCode) ? "error" : $"error:{errorCode}";
        return new PushDeliveryResult(token, false, combinedStatus, ErrorMessage: message);
    }
}
