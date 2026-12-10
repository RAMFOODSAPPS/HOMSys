namespace HOMSys.Domain.Entities;

/// <summary>
/// Approved annual trade budget for the TASAF Dashboard (user decision 2026-11-24): per year and sales group (ChainId / AreaId null),
/// per year and account chain, and per year and area for a group shown by area (LKA). A sales group with no budget of its own shows the total of its chains' budgets.
/// </summary>
public class TasafBudget
{
    public int Id { get; set; }
    public int Year { get; set; }
    public int SalesGroupId { get; set; }
    public TasafSalesGroup? SalesGroup { get; set; }
    /// <summary>Null (with AreaId null) = the sales group's own budget.</summary>
    public int? ChainId { get; set; }
    public TasafChain? Chain { get; set; }
    /// <summary>An area of a sales group shown by area on the dashboard (LKA); null otherwise.</summary>
    public int? AreaId { get; set; }
    public TasafArea? Area { get; set; }
    public decimal Amount { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public string UpdatedBy { get; set; } = string.Empty;
}

/// <summary>
/// A change to a year's TASAF budgets waiting for approval (Ms. Reg 2026-12-10: amounts are locked; only Admin and the
/// TMM enter them and every increase / decrease needs Ms. Imee's (COO, permission tasaf-budget-approve) approval before it
/// takes effect). The amounts change only on Approve. Kept for good as the budget history.
/// </summary>
public class TasafBudgetChange
{
    public int Id { get; set; }
    public int Year { get; set; }
    /// <summary>TasafBudgetChangeStatus.</summary>
    public string Status { get; set; } = TasafBudgetChangeStatus.Pending;
    public string Reason { get; set; } = string.Empty;
    public int RequestedByUserId { get; set; }
    public string RequestedByName { get; set; } = string.Empty;
    public DateTime RequestedAt { get; set; } = DateTime.UtcNow;
    public int? DecidedByUserId { get; set; }
    public string DecidedByName { get; set; } = string.Empty;
    public DateTime? DecidedAt { get; set; }
    public string DecisionComment { get; set; } = string.Empty;
    public List<TasafBudgetChangeLine> Lines { get; set; } = [];
}

public static class TasafBudgetChangeStatus
{
    public const string Pending = "Pending";
    public const string Approved = "Approved";
    public const string Rejected = "Rejected";
    public const string Cancelled = "Cancelled";
}

/// <summary>One budget line of a change: old → new (null = no budget). Label = a snapshot ("NKA – SVI - Main").</summary>
public class TasafBudgetChangeLine
{
    public int Id { get; set; }
    public int ChangeId { get; set; }
    public int SalesGroupId { get; set; }
    public int? ChainId { get; set; }
    public int? AreaId { get; set; }
    public string Label { get; set; } = string.Empty;
    public decimal? OldAmount { get; set; }
    public decimal? NewAmount { get; set; }
}

/// <summary>
/// A KAM's accounts on the budget dashboard (Ms. Reg 2026-12-10: a KAM sees only the budget of their own accounts): one
/// row per sales group + chain, or sales group + area for a group shown by area (LKA). Maintained by Admin / TMM.
/// </summary>
public class TasafBudgetViewer
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public User? User { get; set; }
    public int SalesGroupId { get; set; }
    public int? ChainId { get; set; }
    public int? AreaId { get; set; }
}
