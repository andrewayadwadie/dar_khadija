using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261224125402_Coupons : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(
            name: "CouponCode",
            table: "Orders",
            type: "nvarchar(30)",
            maxLength: 30,
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "CouponId",
            table: "Orders",
            type: "int",
            nullable: true);

        migrationBuilder.AddColumn<byte>(
            name: "CouponType",
            table: "Orders",
            type: "tinyint",
            nullable: true);

        migrationBuilder.AddColumn<decimal>(
            name: "CouponValue",
            table: "Orders",
            type: "decimal(18,2)",
            precision: 18,
            scale: 2,
            nullable: true);

        migrationBuilder.AddColumn<decimal>(
            name: "Discount",
            table: "Orders",
            type: "decimal(18,2)",
            precision: 18,
            scale: 2,
            nullable: false,
            defaultValue: 0m);

        migrationBuilder.AddColumn<decimal>(
            name: "ShippingDiscount",
            table: "Orders",
            type: "decimal(18,2)",
            precision: 18,
            scale: 2,
            nullable: false,
            defaultValue: 0m);

        migrationBuilder.AddColumn<decimal>(
            name: "Discount",
            table: "OrderItems",
            type: "decimal(18,2)",
            precision: 18,
            scale: 2,
            nullable: false,
            defaultValue: 0m);

        migrationBuilder.AddColumn<string>(
            name: "CouponCode",
            table: "Carts",
            type: "nvarchar(30)",
            maxLength: 30,
            nullable: true);

        migrationBuilder.CreateTable(
            name: "Coupons",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                Name = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                Code = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                CodePrefix = table.Column<string>(type: "nvarchar(15)", maxLength: 15, nullable: true),
                CodesCount = table.Column<int>(type: "int", nullable: false),
                Type = table.Column<byte>(type: "tinyint", nullable: false),
                Value = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                MaxDiscount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                MinSubtotal = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                MinItems = table.Column<int>(type: "int", nullable: true),
                StartsAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                EndsAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                UsageLimit = table.Column<int>(type: "int", nullable: true),
                PerCustomerLimit = table.Column<int>(type: "int", nullable: true),
                FirstOrderOnly = table.Column<bool>(type: "bit", nullable: false),
                ExcludeSaleItems = table.Column<bool>(type: "bit", nullable: false),
                Scope = table.Column<byte>(type: "tinyint", nullable: false),
                CategoryIds = table.Column<string>(type: "varchar(4000)", unicode: false, maxLength: 4000, nullable: false),
                ProductIds = table.Column<string>(type: "varchar(4000)", unicode: false, maxLength: 4000, nullable: false),
                ExcludedProductIds = table.Column<string>(type: "varchar(4000)", unicode: false, maxLength: 4000, nullable: false),
                OnlyChosenCustomers = table.Column<bool>(type: "bit", nullable: false),
                CustomersChangedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                IsActive = table.Column<bool>(type: "bit", nullable: false),
                ArchivedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                DescriptionAr = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                DescriptionEn = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                TitleAr = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                TitleEn = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Coupons", x => x.Id);
                table.CheckConstraint("CK_Coupons_Codes", "(Code IS NOT NULL AND CodePrefix IS NULL AND CodesCount = 1) OR (Code IS NULL AND CodePrefix IS NOT NULL AND CodesCount >= 1 AND CodesCount <= 1000 AND UsageLimit IS NULL)");
                table.CheckConstraint("CK_Coupons_Dates", "EndsAt IS NULL OR EndsAt > StartsAt");
                table.CheckConstraint("CK_Coupons_Value", "(Type = 1 AND Value IS NOT NULL AND Value >= 1 AND Value <= 100) OR (Type = 2 AND Value IS NOT NULL AND Value > 0 AND MaxDiscount IS NULL) OR (Type = 3 AND Value IS NULL AND MaxDiscount IS NULL)");
            });

        migrationBuilder.CreateTable(
            name: "CouponCodes",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                CouponId = table.Column<int>(type: "int", nullable: false),
                Code = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_CouponCodes", x => x.Id);
                table.ForeignKey(
                    name: "FK_CouponCodes_Coupons_CouponId",
                    column: x => x.CouponId,
                    principalTable: "Coupons",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "CouponCustomers",
            columns: table => new
            {
                CouponId = table.Column<int>(type: "int", nullable: false),
                CustomerId = table.Column<int>(type: "int", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_CouponCustomers", x => new { x.CouponId, x.CustomerId });
                table.ForeignKey(
                    name: "FK_CouponCustomers_Coupons_CouponId",
                    column: x => x.CouponId,
                    principalTable: "Coupons",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
                table.ForeignKey(
                    name: "FK_CouponCustomers_Customers_CustomerId",
                    column: x => x.CustomerId,
                    principalTable: "Customers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "IX_Orders_CouponId_CustomerId",
            table: "Orders",
            columns: new[] { "CouponId", "CustomerId" },
            filter: "CouponId IS NOT NULL")
            .Annotation("SqlServer:Include", new[] { "Status", "CouponCode", "PlacedAt", "Discount", "ShippingDiscount" });

        migrationBuilder.AddCheckConstraint(
            name: "CK_Orders_Discount",
            table: "Orders",
            sql: "(CouponId IS NULL AND CouponCode IS NULL AND CouponType IS NULL AND CouponValue IS NULL AND Discount = 0 AND ShippingDiscount = 0) OR (CouponId IS NOT NULL AND CouponCode IS NOT NULL AND CouponType IS NOT NULL AND Discount >= 0 AND Discount <= Subtotal AND ShippingDiscount >= 0)");

        migrationBuilder.AddCheckConstraint(
            name: "CK_OrderItems_Discount",
            table: "OrderItems",
            sql: "Discount >= 0 AND Discount <= LineTotal");

        migrationBuilder.CreateIndex(
            name: "IX_CouponCodes_Code",
            table: "CouponCodes",
            column: "Code",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_CouponCodes_CouponId",
            table: "CouponCodes",
            column: "CouponId");

        migrationBuilder.CreateIndex(
            name: "IX_CouponCustomers_CustomerId",
            table: "CouponCustomers",
            column: "CustomerId");

        migrationBuilder.AddForeignKey(
            name: "FK_Orders_Coupons_CouponId",
            table: "Orders",
            column: "CouponId",
            principalTable: "Coupons",
            principalColumn: "Id",
            onDelete: ReferentialAction.Restrict);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropForeignKey(
            name: "FK_Orders_Coupons_CouponId",
            table: "Orders");

        migrationBuilder.DropTable(
            name: "CouponCodes");

        migrationBuilder.DropTable(
            name: "CouponCustomers");

        migrationBuilder.DropTable(
            name: "Coupons");

        migrationBuilder.DropIndex(
            name: "IX_Orders_CouponId_CustomerId",
            table: "Orders");

        migrationBuilder.DropCheckConstraint(
            name: "CK_Orders_Discount",
            table: "Orders");

        migrationBuilder.DropCheckConstraint(
            name: "CK_OrderItems_Discount",
            table: "OrderItems");

        migrationBuilder.DropColumn(
            name: "CouponCode",
            table: "Orders");

        migrationBuilder.DropColumn(
            name: "CouponId",
            table: "Orders");

        migrationBuilder.DropColumn(
            name: "CouponType",
            table: "Orders");

        migrationBuilder.DropColumn(
            name: "CouponValue",
            table: "Orders");

        migrationBuilder.DropColumn(
            name: "Discount",
            table: "Orders");

        migrationBuilder.DropColumn(
            name: "ShippingDiscount",
            table: "Orders");

        migrationBuilder.DropColumn(
            name: "Discount",
            table: "OrderItems");

        migrationBuilder.DropColumn(
            name: "CouponCode",
            table: "Carts");
    }
}
