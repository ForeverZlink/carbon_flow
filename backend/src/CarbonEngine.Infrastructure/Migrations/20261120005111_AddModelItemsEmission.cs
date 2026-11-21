using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarbonEngine.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddModelItemsEmission : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<string>(
                name: "cfop",
                table: "audit_items",
                type: "character varying(4)",
                maxLength: 4,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "text",
                oldNullable: true);

            migrationBuilder.AddColumn<string>(
                name: "emission_category_name",
                table: "audit_items",
                type: "character varying(120)",
                maxLength: 120,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<bool>(
                name: "requires_refrigeration",
                table: "audit_items",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AlterColumn<string>(
                name: "access_key",
                table: "audit_documents",
                type: "character varying(44)",
                maxLength: 44,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "text");

            migrationBuilder.AddColumn<string>(
                name: "destination_mun_code",
                table: "audit_documents",
                type: "character varying(7)",
                maxLength: 7,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "loss_reason_category",
                table: "audit_documents",
                type: "character varying(60)",
                maxLength: 60,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "loss_reason_summary",
                table: "audit_documents",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "origin_mun_code",
                table: "audit_documents",
                type: "character varying(7)",
                maxLength: 7,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "route_distance_km",
                table: "audit_documents",
                type: "numeric(10,2)",
                precision: 10,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "total_co2e_kg",
                table: "audit_documents",
                type: "numeric(15,4)",
                precision: 15,
                scale: 4,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "total_dead_freight_co2e_kg",
                table: "audit_documents",
                type: "numeric(15,4)",
                precision: 15,
                scale: 4,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "total_disposal_co2e_kg",
                table: "audit_documents",
                type: "numeric(15,4)",
                precision: 15,
                scale: 4,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "total_embedded_food_co2e_kg",
                table: "audit_documents",
                type: "numeric(15,4)",
                precision: 15,
                scale: 4,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "total_financial_loss_brl",
                table: "audit_documents",
                type: "numeric(15,2)",
                precision: 15,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "total_returned_weight_kg",
                table: "audit_documents",
                type: "numeric(15,4)",
                precision: 15,
                scale: 4,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.CreateTable(
                name: "emission_factors",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    ncm_prefix = table.Column<string>(type: "character varying(8)", maxLength: 8, nullable: false),
                    category_name = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    production_co2e_per_kg = table.Column<decimal>(type: "numeric(10,4)", precision: 10, scale: 4, nullable: false),
                    requires_refrigeration = table.Column<bool>(type: "boolean", nullable: false),
                    landfill_co2e_per_kg = table.Column<decimal>(type: "numeric(10,4)", precision: 10, scale: 4, nullable: false),
                    composting_co2e_per_kg = table.Column<decimal>(type: "numeric(10,4)", precision: 10, scale: 4, nullable: false),
                    average_weight_per_box_kg = table.Column<decimal>(type: "numeric(10,3)", precision: 10, scale: 3, nullable: true),
                    source_reference = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_emission_factors", x => x.id);
                });

            migrationBuilder.CreateIndex(
                name: "ix_emission_factors_ncm_prefix",
                table: "emission_factors",
                column: "ncm_prefix",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "emission_factors");

            migrationBuilder.DropColumn(
                name: "emission_category_name",
                table: "audit_items");

            migrationBuilder.DropColumn(
                name: "requires_refrigeration",
                table: "audit_items");

            migrationBuilder.DropColumn(
                name: "destination_mun_code",
                table: "audit_documents");

            migrationBuilder.DropColumn(
                name: "loss_reason_category",
                table: "audit_documents");

            migrationBuilder.DropColumn(
                name: "loss_reason_summary",
                table: "audit_documents");

            migrationBuilder.DropColumn(
                name: "origin_mun_code",
                table: "audit_documents");

            migrationBuilder.DropColumn(
                name: "route_distance_km",
                table: "audit_documents");

            migrationBuilder.DropColumn(
                name: "total_co2e_kg",
                table: "audit_documents");

            migrationBuilder.DropColumn(
                name: "total_dead_freight_co2e_kg",
                table: "audit_documents");

            migrationBuilder.DropColumn(
                name: "total_disposal_co2e_kg",
                table: "audit_documents");

            migrationBuilder.DropColumn(
                name: "total_embedded_food_co2e_kg",
                table: "audit_documents");

            migrationBuilder.DropColumn(
                name: "total_financial_loss_brl",
                table: "audit_documents");

            migrationBuilder.DropColumn(
                name: "total_returned_weight_kg",
                table: "audit_documents");

            migrationBuilder.AlterColumn<string>(
                name: "cfop",
                table: "audit_items",
                type: "text",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "character varying(4)",
                oldMaxLength: 4,
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "access_key",
                table: "audit_documents",
                type: "text",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(44)",
                oldMaxLength: 44);
        }
    }
}
