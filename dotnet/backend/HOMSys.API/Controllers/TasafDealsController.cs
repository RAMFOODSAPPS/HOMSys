using System.Security.Claims;
using HOMSys.Application.Services;
using HOMSys.Application.DTOs.Tasaf;
using HOMSys.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace HOMSys.API.Controllers;

/// <summary>BMS deals of Approved TASAFs (TasafDeal): the form's deal / usage panel.</summary>
[ApiController]
[Route("api/tasaf-deals")]
[Authorize(Policy = "tasaf")]
public class TasafDealsController(TasafDealService service) : ControllerBase
{
    /// <summary>Deals, promoted / used / remaining CS per SKU and the invoices that used them.</summary>
    [HttpGet("by-tasaf/{tasafId:int}")]
    public async Task<IActionResult> Usage(int tasafId)
    {
        // Branch encoder (BA): only the TASAFs they encoded.
        if (TasafAccess.IsOwnOnly(User)
            && (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var me) || await service.ProponentIdAsync(tasafId) != me))
            return StatusCode(403, new { success = false, message = TasafAccess.OwnOnlyMessage });
        return Ok(new { success = true, data = await service.GetUsageAsync(tasafId) });
    }

    /// <summary>Admin: bring the TASAF's deals in line with it now (e.g. a TASAF approved before deals existed).</summary>
    [HttpPost("by-tasaf/{tasafId:int}/sync")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Sync(int tasafId)
    {
        await service.SyncAsync(tasafId, "synced by Admin");
        return Ok(new { success = true, data = await service.GetUsageAsync(tasafId) });
    }
}

/// <summary>
/// Headless surface for the HO watcher job "tasaf-deals" (builds + uploads the DL zips) and salesorder_bridge.py
/// (deal usage up, spedisc quotas down). Static API key (X-Api-Key = HeadlessApiKey), like SalesOrderBridgeController.
/// </summary>
[ApiController]
[AllowAnonymous]
public class TasafDealSyncController(TasafDealService service, IConfiguration config) : ControllerBase
{
    private bool IsAuthorized(string? apiKey)
    {
        var expected = config["HeadlessApiKey"];
        return !string.IsNullOrEmpty(expected) && apiKey == expected;
    }

    private UnauthorizedObjectResult Denied() => Unauthorized(new { success = false, message = "Invalid or missing X-Api-Key." });

    /// <summary>IT: bring ONE TASAF's deals in line with it now (e.g. one approved before deals existed). Deliberately
    /// per TASAF: a deal reaches every branch, so old Approved TASAFs are never swept in automatically.</summary>
    [HttpPost("api/tasaf-deals/sync/{tasafId:int}")]
    public async Task<IActionResult> SyncOne(int tasafId, [FromHeader(Name = "X-Api-Key")] string? apiKey)
    {
        if (!IsAuthorized(apiKey)) return Denied();
        await service.SyncAsync(tasafId, "synced by IT");
        return Ok(new { success = true, data = await service.GetUsageAsync(tasafId) });
    }

    /// <summary>Deal revisions waiting to be published (Queued / Failed), with everything the DL zip needs.</summary>
    [HttpGet("api/tasaf-deals/pending")]
    public async Task<IActionResult> Pending([FromHeader(Name = "X-Api-Key")] string? apiKey)
    {
        if (!IsAuthorized(apiKey)) return Denied();
        return Ok(new { success = true, data = await service.GetPendingAsync() });
    }

    [HttpPost("api/tasaf-deals/{id:int}/published")]
    public async Task<IActionResult> Published(int id, [FromBody] TasafDealPublishedDto dto,
        [FromHeader(Name = "X-Api-Key")] string? apiKey)
    {
        if (!IsAuthorized(apiKey)) return Denied();
        return await service.MarkPublishedAsync(id, dto)
            ? Ok(new { success = true })
            : NotFound(new { success = false, message = "Deal not found." });
    }

    [HttpPost("api/tasaf-deals/{id:int}/failed")]
    public async Task<IActionResult> Failed(int id, [FromBody] TasafDealFailedDto dto,
        [FromHeader(Name = "X-Api-Key")] string? apiKey)
    {
        if (!IsAuthorized(apiKey)) return Denied();
        return await service.MarkFailedAsync(id, dto)
            ? Ok(new { success = true })
            : NotFound(new { success = false, message = "Deal not found." });
    }

    /// <summary>What the branch's spedisc must hold for HOMSys deals (quota less the other branches' use).</summary>
    [HttpGet("api/salesorders/bridge/deal-quotas")]
    public async Task<IActionResult> Quotas([FromQuery] string branch, [FromHeader(Name = "X-Api-Key")] string? apiKey)
    {
        if (!IsAuthorized(apiKey)) return Denied();
        if (string.IsNullOrWhiteSpace(branch))
            return BadRequest(new { success = false, message = "branch query parameter is required." });
        return Ok(new { success = true, data = await service.GetQuotasAsync(branch) });
    }

    /// <summary>The branch's deal usage (spediscol + invoice / discount details); rows of other dealcodes are ignored.</summary>
    [HttpPost("api/salesorders/bridge/deal-usage")]
    public async Task<IActionResult> Usage([FromQuery] string branch, [FromBody] BridgeDealUsageDto dto,
        [FromHeader(Name = "X-Api-Key")] string? apiKey)
    {
        if (!IsAuthorized(apiKey)) return Denied();
        if (string.IsNullOrWhiteSpace(branch))
            return BadRequest(new { success = false, message = "branch query parameter is required." });
        return Ok(new { success = true, data = new { matched = await service.RecordUsageAsync(branch, dto) } });
    }
}
