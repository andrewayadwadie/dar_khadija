using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261216125152_SiteSettings : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "SiteSettings",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false),
                BrandEmail = table.Column<string>(type: "varchar(254)", unicode: false, maxLength: 254, nullable: true),
                MapUrl = table.Column<string>(type: "nvarchar(2048)", maxLength: 2048, nullable: true),
                LowStockThreshold = table.Column<byte>(type: "tinyint", nullable: false),
                FreeShippingThreshold = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                AnnouncementAr = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                AnnouncementEn = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                AnnouncementUrl = table.Column<string>(type: "nvarchar(2048)", maxLength: 2048, nullable: true),
                AnnouncementActive = table.Column<bool>(type: "bit", nullable: false),
                AnnouncementStartsAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                AnnouncementEndsAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                DefaultOgImageUrl = table.Column<string>(type: "nvarchar(2048)", maxLength: 2048, nullable: true),
                ContactVersion = table.Column<int>(type: "int", nullable: false),
                ShippingVersion = table.Column<int>(type: "int", nullable: false),
                AnnouncementVersion = table.Column<int>(type: "int", nullable: false),
                SeoVersion = table.Column<int>(type: "int", nullable: false),
                AddressAr = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                AddressEn = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                SeoDescriptionAr = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                SeoDescriptionEn = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                SeoTitleAr = table.Column<string>(type: "nvarchar(70)", maxLength: 70, nullable: true),
                SeoTitleEn = table.Column<string>(type: "nvarchar(70)", maxLength: 70, nullable: true),
                WorkingHoursAr = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                WorkingHoursEn = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_SiteSettings", x => x.Id);
            });

        // Written by hand: seeders run only in development, and every environment needs this row.
        migrationBuilder.Sql("""
            INSERT INTO SiteSettings (Id, LowStockThreshold, AnnouncementActive,
                ContactVersion, ShippingVersion, AnnouncementVersion, SeoVersion, CreatedAt, UpdatedAt)
            VALUES (1, 5, 0, 1, 1, 1, 1, SYSUTCDATETIME(), SYSUTCDATETIME());
            """);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "SiteSettings");
    }
}
