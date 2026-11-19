using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarbonEngine.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddNewColumns : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "calculated_at",
                table: "fiscal_documents",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "calculation_engine_version",
                table: "fiscal_documents",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "calculation_error",
                table: "fiscal_documents",
                type: "character varying(2000)",
                maxLength: 2000,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "calculation_status",
                table: "fiscal_documents",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "document_model",
                table: "fiscal_documents",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateIndex(
                name: "ix_fiscal_documents_calculation_status",
                table: "fiscal_documents",
                column: "calculation_status",
                filter: "\"status\" = 1 AND \"is_deactivated\" = false AND \"calculation_status\" = 0");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_fiscal_documents_calculation_status",
                table: "fiscal_documents");

            migrationBuilder.DropColumn(
                name: "calculated_at",
                table: "fiscal_documents");

            migrationBuilder.DropColumn(
                name: "calculation_engine_version",
                table: "fiscal_documents");

            migrationBuilder.DropColumn(
                name: "calculation_error",
                table: "fiscal_documents");

            migrationBuilder.DropColumn(
                name: "calculation_status",
                table: "fiscal_documents");

            migrationBuilder.DropColumn(
                name: "document_model",
                table: "fiscal_documents");
        }
    }
}
