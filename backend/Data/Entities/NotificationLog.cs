using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace StockBloxFruit.Api.Data.Entities;

[Table("notification_logs")]
public sealed class NotificationLog
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Column("snapshot_id")]
    public int? SnapshotId { get; set; }

    [Column("device_id")]
    public int? DeviceId { get; set; }

    [Required]
    [Column("matched_fruits_json")]
    public string MatchedFruitsJson { get; set; } = "[]";

    [Column("sent_at_utc")]
    public DateTime SentAtUtc { get; set; }

    [Required]
    [MaxLength(256)]
    [Column("status")]
    public string Status { get; set; } = string.Empty;

    [ForeignKey(nameof(SnapshotId))]
    public StockSnapshot? Snapshot { get; set; }

    [ForeignKey(nameof(DeviceId))]
    public DeviceSubscription? Device { get; set; }
}
