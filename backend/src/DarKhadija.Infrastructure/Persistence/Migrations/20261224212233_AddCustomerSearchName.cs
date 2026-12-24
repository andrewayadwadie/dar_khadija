using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261224212233_AddCustomerSearchName : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropCheckConstraint(
            name: "CK_Customers_Deleted",
            table: "Customers");

        migrationBuilder.AddColumn<string>(
            name: "SearchName",
            table: "Customers",
            type: "nvarchar(150)",
            maxLength: 150,
            nullable: true);

        // Customers from before get the name that Customer writes from now on (ArabicTextNormalizer), compared character
        // by character: marks go, and the ways to write one letter become one. In EXEC, because the column is new.
        migrationBuilder.Sql(
            """
            EXEC(N'
            DECLARE @marks nvarchar(20) =
                NCHAR(0x064B) + NCHAR(0x064C) + NCHAR(0x064D) + NCHAR(0x064E) + NCHAR(0x064F) + NCHAR(0x0650) + NCHAR(0x0651)
                + NCHAR(0x0652) + NCHAR(0x0653) + NCHAR(0x0654) + NCHAR(0x0655) + NCHAR(0x0670) + NCHAR(0x0640);
            UPDATE Customers SET SearchName = LOWER(TRIM(REPLACE(
                TRANSLATE(FullName COLLATE Latin1_General_100_BIN2, N''أإآٱةىئؤ'' + @marks, N''ااااهييو'' + REPLICATE(NCHAR(0xE000), 13)),
                NCHAR(0xE000), N'''')))
            WHERE FullName IS NOT NULL;
            ');
            """);

        migrationBuilder.AddCheckConstraint(
            name: "CK_Customers_Deleted",
            table: "Customers",
            sql: "(DeletedAt IS NULL AND FullName IS NOT NULL AND PhoneE164 IS NOT NULL AND DateOfBirth IS NOT NULL AND Gender IS NOT NULL) OR (DeletedAt IS NOT NULL AND FullName IS NULL AND SearchName IS NULL AND PhoneE164 IS NULL AND DateOfBirth IS NULL AND Gender IS NULL AND Email IS NULL)");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropCheckConstraint(
            name: "CK_Customers_Deleted",
            table: "Customers");

        migrationBuilder.DropColumn(
            name: "SearchName",
            table: "Customers");

        migrationBuilder.AddCheckConstraint(
            name: "CK_Customers_Deleted",
            table: "Customers",
            sql: "(DeletedAt IS NULL AND FullName IS NOT NULL AND PhoneE164 IS NOT NULL AND DateOfBirth IS NOT NULL AND Gender IS NOT NULL) OR (DeletedAt IS NOT NULL AND FullName IS NULL AND PhoneE164 IS NULL AND DateOfBirth IS NULL AND Gender IS NULL AND Email IS NULL)");
    }
}
