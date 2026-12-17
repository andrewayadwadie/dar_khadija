using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261217091327_HomeSections : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<DateTime>(
            name: "AnnouncementSavedAt",
            table: "SiteSettings",
            type: "datetime2",
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "AnnouncementSavedById",
            table: "SiteSettings",
            type: "int",
            nullable: true);

        migrationBuilder.AddColumn<DateTime>(
            name: "HomeSectionsSavedAt",
            table: "SiteSettings",
            type: "datetime2",
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "HomeSectionsSavedById",
            table: "SiteSettings",
            type: "int",
            nullable: true);

        migrationBuilder.CreateTable(
            name: "HomeSections",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                Type = table.Column<byte>(type: "tinyint", nullable: false),
                IsVisible = table.Column<bool>(type: "bit", nullable: false),
                DisplayOrder = table.Column<int>(type: "int", nullable: false),
                ConfigJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                SubtitleAr = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                SubtitleEn = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                TitleAr = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                TitleEn = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_HomeSections", x => x.Id);
            });

        migrationBuilder.CreateIndex(
            name: "IX_HomeSections_Type",
            table: "HomeSections",
            column: "Type",
            unique: true);

        // The seven, all shown, in the order of docs/03-design-system.md (Home). ConfigJson is what
        // HomeSectionConfigConverter writes: the kind first, then camelCase fields.
        migrationBuilder.Sql("""
            INSERT INTO HomeSections (Type, IsVisible, DisplayOrder, TitleAr, TitleEn, ConfigJson, CreatedAt, UpdatedAt)
            SELECT Type, 1, Type, TitleAr, TitleEn, ConfigJson, SYSUTCDATETIME(), SYSUTCDATETIME()
            FROM (VALUES
                (1, N'أناقة مُفصلة لكِ', N'Elegance, tailored for you',
                    N'{"kind":"banner","imageUrl":null,"button":{"textAr":"تسوّقي الجديد","textEn":"Shop new in","link":"/new"}}'),
                (2, N'الأكثر مبيعاً', N'Best sellers', N'{"kind":"list","itemCount":8}'),
                (3, NULL, NULL, N'{"kind":"list","itemCount":8}'),
                (4, N'وصل حديثاً', N'New in', N'{"kind":"list","itemCount":8}'),
                (5, N'آراء عملائنا', N'What our customers say', N'{"kind":"list","itemCount":6}'),
                (6, NULL, NULL, N'{"kind":"banner","imageUrl":null,"button":null}'),
                (7, N'اشتركي في نشرتنا', N'Join our newsletter', N'{"kind":"none"}')
            ) AS Seed (Type, TitleAr, TitleEn, ConfigJson);
            """);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "HomeSections");

        migrationBuilder.DropColumn(
            name: "AnnouncementSavedAt",
            table: "SiteSettings");

        migrationBuilder.DropColumn(
            name: "AnnouncementSavedById",
            table: "SiteSettings");

        migrationBuilder.DropColumn(
            name: "HomeSectionsSavedAt",
            table: "SiteSettings");

        migrationBuilder.DropColumn(
            name: "HomeSectionsSavedById",
            table: "SiteSettings");
    }
}
