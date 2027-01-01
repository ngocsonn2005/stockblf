using StockBloxFruit.Api.Models;

namespace StockBloxFruit.Api.Services;

public sealed class StockRuntimeCache
{
    private readonly object _gate = new();

    private bool _initialized;
    private StockSectionDto? _normal;
    private StockSectionDto? _mirage;
    private int _snapshotCount;
    private int _activeDevices;
    private int _notificationLogCount;

    public bool IsInitialized
    {
        get
        {
            lock (_gate)
            {
                return _initialized;
            }
        }
    }

    public void Initialize(
        StockSectionDto? normal,
        StockSectionDto? mirage,
        int snapshotCount,
        int activeDevices,
        int notificationLogCount)
    {
        lock (_gate)
        {
            _normal = normal;
            _mirage = mirage;
            _snapshotCount = snapshotCount;
            _activeDevices = activeDevices;
            _notificationLogCount = notificationLogCount;
            _initialized = true;
        }
    }

    public string? GetSnapshotHash(string stockType)
    {
        lock (_gate)
        {
            return stockType == StockTypes.Normal
                ? _normal?.SnapshotHash
                : _mirage?.SnapshotHash;
        }
    }

    public void SetSection(StockSectionDto section)
    {
        lock (_gate)
        {
            if (section.StockType == StockTypes.Normal)
            {
                _normal = section;
            }
            else if (section.StockType == StockTypes.Mirage)
            {
                _mirage = section;
            }
            _initialized = true;
        }
    }

    public void UpdateCounts(int? snapshotCount = null, int? activeDevices = null, int? notificationLogCount = null)
    {
        lock (_gate)
        {
            if (snapshotCount.HasValue)
            {
                _snapshotCount = snapshotCount.Value;
            }
            if (activeDevices.HasValue)
            {
                _activeDevices = activeDevices.Value;
            }
            if (notificationLogCount.HasValue)
            {
                _notificationLogCount = notificationLogCount.Value;
            }
        }
    }

    public void AdjustCounts(int snapshotDelta = 0, int notificationLogDelta = 0)
    {
        lock (_gate)
        {
            _snapshotCount = Math.Max(0, _snapshotCount + snapshotDelta);
            _notificationLogCount = Math.Max(0, _notificationLogCount + notificationLogDelta);
        }
    }

    public (StockSectionDto? Normal, StockSectionDto? Mirage) GetSections()
    {
        lock (_gate)
        {
            return (_normal, _mirage);
        }
    }

    public (int SnapshotCount, int ActiveDevices, int NotificationLogCount) GetCounts()
    {
        lock (_gate)
        {
            return (_snapshotCount, _activeDevices, _notificationLogCount);
        }
    }
}
