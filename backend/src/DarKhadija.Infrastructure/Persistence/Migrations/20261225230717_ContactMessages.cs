using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261225230717_ContactMessages : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "ContactMessages",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                SendKey = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                CustomerId = table.Column<int>(type: "int", nullable: true),
                Name = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                SearchName = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                Phone = table.Column<string>(type: "varchar(16)", unicode: false, maxLength: 16, nullable: false),
                Type = table.Column<byte>(type: "tinyint", nullable: false),
                OrderNumber = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                Message = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: false),
                Locale = table.Column<string>(type: "varchar(2)", unicode: false, maxLength: 2, nullable: false),
                IsChecked = table.Column<bool>(type: "bit", nullable: false),
                SentAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                Status = table.Column<byte>(type: "tinyint", nullable: false),
                StatusSetAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                ChangedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                ReadAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                HandledByAdminId = table.Column<int>(type: "int", nullable: true),
                HandledAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                InternalNote = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ContactMessages", x => x.Id);
                table.CheckConstraint("CK_ContactMessages_Handled", "(HandledByAdminId IS NULL AND HandledAt IS NULL) OR (HandledByAdminId IS NOT NULL AND HandledAt IS NOT NULL AND Status <> 1)");
                table.ForeignKey(
                    name: "FK_ContactMessages_AdminUsers_HandledByAdminId",
                    column: x => x.HandledByAdminId,
                    principalTable: "AdminUsers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_ContactMessages_Customers_CustomerId",
                    column: x => x.CustomerId,
                    principalTable: "Customers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "OutboxMessages",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                Type = table.Column<string>(type: "varchar(100)", unicode: false, maxLength: 100, nullable: false),
                Payload = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                NextTryAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                Attempts = table.Column<int>(type: "int", nullable: false),
                ProcessedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                FailedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_OutboxMessages", x => x.Id);
                table.CheckConstraint("CK_OutboxMessages_Ended", "ProcessedAt IS NULL OR FailedAt IS NULL");
            });

        migrationBuilder.CreateTable(
            name: "ContactMessageEmails",
            columns: table => new
            {
                MessageId = table.Column<int>(type: "int", nullable: false),
                State = table.Column<byte>(type: "tinyint", nullable: false),
                SentAt = table.Column<DateTime>(type: "datetime2", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ContactMessageEmails", x => x.MessageId);
                table.CheckConstraint("CK_ContactMessageEmails_Sent", "(State = 2 AND SentAt IS NOT NULL) OR (State <> 2 AND SentAt IS NULL)");
                table.ForeignKey(
                    name: "FK_ContactMessageEmails_ContactMessages_MessageId",
                    column: x => x.MessageId,
                    principalTable: "ContactMessages",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "IX_ContactMessages_CustomerId",
            table: "ContactMessages",
            column: "CustomerId",
            filter: "CustomerId IS NOT NULL");

        migrationBuilder.CreateIndex(
            name: "IX_ContactMessages_HandledByAdminId",
            table: "ContactMessages",
            column: "HandledByAdminId");

        migrationBuilder.CreateIndex(
            name: "IX_ContactMessages_Phone",
            table: "ContactMessages",
            column: "Phone");

        migrationBuilder.CreateIndex(
            name: "IX_ContactMessages_SendKey",
            table: "ContactMessages",
            column: "SendKey",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_ContactMessages_Status_SentAt_Id",
            table: "ContactMessages",
            columns: new[] { "Status", "SentAt", "Id" },
            descending: new[] { false, true, true })
            .Annotation("SqlServer:Include", new[] { "Type" });

        migrationBuilder.CreateIndex(
            name: "IX_OutboxMessages_NextTryAt",
            table: "OutboxMessages",
            column: "NextTryAt",
            filter: "ProcessedAt IS NULL AND FailedAt IS NULL");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "ContactMessageEmails");

        migrationBuilder.DropTable(
            name: "OutboxMessages");

        migrationBuilder.DropTable(
            name: "ContactMessages");
    }
}
