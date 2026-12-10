using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace HOMSys.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class TasafBudgetAccessApproval : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "TasafBudgetChanges",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Year = table.Column<int>(type: "int", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    RequestedByUserId = table.Column<int>(type: "int", nullable: false),
                    RequestedByName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    RequestedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    DecidedByUserId = table.Column<int>(type: "int", nullable: true),
                    DecidedByName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    DecidedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    DecisionComment = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TasafBudgetChanges", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "TasafBudgetViewers",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    SalesGroupId = table.Column<int>(type: "int", nullable: false),
                    ChainId = table.Column<int>(type: "int", nullable: true),
                    AreaId = table.Column<int>(type: "int", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TasafBudgetViewers", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TasafBudgetViewers_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "TasafBudgetChangeLines",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ChangeId = table.Column<int>(type: "int", nullable: false),
                    SalesGroupId = table.Column<int>(type: "int", nullable: false),
                    ChainId = table.Column<int>(type: "int", nullable: true),
                    AreaId = table.Column<int>(type: "int", nullable: true),
                    Label = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    OldAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                    NewAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TasafBudgetChangeLines", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TasafBudgetChangeLines_TasafBudgetChanges_ChangeId",
                        column: x => x.ChangeId,
                        principalTable: "TasafBudgetChanges",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.InsertData(
                table: "Permissions",
                columns: new[] { "Id", "Description", "Key", "Name" },
                values: new object[,]
                {
                    { 34, "Budget dashboard limited to one's own: NSM = every sales group's total only; GKAM = their sales group(s); KAM = the accounts assigned to them", "tasaf-budget-view", "TASAF Budget (own accounts)" },
                    { 35, "Enter / change TASAF budgets and assign KAMs' accounts; every change waits for approval (TMM)", "tasaf-budget-edit", "TASAF Budget Entry" },
                    { 36, "Approve or reject TASAF budget changes before they take effect (COO)", "tasaf-budget-approve", "TASAF Budget Approval" }
                });

            migrationBuilder.InsertData(
                table: "RolePermissions",
                columns: new[] { "PermissionId", "RoleId" },
                values: new object[,]
                {
                    { 34, 1 },
                    { 35, 1 },
                    { 36, 1 }
                });

            migrationBuilder.CreateIndex(
                name: "IX_TasafBudgetChangeLines_ChangeId",
                table: "TasafBudgetChangeLines",
                column: "ChangeId");

            migrationBuilder.CreateIndex(
                name: "IX_TasafBudgetChanges_Year_Status",
                table: "TasafBudgetChanges",
                columns: new[] { "Year", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_TasafBudgetViewers_UserId_SalesGroupId_ChainId_AreaId",
                table: "TasafBudgetViewers",
                columns: new[] { "UserId", "SalesGroupId", "ChainId", "AreaId" },
                unique: true);

            // Ms. Reg 2026-12-10 (roles matched by name, idempotent): KAM / GKAM / NSM see their own budget view (34);
            // TMM enters budget changes (35); COO (Ms. Imee) approves them (36).
            migrationBuilder.Sql("""
                INSERT INTO RolePermissions (RoleId, PermissionId)
                SELECT r.Id, g.PermId FROM Roles r
                JOIN (VALUES ('KAM', 34), ('GKAM', 34), ('NSM', 34), ('TMM', 35), ('COO', 36)) g(RoleName, PermId) ON g.RoleName = r.Name
                WHERE NOT EXISTS (SELECT 1 FROM RolePermissions x WHERE x.RoleId = r.Id AND x.PermissionId = g.PermId);
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DELETE FROM RolePermissions WHERE PermissionId IN (34, 35, 36) AND RoleId <> 1;");

            migrationBuilder.DropTable(
                name: "TasafBudgetChangeLines");

            migrationBuilder.DropTable(
                name: "TasafBudgetViewers");

            migrationBuilder.DropTable(
                name: "TasafBudgetChanges");

            migrationBuilder.DeleteData(
                table: "RolePermissions",
                keyColumns: new[] { "PermissionId", "RoleId" },
                keyValues: new object[] { 34, 1 });

            migrationBuilder.DeleteData(
                table: "RolePermissions",
                keyColumns: new[] { "PermissionId", "RoleId" },
                keyValues: new object[] { 35, 1 });

            migrationBuilder.DeleteData(
                table: "RolePermissions",
                keyColumns: new[] { "PermissionId", "RoleId" },
                keyValues: new object[] { 36, 1 });

            migrationBuilder.DeleteData(
                table: "Permissions",
                keyColumn: "Id",
                keyValue: 34);

            migrationBuilder.DeleteData(
                table: "Permissions",
                keyColumn: "Id",
                keyValue: 35);

            migrationBuilder.DeleteData(
                table: "Permissions",
                keyColumn: "Id",
                keyValue: 36);
        }
    }
}
