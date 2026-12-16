using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261216125603_StoreContact : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "SocialLinks",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                Platform = table.Column<byte>(type: "tinyint", nullable: false),
                Url = table.Column<string>(type: "nvarchar(2048)", maxLength: 2048, nullable: false),
                IsActive = table.Column<bool>(type: "bit", nullable: false),
                DisplayOrder = table.Column<int>(type: "int", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_SocialLinks", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "StorePhones",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                NumberE164 = table.Column<string>(type: "varchar(16)", unicode: false, maxLength: 16, nullable: false),
                IsWhatsApp = table.Column<bool>(type: "bit", nullable: false),
                IsPrimaryWhatsApp = table.Column<bool>(type: "bit", nullable: false),
                DisplayOrder = table.Column<int>(type: "int", nullable: false),
                LabelAr = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                LabelEn = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_StorePhones", x => x.Id);
            });

        migrationBuilder.CreateIndex(
            name: "IX_StorePhones_IsPrimaryWhatsApp",
            table: "StorePhones",
            column: "IsPrimaryWhatsApp",
            unique: true,
            filter: "[IsPrimaryWhatsApp] = 1");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "SocialLinks");

        migrationBuilder.DropTable(
            name: "StorePhones");
    }
}
