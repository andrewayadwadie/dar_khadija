using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261223022051_Customers : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "Customers",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                FullName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                PhoneE164 = table.Column<string>(type: "varchar(16)", unicode: false, maxLength: 16, nullable: true),
                PhoneVerifiedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                DateOfBirth = table.Column<DateOnly>(type: "date", nullable: true),
                Gender = table.Column<byte>(type: "tinyint", nullable: true),
                Email = table.Column<string>(type: "varchar(254)", unicode: false, maxLength: 254, nullable: true),
                PreferredLocale = table.Column<string>(type: "varchar(2)", unicode: false, maxLength: 2, nullable: false),
                TermsAgreedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                IsBlocked = table.Column<bool>(type: "bit", nullable: false),
                LastLoginAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Customers", x => x.Id);
                table.CheckConstraint("CK_Customers_Deleted", "(DeletedAt IS NULL AND FullName IS NOT NULL AND PhoneE164 IS NOT NULL AND DateOfBirth IS NOT NULL AND Gender IS NOT NULL) OR (DeletedAt IS NOT NULL AND FullName IS NULL AND PhoneE164 IS NULL AND DateOfBirth IS NULL AND Gender IS NULL AND Email IS NULL)");
            });

        migrationBuilder.CreateTable(
            name: "CustomerRefreshTokens",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                CustomerId = table.Column<int>(type: "int", nullable: false),
                TokenHash = table.Column<string>(type: "char(64)", unicode: false, fixedLength: true, maxLength: 64, nullable: false),
                FamilyId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                ExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                SessionExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                CreatedByIp = table.Column<string>(type: "varchar(45)", unicode: false, maxLength: 45, nullable: true),
                UserAgent = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                RevokedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                ReplacedByTokenHash = table.Column<string>(type: "char(64)", unicode: false, fixedLength: true, maxLength: 64, nullable: true),
                RevokeReason = table.Column<byte>(type: "tinyint", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_CustomerRefreshTokens", x => x.Id);
                table.ForeignKey(
                    name: "FK_CustomerRefreshTokens_Customers_CustomerId",
                    column: x => x.CustomerId,
                    principalTable: "Customers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "IX_CustomerRefreshTokens_CustomerId",
            table: "CustomerRefreshTokens",
            column: "CustomerId");

        migrationBuilder.CreateIndex(
            name: "IX_CustomerRefreshTokens_FamilyId",
            table: "CustomerRefreshTokens",
            column: "FamilyId");

        migrationBuilder.CreateIndex(
            name: "IX_CustomerRefreshTokens_SessionExpiresAt",
            table: "CustomerRefreshTokens",
            column: "SessionExpiresAt");

        migrationBuilder.CreateIndex(
            name: "IX_CustomerRefreshTokens_TokenHash",
            table: "CustomerRefreshTokens",
            column: "TokenHash",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Customers_PhoneE164",
            table: "Customers",
            column: "PhoneE164",
            unique: true,
            filter: "[PhoneE164] IS NOT NULL");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "CustomerRefreshTokens");

        migrationBuilder.DropTable(
            name: "Customers");
    }
}
