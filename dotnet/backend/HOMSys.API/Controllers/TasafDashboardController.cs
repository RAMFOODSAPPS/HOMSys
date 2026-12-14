using HOMSys.Application.DTOs.Tasaf;
using HOMSys.Application.Services;
using HOMSys.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace HOMSys.API.Controllers;

/// <summary>
/// TASAF Dashboard: budget vs TASAFs per sales group and account chain. Full view = tasaf-dashboard (Admin / COO / TMM);
/// tasaf-budget-view = own view (NSM totals, GKAM groups, KAM accounts); budget changes are entered with tasaf-budget-edit
/// and take effect on tasaf-budget-approve's approval (TasafDashboardService checks each).
/// </summary>
[ApiController]
[Route("api/tasaf-dashboard")]
[Authorize(Policy = "tasaf-budget")]
public class TasafDashboardController(TasafDashboardService service) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get([FromQuery] int? year) =>
        Ok(new { success = true, data = await service.GetAsync(year) });

    /// <summary>Excel laid out like the page (same data and scope as Get).</summary>
    [HttpGet("export")]
    public async Task<IActionResult> Export([FromQuery] int? year)
    {
        var d = await service.GetAsync(year);
        return File(TasafDashboardExcelBuilder.Build(d), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            $"TASAF Budget Dashboard {d.Year}.xlsx");
    }

    /// <summary>Enters a budget change for approval (Admin / TMM).</summary>
    [HttpPut("budgets")]
    public async Task<IActionResult> SaveBudgets([FromBody] SaveTasafBudgetsDto dto) => Result(await service.SaveBudgetsAsync(dto));

    /// <summary>A year's budget changes, newest first (the history).</summary>
    [HttpGet("changes")]
    public async Task<IActionResult> Changes([FromQuery] int year) =>
        await service.GetChangesAsync(year) is { } list
            ? Ok(new { success = true, data = list })
            : StatusCode(403, new { success = false, message = "Budget changes are not shared with you." });

    [HttpPost("changes/{id:int}/approve")]
    public async Task<IActionResult> Approve(int id, [FromBody] TasafBudgetDecisionDto dto) => Result(await service.ApproveChangeAsync(id, dto));

    [HttpPost("changes/{id:int}/reject")]
    public async Task<IActionResult> Reject(int id, [FromBody] TasafBudgetDecisionDto dto) => Result(await service.RejectChangeAsync(id, dto));

    [HttpPost("changes/{id:int}/cancel")]
    public async Task<IActionResult> Cancel(int id) => Result(await service.CancelChangeAsync(id));

    /// <summary>KAMs and the accounts whose budget they see (Admin / TMM).</summary>
    [HttpGet("access")]
    public async Task<IActionResult> Access() =>
        await service.GetAccessAsync() is { } dto
            ? Ok(new { success = true, data = dto })
            : StatusCode(403, new { success = false, message = "Only Admin and the Trade Marketing Manager assign accounts." });

    [HttpPut("access/{userId:int}")]
    public async Task<IActionResult> SaveAccess(int userId, [FromBody] SaveTasafBudgetViewerDto dto) =>
        Result(await service.SaveAccessAsync(userId, dto));

    private IActionResult Result(string? error) =>
        error is null ? Ok(new { success = true }) : BadRequest(new { success = false, message = error });
}
