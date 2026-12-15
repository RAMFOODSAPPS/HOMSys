namespace HOMSys.Application.DTOs.Tasaf;

/// <summary>TASAF Dashboard (budget dashboard) for one year: the "By Sales Group" and "By Account Chain" views.</summary>
public class TasafDashboardDto
{
    public int Year { get; set; }
    /// <summary>Years with TASAFs or budgets (plus this year), newest first.</summary>
    public List<int> Years { get; set; } = [];
    /// <summary>May enter budget changes and assign KAMs' accounts (Admin / tasaf-budget-edit = TMM).</summary>
    public bool CanEditBudget { get; set; }
    /// <summary>May approve / reject budget changes (Admin / tasaf-budget-approve = COO).</summary>
    public bool CanApproveBudget { get; set; }
    /// <summary>"full" (Admin / COO / TMM), "limited" (NSM totals, GKAM group(s), KAM accounts) or "none".</summary>
    public string Scope { get; set; } = "full";
    /// <summary>What a limited view shows, e.g. "Your accounts: SVI - Main".</summary>
    public string ScopeNote { get; set; } = string.Empty;
    /// <summary>Branch encoder (BA): only their own TASAFs; Budget and Balance are not shown.</summary>
    public bool HideBudget { get; set; }
    /// <summary>The year's budget change waiting for approval (shown to full-view / entry / approval users only).</summary>
    public TasafBudgetChangeDto? PendingChange { get; set; }
    public List<TasafDashboardRowDto> BySalesGroup { get; set; } = [];
    public List<TasafDashboardRowDto> ByChain { get; set; } = [];
}

/// <summary>
/// One dashboard row. ChainId and AreaId null = a whole sales group. Created = every TASAF but Draft / Cancelled; Approved =
/// Approved + Completed; Completed = Completed, valued at their approved TPARs; Closed = after post-evaluation (not built
/// yet, so 0); Balance = Budget − Approved amount. A TASAF with several chains (or areas) splits its amount evenly among them.
/// </summary>
public class TasafDashboardRowDto
{
    public int SalesGroupId { get; set; }
    public string SalesGroup { get; set; } = string.Empty;
    public int? ChainId { get; set; }
    public string? Chain { get; set; }
    /// <summary>Set on the area rows of a group shown by area (LKA) in the sales-group view.</summary>
    public int? AreaId { get; set; }
    public string? Area { get; set; }
    /// <summary>The budget entered for this row (null = none).</summary>
    public decimal? BudgetEntered { get; set; }
    /// <summary>Budget used: entered, else (sales group row) its chains' budgets added up.</summary>
    public decimal Budget { get; set; }
    public int CreatedCount { get; set; }
    public decimal CreatedAmount { get; set; }
    public int ApprovedCount { get; set; }
    public decimal ApprovedAmount { get; set; }
    public int CompletedCount { get; set; }
    public decimal CompletedAmount { get; set; }
    public int ClosedCount { get; set; }
    public decimal ClosedAmount { get; set; }
    public decimal Balance { get; set; }
}

public class SaveTasafBudgetsDto
{
    public int Year { get; set; }
    /// <summary>Why the budgets change (required): goes to the approver.</summary>
    public string Reason { get; set; } = string.Empty;
    public List<TasafBudgetItemDto> Items { get; set; } = [];
}

/// <summary>Amount null = remove that budget.</summary>
public class TasafBudgetItemDto
{
    public int SalesGroupId { get; set; }
    public int? ChainId { get; set; }
    public int? AreaId { get; set; }
    public decimal? Amount { get; set; }
}

/// <summary>A budget change request (Pending → Approved / Rejected / Cancelled) and its lines.</summary>
public class TasafBudgetChangeDto
{
    public int Id { get; set; }
    public int Year { get; set; }
    public string Status { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public string RequestedByName { get; set; } = string.Empty;
    public DateTime RequestedAt { get; set; }
    public string DecidedByName { get; set; } = string.Empty;
    public DateTime? DecidedAt { get; set; }
    public string DecisionComment { get; set; } = string.Empty;
    public bool CanApprove { get; set; }
    public bool CanCancel { get; set; }
    public List<TasafBudgetChangeLineDto> Lines { get; set; } = [];
}

public class TasafBudgetChangeLineDto
{
    public string Label { get; set; } = string.Empty;
    public decimal? OldAmount { get; set; }
    public decimal? NewAmount { get; set; }
}

public class TasafBudgetDecisionDto
{
    public string? Comment { get; set; }
}

/// <summary>A budget line a KAM can be given: a sales group's chain, or an area of a group shown by area (LKA).</summary>
public class TasafBudgetAccountDto
{
    public int SalesGroupId { get; set; }
    public int? ChainId { get; set; }
    public int? AreaId { get; set; }
    public string Label { get; set; } = string.Empty;
}

/// <summary>A sales group user (KAM) and the accounts whose budget they see.</summary>
public class TasafBudgetViewerDto
{
    public int UserId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string SalesGroups { get; set; } = string.Empty;
    public List<TasafBudgetAccountDto> Accounts { get; set; } = [];
}

public class TasafBudgetAccessDto
{
    public List<TasafBudgetViewerDto> Users { get; set; } = [];
    public List<TasafBudgetAccountDto> Options { get; set; } = [];
}

public class SaveTasafBudgetViewerDto
{
    public List<TasafBudgetAccountDto> Accounts { get; set; } = [];
}
