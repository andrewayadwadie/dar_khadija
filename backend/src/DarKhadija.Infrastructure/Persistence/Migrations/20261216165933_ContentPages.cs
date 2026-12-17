using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261216165933_ContentPages : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<DateTime>(
            name: "SeoSavedAt",
            table: "SiteSettings",
            type: "datetime2",
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "SeoSavedById",
            table: "SiteSettings",
            type: "int",
            nullable: true);

        migrationBuilder.CreateTable(
            name: "ContentPages",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                Key = table.Column<string>(type: "varchar(20)", unicode: false, maxLength: 20, nullable: false),
                DraftSavedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                DraftSavedById = table.Column<int>(type: "int", nullable: true),
                PublishedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                PublishedById = table.Column<int>(type: "int", nullable: true),
                RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                DraftBodyHtmlAr = table.Column<string>(type: "nvarchar(max)", nullable: true),
                DraftBodyHtmlEn = table.Column<string>(type: "nvarchar(max)", nullable: true),
                DraftBodyJsonAr = table.Column<string>(type: "nvarchar(max)", nullable: true),
                DraftBodyJsonEn = table.Column<string>(type: "nvarchar(max)", nullable: true),
                DraftHeroImageUrl = table.Column<string>(type: "nvarchar(2048)", maxLength: 2048, nullable: true),
                DraftSeoDescriptionAr = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                DraftSeoDescriptionEn = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                DraftSeoTitleAr = table.Column<string>(type: "nvarchar(70)", maxLength: 70, nullable: true),
                DraftSeoTitleEn = table.Column<string>(type: "nvarchar(70)", maxLength: 70, nullable: true),
                DraftTitleAr = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: true),
                DraftTitleEn = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: true),
                PublishedBodyHtmlAr = table.Column<string>(type: "nvarchar(max)", nullable: true),
                PublishedBodyHtmlEn = table.Column<string>(type: "nvarchar(max)", nullable: true),
                PublishedBodyJsonAr = table.Column<string>(type: "nvarchar(max)", nullable: true),
                PublishedBodyJsonEn = table.Column<string>(type: "nvarchar(max)", nullable: true),
                PublishedHeroImageUrl = table.Column<string>(type: "nvarchar(2048)", maxLength: 2048, nullable: true),
                PublishedSeoDescriptionAr = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                PublishedSeoDescriptionEn = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                PublishedSeoTitleAr = table.Column<string>(type: "nvarchar(70)", maxLength: 70, nullable: true),
                PublishedSeoTitleEn = table.Column<string>(type: "nvarchar(70)", maxLength: 70, nullable: true),
                PublishedTitleAr = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: true),
                PublishedTitleEn = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ContentPages", x => x.Id);
            });

        migrationBuilder.CreateIndex(
            name: "IX_ContentPages_Key",
            table: "ContentPages",
            column: "Key",
            unique: true);

        // Written by hand: seeders run only in development, and every environment needs these pages.
        migrationBuilder.Sql("""
            INSERT INTO ContentPages ([Key], CreatedAt, UpdatedAt)
            SELECT [Key], SYSUTCDATETIME(), SYSUTCDATETIME()
            FROM (VALUES (1, 'about'), (2, 'returns'), (3, 'delivery'), (4, 'privacy'), (5, 'terms')) AS Page (Position, [Key])
            ORDER BY Position;
            """);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "ContentPages");

        migrationBuilder.DropColumn(
            name: "SeoSavedAt",
            table: "SiteSettings");

        migrationBuilder.DropColumn(
            name: "SeoSavedById",
            table: "SiteSettings");
    }
}
