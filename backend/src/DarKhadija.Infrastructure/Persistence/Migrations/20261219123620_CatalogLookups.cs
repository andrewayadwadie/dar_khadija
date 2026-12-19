using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DarKhadija.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261219123620_CatalogLookups : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "AgeGroups",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                MinAge = table.Column<int>(type: "int", nullable: true),
                MaxAge = table.Column<int>(type: "int", nullable: true),
                NameAr = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                NameEn = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                Slug = table.Column<string>(type: "varchar(200)", unicode: false, maxLength: 200, nullable: false),
                DisplayOrder = table.Column<int>(type: "int", nullable: false),
                IsActive = table.Column<bool>(type: "bit", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AgeGroups", x => x.Id);
                table.CheckConstraint("CK_AgeGroups_Ages", "(MinAge IS NULL OR MinAge BETWEEN 0 AND 99) AND (MaxAge IS NULL OR MaxAge BETWEEN 0 AND 99) AND (MinAge IS NULL OR MaxAge IS NULL OR MinAge <= MaxAge)");
            });

        migrationBuilder.CreateTable(
            name: "Colors",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                Hex = table.Column<string>(type: "char(7)", unicode: false, fixedLength: true, maxLength: 7, nullable: false),
                NameAr = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                NameEn = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                Slug = table.Column<string>(type: "varchar(200)", unicode: false, maxLength: 200, nullable: false),
                DisplayOrder = table.Column<int>(type: "int", nullable: false),
                IsActive = table.Column<bool>(type: "bit", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Colors", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Fits",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                NameAr = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                NameEn = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                Slug = table.Column<string>(type: "varchar(200)", unicode: false, maxLength: 200, nullable: false),
                DisplayOrder = table.Column<int>(type: "int", nullable: false),
                IsActive = table.Column<bool>(type: "bit", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Fits", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Materials",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                NameAr = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                NameEn = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                Slug = table.Column<string>(type: "varchar(200)", unicode: false, maxLength: 200, nullable: false),
                DisplayOrder = table.Column<int>(type: "int", nullable: false),
                IsActive = table.Column<bool>(type: "bit", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Materials", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Occasions",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                NameAr = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                NameEn = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                Slug = table.Column<string>(type: "varchar(200)", unicode: false, maxLength: 200, nullable: false),
                DisplayOrder = table.Column<int>(type: "int", nullable: false),
                IsActive = table.Column<bool>(type: "bit", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Occasions", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "ProductTypes",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                NameAr = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                NameEn = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                Slug = table.Column<string>(type: "varchar(200)", unicode: false, maxLength: 200, nullable: false),
                DisplayOrder = table.Column<int>(type: "int", nullable: false),
                IsActive = table.Column<bool>(type: "bit", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ProductTypes", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Seasons",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                NameAr = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                NameEn = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                Slug = table.Column<string>(type: "varchar(200)", unicode: false, maxLength: 200, nullable: false),
                DisplayOrder = table.Column<int>(type: "int", nullable: false),
                IsActive = table.Column<bool>(type: "bit", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Seasons", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Sizes",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                Code = table.Column<string>(type: "varchar(10)", unicode: false, maxLength: 10, nullable: false),
                Group = table.Column<int>(type: "int", nullable: false),
                DisplayOrder = table.Column<int>(type: "int", nullable: false),
                IsActive = table.Column<bool>(type: "bit", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Sizes", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "SlugRedirects",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                Owner = table.Column<int>(type: "int", nullable: false),
                EntityId = table.Column<int>(type: "int", nullable: false),
                OldSlug = table.Column<string>(type: "varchar(200)", unicode: false, maxLength: 200, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_SlugRedirects", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Tags",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                NameAr = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                NameEn = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                Slug = table.Column<string>(type: "varchar(200)", unicode: false, maxLength: 200, nullable: false),
                DisplayOrder = table.Column<int>(type: "int", nullable: false),
                IsActive = table.Column<bool>(type: "bit", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Tags", x => x.Id);
            });

        migrationBuilder.CreateIndex(
            name: "IX_AgeGroups_DisplayOrder",
            table: "AgeGroups",
            column: "DisplayOrder");

        migrationBuilder.CreateIndex(
            name: "IX_AgeGroups_Slug",
            table: "AgeGroups",
            column: "Slug",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Colors_DisplayOrder",
            table: "Colors",
            column: "DisplayOrder");

        migrationBuilder.CreateIndex(
            name: "IX_Colors_Slug",
            table: "Colors",
            column: "Slug",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Fits_DisplayOrder",
            table: "Fits",
            column: "DisplayOrder");

        migrationBuilder.CreateIndex(
            name: "IX_Fits_Slug",
            table: "Fits",
            column: "Slug",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Materials_DisplayOrder",
            table: "Materials",
            column: "DisplayOrder");

        migrationBuilder.CreateIndex(
            name: "IX_Materials_Slug",
            table: "Materials",
            column: "Slug",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Occasions_DisplayOrder",
            table: "Occasions",
            column: "DisplayOrder");

        migrationBuilder.CreateIndex(
            name: "IX_Occasions_Slug",
            table: "Occasions",
            column: "Slug",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_ProductTypes_DisplayOrder",
            table: "ProductTypes",
            column: "DisplayOrder");

        migrationBuilder.CreateIndex(
            name: "IX_ProductTypes_Slug",
            table: "ProductTypes",
            column: "Slug",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Seasons_DisplayOrder",
            table: "Seasons",
            column: "DisplayOrder");

        migrationBuilder.CreateIndex(
            name: "IX_Seasons_Slug",
            table: "Seasons",
            column: "Slug",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Sizes_Group_Code",
            table: "Sizes",
            columns: new[] { "Group", "Code" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Sizes_Group_DisplayOrder",
            table: "Sizes",
            columns: new[] { "Group", "DisplayOrder" });

        migrationBuilder.CreateIndex(
            name: "IX_SlugRedirects_Owner_EntityId",
            table: "SlugRedirects",
            columns: new[] { "Owner", "EntityId" });

        migrationBuilder.CreateIndex(
            name: "IX_SlugRedirects_Owner_OldSlug",
            table: "SlugRedirects",
            columns: new[] { "Owner", "OldSlug" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Tags_DisplayOrder",
            table: "Tags",
            column: "DisplayOrder");

        migrationBuilder.CreateIndex(
            name: "IX_Tags_Slug",
            table: "Tags",
            column: "Slug",
            unique: true);

        // Defaults she can rename, reorder or turn off: types and age groups from specs/ROADMAP.md (decision 4),
        // and the fits, occasions, seasons, materials, colours and sizes most of the catalogue needs. Tags start
        // empty. Size groups: 1 clothing, 2 shoes, 3 bags, 4 one size (SizeGroup).
        migrationBuilder.Sql("""
            INSERT INTO ProductTypes (DisplayOrder, NameAr, NameEn, Slug, IsActive, CreatedAt, UpdatedAt)
            SELECT DisplayOrder, NameAr, NameEn, Slug, 1, SYSUTCDATETIME(), SYSUTCDATETIME()
            FROM (VALUES
                (1, N'فستان', N'Dress', 'dress'),
                (2, N'عباية', N'Abaya', 'abaya'),
                (3, N'حقيبة', N'Bag', 'bag'),
                (4, N'حذاء', N'Shoes', 'shoes'),
                (5, N'إكسسوار', N'Accessory', 'accessory')
            ) AS Seed (DisplayOrder, NameAr, NameEn, Slug);
            """);
        migrationBuilder.Sql("""
            INSERT INTO Fits (DisplayOrder, NameAr, NameEn, Slug, IsActive, CreatedAt, UpdatedAt)
            SELECT DisplayOrder, NameAr, NameEn, Slug, 1, SYSUTCDATETIME(), SYSUTCDATETIME()
            FROM (VALUES
                (1, N'عادي', N'Regular', 'regular'),
                (2, N'واسع', N'Loose', 'loose'),
                (3, N'ضيق', N'Slim', 'slim')
            ) AS Seed (DisplayOrder, NameAr, NameEn, Slug);
            """);
        migrationBuilder.Sql("""
            INSERT INTO Occasions (DisplayOrder, NameAr, NameEn, Slug, IsActive, CreatedAt, UpdatedAt)
            SELECT DisplayOrder, NameAr, NameEn, Slug, 1, SYSUTCDATETIME(), SYSUTCDATETIME()
            FROM (VALUES
                (1, N'يومي', N'Everyday', 'everyday'),
                (2, N'سهرة', N'Evening', 'evening'),
                (3, N'زفاف', N'Wedding', 'wedding'),
                (4, N'رمضان والعيد', N'Ramadan and Eid', 'ramadan-eid'),
                (5, N'عمل', N'Work', 'work')
            ) AS Seed (DisplayOrder, NameAr, NameEn, Slug);
            """);
        migrationBuilder.Sql("""
            INSERT INTO Seasons (DisplayOrder, NameAr, NameEn, Slug, IsActive, CreatedAt, UpdatedAt)
            SELECT DisplayOrder, NameAr, NameEn, Slug, 1, SYSUTCDATETIME(), SYSUTCDATETIME()
            FROM (VALUES
                (1, N'الربيع', N'Spring', 'spring'),
                (2, N'الصيف', N'Summer', 'summer'),
                (3, N'الخريف', N'Autumn', 'autumn'),
                (4, N'الشتاء', N'Winter', 'winter')
            ) AS Seed (DisplayOrder, NameAr, NameEn, Slug);
            """);
        migrationBuilder.Sql("""
            INSERT INTO Materials (DisplayOrder, NameAr, NameEn, Slug, IsActive, CreatedAt, UpdatedAt)
            SELECT DisplayOrder, NameAr, NameEn, Slug, 1, SYSUTCDATETIME(), SYSUTCDATETIME()
            FROM (VALUES
                (1, N'قطن', N'Cotton', 'cotton'),
                (2, N'كتان', N'Linen', 'linen'),
                (3, N'حرير', N'Silk', 'silk'),
                (4, N'شيفون', N'Chiffon', 'chiffon'),
                (5, N'كريب', N'Crepe', 'crepe'),
                (6, N'ساتان', N'Satin', 'satin'),
                (7, N'صوف', N'Wool', 'wool'),
                (8, N'جلد', N'Leather', 'leather')
            ) AS Seed (DisplayOrder, NameAr, NameEn, Slug);
            """);
        migrationBuilder.Sql("""
            INSERT INTO Colors (DisplayOrder, NameAr, NameEn, Slug, Hex, IsActive, CreatedAt, UpdatedAt)
            SELECT DisplayOrder, NameAr, NameEn, Slug, Hex, 1, SYSUTCDATETIME(), SYSUTCDATETIME()
            FROM (VALUES
                (1, N'أسود', N'Black', 'black', '#000000'),
                (2, N'أبيض', N'White', 'white', '#FFFFFF'),
                (3, N'بيج', N'Beige', 'beige', '#D8C3A5'),
                (4, N'وردي', N'Rose', 'rose', '#E8A0B4'),
                (5, N'أحمر', N'Red', 'red', '#B3261E'),
                (6, N'كحلي', N'Navy', 'navy', '#1F2A44'),
                (7, N'أخضر', N'Green', 'green', '#2E6B4F'),
                (8, N'رمادي', N'Grey', 'grey', '#8A8A8A'),
                (9, N'بني', N'Brown', 'brown', '#6B4423'),
                (10, N'ذهبي', N'Gold', 'gold', '#C9A44C')
            ) AS Seed (DisplayOrder, NameAr, NameEn, Slug, Hex);
            """);
        migrationBuilder.Sql("""
            INSERT INTO AgeGroups (DisplayOrder, NameAr, NameEn, Slug, MinAge, MaxAge, IsActive, CreatedAt, UpdatedAt)
            SELECT DisplayOrder, NameAr, NameEn, Slug, MinAge, MaxAge, 1, SYSUTCDATETIME(), SYSUTCDATETIME()
            FROM (VALUES
                (1, N'نساء', N'Women', 'women', 18, NULL),
                (2, N'مراهقات', N'Teens', 'teens', 13, 17),
                (3, N'بنات', N'Girls', 'girls', 6, 12),
                (4, N'أطفال', N'Kids', 'kids', 0, 5)
            ) AS Seed (DisplayOrder, NameAr, NameEn, Slug, MinAge, MaxAge);
            """);
        migrationBuilder.Sql("""
            INSERT INTO Sizes (Code, [Group], DisplayOrder, IsActive, CreatedAt, UpdatedAt)
            SELECT Code, [Group], DisplayOrder, 1, SYSUTCDATETIME(), SYSUTCDATETIME()
            FROM (VALUES
                ('XS', 1, 1),
                ('S', 1, 2),
                ('M', 1, 3),
                ('L', 1, 4),
                ('XL', 1, 5),
                ('XXL', 1, 6),
                ('3XL', 1, 7),
                ('36', 2, 1),
                ('37', 2, 2),
                ('38', 2, 3),
                ('39', 2, 4),
                ('40', 2, 5),
                ('41', 2, 6),
                ('42', 2, 7),
                ('OS', 4, 1)
            ) AS Seed (Code, [Group], DisplayOrder);
            """);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "AgeGroups");

        migrationBuilder.DropTable(
            name: "Colors");

        migrationBuilder.DropTable(
            name: "Fits");

        migrationBuilder.DropTable(
            name: "Materials");

        migrationBuilder.DropTable(
            name: "Occasions");

        migrationBuilder.DropTable(
            name: "ProductTypes");

        migrationBuilder.DropTable(
            name: "Seasons");

        migrationBuilder.DropTable(
            name: "Sizes");

        migrationBuilder.DropTable(
            name: "SlugRedirects");

        migrationBuilder.DropTable(
            name: "Tags");
    }
}
