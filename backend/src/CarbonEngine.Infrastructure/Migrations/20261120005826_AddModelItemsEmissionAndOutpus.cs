using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace CarbonEngine.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddModelItemsEmissionAndOutpus : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "audit_stop_words",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    word = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    active = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_audit_stop_words", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "transport_emission_factors",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    code = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    description = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    co2e_per_ton_km = table.Column<decimal>(type: "numeric(10,4)", precision: 10, scale: 4, nullable: false),
                    source_reference = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    active = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_transport_emission_factors", x => x.id);
                });

            migrationBuilder.InsertData(
                table: "audit_stop_words",
                columns: new[] { "id", "active", "word" },
                values: new object[,]
                {
                    { new Guid("22222222-2222-2222-2222-000000000001"), true, "CX" },
                    { new Guid("22222222-2222-2222-2222-000000000002"), true, "CAIXA" },
                    { new Guid("22222222-2222-2222-2222-000000000003"), true, "KG" },
                    { new Guid("22222222-2222-2222-2222-000000000004"), true, "UN" },
                    { new Guid("22222222-2222-2222-2222-000000000005"), true, "UND" },
                    { new Guid("22222222-2222-2222-2222-000000000006"), true, "FD" },
                    { new Guid("22222222-2222-2222-2222-000000000007"), true, "FARDO" },
                    { new Guid("22222222-2222-2222-2222-000000000008"), true, "SC" },
                    { new Guid("22222222-2222-2222-2222-000000000009"), true, "SACO" },
                    { new Guid("22222222-2222-2222-2222-000000000010"), true, "PCT" },
                    { new Guid("22222222-2222-2222-2222-000000000011"), true, "PACOTE" },
                    { new Guid("22222222-2222-2222-2222-000000000012"), true, "DE" },
                    { new Guid("22222222-2222-2222-2222-000000000013"), true, "DA" },
                    { new Guid("22222222-2222-2222-2222-000000000014"), true, "DO" },
                    { new Guid("22222222-2222-2222-2222-000000000015"), true, "COM" },
                    { new Guid("22222222-2222-2222-2222-000000000016"), true, "TIPO" },
                    { new Guid("22222222-2222-2222-2222-000000000017"), true, "EXTRA" },
                    { new Guid("22222222-2222-2222-2222-000000000018"), true, "ESP" },
                    { new Guid("22222222-2222-2222-2222-000000000019"), true, "ESPECIAL" }
                });

            migrationBuilder.InsertData(
                table: "transport_emission_factors",
                columns: new[] { "id", "active", "co2e_per_ton_km", "code", "description", "source_reference" },
                values: new object[,]
                {
                    { new Guid("11111111-1111-1111-1111-111111111101"), true, 0.13m, "DRY_TRUCK", "Caminhão Baú Seco (Diesel)", "GHG Protocol Brasil" },
                    { new Guid("11111111-1111-1111-1111-111111111102"), true, 0.21m, "REFRIGERATED_TRUCK", "Caminhão Refrigerado (Diesel + Fluido)", "GHG Protocol Brasil" }
                });

            migrationBuilder.CreateIndex(
                name: "ix_audit_stop_words_word",
                table: "audit_stop_words",
                column: "word",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_transport_emission_factors_code",
                table: "transport_emission_factors",
                column: "code",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "audit_stop_words");

            migrationBuilder.DropTable(
                name: "transport_emission_factors");
        }
    }
}
