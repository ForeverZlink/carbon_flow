using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarbonEngine.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddedNewFiedls : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("ALTER TABLE nfe_55 DROP COLUMN IF EXISTS n_item;");

            migrationBuilder.CreateTable(
                name: "route_distance_cache",
                columns: table => new
                {
                    origin_ibge_code = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                    destination_ibge_code = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                    distance_km = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false),
                    source = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_route_distance_cache", x => new { x.origin_ibge_code, x.destination_ibge_code });
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "route_distance_cache");

            migrationBuilder.AddColumn<string>(
                name: "n_item",
                table: "nfe_55",
                type: "text",
                nullable: false,
                defaultValue: "");
        }
    }
}
