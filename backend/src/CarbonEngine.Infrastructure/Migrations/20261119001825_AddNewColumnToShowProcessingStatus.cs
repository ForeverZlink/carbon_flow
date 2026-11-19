using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarbonEngine.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddNewColumnToShowProcessingStatus : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "processing_status",
                table: "fiscal_documents",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateTable(
                name: "audit_documents",
                columns: table => new
                {
                    id_guid_block_audit = table.Column<Guid>(type: "uuid", nullable: false),
                    access_key = table.Column<string>(type: "character varying(44)", maxLength: 44, nullable: false),
                    document_model = table.Column<int>(type: "integer", nullable: false),
                    document_type = table.Column<int>(type: "integer", nullable: false),
                    date_inserted = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    date_updated = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    deactivated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    active = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    fiscal_object_ref_keys = table.Column<List<string>>(type: "text[]", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_audit_documents", x => x.id_guid_block_audit);
                });

            migrationBuilder.CreateIndex(
                name: "ix_audit_documents_access_key",
                table: "audit_documents",
                column: "access_key",
                unique: true,
                filter: "\"active\" = true");

            migrationBuilder.CreateIndex(
                name: "ix_audit_documents_fiscal_object_ref_keys",
                table: "audit_documents",
                column: "fiscal_object_ref_keys")
                .Annotation("Npgsql:IndexMethod", "gin");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "audit_documents");

            migrationBuilder.DropColumn(
                name: "processing_status",
                table: "fiscal_documents");
        }
    }
}
