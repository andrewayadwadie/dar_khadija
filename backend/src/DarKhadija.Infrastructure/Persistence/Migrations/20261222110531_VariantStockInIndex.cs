using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261222110531_VariantStockInIndex : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(
            name: "IX_ProductVariants_ProductId_ColorId_SizeId",
            table: "ProductVariants");

        migrationBuilder.CreateIndex(
            name: "IX_ProductVariants_ProductId_ColorId_SizeId",
            table: "ProductVariants",
            columns: new[] { "ProductId", "ColorId", "SizeId" },
            unique: true)
            .Annotation("SqlServer:Include", new[] { "IsActive", "IsRetired", "StockQuantity" });
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(
            name: "IX_ProductVariants_ProductId_ColorId_SizeId",
            table: "ProductVariants");

        migrationBuilder.CreateIndex(
            name: "IX_ProductVariants_ProductId_ColorId_SizeId",
            table: "ProductVariants",
            columns: new[] { "ProductId", "ColorId", "SizeId" },
            unique: true);
    }
}
