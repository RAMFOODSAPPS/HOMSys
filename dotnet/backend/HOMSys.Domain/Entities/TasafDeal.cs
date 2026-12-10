namespace HOMSys.Domain.Entities;

/// <summary>
/// A BMS deal made from an Approved TASAF (user request 2026-12-02: "TASAF will be the new TPAR"). HOMSys gives it a
/// 6-digit DealCode (TasafDealNumbering, its own block so it never meets autotpar5's DEALCOMP series); the watcher job
/// "tasaf-deals" builds the same DL zip autotpar5 makes and uploads it to every branch's SharePoint TPAR folder, where
/// tpar-apply loads it into deal4mas / deal4win / tparcust / tparprod and the promoted CS quota into spedisc.
/// The deal kind follows the TASAF's Mode of Payment (user decision 2026-12-02): Free Goods → BMS free-goods deal
/// (dltype 36; the promoted CS are the free cases), Invoice Deduction → % discount (dltype 33, one deal per distinct %),
/// Check / Off-Invoice → a not-reflected deal (deal4mas only; never applied at Process).
/// </summary>
public class TasafDeal
{
    public int Id { get; set; }
    public int TasafId { get; set; }
    public Tasaf? Tasaf { get; set; }

    /// <summary>6 digits (branch deal4win.DEALCODE is N(6)); also the DL's TPARNUM / TPARNO.</summary>
    public int DealCode { get; set; }
    /// <summary>TasafDealKind.</summary>
    public string Kind { get; set; } = TasafDealKind.FreeGoods;
    /// <summary>BMS dltype (dltype.DBF): 36 FREEGOODS - ASSORTED, 33 REGULAR DISCOUNT, 40 REBATE.</summary>
    public int DlType { get; set; }
    /// <summary>Discount % of a Discount deal (e.g. 5.00 = 5%); null for the other kinds.</summary>
    public decimal? DiscPct { get; set; }
    public bool Reflected { get; set; }

    /// <summary>Deal dates sent to BMS. EndDate is moved to yesterday when the deal is stopped.</summary>
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    /// <summary>Set when the TASAF stops using it (Completed / reverted / cancelled / SKUs changed): BMS gets END =
    /// the day before and quota 0. Cleared when it runs again (Reopen / re-approval).</summary>
    public DateTime? StoppedAt { get; set; }
    public string StopReason { get; set; } = string.Empty;

    /// <summary>Bumped on every change that has to reach the branches again; the watcher publishes the latest.</summary>
    public int Revision { get; set; } = 1;
    public int PublishedRevision { get; set; }
    /// <summary>TasafDealStatus of the latest revision.</summary>
    public string Status { get; set; } = TasafDealStatus.Queued;
    public string Error { get; set; } = string.Empty;
    public DateTime? PublishedAt { get; set; }
    /// <summary>Zip names of the last publish, e.g. "DL88T00A, DL89T00A, …".</summary>
    public string PublishedFiles { get; set; } = string.Empty;
    /// <summary>The 3 base-36 chars of the zip stem (DL + WH + "T" + Stem); unique per publish.</summary>
    public string ZipStem { get; set; } = string.Empty;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }

    public List<TasafDealProduct> Products { get; set; } = [];
    public List<TasafDealUsage> Usage { get; set; } = [];
}

/// <summary>A SKU of a deal and its quota (the TASAF's promoted CS).</summary>
public class TasafDealProduct
{
    public int Id { get; set; }
    public int DealId { get; set; }
    public string CProdNo { get; set; } = string.Empty;
    public string Sku { get; set; } = string.Empty;
    public decimal QuotaCs { get; set; }
    /// <summary>Trade Case / Trade Deal free goods (2026-12-10): buy MinQtyCs, get FreeQtyCs of FreeCProdNo free —
    /// the DL's MINQTY / FREEQTY / FREETYPE and tparcust FREEGOODS, as AUTOTPAR's dltype-36 deals. Null otherwise.</summary>
    public int? MinQtyCs { get; set; }
    public int? FreeQtyCs { get; set; }
    public string FreeCProdNo { get; set; } = string.Empty;
}

/// <summary>
/// What BMS used of a deal: one row per branch + SO# + dealcode + SKU, from the branch's spediscol / oowkdis / oocudis
/// (salesorder_bridge.py). Upserted on that key; a removed row (re-process, invoice cancel, S.O. delete) is deleted.
/// </summary>
public class TasafDealUsage
{
    public int Id { get; set; }
    public int DealId { get; set; }
    public int DealCode { get; set; }
    /// <summary>The bridge's branch key (lower case, e.g. "mex").</summary>
    public string Branch { get; set; } = string.Empty;
    public int DocNo { get; set; }
    public string CProdNo { get; set; } = string.Empty;
    public decimal QtyCs { get; set; }
    public decimal QtyPc { get; set; }
    /// <summary>CS of this line given back by POSTED RFCs of the invoice (bridge, imtr_hdr/imtr_det); never more than
    /// QtyCs. Net use = QtyCs − ReturnedCs (user rule 2026-12-02: an RFC gives back only the returned CS).</summary>
    public decimal ReturnedCs { get; set; }
    public int? InvNo { get; set; }
    public DateOnly? InvDate { get; set; }
    public string CustKey { get; set; } = string.Empty;
    public decimal DiscAmt { get; set; }
    public decimal FgQty { get; set; }
    /// <summary>BMS transaction date of the Process that used it.</summary>
    public DateOnly? UsedOn { get; set; }
    public DateTime ReportedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>Single row (Id 1): the next HOMSys dealcode. Starts at 900001, far above autotpar5's series.</summary>
public class TasafDealNumbering
{
    public int Id { get; set; }
    public int NextDealCode { get; set; }
    /// <summary>Next zip stem number (base 36, 3 chars).</summary>
    public int NextZipSeq { get; set; }
}

public static class TasafDealKind
{
    public const string FreeGoods    = "FreeGoods";
    public const string Discount     = "Discount";
    public const string NotReflected = "NotReflected";
}

public static class TasafDealStatus
{
    /// <summary>Waiting for the watcher to build / upload the latest revision.</summary>
    public const string Queued    = "Queued";
    public const string Published = "Published";
    /// <summary>The last attempt failed (Error); the watcher retries.</summary>
    public const string Failed    = "Failed";
}
