using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261223162815_Orders : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<byte>(
            name: "MaxOpenOrders",
            table: "SiteSettings",
            type: "tinyint",
            nullable: false,
            defaultValue: (byte)3);

        migrationBuilder.AddColumn<decimal>(
            name: "MaxOrderTotal",
            table: "SiteSettings",
            type: "decimal(18,2)",
            precision: 18,
            scale: 2,
            nullable: true);

        // The shop starts with a maximum; the Owner may raise it or take it away (011, FR-011).
        migrationBuilder.Sql("UPDATE SiteSettings SET MaxOrderTotal = 20000;");

        migrationBuilder.CreateTable(
            name: "Orders",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                Number = table.Column<string>(type: "varchar(14)", unicode: false, maxLength: 14, nullable: false),
                CustomerId = table.Column<int>(type: "int", nullable: false),
                Status = table.Column<byte>(type: "tinyint", nullable: false),
                PaymentMethod = table.Column<byte>(type: "tinyint", nullable: false),
                Subtotal = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                ShippingFee = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                Total = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                AmountToCollect = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                RecipientName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                RecipientPhoneE164 = table.Column<string>(type: "varchar(16)", unicode: false, maxLength: 16, nullable: true),
                HasOtherRecipient = table.Column<bool>(type: "bit", nullable: false),
                GovernorateId = table.Column<int>(type: "int", nullable: false),
                City = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                Area = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                Street = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                Building = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                Floor = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                Apartment = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                Landmark = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                ExtraPhoneE164 = table.Column<string>(type: "varchar(16)", unicode: false, maxLength: 16, nullable: true),
                SearchName = table.Column<string>(type: "nvarchar(250)", maxLength: 250, nullable: true),
                CustomerNote = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                AdminNote = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                CancelReason = table.Column<byte>(type: "tinyint", nullable: true),
                Locale = table.Column<string>(type: "varchar(2)", unicode: false, maxLength: 2, nullable: false),
                IdempotencyKey = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                PlacedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                ConfirmedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                ShippedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                DeliveredAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                CancelledAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                ReturnedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                ErasedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                GovernorateNameAr = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                GovernorateNameEn = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Orders", x => x.Id);
                table.CheckConstraint("CK_Orders_Erased", "(ErasedAt IS NULL AND RecipientName IS NOT NULL AND RecipientPhoneE164 IS NOT NULL AND City IS NOT NULL AND Street IS NOT NULL AND Building IS NOT NULL AND SearchName IS NOT NULL) OR (ErasedAt IS NOT NULL AND RecipientName IS NULL AND RecipientPhoneE164 IS NULL AND City IS NULL AND Area IS NULL AND Street IS NULL AND Building IS NULL AND Floor IS NULL AND Apartment IS NULL AND Landmark IS NULL AND ExtraPhoneE164 IS NULL AND SearchName IS NULL AND CustomerNote IS NULL)");
                table.ForeignKey(
                    name: "FK_Orders_Customers_CustomerId",
                    column: x => x.CustomerId,
                    principalTable: "Customers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_Orders_Governorates_GovernorateId",
                    column: x => x.GovernorateId,
                    principalTable: "Governorates",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "OrderHistory",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                OrderId = table.Column<int>(type: "int", nullable: false),
                Kind = table.Column<byte>(type: "tinyint", nullable: false),
                FromStatus = table.Column<byte>(type: "tinyint", nullable: true),
                ToStatus = table.Column<byte>(type: "tinyint", nullable: false),
                ActorType = table.Column<byte>(type: "tinyint", nullable: false),
                AdminUserId = table.Column<int>(type: "int", nullable: true),
                ChangedFields = table.Column<string>(type: "varchar(200)", unicode: false, maxLength: 200, nullable: true),
                Note = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_OrderHistory", x => x.Id);
                table.ForeignKey(
                    name: "FK_OrderHistory_AdminUsers_AdminUserId",
                    column: x => x.AdminUserId,
                    principalTable: "AdminUsers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_OrderHistory_Orders_OrderId",
                    column: x => x.OrderId,
                    principalTable: "Orders",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "OrderItems",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                OrderId = table.Column<int>(type: "int", nullable: false),
                ProductId = table.Column<int>(type: "int", nullable: false),
                VariantId = table.Column<int>(type: "int", nullable: false),
                Sku = table.Column<string>(type: "varchar(64)", unicode: false, maxLength: 64, nullable: false),
                ColorNameAr = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                ColorNameEn = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                SizeCode = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: true),
                ImageUrl = table.Column<string>(type: "varchar(2048)", unicode: false, maxLength: 2048, nullable: true),
                UnitPrice = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                CompareAtPrice = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                Quantity = table.Column<int>(type: "int", nullable: false),
                LineTotal = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                ReturnedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                Restocked = table.Column<bool>(type: "bit", nullable: false),
                ProductNameAr = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                ProductNameEn = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_OrderItems", x => x.Id);
                table.ForeignKey(
                    name: "FK_OrderItems_Orders_OrderId",
                    column: x => x.OrderId,
                    principalTable: "Orders",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_OrderItems_ProductVariants_VariantId",
                    column: x => x.VariantId,
                    principalTable: "ProductVariants",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_OrderItems_Products_ProductId",
                    column: x => x.ProductId,
                    principalTable: "Products",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "IX_StockMovements_OrderId",
            table: "StockMovements",
            column: "OrderId");

        migrationBuilder.CreateIndex(
            name: "IX_OrderHistory_AdminUserId",
            table: "OrderHistory",
            column: "AdminUserId");

        migrationBuilder.CreateIndex(
            name: "IX_OrderHistory_OrderId_Id",
            table: "OrderHistory",
            columns: new[] { "OrderId", "Id" });

        migrationBuilder.CreateIndex(
            name: "IX_OrderItems_OrderId",
            table: "OrderItems",
            column: "OrderId");

        migrationBuilder.CreateIndex(
            name: "IX_OrderItems_ProductId",
            table: "OrderItems",
            column: "ProductId");

        migrationBuilder.CreateIndex(
            name: "IX_OrderItems_VariantId",
            table: "OrderItems",
            column: "VariantId");

        migrationBuilder.CreateIndex(
            name: "IX_Orders_CustomerId_IdempotencyKey",
            table: "Orders",
            columns: new[] { "CustomerId", "IdempotencyKey" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Orders_CustomerId_PlacedAt",
            table: "Orders",
            columns: new[] { "CustomerId", "PlacedAt" });

        migrationBuilder.CreateIndex(
            name: "IX_Orders_CustomerId_Status",
            table: "Orders",
            columns: new[] { "CustomerId", "Status" });

        migrationBuilder.CreateIndex(
            name: "IX_Orders_GovernorateId",
            table: "Orders",
            column: "GovernorateId");

        migrationBuilder.CreateIndex(
            name: "IX_Orders_Number",
            table: "Orders",
            column: "Number",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Orders_PlacedAt",
            table: "Orders",
            column: "PlacedAt");

        migrationBuilder.CreateIndex(
            name: "IX_Orders_RecipientPhoneE164",
            table: "Orders",
            column: "RecipientPhoneE164");

        migrationBuilder.CreateIndex(
            name: "IX_Orders_Status_PlacedAt",
            table: "Orders",
            columns: new[] { "Status", "PlacedAt" });

        migrationBuilder.AddForeignKey(
            name: "FK_StockMovements_Orders_OrderId",
            table: "StockMovements",
            column: "OrderId",
            principalTable: "Orders",
            principalColumn: "Id",
            onDelete: ReferentialAction.Restrict);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropForeignKey(
            name: "FK_StockMovements_Orders_OrderId",
            table: "StockMovements");

        migrationBuilder.DropTable(
            name: "OrderHistory");

        migrationBuilder.DropTable(
            name: "OrderItems");

        migrationBuilder.DropTable(
            name: "Orders");

        migrationBuilder.DropIndex(
            name: "IX_StockMovements_OrderId",
            table: "StockMovements");

        migrationBuilder.DropColumn(
            name: "MaxOpenOrders",
            table: "SiteSettings");

        migrationBuilder.DropColumn(
            name: "MaxOrderTotal",
            table: "SiteSettings");
    }
}
