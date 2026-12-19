using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261219173155_SizeGuides : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "SizeGuides",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                CategoryId = table.Column<int>(type: "int", nullable: true),
                ProductTypeId = table.Column<int>(type: "int", nullable: true),
                TableJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                NotesAr = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                NotesEn = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                TitleAr = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                TitleEn = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_SizeGuides", x => x.Id);
                table.CheckConstraint("CK_SizeGuides_OneTarget", "([CategoryId] IS NULL AND [ProductTypeId] IS NOT NULL) OR ([CategoryId] IS NOT NULL AND [ProductTypeId] IS NULL)");
                table.ForeignKey(
                    name: "FK_SizeGuides_Categories_CategoryId",
                    column: x => x.CategoryId,
                    principalTable: "Categories",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_SizeGuides_ProductTypes_ProductTypeId",
                    column: x => x.ProductTypeId,
                    principalTable: "ProductTypes",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "IX_SizeGuides_CategoryId",
            table: "SizeGuides",
            column: "CategoryId",
            unique: true,
            filter: "[CategoryId] IS NOT NULL");

        migrationBuilder.CreateIndex(
            name: "IX_SizeGuides_ProductTypeId",
            table: "SizeGuides",
            column: "ProductTypeId",
            unique: true,
            filter: "[ProductTypeId] IS NOT NULL");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "SizeGuides");
    }
}
