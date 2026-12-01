using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HOMSys.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class CollectionsViewOnly : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.InsertData(
                table: "Permissions",
                columns: new[] { "Id", "Description", "Key", "Name" },
                values: new object[] { 32, "View-only: open every branch's collections and their attached files (CNC Viewer); changes nothing", "collections-view", "Collection Viewing" });

            migrationBuilder.InsertData(
                table: "RolePermissions",
                columns: new[] { "PermissionId", "RoleId" },
                values: new object[] { 32, 1 });

            // CNC Viewer (user 2026-12-01): opens every branch's collections and their files, and the PDC Monitor;
            // changes nothing. Idempotent like AddCncVerifier.
            migrationBuilder.Sql("""
                IF NOT EXISTS (SELECT 1 FROM Roles WHERE Name = 'CNC Viewer')
                    INSERT INTO Roles (Name, Description, CreatedAt, CreatedBy)
                    VALUES ('CNC Viewer', 'View-only: every branch''s collections with their attached files, and the PDC Monitor', GETUTCDATE(), 'system');

                INSERT INTO RolePermissions (RoleId, PermissionId)
                SELECT r.Id, p.Id FROM Roles r
                JOIN (VALUES ('CNC Viewer', 32), ('CNC Viewer', 24)) g(RoleName, PermId) ON g.RoleName = r.Name
                JOIN Permissions p ON p.Id = g.PermId
                WHERE NOT EXISTS (SELECT 1 FROM RolePermissions x WHERE x.RoleId = r.Id AND x.PermissionId = p.Id);
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DELETE FROM RolePermissions WHERE PermissionId = 32 AND RoleId <> 1");

            migrationBuilder.DeleteData(
                table: "RolePermissions",
                keyColumns: new[] { "PermissionId", "RoleId" },
                keyValues: new object[] { 32, 1 });

            migrationBuilder.DeleteData(
                table: "Permissions",
                keyColumn: "Id",
                keyValue: 32);
        }
    }
}
