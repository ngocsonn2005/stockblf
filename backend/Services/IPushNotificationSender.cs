using StockBloxFruit.Api.Models;

namespace StockBloxFruit.Api.Services;

public interface IPushNotificationSender
{
    Task<IReadOnlyList<PushDeliveryResult>> SendBatchAsync(
        IReadOnlyList<PushMessage> messages,
        CancellationToken ct = default);
}
