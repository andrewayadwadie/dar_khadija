using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261222082721_AddProductSearchTerms : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(
            name: "SearchNameAr",
            table: "Products",
            type: "nvarchar(300)",
            maxLength: 300,
            nullable: false,
            defaultValue: "");

        migrationBuilder.AddColumn<string>(
            name: "SearchNameEn",
            table: "Products",
            type: "nvarchar(300)",
            maxLength: 300,
            nullable: false,
            defaultValue: "");

        migrationBuilder.CreateTable(
            name: "ProductSearchTerms",
            columns: table => new
            {
                ProductId = table.Column<int>(type: "int", nullable: false),
                Term = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false, collation: "Latin1_General_100_BIN2"),
                Source = table.Column<int>(type: "int", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ProductSearchTerms", x => new { x.ProductId, x.Term });
                table.ForeignKey(
                    name: "FK_ProductSearchTerms_Products_ProductId",
                    column: x => x.ProductId,
                    principalTable: "Products",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "IX_ProductSearchTerms_Term",
            table: "ProductSearchTerms",
            column: "Term")
            .Annotation("SqlServer:Include", new[] { "ProductId", "Source" });
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "ProductSearchTerms");

        migrationBuilder.DropColumn(
            name: "SearchNameAr",
            table: "Products");

        migrationBuilder.DropColumn(
            name: "SearchNameEn",
            table: "Products");
    }
}
