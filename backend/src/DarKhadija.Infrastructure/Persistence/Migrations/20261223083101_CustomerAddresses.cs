using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261223083101_CustomerAddresses : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "CustomerAddresses",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                CustomerId = table.Column<int>(type: "int", nullable: false),
                Label = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                GovernorateId = table.Column<int>(type: "int", nullable: false),
                City = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                Area = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                Street = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                Building = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                Floor = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                Apartment = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                Landmark = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                ExtraPhoneE164 = table.Column<string>(type: "varchar(16)", unicode: false, maxLength: 16, nullable: true),
                IsDefault = table.Column<bool>(type: "bit", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_CustomerAddresses", x => x.Id);
                table.ForeignKey(
                    name: "FK_CustomerAddresses_Customers_CustomerId",
                    column: x => x.CustomerId,
                    principalTable: "Customers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_CustomerAddresses_Governorates_GovernorateId",
                    column: x => x.GovernorateId,
                    principalTable: "Governorates",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "IX_CustomerAddresses_CustomerId",
            table: "CustomerAddresses",
            column: "CustomerId");

        migrationBuilder.CreateIndex(
            name: "IX_CustomerAddresses_Default",
            table: "CustomerAddresses",
            column: "CustomerId",
            unique: true,
            filter: "[IsDefault] = 1");

        migrationBuilder.CreateIndex(
            name: "IX_CustomerAddresses_GovernorateId",
            table: "CustomerAddresses",
            column: "GovernorateId");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "CustomerAddresses");
    }
}
