using HOMSys.Application.Interfaces;
using HOMSys.Domain.Entities;
using HOMSys.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace HOMSys.Infrastructure.Repositories;

public class TasafRepository(AppDbContext db) : ITasafRepository
{
    private IQueryable<Tasaf> WithLookups(IQueryable<Tasaf> q) => q
        .Include(t => t.SalesGroup)
        .Include(t => t.Chains).ThenInclude(c => c.Chain)
        .Include(t => t.ProgramType)
        .Include(t => t.Objective)
        .Include(t => t.TargetMarket);

    public async Task<List<Tasaf>> GetListAsync(int? visibleToUserId)
    {
        var q = db.Tasafs.AsNoTracking()
            .Include(t => t.SalesGroup)
            .Include(t => t.Chains).ThenInclude(c => c.Chain)
            .Include(t => t.ProgramType)
            .Include(t => t.Steps)
            .Include(t => t.Tpars)
            .Include(t => t.Customers.OrderBy(c => c.LineNo))
            .AsSplitQuery()
            .AsQueryable();
        if (visibleToUserId is int uid)
            q = q.Where(t => t.ProponentUserId == uid || t.Steps.Any(s => s.UserId == uid));

        return await q.OrderByDescending(t => t.Id).ToListAsync();
    }

    public async Task<Tasaf?> GetByIdAsync(int id) =>
        await WithLookups(db.Tasafs)
            .Include(t => t.Areas).ThenInclude(a => a.Area)
            .Include(t => t.ProductCategories).ThenInclude(c => c.ProductGroup)
            .Include(t => t.SubCategories)
            .Include(t => t.Channels).ThenInclude(c => c.Channel)
            .Include(t => t.Branches.OrderBy(b => b.LineNo))
            .Include(t => t.Customers.OrderBy(c => c.LineNo))
            .Include(t => t.Products.OrderBy(p => p.LineNo))
            .Include(t => t.Costs.OrderBy(c => c.LineNo)).ThenInclude(c => c.CostType)
            .Include(t => t.Actions.OrderBy(a => a.Id))
            .Include(t => t.Steps.OrderBy(s => s.Seq))
            .Include(t => t.Tpars.OrderBy(p => p.Id))
            .Include(t => t.PostEval)
            .Include(t => t.Deals.OrderBy(d => d.DealCode))
            .Include(t => t.Worksheets.OrderBy(w => w.Id)).ThenInclude(w => w.ListingFeeLines.OrderBy(l => l.LineNo))
            .Include(t => t.Worksheets).ThenInclude(w => w.NearExLines.OrderBy(l => l.LineNo))
            .AsSplitQuery()
            .FirstOrDefaultAsync(t => t.Id == id);

    // Both clear the tracker so a following GetByIdAsync re-reads the lookup
    // navigations for the (possibly changed) FK ids instead of the stale ones.
    public async Task CreateAsync(Tasaf tasaf)
    {
        db.Tasafs.Add(tasaf);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
    }

    public async Task UpdateAsync(Tasaf tasaf)
    {
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
    }

    public async Task SaveWithRefNoAsync(Tasaf tasaf, string? refNoPrefix, bool isNew = false)
    {
        if (isNew) db.Tasafs.Add(tasaf);
        var assign = refNoPrefix is not null && tasaf.RefNo is null;
        for (var attempt = 1; ; attempt++)
        {
            if (assign)
            {
                // Proposal number = ONE continuous series across every TASAF (all years, sales
                // groups, proponents); never resets, no 99 cap. Start/padding come from TASAF
                // Setup › Numbering. RefSeq's unique index makes concurrent saves retry.
                var setting = await db.TasafNumberings.FirstAsync(x => x.Id == 1);
                var maxSeq  = await db.Tasafs.MaxAsync(t => t.RefSeq) ?? 0;
                var next    = Math.Max(maxSeq + 1, setting.NextNumber);
                tasaf.RefSeq = next;
                tasaf.RefNo  = refNoPrefix + next.ToString().PadLeft(Math.Clamp(setting.MinDigits, 1, 6), '0');
                setting.NextNumber = next + 1;
            }
            try
            {
                await db.SaveChangesAsync();
                break;
            }
            catch (DbUpdateException) when (assign && attempt < 5)
            {
                // Unique RefNo index: another save took this number first — take the next one.
            }
        }
        db.ChangeTracker.Clear();
    }

    public async Task<Tasaf?> GetByEmailTokenAsync(string tokenHash)
    {
        var id = await db.TasafApprovalSteps.AsNoTracking()
            .Where(s => s.EmailTokenHash == tokenHash)
            .Select(s => (int?)s.TasafId)
            .FirstOrDefaultAsync();
        return id is int i ? await GetByIdAsync(i) : null;
    }

    public async Task<List<int>> GetTparRecipientIdsAsync(int tasafId)
    {
        var branchSites = await db.TasafBranches.AsNoTracking().Where(b => b.TasafId == tasafId).Select(b => b.SiteId).ToListAsync();
        var everyBranch = branchSites.Count == 0 || branchSites.Any(s => s == null);
        var siteIds = branchSites.Where(s => s != null).Select(s => s!.Value).Distinct().ToList();

        var q = db.Users.AsNoTracking().Where(u => u.IsActive
            && db.UserRoles.Any(ur => ur.UserId == u.Id
                && db.RolePermissions.Any(rp => rp.RoleId == ur.RoleId && rp.Permission.Key == "tpar"))
            && !db.UserRoles.Any(ur => ur.UserId == u.Id && ur.Role.Name == "Admin"));
        // Branch encoders (BA, tasaf-own-only) hear only about the TASAFs they encoded themselves (user 2026-12-15).
        var proponentId = await db.Tasafs.Where(t => t.Id == tasafId).Select(t => t.ProponentUserId).FirstOrDefaultAsync();
        q = q.Where(u => u.Id == proponentId || !db.UserRoles.Any(ur => ur.UserId == u.Id
            && db.RolePermissions.Any(rp => rp.RoleId == ur.RoleId && rp.Permission.Key == "tasaf-own-only")));
        if (!everyBranch)
            q = q.Where(u => db.UserServicingBranches.Any(b => b.UserId == u.Id && siteIds.Contains(b.SiteId))
                || (!db.UserServicingBranches.Any(b => b.UserId == u.Id) && u.SiteId != null && siteIds.Contains(u.SiteId.Value)));
        return await q.Select(u => u.Id).ToListAsync();
    }

    public async Task DeleteAsync(Tasaf tasaf)
    {
        db.Tasafs.Remove(tasaf);
        await db.SaveChangesAsync();
    }
}
