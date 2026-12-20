using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261220205728_CategoryTiles : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            DECLARE @position int = (SELECT DisplayOrder + 1 FROM HomeSections WHERE Type = 1);
            UPDATE HomeSections SET DisplayOrder = DisplayOrder + 1 WHERE DisplayOrder >= @position;
            INSERT INTO HomeSections (Type, IsVisible, DisplayOrder, TitleAr, TitleEn, ConfigJson, CreatedAt, UpdatedAt)
            VALUES (8, 1, @position, N'تسوّقي حسب القسم', N'Shop by category', N'{"kind":"none"}', SYSUTCDATETIME(), SYSUTCDATETIME());
            """);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            DECLARE @position int = (SELECT DisplayOrder FROM HomeSections WHERE Type = 8);
            DELETE FROM HomeSections WHERE Type = 8;
            UPDATE HomeSections SET DisplayOrder = DisplayOrder - 1 WHERE DisplayOrder > @position;
            """);
    }
}
