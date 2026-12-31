using Microsoft.EntityFrameworkCore;
using StockBloxFruit.Api.Data.Entities;

namespace StockBloxFruit.Api.Data;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<StockSnapshot> StockSnapshots => Set<StockSnapshot>();
    public DbSet<DeviceSubscription> DeviceSubscriptions => Set<DeviceSubscription>();
    public DbSet<NotificationLog> NotificationLogs => Set<NotificationLog>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<StockSnapshot>(entity =>
        {
            entity.ToTable("stock_snapshots");
            entity.HasIndex(e => new { e.StockType, e.FetchedAtUtc })
                .HasDatabaseName("ix_stock_snapshots_type_fetched");
            entity.HasIndex(e => new { e.StockType, e.SnapshotHash })
                .HasDatabaseName("ix_stock_snapshots_type_hash");
        });

        modelBuilder.Entity<DeviceSubscription>(entity =>
        {
            entity.ToTable("device_subscriptions");
            entity.HasIndex(e => e.ExpoPushToken)
                .IsUnique()
                .HasDatabaseName("ux_device_subscriptions_expo_push_token");
            entity.HasIndex(e => e.IsActive)
                .HasDatabaseName("ix_device_subscriptions_is_active");
        });

        modelBuilder.Entity<NotificationLog>(entity =>
        {
            entity.ToTable("notification_logs");
            entity.HasIndex(e => e.SentAtUtc)
                .HasDatabaseName("ix_notification_logs_sent_at");

            entity.HasOne(e => e.Snapshot)
                .WithMany(s => s.NotificationLogs)
                .HasForeignKey(e => e.SnapshotId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasOne(e => e.Device)
                .WithMany(d => d.NotificationLogs)
                .HasForeignKey(e => e.DeviceId)
                .OnDelete(DeleteBehavior.SetNull);
        });
    }
}
