using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HOMSys.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class TasafDeals : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "DiscPct",
                table: "TasafProducts",
                type: "decimal(7,2)",
                precision: 7,
                scale: 2,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "TasafDealNumberings",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false),
                    NextDealCode = table.Column<int>(type: "int", nullable: false),
                    NextZipSeq = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TasafDealNumberings", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "TasafDeals",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    TasafId = table.Column<int>(type: "int", nullable: false),
                    DealCode = table.Column<int>(type: "int", nullable: false),
                    Kind = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    DlType = table.Column<int>(type: "int", nullable: false),
                    DiscPct = table.Column<decimal>(type: "decimal(7,2)", precision: 7, scale: 2, nullable: true),
                    Reflected = table.Column<bool>(type: "bit", nullable: false),
                    StartDate = table.Column<DateOnly>(type: "date", nullable: false),
                    EndDate = table.Column<DateOnly>(type: "date", nullable: false),
                    StoppedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    StopReason = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false),
                    PublishedRevision = table.Column<int>(type: "int", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Error = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    PublishedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    PublishedFiles = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: false),
                    ZipStem = table.Column<string>(type: "nvarchar(3)", maxLength: 3, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TasafDeals", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TasafDeals_Tasafs_TasafId",
                        column: x => x.TasafId,
                        principalTable: "Tasafs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "TasafDealProducts",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    DealId = table.Column<int>(type: "int", nullable: false),
                    CProdNo = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    Sku = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    QuotaCs = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TasafDealProducts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TasafDealProducts_TasafDeals_DealId",
                        column: x => x.DealId,
                        principalTable: "TasafDeals",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "TasafDealUsages",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    DealId = table.Column<int>(type: "int", nullable: false),
                    DealCode = table.Column<int>(type: "int", nullable: false),
                    Branch = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    DocNo = table.Column<int>(type: "int", nullable: false),
                    CProdNo = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    QtyCs = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    QtyPc = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    InvNo = table.Column<int>(type: "int", nullable: true),
                    InvDate = table.Column<DateOnly>(type: "date", nullable: true),
                    CustKey = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    DiscAmt = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    FgQty = table.Column<decimal>(type: "decimal(18,4)", precision: 18, scale: 4, nullable: false),
                    UsedOn = table.Column<DateOnly>(type: "date", nullable: true),
                    ReportedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TasafDealUsages", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TasafDealUsages_TasafDeals_DealId",
                        column: x => x.DealId,
                        principalTable: "TasafDeals",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.InsertData(
                table: "TasafDealNumberings",
                columns: new[] { "Id", "NextDealCode", "NextZipSeq" },
                values: new object[] { 1, 900001, 1 });

            migrationBuilder.CreateIndex(
                name: "IX_TasafDealProducts_DealId_CProdNo",
                table: "TasafDealProducts",
                columns: new[] { "DealId", "CProdNo" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_TasafDeals_DealCode",
                table: "TasafDeals",
                column: "DealCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_TasafDeals_Status",
                table: "TasafDeals",
                column: "Status");

            migrationBuilder.CreateIndex(
                name: "IX_TasafDeals_TasafId",
                table: "TasafDeals",
                column: "TasafId");

            migrationBuilder.CreateIndex(
                name: "IX_TasafDealUsages_Branch_DocNo_DealCode_CProdNo",
                table: "TasafDealUsages",
                columns: new[] { "Branch", "DocNo", "DealCode", "CProdNo" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_TasafDealUsages_DealCode",
                table: "TasafDealUsages",
                column: "DealCode");

            migrationBuilder.CreateIndex(
                name: "IX_TasafDealUsages_DealId",
                table: "TasafDealUsages",
                column: "DealId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "TasafDealNumberings");

            migrationBuilder.DropTable(
                name: "TasafDealProducts");

            migrationBuilder.DropTable(
                name: "TasafDealUsages");

            migrationBuilder.DropTable(
                name: "TasafDeals");

            migrationBuilder.DropColumn(
                name: "DiscPct",
                table: "TasafProducts");
        }
    }
}
