using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarbonEngine.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddNewColumnInAudit : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "pk_audit_documents",
                table: "audit_documents");

            migrationBuilder.DropIndex(
                name: "ix_audit_documents_access_key",
                table: "audit_documents");

            migrationBuilder.AlterColumn<string>(
                name: "access_key",
                table: "audit_documents",
                type: "text",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(44)",
                oldMaxLength: 44);

            migrationBuilder.AddColumn<Guid>(
                name: "id",
                table: "audit_documents",
                type: "uuid",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddPrimaryKey(
                name: "pk_audit_documents",
                table: "audit_documents",
                column: "id");

            migrationBuilder.CreateIndex(
                name: "ix_audit_documents_id_guid_block_audit",
                table: "audit_documents",
                column: "id_guid_block_audit");

            migrationBuilder.CreateIndex(
                name: "ix_audit_documents_id_guid_block_audit_access_key",
                table: "audit_documents",
                columns: new[] { "id_guid_block_audit", "access_key" },
                unique: true,
                filter: "\"active\" = true");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "pk_audit_documents",
                table: "audit_documents");

            migrationBuilder.DropIndex(
                name: "ix_audit_documents_id_guid_block_audit",
                table: "audit_documents");

            migrationBuilder.DropIndex(
                name: "ix_audit_documents_id_guid_block_audit_access_key",
                table: "audit_documents");

            migrationBuilder.DropColumn(
                name: "id",
                table: "audit_documents");

            migrationBuilder.AlterColumn<string>(
                name: "access_key",
                table: "audit_documents",
                type: "character varying(44)",
                maxLength: 44,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "text");

            migrationBuilder.AddPrimaryKey(
                name: "pk_audit_documents",
                table: "audit_documents",
                column: "id_guid_block_audit");

            migrationBuilder.CreateIndex(
                name: "ix_audit_documents_access_key",
                table: "audit_documents",
                column: "access_key",
                unique: true,
                filter: "\"active\" = true");
        }
    }
}
