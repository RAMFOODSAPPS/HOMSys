using System.Security.Claims;
using HOMSys.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace HOMSys.API.Controllers;

/// <summary>The signed-in user's first-time guides (page tours): done list, mark done, turn on again.</summary>
[ApiController]
[Route("api/guides")]
[Authorize]
public class UserGuidesController(UserGuideService guides) : ControllerBase
{
    private int UserId => int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;

    [HttpGet]
    public async Task<IActionResult> Done() => Ok(new { success = true, data = await guides.DoneAsync(UserId) });

    [HttpPost("{key}")]
    public async Task<IActionResult> MarkDone(string key)
    {
        var error = await guides.MarkDoneAsync(UserId, key);
        return error is null ? Ok(new { success = true }) : BadRequest(new { success = false, message = error });
    }

    /// <summary>Turn one guide on again.</summary>
    [HttpDelete("{key}")]
    public async Task<IActionResult> Reset(string key)
    {
        await guides.ResetAsync(UserId, key.Trim());
        return Ok(new { success = true });
    }

    /// <summary>Turn every guide on again.</summary>
    [HttpDelete]
    public async Task<IActionResult> ResetAll()
    {
        await guides.ResetAsync(UserId, null);
        return Ok(new { success = true });
    }
}
