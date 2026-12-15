using System.Security.Claims;
using HOMSys.Application.DTOs.Tasaf;
using HOMSys.Application.Services;
using HOMSys.Domain.Entities;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;

namespace HOMSys.Infrastructure.Data;

/// <summary>
/// TASAF Dashboard (user request 2026-11-24, "TASAF Next Steps as of Nov 23.xlsx" › dashboard): per year, approved annual
/// budget vs TASAFs created / approved / completed (with TPAR) / closed and the balance, by sales group and by account
/// chain. A TASAF belongs to the year of its start date (else the Manila year it was created). Sales groups flagged
/// DashboardByArea (LKA, managed by region) show one row per Area in the sales-group view — the TASAF's own Area field.
/// Who sees what (Ms. Reg 2026-12-10, the trade fund budget is confidential): Admin / COO / TMM (tasaf-dashboard) everything;
/// with tasaf-budget-view an NSM sees every sales group's total only, a GKAM (Approval Matrix) their group(s), a KAM only
/// the accounts assigned to them (TasafBudgetViewers). The rows are cut here, so a hidden budget never leaves the server.
/// Budgets are locked: Admin / TMM (tasaf-budget-edit) enter a change, which takes effect only when the COO
/// (tasaf-budget-approve) approves it (TasafBudgetChange, kept as the history).
/// </summary>
public class TasafDashboardService(AppDbContext db, IHttpContextAccessor http, NotificationService notifications)
{
    private ClaimsPrincipal? User => http.HttpContext?.User;
    private int Me => int.TryParse(User?.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;
    private bool Has(string key) => User?.HasClaim("permission", key) == true;
    private bool IsAdmin => User?.IsInRole("Admin") == true;
    private bool FullView => IsAdmin || Has("tasaf-dashboard");
    /// <summary>Branch encoder (BA, tasaf-own-only): the figures of the TASAFs they encoded only, no budget.</summary>
    private bool OwnOnly => !FullView && HOMSys.Application.Services.TasafAccess.IsOwnOnly(User);
    private bool CanEditBudget => IsAdmin || Has("tasaf-budget-edit");
    private bool CanApproveBudget => IsAdmin || Has("tasaf-budget-approve");
    private bool SeesChanges => FullView || CanEditBudget || CanApproveBudget;
    private const string Link = "/tasaf-dashboard";

    private sealed record Item(string Status, int? SalesGroupId, decimal Total, decimal TparApproved, decimal Actual, List<int> Chains, List<int> Areas);

    public async Task<TasafDashboardDto> GetAsync(int? year)
    {
        var y = year ?? DateTime.UtcNow.AddHours(8).Year;

        var ownOnly = OwnOnly;
        var me = Me;
        var all = await db.Tasafs.AsNoTracking()
            .Where(t => t.Status != TasafStatus.Draft && t.Status != TasafStatus.Cancelled)
            .Where(t => !ownOnly || t.ProponentUserId == me)
            .Select(t => new
            {
                t.Status, t.SalesGroupId, t.TotalCost, t.StartDate, t.CreatedAt,
                Tpar = t.Tpars.Where(p => p.Status == TasafTparStatus.Approved).Sum(p => (decimal?)p.Amount) ?? 0,
                Actual = t.PostEval != null ? t.PostEval.ActualCost ?? 0 : 0,
                Chains = t.Chains.Select(c => c.ChainId).ToList(),
                Areas = t.Areas.Select(a => a.AreaId).ToList()
            })
            .ToListAsync();
        int YearOf(DateOnly? start, DateTime created) => start?.Year ?? created.AddHours(8).Year;

        var items = all.Where(t => YearOf(t.StartDate, t.CreatedAt) == y)
            .Select(t => new Item(t.Status, t.SalesGroupId, t.TotalCost, t.Tpar, t.Actual, t.Chains.Distinct().ToList(), t.Areas.Distinct().ToList()))
            .ToList();

        // The budget is confidential: a branch encoder gets none (nor its years).
        var budgets = ownOnly ? [] : await db.TasafBudgets.AsNoTracking().Where(b => b.Year == y).ToListAsync();
        var groups = await db.TasafSalesGroups.AsNoTracking().OrderBy(g => g.SortOrder).ThenBy(g => g.Id).ToListAsync();
        var chains = await db.TasafChains.AsNoTracking().OrderBy(c => c.SortOrder).ThenBy(c => c.Id).ToListAsync();
        var areas = await db.TasafAreas.AsNoTracking().OrderBy(a => a.SortOrder).ThenBy(a => a.Id).ToListAsync();

        var years = all.Select(t => YearOf(t.StartDate, t.CreatedAt))
            .Concat(ownOnly ? [] : await db.TasafBudgets.Select(b => b.Year).Distinct().ToListAsync())
            .Append(DateTime.UtcNow.AddHours(8).Year).Append(y)
            .Distinct().OrderByDescending(v => v).ToList();

        // ── By account chain: every active chain (plus inactive ones with data), and "(no chain)" when needed ──
        var byChain = new List<TasafDashboardRowDto>();
        foreach (var g in groups)
        {
            var inGroup = items.Where(t => t.SalesGroupId == g.Id).ToList();
            var groupChains = chains.Where(c => c.SalesGroupId == g.Id).ToList();
            // Chains of other groups used on this group's TASAFs still count here.
            var extra = inGroup.SelectMany(t => t.Chains).Distinct()
                .Where(id => groupChains.All(c => c.Id != id))
                .Select(id => chains.FirstOrDefault(c => c.Id == id)).Where(c => c is not null).Select(c => c!);
            foreach (var c in groupChains.Concat(extra))
            {
                var row = Row(g, inGroup.Where(t => t.Chains.Contains(c.Id)), t => 1m / t.Chains.Count, Budget(budgets, g.Id, c.Id, null));
                row.ChainId = c.Id; row.Chain = c.Name;
                if (c.IsActive || row.CreatedCount > 0 || row.BudgetEntered is not null) byChain.Add(row);
            }
            var noChain = inGroup.Where(t => t.Chains.Count == 0).ToList();
            if (noChain.Count > 0) { var row = Row(g, noChain, _ => 1m, null); row.Chain = "(no chain)"; byChain.Add(row); }
        }

        // ── By sales group: one row per group, or per Area for a DashboardByArea group (LKA) ──
        var bySalesGroup = new List<TasafDashboardRowDto>();
        foreach (var g in groups)
        {
            var inGroup = items.Where(t => t.SalesGroupId == g.Id).ToList();
            if (g.DashboardByArea)
            {
                // The group's own areas (Setup › Sales Groups), in area order, plus any other area its TASAFs used.
                var own = g.AreaNames.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                    .ToHashSet(StringComparer.OrdinalIgnoreCase);
                var used = inGroup.SelectMany(t => t.Areas).ToHashSet();
                foreach (var a in areas.Where(a => (a.IsActive && (own.Count == 0 || own.Contains(a.Name))) || used.Contains(a.Id)))
                {
                    var row = Row(g, inGroup.Where(t => t.Areas.Contains(a.Id)), t => 1m / t.Areas.Count, Budget(budgets, g.Id, null, a.Id));
                    row.AreaId = a.Id; row.Area = a.Name;
                    bySalesGroup.Add(row);
                }
                var noArea = inGroup.Where(t => t.Areas.Count == 0).ToList();
                if (noArea.Count > 0) { var row = Row(g, noArea, _ => 1m, null); row.Area = "(no area)"; bySalesGroup.Add(row); }
                continue;
            }
            var groupBudget = Budget(budgets, g.Id, null, null);
            if (!g.IsActive && inGroup.Count == 0 && groupBudget is null) continue;
            var groupRow = Row(g, inGroup, _ => 1m, groupBudget);
            if (groupBudget is null)
            {
                groupRow.Budget = budgets.Where(b => b.SalesGroupId == g.Id && b.ChainId != null).Sum(b => b.Amount);
                groupRow.Balance = groupRow.Budget - groupRow.ApprovedAmount;
            }
            bySalesGroup.Add(groupRow);
        }
        // TASAFs with no sales group yet.
        var noGroup = items.Where(t => t.SalesGroupId is null || groups.All(g => g.Id != t.SalesGroupId)).ToList();
        if (noGroup.Count > 0)
            bySalesGroup.Add(Row(new TasafSalesGroup { Id = 0, Code = "(no sales group)" }, noGroup, _ => 1m, null));

        // Make the two views add up to the same budget: the part of a sales group's budget not given to any of its chains
        // goes on a "(not allocated to a chain)" row (merged with "(no chain)", which holds TASAFs without a chain).
        // Negative = the chains' budgets add up to more than the group's own.
        foreach (var g in groups)
        {
            var groupBudget = bySalesGroup.Where(r => r.SalesGroupId == g.Id).Sum(r => r.Budget);
            var chainBudget = byChain.Where(r => r.SalesGroupId == g.Id && r.ChainId != null).Sum(r => r.Budget);
            var diff = groupBudget - chainBudget;
            if (diff == 0) continue;
            var rest = byChain.FirstOrDefault(r => r.SalesGroupId == g.Id && r.ChainId == null);
            if (rest is null)
            {
                rest = Row(g, [], _ => 1m, null);
                var last = byChain.FindLastIndex(r => r.SalesGroupId == g.Id);
                if (last >= 0) byChain.Insert(last + 1, rest);
                else
                {
                    // Group without chain rows: keep the sales-group order.
                    var order = groups.FindIndex(x => x.Id == g.Id);
                    var at = byChain.FindIndex(r => groups.FindIndex(x => x.Id == r.SalesGroupId) > order);
                    byChain.Insert(at < 0 ? byChain.Count : at, rest);
                }
            }
            rest.Chain = rest.CreatedCount > 0 ? "(no chain / not allocated)" : "(not allocated to a chain)";
            rest.Budget += diff;
            rest.Balance = rest.Budget - rest.ApprovedAmount;
        }

        var dto = new TasafDashboardDto
        {
            Year = y, Years = years, CanEditBudget = CanEditBudget, CanApproveBudget = CanApproveBudget,
            BySalesGroup = bySalesGroup, ByChain = byChain
        };
        if (ownOnly)
        {
            // Only the rows their own TASAFs fill in; budget / balance blank.
            static bool Used(TasafDashboardRowDto r) => r.CreatedCount > 0;
            dto.BySalesGroup = dto.BySalesGroup.Where(Used).ToList();
            dto.ByChain = dto.ByChain.Where(Used).ToList();
            foreach (var r in dto.BySalesGroup.Concat(dto.ByChain)) { r.Budget = 0; r.BudgetEntered = null; r.Balance = 0; }
            dto.HideBudget = true;
            dto.CanEditBudget = dto.CanApproveBudget = false;
            dto.Scope = "limited";
            dto.ScopeNote = "Your own TASAFs only (the budget is not shown)";
            return dto;
        }
        if (!FullView) await LimitAsync(dto, groups, chains, areas);
        if (SeesChanges)
        {
            var pending = await db.TasafBudgetChanges.AsNoTracking().Include(c => c.Lines)
                .FirstOrDefaultAsync(c => c.Year == y && c.Status == TasafBudgetChangeStatus.Pending);
            if (pending is not null) dto.PendingChange = ToDto(pending);
        }
        return dto;
    }

    /// <summary>Cuts the dashboard down to what a non-full-view user may see (NSM totals, GKAM groups, KAM accounts).</summary>
    private async Task LimitAsync(TasafDashboardDto dto, List<TasafSalesGroup> groups, List<TasafChain> chains, List<TasafArea> areas)
    {
        var me = Me;
        var roles = await db.TasafApprovers.AsNoTracking().Where(a => a.UserId == me && me > 0)
            .Select(a => new { a.SalesGroupId, Code = a.Role!.Code }).ToListAsync();
        var nsm = Has("tasaf-budget-view") && (User?.IsInRole("NSM") == true || roles.Any(r => r.Code == "NSM"));
        var gkam = Has("tasaf-budget-view") ? roles.Where(r => r.Code == "GKAM").Select(r => r.SalesGroupId).ToHashSet() : [];
        var mine = Has("tasaf-budget-view")
            ? await db.TasafBudgetViewers.AsNoTracking().Where(v => v.UserId == me).ToListAsync() : [];
        bool MyChain(TasafDashboardRowDto r) => r.ChainId is int c && mine.Any(v => v.SalesGroupId == r.SalesGroupId && v.ChainId == c);
        bool MyArea(TasafDashboardRowDto r) => r.AreaId is int a && mine.Any(v => v.SalesGroupId == r.SalesGroupId && v.AreaId == a);

        var bySg = new List<TasafDashboardRowDto>();
        if (nsm)
            // Every sales group's total, one row each (a group shown by area added up), no chains / areas.
            foreach (var g in dto.BySalesGroup.Where(r => r.SalesGroupId > 0).GroupBy(r => r.SalesGroupId))
            {
                var t = g.First();
                bySg.Add(new TasafDashboardRowDto
                {
                    SalesGroupId = g.Key, SalesGroup = t.SalesGroup, Budget = g.Sum(r => r.Budget), BudgetEntered = null,
                    CreatedCount = g.Sum(r => r.CreatedCount), CreatedAmount = g.Sum(r => r.CreatedAmount),
                    ApprovedCount = g.Sum(r => r.ApprovedCount), ApprovedAmount = g.Sum(r => r.ApprovedAmount),
                    CompletedCount = g.Sum(r => r.CompletedCount), CompletedAmount = g.Sum(r => r.CompletedAmount),
                    ClosedCount = g.Sum(r => r.ClosedCount), ClosedAmount = g.Sum(r => r.ClosedAmount), Balance = g.Sum(r => r.Balance)
                });
            }
        else
            bySg.AddRange(dto.BySalesGroup.Where(r => gkam.Contains(r.SalesGroupId) || MyArea(r)));
        var byChain = dto.ByChain.Where(r => gkam.Contains(r.SalesGroupId) || MyChain(r)).ToList();

        var notes = new List<string>();
        if (nsm) notes.Add("Every sales group's total budget (NSM)");
        if (gkam.Count > 0) notes.Add("Your sales group(s): " + string.Join(", ", groups.Where(g => gkam.Contains(g.Id)).Select(g => g.Code)));
        var acc = mine.Where(v => !gkam.Contains(v.SalesGroupId))
            .Select(v => v.ChainId is int c ? chains.FirstOrDefault(x => x.Id == c)?.Name : areas.FirstOrDefault(x => x.Id == v.AreaId)?.Name)
            .Where(n => n is not null).Distinct().ToList();
        if (acc.Count > 0) notes.Add("Your accounts: " + string.Join(", ", acc));

        dto.BySalesGroup = bySg;
        dto.ByChain = byChain;
        dto.Scope = notes.Count > 0 ? "limited" : "none";
        dto.ScopeNote = notes.Count > 0 ? string.Join(" · ", notes)
            : "No budget is shared with you yet. Ask Trade Marketing to assign your accounts.";
    }

    private static decimal? Budget(List<TasafBudget> budgets, int groupId, int? chainId, int? areaId) =>
        budgets.FirstOrDefault(b => b.SalesGroupId == groupId && b.ChainId == chainId && b.AreaId == areaId)?.Amount;

    /// <summary>Adds up the TASAFs; share = the part of a TASAF's amount that belongs to this row (chains / areas split evenly).</summary>
    private static TasafDashboardRowDto Row(TasafSalesGroup g, IEnumerable<Item> list, Func<Item, decimal> share, decimal? budget)
    {
        var r = new TasafDashboardRowDto
        {
            SalesGroupId = g.Id, SalesGroup = g.Code.Length > 0 ? g.Code : g.Name, BudgetEntered = budget, Budget = budget ?? 0
        };
        foreach (var t in list)
        {
            var s = share(t);
            r.CreatedCount++; r.CreatedAmount += t.Total * s;
            if (t.Status is TasafStatus.Approved or TasafStatus.Completed or TasafStatus.Closed) { r.ApprovedCount++; r.ApprovedAmount += t.Total * s; }
            if (t.Status is TasafStatus.Completed or TasafStatus.Closed) { r.CompletedCount++; r.CompletedAmount += t.TparApproved * s; }
            // Closed = post evaluation approved: its actual cost.
            if (t.Status == TasafStatus.Closed) { r.ClosedCount++; r.ClosedAmount += t.Actual * s; }
        }
        r.CreatedAmount = Math.Round(r.CreatedAmount, 2);
        r.ApprovedAmount = Math.Round(r.ApprovedAmount, 2);
        r.CompletedAmount = Math.Round(r.CompletedAmount, 2);
        r.ClosedAmount = Math.Round(r.ClosedAmount, 2);
        r.Balance = r.Budget - r.ApprovedAmount;
        return r;
    }

    // ── Budget changes: entered by Admin / TMM, take effect on the COO's approval ──

    /// <summary>Enters a change to a year's budgets (amount null or 0 removes it) as a request for approval.</summary>
    public async Task<string?> SaveBudgetsAsync(SaveTasafBudgetsDto dto)
    {
        if (!CanEditBudget) return "Only Admin and the Trade Marketing Manager can enter budgets.";
        if (dto.Year is < 2000 or > 2100) return "Pick a valid year.";
        var reason = (dto.Reason ?? "").Trim();
        if (reason.Length == 0) return "Give the reason for the budget change (it goes to the approver).";
        if (reason.Length > 500) reason = reason[..500];
        var open = await db.TasafBudgetChanges.AsNoTracking()
            .FirstOrDefaultAsync(c => c.Year == dto.Year && c.Status == TasafBudgetChangeStatus.Pending);
        if (open is not null)
            return $"A budget change for {dto.Year} is already waiting for approval (#{open.Id}). It must be approved, rejected or cancelled first.";

        var existing = await db.TasafBudgets.AsNoTracking().Where(b => b.Year == dto.Year).ToListAsync();
        var groups = await db.TasafSalesGroups.AsNoTracking().ToDictionaryAsync(g => g.Id);
        var chains = await db.TasafChains.AsNoTracking().ToDictionaryAsync(c => c.Id);
        var areas = await db.TasafAreas.AsNoTracking().ToDictionaryAsync(a => a.Id);
        var change = new TasafBudgetChange
        {
            Year = dto.Year, Reason = reason, RequestedByUserId = Me, RequestedByName = await NameAsync(Me), RequestedAt = DateTime.UtcNow
        };
        foreach (var i in dto.Items.GroupBy(i => (i.SalesGroupId, i.ChainId, i.AreaId)).Select(g => g.Last()))
        {
            if (i.ChainId is not null && i.AreaId is not null) return "A budget is per chain or per area, not both.";
            if (i.Amount is < 0) return "A budget can't be negative.";
            if (i.Amount is decimal a && decimal.Round(a, 2) != a) return "Budgets can have at most 2 decimals.";
            if (!groups.TryGetValue(i.SalesGroupId, out var g)) return "Unknown sales group.";
            if (i.ChainId is int cid && !chains.ContainsKey(cid)) return "Unknown account chain.";
            if (i.AreaId is int aid && !areas.ContainsKey(aid)) return "Unknown area.";
            var old = existing.FirstOrDefault(b => b.SalesGroupId == i.SalesGroupId && b.ChainId == i.ChainId && b.AreaId == i.AreaId)?.Amount;
            var want = i.Amount is null or 0 ? null : i.Amount;
            if (old == want) continue;
            var label = (g.Code.Length > 0 ? g.Code : g.Name) + " – "
                + (i.ChainId is int c ? chains[c].Name : i.AreaId is int ar ? areas[ar].Name : "(sales group)");
            change.Lines.Add(new TasafBudgetChangeLine
            {
                SalesGroupId = i.SalesGroupId, ChainId = i.ChainId, AreaId = i.AreaId,
                Label = label.Length > 200 ? label[..200] : label, OldAmount = old, NewAmount = want
            });
        }
        if (change.Lines.Count == 0) return "No budget was changed.";
        db.TasafBudgetChanges.Add(change);
        await db.SaveChangesAsync();

        var up = change.Lines.Sum(l => l.NewAmount ?? 0) - change.Lines.Sum(l => l.OldAmount ?? 0);
        await NotifyAsync((await UsersWithPermissionAsync("tasaf-budget-approve")).Where(id => id != Me),
            $"TASAF budget change for {dto.Year} to approve",
            $"{change.RequestedByName}: {change.Lines.Count} budget line(s), {(up >= 0 ? "+" : "")}{up:N2}. Reason: {reason}", change.Id);
        return null;
    }

    public async Task<List<TasafBudgetChangeDto>?> GetChangesAsync(int year)
    {
        if (!SeesChanges) return null;
        var list = await db.TasafBudgetChanges.AsNoTracking().Include(c => c.Lines)
            .Where(c => c.Year == year).OrderByDescending(c => c.Id).ToListAsync();
        return list.Select(ToDto).ToList();
    }

    /// <summary>Approves a pending change: its amounts take effect now.</summary>
    public async Task<string?> ApproveChangeAsync(int id, TasafBudgetDecisionDto dto)
    {
        if (!CanApproveBudget) return "Only the budget approver can approve budget changes.";
        var c = await db.TasafBudgetChanges.Include(x => x.Lines).FirstOrDefaultAsync(x => x.Id == id);
        if (c is null) return "Budget change not found.";
        if (c.Status != TasafBudgetChangeStatus.Pending) return $"This budget change is already {c.Status.ToLowerInvariant()}.";
        if (c.RequestedByUserId == Me) return "You can't approve your own budget change.";
        var rows = await db.TasafBudgets.Where(b => b.Year == c.Year).ToListAsync();
        var by = await NameAsync(Me);
        foreach (var l in c.Lines)
        {
            var row = rows.FirstOrDefault(b => b.SalesGroupId == l.SalesGroupId && b.ChainId == l.ChainId && b.AreaId == l.AreaId);
            if (row?.Amount != l.OldAmount)
                return $"The budget for {l.Label} changed since this request was entered ({row?.Amount ?? 0:N2} now). Reject it and enter the change again.";
        }
        var stamp = $"{c.RequestedByName} (approved by {by})";
        if (stamp.Length > 100) stamp = stamp[..100];
        foreach (var l in c.Lines)
        {
            var row = rows.FirstOrDefault(b => b.SalesGroupId == l.SalesGroupId && b.ChainId == l.ChainId && b.AreaId == l.AreaId);
            if (l.NewAmount is null) { if (row is not null) db.TasafBudgets.Remove(row); continue; }
            if (row is null)
                db.TasafBudgets.Add(new TasafBudget { Year = c.Year, SalesGroupId = l.SalesGroupId, ChainId = l.ChainId, AreaId = l.AreaId,
                    Amount = l.NewAmount.Value, UpdatedAt = DateTime.UtcNow, UpdatedBy = stamp });
            else { row.Amount = l.NewAmount.Value; row.UpdatedAt = DateTime.UtcNow; row.UpdatedBy = stamp; }
        }
        Decide(c, TasafBudgetChangeStatus.Approved, by, dto.Comment);
        await db.SaveChangesAsync();
        await NotifyAsync([c.RequestedByUserId], $"TASAF budget change for {c.Year} approved",
            $"{by} approved your budget change ({c.Lines.Count} line(s)); the dashboard shows the new amounts.{Said(dto.Comment)}", c.Id);
        return null;
    }

    public async Task<string?> RejectChangeAsync(int id, TasafBudgetDecisionDto dto)
    {
        if (!CanApproveBudget) return "Only the budget approver can reject budget changes.";
        if (string.IsNullOrWhiteSpace(dto.Comment)) return "Give the reason for rejecting.";
        var c = await db.TasafBudgetChanges.Include(x => x.Lines).FirstOrDefaultAsync(x => x.Id == id);
        if (c is null) return "Budget change not found.";
        if (c.Status != TasafBudgetChangeStatus.Pending) return $"This budget change is already {c.Status.ToLowerInvariant()}.";
        if (c.RequestedByUserId == Me) return "Cancel your own budget change instead.";
        var by = await NameAsync(Me);
        Decide(c, TasafBudgetChangeStatus.Rejected, by, dto.Comment);
        await db.SaveChangesAsync();
        await NotifyAsync([c.RequestedByUserId], $"TASAF budget change for {c.Year} rejected",
            $"{by} rejected your budget change; the budgets stay as they were.{Said(dto.Comment)}", c.Id);
        return null;
    }

    /// <summary>The one who entered it (or an Admin) withdraws a pending change.</summary>
    public async Task<string?> CancelChangeAsync(int id)
    {
        var c = await db.TasafBudgetChanges.FirstOrDefaultAsync(x => x.Id == id);
        if (c is null) return "Budget change not found.";
        if (c.Status != TasafBudgetChangeStatus.Pending) return $"This budget change is already {c.Status.ToLowerInvariant()}.";
        if (c.RequestedByUserId != Me && !IsAdmin) return "Only the one who entered it can cancel this budget change.";
        Decide(c, TasafBudgetChangeStatus.Cancelled, await NameAsync(Me), null);
        await db.SaveChangesAsync();
        return null;
    }

    private void Decide(TasafBudgetChange c, string status, string by, string? comment)
    {
        c.Status = status; c.DecidedByUserId = Me > 0 ? Me : null; c.DecidedByName = by.Length > 200 ? by[..200] : by; c.DecidedAt = DateTime.UtcNow;
        var t = (comment ?? "").Trim(); c.DecisionComment = t.Length > 500 ? t[..500] : t;
    }

    private static string Said(string? comment) => string.IsNullOrWhiteSpace(comment) ? "" : $" Comment: {comment.Trim()}";

    private TasafBudgetChangeDto ToDto(TasafBudgetChange c) => new()
    {
        Id = c.Id, Year = c.Year, Status = c.Status, Reason = c.Reason, RequestedByName = c.RequestedByName, RequestedAt = c.RequestedAt,
        DecidedByName = c.DecidedByName, DecidedAt = c.DecidedAt, DecisionComment = c.DecisionComment,
        CanApprove = c.Status == TasafBudgetChangeStatus.Pending && CanApproveBudget && c.RequestedByUserId != Me,
        CanCancel = c.Status == TasafBudgetChangeStatus.Pending && (c.RequestedByUserId == Me || IsAdmin),
        Lines = c.Lines.OrderBy(l => l.Id).Select(l => new TasafBudgetChangeLineDto { Label = l.Label, OldAmount = l.OldAmount, NewAmount = l.NewAmount }).ToList()
    };

    // ── KAM accounts (who sees which budget lines) ──

    public async Task<TasafBudgetAccessDto?> GetAccessAsync()
    {
        if (!CanEditBudget) return null;
        var groups = await db.TasafSalesGroups.AsNoTracking().Where(g => g.IsActive).OrderBy(g => g.SortOrder).ThenBy(g => g.Id).ToListAsync();
        var chains = await db.TasafChains.AsNoTracking().Where(c => c.IsActive).OrderBy(c => c.SortOrder).ThenBy(c => c.Id).ToListAsync();
        var areas = await db.TasafAreas.AsNoTracking().Where(a => a.IsActive).OrderBy(a => a.SortOrder).ThenBy(a => a.Id).ToListAsync();
        var options = new List<TasafBudgetAccountDto>();
        foreach (var g in groups)
        {
            var code = g.Code.Length > 0 ? g.Code : g.Name;
            if (g.DashboardByArea)
            {
                var own = g.AreaNames.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                    .ToHashSet(StringComparer.OrdinalIgnoreCase);
                options.AddRange(areas.Where(a => own.Count == 0 || own.Contains(a.Name))
                    .Select(a => new TasafBudgetAccountDto { SalesGroupId = g.Id, AreaId = a.Id, Label = $"{code} – {a.Name}" }));
            }
            options.AddRange(chains.Where(c => c.SalesGroupId == g.Id)
                .Select(c => new TasafBudgetAccountDto { SalesGroupId = g.Id, ChainId = c.Id, Label = $"{code} – {c.Name}" }));
        }
        var members = await db.TasafSalesGroupUsers.AsNoTracking()
            .Where(m => m.User!.IsActive)
            .Select(m => new { m.UserId, m.User!.FirstName, m.User.LastName, Group = m.SalesGroup!.Code }).ToListAsync();
        var viewers = await db.TasafBudgetViewers.AsNoTracking().ToListAsync();
        var users = members.GroupBy(m => m.UserId).Select(g => new TasafBudgetViewerDto
        {
            UserId = g.Key, Name = $"{g.First().FirstName} {g.First().LastName}".Trim(),
            SalesGroups = string.Join(", ", g.Select(m => m.Group).Distinct()),
            Accounts = viewers.Where(v => v.UserId == g.Key)
                .Select(v => options.FirstOrDefault(o => o.SalesGroupId == v.SalesGroupId && o.ChainId == v.ChainId && o.AreaId == v.AreaId)
                             ?? new TasafBudgetAccountDto { SalesGroupId = v.SalesGroupId, ChainId = v.ChainId, AreaId = v.AreaId, Label = "(inactive)" })
                .ToList()
        }).OrderBy(u => u.SalesGroups).ThenBy(u => u.Name).ToList();
        return new TasafBudgetAccessDto { Users = users, Options = options };
    }

    /// <summary>Replaces a KAM's accounts (Admin / TMM).</summary>
    public async Task<string?> SaveAccessAsync(int userId, SaveTasafBudgetViewerDto dto)
    {
        if (!CanEditBudget) return "Only Admin and the Trade Marketing Manager can assign accounts.";
        if (!await db.Users.AnyAsync(u => u.Id == userId && u.IsActive)) return "User not found or inactive.";
        foreach (var a in dto.Accounts)
        {
            if ((a.ChainId is null) == (a.AreaId is null)) return "An account is a chain or an area.";
            if (!await db.TasafSalesGroups.AnyAsync(g => g.Id == a.SalesGroupId)) return "Unknown sales group.";
            if (a.ChainId is int c && !await db.TasafChains.AnyAsync(x => x.Id == c)) return "Unknown account chain.";
            if (a.AreaId is int ar && !await db.TasafAreas.AnyAsync(x => x.Id == ar)) return "Unknown area.";
        }
        db.TasafBudgetViewers.RemoveRange(await db.TasafBudgetViewers.Where(v => v.UserId == userId).ToListAsync());
        foreach (var a in dto.Accounts.DistinctBy(a => (a.SalesGroupId, a.ChainId, a.AreaId)))
            db.TasafBudgetViewers.Add(new TasafBudgetViewer { UserId = userId, SalesGroupId = a.SalesGroupId, ChainId = a.ChainId, AreaId = a.AreaId });
        await db.SaveChangesAsync();
        return null;
    }

    // ── helpers ──

    private async Task<string> NameAsync(int userId)
    {
        var u = await db.Users.AsNoTracking().Where(x => x.Id == userId).Select(x => new { x.FirstName, x.LastName, x.Username }).FirstOrDefaultAsync();
        var n = u is null ? "" : $"{u.FirstName} {u.LastName}".Trim();
        return n.Length > 0 ? n : u?.Username ?? User?.FindFirstValue(ClaimTypes.Name) ?? "system";
    }

    /// <summary>Active users holding a permission, Admin-role users left out (they hold everything).</summary>
    private Task<List<int>> UsersWithPermissionAsync(string key) => db.Users.Where(x => x.IsActive
            && db.UserRoles.Any(ur => ur.UserId == x.Id && db.RolePermissions.Any(rp => rp.RoleId == ur.RoleId && rp.Permission.Key == key))
            && !db.UserRoles.Any(ur => ur.UserId == x.Id && ur.Role.Name == "Admin"))
        .Select(x => x.Id).ToListAsync();

    /// <summary>Bell + e-mail; a failure never undoes the step.</summary>
    private async Task NotifyAsync(IEnumerable<int> to, string title, string message, int changeId)
    {
        try { await notifications.SendAsync(to.Select(x => (int?)x), title, message, Link, "tasafBudgetChange", changeId); }
        catch { /* the change is saved; a missed notification isn't worth failing it */ }
    }
}
