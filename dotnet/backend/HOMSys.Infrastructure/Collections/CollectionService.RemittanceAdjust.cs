using HOMSys.Application.DTOs.Collections;
using HOMSys.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace HOMSys.Infrastructure.Collections;

/// <summary>
/// "Escalate for adjustment" (user 2026-12-03): on an RA line table the Custodian Verifier ticks Needs-review lines of a CR,
/// gives each a remark and escalates them. CNC Manager (collections-ra-adjust) approves first, then the Finance Manager
/// (collections-manage); on the final approval the lines are accepted: applied at min(Net, Expected amt.) — Expected =
/// open balance − CEWT − other deductions — and the rest stays unapplied on the CR (the customer's excess). Reject (either
/// stage, comment required) or Cancel (the encoder) puts them back to Needs review. FoxPro documents for the adjustment
/// come later (user); until then a CR with an excess can't be posted to HOMS (on-account has no GL there yet).
/// </summary>
public partial class CollectionService
{
    private const string RaLink = "/collections/remittance";

    private static bool Same(string? a, string? b) => string.Equals(a, b, StringComparison.OrdinalIgnoreCase);

    /// <summary>Lines of a CR still waiting in a request.</summary>
    private static int PendingAdjust(Collection c) => c.RemittanceLines.Count(l => l.AdjustStatus == RemittanceAdjustStatus.Pending);

    /// <summary>What the accepted lines leave unapplied on the CR (their Net − what they apply).</summary>
    private static decimal Excess(Collection c) =>
        c.RemittanceLines.Where(l => l.IsAccepted && !IsClear(l.Flags)).Sum(l => l.Net - (l.AcceptedAmount ?? 0));

    /// <summary>Each line's invoice open balance for this CR: total + posted RFCs − every other live receipt.</summary>
    private async Task<Dictionary<int, decimal>> OpenBalancesAsync(Collection c)
    {
        var invs = c.RemittanceLines.Where(l => l.PostedInvoice is not null).Select(l => l.PostedInvoice!).DistinctBy(i => i.Id).ToList();
        var paid = await PaidAsync(invs.Select(i => i.Id).ToList(), c.Id == 0 ? null : c.Id);
        return invs.ToDictionary(i => i.Id, i => Balance(i, paid.GetValueOrDefault(i.Id)));
    }

    /// <summary>Expected amt. of a line (the page's column): open balance − CEWT − other; null without an invoice.</summary>
    private static decimal? ExpectedOf(RemittanceLine l, Dictionary<int, decimal> open) =>
        l.PostedInvoiceId is { } id && open.TryGetValue(id, out var b) ? b - l.Cewt - l.Other : null;

    private Task<List<int>> UsersWithPermissionAsync(string key) => db.Users.Where(x => x.IsActive
            && db.UserRoles.Any(ur => ur.UserId == x.Id && db.RolePermissions.Any(rp => rp.RoleId == ur.RoleId && rp.Permission.Key == key))
            && !db.UserRoles.Any(ur => ur.UserId == x.Id && ur.Role.Name == "Admin"))
        .Select(x => x.Id).ToListAsync();

    /// <summary>Bell + e-mail; a failure never undoes the step.</summary>
    private async Task NotifyAsync(IEnumerable<int?> to, string title, string message, int raId)
    {
        try { await notifications.SendAsync(to, title, message, RaLink, "remittance", raId); }
        catch { /* the step is saved; a missed notification isn't worth failing it */ }
    }

    private static string LinesText(RemittanceAdjustment a) =>
        $"CR {a.ReceiptNo}: {a.Lines.Count} line(s), net {a.Lines.Sum(x => x.Net):N2}";

    public static List<RemittanceAdjustRemarkDto> AdjustRemarks() =>
        RemittanceAdjustRemarks.All.Select(x => new RemittanceAdjustRemarkDto(x.Code, x.Label)).ToList();

    private static RemittanceAdjustmentDto AdjToDto(CollectionUser u, RemittanceAdjustment a, string chain) => new(
        a.Id, a.RemittanceId, a.CollectionId, a.ReceiptNo, chain, a.Status.ToString(), a.Note,
        a.RequestedBy, Utc(a.RequestedAt), a.CncBy, a.CncAt is { } ca ? Utc(ca) : null, a.CncComment,
        a.FinanceBy, a.FinanceAt is { } fa ? Utc(fa) : null, a.FinanceComment, a.ClosedBy, a.ClosedAt is { } cl ? Utc(cl) : null, a.CloseReason,
        a.Lines.Sum(x => x.Net), a.Lines.Sum(x => Math.Max(0, Math.Min(x.Net, x.Expected ?? 0))),
        a.Lines.OrderBy(x => x.RowNo).Select(x => new RemittanceAdjustmentLineDto(x.RemittanceLineId, x.RowNo, x.DocNo, x.CustKey, x.CustName,
            Split(x.Flags).ToList(), x.Net, x.OpenBalance, x.Expected, x.Remark, RemittanceAdjustRemarks.Label(x.Remark) ?? x.Remark)).ToList(),
        CanApproveCnc: u.CanApproveRaAdjust && a.Status == RemittanceAdjustmentStatus.ForCnc && !Same(a.RequestedBy, u.Name),
        CanApproveFinance: u.CanManage && a.Status == RemittanceAdjustmentStatus.ForFinance && !Same(a.RequestedBy, u.Name) && !Same(a.CncBy, u.Name),
        CanReject: (a.Status == RemittanceAdjustmentStatus.ForCnc && u.CanApproveRaAdjust) || (a.Status == RemittanceAdjustmentStatus.ForFinance && u.CanManage),
        CanCancel: a.IsOpen && u.CanEncodeRa);

    // ── escalate / cancel (Custodian Verifier) ──────────────────────────────

    public async Task<(RemittanceDto? dto, string? error)> EscalateAdjustmentAsync(CollectionUser u, int id, int crId, EscalateAdjustmentDto dto)
    {
        var (ra, gate) = await LoadEditableRaAsync(u, id);
        if (ra is null) return (null, gate);
        var c = ra.Collections.FirstOrDefault(x => x.Id == crId && Live(x));
        if (c is null) return (null, "CR not found on this Remittance Advice.");
        if (ra.Adjustments.Any(a => a.CollectionId == c.Id && a.IsOpen))
            return (null, $"CR {c.ReceiptNo} already has an adjustment waiting for approval — cancel it first to change it.");
        var picks = (dto.Lines ?? []).DistinctBy(x => x.LineId).ToList();
        if (picks.Count == 0) return (null, "Tick the lines to proceed with payment.");

        var open = await OpenBalancesAsync(c);
        var adj = new RemittanceAdjustment
        {
            RemittanceId = ra.Id, CollectionId = c.Id, ReceiptNo = c.ReceiptNo, RequestedBy = u.Name, RequestedById = u.Id,
            Note = dto.Note?.Trim() is { Length: > 0 } n ? n[..Math.Min(n.Length, 500)] : null,
        };
        var lines = new List<RemittanceLine>();
        foreach (var p in picks)
        {
            var l = c.RemittanceLines.FirstOrDefault(x => x.Id == p.LineId);
            if (l is null) return (null, "A ticked line isn't on this CR any more — refresh the page.");
            var label = $"Invoice {(l.DocNo == 0 ? l.BirSeries : l.DocNo.ToString())} (row {l.RowNo})";
            if (IsClear(l.Flags)) return (null, $"{label} already matches its invoice — only Needs-review lines are escalated.");
            if (Split(l.Flags).Contains(RemittanceFlags.Fetching)) return (null, $"{label} is still being fetched from HO — wait for it.");
            if (l.AdjustStatus is not null) return (null, $"{label} is already {(l.IsAccepted ? "accepted" : "in a request")}.");
            if (RemittanceAdjustRemarks.Label(p.Remark) is null) return (null, $"{label}: choose the remark.");
            adj.Lines.Add(new RemittanceAdjustmentLine
            {
                RemittanceLineId = l.Id, RowNo = l.RowNo, DocNo = l.DocNo, CustKey = l.CustKey,
                CustName = l.PostedInvoice?.CustName is { } cn ? cn[..Math.Min(cn.Length, 100)] : null,
                Flags = l.Flags, Net = l.Net,
                OpenBalance = l.PostedInvoiceId is { } pid && open.TryGetValue(pid, out var b) ? b : null,
                Expected = ExpectedOf(l, open), Remark = p.Remark,
            });
            l.AdjustStatus = RemittanceAdjustStatus.Pending;
            l.AdjustRemark = p.Remark;
            lines.Add(l);
        }
        ra.Adjustments.Add(adj);
        RaHistory(ra, "Adjustment requested", null, null, LinesText(adj) + (adj.Note is null ? "" : $" — {adj.Note}"), u.Name);
        await db.SaveChangesAsync();
        foreach (var l in lines) l.AdjustmentId = adj.Id;

        var result = await SaveRaAndReturnAsync(u, ra, ra.DepositBatchId);
        if (result.error is null)
            await NotifyAsync((await UsersWithPermissionAsync("collections-ra-adjust")).Select(x => (int?)x),
                "RA adjustment for your approval",
                $"Remittance Advice #{ra.Id} ({ra.ChainName}) · {LinesText(adj)} — requested by {u.Name}.", ra.Id);
        return result;
    }

    public async Task<(RemittanceDto? dto, string? error)> CancelAdjustmentAsync(CollectionUser u, int adjId, string? reason)
    {
        if (!u.CanEncodeRa) return (null, "Only a Custodian Verifier can cancel an adjustment request.");
        var (ra, adj, gate) = await LoadAdjustmentAsync(adjId);
        if (ra is null || adj is null) return (null, gate);
        if (!adj.IsOpen) return (null, $"This adjustment is already {adj.Status}.");
        Close(ra, adj, RemittanceAdjustmentStatus.Cancelled, reason?.Trim(), u.Name);
        RaHistory(ra, "Adjustment cancelled", null, null, LinesText(adj) + (adj.CloseReason is null ? "" : $" — {adj.CloseReason}"), u.Name);
        return await SaveRaAndReturnAsync(u, ra, ra.DepositBatchId);
    }

    // ── approve / reject (CNC Manager → Finance Manager) ────────────────────

    public async Task<(RemittanceDto? dto, string? error)> ApproveAdjustmentAsync(CollectionUser u, int adjId, string? comment)
    {
        var (ra, adj, gate) = await LoadAdjustmentAsync(adjId);
        if (ra is null || adj is null) return (null, gate);
        comment = comment?.Trim() is { Length: > 0 } cm ? cm[..Math.Min(cm.Length, 500)] : null;
        if (Same(adj.RequestedBy, u.Name)) return (null, "You requested this adjustment — another approver has to sign it.");

        if (adj.Status == RemittanceAdjustmentStatus.ForCnc)
        {
            if (!u.CanApproveRaAdjust) return (null, "Only the CNC Manager signs this step.");
            adj.Status = RemittanceAdjustmentStatus.ForFinance;
            adj.CncAt = DateTime.UtcNow;
            adj.CncBy = u.Name;
            adj.CncComment = comment;
            RaHistory(ra, "Adjustment CNC approved", null, null, LinesText(adj) + (comment is null ? "" : $" — {comment}"), u.Name);
            var r1 = await SaveRaAndReturnAsync(u, ra, ra.DepositBatchId);
            if (r1.error is null)
            {
                await NotifyAsync((await UsersWithPermissionAsync("collections-manage")).Select(x => (int?)x),
                    "RA adjustment for your approval",
                    $"Remittance Advice #{ra.Id} ({ra.ChainName}) · {LinesText(adj)} — approved by the CNC Manager ({u.Name}).", ra.Id);
                await NotifyAsync([adj.RequestedById], "RA adjustment: CNC Manager approved",
                    $"Remittance Advice #{ra.Id} · {LinesText(adj)} — now with the Finance Manager.", ra.Id);
            }
            return r1;
        }

        if (adj.Status != RemittanceAdjustmentStatus.ForFinance) return (null, $"This adjustment is already {adj.Status}.");
        if (!u.CanManage) return (null, "Only the Finance Manager signs this step.");
        if (Same(adj.CncBy, u.Name)) return (null, "You signed the CNC step — the Finance Manager's approval has to be someone else.");
        if (!Editable(ra)) return (null, $"Remittance Advice #{ra.Id} is {ra.VerificationStatus}; its lines can't be accepted now.");
        var c = ra.Collections.FirstOrDefault(x => x.Id == adj.CollectionId && Live(x));
        if (c is null) return (null, $"CR {adj.ReceiptNo} is no longer on the Remittance Advice.");

        adj.Status = RemittanceAdjustmentStatus.Approved;
        adj.FinanceAt = DateTime.UtcNow;
        adj.FinanceBy = u.Name;
        adj.FinanceComment = comment;
        foreach (var l in c.RemittanceLines.Where(l => l.AdjustmentId == adj.Id))
            l.AdjustStatus = RemittanceAdjustStatus.Approved;
        // The validators now let the accepted lines through: re-check against today's balances and re-apply the CR.
        await ResolveLinesAsync(c, ra);
        if (await RebuildCrAsync(u, ra, c, c.Amount) is { } error) return (null, error);
        RaHistory(ra, "Adjustment approved", null, null,
            $"{LinesText(adj)} accepted · unapplied {Excess(c):N2}" + (comment is null ? "" : $" — {comment}"), u.Name);
        var r2 = await SaveRaAndReturnAsync(u, ra, ra.DepositBatchId);
        if (r2.error is null)
            await NotifyAsync([adj.RequestedById], "RA adjustment approved",
                $"Remittance Advice #{ra.Id} · {LinesText(adj)} — accepted by the Finance Manager ({u.Name}). Submit the RA when ready.", ra.Id);
        return r2;
    }

    public async Task<(RemittanceDto? dto, string? error)> RejectAdjustmentAsync(CollectionUser u, int adjId, string? comment)
    {
        var (ra, adj, gate) = await LoadAdjustmentAsync(adjId);
        if (ra is null || adj is null) return (null, gate);
        if (adj.Status == RemittanceAdjustmentStatus.ForCnc && !u.CanApproveRaAdjust) return (null, "Only the CNC Manager decides this step.");
        if (adj.Status == RemittanceAdjustmentStatus.ForFinance && !u.CanManage) return (null, "Only the Finance Manager decides this step.");
        if (!adj.IsOpen) return (null, $"This adjustment is already {adj.Status}.");
        comment = comment?.Trim();
        if (string.IsNullOrEmpty(comment)) return (null, "Give the reason for rejecting it.");
        var stage = adj.Status == RemittanceAdjustmentStatus.ForCnc ? "CNC Manager" : "Finance Manager";
        Close(ra, adj, RemittanceAdjustmentStatus.Rejected, comment, u.Name);
        RaHistory(ra, "Adjustment rejected", null, null, $"{LinesText(adj)} — {stage}: {adj.CloseReason}", u.Name);
        var result = await SaveRaAndReturnAsync(u, ra, ra.DepositBatchId);
        if (result.error is null)
            await NotifyAsync([adj.RequestedById], "RA adjustment rejected",
                $"Remittance Advice #{ra.Id} · {LinesText(adj)} — rejected by the {stage} ({u.Name}): {adj.CloseReason}", ra.Id);
        return result;
    }

    /// <summary>Rejected / cancelled: the lines go back to Needs review.</summary>
    private static void Close(Remittance ra, RemittanceAdjustment adj, RemittanceAdjustmentStatus status, string? reason, string by)
    {
        adj.Status = status;
        adj.ClosedAt = DateTime.UtcNow;
        adj.ClosedBy = by;
        adj.CloseReason = reason is { Length: > 0 } ? reason[..Math.Min(reason.Length, 500)] : null;
        foreach (var l in ra.Collections.SelectMany(c => c.RemittanceLines).Where(l => l.AdjustmentId == adj.Id))
        {
            l.AdjustStatus = null;
            l.AdjustRemark = null;
            l.AdjustmentId = null;
            l.AcceptedAmount = null;
        }
    }

    private async Task<(Remittance? ra, RemittanceAdjustment? adj, string? error)> LoadAdjustmentAsync(int adjId)
    {
        var raId = await db.RemittanceAdjustments.Where(a => a.Id == adjId).Select(a => (int?)a.RemittanceId).FirstOrDefaultAsync();
        if (raId is null) return (null, null, "Adjustment request not found.");
        var ra = await LoadRaAsync(raId.Value);
        var adj = ra?.Adjustments.FirstOrDefault(a => a.Id == adjId);
        return ra is null || adj is null ? (null, null, "Adjustment request not found.") : (ra, adj, null);
    }

    // ── "For adjustment" list (CNC Manager / Finance Manager) ───────────────

    /// <summary>status: "open" (default: waiting for CNC or Finance), ForCnc, ForFinance, Approved, Rejected, Cancelled, "all".</summary>
    public async Task<List<RemittanceAdjustmentDto>> ListAdjustmentsAsync(CollectionUser u, string? status)
    {
        if (!(u.CanApproveRaAdjust || u.CanManage || u.CanEncodeRa)) return [];
        var q = db.RemittanceAdjustments.AsQueryable();
        if (Enum.TryParse<RemittanceAdjustmentStatus>(status, true, out var st)) q = q.Where(a => a.Status == st);
        else if (!string.Equals(status, "all", StringComparison.OrdinalIgnoreCase))
            q = q.Where(a => a.Status == RemittanceAdjustmentStatus.ForCnc || a.Status == RemittanceAdjustmentStatus.ForFinance);
        var rows = await q.Include(a => a.Lines).Include(a => a.Remittance)
            .OrderByDescending(a => a.Id).Take(500).AsSplitQuery().ToListAsync();
        return rows.Select(a => AdjToDto(u, a, a.Remittance.ChainName)).ToList();
    }
}
