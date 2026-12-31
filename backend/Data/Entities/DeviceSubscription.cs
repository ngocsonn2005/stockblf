using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace StockBloxFruit.Api.Data.Entities;

[Table("device_subscriptions")]
public sealed class DeviceSubscription
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Required]
    [MaxLength(256)]
    [Column("expo_push_token")]
    public string ExpoPushToken { get; set; } = string.Empty;

    [Required]
    [Column("watchlist_json")]
    public string WatchlistJson { get; set; } = "[]";

    [Column("notify_normal")]
    public bool NotifyNormal { get; set; } = true;

    [Column("notify_mirage")]
    public bool NotifyMirage { get; set; } = true;

    [Column("is_active")]
    public bool IsActive { get; set; } = true;

    [Column("updated_at_utc")]
    public DateTime UpdatedAtUtc { get; set; }

    public ICollection<NotificationLog> NotificationLogs { get; set; } = new List<NotificationLog>();
}
