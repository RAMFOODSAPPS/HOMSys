using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HOMSys.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class TasafFreeGoodsProducts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "FreeCProdNo",
                table: "TasafProducts",
                type: "nvarchar(10)",
                maxLength: 10,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<decimal>(
                name: "FreeGoodsCs",
                table: "TasafProducts",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "FreeSku",
                table: "TasafProducts",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<decimal>(
                name: "MinQtyCs",
                table: "TasafProducts",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: true);

            migrationBuilder.UpdateData(
                table: "TasafProgramTypes",
                keyColumn: "Id",
                keyValue: 12,
                column: "Name",
                value: "FREE GOODS (only for samples or incentive payment)");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "FreeCProdNo",
                table: "TasafProducts");

            migrationBuilder.DropColumn(
                name: "FreeGoodsCs",
                table: "TasafProducts");

            migrationBuilder.DropColumn(
                name: "FreeSku",
                table: "TasafProducts");

            migrationBuilder.DropColumn(
                name: "MinQtyCs",
                table: "TasafProducts");

            migrationBuilder.UpdateData(
                table: "TasafProgramTypes",
                keyColumn: "Id",
                keyValue: 12,
                column: "Name",
                value: "Free Goods");
        }
    }
}
