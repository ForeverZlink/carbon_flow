using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarbonEngine.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddNewFieldsCep : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "pk_route_distance_cache",
                table: "route_distance_cache");

            migrationBuilder.DropColumn(
                name: "origin_key",
                table: "route_distance_cache");

            migrationBuilder.DropColumn(
                name: "destination_key",
                table: "route_distance_cache");

            migrationBuilder.AddColumn<string>(
                name: "origin_cep",
                table: "route_distance_cache",
                type: "character varying(8)",
                maxLength: 8,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "origin_ibge_code",
                table: "route_distance_cache",
                type: "character varying(7)",
                maxLength: 7,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "destination_cep",
                table: "route_distance_cache",
                type: "character varying(8)",
                maxLength: 8,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "destination_ibge_code",
                table: "route_distance_cache",
                type: "character varying(7)",
                maxLength: 7,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddPrimaryKey(
                name: "pk_route_distance_cache",
                table: "route_distance_cache",
                columns: new[] { "origin_cep", "origin_ibge_code", "destination_cep", "destination_ibge_code" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "pk_route_distance_cache",
                table: "route_distance_cache");

            migrationBuilder.DropColumn(
                name: "origin_cep",
                table: "route_distance_cache");

            migrationBuilder.DropColumn(
                name: "origin_ibge_code",
                table: "route_distance_cache");

            migrationBuilder.DropColumn(
                name: "destination_cep",
                table: "route_distance_cache");

            migrationBuilder.DropColumn(
                name: "destination_ibge_code",
                table: "route_distance_cache");

            migrationBuilder.AddColumn<string>(
                name: "origin_key",
                table: "route_distance_cache",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "destination_key",
                table: "route_distance_cache",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddPrimaryKey(
                name: "pk_route_distance_cache",
                table: "route_distance_cache",
                columns: new[] { "origin_key", "destination_key" });
        }
    }
}
