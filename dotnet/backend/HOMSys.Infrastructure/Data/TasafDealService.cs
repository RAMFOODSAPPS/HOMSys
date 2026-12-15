using HOMSys.Application.DTOs.Tasaf;
using HOMSys.Application.Interfaces;
using HOMSys.Application.Services;
using HOMSys.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace HOMSys.Infrastructure.Data;

/// <summary>
/// BMS deals of Approved TASAFs (user request 2026-12-02, "TASAF will be the new TPAR"); see TasafDeal.
/// • SyncAsync: Approved → one live deal per kind (Free Goods / Discount % / Not reflected, from the Mode of Payment),
///   new dealcodes from TasafDealNumbering; any other status → every deal stopped. Each change is a new revision the
///   watcher "tasaf-deals" publishes as DL zips to every branch.
/// • Usage from the branches' BMS (salesorder_bridge.py) → TasafDealUsage; once every SKU's promoted CS is used the
///   TASAF becomes Completed (deals stopped, Post Evaluation started with the actual CS filled in).
/// • Quotas per branch for spedisc: promoted CS − what the other branches used (user decision: full CS everywhere,
///   synced; a small overshoot between syncs is accepted).
/// • CS given back (invoice cancelled / S.O. deallocated or deleted → its usage rows disappear; posted RFC → ReturnedCs)
///   return to the pool; a Completed / Closed TASAF reopens (→ Approved, deals restarted) if its end date has not
///   passed (user rule 2026-12-02).
/// </summary>
public class TasafDealService(AppDbContext db, ITasafPostEvalStarter postEvals, NotificationService notifications,
    ILogger<TasafDealService> log) : ITasafDealSync
{
    public const int DlTypeFreeGoods = 36;    // FREE GOODS PAYMENT (Process › getfreedeal accepts 31 / 36)
    public const int DlTypeDiscount = 33;     // REGULAR DISCOUNT (TYPE 1, % of the line)
    public const int DlTypeNotReflected = 40; // REBATE (not on the invoice; deal4mas only)
    private const int MaxDealCode = 999_999;  // branch deal4win.DEALCODE is N(6)
    /// <summary>Stopped deals keep being sent to the bridges (quota 0) this long.</summary>
    private static readonly TimeSpan StoppedQuotaWindow = TimeSpan.FromDays(60);

    private const string ReplacedReason = "No longer on the TASAF";

    private static DateOnly Today =>DateOnly.FromDateTime(DateTime.UtcNow.AddHours(8)); // Manila

    // ── keep the deals in line with the TASAF ────────────────────────

    public async Task SyncAsync(int tasafId, string reason)
    {
        try { await SyncCoreAsync(tasafId, reason); }
        catch (Exception ex) { log.LogError(ex, "TASAF {TasafId} deal sync failed ({Reason})", tasafId, reason); }
    }

    /// <param name="Key">Trade Deal free goods: the SKU (one deal per SKU); null for the other kinds.</param>
    private record Group(string Kind, int DlType, decimal? DiscPct, bool Reflected, List<TasafProduct> Products, string? Key = null);

    private static List<Group> Wanted(Tasaf t)
    {
        var prods = t.Products.Where(p => p.CProdNo.Length > 0 && p.PromotedVolCs > 0).OrderBy(p => p.LineNo).ToList();
        var groups = new List<Group>();
        if (t.PayFreeGoodsAp + t.PayFreeGoodsSalesman > 0)
        {
            if (TasafService.IsTradeDealProgram(t.ProgramType?.Name ?? ""))
            {
                // Trade Case / Trade Deal ("buy 10, get 1 free"): one reflected deal per SKU, as AUTOTPAR's dltype-36 deals
                // on the branches (MINQTY / FREEQTY per deal, the free SKU in tparcust FREEGOODS), so BMS Process gives the
                // free goods by itself (invoice.SCX a11213a1 needs MINQTY > 0 and a deal4win row = REFLECTED).
                foreach (var p in prods.Where(HasFreeGoodsTerms))
                    groups.Add(new Group(TasafDealKind.FreeGoods, DlTypeFreeGoods, null, true, [p], p.CProdNo));
            }
            else if (prods.Count > 0)
                // Samples / incentive payment: no minimum, the free goods are encoded by hand (getfreedeal checks them
                // against deal4mas + tparcust + tparprod), so one deal for the SKUs, not reflected.
                groups.Add(new Group(TasafDealKind.FreeGoods, DlTypeFreeGoods, null, false, prods));
        }
        else if (t.PayInvDeductionAp + t.PayInvDeductionSalesman > 0)
        {
            foreach (var g in prods.Where(p => p.DiscPct > 0).GroupBy(p => p.DiscPct!.Value).OrderBy(g => g.Key))
                groups.Add(new Group(TasafDealKind.Discount, DlTypeDiscount, g.Key, true, g.ToList()));
        }
        // Check / Off-Invoice — and Free Goods SKUs without Trade Deal terms — get a dealcode BMS knows but never applies.
        // No participating products = no dealcode at all, whatever the payment (user 2026-12-15: TASAFs without a
        // product scope, e.g. Bundling/Tie-Up account support, are exempted).
        if (groups.Count == 0 && prods.Count > 0 && (t.PayCheckAp + t.PayCheckSalesman + t.PayOffInvoiceAp + t.PayOffInvoiceSalesman
                                  + t.PayFreeGoodsAp + t.PayFreeGoodsSalesman > 0))
            groups.Add(new Group(TasafDealKind.NotReflected, DlTypeNotReflected, null, false, prods));
        return groups;
    }

    private static bool HasFreeGoodsTerms(TasafProduct p) =>
        p.MinQtyCs is >= 1 and <= 999 && p.FreeGoodsCs is >= 1 and <= 999 && p.FreeCProdNo.Length > 0;

    private async Task SyncCoreAsync(int tasafId, string reason)
    {
        var t = await db.Tasafs
            .Include(x => x.Products)
            .Include(x => x.ProgramType)
            .Include(x => x.Deals).ThenInclude(d => d.Products)
            .FirstOrDefaultAsync(x => x.Id == tasafId);
        if (t is null) return;

        var live = t.Status == TasafStatus.Approved;
        var wanted = live ? Wanted(t) : [];
        var start = t.StartDate ?? Today;
        var end = t.EndDate ?? start;
        var stopEnd = Today.AddDays(-1);
        var used = new HashSet<TasafDeal>();

        foreach (var g in wanted)
        {
            var d = t.Deals.FirstOrDefault(x => !used.Contains(x) && x.Kind == g.Kind && x.DiscPct == g.DiscPct
                && x.Reflected == g.Reflected && (g.Key is null || (x.Products.Count == 1 && x.Products[0].CProdNo == g.Key)));
            if (d is null)
            {
                d = new TasafDeal
                {
                    DealCode = await NextDealCodeAsync(), Kind = g.Kind, DlType = g.DlType, DiscPct = g.DiscPct,
                    Reflected = g.Reflected, StartDate = start, EndDate = end, Revision = 0
                };
                t.Deals.Add(d);
            }
            used.Add(d);
            var changed = d.Revision == 0 || d.StoppedAt is not null || d.StartDate != start || d.EndDate != end
                          || d.DlType != g.DlType || d.Reflected != g.Reflected
                          || !SameProducts(d.Products, g.Products, g.Key is not null);
            if (!changed) continue;
            d.DlType = g.DlType;
            d.Reflected = g.Reflected;
            d.StartDate = start;
            d.EndDate = end;
            d.StoppedAt = null;
            d.StopReason = string.Empty;
            d.Products.Clear();
            foreach (var p in g.Products)
                d.Products.Add(new TasafDealProduct
                {
                    CProdNo = p.CProdNo, Sku = p.Sku, QuotaCs = p.PromotedVolCs,
                    MinQtyCs = g.Key is null ? null : (int)p.MinQtyCs!.Value,
                    FreeQtyCs = g.Key is null ? null : (int)p.FreeGoodsCs!.Value,
                    FreeCProdNo = g.Key is null ? "" : p.FreeCProdNo
                });
            await QueueAsync(d);
        }

        foreach (var d in t.Deals.Where(x => !used.Contains(x) && x.StoppedAt is null))
        {
            d.StoppedAt = DateTime.UtcNow;
            d.StopReason = live ? ReplacedReason + " (SKUs / discount / payment changed)" : $"TASAF {t.Status}: {reason}";
            if (d.StopReason.Length > 200) d.StopReason = d.StopReason[..200];
            if (d.EndDate > stopEnd) d.EndDate = stopEnd;
            await QueueAsync(d);
        }
        await db.SaveChangesAsync();
    }

    private static bool SameProducts(List<TasafDealProduct> have, List<TasafProduct> want, bool freeTerms) =>
        have.Count == want.Count
        && have.OrderBy(p => p.CProdNo).Zip(want.OrderBy(p => p.CProdNo))
            .All(x => x.First.CProdNo == x.Second.CProdNo && x.First.QuotaCs == x.Second.PromotedVolCs && x.First.Sku == x.Second.Sku
                      && (freeTerms
                          ? x.First.MinQtyCs == (int?)x.Second.MinQtyCs && x.First.FreeQtyCs == (int?)x.Second.FreeGoodsCs
                            && x.First.FreeCProdNo == x.Second.FreeCProdNo
                          : x.First.MinQtyCs is null));

    /// <summary>New revision for the watcher, with its own zip stem.</summary>
    private async Task QueueAsync(TasafDeal d)
    {
        d.Revision++;
        d.Status = TasafDealStatus.Queued;
        d.Error = string.Empty;
        d.ZipStem = Base36(await NextZipSeqAsync());
        d.UpdatedAt = DateTime.UtcNow;
    }

    private async Task<int> NextDealCodeAsync()
    {
        var code = (await db.Database.SqlQueryRaw<int>(
            "UPDATE TasafDealNumberings SET NextDealCode = NextDealCode + 1 OUTPUT DELETED.NextDealCode AS [Value] WHERE Id = 1")
            .ToListAsync()).Single();
        if (code > MaxDealCode) throw new InvalidOperationException("HOMSys dealcodes ran past 999999 (BMS holds 6 digits).");
        return code;
    }

    private async Task<int> NextZipSeqAsync() =>
        (await db.Database.SqlQueryRaw<int>(
            "UPDATE TasafDealNumberings SET NextZipSeq = NextZipSeq + 1 OUTPUT DELETED.NextZipSeq AS [Value] WHERE Id = 1")
            .ToListAsync()).Single();

    private static string Base36(int n)
    {
        const string digits = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
        n %= 36 * 36 * 36;
        return new string([digits[n / 1296], digits[n / 36 % 36], digits[n % 36]]);
    }

    // ── form ─────────────────────────────────────────────────────────

    /// <summary>The TASAF's proponent (null = no such TASAF), for the branch encoder check.</summary>
    public async Task<int?> ProponentIdAsync(int tasafId) =>
        await db.Tasafs.Where(t => t.Id == tasafId).Select(t => (int?)t.ProponentUserId).FirstOrDefaultAsync();

    public async Task<TasafDealUsageViewDto> GetUsageAsync(int tasafId)
    {
        var deals = await db.TasafDeals.AsNoTracking().Include(d => d.Products).Include(d => d.Usage)
            .Where(d => d.TasafId == tasafId).OrderBy(d => d.DealCode).ToListAsync();
        return new TasafDealUsageViewDto
        {
            Deals = deals.Select(TasafDealDto.From).ToList(),
            Skus = deals.Where(d => d.Kind != TasafDealKind.NotReflected).SelectMany(d => d.Products.Select(p =>
            {
                var rows = d.Usage.Where(u => u.CProdNo == p.CProdNo).ToList();
                var usedCs = rows.Sum(Net);
                return new TasafDealSkuUsageDto
                {
                    DealCode = d.DealCode, CProdNo = p.CProdNo, Sku = p.Sku, QuotaCs = p.QuotaCs, UsedCs = usedCs,
                    ReturnedCs = rows.Sum(u => u.ReturnedCs), RemainingCs = Math.Max(0, p.QuotaCs - usedCs)
                };
            })).ToList(),
            Invoices = deals.SelectMany(d => d.Usage).OrderBy(u => u.InvDate ?? u.UsedOn).ThenBy(u => u.DocNo)
                .Select(u => new TasafDealInvoiceDto
                {
                    Branch = u.Branch, DealCode = u.DealCode, DocNo = u.DocNo, InvNo = u.InvNo, InvDate = u.InvDate,
                    CustKey = u.CustKey, CProdNo = u.CProdNo, QtyCs = u.QtyCs, QtyPc = u.QtyPc, ReturnedCs = u.ReturnedCs,
                    DiscAmt = u.DiscAmt, FgQty = u.FgQty, UsedOn = u.UsedOn
                }).ToList()
        };
    }

    // ── watcher ──────────────────────────────────────────────────────

    public async Task<List<TasafDealPublishDto>> GetPendingAsync()
    {
        var deals = await db.TasafDeals.AsNoTracking()
            .Include(d => d.Products)
            .Include(d => d.Tasaf!).ThenInclude(t => t.Customers)
            .Include(d => d.Tasaf!).ThenInclude(t => t.Branches).ThenInclude(b => b.Site)
            .Include(d => d.Tasaf!).ThenInclude(t => t.Steps)
            .Include(d => d.Tasaf!).ThenInclude(t => t.ProgramType)
            .Where(d => d.Status != TasafDealStatus.Published)
            .OrderBy(d => d.Id).Take(50).ToListAsync();
        var codes = deals.SelectMany(d => d.Products.Select(p => p.CProdNo)).Distinct().ToList();
        var master = await db.Products.AsNoTracking().Where(p => codes.Contains(p.CProdNo))
            .ToDictionaryAsync(p => p.CProdNo);
        return deals.Select(d =>
        {
            var t = d.Tasaf!;
            var last = t.Steps.Where(s => s.Status == TasafStepStatus.Approved).OrderByDescending(s => s.Seq).FirstOrDefault();
            return new TasafDealPublishDto
            {
                Id = d.Id, Revision = d.Revision, DealCode = d.DealCode, Kind = d.Kind, DlType = d.DlType,
                DiscPct = d.DiscPct, Reflected = d.Reflected, StartDate = d.StartDate, EndDate = d.EndDate,
                Stopped = d.StoppedAt is not null, ZipStem = d.ZipStem,
                RefNo = t.RefNo ?? "", Title = t.Title, ProgramType = t.ProgramType?.Name ?? "", Mechanics = t.Mechanics,
                ProponentName = t.ProponentName, ApprovedBy = last?.UserName ?? "", ApprovedAt = t.DecidedAt,
                TotalCost = t.TotalCost,
                BranchNames = t.Branches.OrderBy(b => b.LineNo).Select(b => b.Name).ToList(),
                Branches = t.Branches.OrderBy(b => b.LineNo).Select(b => new TasafDealPublishBranchDto
                {
                    Name = b.Site?.Name ?? b.Name, Scope = b.SiteId is null,
                    Whs = (b.Site?.Cuwhsenos ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList()
                }).ToList(),
                PublishedWhs = System.Text.RegularExpressions.Regex.Matches(d.PublishedFiles, @"DL(\d+)T")
                    .Select(m => m.Groups[1].Value).Distinct().ToList(),
                Customers = t.Customers.OrderBy(c => c.LineNo)
                    .Select(c => new TasafDealPublishCustomerDto { CustKey = c.CustKey, CusName = c.CusName }).ToList(),
                Products = d.Products.OrderBy(p => p.Id).Select(p =>
                {
                    master.TryGetValue(p.CProdNo, out var m);
                    return new TasafDealPublishProductDto
                    {
                        CProdNo = p.CProdNo, ProdNo = m?.ProdNo ?? (int.TryParse(p.CProdNo, out var n) ? n : 0),
                        ProdDesc = m?.ProdDesc ?? p.Sku, Pieces = m?.Pieces ?? 0, QtyPerPc = m?.QtyPerPc ?? 0,
                        Um = m?.Um ?? "", Supplier = m?.Supplier ?? 0, Category = m?.Category ?? "", QuotaCs = p.QuotaCs,
                        MinQtyCs = p.MinQtyCs, FreeQtyCs = p.FreeQtyCs, FreeCProdNo = p.FreeCProdNo
                    };
                }).ToList()
            };
        }).ToList();
    }

    /// <summary>The watcher uploaded revision <paramref name="revision"/>. False = not found.</summary>
    public async Task<bool> MarkPublishedAsync(int id, TasafDealPublishedDto dto)
    {
        var d = await db.TasafDeals.FirstOrDefaultAsync(x => x.Id == id);
        if (d is null) return false;
        if (dto.Revision != d.Revision) return true; // an older revision: the newer one is still queued
        d.Status = TasafDealStatus.Published;
        d.PublishedRevision = dto.Revision;
        d.PublishedAt = DateTime.UtcNow;
        d.Error = string.Empty;
        var files = string.Join(", ", dto.Files);
        d.PublishedFiles = files.Length > 2000 ? files[..2000] : files;
        await db.SaveChangesAsync();
        return true;
    }

    public async Task<bool> MarkFailedAsync(int id, TasafDealFailedDto dto)
    {
        var d = await db.TasafDeals.FirstOrDefaultAsync(x => x.Id == id);
        if (d is null) return false;
        if (dto.Revision != d.Revision) return true;
        d.Status = TasafDealStatus.Failed;
        d.Error = dto.Error.Length > 1000 ? dto.Error[..1000] : dto.Error;
        d.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return true;
    }

    // ── bridge ───────────────────────────────────────────────────────

    /// <summary>Net use of a usage row: CS used at Process less CS returned by RFC.</summary>
    private static decimal Net(TasafDealUsage u) => Math.Max(0, u.QtyCs - u.ReturnedCs);

    /// <summary>
    /// What a branch's spedisc must hold; stopped deals 0. invoice.SCX takes ALLOCCS − Σ its own spediscol (gross: BMS
    /// knows nothing of RFCs there), so ALLOCCS = promoted CS − the other branches' NET use + this branch's own RFC
    /// returns. That leaves the branch exactly promoted − everyone's net use.
    /// </summary>
    public async Task<List<BridgeDealQuotaDto>> GetQuotasAsync(string branch)
    {
        branch = branch.Trim().ToLowerInvariant();
        var since = DateTime.UtcNow - StoppedQuotaWindow;
        var deals = await db.TasafDeals.AsNoTracking().Include(d => d.Products)
            .Where(d => d.Kind != TasafDealKind.NotReflected && d.PublishedRevision > 0
                        && (d.StoppedAt == null || d.StoppedAt > since))
            .ToListAsync();
        var ids = deals.Select(d => d.Id).ToList();
        var rows = await db.TasafDealUsages.AsNoTracking().Where(u => ids.Contains(u.DealId)).ToListAsync();
        var otherUse = rows.Where(u => u.Branch != branch).GroupBy(u => (u.DealId, u.CProdNo))
            .ToDictionary(g => g.Key, g => g.Sum(Net));
        var ownReturned = rows.Where(u => u.Branch == branch).GroupBy(u => (u.DealId, u.CProdNo))
            .ToDictionary(g => g.Key, g => g.Sum(u => Math.Min(u.ReturnedCs, u.QtyCs)));
        return deals.SelectMany(d => d.Products.Select(p => new BridgeDealQuotaDto
        {
            DealCode = d.DealCode, CProdNo = p.CProdNo, From = d.StartDate, To = d.EndDate,
            AllocCs = d.StoppedAt is not null ? 0
                : Math.Max(0, p.QuotaCs - otherUse.GetValueOrDefault((d.Id, p.CProdNo))
                              + ownReturned.GetValueOrDefault((d.Id, p.CProdNo)))
        })).ToList();
    }

    /// <summary>Upserts a branch's usage rows (key branch + SO# + dealcode + SKU) and deletes removed ones. Rows for
    /// dealcodes that are not HOMSys deals are ignored. Returns the number of rows matched to a HOMSys deal.</summary>
    public async Task<int> RecordUsageAsync(string branch, BridgeDealUsageDto dto)
    {
        branch = branch.Trim().ToLowerInvariant();
        var codes = dto.Rows.Select(r => r.DealCode).Concat(dto.Removed.Select(r => r.DealCode)).Distinct().ToList();
        var deals = await db.TasafDeals.Where(d => codes.Contains(d.DealCode)).ToDictionaryAsync(d => d.DealCode);
        if (deals.Count == 0) return 0;
        var dealIds = deals.Values.Select(d => d.Id).ToList();
        var existing = await db.TasafDealUsages.Where(u => u.Branch == branch && dealIds.Contains(u.DealId)).ToListAsync();
        var byKey = existing.ToDictionary(u => (u.DocNo, u.DealCode, u.CProdNo.Trim()));
        var matched = 0;

        foreach (var r in dto.Rows)
        {
            if (!deals.TryGetValue(r.DealCode, out var d)) continue;
            matched++;
            var key = (r.DocNo, r.DealCode, r.CProdNo.Trim());
            if (!byKey.TryGetValue(key, out var u))
            {
                u = new TasafDealUsage { DealId = d.Id, DealCode = r.DealCode, Branch = branch, DocNo = r.DocNo, CProdNo = key.Item3 };
                db.TasafDealUsages.Add(u);
                byKey[key] = u;
            }
            u.QtyCs = r.QtyCs; u.QtyPc = r.QtyPc; u.ReturnedCs = Math.Clamp(r.ReturnedCs, 0, Math.Max(0, r.QtyCs));
            u.InvNo = r.InvNo; u.InvDate = r.InvDate;
            u.CustKey = (r.CustKey ?? "").Trim(); u.DiscAmt = r.DiscAmt; u.FgQty = r.FgQty; u.UsedOn = r.UsedOn;
            u.ReportedAt = DateTime.UtcNow;
        }
        foreach (var r in dto.Removed)
        {
            if (!deals.ContainsKey(r.DealCode)) continue;
            matched++;
            if (byKey.Remove((r.DocNo, r.DealCode, r.CProdNo.Trim()), out var u)) db.TasafDealUsages.Remove(u);
        }
        await db.SaveChangesAsync();

        foreach (var tasafId in deals.Values.Select(d => d.TasafId).Distinct())
        {
            await ReopenIfFreedAsync(tasafId);
            await CompleteIfUsedUpAsync(tasafId);
        }
        return matched;
    }

    /// <summary>
    /// User rule 2026-12-02: when a branch gives CS back (invoice cancelled, S.O. deallocated / deleted, RFC) a
    /// Completed or Closed TASAF opens again — back to Approved, its deals restarted at every branch with the freed
    /// CS — as long as its Duration TO (end date) has not passed. After the end date it stays as it is.
    /// Its post evaluation goes back to the proponent (Draft stays Draft; submitted / approved → Returned).
    /// </summary>
    private async Task ReopenIfFreedAsync(int tasafId)
    {
        var t = await db.Tasafs.Include(x => x.Actions)
            .Include(x => x.Deals).ThenInclude(d => d.Products)
            .Include(x => x.Deals).ThenInclude(d => d.Usage)
            .FirstOrDefaultAsync(x => x.Id == tasafId);
        if (t is null || t.Status is not (TasafStatus.Completed or TasafStatus.Closed)) return;
        if ((t.EndDate ?? t.StartDate) is not DateOnly end || Today > end) return;
        // Deals stopped by the TASAF's completion / closing — not ones replaced earlier (SKUs / discount changed).
        var products = t.Deals.Where(d => d.Kind != TasafDealKind.NotReflected && !d.StopReason.StartsWith(ReplacedReason))
            .SelectMany(d => d.Products.Select(p => (d, p))).ToList();
        var freed = products.Where(x => x.d.Usage.Where(u => u.CProdNo == x.p.CProdNo).Sum(Net) < x.p.QuotaCs)
            .Select(x => $"{x.p.CProdNo} {x.p.QuotaCs - x.d.Usage.Where(u => u.CProdNo == x.p.CProdNo).Sum(Net):0.##} CS")
            .ToList();
        if (freed.Count == 0) return;

        var from = t.Status;
        t.Status = TasafStatus.Approved;
        t.UpdatedAt = DateTime.UtcNow;
        t.UpdatedBy = "BMS";
        t.Actions.Add(new TasafAction
        {
            Action = "Reopened", FromStatus = from, ToStatus = TasafStatus.Approved, ByUserId = 0, ByName = "BMS",
            Role = "Deal", At = DateTime.UtcNow,
            Comment = Trim200($"CS given back in BMS (invoice cancelled / deallocated / RFC) before the end date {end:dd MMM yyyy}; free again: {string.Join(", ", freed)}")
        });
        var p = await db.TasafPostEvals.Include(x => x.Steps).FirstOrDefaultAsync(x => x.TasafId == tasafId);
        if (p is not null && p.Status != TasafPostEvalStatus.Draft)
        {
            foreach (var s in p.Steps.Where(s => s.Status == TasafStepStatus.Pending))
            {
                s.Status = TasafStepStatus.Skipped;
                s.Comment = "Not reached — the TASAF reopened (CS given back in BMS)";
            }
            p.Status = TasafPostEvalStatus.Returned;
            p.CurrentStepSeq = null;
            p.CurrentApproverUserId = null;
            p.DecidedAt = null;
            p.UpdatedAt = DateTime.UtcNow;
            p.UpdatedBy = "BMS";
        }
        await db.SaveChangesAsync();
        await SyncAsync(t.Id, "reopened: CS given back in BMS");
        await notifications.SendAsync([t.ProponentUserId], "TASAF reopened",
            $"{t.RefNo} — {t.Title}: CS were given back in BMS (invoice cancelled / deallocated / RFC), so it is Approved " +
            $"again and its deal runs at the branches until {end:dd MMM yyyy}. Free again: {string.Join(", ", freed)}.",
            "/tasafs", "tasaf", t.Id, emailRef: t.RefNo);
    }

    private static string Trim200(string s) => s.Length > 200 ? s[..200] : s;

    /// <summary>Approved → Completed once every live deal SKU has used its promoted CS (user request 2026-12-02).</summary>
    private async Task CompleteIfUsedUpAsync(int tasafId)
    {
        var t = await db.Tasafs.Include(x => x.Actions)
            .Include(x => x.Deals).ThenInclude(d => d.Products)
            .Include(x => x.Deals).ThenInclude(d => d.Usage)
            .FirstOrDefaultAsync(x => x.Id == tasafId);
        if (t is null || t.Status != TasafStatus.Approved) return;
        var liveProducts = t.Deals.Where(d => d.StoppedAt is null && d.Kind != TasafDealKind.NotReflected)
            .SelectMany(d => d.Products.Select(p => (d, p))).ToList();
        if (liveProducts.Count == 0) return;
        if (liveProducts.Any(x => x.d.Usage.Where(u => u.CProdNo == x.p.CProdNo).Sum(Net) < x.p.QuotaCs)) return;

        t.Status = TasafStatus.Completed;
        t.UpdatedAt = DateTime.UtcNow;
        t.UpdatedBy = "BMS";
        t.Actions.Add(new TasafAction
        {
            Action = "Completed", FromStatus = TasafStatus.Approved, ToStatus = TasafStatus.Completed, ByUserId = 0,
            ByName = "BMS", Role = "Deal", At = DateTime.UtcNow,
            Comment = $"All promoted CS used in BMS (dealcode {string.Join(", ", t.Deals.Where(d => d.StoppedAt is null).Select(d => d.DealCode))})"
        });
        await db.SaveChangesAsync();
        await SyncAsync(t.Id, "all promoted CS used");

        var started = false;
        try { started = await postEvals.StartAsync(t.Id, "all its promoted CS were used in BMS"); }
        catch (Exception ex) { log.LogError(ex, "Post evaluation start failed for TASAF {TasafId}", t.Id); }
        await FillPostEvalActualsAsync(t.Id);
        if (!started)
            await notifications.SendAsync([t.ProponentUserId], "TASAF completed",
                $"{t.RefNo} — {t.Title}: all its promoted CS were used in BMS, so it is now Completed.",
                "/tasafs", "tasaf", t.Id, emailRef: t.RefNo);
    }

    /// <summary>A post evaluation still with the proponent (Draft / Returned) gets each deal SKU's actual CS from the BMS
    /// usage (net of RFC returns) — refreshed every time the TASAF completes, so a reopen + re-complete stays right.</summary>
    private async Task FillPostEvalActualsAsync(int tasafId)
    {
        var p = await db.TasafPostEvals.Include(x => x.Lines).FirstOrDefaultAsync(x => x.TasafId == tasafId);
        if (p is null || p.Status is not (TasafPostEvalStatus.Draft or TasafPostEvalStatus.Returned)) return;
        var rows = await db.TasafDealUsages.Where(u => db.TasafDeals.Any(d => d.Id == u.DealId && d.TasafId == tasafId))
            .ToListAsync();
        var byCode = rows.GroupBy(u => u.CProdNo.Trim()).ToDictionary(g => g.Key, g => g.Sum(Net));
        var changed = false;
        foreach (var l in p.Lines)
            if (byCode.TryGetValue(l.CProdNo.Trim(), out var cs) && l.ActualCs != cs) { l.ActualCs = cs; changed = true; }
        if (changed) await db.SaveChangesAsync();
    }
}
