using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261225003104_Reviews : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(
            name: "IX_Products_RatingAverage",
            table: "Products");

        migrationBuilder.DropColumn(
            name: "RatingAverage",
            table: "Products");

        migrationBuilder.DropColumn(
            name: "RatingCount",
            table: "Products");

        migrationBuilder.CreateSequence<int>(
            name: "ReviewGuestNumbers");

        migrationBuilder.CreateTable(
            name: "ProductRatings",
            columns: table => new
            {
                ProductId = table.Column<int>(type: "int", nullable: false),
                Star1 = table.Column<int>(type: "int", nullable: false),
                Star2 = table.Column<int>(type: "int", nullable: false),
                Star3 = table.Column<int>(type: "int", nullable: false),
                Star4 = table.Column<int>(type: "int", nullable: false),
                Star5 = table.Column<int>(type: "int", nullable: false),
                Count = table.Column<int>(type: "int", nullable: false),
                Average = table.Column<decimal>(type: "decimal(3,2)", precision: 3, scale: 2, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ProductRatings", x => x.ProductId);
                table.CheckConstraint("CK_ProductRatings_Count", "Count = Star1 + Star2 + Star3 + Star4 + Star5 AND ((Count = 0 AND Average = 0) OR (Count > 0 AND Average >= 1 AND Average <= 5))");
                table.ForeignKey(
                    name: "FK_ProductRatings_Products_ProductId",
                    column: x => x.ProductId,
                    principalTable: "Products",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        // Every product has a row, also a deleted one. Nobody could rate until now, so the old columns held nothing to keep.
        migrationBuilder.Sql(
            """
            INSERT INTO ProductRatings (ProductId, Star1, Star2, Star3, Star4, Star5, Count, Average)
            SELECT Id, 0, 0, 0, 0, 0, 0, 0 FROM Products;
            """);

        migrationBuilder.CreateTable(
            name: "Reviews",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                ProductId = table.Column<int>(type: "int", nullable: false),
                CustomerId = table.Column<int>(type: "int", nullable: true),
                GuestKey = table.Column<byte[]>(type: "binary(32)", fixedLength: true, maxLength: 32, nullable: true),
                GuestNumber = table.Column<int>(type: "int", nullable: true),
                DisplayName = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: true),
                Rating = table.Column<byte>(type: "tinyint", nullable: false),
                Comment = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                Status = table.Column<byte>(type: "tinyint", nullable: false),
                SentAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                FeaturedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                InternalNote = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                ModeratedByAdminId = table.Column<int>(type: "int", nullable: true),
                ModeratedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Reviews", x => x.Id);
                table.CheckConstraint("CK_Reviews_Featured", "FeaturedAt IS NULL OR (Status = 2 AND Comment IS NOT NULL)");
                table.CheckConstraint("CK_Reviews_Name", "DisplayName IS NULL OR GuestNumber IS NULL");
                table.CheckConstraint("CK_Reviews_Owner", "(CustomerId IS NOT NULL AND GuestKey IS NULL) OR (CustomerId IS NULL AND GuestKey IS NOT NULL) OR (CustomerId IS NULL AND GuestKey IS NULL AND DisplayName IS NULL AND GuestNumber IS NULL AND Comment IS NULL AND InternalNote IS NULL)");
                table.CheckConstraint("CK_Reviews_Pending", "Status <> 1 OR Comment IS NOT NULL");
                table.CheckConstraint("CK_Reviews_Rating", "Rating >= 1 AND Rating <= 5");
                table.ForeignKey(
                    name: "FK_Reviews_AdminUsers_ModeratedByAdminId",
                    column: x => x.ModeratedByAdminId,
                    principalTable: "AdminUsers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_Reviews_Customers_CustomerId",
                    column: x => x.CustomerId,
                    principalTable: "Customers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_Reviews_Products_ProductId",
                    column: x => x.ProductId,
                    principalTable: "Products",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "IX_Reviews_CustomerId_SentAt",
            table: "Reviews",
            columns: new[] { "CustomerId", "SentAt" },
            descending: new[] { false, true },
            filter: "CustomerId IS NOT NULL");

        migrationBuilder.CreateIndex(
            name: "IX_Reviews_GuestKey",
            table: "Reviews",
            column: "GuestKey",
            filter: "GuestKey IS NOT NULL");

        migrationBuilder.CreateIndex(
            name: "IX_Reviews_ModeratedByAdminId",
            table: "Reviews",
            column: "ModeratedByAdminId");

        migrationBuilder.CreateIndex(
            name: "IX_Reviews_ProductId",
            table: "Reviews",
            column: "ProductId")
            .Annotation("SqlServer:Include", new[] { "Rating", "Status" });

        migrationBuilder.CreateIndex(
            name: "IX_Reviews_ProductId_CustomerId",
            table: "Reviews",
            columns: new[] { "ProductId", "CustomerId" },
            unique: true,
            filter: "CustomerId IS NOT NULL");

        migrationBuilder.CreateIndex(
            name: "IX_Reviews_ProductId_GuestKey",
            table: "Reviews",
            columns: new[] { "ProductId", "GuestKey" },
            unique: true,
            filter: "GuestKey IS NOT NULL");

        migrationBuilder.CreateIndex(
            name: "IX_Reviews_Status_SentAt_Id",
            table: "Reviews",
            columns: new[] { "Status", "SentAt", "Id" },
            descending: new[] { false, true, true })
            .Annotation("SqlServer:Include", new[] { "ProductId", "Rating", "FeaturedAt" });
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "ProductRatings");

        migrationBuilder.DropTable(
            name: "Reviews");

        migrationBuilder.AddColumn<decimal>(
            name: "RatingAverage",
            table: "Products",
            type: "decimal(3,2)",
            precision: 3,
            scale: 2,
            nullable: false,
            defaultValue: 0m);

        migrationBuilder.AddColumn<int>(
            name: "RatingCount",
            table: "Products",
            type: "int",
            nullable: false,
            defaultValue: 0);

        migrationBuilder.DropSequence(
            name: "ReviewGuestNumbers");

        migrationBuilder.CreateIndex(
            name: "IX_Products_RatingAverage",
            table: "Products",
            column: "RatingAverage");
    }
}
