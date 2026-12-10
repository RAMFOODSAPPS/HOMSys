namespace HOMSys.Application.DTOs.Tasaf;

/// <summary>A TASAF's deal as shown on the form header / deal panel.</summary>
public class TasafDealDto
{
    public int Id { get; set; }
    public int DealCode { get; set; }
    public string Kind { get; set; } = string.Empty;
    public int DlType { get; set; }
    public decimal? DiscPct { get; set; }
    public bool Reflected { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public bool Stopped { get; set; }
    public string StopReason { get; set; } = string.Empty;
    /// <summary>Queued / Published / Failed (of the latest revision).</summary>
    public string Status { get; set; } = string.Empty;
    public string Error { get; set; } = string.Empty;
    public DateTime? PublishedAt { get; set; }
    public string PublishedFiles { get; set; } = string.Empty;

    public static TasafDealDto From(HOMSys.Domain.Entities.TasafDeal d) => new()
    {
        Id = d.Id, DealCode = d.DealCode, Kind = d.Kind, DlType = d.DlType, DiscPct = d.DiscPct, Reflected = d.Reflected,
        StartDate = d.StartDate, EndDate = d.EndDate, Stopped = d.StoppedAt is not null, StopReason = d.StopReason,
        Status = d.Status, Error = d.Error, PublishedAt = d.PublishedAt, PublishedFiles = d.PublishedFiles
    };
}

/// <summary>GET api/tasaf-deals/by-tasaf/{id}: deals + usage per SKU + the invoices that used them.</summary>
public class TasafDealUsageViewDto
{
    public List<TasafDealDto> Deals { get; set; } = [];
    public List<TasafDealSkuUsageDto> Skus { get; set; } = [];
    public List<TasafDealInvoiceDto> Invoices { get; set; } = [];
}

public class TasafDealSkuUsageDto
{
    public int DealCode { get; set; }
    public string CProdNo { get; set; } = string.Empty;
    public string Sku { get; set; } = string.Empty;
    public decimal QuotaCs { get; set; }
    /// <summary>Net: CS used less CS returned by RFC.</summary>
    public decimal UsedCs { get; set; }
    public decimal ReturnedCs { get; set; }
    public decimal RemainingCs { get; set; }
}

public class TasafDealInvoiceDto
{
    public string Branch { get; set; } = string.Empty;
    public int DealCode { get; set; }
    public int DocNo { get; set; }
    public int? InvNo { get; set; }
    public DateOnly? InvDate { get; set; }
    public string CustKey { get; set; } = string.Empty;
    public string CProdNo { get; set; } = string.Empty;
    public decimal QtyCs { get; set; }
    public decimal QtyPc { get; set; }
    public decimal ReturnedCs { get; set; }
    public decimal DiscAmt { get; set; }
    public decimal FgQty { get; set; }
    public DateOnly? UsedOn { get; set; }
}

// ── watcher "tasaf-deals" ────────────────────────────────────────

/// <summary>GET api/tasaf-deals/pending: everything the watcher needs to build the DL zip of the latest revision.</summary>
public class TasafDealPublishDto
{
    public int Id { get; set; }
    public int Revision { get; set; }
    public int DealCode { get; set; }
    public string Kind { get; set; } = string.Empty;
    public int DlType { get; set; }
    public decimal? DiscPct { get; set; }
    public bool Reflected { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public bool Stopped { get; set; }
    /// <summary>3 base-36 chars: zip = "DL" + WH + "T" + ZipStem.</summary>
    public string ZipStem { get; set; } = string.Empty;

    public string RefNo { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string ProgramType { get; set; } = string.Empty;
    public string Mechanics { get; set; } = string.Empty;
    public string ProponentName { get; set; } = string.Empty;
    public string ApprovedBy { get; set; } = string.Empty;
    public DateTime? ApprovedAt { get; set; }
    public decimal TotalCost { get; set; }
    public List<string> BranchNames { get; set; } = [];
    /// <summary>The TASAF's Branch(es) (user 2026-12-10: push each deal only to the branches that need it). The watcher
    /// sends the zip to the TPAR folders whose WH is in a branch's Whs (Site.Cuwhsenos) or whose name is the branch's.</summary>
    public List<TasafDealPublishBranchDto> Branches { get; set; } = [];
    /// <summary>WHs an earlier revision went to (from PublishedFiles): a change / stop must reach them too, even when the
    /// TASAF's branches have changed since.</summary>
    public List<string> PublishedWhs { get; set; } = [];
    public List<TasafDealPublishCustomerDto> Customers { get; set; } = [];
    public List<TasafDealPublishProductDto> Products { get; set; } = [];
}

public class TasafDealPublishBranchDto
{
    /// <summary>Branch name as picked (Site name, or a scope such as "ALL BRANCHES").</summary>
    public string Name { get; set; } = string.Empty;
    /// <summary>True for an ALL / LUZON / VISAYAS / MINDANAO scope (no Site): every branch.</summary>
    public bool Scope { get; set; }
    /// <summary>The Site's customer WHs (Site.Cuwhsenos), e.g. ["43", "83"].</summary>
    public List<string> Whs { get; set; } = [];
}

public class TasafDealPublishCustomerDto
{
    public string CustKey { get; set; } = string.Empty;
    public string CusName { get; set; } = string.Empty;
}

public class TasafDealPublishProductDto
{
    public string CProdNo { get; set; } = string.Empty;
    public int ProdNo { get; set; }
    public string ProdDesc { get; set; } = string.Empty;
    public int Pieces { get; set; }
    public int QtyPerPc { get; set; }
    public string Um { get; set; } = string.Empty;
    public int Supplier { get; set; }
    public string Category { get; set; } = string.Empty;
    public decimal QuotaCs { get; set; }
    /// <summary>Trade Case / Trade Deal free goods: buy MinQtyCs → FreeQtyCs of FreeCProdNo free (null = not such a deal).</summary>
    public int? MinQtyCs { get; set; }
    public int? FreeQtyCs { get; set; }
    public string FreeCProdNo { get; set; } = string.Empty;
}

public class TasafDealPublishedDto
{
    public int Revision { get; set; }
    /// <summary>Zip names uploaded, e.g. ["DL88T00A.zip", …].</summary>
    public List<string> Files { get; set; } = [];
}

public class TasafDealFailedDto
{
    public int Revision { get; set; }
    public string Error { get; set; } = string.Empty;
}

// ── salesorder_bridge.py ─────────────────────────────────────────

/// <summary>POST api/salesorders/bridge/deal-usage?branch=: rows to upsert + keys that no longer exist at the branch.</summary>
public class BridgeDealUsageDto
{
    public List<BridgeDealUsageRowDto> Rows { get; set; } = [];
    public List<BridgeDealUsageKeyDto> Removed { get; set; } = [];
}

public class BridgeDealUsageKeyDto
{
    public int DocNo { get; set; }
    public int DealCode { get; set; }
    public string CProdNo { get; set; } = string.Empty;
}

public class BridgeDealUsageRowDto : BridgeDealUsageKeyDto
{
    public decimal QtyCs { get; set; }
    public decimal QtyPc { get; set; }
    /// <summary>CS of this line returned by the invoice's posted RFCs (0 if none).</summary>
    public decimal ReturnedCs { get; set; }
    public int? InvNo { get; set; }
    public DateOnly? InvDate { get; set; }
    public string CustKey { get; set; } = string.Empty;
    public decimal DiscAmt { get; set; }
    public decimal FgQty { get; set; }
    public DateOnly? UsedOn { get; set; }
}

/// <summary>GET api/salesorders/bridge/deal-quotas?branch=: what the branch's spedisc must hold.</summary>
public class BridgeDealQuotaDto
{
    public int DealCode { get; set; }
    public string CProdNo { get; set; } = string.Empty;
    /// <summary>Quota − what the OTHER branches used (this branch counts its own spediscol). 0 once stopped.</summary>
    public decimal AllocCs { get; set; }
    public DateOnly From { get; set; }
    public DateOnly To { get; set; }
}
