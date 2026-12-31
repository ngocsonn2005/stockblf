using StockBloxFruit.Api.Services;

namespace StockBloxFruit.Api.Workers;

public sealed class StockPollingWorker(
    IServiceScopeFactory scopeFactory,
    IConfiguration configuration,
    ILogger<StockPollingWorker> logger) : BackgroundService
{
    private readonly TimeSpan _interval = TimeSpan.FromSeconds(
        Math.Clamp(configuration.GetValue("StockPolling:IntervalSeconds", 120), 15, 3600));

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        logger.LogInformation(
            "StockPollingWorker started. Polling interval: {IntervalSeconds}s.",
            _interval.TotalSeconds);

        await RunPollSafelyAsync(stoppingToken);

        using var timer = new PeriodicTimer(_interval);
        while (!stoppingToken.IsCancellationRequested && await timer.WaitForNextTickAsync(stoppingToken))
        {
            await RunPollSafelyAsync(stoppingToken);
        }
    }

    private async Task RunPollSafelyAsync(CancellationToken ct)
    {
        try
        {
            using var scope = scopeFactory.CreateScope();
            var syncService = scope.ServiceProvider.GetRequiredService<StockSyncService>();
            await syncService.SyncOnceAsync(ct);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            // Graceful shutdown
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Error occurred while polling Blox Fruits stock.");
        }
    }
}
