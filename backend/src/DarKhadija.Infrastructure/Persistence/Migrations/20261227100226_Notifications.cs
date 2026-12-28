using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261227100226_Notifications : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(
            name: "IX_OutboxMessages_NextTryAt",
            table: "OutboxMessages");

        migrationBuilder.AddColumn<byte>(
            name: "Lane",
            table: "OutboxMessages",
            type: "tinyint",
            nullable: false,
            defaultValue: (byte)1);

        migrationBuilder.CreateTable(
            name: "BackInStockAlerts",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                VariantId = table.Column<int>(type: "int", nullable: false),
                Phone = table.Column<string>(type: "varchar(16)", unicode: false, maxLength: 16, nullable: false),
                Locale = table.Column<string>(type: "varchar(2)", unicode: false, maxLength: 2, nullable: false),
                State = table.Column<byte>(type: "tinyint", nullable: false),
                AskedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                StateAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                ProviderId = table.Column<string>(type: "varchar(128)", unicode: false, maxLength: 128, nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_BackInStockAlerts", x => x.Id);
                table.ForeignKey(
                    name: "FK_BackInStockAlerts_ProductVariants_VariantId",
                    column: x => x.VariantId,
                    principalTable: "ProductVariants",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "OrderNotifications",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                OrderId = table.Column<int>(type: "int", nullable: false),
                Type = table.Column<byte>(type: "tinyint", nullable: false),
                Try = table.Column<byte>(type: "tinyint", nullable: false),
                State = table.Column<byte>(type: "tinyint", nullable: false),
                StateAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                SentAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                ProviderId = table.Column<string>(type: "varchar(128)", unicode: false, maxLength: 128, nullable: true),
                Failure = table.Column<byte>(type: "tinyint", nullable: true),
                FailureCode = table.Column<int>(type: "int", nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_OrderNotifications", x => x.Id);
                table.CheckConstraint("CK_OrderNotifications_Failure", "(State = 5 AND Failure IS NOT NULL) OR (State <> 5 AND Failure IS NULL)");
                table.CheckConstraint("CK_OrderNotifications_Sent", "State NOT IN (3, 4) OR SentAt IS NOT NULL");
                table.ForeignKey(
                    name: "FK_OrderNotifications_Orders_OrderId",
                    column: x => x.OrderId,
                    principalTable: "Orders",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "IX_OutboxMessages_Lane_NextTryAt",
            table: "OutboxMessages",
            columns: new[] { "Lane", "NextTryAt" },
            filter: "ProcessedAt IS NULL AND FailedAt IS NULL");

        migrationBuilder.CreateIndex(
            name: "IX_BackInStockAlerts_Phone",
            table: "BackInStockAlerts",
            column: "Phone");

        migrationBuilder.CreateIndex(
            name: "IX_BackInStockAlerts_ProviderId",
            table: "BackInStockAlerts",
            column: "ProviderId",
            filter: "ProviderId IS NOT NULL");

        migrationBuilder.CreateIndex(
            name: "IX_BackInStockAlerts_VariantId",
            table: "BackInStockAlerts",
            column: "VariantId",
            filter: "State = 1");

        migrationBuilder.CreateIndex(
            name: "IX_BackInStockAlerts_VariantId_Phone",
            table: "BackInStockAlerts",
            columns: new[] { "VariantId", "Phone" },
            unique: true,
            filter: "State IN (1, 2, 3)");

        migrationBuilder.CreateIndex(
            name: "IX_OrderNotifications_OrderId_Type",
            table: "OrderNotifications",
            columns: new[] { "OrderId", "Type" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_OrderNotifications_ProviderId",
            table: "OrderNotifications",
            column: "ProviderId",
            filter: "ProviderId IS NOT NULL");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "BackInStockAlerts");

        migrationBuilder.DropTable(
            name: "OrderNotifications");

        migrationBuilder.DropIndex(
            name: "IX_OutboxMessages_Lane_NextTryAt",
            table: "OutboxMessages");

        migrationBuilder.DropColumn(
            name: "Lane",
            table: "OutboxMessages");

        migrationBuilder.CreateIndex(
            name: "IX_OutboxMessages_NextTryAt",
            table: "OutboxMessages",
            column: "NextTryAt",
            filter: "ProcessedAt IS NULL AND FailedAt IS NULL");
    }
}
