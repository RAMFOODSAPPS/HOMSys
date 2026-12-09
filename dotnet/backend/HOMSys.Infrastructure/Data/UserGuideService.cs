using HOMSys.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace HOMSys.Infrastructure.Data;

/// <summary>First-time guides per user: which ones are done (so they don't start by themselves again).</summary>
public class UserGuideService(AppDbContext db)
{
    public const int MaxKeyLength = 50;

    public Task<List<string>> DoneAsync(int userId) =>
        db.UserGuides.Where(g => g.UserId == userId).OrderBy(g => g.GuideKey).Select(g => g.GuideKey).ToListAsync();

    /// <summary>Finished or skipped: idempotent.</summary>
    public async Task<string?> MarkDoneAsync(int userId, string key)
    {
        key = (key ?? "").Trim();
        if (userId <= 0) return "Not signed in.";
        if (key.Length == 0 || key.Length > MaxKeyLength) return "Invalid guide.";
        if (await db.UserGuides.AnyAsync(g => g.UserId == userId && g.GuideKey == key)) return null;
        db.UserGuides.Add(new UserGuide { UserId = userId, GuideKey = key, CompletedAt = DateTime.UtcNow });
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateException) { /* a second tab saved it first */ }
        return null;
    }

    /// <summary>Turn a guide (or, with key null, every guide) on again: it starts by itself on the next visit.</summary>
    public Task ResetAsync(int userId, string? key) =>
        db.UserGuides.Where(g => g.UserId == userId && (key == null || g.GuideKey == key)).ExecuteDeleteAsync();
}
