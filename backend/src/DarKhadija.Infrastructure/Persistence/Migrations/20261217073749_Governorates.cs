using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261217073749_Governorates : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<DateTime>(
            name: "ShippingSavedAt",
            table: "SiteSettings",
            type: "datetime2",
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "ShippingSavedById",
            table: "SiteSettings",
            type: "int",
            nullable: true);

        migrationBuilder.CreateTable(
            name: "Governorates",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                ShippingFee = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                DeliveryDaysMin = table.Column<byte>(type: "tinyint", nullable: true),
                DeliveryDaysMax = table.Column<byte>(type: "tinyint", nullable: true),
                IsActive = table.Column<bool>(type: "bit", nullable: false),
                DisplayOrder = table.Column<int>(type: "int", nullable: false),
                NameAr = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                NameEn = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Governorates", x => x.Id);
            });

        // All 27, inactive and without a fee: Greater Cairo and the Delta first, as in the design, then the rest.
        migrationBuilder.Sql("""
            INSERT INTO Governorates (NameAr, NameEn, IsActive, DisplayOrder, CreatedAt, UpdatedAt)
            SELECT NameAr, NameEn, 0, Position, SYSUTCDATETIME(), SYSUTCDATETIME()
            FROM (VALUES
                (1, N'القاهرة', N'Cairo'),
                (2, N'الجيزة', N'Giza'),
                (3, N'الإسكندرية', N'Alexandria'),
                (4, N'القليوبية', N'Qalyubia'),
                (5, N'الدقهلية', N'Dakahlia'),
                (6, N'الشرقية', N'Sharqia'),
                (7, N'الغربية', N'Gharbia'),
                (8, N'المنوفية', N'Monufia'),
                (9, N'البحيرة', N'Beheira'),
                (10, N'كفر الشيخ', N'Kafr El Sheikh'),
                (11, N'دمياط', N'Damietta'),
                (12, N'بورسعيد', N'Port Said'),
                (13, N'الإسماعيلية', N'Ismailia'),
                (14, N'السويس', N'Suez'),
                (15, N'الفيوم', N'Faiyum'),
                (16, N'بني سويف', N'Beni Suef'),
                (17, N'المنيا', N'Minya'),
                (18, N'أسيوط', N'Asyut'),
                (19, N'سوهاج', N'Sohag'),
                (20, N'قنا', N'Qena'),
                (21, N'الأقصر', N'Luxor'),
                (22, N'أسوان', N'Aswan'),
                (23, N'البحر الأحمر', N'Red Sea'),
                (24, N'الوادي الجديد', N'New Valley'),
                (25, N'مطروح', N'Matrouh'),
                (26, N'شمال سيناء', N'North Sinai'),
                (27, N'جنوب سيناء', N'South Sinai')
            ) AS Governorate (Position, NameAr, NameEn)
            ORDER BY Position;
            """);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "Governorates");

        migrationBuilder.DropColumn(
            name: "ShippingSavedAt",
            table: "SiteSettings");

        migrationBuilder.DropColumn(
            name: "ShippingSavedById",
            table: "SiteSettings");
    }
}
