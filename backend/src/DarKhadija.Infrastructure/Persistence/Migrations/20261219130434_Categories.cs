using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261219130434_Categories : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "Categories",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                ParentId = table.Column<int>(type: "int", nullable: true),
                Slug = table.Column<string>(type: "varchar(200)", unicode: false, maxLength: 200, nullable: false),
                ImageUrl = table.Column<string>(type: "nvarchar(2048)", maxLength: 2048, nullable: true),
                BannerImageUrl = table.Column<string>(type: "nvarchar(2048)", maxLength: 2048, nullable: true),
                DisplayOrder = table.Column<int>(type: "int", nullable: false),
                ShowOnHome = table.Column<bool>(type: "bit", nullable: false),
                HomeProductsCount = table.Column<int>(type: "int", nullable: false),
                IsActive = table.Column<bool>(type: "bit", nullable: false),
                IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                DescriptionAr = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                DescriptionEn = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                NameAr = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                NameEn = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                SeoDescriptionAr = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                SeoDescriptionEn = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                SeoTitleAr = table.Column<string>(type: "nvarchar(70)", maxLength: 70, nullable: true),
                SeoTitleEn = table.Column<string>(type: "nvarchar(70)", maxLength: 70, nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Categories", x => x.Id);
                table.CheckConstraint("CK_Categories_HomeProductsCount", "HomeProductsCount BETWEEN 4 AND 24");
                table.ForeignKey(
                    name: "FK_Categories_Categories_ParentId",
                    column: x => x.ParentId,
                    principalTable: "Categories",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "IX_Categories_ParentId_DisplayOrder",
            table: "Categories",
            columns: new[] { "ParentId", "DisplayOrder" });

        migrationBuilder.CreateIndex(
            name: "IX_Categories_Slug",
            table: "Categories",
            column: "Slug",
            unique: true,
            filter: "[IsDeleted] = 0");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "Categories");
    }
}
