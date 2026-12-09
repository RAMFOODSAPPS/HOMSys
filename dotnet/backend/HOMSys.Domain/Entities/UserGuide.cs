namespace HOMSys.Domain.Entities;

/// <summary>
/// A first-time guide (step-by-step page tour) the user has finished or skipped (user 2026-12-09). No row = the guide
/// starts by itself the first time the user opens that page; the page's Guide button replays it any time.
/// GuideKey = the page's guide id, e.g. "collection-entry".
/// </summary>
public class UserGuide
{
    public int UserId { get; set; }
    public User User { get; set; } = null!;
    public string GuideKey { get; set; } = string.Empty;
    public DateTime CompletedAt { get; set; }
}
