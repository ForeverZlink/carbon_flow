using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarbonEngine.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddNewFieldsOfSecondaryDestinty : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "secondary_receivers",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    nome = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    tipo = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    lat = table.Column<double>(type: "double precision", nullable: false),
                    lng = table.Column<double>(type: "double precision", nullable: false),
                    regiao_doca = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    ibge_code = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: true),
                    endereco = table.Column<string>(type: "character varying(240)", maxLength: 240, nullable: false),
                    contato_telefone = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: true),
                    capacidade_recebimento_kg = table.Column<decimal>(type: "numeric(12,2)", precision: 12, scale: 2, nullable: false),
                    active = table.Column<bool>(type: "boolean", nullable: false),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_secondary_receivers", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "system_settings",
                columns: table => new
                {
                    key = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    urban_speed_kmh = table.Column<decimal>(type: "numeric(6,2)", precision: 6, scale: 2, nullable: false),
                    gwp_version = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    gwp_fonte = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    score_critica = table.Column<int>(type: "integer", nullable: false),
                    score_alta = table.Column<int>(type: "integer", nullable: false),
                    score_media = table.Column<int>(type: "integer", nullable: false),
                    score_baixa = table.Column<int>(type: "integer", nullable: false),
                    discount_recovery_pct = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: false),
                    composting_ch4abatement_pct = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: false),
                    updated_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_system_settings", x => x.key);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "secondary_receivers");

            migrationBuilder.DropTable(
                name: "system_settings");
        }
    }
}
