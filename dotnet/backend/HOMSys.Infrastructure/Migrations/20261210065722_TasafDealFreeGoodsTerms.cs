using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HOMSys.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class TasafDealFreeGoodsTerms : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "FreeCProdNo",
                table: "TasafDealProducts",
                type: "nvarchar(10)",
                maxLength: 10,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<int>(
                name: "FreeQtyCs",
                table: "TasafDealProducts",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "MinQtyCs",
                table: "TasafDealProducts",
                type: "int",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "FreeCProdNo",
                table: "TasafDealProducts");

            migrationBuilder.DropColumn(
                name: "FreeQtyCs",
                table: "TasafDealProducts");

            migrationBuilder.DropColumn(
                name: "MinQtyCs",
                table: "TasafDealProducts");
        }
    }
}
