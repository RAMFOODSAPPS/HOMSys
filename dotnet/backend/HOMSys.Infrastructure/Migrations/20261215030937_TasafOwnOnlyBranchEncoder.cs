using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HOMSys.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class TasafOwnOnlyBranchEncoder : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.InsertData(
                table: "Permissions",
                columns: new[] { "Id", "Description", "Key", "Name" },
                values: new object[] { 37, "Branch encoder (BA): files TASAFs for their own branch only and, in every TASAF module (TASAF List, TPAR, Worksheets, Post Evaluation), sees only the TASAFs they encoded", "tasaf-own-only", "TASAF: Own TASAFs Only" });

            // User 2026-12-15: Branch Administrators encode TASAFs too (17 tasaf), restricted to their own branch and to
            // the TASAFs they encoded in every TASAF module (37). Role matched by name, idempotent.
            migrationBuilder.Sql("""
                INSERT INTO RolePermissions (RoleId, PermissionId)
                SELECT r.Id, g.PermId FROM Roles r
                CROSS JOIN (VALUES (17), (37)) g(PermId)
                WHERE r.Name = N'BRANCH ADMINISTRATOR'
                  AND NOT EXISTS (SELECT 1 FROM RolePermissions x WHERE x.RoleId = r.Id AND x.PermissionId = g.PermId);
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DELETE rp FROM RolePermissions rp JOIN Roles r ON r.Id = rp.RoleId
                WHERE rp.PermissionId = 37 OR (rp.PermissionId = 17 AND r.Name = N'BRANCH ADMINISTRATOR');
                """);
            migrationBuilder.DeleteData(
                table: "Permissions",
                keyColumn: "Id",
                keyValue: 37);
        }
    }
}
