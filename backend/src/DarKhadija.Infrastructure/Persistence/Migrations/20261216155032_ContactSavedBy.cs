using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261216155032_ContactSavedBy : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<DateTime>(
            name: "ContactSavedAt",
            table: "SiteSettings",
            type: "datetime2",
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "ContactSavedById",
            table: "SiteSettings",
            type: "int",
            nullable: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(
            name: "ContactSavedAt",
            table: "SiteSettings");

        migrationBuilder.DropColumn(
            name: "ContactSavedById",
            table: "SiteSettings");
    }
}
