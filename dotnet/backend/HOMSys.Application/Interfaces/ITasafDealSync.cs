namespace HOMSys.Application.Interfaces;

/// <summary>
/// Keeps a TASAF's BMS deals (TasafDeal) in line with the TASAF: called after its final approval and after every status
/// change that starts or stops it (revert, cancel, complete, reopen). Approved = deals live (one per kind / discount %,
/// new dealcodes as needed); anything else = deals stopped (END = yesterday, quota 0). Changes are queued for the watcher.
/// Implemented by HOMSys.Infrastructure.Data.TasafDealService. Never throws into the caller's workflow.
/// </summary>
public interface ITasafDealSync
{
    Task SyncAsync(int tasafId, string reason);
}
