namespace HOMSys.Domain.Entities;

/// <summary>
/// Remittance Advice (NKA chains, user 2026-10-15): one customer payment (e.g. SVI check 8700129452) holding 1+ CRs.
/// Each CR is a normal Collection at Head Office whose invoices + deductions come from the chain's RA Excel
/// (one file per OR, see RemittanceLine). The Finance Verifier verifies the RA as a whole; its CRs follow its status.
/// Encoded by the Custodian Verifier (collections-ra-encode, every branch).
/// </summary>
public class Remittance
{
    public int Id { get; set; }

    /// <summary>Head Office: the CRs apply invoices of any branch; their ORs go to the HOMS Luzon / VisMin desk.</summary>
    public int SiteId { get; set; }
    public Site Site { get; set; } = null!;

    /// <summary>CHAIN NAME in the RA Excel (e.g. "SVI").</summary>
    public string ChainName { get; set; } = string.Empty;

    /// <summary>Check or BankTransfer — same rules as a CR.</summary>
    public PaymentMode PaymentMode { get; set; } = PaymentMode.Check;
    /// <summary>Drawee bank, check no. and date of the customer's check (none for a transfer).</summary>
    public string? Bank { get; set; }
    public string? CheckNo { get; set; }
    public DateOnly? CheckDate { get; set; }
    /// <summary>The whole payment; its CRs must add up to it before the RA can be submitted.</summary>
    public decimal CheckAmount { get; set; }

    /// <summary>One deposit slip for the payment; every member CR is put on it.</summary>
    public int? DepositBatchId { get; set; }
    public DepositBatch? DepositBatch { get; set; }

    public VerificationStatus VerificationStatus { get; set; } = VerificationStatus.Draft;
    public string? ReturnReason { get; set; }
    public string? VoidReason { get; set; }
    public string? Remarks { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public string CreatedBy { get; set; } = string.Empty;
    public DateTime? UpdatedAt { get; set; }
    public string? UpdatedBy { get; set; }
    public DateTime? SubmittedAt { get; set; }
    public DateTime? VerifiedAt { get; set; }
    public string? VerifiedBy { get; set; }

    public ICollection<Collection> Collections { get; set; } = [];
    public ICollection<RemittanceHistory> History { get; set; } = [];
    public ICollection<RemittanceAdjustment> Adjustments { get; set; } = [];
}

/// <summary>
/// One invoice block of a CR's RA Excel, as read, with what HOMSys found for it. The CR's applied invoices are rebuilt
/// from these lines: only lines that match their invoice are applied. A mismatch is corrected in the Excel and the
/// Excel uploaded again (user 2026-10-15: no accepting differences).
/// </summary>
public class RemittanceLine
{
    public int Id { get; set; }
    public int CollectionId { get; set; }
    public Collection Collection { get; set; } = null!;

    /// <summary>Excel row of the block's first line (1-based, as the user sees it).</summary>
    public int RowNo { get; set; }
    public int DocNo { get; set; }
    /// <summary>Warehouse = the invoice no.'s first two digits (the SL file it's in).</summary>
    public int WhseNo { get; set; }
    public string CustKey { get; set; } = string.Empty;
    public DateOnly? DocDate { get; set; }
    public string? BirSeries { get; set; }
    /// <summary>The Excel gave only the BIR series (Puregold, user 2026-11-25): DocNo was looked up in HOMS's B1 files
    /// (InvoiceBirSeries), not typed.</summary>
    public bool DocNoFromBir { get; set; }

    public decimal Gross { get; set; }
    public decimal Cewt { get; set; }
    public decimal RfcBoRtv { get; set; }
    public decimal Other { get; set; }
    public decimal Net { get; set; }
    /// <summary>"With TTC" = T (autocrcs): its CEWIT is credited to A/R with the net and debited to 10507 on the OR.</summary>
    public bool Ttc { get; set; }
    /// <summary>Each deduction row of the block: [{type, amount, remark, dealCode, rfcNo, ref}] (JSON).</summary>
    public string DeductionsJson { get; set; } = "[]";

    public int? PostedInvoiceId { get; set; }
    public PostedInvoice? PostedInvoice { get; set; }
    public decimal? SystemTotal { get; set; }
    /// <summary>Returns already posted in BMS for the invoice (positive), netted against the RA's RFC/BO/RTV.</summary>
    public decimal? SystemRfc { get; set; }
    /// <summary>Invoice fetch from HO (InvoiceSyncRequest) while it isn't in HOMSys yet.</summary>
    public int? FetchRequestId { get; set; }

    /// <summary>Comma-separated RemittanceFlags; empty = matched.</summary>
    public string Flags { get; set; } = string.Empty;

    /// <summary>"Escalate for adjustment" (user 2026-12-03): null, or <see cref="RemittanceAdjustStatus.Pending"/> while its
    /// request waits for the CNC Manager / Finance Manager, <see cref="RemittanceAdjustStatus.Approved"/> once accepted — the
    /// line is then applied despite its flags (see RemittanceAdjustment). Replacing the Excel drops it (new lines).</summary>
    public string? AdjustStatus { get; set; }
    /// <summary>Why the encoder asked to accept it: a <see cref="RemittanceAdjustRemarks"/> code.</summary>
    public string? AdjustRemark { get; set; }
    /// <summary>The request it is in (pending or approved).</summary>
    public int? AdjustmentId { get; set; }
    /// <summary>What an accepted line applies to its invoice: min(Net, Expected amt.); the rest stays unapplied on the CR.</summary>
    public decimal? AcceptedAmount { get; set; }

    public bool IsAccepted => AdjustStatus == RemittanceAdjustStatus.Approved;
}

public static class RemittanceAdjustStatus
{
    public const string Pending = "Pending", Approved = "Approved";
}

/// <summary>The reasons an encoder can give for accepting a line that doesn't match (user 2026-12-03).</summary>
public static class RemittanceAdjustRemarks
{
    public static readonly IReadOnlyList<(string Code, string Label)> All =
    [
        ("OVERPAYMENT", "Overpayment – on-account"),
        ("NEXT_RA", "Chain to deduct in next RA"),
        ("WRONG_INVOICE", "RFC on wrong invoice"),
        ("RFC_NOT_ISSUED", "RFC/RTV not yet issued"),
    ];

    public static string? Label(string? code) => All.FirstOrDefault(x => x.Code == code).Label;
}

public enum RemittanceAdjustmentStatus { ForCnc, ForFinance, Approved, Rejected, Cancelled }

/// <summary>
/// "Escalate for adjustment" (user 2026-12-03): the encoder ticks Needs-review lines of one CR, gives each a remark, and asks
/// to apply them anyway. Signed by the CNC Manager (collections-ra-adjust), then the Finance Manager (collections-manage);
/// on the final approval the lines are accepted (applied at min(Net, Expected amt.), the rest unapplied on the CR). Reject
/// (either stage) or Cancel (the encoder) puts them back to Needs review. Kept as the record.
/// </summary>
public class RemittanceAdjustment
{
    public int Id { get; set; }
    public int RemittanceId { get; set; }
    public Remittance Remittance { get; set; } = null!;
    /// <summary>The CR (no FK: a never-submitted CR can be removed later; ReceiptNo is the snapshot).</summary>
    public int CollectionId { get; set; }
    public string ReceiptNo { get; set; } = string.Empty;

    public RemittanceAdjustmentStatus Status { get; set; } = RemittanceAdjustmentStatus.ForCnc;
    public string? Note { get; set; }

    public DateTime RequestedAt { get; set; } = DateTime.UtcNow;
    public string RequestedBy { get; set; } = string.Empty;
    public int? RequestedById { get; set; }
    public DateTime? CncAt { get; set; }
    public string? CncBy { get; set; }
    public string? CncComment { get; set; }
    public DateTime? FinanceAt { get; set; }
    public string? FinanceBy { get; set; }
    public string? FinanceComment { get; set; }
    /// <summary>Who rejected / cancelled, and why.</summary>
    public DateTime? ClosedAt { get; set; }
    public string? ClosedBy { get; set; }
    public string? CloseReason { get; set; }

    public ICollection<RemittanceAdjustmentLine> Lines { get; set; } = [];

    public bool IsOpen => Status is RemittanceAdjustmentStatus.ForCnc or RemittanceAdjustmentStatus.ForFinance;
}

/// <summary>A line of the request, as it was when escalated (the RA line itself is rebuilt on Replace Excel).</summary>
public class RemittanceAdjustmentLine
{
    public int Id { get; set; }
    public int RemittanceAdjustmentId { get; set; }
    public RemittanceAdjustment Adjustment { get; set; } = null!;
    public int? RemittanceLineId { get; set; }
    public int RowNo { get; set; }
    public int DocNo { get; set; }
    public string CustKey { get; set; } = string.Empty;
    public string? CustName { get; set; }
    public string Flags { get; set; } = string.Empty;
    public decimal Net { get; set; }
    public decimal? OpenBalance { get; set; }
    public decimal? Expected { get; set; }
    public string Remark { get; set; } = string.Empty;
}

/// <summary>Why a line doesn't match its invoice. Every flag but the <see cref="Soft"/> ones blocks submit (no accepting
/// differences): correct the RA Excel and upload it again. RfcDiff (the chain's RFC/BO/RTV vs the RFCs posted in HOMS A/R)
/// is soft since 2026-11-26: the line is applied and its return waits for its RFC like any receipt's — the OR is held from
/// HOMS A/R until the CNC Verifier links it (or it links itself), "aligned first before AR will clear" (user).</summary>
public static class RemittanceFlags
{
    /// <summary>Shown, but the line is applied and the RA can be submitted.</summary>
    public static readonly IReadOnlySet<string> Soft = new HashSet<string> { "RfcDiff" };

    /// <summary>VatExcluded: the RA gross is the invoice total without its 12% VAT (e.g. SVI's Butuan invoices) —
    /// a GrossDiff with a known cause; the VAT stays open on the invoice.</summary>
    /// <summary>BirNotFound / BirAmbiguous: a line given only by its BIR series that HOMS's B1 files map to no invoice of
    /// the customer (not there yet, or mistyped) / to several.</summary>
    public const string Fetching = "Fetching", NotFound = "NotFound", GrossDiff = "GrossDiff", VatExcluded = "VatExcluded", CustDiff = "CustDiff",
        DateDiff = "DateDiff", RfcDiff = "RfcDiff", OverBalance = "OverBalance", NetMismatch = "NetMismatch", Duplicate = "Duplicate",
        BirNotFound = "BirNotFound", BirAmbiguous = "BirAmbiguous";

    /// <summary>Chains whose remittances show the invoices without VAT (user 2026-11-25: Puregold — chain "PGOLD" in
    /// soachain's chain Excel): a VAT-excluded gross is their normal, so it's a match, not a VatExcluded flag.</summary>
    public static bool ReportsWithoutVat(string? chain) => IsPuregold(chain);

    /// <summary>Puregold goes by "PGOLD" in soachain's chain Excel; custodians may type "Puregold" (user 2026-11-26: same chain).</summary>
    public static bool IsPuregold(string? chain)
    {
        var n = new string((chain ?? "").ToUpperInvariant().Where(char.IsLetterOrDigit).ToArray());
        return n.StartsWith("PGOLD", StringComparison.Ordinal) || n.Contains("PUREGOLD", StringComparison.Ordinal);
    }

    /// <summary>The RA's chain vs the chain named in its Excel: same name (case-insensitive), or both Puregold ("Puregold" = "PGOLD").</summary>
    public static bool SameChain(string? a, string? b) =>
        string.Equals((a ?? "").Trim(), (b ?? "").Trim(), StringComparison.OrdinalIgnoreCase) || (IsPuregold(a) && IsPuregold(b));
}

/// <summary>
/// HOMS's BIR series of an invoice: the printed sales-invoice serial(s) BIRNOFR..BIRNOTO, read from
/// F:\HOMS\RAM\ARCHIVES\B103{MMYY}.DBF (the files DCSR's soachain fills the chain Excel's "BIR Series" from) by the
/// LegacyMasterWatcher "bir-series" job. A chain that lists invoices by BIR series (Puregold) is matched through it.
/// </summary>
public class InvoiceBirSeries
{
    public int Id { get; set; }
    /// <summary>The B1 file it came from, e.g. "B1030826".</summary>
    public string SourceFile { get; set; } = string.Empty;
    /// <summary>BCODE: the branch (the invoice no.'s first two digits).</summary>
    public int WhseNo { get; set; }
    public int DocId { get; set; }
    public int DocNo { get; set; }
    public DateOnly? DocDate { get; set; }
    public int BirFrom { get; set; }
    public int BirTo { get; set; }
}

public class RemittanceHistory
{
    public int Id { get; set; }
    public int RemittanceId { get; set; }
    public Remittance Remittance { get; set; } = null!;
    public string Action { get; set; } = string.Empty;
    public string? FromStatus { get; set; }
    public string? ToStatus { get; set; }
    public string? Reason { get; set; }
    public DateTime At { get; set; } = DateTime.UtcNow;
    public string By { get; set; } = string.Empty;
}
