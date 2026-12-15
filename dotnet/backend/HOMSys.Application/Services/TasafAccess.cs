using System.Security.Claims;

namespace HOMSys.Application.Services;

/// <summary>
/// Branch encoders (Branch Administrators, user 2026-12-15): permission 37 <c>tasaf-own-only</c>. They file TASAFs for
/// their own branch only and, in every TASAF module (TASAF List / form, TPAR, Worksheets, Post Evaluation, notifications),
/// see only the TASAFs they encoded themselves — nothing filed by other branches or by KAMs / managers.
/// Admin and View All are never restricted.
/// </summary>
public static class TasafAccess
{
    public const string OwnOnlyPermission = "tasaf-own-only";
    public const string OwnOnlyMessage = "You can only open the TASAFs you encoded.";

    public static bool IsOwnOnly(ClaimsPrincipal? p) =>
        p is not null && !p.IsInRole("Admin")
        && p.HasClaim("permission", OwnOnlyPermission)
        && !p.HasClaim("permission", "tasaf-view-all");
}
