using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261222095745_AddSearchInsights : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "PopularSearches",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                DisplayOrder = table.Column<int>(type: "int", nullable: false),
                TextAr = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                TextEn = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_PopularSearches", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "SearchLogs",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                Query = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                NormalizedQuery = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false, collation: "Latin1_General_100_BIN2"),
                ResultCount = table.Column<int>(type: "int", nullable: false),
                Locale = table.Column<string>(type: "varchar(2)", unicode: false, maxLength: 2, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_SearchLogs", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "SynonymGroups",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1")
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_SynonymGroups", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "SearchSynonyms",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                GroupId = table.Column<int>(type: "int", nullable: false),
                Word = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                NormalizedWord = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false, collation: "Latin1_General_100_BIN2")
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_SearchSynonyms", x => x.Id);
                table.ForeignKey(
                    name: "FK_SearchSynonyms_SynonymGroups_GroupId",
                    column: x => x.GroupId,
                    principalTable: "SynonymGroups",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "IX_SearchLogs_CreatedAt_NormalizedQuery",
            table: "SearchLogs",
            columns: new[] { "CreatedAt", "NormalizedQuery" })
            .Annotation("SqlServer:Include", new[] { "ResultCount" });

        migrationBuilder.CreateIndex(
            name: "IX_SearchSynonyms_GroupId",
            table: "SearchSynonyms",
            column: "GroupId");

        migrationBuilder.CreateIndex(
            name: "IX_SearchSynonyms_NormalizedWord",
            table: "SearchSynonyms",
            column: "NormalizedWord",
            unique: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "PopularSearches");

        migrationBuilder.DropTable(
            name: "SearchLogs");

        migrationBuilder.DropTable(
            name: "SearchSynonyms");

        migrationBuilder.DropTable(
            name: "SynonymGroups");
    }
}
