using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace StockBloxFruit.Api.Data.Entities;

[Table("stock_snapshots")]
public sealed class StockSnapshot
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Required]
    [MaxLength(16)]
    [Column("stock_type")]
    public string StockType { get; set; } = string.Empty; // "normal" | "mirage"

    [Required]
    [Column("items_json")]
    public string ItemsJson { get; set; } = "[]";

    [Required]
    [MaxLength(64)]
    [Column("snapshot_hash")]
    public string SnapshotHash { get; set; } = string.Empty;

    [Required]
    [MaxLength(64)]
    [Column("source_name")]
    public string SourceName { get; set; } = string.Empty;

    [Column("next_reset_utc")]
    public DateTime NextResetUtc { get; set; }

    [Column("fetched_at_utc")]
    public DateTime FetchedAtUtc { get; set; }

    public ICollection<NotificationLog> NotificationLogs { get; set; } = new List<NotificationLog>();
}
