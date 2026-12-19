using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261219164013_Products : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "Products",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                CategoryId = table.Column<int>(type: "int", nullable: false),
                ProductTypeId = table.Column<int>(type: "int", nullable: false),
                AgeGroupId = table.Column<int>(type: "int", nullable: false),
                NameAr = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: true),
                NameEn = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: true),
                Slug = table.Column<string>(type: "varchar(200)", unicode: false, maxLength: 200, nullable: false),
                ShortDescriptionAr = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                ShortDescriptionEn = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                DescriptionHtmlAr = table.Column<string>(type: "nvarchar(max)", nullable: true),
                DescriptionHtmlEn = table.Column<string>(type: "nvarchar(max)", nullable: true),
                Price = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                CompareAtPrice = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                CostPrice = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                Status = table.Column<int>(type: "int", nullable: false),
                PublishedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                NewUntil = table.Column<DateOnly>(type: "date", nullable: true),
                IsBestSeller = table.Column<bool>(type: "bit", nullable: false),
                BestSellerOrder = table.Column<int>(type: "int", nullable: true),
                DisplayOrder = table.Column<int>(type: "int", nullable: false),
                MaterialId = table.Column<int>(type: "int", nullable: true),
                FitId = table.Column<int>(type: "int", nullable: true),
                SeasonId = table.Column<int>(type: "int", nullable: true),
                CareAr = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                CareEn = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                ModelInfoAr = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                ModelInfoEn = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                VideoUrl = table.Column<string>(type: "nvarchar(2048)", maxLength: 2048, nullable: true),
                WeightGrams = table.Column<int>(type: "int", nullable: true),
                SearchKeywordsAr = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                SearchKeywordsEn = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                SearchText = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                RatingAverage = table.Column<decimal>(type: "decimal(3,2)", precision: 3, scale: 2, nullable: false),
                RatingCount = table.Column<int>(type: "int", nullable: false),
                SoldCount = table.Column<int>(type: "int", nullable: false),
                SeoTitleAr = table.Column<string>(type: "nvarchar(70)", maxLength: 70, nullable: true),
                SeoTitleEn = table.Column<string>(type: "nvarchar(70)", maxLength: 70, nullable: true),
                SeoDescriptionAr = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                SeoDescriptionEn = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                Revision = table.Column<int>(type: "int", nullable: false),
                RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Products", x => x.Id);
                table.CheckConstraint("CK_Products_Price", "Price >= 0");
                table.CheckConstraint("CK_Products_WeightGrams", "WeightGrams IS NULL OR WeightGrams BETWEEN 1 AND 50000");
                table.ForeignKey(
                    name: "FK_Products_AgeGroups_AgeGroupId",
                    column: x => x.AgeGroupId,
                    principalTable: "AgeGroups",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_Products_Categories_CategoryId",
                    column: x => x.CategoryId,
                    principalTable: "Categories",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_Products_Fits_FitId",
                    column: x => x.FitId,
                    principalTable: "Fits",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_Products_Materials_MaterialId",
                    column: x => x.MaterialId,
                    principalTable: "Materials",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_Products_ProductTypes_ProductTypeId",
                    column: x => x.ProductTypeId,
                    principalTable: "ProductTypes",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_Products_Seasons_SeasonId",
                    column: x => x.SeasonId,
                    principalTable: "Seasons",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "ProductImages",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                ProductId = table.Column<int>(type: "int", nullable: false),
                ColorId = table.Column<int>(type: "int", nullable: true),
                StorageKey = table.Column<string>(type: "varchar(200)", unicode: false, maxLength: 200, nullable: false),
                Url = table.Column<string>(type: "varchar(2048)", unicode: false, maxLength: 2048, nullable: false),
                Width = table.Column<int>(type: "int", nullable: false),
                Height = table.Column<int>(type: "int", nullable: false),
                Widths = table.Column<string>(type: "varchar(50)", unicode: false, maxLength: 50, nullable: false),
                Lqip = table.Column<string>(type: "varchar(2000)", unicode: false, maxLength: 2000, nullable: false),
                AltAr = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                AltEn = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                DisplayOrder = table.Column<int>(type: "int", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ProductImages", x => x.Id);
                table.ForeignKey(
                    name: "FK_ProductImages_Colors_ColorId",
                    column: x => x.ColorId,
                    principalTable: "Colors",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_ProductImages_Products_ProductId",
                    column: x => x.ProductId,
                    principalTable: "Products",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "ProductOccasions",
            columns: table => new
            {
                ProductId = table.Column<int>(type: "int", nullable: false),
                OccasionId = table.Column<int>(type: "int", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ProductOccasions", x => new { x.ProductId, x.OccasionId });
                table.ForeignKey(
                    name: "FK_ProductOccasions_Occasions_OccasionId",
                    column: x => x.OccasionId,
                    principalTable: "Occasions",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_ProductOccasions_Products_ProductId",
                    column: x => x.ProductId,
                    principalTable: "Products",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "ProductTags",
            columns: table => new
            {
                ProductId = table.Column<int>(type: "int", nullable: false),
                TagId = table.Column<int>(type: "int", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ProductTags", x => new { x.ProductId, x.TagId });
                table.ForeignKey(
                    name: "FK_ProductTags_Products_ProductId",
                    column: x => x.ProductId,
                    principalTable: "Products",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
                table.ForeignKey(
                    name: "FK_ProductTags_Tags_TagId",
                    column: x => x.TagId,
                    principalTable: "Tags",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "ProductVariants",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                ProductId = table.Column<int>(type: "int", nullable: false),
                ColorId = table.Column<int>(type: "int", nullable: true),
                SizeId = table.Column<int>(type: "int", nullable: true),
                Sku = table.Column<string>(type: "varchar(64)", unicode: false, maxLength: 64, nullable: true),
                StockQuantity = table.Column<int>(type: "int", nullable: false),
                IsActive = table.Column<bool>(type: "bit", nullable: false),
                HasStockHistory = table.Column<bool>(type: "bit", nullable: false),
                IsRetired = table.Column<bool>(type: "bit", nullable: false),
                RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ProductVariants", x => x.Id);
                table.CheckConstraint("CK_ProductVariants_StockQuantity", "StockQuantity >= 0");
                table.ForeignKey(
                    name: "FK_ProductVariants_Colors_ColorId",
                    column: x => x.ColorId,
                    principalTable: "Colors",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_ProductVariants_Products_ProductId",
                    column: x => x.ProductId,
                    principalTable: "Products",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
                table.ForeignKey(
                    name: "FK_ProductVariants_Sizes_SizeId",
                    column: x => x.SizeId,
                    principalTable: "Sizes",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "StockMovements",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                VariantId = table.Column<int>(type: "int", nullable: false),
                Change = table.Column<int>(type: "int", nullable: false),
                QuantityAfter = table.Column<int>(type: "int", nullable: false),
                Reason = table.Column<int>(type: "int", nullable: false),
                OrderId = table.Column<int>(type: "int", nullable: true),
                AdminUserId = table.Column<int>(type: "int", nullable: true),
                Note = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_StockMovements", x => x.Id);
                table.ForeignKey(
                    name: "FK_StockMovements_ProductVariants_VariantId",
                    column: x => x.VariantId,
                    principalTable: "ProductVariants",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "IX_ProductImages_ColorId",
            table: "ProductImages",
            column: "ColorId");

        migrationBuilder.CreateIndex(
            name: "IX_ProductImages_ProductId_DisplayOrder",
            table: "ProductImages",
            columns: new[] { "ProductId", "DisplayOrder" });

        migrationBuilder.CreateIndex(
            name: "IX_ProductOccasions_OccasionId",
            table: "ProductOccasions",
            column: "OccasionId");

        migrationBuilder.CreateIndex(
            name: "IX_Products_AgeGroupId",
            table: "Products",
            column: "AgeGroupId");

        migrationBuilder.CreateIndex(
            name: "IX_Products_CategoryId_Status_DisplayOrder",
            table: "Products",
            columns: new[] { "CategoryId", "Status", "DisplayOrder" });

        migrationBuilder.CreateIndex(
            name: "IX_Products_FitId",
            table: "Products",
            column: "FitId");

        migrationBuilder.CreateIndex(
            name: "IX_Products_IsBestSeller_BestSellerOrder",
            table: "Products",
            columns: new[] { "IsBestSeller", "BestSellerOrder" });

        migrationBuilder.CreateIndex(
            name: "IX_Products_MaterialId",
            table: "Products",
            column: "MaterialId");

        migrationBuilder.CreateIndex(
            name: "IX_Products_Price",
            table: "Products",
            column: "Price");

        migrationBuilder.CreateIndex(
            name: "IX_Products_ProductTypeId",
            table: "Products",
            column: "ProductTypeId");

        migrationBuilder.CreateIndex(
            name: "IX_Products_PublishedAt",
            table: "Products",
            column: "PublishedAt");

        migrationBuilder.CreateIndex(
            name: "IX_Products_RatingAverage",
            table: "Products",
            column: "RatingAverage");

        migrationBuilder.CreateIndex(
            name: "IX_Products_SeasonId",
            table: "Products",
            column: "SeasonId");

        migrationBuilder.CreateIndex(
            name: "IX_Products_Slug",
            table: "Products",
            column: "Slug",
            unique: true,
            filter: "[IsDeleted] = 0");

        migrationBuilder.CreateIndex(
            name: "IX_Products_SoldCount",
            table: "Products",
            column: "SoldCount");

        migrationBuilder.CreateIndex(
            name: "IX_ProductTags_TagId",
            table: "ProductTags",
            column: "TagId");

        migrationBuilder.CreateIndex(
            name: "IX_ProductVariants_ColorId",
            table: "ProductVariants",
            column: "ColorId");

        migrationBuilder.CreateIndex(
            name: "IX_ProductVariants_ProductId_ColorId_SizeId",
            table: "ProductVariants",
            columns: new[] { "ProductId", "ColorId", "SizeId" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_ProductVariants_SizeId",
            table: "ProductVariants",
            column: "SizeId");

        migrationBuilder.CreateIndex(
            name: "IX_ProductVariants_Sku",
            table: "ProductVariants",
            column: "Sku",
            unique: true,
            filter: "[Sku] IS NOT NULL");

        migrationBuilder.CreateIndex(
            name: "IX_StockMovements_VariantId_Id",
            table: "StockMovements",
            columns: new[] { "VariantId", "Id" });
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "ProductImages");

        migrationBuilder.DropTable(
            name: "ProductOccasions");

        migrationBuilder.DropTable(
            name: "ProductTags");

        migrationBuilder.DropTable(
            name: "StockMovements");

        migrationBuilder.DropTable(
            name: "ProductVariants");

        migrationBuilder.DropTable(
            name: "Products");
    }
}
