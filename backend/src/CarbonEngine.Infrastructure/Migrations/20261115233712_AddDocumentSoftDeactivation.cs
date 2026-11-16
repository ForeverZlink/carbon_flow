using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarbonEngine.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddDocumentSoftDeactivation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_fiscal_documents_access_key",
                table: "fiscal_documents");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "deactivated_at",
                table: "fiscal_documents",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "is_deactivated",
                table: "fiscal_documents",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateIndex(
                name: "ix_fiscal_documents_access_key",
                table: "fiscal_documents",
                column: "access_key",
                unique: true,
                filter: "\"status\" = 1 AND \"is_deactivated\" = false");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_fiscal_documents_access_key",
                table: "fiscal_documents");

            migrationBuilder.DropColumn(
                name: "deactivated_at",
                table: "fiscal_documents");

            migrationBuilder.DropColumn(
                name: "is_deactivated",
                table: "fiscal_documents");

            migrationBuilder.CreateIndex(
                name: "ix_fiscal_documents_access_key",
                table: "fiscal_documents",
                column: "access_key");
        }
    }
}
