using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261226153431_OverviewAndCustomers : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(
            name: "IX_Orders_CustomerId_Status",
            table: "Orders");

        migrationBuilder.DropIndex(
            name: "IX_Orders_PlacedAt",
            table: "Orders");

        migrationBuilder.DropIndex(
            name: "IX_Orders_Status_PlacedAt",
            table: "Orders");

        migrationBuilder.DropIndex(
            name: "IX_OrderItems_OrderId",
            table: "OrderItems");

        migrationBuilder.DropCheckConstraint(
            name: "CK_Customers_Deleted",
            table: "Customers");

        migrationBuilder.AddColumn<decimal>(
            name: "CostPrice",
            table: "OrderItems",
            type: "decimal(18,2)",
            precision: 18,
            scale: 2,
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "BlockReason",
            table: "Customers",
            type: "nvarchar(300)",
            maxLength: 300,
            nullable: true);

        migrationBuilder.AddColumn<DateTime>(
            name: "BlockedAt",
            table: "Customers",
            type: "datetime2",
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "BlockedByAdminId",
            table: "Customers",
            type: "int",
            nullable: true);

        migrationBuilder.CreateIndex(
            name: "IX_Orders_CustomerId_Status",
            table: "Orders",
            columns: new[] { "CustomerId", "Status" })
            .Annotation("SqlServer:Include", new[] { "PlacedAt", "AmountToCollect", "ShippingFee" });

        migrationBuilder.CreateIndex(
            name: "IX_Orders_PlacedAt",
            table: "Orders",
            column: "PlacedAt")
            .Annotation("SqlServer:Include", new[] { "Status", "CancelReason" });

        migrationBuilder.CreateIndex(
            name: "IX_Orders_Status_DeliveredAt",
            table: "Orders",
            columns: new[] { "Status", "DeliveredAt" })
            .Annotation("SqlServer:Include", new[] { "AmountToCollect", "ShippingFee", "GovernorateId", "CouponId" });

        migrationBuilder.CreateIndex(
            name: "IX_Orders_Status_PlacedAt",
            table: "Orders",
            columns: new[] { "Status", "PlacedAt" })
            .Annotation("SqlServer:Include", new[] { "AmountToCollect", "ShippingFee" });

        migrationBuilder.CreateIndex(
            name: "IX_OrderItems_OrderId",
            table: "OrderItems",
            column: "OrderId")
            .Annotation("SqlServer:Include", new[] { "ProductId", "Quantity", "LineTotal", "Discount", "ReturnedAt" });

        migrationBuilder.AddCheckConstraint(
            name: "CK_OrderItems_Cost",
            table: "OrderItems",
            sql: "CostPrice >= 0");

        migrationBuilder.CreateIndex(
            name: "IX_Customers_BlockedByAdminId",
            table: "Customers",
            column: "BlockedByAdminId");

        migrationBuilder.CreateIndex(
            name: "IX_Customers_CreatedAt_Id",
            table: "Customers",
            columns: new[] { "CreatedAt", "Id" },
            descending: new bool[0]);

        migrationBuilder.AddCheckConstraint(
            name: "CK_Customers_Blocked",
            table: "Customers",
            sql: "(IsBlocked = 0 AND BlockReason IS NULL AND BlockedAt IS NULL AND BlockedByAdminId IS NULL) OR (IsBlocked = 1 AND BlockReason IS NOT NULL AND BlockedAt IS NOT NULL AND BlockedByAdminId IS NOT NULL)");

        migrationBuilder.AddCheckConstraint(
            name: "CK_Customers_Deleted",
            table: "Customers",
            sql: "(DeletedAt IS NULL AND FullName IS NOT NULL AND PhoneE164 IS NOT NULL AND DateOfBirth IS NOT NULL AND Gender IS NOT NULL) OR (DeletedAt IS NOT NULL AND FullName IS NULL AND SearchName IS NULL AND PhoneE164 IS NULL AND DateOfBirth IS NULL AND Gender IS NULL AND Email IS NULL AND BlockReason IS NULL)");

        migrationBuilder.AddForeignKey(
            name: "FK_Customers_AdminUsers_BlockedByAdminId",
            table: "Customers",
            column: "BlockedByAdminId",
            principalTable: "AdminUsers",
            principalColumn: "Id",
            onDelete: ReferentialAction.Restrict);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropForeignKey(
            name: "FK_Customers_AdminUsers_BlockedByAdminId",
            table: "Customers");

        migrationBuilder.DropIndex(
            name: "IX_Orders_CustomerId_Status",
            table: "Orders");

        migrationBuilder.DropIndex(
            name: "IX_Orders_PlacedAt",
            table: "Orders");

        migrationBuilder.DropIndex(
            name: "IX_Orders_Status_DeliveredAt",
            table: "Orders");

        migrationBuilder.DropIndex(
            name: "IX_Orders_Status_PlacedAt",
            table: "Orders");

        migrationBuilder.DropIndex(
            name: "IX_OrderItems_OrderId",
            table: "OrderItems");

        migrationBuilder.DropCheckConstraint(
            name: "CK_OrderItems_Cost",
            table: "OrderItems");

        migrationBuilder.DropIndex(
            name: "IX_Customers_BlockedByAdminId",
            table: "Customers");

        migrationBuilder.DropIndex(
            name: "IX_Customers_CreatedAt_Id",
            table: "Customers");

        migrationBuilder.DropCheckConstraint(
            name: "CK_Customers_Blocked",
            table: "Customers");

        migrationBuilder.DropCheckConstraint(
            name: "CK_Customers_Deleted",
            table: "Customers");

        migrationBuilder.DropColumn(
            name: "CostPrice",
            table: "OrderItems");

        migrationBuilder.DropColumn(
            name: "BlockReason",
            table: "Customers");

        migrationBuilder.DropColumn(
            name: "BlockedAt",
            table: "Customers");

        migrationBuilder.DropColumn(
            name: "BlockedByAdminId",
            table: "Customers");

        migrationBuilder.CreateIndex(
            name: "IX_Orders_CustomerId_Status",
            table: "Orders",
            columns: new[] { "CustomerId", "Status" });

        migrationBuilder.CreateIndex(
            name: "IX_Orders_PlacedAt",
            table: "Orders",
            column: "PlacedAt");

        migrationBuilder.CreateIndex(
            name: "IX_Orders_Status_PlacedAt",
            table: "Orders",
            columns: new[] { "Status", "PlacedAt" });

        migrationBuilder.CreateIndex(
            name: "IX_OrderItems_OrderId",
            table: "OrderItems",
            column: "OrderId");

        migrationBuilder.AddCheckConstraint(
            name: "CK_Customers_Deleted",
            table: "Customers",
            sql: "(DeletedAt IS NULL AND FullName IS NOT NULL AND PhoneE164 IS NOT NULL AND DateOfBirth IS NOT NULL AND Gender IS NOT NULL) OR (DeletedAt IS NOT NULL AND FullName IS NULL AND SearchName IS NULL AND PhoneE164 IS NULL AND DateOfBirth IS NULL AND Gender IS NULL AND Email IS NULL)");
    }
}
