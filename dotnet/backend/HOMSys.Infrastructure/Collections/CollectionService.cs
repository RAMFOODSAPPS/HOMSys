using HOMSys.Application.DTOs.Collections;
using HOMSys.Application.Interfaces;
using HOMSys.Application.Services;
using HOMSys.Domain.Entities;
using HOMSys.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace HOMSys.Infrastructure.Collections;

/// <summary>
/// Branch collection encoding (Invoice Custodian): draft -> attach receipt -> submit for verification.
/// Invoice balances are computed here from the SL-mirrored PostedInvoices — never from arof4win.
/// </summary>
public partial class CollectionService(AppDbContext db, IAttachmentStore store, BankMatchService matcher, HomsPostingService homs,
    InvoiceSyncRequestService invoiceRequests, IConfiguration config, RfcFollowUpService rfcLinks, NotificationService notifications)
{
    public const long MaxAttachmentBytes = 10 * 1024 * 1024;
    private const int MaxAttachments = 20;

    private static DateOnly Today => AnalyticsService.TodayPh();
    private static DateTime Utc(DateTime d) => DateTime.SpecifyKind(d, DateTimeKind.Utc);

    // ── access ──────────────────────────────────────────────────────────────

    /// <summary>Encode/edit: the custodian's assigned sites; Finance Manager and Custodian Verifier: any site.</summary>
    private async Task<bool> CanWriteSiteAsync(CollectionUser u, int siteId) =>
        u.CanManage || u.CanEncodeRa || (u.CanEncode && await db.UserBranches.AnyAsync(b => b.UserId == u.Id && b.SiteId == siteId));

    /// <summary>Read: assigned sites, or any site for finance (verify/manage), the CNC Verifier and the CNC Viewer.</summary>
    private async Task<bool> CanReadSiteAsync(CollectionUser u, int siteId) =>
        u.CanVerify || u.CanConfirmPdc || u.CanView || await CanWriteSiteAsync(u, siteId);

    /// <summary>A live PDC is on this slip: its bank match is confirmed by the CNC Verifier only (that posts the JV).</summary>
    private Task<bool> PdcSlipAsync(int batchId) =>
        db.Collections.AnyAsync(x => x.DepositBatchId == batchId && x.PaymentMode == PaymentMode.PostDatedCheck
                                     && x.VerificationStatus != VerificationStatus.Voided);

    public async Task<List<CollectionSiteDto>> GetMySitesAsync(CollectionUser u)
    {
        var q = db.Sites.Where(s => s.IsActive);
        if (!u.CanManage && !u.CanVerify && !u.CanConfirmPdc && !u.CanTagPdc && !u.CanEncodeRa && !u.CanView)
            q = q.Where(s => db.UserBranches.Any(b => b.UserId == u.Id && b.SiteId == s.Id));
        var sites = await q.OrderBy(s => s.Name).Select(s => new CollectionSiteDto(s.Id, s.Code, s.Name)).ToListAsync();
        // Only branches with an SL warehouse can have posted invoices.
        return sites.Where(s => BranchWarehouseMap.Wh(s.Code) is not null).ToList();
    }

    // ── balances ────────────────────────────────────────────────────────────

    /// <summary>Applied + deductions per invoice from live collections (not voided, not a bounced PDC).</summary>
    private async Task<Dictionary<int, decimal>> PaidAsync(ICollection<int> invoiceIds, int? excludeCollectionId = null)
    {
        var paid = new Dictionary<int, decimal>();
        if (invoiceIds.Count == 0) return paid;
        var applied = await db.CollectionInvoices
            .Where(x => invoiceIds.Contains(x.PostedInvoiceId) && x.CollectionId != excludeCollectionId
                        && x.Collection.VerificationStatus != VerificationStatus.Voided && x.Collection.PdcOutcome != PdcOutcome.Bounced)
            .GroupBy(x => x.PostedInvoiceId).Select(g => new { g.Key, Sum = g.Sum(x => x.AmountApplied) }).ToListAsync();
        // A return linked to its RFC counts through the RFC (in RfcTotal), not as a deduction (user 2026-11-24).
        var deducted = await db.CollectionDeductions
            .Where(x => invoiceIds.Contains(x.PostedInvoiceId) && x.CollectionId != excludeCollectionId && x.RfcNo == null
                        && x.Collection.VerificationStatus != VerificationStatus.Voided && x.Collection.PdcOutcome != PdcOutcome.Bounced)
            .GroupBy(x => x.PostedInvoiceId).Select(g => new { g.Key, Sum = g.Sum(x => x.Amount) }).ToListAsync();
        foreach (var a in applied) paid[a.Key] = a.Sum;
        foreach (var d in deducted) paid[d.Key] = paid.GetValueOrDefault(d.Key) + d.Sum;
        return paid;
    }

    private static decimal Balance(PostedInvoice i, decimal paid) => i.Total + i.RfcTotal - paid;

    /// <summary>One invoice's payment history (read-only): RFCs and every collection applied to it, voided and
    /// bounced ones included but flagged as not counted.</summary>
    public async Task<(InvoiceHistoryDto? data, string? error)> InvoiceHistoryAsync(CollectionUser u, int postedInvoiceId)
    {
        var inv = await db.PostedInvoices.Include(i => i.Site).FirstOrDefaultAsync(i => i.Id == postedInvoiceId);
        if (inv?.SiteId is not { } siteId || !await CanReadSiteAsync(u, siteId)) return (null, "Invoice not found.");

        var rfcs = await db.PostedRfcs.Where(r => r.WhseNo == inv.WhseNo && r.InvoiceNo == inv.DocNo)
            .OrderBy(r => r.Id).Select(r => r.Amt).ToListAsync();
        var lines = await db.CollectionInvoices.Where(x => x.PostedInvoiceId == inv.Id)
            .Select(x => new
            {
                x.CollectionId, x.AmountApplied, Site = x.Collection.Site.Code, x.Collection.ReceiptType, x.Collection.ReceiptNo,
                x.Collection.ReceiptDate, x.Collection.PaymentMode, x.Collection.PaymentStatus, x.Collection.CheckNo, x.Collection.CheckDate,
                x.Collection.VerificationStatus, x.Collection.PdcOutcome, x.Collection.CreatedBy,
            }).ToListAsync();
        var deds = (await db.CollectionDeductions.Where(d => d.PostedInvoiceId == inv.Id)
                .Select(d => new { d.CollectionId, d.Type, d.Amount, d.Reference }).ToListAsync())
            .GroupBy(d => d.CollectionId).ToDictionary(g => g.Key, g => g.ToList());

        var today = Today;
        var payments = lines.OrderBy(l => l.ReceiptDate).ThenBy(l => l.CollectionId).Select(l =>
        {
            var mine = deds.GetValueOrDefault(l.CollectionId) ?? [];
            var why = l.VerificationStatus == VerificationStatus.Voided ? "Voided"
                : l.PdcOutcome == PdcOutcome.Bounced ? "Bounced PDC" : null;
            return new InvoicePaymentDto(l.CollectionId, l.Site, l.ReceiptType.ToString(), l.ReceiptNo, l.ReceiptDate,
                l.PaymentMode.ToString(), l.CheckNo, l.CheckDate, l.VerificationStatus.ToString(),
                PdcState(l.PaymentMode, l.PaymentStatus, l.CheckDate, l.PdcOutcome, today), l.CreatedBy,
                l.AmountApplied, mine.Sum(d => d.Amount), mine.Select(d => new InvoiceDeductionDto(d.Type.ToString(), d.Amount, d.Reference)).ToList(),
                why is null, why, l.PaymentStatus.ToString());
        }).ToList();
        // Deductions on a collection that has no applied line for this invoice (shouldn't happen, but never hide money).
        foreach (var (cid, list) in deds.Where(d => lines.All(l => l.CollectionId != d.Key)))
            payments.Add(new InvoicePaymentDto(cid, "", "", $"#{cid}", inv.DocDate, "", null, null, "", null, "", 0, list.Sum(d => d.Amount),
                list.Select(d => new InvoiceDeductionDto(d.Type.ToString(), d.Amount, d.Reference)).ToList(), true, null));

        var paid = (await PaidAsync([inv.Id])).GetValueOrDefault(inv.Id);
        return (new InvoiceHistoryDto(inv.Id, inv.DocNo, inv.DocDate, inv.Site?.Code ?? "", inv.CustKey, inv.CustName, inv.PoNum, inv.Term,
            inv.Total, inv.RfcTotal, rfcs, payments, paid, Balance(inv, paid)), null);
    }

    /// <summary>Posted invoices of a branch, by customer and/or invoice numbers, with open balances.</summary>
    public async Task<(List<OpenInvoiceDto>? data, string? error)> GetInvoicesAsync(
        CollectionUser u, int siteId, string? custKey, IReadOnlyCollection<int>? docNos, bool openOnly)
    {
        if (!await CanReadSiteAsync(u, siteId)) return (null, "You are not assigned to this branch.");
        if (string.IsNullOrWhiteSpace(custKey) && (docNos is null || docNos.Count == 0))
            return (null, "Give a customer key or invoice numbers.");

        var q = db.PostedInvoices.Where(i => i.SiteId == siteId);
        if (!string.IsNullOrWhiteSpace(custKey)) q = q.Where(i => i.CustKey == custKey.Trim());
        if (docNos is { Count: > 0 }) q = q.Where(i => docNos.Contains(i.DocNo));
        // HOMSys holds every invoice in HOMS's A/R file (since 2026-11-12), years of them already paid in HOMS:
        // a customer's open list leaves out what HOMS has closed (null = not from AROF4HO, kept as before).
        if (openOnly) q = q.Where(i => i.HomsBalance == null || i.HomsBalance > 0);
        var invoices = await q.OrderBy(i => i.DocDate).ThenBy(i => i.DocNo).Take(500).ToListAsync();

        var paid = await PaidAsync(invoices.Select(i => i.Id).ToList());
        var free = await rfcLinks.FreeRfcsAsync(invoices.Select(i => i.DocNo).ToList());
        var rows = invoices.Select(i => new OpenInvoiceDto(i.Id, i.DocNo, i.DocDate, i.CustKey, i.CustName, i.Term, i.PoNum,
            i.Total, i.RfcTotal, paid.GetValueOrDefault(i.Id), Balance(i, paid.GetValueOrDefault(i.Id)), i.HomsBalance,
            free.GetValueOrDefault(i.DocNo) ?? []));
        return ((openOnly ? rows.Where(r => r.Balance != 0) : rows).ToList(), null);
    }

    // ── list / get ──────────────────────────────────────────────────────────

    public async Task<List<CollectionListItemDto>> ListAsync(CollectionUser u, int? siteId, string? status)
    {
        var q = db.Collections.AsQueryable();
        if (!u.CanManage && !u.CanVerify && !u.CanEncodeRa && !u.CanView)
            q = q.Where(c => db.UserBranches.Any(b => b.UserId == u.Id && b.SiteId == c.SiteId));
        if (siteId is not null) q = q.Where(c => c.SiteId == siteId);
        if (Enum.TryParse<VerificationStatus>(status, true, out var vs)) q = q.Where(c => c.VerificationStatus == vs);

        var today = Today;
        var rows = await q.OrderByDescending(c => c.Id).Take(2000).Select(c => new
        {
            c.Id, c.SiteId, SiteCode = c.Site.Code, c.ReceiptType, c.ReceiptNo, c.ReceiptDate, c.CustKey, c.CustName,
            c.PaymentMode, c.Amount, c.UnappliedAmount, InvoiceCount = c.Invoices.Count, c.PaymentStatus,
            c.VerificationStatus, c.CheckDate, c.PdcOutcome, Slip = c.DepositBatch != null ? c.DepositBatch.SlipRefNo : null,
            c.CreatedBy, c.CreatedAt, c.SubmittedAt, c.RemittanceId,
            InBms = db.BmsPostedCollections.Any(b => b.CollectionId == c.Id && !b.Removed),
            BankMatch = c.DepositBatch == null || c.DepositBatch.MatchedBankLineId == null ? null
                : c.DepositBatch.MatchConfirmedAt != null ? "Approved" : "Found",
            Homs = c.HomsPostings.Any(p => p.Status == HomsPostingStatus.Failed) ? "Failed"
                : c.HomsPostings.Any(p => p.Status == HomsPostingStatus.Held) ? "Held"
                : c.HomsPostings.Any(p => p.Status == HomsPostingStatus.Pending || p.Status == HomsPostingStatus.Processing) ? "Queued"
                : c.HomsPostings.Any(p => p.Status == HomsPostingStatus.Done) ? "Posted" : null,
            MissingSi = c.VerificationStatus == VerificationStatus.Voided ? 0
                : c.Deductions.Count(d => d.Type == DeductionType.ServiceInvoice && d.AttachmentId == null),
        }).ToListAsync();
        return rows.Select(c => new CollectionListItemDto(c.Id, c.SiteId, c.SiteCode, c.ReceiptType.ToString(), c.ReceiptNo,
            c.ReceiptDate, c.CustKey, c.CustName, c.PaymentMode.ToString(), c.Amount, c.UnappliedAmount, c.InvoiceCount,
            c.PaymentStatus.ToString(), c.VerificationStatus.ToString(),
            PdcState(c.PaymentMode, c.PaymentStatus, c.CheckDate, c.PdcOutcome, today), c.CheckDate, c.Slip,
            c.CreatedBy, Utc(c.CreatedAt), c.SubmittedAt is { } s ? Utc(s) : null, c.InBms, c.BankMatch, c.Homs, c.RemittanceId, c.MissingSi)).ToList();
    }

    /// <summary>Immature / Matured / Deposited / Succeeded / Bounced for PDCs; null otherwise.</summary>
    public static string? PdcState(PaymentMode mode, PaymentStatus pay, DateOnly? checkDate, PdcOutcome? outcome, DateOnly today) =>
        mode != PaymentMode.PostDatedCheck ? null
        : outcome is { } o ? o.ToString()
        : pay == PaymentStatus.Deposited ? "Deposited"
        : checkDate > today ? "Immature" : "Matured";

    private Task<Collection?> LoadAsync(int id) => db.Collections
        .Include(c => c.Site).Include(c => c.DepositBatch).Include(c => c.DepositoryAccount)
        .Include(c => c.Invoices).ThenInclude(i => i.PostedInvoice)
        .Include(c => c.Deductions).ThenInclude(d => d.PostedInvoice)
        .Include(c => c.Attachments).Include(c => c.History).Include(c => c.RemittanceLines)
        .AsSplitQuery().FirstOrDefaultAsync(c => c.Id == id);

    public async Task<CollectionDto?> GetAsync(CollectionUser u, int id)
    {
        var c = await LoadAsync(id);
        if (c is null || !await CanReadSiteAsync(u, c.SiteId)) return null;
        return await ToDtoAsync(u, c);
    }

    private async Task<CollectionDto> ToDtoAsync(CollectionUser u, Collection c)
    {
        var canWrite = await CanWriteSiteAsync(u, c.SiteId);
        var editable = c.VerificationStatus is VerificationStatus.Draft or VerificationStatus.Returned;
        var single = c.RemittanceId is null;   // an RA's CR is edited / submitted / voided through its RA
        var live = c.VerificationStatus != VerificationStatus.Voided && c.PdcOutcome != PdcOutcome.Bounced;
        var paid = await PaidAsync(c.Invoices.Select(i => i.PostedInvoiceId).ToList());
        var dedByInv = c.Deductions.Where(d => d.CountsAsPaid).GroupBy(d => d.PostedInvoiceId).ToDictionary(g => g.Key, g => g.Sum(d => d.Amount));
        var today = Today;

        var invoices = c.Invoices.OrderBy(i => i.PostedInvoice.DocNo).Select(i =>
        {
            var bal = Balance(i.PostedInvoice, paid.GetValueOrDefault(i.PostedInvoiceId));
            var own = live ? i.AmountApplied + dedByInv.GetValueOrDefault(i.PostedInvoiceId) : 0;
            // Its RFC returns are listed as deductions, so the page's balance after = available - applied - every row.
            if (live) own += c.Deductions.Where(d => d.PostedInvoiceId == i.PostedInvoiceId && !d.CountsAsPaid).Sum(d => d.Amount);
            return new CollectionInvoiceDto(i.PostedInvoiceId, i.PostedInvoice.DocNo, i.PostedInvoice.DocDate, i.PostedInvoice.CustKey,
                i.PostedInvoice.CustName, i.PostedInvoice.Total, i.PostedInvoice.RfcTotal, i.AmountApplied, bal, bal + own);
        }).ToList();

        var isPdc = c.PaymentMode == PaymentMode.PostDatedCheck;
        var bms = await db.BmsPostedCollections.Where(b => b.CollectionId == c.Id && !b.Removed)
            .Select(b => new BmsPostingDto(b.DocNo, b.DocDate, b.Posted, b.Received, b.Ewt, b.ArApplied, b.Bounced, b.LinkMethod ?? ""))
            .FirstOrDefaultAsync();
        var postings = await homs.ForCollectionAsync(c.Id);
        var batch = c.DepositBatch;
        var bankLine = batch?.MatchedBankLineId is { } lineId
            ? await db.BankStatementLines.Where(l => l.Id == lineId)
                .Select(l => new MatchedLineDto(l.Id, l.BankAccount.BankCode + " " + l.BankAccount.AccountNo, l.TxnDate, l.Credit,
                    l.Reference, l.Description, l.MatchMethod, batch.MatchConfirmedAt != null, batch.MatchConfirmedBy))
                .FirstOrDefaultAsync()
            : null;
        var financePdc = await FinanceConfirmsPdcAsync(u, c);
        var encoder = await EncoderAsync(c.CreatedBy);
        var userNames = await UserNamesAsync(c);
        return new CollectionDto(
            c.Id, c.CollectionKey, c.SiteId, c.Site.Code, c.Site.Name,
            c.ReceiptType.ToString(), c.ReceiptNo, c.ReceiptDate, c.CustKey, c.CustName,
            c.PaymentMode.ToString(), c.Amount, c.UnappliedAmount,
            c.Bank, c.CheckNo, c.CheckDate,
            c.DepositBatch is { } b ? new DepositInfoDto(b.BankAccountId, b.Bank, b.SlipRefNo, b.DepositDate) : null,
            bankLine?.Confirmed == true,
            c.PaymentStatus.ToString(), c.VerificationStatus.ToString(),
            PdcState(c.PaymentMode, c.PaymentStatus, c.CheckDate, c.PdcOutcome, today), c.PdcOutcome?.ToString(),
            c.PdcOutcomeDate, c.PdcOutcomeReason, c.PdcOutcomeBy,
            c.ReturnReason, c.VoidReason, c.Remarks,
            c.CreatedBy, Utc(c.CreatedAt), c.SubmittedAt is { } s ? Utc(s) : null, c.VerifiedAt is { } v ? Utc(v) : null, c.VerifiedBy,
            CanEdit: single && canWrite && editable,
            CanSubmit: single && canWrite && editable,
            CanVoid: single && c.VerificationStatus != VerificationStatus.Voided && c.PdcPulloutRequestedAt is null
                     && (u.CanManage || (canWrite && editable)),
            CanRecordDeposit: (canWrite || u.CanVerify || u.CanConfirmPdc) && isPdc && c.VerificationStatus != VerificationStatus.Voided
                              && c.PdcOutcome is null && c.CheckDate <= today && c.DepositBatch?.MatchedBankLineId is null,
            CanVerify: CanVerifyThis(u, c),
            invoices,
            c.Deductions.OrderBy(d => d.Id).Select(d => new CollectionDeductionDto(d.Id, d.PostedInvoiceId, d.PostedInvoice.DocNo,
                d.Type.ToString(), d.Amount, d.Reference, d.With2307, d.AcctNo, d.Description, d.AttachmentId,
                d.HomsSentAt is { } hs ? Utc(hs) : null, DeductionReasons.Of(d).Code, d.IsReturn, d.RfcNo,
                d.RfcLinkedAt is { } rl ? Utc(rl) : null, d.RfcLinkedBy)).ToList(),
            await AttachmentDtosAsync(u, c),
            c.History.OrderBy(h => h.Id).Select(h => new CollectionHistoryDto(h.Action, h.FromStatus, h.ToStatus, h.Reason,
                Utc(h.At), h.By)).ToList(),
            bms, c.MultiCustomer, bankLine,
            CanConfirmMatch: CanConfirmMatchThis(u, c, bankLine, financePdc),
            Missing: editable ? Missing(c) : [],
            HomsPostings: postings,
            CanRetryHoms: u.CanManage && postings.Any(p => p.Status is "Held" or "Failed"),
            RemittanceId: c.RemittanceId, HomsDeptCode: c.HomsDeptCode, DcrNo: c.DcrNo,
            CanPulloutPdc: u.CanManage && isPdc && await PulloutGateAsync(c) is null,
            PdcPullout: c.PdcPullout, PdcPulloutReason: c.PdcPulloutReason,
            PdcPulloutRequestedAt: c.PdcPulloutRequestedAt is { } pr ? Utc(pr) : null, PdcPulloutRequestedBy: c.PdcPulloutRequestedBy,
            MissingSiDocs: MissingSiDocs(c),
            CanUpdateDocs: MissingSiDocs(c) > 0 && await CanUpdateDocsAsync(u, c),
            DepositoryAccountId: c.DepositoryAccountId, DepositoryBank: c.DepositoryAccount?.Label,
            CreatedByName: encoder?.Name, CreatedByBranch: encoder?.Branch,
            PdcMatchByFinance: financePdc, UserNames: userNames);
    }

    /// <summary>Full names of the users in a collection's history (the tracker shows names, not usernames). "watcher" etc. stay as they are.</summary>
    private async Task<Dictionary<string, string>> UserNamesAsync(Collection c)
    {
        var who = c.History.Select(h => h.By).Append(c.CreatedBy).Append(c.VerifiedBy).Append(c.PdcOutcomeBy)
            .Where(x => !string.IsNullOrWhiteSpace(x)).Select(x => x!).Distinct().ToList();
        if (who.Count == 0) return [];
        var rows = await db.Users.AsNoTracking().Where(x => who.Contains(x.Username))
            .Select(x => new { x.Username, Name = (x.FirstName + " " + x.LastName).Trim() }).ToListAsync();
        return rows.Where(r => r.Name.Length > 0).GroupBy(r => r.Username, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.First().Name, StringComparer.OrdinalIgnoreCase);
    }

    /// <summary>Service Invoice deductions still without their scanned copy (they stay out of HOMS's ordeduc2 until then).</summary>
    private static int MissingSiDocs(Collection c) => c.VerificationStatus == VerificationStatus.Voided ? 0
        : c.Deductions.Count(d => d.Type == DeductionType.ServiceInvoice && d.AttachmentId is null);

    /// <summary>"Update supporting documents": the branch's custodian, the Custodian Verifier, Finance and admin — in any status
    /// but voided, so a Service Invoice's copy can follow after the collection is verified and posted (user 2026-11-21).</summary>
    private async Task<bool> CanUpdateDocsAsync(CollectionUser u, Collection c) =>
        c.VerificationStatus != VerificationStatus.Voided && c.PdcPulloutRequestedAt is null
        && (u.CanVerify || u.CanManage || u.CanEncodeRa || await CanWriteSiteAsync(u, c.SiteId));

    /// <summary>Finance Manager, after fixing what held it (e.g. the deposit account's GL): build / send it again.</summary>
    public async Task<(CollectionDto? dto, string? error)> RetryHomsAsync(CollectionUser u, int id)
    {
        if (!u.CanManage) return (null, "Only the Finance Manager can retry a HOMS posting.");
        if (await homs.RetryAsync(id, u.Name) is { } error) return (null, error);
        return (await GetAsync(u, id), null);
    }

    /// <summary>A verified CR whose automatic match is still pending (found after verification).
    /// While it's For Verification, Verify approves the match together with the entry.</summary>
    private static bool CanConfirmMatchThis(CollectionUser u, Collection c, MatchedLineDto? line, bool financePdc) =>
        u.CanVerify && line is { Confirmed: false } && c.VerificationStatus == VerificationStatus.Verified && c.PdcOutcome is null
        && (c.PaymentMode != PaymentMode.PostDatedCheck || financePdc);   // else a PDC's match is the CNC Verifier's (PDC Monitor)

    /// <summary>
    /// Who confirms a PDC's bank match (user 2026-11-23): the Finance Verifier when the check was already deposited before
    /// it was verified (deposit recorded at encoding or in the Verification Queue) — Verify approves it like a CR's, or
    /// Approve bank match when the credit is found later; the CNC Verifier (PDC Monitor) when it was deposited after
    /// verification (matured later). Four-eyes: a verifier who recorded the deposit leaves it to the CNC Verifier.
    /// </summary>
    private async Task<bool> FinanceConfirmsPdcAsync(CollectionUser u, Collection c)
    {
        if (!u.CanVerify || c.PaymentMode != PaymentMode.PostDatedCheck || c.DepositBatch is not { } b) return false;
        if (c.VerifiedAt is { } verified && b.CreatedAt > verified) return false;
        var by = (await DepositRecordersAsync([c.Id])).GetValueOrDefault(c.Id) ?? b.CreatedBy;
        return !string.Equals(by, u.Name, StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>The encoder's full name and assigned branch(es) (collections branches, else their own site).</summary>
    private async Task<(string Name, string? Branch)?> EncoderAsync(string username)
    {
        var x = await db.Users.Where(x => x.Username == username)
            .Select(x => new { x.Id, Name = (x.FirstName + " " + x.LastName).Trim(), Site = x.Site != null ? x.Site.Name : null }).FirstOrDefaultAsync();
        if (x is null) return null;
        var branches = await db.UserBranches.Where(b => b.UserId == x.Id).OrderBy(b => b.Site.Name).Select(b => b.Site.Name).ToListAsync();
        return (x.Name, branches.Count > 0 ? string.Join(", ", branches) : x.Site);
    }

    // ── create / update ─────────────────────────────────────────────────────

    public async Task<(CollectionDto? dto, string? error)> CreateAsync(CollectionUser u, SaveCollectionDto dto)
    {
        if (!await CanWriteSiteAsync(u, dto.SiteId)) return (null, "You are not assigned to this branch.");
        var c = new Collection { SiteId = dto.SiteId, CreatedBy = u.Name };
        var error = await ApplyAsync(u, c, dto);
        if (error is not null) return (null, error);
        db.Collections.Add(c);
        History(c, "Created", null, c.VerificationStatus, null, u.Name);
        return await SaveAndReturnAsync(u, c);
    }

    public async Task<(CollectionDto? dto, string? error)> UpdateAsync(CollectionUser u, int id, SaveCollectionDto dto)
    {
        var c = await LoadAsync(id);
        if (c is null || !await CanReadSiteAsync(u, c.SiteId)) return (null, "Collection not found.");
        if (!await CanWriteSiteAsync(u, c.SiteId)) return (null, "You are not assigned to this branch.");
        if (c.VerificationStatus is not (VerificationStatus.Draft or VerificationStatus.Returned))
            return (null, $"A collection that is {c.VerificationStatus} can no longer be edited.");
        if (dto.SiteId != c.SiteId) return (null, "The branch of a collection can't be changed.");
        if (c.RemittanceId is { } raId) return (null, InRa(raId));

        var error = await ApplyAsync(u, c, dto);
        if (error is not null) return (null, error);
        c.UpdatedAt = DateTime.UtcNow;
        c.UpdatedBy = u.Name;
        History(c, "Edited", null, null, null, u.Name);
        return await SaveAndReturnAsync(u, c);
    }

    /// <summary>Validates and copies the form onto the entity (children replaced). Returns an error message or null.</summary>
    private async Task<string?> ApplyAsync(CollectionUser u, Collection c, SaveCollectionDto dto)
    {
        if (!Enum.TryParse<ReceiptType>(dto.ReceiptType, true, out var rt)) return "Choose the receipt type (CR, PR or AR).";
        if (!Enum.TryParse<PaymentMode>(dto.PaymentMode, true, out var mode)) return "Choose the payment mode.";
        // RAM collects by bank transfer / direct deposit or a current-dated cheque (CR), or a post-dated check (PR/AR)
        // (user 2026-10-07 / 2026-10-08); Cash stays in the enum for rows saved earlier.
        if (mode is PaymentMode.Cash)
            return "Only bank transfer / direct deposit or cheque (CR), or post-dated check (PR/AR) is accepted.";
        if (rt is ReceiptType.PR or ReceiptType.AR && mode != PaymentMode.PostDatedCheck)
            return "A Provisional / Acknowledgement Receipt is only for a post-dated check.";
        if (rt == ReceiptType.CR && mode == PaymentMode.PostDatedCheck)
            return "A post-dated check is receipted with a PR or AR, not a CR.";

        var receiptNo = (dto.ReceiptNo ?? "").Trim();
        if (receiptNo.Length is 0 or > 20) return "Enter the receipt number (up to 20 characters).";
        if (dto.ReceiptDate > Today.AddDays(1)) return "The receipt date is in the future.";
        if (await db.Collections.AnyAsync(x => x.SiteId == c.SiteId && x.ReceiptType == rt && x.ReceiptNo == receiptNo && x.Id != c.Id))
            return $"{rt} {receiptNo} is already encoded for this branch.";

        // DCR no. (HOMS OR header DCRNO, N(8)): required on every receipt (user 2026-11-12). An RA's CR gets it from the RA.
        var dcrNo = c.DcrNo;
        if (!InRemittance(c))
        {
            if (dto.DcrNo is not { } dcr || dcr <= 0) return "Enter the DCR no.";
            if (dcr > 99_999_999) return "The DCR no. is too long (8 digits at most).";
            dcrNo = dcr;
        }

        // The customer follows the invoices (the page no longer lets it be typed, user 2026-11-12); a receipt with no
        // invoice yet has none, and can't be submitted until one is added (see Missing).
        var custKey = (dto.CustKey ?? "").Trim();
        if (custKey.Length > 7) return "The customer key is too long.";

        var amount = Math.Round(dto.Amount, 2);
        if (amount <= 0) return "The amount received must be more than zero.";

        string? bank = null, checkNo = null;
        DateOnly? checkDate = null;
        if (mode is PaymentMode.Check or PaymentMode.PostDatedCheck)
        {
            bank = dto.Bank?.Trim();
            checkNo = dto.CheckNo?.Trim();
            checkDate = dto.CheckDate;
            if (string.IsNullOrEmpty(bank) || string.IsNullOrEmpty(checkNo) || checkDate is null)
                return "Enter the check's bank, number and date.";
            if (bank.Length > 50 || checkNo.Length > 20) return "Check bank / number is too long.";
            if (mode == PaymentMode.Check && checkDate > dto.ReceiptDate)
                return "The cheque is dated after the receipt date — a post-dated check is receipted with a PR or AR.";
        }

        // Allocations + deductions against posted invoices of this branch.
        var allocs = (dto.Invoices ?? []).ToList();
        var deds = (dto.Deductions ?? []).ToList();
        if (allocs.Select(a => a.PostedInvoiceId).Distinct().Count() != allocs.Count) return "An invoice is listed twice.";
        var ids = allocs.Select(a => a.PostedInvoiceId).ToList();
        var invoices = await db.PostedInvoices.Where(i => ids.Contains(i.Id)).ToDictionaryAsync(i => i.Id);
        // An RA's CR (Head Office) applies a chain's invoices from every branch.
        if (invoices.Count != ids.Count || (!InRemittance(c) && invoices.Values.Any(i => i.SiteId != c.SiteId)))
            return "An invoice doesn't belong to this branch — fetch it again.";
        if (custKey.Length == 0 && allocs.Count > 0) custKey = invoices[allocs[0].PostedInvoiceId].CustKey.Trim();
        // One receipt (CR / PR / AR) is for one customer only, unless it's a chain account paying several (user 2026-10-07).
        if (!dto.MultiCustomer && invoices.Values.FirstOrDefault(i => !string.Equals(i.CustKey?.Trim(), custKey, StringComparison.OrdinalIgnoreCase)) is { } other)
            return $"Invoice {other.DocNo} is for customer {other.CustKey}, not {custKey} — one receipt covers one customer only.";

        var newDeds = new List<CollectionDeduction>();
        // RFCs already posted on the invoices: a return pre-encoded from one carries its RFC no. and its amount (user
        // 2026-11-24). Checked here: on the invoice, not taken by another receipt, once per receipt.
        var freeRfcs = deds.Any(d => d.RfcNo is not null)
            ? await rfcLinks.FreeRfcsAsync(invoices.Values.Select(i => i.DocNo).ToList(), c.Id == 0 ? null : c.Id)
            : [];
        foreach (var d in deds)
        {
            if (!invoices.ContainsKey(d.PostedInvoiceId)) return "A deduction must be on one of the collection's invoices.";
            // The selection from finance's list sets the type; a client without it sends only the type (its default selection).
            var reason = DeductionReasons.Find(d.Reason);
            if (reason is null && !string.IsNullOrWhiteSpace(d.Reason)) return $"Unknown deduction \"{d.Reason}\" — refresh the page.";
            if (reason is null && !Enum.TryParse<DeductionType>(d.Type, true, out _)) return "Choose the deduction.";
            reason ??= DeductionReasons.ForType(Enum.Parse<DeductionType>(d.Type, true));
            var dt = reason.Type;
            var amt = Math.Round(d.Amount, 2);
            if (amt <= 0) return "A deduction amount must be more than zero.";
            // EWT: "2307 att." picks the HOMS GL of its CEWT line — 10507 with the 2307, 10508 without — unless one is typed.
            var ewt = dt == DeductionType.Ewt2307;
            var acctNo = ewt ? d.AcctNo ?? CollectionDeduction.DefaultEwtAccount(d.With2307) : (int?)null;
            if (acctNo is <= 0 or > 99_999)
                return $"Invoice {invoices[d.PostedInvoiceId].DocNo}: the EWT ACCTNO must be a HOMS GL account (5 digits at most).";
            var invNo = invoices[d.PostedInvoiceId].DocNo;
            var desc = d.Description?.Trim() is { Length: > 0 } ds ? ds[..Math.Min(ds.Length, 100)] : null;
            var refText = d.Reference?.Trim() is { Length: > 0 } r ? r[..Math.Min(r.Length, 100)] : null;
            var others = reason.Code == DeductionReasons.Others;
            if (others && desc is null) return $"Invoice {invNo}: describe the \"Others (unspecified)\" deduction.";
            if (dt == DeductionType.ServiceInvoice && refText is null) return $"Invoice {invNo}: enter the Service Invoice no.";
            // A Service Invoice's scanned copy must be one of this collection's files.
            int? attId = dt == DeductionType.ServiceInvoice && d.AttachmentId is { } aid && c.Attachments.Any(a => a.Id == aid) ? aid : null;
            if (d.RfcNo is { } rfcNo)
            {
                if (reason.Code != "RETURN_CUSTOMER") return $"Invoice {invNo}: RFC {rfcNo} can only be a \"Return from customer\".";
                if ((freeRfcs.GetValueOrDefault(invNo) ?? []).FirstOrDefault(r => r.RfcNo == rfcNo) is not { } posted)
                    return $"Invoice {invNo}: RFC {rfcNo} isn't posted on it, or another receipt already has it. Fetch the invoice again.";
                if (newDeds.Any(x => x.RfcNo == rfcNo)) return $"Invoice {invNo}: RFC {rfcNo} is listed twice.";
                amt = posted.Amount;
                refText ??= $"RFC {rfcNo}";
            }
            newDeds.Add(new CollectionDeduction
            {
                PostedInvoiceId = d.PostedInvoiceId, Type = dt, Amount = amt, Reference = refText,
                With2307 = ewt && d.With2307, AcctNo = acctNo,
                Reason = reason.Code, Description = others ? desc : null, AttachmentId = attId,
                RfcNo = d.RfcNo, RfcLinkedAt = d.RfcNo is null ? null : DateTime.UtcNow,
                RfcLinkedBy = d.RfcNo is null ? null : RfcFollowUpService.PreEncoded,
                // Only a Remittance Advice CR sets these (its Excel's "With TTC" / Dealcode).
                OnOr = !ewt || !InRemittance(c) || d.OnOr,
                DealCode = InRemittance(c) && dt == DeductionType.Discount ? d.DealCode : null,
            });
        }
        // The double the user saw: a return typed by hand for an RFC that's already pre-encoded on the invoice.
        foreach (var manual in newDeds.Where(x => x.IsReturn && x.RfcNo is null))
            if (newDeds.FirstOrDefault(x => x.RfcNo is not null && x.PostedInvoiceId == manual.PostedInvoiceId && x.Amount == manual.Amount) is { } pre)
                return $"Invoice {invoices[manual.PostedInvoiceId].DocNo}: RFC {pre.RfcNo} ({pre.Amount:N2}) is already on it as a return. "
                       + "Remove the return you added, or it is deducted twice.";

        var paid = await PaidAsync(ids, c.Id == 0 ? null : c.Id);
        decimal appliedTotal = 0;
        foreach (var a in allocs)
        {
            var applied = Math.Round(a.AmountApplied, 2);
            // A return linked to its RFC isn't counted: the RFC already reduced the open balance. Nor is an RA's return still
            // waiting for its RFC: the RFC settles it, and the OR is held until it's linked (RA lines check the same).
            var deducted = newDeds.Where(x => x.PostedInvoiceId == a.PostedInvoiceId && x.CountsAsPaid && !(InRemittance(c) && x.IsReturn))
                .Sum(x => x.Amount);
            var inv = invoices[a.PostedInvoiceId];
            if (applied < 0) return $"Invoice {inv.DocNo}: the applied amount can't be negative.";
            if (applied + deducted <= 0) return $"Invoice {inv.DocNo}: enter the amount applied (or a deduction).";
            var open = Balance(inv, paid.GetValueOrDefault(inv.Id));
            if (applied + deducted > open)
                return $"Invoice {inv.DocNo}: {applied + deducted:N2} is more than its open balance of {open:N2}.";
            appliedTotal += applied;
        }
        if (appliedTotal > amount)
            return $"The amounts applied ({appliedTotal:N2}) are more than the amount received ({amount:N2}).";

        // Deposit slip: CR money is deposited before encoding; a PDC only on/after its check date.
        // An RA's CRs share the RA's slip (set by the RA, see AssignRaDepositAsync).
        var depBefore = (c.DepositBatch, c.DepositBatch?.DepositDate);
        if (!InRemittance(c) && await AssignDepositAsync(c, dto.Deposit, mode, checkDate, u.Name) is { } batchError) return batchError;
        // A PDC the branch already deposited (matured on arrival) can carry its deposit from encoding (NAGA 2026-11-23);
        // logged like Record PDC deposit, so the PDC Monitor shows who recorded it (four-eyes on the CNC confirm).
        if (mode == PaymentMode.PostDatedCheck && await DepositoryAsync(c, dto, mode) is { } depositoryError) return depositoryError;
        if (mode == PaymentMode.PostDatedCheck && c.DepositBatch is { } pdcDep && depBefore != (pdcDep, pdcDep.DepositDate))
        {
            var slip = pdcDep.SlipRefNo;
            History(c, "Deposit recorded", null, null, $"{pdcDep.Bank}{(slip.Length > 0 ? $" slip {slip}" : "")} on {pdcDep.DepositDate:yyyy-MM-dd}", u.Name);
        }

        c.ReceiptType = rt;
        c.ReceiptNo = receiptNo;
        c.ReceiptDate = dto.ReceiptDate;
        c.DcrNo = dcrNo;
        c.CustKey = custKey;
        c.MultiCustomer = dto.MultiCustomer && invoices.Values.Select(i => i.CustKey).Distinct().Count() > 1;
        c.CustName = custKey.Length == 0 ? ""
                     : invoices.Values.FirstOrDefault(i => i.CustKey == custKey)?.CustName
                     ?? await db.PostedInvoices.Where(i => i.CustKey == custKey).Select(i => i.CustName).FirstOrDefaultAsync()
                     ?? await db.Customers.Where(x => x.CustKey == custKey).Select(x => x.CusName).FirstOrDefaultAsync()
                     ?? "";
        c.PaymentMode = mode;
        c.Amount = amount;
        c.UnappliedAmount = amount - appliedTotal;
        c.Bank = bank;
        c.CheckNo = checkNo;
        c.CheckDate = checkDate;
        c.Remarks = dto.Remarks?.Trim() is { Length: > 0 } rem ? rem[..Math.Min(rem.Length, 500)] : null;

        // Replace children.
        db.CollectionInvoices.RemoveRange(c.Invoices);
        db.CollectionDeductions.RemoveRange(c.Deductions);
        c.Invoices = allocs.Select(a => new CollectionInvoice { PostedInvoiceId = a.PostedInvoiceId, AmountApplied = Math.Round(a.AmountApplied, 2) }).ToList();
        c.Deductions = newDeds;
        return null;
    }

    /// <summary>A PDC names its depository bank at encoding (required, NAGA / user 2026-11-23): the branch account it will be
    /// deposited into once it matures. A deposit already recorded (date given) uses that account. Other modes have none.</summary>
    private async Task<string?> DepositoryAsync(Collection c, SaveCollectionDto dto, PaymentMode mode)
    {
        if (mode != PaymentMode.PostDatedCheck) { c.DepositoryAccountId = null; return null; }
        var id = c.DepositBatch?.BankAccountId ?? dto.DepositoryAccountId;
        if (id is not { } accountId) return "Choose the depository bank: the company account this check will be deposited into.";
        if (accountId != c.DepositoryAccountId && !(await DepositAccountsAsync(c.SiteId)).Any(a => a.Id == accountId))
            return "That depository bank account isn't available for this branch.";
        c.DepositoryAccountId = accountId;
        return null;
    }

    /// <summary>Company accounts a branch deposits into: those linked to the site, else every active account.
    /// Only accounts with a HOMS GL account (BANKS4W) — the OR / JV HOMSys posts debits it.</summary>
    public async Task<List<BankAccount>> DepositAccountsAsync(int siteId)
    {
        var usable = db.BankAccounts.Where(a => a.IsActive && a.HomsAcctNo != null);
        var linked = await usable.Where(a => a.Sites.Any(s => s.SiteId == siteId))
            .OrderBy(a => a.BankCode).ThenBy(a => a.AccountNo).ToListAsync();
        return linked.Count > 0 ? linked : await usable.OrderBy(a => a.BankCode).ThenBy(a => a.AccountNo).ToListAsync();
    }

    /// <summary>Links the collection to its deposit: with a slip / transfer ref. no., find-or-create per branch + account + ref
    /// (collections deposited together share it); without one (optional, user 2026-10-15), the deposit is the collection's own.</summary>
    private async Task<string?> AssignDepositAsync(Collection c, DepositInfoDto? dep, PaymentMode mode, DateOnly? checkDate, string user)
    {
        if (c.DepositBatch is { MatchedBankLineId: { } lineId } matched)
        {
            var same = dep is not null && dep.BankAccountId == matched.BankAccountId && (dep.SlipRefNo ?? "").Trim() == matched.SlipRefNo
                       && dep.DepositDate == matched.DepositDate;
            if (same) return null;
            if (matched.MatchConfirmedAt is not null) return "The deposit slip is already matched to the bank statement and can't be changed.";
            // Only a suggested (unapproved) match: the corrected slip gets matched afresh.
            if (await db.BankStatementLines.FindAsync(lineId) is { } line)
                await matcher.UnapplyAsync(matched, line, user, "Deposit slip corrected before the match was approved");
        }
        if (dep is null || (dep.BankAccountId is null && string.IsNullOrWhiteSpace(dep.SlipRefNo)))
        {
            c.DepositBatch = null;
            c.DepositBatchId = null;
            return null;
        }

        if (dep.BankAccountId is not { } accountId) return "Choose the company bank account the money was deposited into.";
        var account = (await DepositAccountsAsync(c.SiteId)).FirstOrDefault(a => a.Id == accountId);
        if (account is null) return "That bank account isn't available for this branch.";
        var bank = account.Label[..Math.Min(account.Label.Length, 50)];
        var slip = (dep.SlipRefNo ?? "").Trim();
        if (slip.Length > 30) return "The slip / reference number is too long (30 characters at most).";
        if (dep.DepositDate > Today.AddDays(1)) return "The deposit date is in the future.";
        if (mode == PaymentMode.PostDatedCheck && checkDate is { } cd && dep.DepositDate < cd)
            return $"A post-dated check can't be deposited before its check date ({cd:yyyy-MM-dd}).";

        var batch = slip.Length > 0
            ? await db.DepositBatches.FirstOrDefaultAsync(b => b.SiteId == c.SiteId && b.Bank == bank && b.SlipRefNo == slip)
            : c.DepositBatch is { SlipRefNo: "" } own && own.BankAccountId == account.Id ? own : null;
        if (batch is null)
        {
            batch = new DepositBatch { SiteId = c.SiteId, BankAccountId = account.Id, Bank = bank, SlipRefNo = slip, DepositDate = dep.DepositDate, CreatedBy = user };
            db.DepositBatches.Add(batch);
        }
        else if (batch.MatchConfirmedAt is not null)
            return $"Slip {(slip.Length > 0 ? slip : "(no reference)")} is already matched to the bank statement; it can't take more collections.";
        else if (batch.DepositDate != dep.DepositDate)
        {
            // Correcting the date is fine while no other live collection shares the slip.
            if (await db.Collections.AnyAsync(x => x.DepositBatchId == batch.Id && x.Id != c.Id && x.VerificationStatus != VerificationStatus.Voided))
                return $"Slip {slip} at {bank} is already encoded with deposit date {batch.DepositDate:yyyy-MM-dd}.";
            batch.DepositDate = dep.DepositDate;
        }

        c.DepositBatch = batch;
        return null;
    }

    /// <summary>Saves, then re-totals every deposit slip this collection touches (sum of its live members).</summary>
    private async Task<(CollectionDto? dto, string? error)> SaveAndReturnAsync(CollectionUser u, Collection c, int? previousBatchId = null)
    {
        var oldBatchId = previousBatchId ?? db.Entry(c).Property(x => x.DepositBatchId).OriginalValue;
        SetCompleteness(c);
        try
        {
            await db.SaveChangesAsync();
        }
        catch (DbUpdateException ex) when (ex.InnerException?.Message.Contains("IX_Collections_SiteId_ReceiptType_ReceiptNo") == true)
        {
            return (null, $"{c.ReceiptType} {c.ReceiptNo} is already encoded for this branch.");
        }
        foreach (var id in new[] { oldBatchId, c.DepositBatchId }.Where(x => x is not null).Distinct())
        {
            var b = await db.DepositBatches.FindAsync(id);
            if (b is null) continue;
            b.TotalAmount = await db.Collections.Where(x => x.DepositBatchId == id && x.VerificationStatus != VerificationStatus.Voided).SumAsync(x => x.Amount);
            // A voided member or a corrected amount can break (or make) the bank match.
            await matcher.SyncBatchAsync(b, u.Name);
        }
        await db.SaveChangesAsync();
        return (await ToDtoAsync(u, (await LoadAsync(c.Id))!), null);
    }

    /// <summary>What a collection still lacks before it can be submitted; empty = complete (payment status Collected).</summary>
    public static List<string> Missing(Collection c)
    {
        if (c.RemittanceId is not null) return MissingInRa(c);
        var m = new List<string>();
        if (c.DcrNo is null) m.Add("Enter the DCR no.");
        // The customer comes from the invoices only (user 2026-11-12), so a receipt needs one before it's submitted.
        if (c.Invoices.Count == 0) m.Add("Add the invoice(s) this payment is for.");
        if (c.Attachments.Count == 0) m.Add("Attach the soft copy of the receipt.");
        if (c.ReceiptType == ReceiptType.CR && c.DepositBatch is null) m.Add("Enter the deposit (bank account and date; the reference no. is optional).");
        if (c.PaymentMode == PaymentMode.PostDatedCheck && c.DepositoryAccountId is null) m.Add("Choose the depository bank.");
        return m;
    }

    /// <summary>A complete collection not yet deposited: a CR is Collected; a PDC is Pending (check on hand, not collected).</summary>
    public static PaymentStatus Undeposited(Collection c) =>
        c.PaymentMode == PaymentMode.PostDatedCheck ? PaymentStatus.Pending : PaymentStatus.Collected;

    /// <summary>Draft until the requirements are complete, then Collected / Pending (Deposited is left to the bank match).</summary>
    private static void SetCompleteness(Collection c)
    {
        if (c.VerificationStatus == VerificationStatus.Voided || c.PaymentStatus == PaymentStatus.Deposited) return;
        c.PaymentStatus = Missing(c).Count > 0 ? PaymentStatus.Draft : Undeposited(c);
    }

    private static void History(Collection c, string action, VerificationStatus? from, VerificationStatus? to, string? reason, string by) =>
        c.History.Add(new CollectionHistory { Action = action, FromStatus = from?.ToString(), ToStatus = to?.ToString(), Reason = reason, By = by });

    // ── workflow ────────────────────────────────────────────────────────────

    public async Task<(CollectionDto? dto, string? error)> SubmitAsync(CollectionUser u, int id)
    {
        var c = await LoadAsync(id);
        if (c is null || !await CanReadSiteAsync(u, c.SiteId)) return (null, "Collection not found.");
        if (!await CanWriteSiteAsync(u, c.SiteId)) return (null, "You are not assigned to this branch.");
        if (c.RemittanceId is { } raId) return (null, InRa(raId));
        if (c.VerificationStatus is not (VerificationStatus.Draft or VerificationStatus.Returned))
            return (null, $"A collection that is {c.VerificationStatus} can't be submitted.");
        if (Missing(c) is { Count: > 0 } missing) return (null, "Still a draft — " + string.Join(" ", missing));

        var from = c.VerificationStatus;
        c.VerificationStatus = VerificationStatus.ForVerification;
        c.SubmittedAt = DateTime.UtcNow;
        c.ReturnReason = null;
        History(c, "Submitted", from, c.VerificationStatus, null, u.Name);
        return await SaveAndReturnAsync(u, c);
    }

    public async Task<(CollectionDto? dto, string? error)> VoidAsync(CollectionUser u, int id, string? reason)
    {
        var c = await LoadAsync(id);
        if (c is null || !await CanReadSiteAsync(u, c.SiteId)) return (null, "Collection not found.");
        if (c.VerificationStatus == VerificationStatus.Voided) return (null, "Already voided.");
        if (c.RemittanceId is { } raId) return (null, InRa(raId));
        if (c.PdcPulloutRequestedAt is not null) return (null, $"{c.PdcPullout} — it is voided once HOMS has cancelled its RPDC.");
        var editable = c.VerificationStatus is VerificationStatus.Draft or VerificationStatus.Returned;
        if (!u.CanManage && !(editable && await CanWriteSiteAsync(u, c.SiteId)))
            return (null, "Only the Finance Manager can void a collection that was already submitted.");
        reason = reason?.Trim();
        if (string.IsNullOrEmpty(reason)) return (null, "Give the reason for voiding.");
        if (await db.Collections.Where(x => x.SettledByCollectionId == c.Id).Select(x => new { x.ReceiptType, x.ReceiptNo }).FirstOrDefaultAsync() is { } settles)
            return (null, $"This receipt settles bounced PDC {settles.ReceiptType} {settles.ReceiptNo} — remove that settlement on the PDC Monitor first.");
        // Already written into HOMS → it's cancelled there first; anything still queued is cancelled here.
        if (await homs.CancelOpenAsync(c.Id, HomsPostingKind.Or, HomsPostingKind.Rpdc, HomsPostingKind.PdcJv, HomsPostingKind.Deductions) is { } posted)
            return (null, posted);

        var from = c.VerificationStatus;
        c.VerificationStatus = VerificationStatus.Voided;
        c.VoidReason = reason[..Math.Min(reason.Length, 500)];
        History(c, "Voided", from, c.VerificationStatus, c.VoidReason, u.Name);
        // Voided rows keep their invoice lines for the audit trail; balances ignore them.
        return await SaveAndReturnAsync(u, c, c.DepositBatchId);
    }

    /// <summary>Why a PDC can't be pulled out / replaced here, or null. Only before deposit: a deposited check
    /// clears or bounces (TagPdcAsync). An unverified PDC never reached HOMS, so it is simply voided.</summary>
    private async Task<string?> PulloutGateAsync(Collection c) =>
        c.PaymentMode != PaymentMode.PostDatedCheck ? "Only a post-dated check can be pulled out or replaced."
        : c.RemittanceId is { } raId ? InRa(raId)
        : c.VerificationStatus == VerificationStatus.Voided ? "This PDC is voided."
        : c.VerificationStatus != VerificationStatus.Verified ? "This PDC isn't verified yet (nothing in HOMS) — void it instead."
        : c.PdcPulloutRequestedAt is not null ? $"{c.PdcPullout} — waiting for HOMS to cancel its RPDC."
        : c.PdcOutcome is not null ? $"This PDC already {(c.PdcOutcome == PdcOutcome.Bounced ? "bounced" : "cleared")}."
        : c.DepositBatchId is not null ? "This PDC was already deposited — tag it Bounced if the bank returned it."
        : await db.Collections.AnyAsync(x => x.SettledByCollectionId == c.Id)
            ? "This PDC settles a bounced PDC — remove that settlement on the PDC Monitor first."
        : null;

    /// <summary>Finance Manager: the customer took the check back (Pulled out) or gave another for it (Replaced; the new
    /// one is encoded as its own collection). Its RPDC is cancelled in HOMS too; the PDC is voided once that's done.</summary>
    public async Task<(CollectionDto? dto, string? error)> PulloutPdcAsync(CollectionUser u, int id, PdcPulloutDto dto)
    {
        if (!u.CanManage) return (null, "Only the Finance Manager can pull out or replace a PDC.");
        var c = await LoadAsync(id);
        if (c is null) return (null, "Collection not found.");
        if (await PulloutGateAsync(c) is { } gate) return (null, gate);
        var kind = dto?.Type switch { "PulledOut" => "Pulled out", "Replaced" => "Replaced", _ => null };
        if (kind is null) return (null, "Choose Pulled out or Replaced.");
        var reason = dto!.Reason?.Trim() is { Length: > 0 } r ? r[..Math.Min(r.Length, 400)] : null;
        if (reason is null) return (null, kind == "Replaced" ? "Give the reason and the replacing check / receipt." : "Give the reason.");

        var (viaHoms, error) = await homs.CancelRpdcAsync(c, u.Name);
        if (error is not null) return (null, error);
        c.PdcPullout = kind;
        c.PdcPulloutReason = reason;
        c.PdcPulloutRequestedAt = DateTime.UtcNow;
        c.PdcPulloutRequestedBy = u.Name;
        if (viaHoms) History(c, $"PDC {kind.ToLowerInvariant()}", null, null, $"{reason} — cancelling its RPDC in HOMS first", u.Name);
        else
        {
            var from = c.VerificationStatus;
            c.VerificationStatus = VerificationStatus.Voided;
            c.VoidReason = $"{kind}: {reason}";
            History(c, "Voided", from, c.VerificationStatus, c.VoidReason, u.Name);
        }
        return await SaveAndReturnAsync(u, c);
    }

    /// <summary>Finance Verifier, on a submitted collection someone else encoded (four-eyes).</summary>
    private static bool CanVerifyThis(CollectionUser u, Collection c) =>
        u.CanVerify && c.VerificationStatus == VerificationStatus.ForVerification && c.RemittanceId is null
        && !string.Equals(c.CreatedBy, u.Name, StringComparison.OrdinalIgnoreCase);

    private static string? VerifyGate(CollectionUser u, Collection c) =>
        !u.CanVerify ? "Only a Finance Verifier can verify or return collections."
        : c.RemittanceId is { } raId ? InRa(raId)
        : c.VerificationStatus != VerificationStatus.ForVerification ? $"This collection is {c.VerificationStatus}, not waiting for verification."
        : !CanVerifyThis(u, c) ? "You encoded this collection — another verifier has to check it."
        : null;

    /// <summary>Entry checked against the receipt soft copy and the bank statement.</summary>
    public async Task<(CollectionDto? dto, string? error)> VerifyAsync(CollectionUser u, int id)
    {
        var c = await LoadAsync(id);
        if (c is null) return (null, "Collection not found.");
        if (VerifyGate(u, c) is { } gate) return (null, gate);
        await VerifyCoreAsync(u, c);
        return await SaveAndReturnAsync(u, c);
    }

    /// <summary>Verified = posted: marks it, queues its HOMS document and approves its suggested bank match (not saved).</summary>
    private async Task VerifyCoreAsync(CollectionUser u, Collection c)
    {
        // A return whose RFC is already in HOMS A/R (one of the same amount) is linked first, so its OR / RPDC isn't held.
        if (c.Deductions.Any(d => d.AwaitingRfc)) await rfcLinks.AutoLinkAsync(c.Id, save: false);
        c.VerificationStatus = VerificationStatus.Verified;
        c.VerifiedAt = DateTime.UtcNow;
        c.VerifiedBy = u.Name;
        History(c, "Verified", VerificationStatus.ForVerification, c.VerificationStatus, null, u.Name);
        // Verified = posted: the OR (CR) / RPDC (PDC) is queued for the HOMS ARCHIVES files in this same save.
        var isPdc = c.PaymentMode == PaymentMode.PostDatedCheck;
        await homs.QueueAsync(c, isPdc ? HomsPostingKind.Rpdc : HomsPostingKind.Or, u.Name);
        if (isPdc)
        {
            // Deposited before verification: the Finance Verifier approves its suggested match with Verify, which queues
            // its JV after the RPDC (user 2026-11-23). Otherwise the match is the CNC Verifier's (PDC Monitor); if they
            // already confirmed its slip (another check on it was verified first), this one's JV follows its RPDC now.
            if (c.DepositBatch is { MatchedBankLineId: { } pdcLine, MatchConfirmedAt: null } pb && c.PdcOutcome is null
                && await FinanceConfirmsPdcAsync(u, c) && await db.BankStatementLines.FindAsync(pdcLine) is { } pl)
                await matcher.ConfirmAsync(pb, pl, u.Name);
            else if (c.DepositBatch?.MatchConfirmedAt is not null && c.PdcOutcome is null)
                await homs.QueueAsync(c, HomsPostingKind.PdcJv, u.Name);
        }
        // The verifier checked the CR against the bank statement: a suggested match is approved with it.
        else if (c.DepositBatch is { MatchedBankLineId: { } lineId, MatchConfirmedAt: null } b && !await PdcSlipAsync(b.Id)
                 && await db.BankStatementLines.FindAsync(lineId) is { } line)
            await matcher.ConfirmAsync(b, line, u.Name);
    }

    /// <summary>Approves the suggested bank match of an already verified collection.</summary>
    public async Task<(CollectionDto? dto, string? error)> ConfirmMatchAsync(CollectionUser u, int id)
    {
        if (!u.CanVerify) return (null, "Only a Finance Verifier can approve a bank match.");
        var c = await LoadAsync(id);
        if (c is null) return (null, "Collection not found.");
        if (c.DepositBatch is not { MatchedBankLineId: { } lineId } b || await db.BankStatementLines.FindAsync(lineId) is not { } line)
            return (null, "This collection has no bank match to approve.");
        if (b.MatchConfirmedAt is not null) return (null, "The bank match is already approved.");
        if (await PdcSlipAsync(b.Id) && !await FinanceConfirmsPdcAsync(u, c)) return (null, CncOnly);
        if (c.VerificationStatus != VerificationStatus.Verified) return (null, "Verify the collection — that approves its bank match too.");
        await matcher.ConfirmAsync(b, line, u.Name);
        return await SaveAndReturnAsync(u, c);
    }

    private const string CncOnly = "Matured PDCs are confirmed by the CNC Verifier on the PDC Monitor.";

    /// <summary>The suggested credit isn't this deposit: unmatch it and keep that line out of automatic matching.</summary>
    public async Task<(CollectionDto? dto, string? error)> RejectMatchAsync(CollectionUser u, int id, string? reason)
    {
        if (!u.CanVerify) return (null, "Only a Finance Verifier can reject a bank match.");
        var c = await LoadAsync(id);
        if (c is null) return (null, "Collection not found.");
        if (c.DepositBatch is not { MatchedBankLineId: { } lineId } b || await db.BankStatementLines.FindAsync(lineId) is not { } line)
            return (null, "This collection has no bank match to reject.");
        if (b.MatchConfirmedAt is not null) return (null, "The bank match is already approved — finance can unmatch it on the Bank Statement page.");
        if (await PdcSlipAsync(b.Id) && !await FinanceConfirmsPdcAsync(u, c)) return (null, CncOnly);
        reason = reason?.Trim();
        await matcher.UnapplyAsync(b, line, u.Name, string.IsNullOrEmpty(reason) ? "Suggested match rejected by the verifier" : reason[..Math.Min(reason.Length, 400)], byFinance: true);
        return await SaveAndReturnAsync(u, c);
    }

    /// <summary>Back to the custodian with the reason; they fix it and submit again.</summary>
    public async Task<(CollectionDto? dto, string? error)> ReturnAsync(CollectionUser u, int id, string? reason)
    {
        var c = await LoadAsync(id);
        if (c is null) return (null, "Collection not found.");
        if (VerifyGate(u, c) is { } gate) return (null, gate);
        reason = reason?.Trim();
        if (string.IsNullOrEmpty(reason)) return (null, "Give the reason for returning it.");

        c.VerificationStatus = VerificationStatus.Returned;
        c.ReturnReason = reason[..Math.Min(reason.Length, 500)];
        History(c, "Returned", VerificationStatus.ForVerification, c.VerificationStatus, c.ReturnReason, u.Name);
        return await SaveAndReturnAsync(u, c);
    }

    // ── PDC module ──────────────────────────────────────────────────────────

    /// <summary>Verified + deposit recorded; an existing tag can always be cleared (so tags set before this rule can be undone)
    /// until a Letter of Dishonor is issued — from then on the Bounced tag is final.</summary>
    private static bool IsTaggable(Collection c) =>
        c.PaymentMode == PaymentMode.PostDatedCheck && c.VerificationStatus != VerificationStatus.Voided && c.LodIssuedDate is null
        && ((c.VerificationStatus == VerificationStatus.Verified && c.DepositBatch is not null) || c.PdcOutcome is not null);

    /// <summary>Every live PDC (not voided). Finance sees all branches; custodians their own.</summary>
    public async Task<List<PdcItemDto>> ListPdcAsync(CollectionUser u, int? siteId, int nearDays)
    {
        var q = db.Collections.Where(c => c.PaymentMode == PaymentMode.PostDatedCheck && c.VerificationStatus != VerificationStatus.Voided);
        var allSites = u.CanVerify || u.CanManage || u.CanTagPdc || u.CanConfirmPdc || u.CanView;
        if (!allSites)
            q = q.Where(c => db.UserBranches.Any(b => b.UserId == u.Id && b.SiteId == c.SiteId));
        if (siteId is not null) q = q.Where(c => c.SiteId == siteId);

        var today = Today;
        var rows = await q.Include(c => c.Site).Include(c => c.DepositBatch).Include(c => c.DepositoryAccount)
            .OrderBy(c => c.CheckDate).Take(5000).ToListAsync();
        var ids = rows.Select(c => c.Id).ToList();
        var bms = (await db.BmsPostedCollections.Where(b => b.CollectionId != null && ids.Contains(b.CollectionId.Value) && !b.Removed)
            .Select(b => new { b.CollectionId, b.DocNo, b.Bounced }).ToListAsync())
            .ToDictionary(b => b.CollectionId!.Value);
        var lineIds = rows.Where(c => c.DepositBatch?.MatchedBankLineId != null).Select(c => c.DepositBatch!.MatchedBankLineId!.Value).Distinct().ToList();
        var lines = await db.BankStatementLines.Where(l => lineIds.Contains(l.Id))
            .Select(l => new { l.Id, Account = l.BankAccount.BankCode + " " + l.BankAccount.AccountNo, l.TxnDate, l.Credit, l.Reference, l.Description, l.MatchMethod })
            .ToDictionaryAsync(l => l.Id);
        var depositBy = await DepositRecordersAsync(ids);
        var settleIds = rows.Where(c => c.SettledByCollectionId != null).Select(c => c.SettledByCollectionId!.Value).ToList();
        var settles = await db.Collections.Where(x => settleIds.Contains(x.Id))
            .Select(x => new { x.Id, x.ReceiptType, x.ReceiptNo, x.ReceiptDate }).ToDictionaryAsync(x => x.Id);
        var mySites = u.CanEncode && !u.CanManage
            ? (await db.UserBranches.Where(b => b.UserId == u.Id).Select(b => b.SiteId).ToListAsync()).ToHashSet() : [];
        return rows.Select(c =>
        {
            var checkDate = c.CheckDate ?? c.ReceiptDate;
            var days = checkDate.DayNumber - today.DayNumber;
            var state = PdcState(c.PaymentMode, c.PaymentStatus, c.CheckDate, c.PdcOutcome, today)!;
            var batch = c.DepositBatch;
            var bankLine = batch?.MatchedBankLineId is { } lid && lines.TryGetValue(lid, out var l)
                ? new MatchedLineDto(l.Id, l.Account, l.TxnDate, l.Credit, l.Reference, l.Description, l.MatchMethod,
                    batch.MatchConfirmedAt != null, batch.MatchConfirmedBy)
                : null;
            var by = depositBy.GetValueOrDefault(c.Id) ?? batch?.CreatedBy;
            var canWrite = u.CanManage || mySites.Contains(c.SiteId);
            return new PdcItemDto(c.Id, c.SiteId, c.Site.Code, c.ReceiptType.ToString(), c.ReceiptNo, c.ReceiptDate,
                c.CustKey, c.CustName, c.Bank, c.CheckNo, checkDate, days, c.Amount,
                state, state == "Immature" && days <= nearDays, c.VerificationStatus.ToString(),
                batch?.Bank, batch?.SlipRefNo, batch?.DepositDate,
                c.PdcOutcome?.ToString(), c.PdcOutcomeDate, c.PdcOutcomeReason, c.PdcOutcomeBy,
                u.CanTagPdc && IsTaggable(c),
                bms.GetValueOrDefault(c.Id)?.DocNo, bms.GetValueOrDefault(c.Id)?.Bounced ?? false,
                bankLine, by,
                CanConfirmMatch: u.CanConfirmPdc && PdcConfirmGate(u, c, by) is null,
                CanRecordDeposit: (canWrite || u.CanVerify || u.CanConfirmPdc) && c.PdcOutcome is null
                                  && checkDate <= today && batch?.MatchedBankLineId is null,
                Dishonor: Dishonor(u, c, today, c.SettledByCollectionId is { } sid && settles.TryGetValue(sid, out var cr)
                    ? ($"{cr.ReceiptType} {cr.ReceiptNo}", cr.ReceiptDate) : null),
                DepositoryAccountId: c.DepositoryAccountId, DepositoryBank: c.DepositoryAccount?.Label);
        }).ToList();
    }

    /// <summary>Who recorded each PDC's deposit slip (its latest "Deposit recorded" history entry).</summary>
    private async Task<Dictionary<int, string>> DepositRecordersAsync(List<int> ids) =>
        (await db.CollectionHistories.Where(h => ids.Contains(h.CollectionId) && h.Action == "Deposit recorded")
            .Select(h => new { h.CollectionId, h.Id, h.By }).ToListAsync())
        .GroupBy(h => h.CollectionId).ToDictionary(g => g.Key, g => g.MaxBy(h => h.Id)!.By);

    /// <summary>CNC Verifier confirming a matured PDC's bank match: verified, matched, not yet confirmed, and not a
    /// deposit they recorded themselves (four-eyes). Null = may confirm.</summary>
    private static string? PdcConfirmGate(CollectionUser u, Collection c, string? depositBy) =>
        !u.CanConfirmPdc ? "Only a CNC Verifier can confirm a matured PDC."
        : c.PaymentMode != PaymentMode.PostDatedCheck ? "Only a PDC is confirmed here."
        : c.VerificationStatus != VerificationStatus.Verified ? "The Finance Verifier hasn't verified this PDC's receipt yet."
        : c.PdcOutcome is not null ? $"This PDC is already tagged {c.PdcOutcome}."
        : c.DepositBatch is not { MatchedBankLineId: not null } ? "No bank credit is matched to this PDC's deposit yet."
        : c.DepositBatch.MatchConfirmedAt is not null ? "This PDC's bank match is already confirmed."
        : string.Equals(depositBy, u.Name, StringComparison.OrdinalIgnoreCase) ? "You recorded this deposit — another CNC Verifier has to confirm it."
        : null;

    /// <summary>CNC Verifier: the bank credit is this check — Deposited, and its JV is queued for HOMS (only trigger).</summary>
    public async Task<(CollectionDto? dto, string? error)> ConfirmPdcMatchAsync(CollectionUser u, int id)
    {
        var c = await LoadAsync(id);
        if (c is null) return (null, "PDC not found.");
        var by = (await DepositRecordersAsync([c.Id])).GetValueOrDefault(c.Id) ?? c.DepositBatch?.CreatedBy;
        if (PdcConfirmGate(u, c, by) is { } gate) return (null, gate);
        var line = await db.BankStatementLines.FindAsync(c.DepositBatch!.MatchedBankLineId!.Value);
        await matcher.ConfirmAsync(c.DepositBatch, line!, u.Name);
        return await SaveAndReturnAsync(u, c);
    }

    /// <summary>CNC Verifier: the matched credit isn't this check — unmatch it (keeps that line out of automatic matching).</summary>
    public async Task<(CollectionDto? dto, string? error)> RejectPdcMatchAsync(CollectionUser u, int id, string? reason)
    {
        if (!u.CanConfirmPdc) return (null, "Only a CNC Verifier can reject a matured PDC's bank match.");
        var c = await LoadAsync(id);
        if (c is null || c.PaymentMode != PaymentMode.PostDatedCheck) return (null, "PDC not found.");
        if (c.DepositBatch is not { MatchedBankLineId: { } lineId } b || await db.BankStatementLines.FindAsync(lineId) is not { } line)
            return (null, "No bank credit is matched to this PDC's deposit.");
        if (b.MatchConfirmedAt is not null) return (null, "The match is already confirmed — finance can unmatch it on the Bank Statement page.");
        reason = reason?.Trim();
        if (string.IsNullOrEmpty(reason)) return (null, "Give the reason for rejecting the match.");
        await matcher.UnapplyAsync(b, line, u.Name, reason[..Math.Min(reason.Length, 400)], byFinance: true);
        return await SaveAndReturnAsync(u, c);
    }

    /// <summary>After deposit, finance records whether the check cleared or bounced. A bounce reopens the invoices.</summary>
    public async Task<(CollectionDto? dto, string? error)> TagPdcAsync(CollectionUser u, int id, PdcTagDto dto)
    {
        if (!u.CanTagPdc) return (null, "You can't tag PDC outcomes.");
        var c = await LoadAsync(id);
        if (c is null) return (null, "Collection not found.");
        if (c.PaymentMode != PaymentMode.PostDatedCheck) return (null, "Only a post-dated check has an outcome.");
        if (c.VerificationStatus == VerificationStatus.Voided) return (null, "This collection is voided.");
        if (c.DepositBatch is null) return (null, "Record the PDC's deposit first — only a deposited check can clear or bounce.");
        if (c.LodIssuedDate is not null) return (null, "A Letter of Dishonor was issued for this check — its Bounced tag is final.");

        var reason = dto.Reason?.Trim() is { Length: > 0 } r ? r[..Math.Min(r.Length, 500)] : null;
        var old = c.PdcOutcome;
        if (string.Equals(dto.Outcome, "None", StringComparison.OrdinalIgnoreCase))
        {
            if (old is null) return (null, "This PDC has no outcome to clear.");
            if (reason is null) return (null, "Give the reason for clearing the tag.");
            c.PdcOutcome = null;
            c.PdcOutcomeDate = null;
            c.PdcOutcomeReason = null;
            c.PdcOutcomeBy = null;
            History(c, $"PDC tag cleared (was {old})", null, null, reason, u.Name);
            return await SaveAndReturnAsync(u, c);
        }

        if (c.VerificationStatus != VerificationStatus.Verified) return (null, "Verify this PDC first — only a verified PDC can be tagged Succeeded or Bounced.");
        if (!Enum.TryParse<PdcOutcome>(dto.Outcome, true, out var outcome)) return (null, "Choose Succeeded or Bounced.");
        if (dto.Date is not { } date) return (null, "Enter the date the bank cleared or returned the check.");
        if (date > Today) return (null, "The outcome date is in the future.");
        if (date < c.DepositBatch.DepositDate) return (null, $"The outcome date is before the deposit ({c.DepositBatch.DepositDate:yyyy-MM-dd}).");
        if (outcome == PdcOutcome.Bounced && reason is null) return (null, "Give the bounce reason (e.g. DAIF, account closed).");

        c.PdcOutcome = outcome;
        c.PdcOutcomeDate = date;
        c.PdcOutcomeReason = reason;
        c.PdcOutcomeBy = u.Name;
        History(c, old is null ? $"PDC {outcome}" : $"PDC {old} → {outcome}", null, null, reason, u.Name);
        return await SaveAndReturnAsync(u, c);
    }

    /// <summary>A matured PDC was deposited: record its slip so the bank-statement match can find it.
    /// The branch custodian, the Finance Verifier or the CNC Verifier (any branch) records it (user 2026-10-08).</summary>
    public async Task<(CollectionDto? dto, string? error)> RecordDepositAsync(CollectionUser u, int id, DepositInfoDto dep)
    {
        var c = await LoadAsync(id);
        if (c is null || !await CanReadSiteAsync(u, c.SiteId)) return (null, "Collection not found.");
        if (!u.CanVerify && !u.CanConfirmPdc && !await CanWriteSiteAsync(u, c.SiteId)) return (null, "You are not assigned to this branch.");
        if (c.PaymentMode != PaymentMode.PostDatedCheck) return (null, "Only a PDC's deposit is recorded separately; edit the CR instead.");
        if (c.VerificationStatus == VerificationStatus.Voided || c.PdcOutcome is not null) return (null, "This PDC is closed.");
        if (c.CheckDate > Today) return (null, $"The check is not yet due ({c.CheckDate:yyyy-MM-dd}).");
        if (dep is null || dep.BankAccountId is null) return (null, "Enter the deposit: bank account and date (the slip / reference no. is optional).");

        var error = await AssignDepositAsync(c, dep, c.PaymentMode, c.CheckDate, u.Name);
        if (error is not null) return (null, error);
        c.DepositoryAccountId = c.DepositBatch!.BankAccountId;   // where it actually went
        var slip = (dep.SlipRefNo ?? "").Trim();
        History(c, "Deposit recorded", null, null, $"{c.DepositBatch!.Bank}{(slip.Length > 0 ? $" slip {slip}" : "")} on {dep.DepositDate:yyyy-MM-dd}", u.Name);
        return await SaveAndReturnAsync(u, c);
    }

    // ── bounced PDC follow-up ───────────────────────────────────────────────
    // A bounced PDC stays on file as the customer's history. Finance issues a Letter of Dishonor; once the customer
    // has received it they have LodSettleDays to pay. Paid = one new verified CR covering the full amount (Settled);
    // not paid by the deadline = endorsed for legal action (user 2026-10-09).

    /// <summary>Default days to settle after the LOD is received (appsettings Collections:LodSettleDays).</summary>
    public int LodSettleDaysDefault => Math.Clamp(config.GetValue("Collections:LodSettleDays", 5), 1, 90);

    /// <summary>For LOD / LOD Issued / Awaiting Settlement / Overdue / For Legal Action / Settled; null unless bounced.</summary>
    public static string? DishonorState(Collection c, DateOnly today) =>
        c.PdcOutcome != PdcOutcome.Bounced || c.VerificationStatus == VerificationStatus.Voided ? null
        : c.SettledByCollectionId is not null ? DishonorStates.Settled
        : c.LegalEndorsedDate is not null ? DishonorStates.ForLegal
        : c.LodIssuedDate is null ? DishonorStates.ForLod
        : c.LodDueDate is not { } due ? DishonorStates.LodIssued
        : today > due ? DishonorStates.Overdue : DishonorStates.AwaitingSettlement;

    private static PdcDishonorDto? Dishonor(CollectionUser u, Collection c, DateOnly today, (string Receipt, DateOnly Date)? settledBy) =>
        DishonorState(c, today) is not { } state ? null
        : new PdcDishonorDto(state, u.CanTagPdc, c.LodIssuedDate, c.LodIssuedBy, c.LodSettleDays,
            c.LodReceivedDate, c.LodCopyAttachmentId, c.LodDueDate,
            c.SettledByCollectionId, settledBy?.Receipt, settledBy?.Date, c.SettledBy,
            c.LegalEndorsedDate, c.LegalEndorsedBy, c.LegalRemarks, c.LegalEndorsedTo);

    private async Task<(Collection? c, string? error)> LoadBouncedAsync(CollectionUser u, int id)
    {
        if (!u.CanTagPdc) return (null, "You can't follow up bounced PDCs.");
        var c = await LoadAsync(id);
        if (c is null || c.PaymentMode != PaymentMode.PostDatedCheck) return (null, "PDC not found.");
        if (c.VerificationStatus == VerificationStatus.Voided) return (null, "This collection is voided.");
        if (c.PdcOutcome != PdcOutcome.Bounced) return (null, "Only a bounced PDC is followed up.");
        return (c, null);
    }

    /// <summary>Issue (or, before the customer has received it, reissue) the Letter of Dishonor. Locks the Bounced tag.</summary>
    public async Task<(CollectionDto? dto, string? error)> IssueLodAsync(CollectionUser u, int id, IssueLodDto dto)
    {
        var (c, error) = await LoadBouncedAsync(u, id);
        if (c is null) return (null, error);
        if (c.SettledByCollectionId is not null) return (null, "This bounced PDC is already settled.");
        if (c.LegalEndorsedDate is not null) return (null, "This bounced PDC is already endorsed for legal action.");
        if (c.LodReceivedDate is not null) return (null, "The customer already received the LOD — it can't be reissued.");
        if (dto.Date is not { } date) return (null, "Enter the LOD date.");
        if (date > Today) return (null, "The LOD date is in the future.");
        if (date < c.PdcOutcomeDate) return (null, $"The LOD date is before the check bounced ({c.PdcOutcomeDate:yyyy-MM-dd}).");
        if (dto.SettleDays is not { } days || days is < 1 or > 90) return (null, "Days to settle must be 1 to 90.");

        var again = c.LodIssuedDate is not null;
        c.LodIssuedDate = date;
        c.LodIssuedBy = u.Name;
        c.LodSettleDays = days;
        History(c, again ? "LOD reissued" : "LOD issued", null, null, $"{date:yyyy-MM-dd}; {days} days to settle once received", u.Name);
        return await SaveAndReturnAsync(u, c);
    }

    /// <summary>What the printed letter shows: company / branch letterhead, customer, the check and the deadline.</summary>
    public async Task<(LodLetterDto? dto, string? error)> LodLetterAsync(CollectionUser u, int id)
    {
        var (c, error) = await LoadBouncedAsync(u, id);
        if (c is null) return (null, error);
        if (c.LodIssuedDate is not { } issued) return (null, "Issue the LOD first.");
        var company = await db.Companies.FindAsync(c.Site.CompanyId);
        // CustKey isn't unique across branch copies of cust4win; any copy with an address will do for the letter.
        var cust = await db.Customers.Where(x => x.CustKey == c.CustKey)
            .OrderByDescending(x => x.AddrLn1 != "").ThenByDescending(x => x.Id)
            .Select(x => new { x.CusName, x.AddrLn1, x.AddrLn2 }).FirstOrDefaultAsync();
        return (new LodLetterDto(
            company?.Name ?? "", company?.Address ?? "", company?.Phone ?? "", c.Site.Name, c.Site.Address,
            c.CustKey, cust?.CusName is { Length: > 0 } n ? n.Trim() : c.CustName, cust?.AddrLn1?.Trim(), cust?.AddrLn2?.Trim(),
            c.ReceiptType.ToString(), c.ReceiptNo, c.Bank, c.CheckNo, c.CheckDate ?? c.ReceiptDate, c.Amount,
            c.DepositBatch?.DepositDate, c.PdcOutcomeDate!.Value, c.PdcOutcomeReason,
            issued, c.LodIssuedBy ?? u.Name, c.LodSettleDays ?? LodSettleDaysDefault), null);
    }

    /// <summary>The customer received the LOD: the date starts the settlement clock; their signed copy is proof of notice.</summary>
    public async Task<(CollectionDto? dto, string? error)> RecordLodReceivedAsync(CollectionUser u, int id, DateOnly? date,
        string? fileName, Stream? content, long length)
    {
        var (c, error) = await LoadBouncedAsync(u, id);
        if (c is null) return (null, error);
        if (c.LodIssuedDate is null) return (null, "Issue the LOD first.");
        if (c.LodReceivedDate is not null) return (null, "The customer's receipt of the LOD is already recorded.");
        if (date is not { } d) return (null, "Enter the date the customer received the LOD.");
        if (d > Today) return (null, "The received date is in the future.");
        if (d < c.LodIssuedDate) return (null, $"The received date is before the LOD date ({c.LodIssuedDate:yyyy-MM-dd}).");
        if (content is null || string.IsNullOrEmpty(fileName)) return (null, "Attach the customer's received copy of the LOD.");

        var (copy, fileError) = await StoreAttachmentAsync(c, fileName, content, length, u.Name);
        if (copy is null) return (null, fileError);
        await db.SaveChangesAsync();   // the copy's Id

        c.LodCopyAttachmentId = copy.Id;
        c.LodReceivedDate = d;
        c.LodReceivedBy = u.Name;
        c.LodDueDate = d.AddDays(c.LodSettleDays ?? LodSettleDaysDefault);
        History(c, "LOD received by customer", null, null, $"{d:yyyy-MM-dd}; settle by {c.LodDueDate:yyyy-MM-dd} ({copy.FileName})", u.Name);
        return await SaveAndReturnAsync(u, c);
    }

    /// <summary>The customer's received LOD copy, for anyone who can follow up (CNC Verifiers have no collections access).</summary>
    public async Task<(Stream stream, string contentType, string fileName)?> OpenLodCopyAsync(CollectionUser u, int id)
    {
        if (!u.CanTagPdc) return null;
        var attId = await db.Collections.Where(c => c.Id == id).Select(c => c.LodCopyAttachmentId).FirstOrDefaultAsync();
        var a = attId is null ? null : await db.CollectionAttachments.FirstOrDefaultAsync(x => x.Id == attId && x.CollectionId == id);
        if (a is null) return null;
        var stream = await store.OpenAsync(a.BlobPath);
        return stream is null ? null : (stream, a.ContentType, a.FileName);
    }

    /// <summary>A replacement CR: same customer, verified, not a PDC, dated on/after the bounce, covering the full
    /// amount, and not already settling another bounced PDC.</summary>
    private IQueryable<Collection> SettlementCandidates(Collection bounced)
    {
        var since = bounced.PdcOutcomeDate!.Value;
        return db.Collections.Where(x => x.Id != bounced.Id && x.CustKey == bounced.CustKey && x.ReceiptType == ReceiptType.CR
            && x.PaymentMode != PaymentMode.PostDatedCheck && x.VerificationStatus == VerificationStatus.Verified
            && x.Amount >= bounced.Amount && x.ReceiptDate >= since
            && !db.Collections.Any(o => o.SettledByCollectionId == x.Id));
    }

    public async Task<(List<SettlementCandidateDto>? data, string? error)> SettlementCandidatesAsync(CollectionUser u, int id)
    {
        var (c, error) = await LoadBouncedAsync(u, id);
        if (c is null) return (null, error);
        return (await SettlementCandidates(c).OrderByDescending(x => x.ReceiptDate)
            .Select(x => new SettlementCandidateDto(x.Id, x.Site.Code, x.ReceiptType.ToString(), x.ReceiptNo, x.ReceiptDate,
                x.PaymentMode.ToString(), x.Amount))
            .ToListAsync(), null);
    }

    /// <summary>The customer paid: link the one new CR that covers the bounced amount in full. Closes the follow-up.</summary>
    public async Task<(CollectionDto? dto, string? error)> SettleBouncedAsync(CollectionUser u, int id, SettleBouncedDto dto)
    {
        var (c, error) = await LoadBouncedAsync(u, id);
        if (c is null) return (null, error);
        if (c.SettledByCollectionId is not null) return (null, "This bounced PDC is already settled.");
        var cr = await SettlementCandidates(c).FirstOrDefaultAsync(x => x.Id == dto.CollectionId);
        if (cr is null)
            return (null, "That receipt can't settle this check. It must be a verified CR of the same customer (not a PDC), dated on or after the bounce, covering the full amount, and not already used for another bounced PDC.");

        c.SettledByCollectionId = cr.Id;
        c.SettledAt = DateTime.UtcNow;
        c.SettledBy = u.Name;
        History(c, "Settled", null, null, $"CR {cr.ReceiptNo} of {cr.ReceiptDate:yyyy-MM-dd}, {cr.Amount:N2}", u.Name);
        db.CollectionHistories.Add(new CollectionHistory
        {
            CollectionId = cr.Id, Action = "Settles bounced PDC", By = u.Name,
            Reason = $"{c.ReceiptType} {c.ReceiptNo} · {c.Bank} #{c.CheckNo}, {c.Amount:N2}",
        });
        return await SaveAndReturnAsync(u, c);
    }

    /// <summary>Wrong CR linked: unlink it (reason required); the follow-up resumes where it was.</summary>
    public async Task<(CollectionDto? dto, string? error)> UnsettleBouncedAsync(CollectionUser u, int id, string? reason)
    {
        var (c, error) = await LoadBouncedAsync(u, id);
        if (c is null) return (null, error);
        if (c.SettledByCollectionId is not { } crId) return (null, "This bounced PDC isn't settled.");
        reason = reason?.Trim();
        if (string.IsNullOrEmpty(reason)) return (null, "Give the reason for removing the settlement.");
        reason = reason[..Math.Min(reason.Length, 500)];

        c.SettledByCollectionId = null;
        c.SettledAt = null;
        c.SettledBy = null;
        History(c, "Settlement removed", null, null, reason, u.Name);
        db.CollectionHistories.Add(new CollectionHistory
        {
            CollectionId = crId, Action = "No longer settles bounced PDC", By = u.Name, Reason = $"{c.ReceiptType} {c.ReceiptNo}: {reason}",
        });
        return await SaveAndReturnAsync(u, c);
    }

    public static readonly string[] LegalTargets = ["In-house legal", "External counsel"];

    /// <summary>A PDC's audit trail for the PDC Monitor drawer (CNC Verifiers have no collections access).</summary>
    public async Task<(List<CollectionHistoryDto>? data, string? error)> PdcHistoryAsync(CollectionUser u, int id)
    {
        var siteId = await db.Collections.Where(x => x.Id == id && x.PaymentMode == PaymentMode.PostDatedCheck)
            .Select(x => (int?)x.SiteId).FirstOrDefaultAsync();
        var allSites = u.CanVerify || u.CanManage || u.CanTagPdc || u.CanConfirmPdc || u.CanView;
        if (siteId is null || (!allSites && !await db.UserBranches.AnyAsync(b => b.UserId == u.Id && b.SiteId == siteId)))
            return (null, "PDC not found.");
        var rows = await db.CollectionHistories.Where(h => h.CollectionId == id).OrderBy(h => h.Id).ToListAsync();
        return (rows.Select(h => new CollectionHistoryDto(h.Action, h.FromStatus, h.ToStatus, h.Reason, Utc(h.At), h.By)).ToList(), null);
    }

    /// <summary>Not settled by the LOD's deadline: endorse for legal action. It can still be settled afterwards.</summary>
    public async Task<(CollectionDto? dto, string? error)> EndorseLegalAsync(CollectionUser u, int id, EndorseLegalDto dto)
    {
        var (c, error) = await LoadBouncedAsync(u, id);
        if (c is null) return (null, error);
        if (c.SettledByCollectionId is not null) return (null, "This bounced PDC is already settled.");
        if (c.LegalEndorsedDate is not null) return (null, "Already endorsed for legal action.");
        if (c.LodDueDate is not { } due) return (null, "Record the customer's receipt of the LOD first — the deadline runs from it.");
        if (Today <= due) return (null, $"The customer has until {due:yyyy-MM-dd} to settle.");
        if (dto.Date is not { } date) return (null, "Enter the endorsement date.");
        if (date > Today) return (null, "The endorsement date is in the future.");
        if (date <= due) return (null, $"The endorsement date must be after the settlement deadline ({due:yyyy-MM-dd}).");

        var to = string.IsNullOrWhiteSpace(dto.EndorsedTo) ? LegalTargets[0]
            : LegalTargets.FirstOrDefault(t => t.Equals(dto.EndorsedTo.Trim(), StringComparison.OrdinalIgnoreCase));
        if (to is null) return (null, $"Endorse to {string.Join(" or ", LegalTargets)}.");

        c.LegalEndorsedDate = date;
        c.LegalEndorsedBy = u.Name;
        c.LegalEndorsedTo = to;
        c.LegalRemarks = dto.Remarks?.Trim() is { Length: > 0 } r ? r[..Math.Min(r.Length, 500)] : null;
        History(c, "Endorsed for legal action", null, null, c.LegalRemarks is null ? to : $"{to} · {c.LegalRemarks}", u.Name);
        return await SaveAndReturnAsync(u, c);
    }

    // ── attachments ─────────────────────────────────────────────────────────

    private static readonly Dictionary<string, (string Type, byte[] Magic)> Allowed = new(StringComparer.OrdinalIgnoreCase)
    {
        [".pdf"] = ("application/pdf", "%PDF"u8.ToArray()),
        [".png"] = ("image/png", [0x89, 0x50, 0x4E, 0x47]),
        [".jpg"] = ("image/jpeg", [0xFF, 0xD8, 0xFF]),
        [".jpeg"] = ("image/jpeg", [0xFF, 0xD8, 0xFF]),
    };

    public async Task<(CollectionDto? dto, string? error)> AddAttachmentAsync(CollectionUser u, int id, string fileName, Stream content, long length,
        string? kind = null, string? note = null)
    {
        var c = await LoadAsync(id);
        if (c is null || !await CanReadSiteAsync(u, c.SiteId)) return (null, "Collection not found.");
        if (!await CanWriteSiteAsync(u, c.SiteId)) return (null, "You are not assigned to this branch.");
        if (c.VerificationStatus is not (VerificationStatus.Draft or VerificationStatus.Returned))
            return (null, "Attachments can only be changed before the collection is submitted.");
        if (await KindOfAsync(kind) is not { } k) return (null, "Choose what the file is (Collection Receipt, Deposit Slip, ...).");

        var (a, error) = await StoreAttachmentAsync(c, fileName, content, length, u.Name);
        if (a is null) return (null, error);
        a.Kind = k;
        a.Note = NoteOf(note);
        History(c, "Attachment added", null, null, $"{a.FileName} ({k})", u.Name);
        return await SaveAndReturnAsync(u, c);
    }

    /// <summary>An active document type's code (maintained list, CollectionDocumentKinds; null/blank = Unspecified), the
    /// file's current one even if since deactivated (keep), or null when it isn't one.</summary>
    private async Task<string?> KindOfAsync(string? kind, string? keep = null)
    {
        if (string.IsNullOrWhiteSpace(kind)) return AttachmentKinds.Unspecified;
        var code = kind.Trim();
        if (keep is not null && code.Equals(keep, StringComparison.OrdinalIgnoreCase)) return keep;
        return await db.CollectionDocumentKinds.Where(k => k.IsActive && k.Code == code).Select(k => k.Code).FirstOrDefaultAsync();
    }

    private static string? NoteOf(string? note) => note?.Trim() is { Length: > 0 } n ? n[..Math.Min(n.Length, 100)] : null;

    /// <summary>Relabels a file (kind / note) — while the collection is editable, or by whoever may update its documents.</summary>
    public async Task<(CollectionDto? dto, string? error)> LabelAttachmentAsync(CollectionUser u, int id, int attachmentId, AttachmentLabelDto dto)
    {
        var c = await LoadAsync(id);
        if (c is null || !await CanReadSiteAsync(u, c.SiteId)) return (null, "Collection not found.");
        var editable = c.VerificationStatus is VerificationStatus.Draft or VerificationStatus.Returned;
        if (!(editable && await CanWriteSiteAsync(u, c.SiteId)) && !await CanUpdateDocsAsync(u, c))
            return (null, "You can't change this collection's files.");
        var a = c.Attachments.FirstOrDefault(x => x.Id == attachmentId);
        if (a is null) return (null, "Attachment not found.");
        if (await KindOfAsync(dto.Kind, a.Kind) is not { } k) return (null, "Choose what the file is.");
        if (k != AttachmentKinds.ServiceInvoice && c.Deductions.Any(d => d.AttachmentId == a.Id))
            return (null, "This file is a Service Invoice deduction's scanned copy — it stays a Service Invoice.");
        a.Kind = k;
        a.Note = NoteOf(dto.Note);
        return await SaveDocsAsync(u, c);
    }

    /// <summary>
    /// "Update supporting documents": the scanned copy of one Service Invoice deduction, in any status but voided (user
    /// 2026-11-21). Stored as a Service Invoice file and linked to the row; if its OR / RPDC is already in HOMS the row is
    /// queued for HOMS's ordeduc2 now (it was left out, a hanging balance in the VFP report, until this copy came).
    /// </summary>
    public async Task<(CollectionDto? dto, string? error)> AddDeductionDocumentAsync(CollectionUser u, int id, int deductionId,
        string fileName, Stream content, long length)
    {
        var c = await LoadAsync(id);
        if (c is null || !await CanReadSiteAsync(u, c.SiteId)) return (null, "Collection not found.");
        var editable = c.VerificationStatus is VerificationStatus.Draft or VerificationStatus.Returned;
        if (!(editable && await CanWriteSiteAsync(u, c.SiteId)) && !await CanUpdateDocsAsync(u, c))
            return (null, "You can't update this collection's documents.");
        var d = c.Deductions.FirstOrDefault(x => x.Id == deductionId);
        if (d is null) return (null, "Deduction not found — refresh the page.");
        if (d.Type != DeductionType.ServiceInvoice) return (null, "Only a Service Invoice deduction takes a scanned copy here.");
        if (d.AttachmentId is not null) return (null, "This Service Invoice already has its scanned copy.");

        var (a, error) = await StoreAttachmentAsync(c, fileName, content, length, u.Name);
        if (a is null) return (null, error);
        a.Kind = AttachmentKinds.ServiceInvoice;
        a.Note = NoteOf($"SI {d.Reference}");
        d.Attachment = a;
        History(c, "SI document added", null, null, $"inv {d.PostedInvoice.DocNo} SI {d.Reference} {d.Amount:N2}: {a.FileName}", u.Name);
        await db.SaveChangesAsync();   // the row has its AttachmentId before it is built for HOMS
        await homs.QueueDeductionsAsync(c, u.Name);
        return await SaveDocsAsync(u, c);
    }

    /// <summary>The collection's files, each flagged when its stored file is gone (before 2026-12-11 the live server kept
    /// them on its temporary disk, wiped on every deploy) and whether this user may upload it again.</summary>
    private async Task<List<CollectionAttachmentDto>> AttachmentDtosAsync(CollectionUser u, Collection c)
    {
        var list = c.Attachments.OrderBy(a => a.Id).ToList();
        var gone = await Task.WhenAll(list.Select(async a => !await FileThereAsync(a)));
        var canReupload = gone.Any(g => g) && await CanReuploadAsync(u, c);
        return list.Select((a, i) => new CollectionAttachmentDto(a.Id, a.FileName, a.ContentType, a.Size,
            Utc(a.UploadedAt), a.UploadedBy, a.Kind, a.Note, gone[i], gone[i] && canReupload)).ToList();
    }

    /// <summary>True unless the store says the file is gone (a storage hiccup counts as there: never flag by mistake).</summary>
    private async Task<bool> FileThereAsync(CollectionAttachment a)
    {
        try { return await store.ExistsAsync(a.BlobPath); }
        catch { return true; }
    }

    /// <summary>Who may put a lost file back: the branch's encoder, the verifiers, the Finance Manager, the RA encoder.</summary>
    private async Task<bool> CanReuploadAsync(CollectionUser u, Collection c) =>
        u.CanVerify || u.CanManage || u.CanEncodeRa || await CanWriteSiteAsync(u, c.SiteId);

    /// <summary>
    /// "Upload again" (user 2026-12-11): puts a file back into an attachment whose stored file is gone, in ANY status,
    /// Voided included (the record keeps its documents). Only the file itself changes (name / type / size); what it is,
    /// its note, the money, deposit and HOMS postings are untouched. A file still there can't be replaced this way.
    /// </summary>
    public async Task<(CollectionDto? dto, string? error)> ReuploadAttachmentAsync(CollectionUser u, int id, int attachmentId,
        string fileName, Stream content, long length)
    {
        var c = await LoadAsync(id);
        if (c is null || !await CanReadSiteAsync(u, c.SiteId)) return (null, "Collection not found.");
        if (!await CanReuploadAsync(u, c)) return (null, "You can't update this collection's files.");
        var a = c.Attachments.FirstOrDefault(x => x.Id == attachmentId);
        if (a is null) return (null, "Attachment not found — refresh the page.");
        if (await store.ExistsAsync(a.BlobPath)) return (null, "This file is still there — nothing to upload again.");

        var raExcel = IsRaExcel(a);
        var (file, error) = await CheckFileAsync(fileName, content, length, raExcel);
        if (file is null) return (null, error);
        var path = NewBlobPath(c, file.Ext);
        await using (var ms = new MemoryStream(file.Bytes)) await store.SaveAsync(path, ms, file.Type);

        var old = a.FileName;
        var name = Path.GetFileName(fileName);
        a.BlobPath = path;
        a.FileName = name.Length > 200 ? name[..200] : name;
        a.ContentType = file.Type;
        a.Size = file.Bytes.Length;
        History(c, "File uploaded again", null, null,
            old.Equals(a.FileName, StringComparison.OrdinalIgnoreCase) ? a.FileName : $"{old} → {a.FileName}", u.Name);
        return await SaveDocsAsync(u, c);
    }

    /// <summary>Saves a file-only change (a document or its label) — the money, deposit and bank match are untouched.</summary>
    private async Task<(CollectionDto? dto, string? error)> SaveDocsAsync(CollectionUser u, Collection c)
    {
        await db.SaveChangesAsync();
        return (await ToDtoAsync(u, (await LoadAsync(c.Id))!), null);
    }

    private sealed record CheckedFile(byte[] Bytes, string Ext, string Type);

    /// <summary>Size, type and the real file signature (not just the name). The RA Excel is kept with its CR (only through
    /// the RA upload); anything else is a receipt soft copy.</summary>
    private static async Task<(CheckedFile? file, string? error)> CheckFileAsync(string fileName, Stream content, long length, bool raExcel)
    {
        if (length <= 0 || length > MaxAttachmentBytes) return (null, "Files must be 10 MB or smaller.");
        var ext = Path.GetExtension(fileName);
        if (!(raExcel ? RaExcelTypes : Allowed).TryGetValue(ext, out var kind))
            return (null, raExcel ? "Upload the RA as an Excel file (.xls or .xlsx)." : "Only PDF, JPG and PNG files are allowed.");
        using var buffer = new MemoryStream();
        await content.CopyToAsync(buffer);
        var bytes = buffer.ToArray();
        if (bytes.Length < kind.Magic.Length || !bytes.AsSpan(0, kind.Magic.Length).SequenceEqual(kind.Magic))
            return (null, $"{Path.GetFileName(fileName)} is not a valid {ext.TrimStart('.').ToUpperInvariant()} file.");
        return (new CheckedFile(bytes, ext.ToLowerInvariant(), kind.Type), null);
    }

    private static string NewBlobPath(Collection c, string ext) => $"collections/{c.CollectionKey:N}/{Guid.NewGuid():N}{ext}";

    /// <summary>Checks the file (size, type, real signature), stores it and adds it to the collection (not saved yet).</summary>
    private async Task<(CollectionAttachment? a, string? error)> StoreAttachmentAsync(Collection c, string fileName, Stream content, long length, string user,
        bool raExcel = false)
    {
        if (c.Attachments.Count >= MaxAttachments) return (null, $"At most {MaxAttachments} files per collection.");
        var (file, error) = await CheckFileAsync(fileName, content, length, raExcel);
        if (file is null) return (null, error);

        var path = NewBlobPath(c, file.Ext);
        await using (var ms = new MemoryStream(file.Bytes)) await store.SaveAsync(path, ms, file.Type);

        var name = Path.GetFileName(fileName);
        var a = new CollectionAttachment
        {
            BlobPath = path, FileName = name.Length > 200 ? name[..200] : name, ContentType = file.Type, Size = file.Bytes.Length, UploadedBy = user,
        };
        c.Attachments.Add(a);
        return (a, null);
    }

    public async Task<(CollectionDto? dto, string? error)> DeleteAttachmentAsync(CollectionUser u, int id, int attachmentId)
    {
        var c = await LoadAsync(id);
        if (c is null || !await CanReadSiteAsync(u, c.SiteId)) return (null, "Collection not found.");
        if (!await CanWriteSiteAsync(u, c.SiteId)) return (null, "You are not assigned to this branch.");
        if (c.VerificationStatus is not (VerificationStatus.Draft or VerificationStatus.Returned))
            return (null, "Attachments can only be changed before the collection is submitted.");
        var a = c.Attachments.FirstOrDefault(x => x.Id == attachmentId);
        if (a is null) return (null, "Attachment not found.");
        if (c.RemittanceId is not null && IsRaExcel(a))
            return (null, "This is the CR's RA Excel — upload a corrected file on the Remittance Advice instead.");
        foreach (var d in c.Deductions.Where(d => d.AttachmentId == a.Id))
        {
            if (d.HomsSentAt is not null) return (null, "This Service Invoice copy is already in HOMS (ordeduc2) — it can't be removed.");
            d.AttachmentId = null;
        }

        db.CollectionAttachments.Remove(a);
        History(c, "Attachment removed", null, null, a.FileName, u.Name);
        var result = await SaveAndReturnAsync(u, c);
        await store.DeleteAsync(a.BlobPath);
        return result;
    }

    public async Task<(Stream stream, string contentType, string fileName)?> OpenAttachmentAsync(CollectionUser u, int id, int attachmentId)
    {
        var a = await db.CollectionAttachments.Include(x => x.Collection).FirstOrDefaultAsync(x => x.Id == attachmentId && x.CollectionId == id);
        if (a is null || !await CanReadSiteAsync(u, a.Collection.SiteId)) return null;
        var stream = await store.OpenAsync(a.BlobPath);
        return stream is null ? null : (stream, a.ContentType, a.FileName);
    }
}
