using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HOMSys.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class RemittanceAdjustments : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "AcceptedAmount",
                table: "RemittanceLines",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "AdjustRemark",
                table: "RemittanceLines",
                type: "nvarchar(30)",
                maxLength: 30,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "AdjustStatus",
                table: "RemittanceLines",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "AdjustmentId",
                table: "RemittanceLines",
                type: "int",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "RemittanceAdjustments",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RemittanceId = table.Column<int>(type: "int", nullable: false),
                    CollectionId = table.Column<int>(type: "int", nullable: false),
                    ReceiptNo = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Note = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    RequestedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    RequestedBy = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    RequestedById = table.Column<int>(type: "int", nullable: true),
                    CncAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CncBy = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    CncComment = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    FinanceAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    FinanceBy = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    FinanceComment = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    ClosedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ClosedBy = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    CloseReason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RemittanceAdjustments", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RemittanceAdjustments_Remittances_RemittanceId",
                        column: x => x.RemittanceId,
                        principalTable: "Remittances",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "RemittanceAdjustmentLines",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RemittanceAdjustmentId = table.Column<int>(type: "int", nullable: false),
                    RemittanceLineId = table.Column<int>(type: "int", nullable: true),
                    RowNo = table.Column<int>(type: "int", nullable: false),
                    DocNo = table.Column<int>(type: "int", nullable: false),
                    CustKey = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    CustName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    Flags = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Net = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    OpenBalance = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                    Expected = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                    Remark = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RemittanceAdjustmentLines", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RemittanceAdjustmentLines_RemittanceAdjustments_RemittanceAdjustmentId",
                        column: x => x.RemittanceAdjustmentId,
                        principalTable: "RemittanceAdjustments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.InsertData(
                table: "Permissions",
                columns: new[] { "Id", "Description", "Key", "Name" },
                values: new object[] { 33, "CNC Manager: first approval of a Remittance Advice's \"Escalate for adjustment\" request (the Finance Manager signs second)", "collections-ra-adjust", "RA Adjustment Approval (CNC)" });

            migrationBuilder.InsertData(
                table: "RolePermissions",
                columns: new[] { "PermissionId", "RoleId" },
                values: new object[] { 33, 1 });

            // CNC Manager (user 2026-12-03): signs the 1st stage of an RA "Escalate for adjustment" (the Finance Manager,
            // collections-manage, signs the 2nd); also opens the PDC Monitor and every branch's collections read-only.
            migrationBuilder.Sql("""
                IF NOT EXISTS (SELECT 1 FROM Roles WHERE Name = 'CNC Manager')
                    INSERT INTO Roles (Name, Description, CreatedAt, CreatedBy)
                    VALUES ('CNC Manager', 'First approval of Remittance Advice adjustments; views collections and the PDC Monitor', GETUTCDATE(), 'system');

                INSERT INTO RolePermissions (RoleId, PermissionId)
                SELECT r.Id, p.Id FROM Roles r
                JOIN (VALUES ('CNC Manager', 33), ('CNC Manager', 32), ('CNC Manager', 24)) g(RoleName, PermId) ON g.RoleName = r.Name
                JOIN Permissions p ON p.Id = g.PermId
                WHERE NOT EXISTS (SELECT 1 FROM RolePermissions x WHERE x.RoleId = r.Id AND x.PermissionId = p.Id);
                """);

            migrationBuilder.CreateIndex(
                name: "IX_RemittanceAdjustmentLines_RemittanceAdjustmentId",
                table: "RemittanceAdjustmentLines",
                column: "RemittanceAdjustmentId");

            migrationBuilder.CreateIndex(
                name: "IX_RemittanceAdjustments_CollectionId",
                table: "RemittanceAdjustments",
                column: "CollectionId");

            migrationBuilder.CreateIndex(
                name: "IX_RemittanceAdjustments_RemittanceId",
                table: "RemittanceAdjustments",
                column: "RemittanceId");

            migrationBuilder.CreateIndex(
                name: "IX_RemittanceAdjustments_Status",
                table: "RemittanceAdjustments",
                column: "Status");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DELETE FROM RolePermissions WHERE PermissionId = 33 AND RoleId <> 1");

            migrationBuilder.DropTable(
                name: "RemittanceAdjustmentLines");

            migrationBuilder.DropTable(
                name: "RemittanceAdjustments");

            migrationBuilder.DeleteData(
                table: "RolePermissions",
                keyColumns: new[] { "PermissionId", "RoleId" },
                keyValues: new object[] { 33, 1 });

            migrationBuilder.DeleteData(
                table: "Permissions",
                keyColumn: "Id",
                keyValue: 33);

            migrationBuilder.DropColumn(
                name: "AcceptedAmount",
                table: "RemittanceLines");

            migrationBuilder.DropColumn(
                name: "AdjustRemark",
                table: "RemittanceLines");

            migrationBuilder.DropColumn(
                name: "AdjustStatus",
                table: "RemittanceLines");

            migrationBuilder.DropColumn(
                name: "AdjustmentId",
                table: "RemittanceLines");
        }
    }
}
