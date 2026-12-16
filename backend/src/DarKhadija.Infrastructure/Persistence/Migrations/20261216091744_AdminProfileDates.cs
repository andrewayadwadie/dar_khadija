using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261216091744_AdminProfileDates : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<DateTime>(
            name: "PasswordChangedAt",
            table: "AdminUsers",
            type: "datetime2",
            nullable: true);

        migrationBuilder.AddColumn<DateTime>(
            name: "TwoFactorEnabledAt",
            table: "AdminUsers",
            type: "datetime2",
            nullable: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(
            name: "PasswordChangedAt",
            table: "AdminUsers");

        migrationBuilder.DropColumn(
            name: "TwoFactorEnabledAt",
            table: "AdminUsers");
    }
}
