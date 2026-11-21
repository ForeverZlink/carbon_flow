using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarbonEngine.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddModelAuditItems : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "audit_items",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    audit_id = table.Column<Guid>(type: "uuid", nullable: false),
                    original_sale_item_id = table.Column<Guid>(type: "uuid", nullable: true),
                    return_item_id = table.Column<Guid>(type: "uuid", nullable: false),
                    ncm = table.Column<string>(type: "character varying(8)", maxLength: 8, nullable: false),
                    ean = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: true),
                    cfop = table.Column<string>(type: "text", nullable: true),
                    product_description = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    sold_quantity = table.Column<decimal>(type: "numeric(15,4)", precision: 15, scale: 4, nullable: false),
                    sold_unit = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false),
                    returned_quantity = table.Column<decimal>(type: "numeric(15,4)", precision: 15, scale: 4, nullable: false),
                    returned_unit = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false),
                    sold_weight_kg = table.Column<decimal>(type: "numeric(15,4)", precision: 15, scale: 4, nullable: false),
                    returned_weight_kg = table.Column<decimal>(type: "numeric(15,4)", precision: 15, scale: 4, nullable: false),
                    physical_loss_percent = table.Column<decimal>(type: "numeric(8,2)", precision: 8, scale: 2, nullable: false),
                    sold_unit_price = table.Column<decimal>(type: "numeric(15,4)", precision: 15, scale: 4, nullable: false),
                    returned_unit_price = table.Column<decimal>(type: "numeric(15,4)", precision: 15, scale: 4, nullable: false),
                    unit_price_difference = table.Column<decimal>(type: "numeric(15,4)", precision: 15, scale: 4, nullable: false),
                    sold_total_value = table.Column<decimal>(type: "numeric(15,2)", precision: 15, scale: 2, nullable: false),
                    returned_total_value = table.Column<decimal>(type: "numeric(15,2)", precision: 15, scale: 2, nullable: false),
                    match_strategy = table.Column<int>(type: "integer", nullable: false),
                    discrepancy_flags = table.Column<int>(type: "integer", nullable: false),
                    embedded_food_co2e_kg = table.Column<decimal>(type: "numeric(15,4)", precision: 15, scale: 4, nullable: false),
                    dead_freight_co2e_kg = table.Column<decimal>(type: "numeric(15,4)", precision: 15, scale: 4, nullable: false),
                    disposal_co2e_kg = table.Column<decimal>(type: "numeric(15,4)", precision: 15, scale: 4, nullable: false),
                    disposal_destination = table.Column<int>(type: "integer", nullable: false),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_audit_items", x => x.id);
                    table.ForeignKey(
                        name: "fk_audit_items_audit_entities_audit_id",
                        column: x => x.audit_id,
                        principalTable: "audit_documents",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_audit_items_nfe_itens_original_sale_item_id",
                        column: x => x.original_sale_item_id,
                        principalTable: "nfe_55_itens",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_audit_items_nfe_itens_return_item_id",
                        column: x => x.return_item_id,
                        principalTable: "nfe_55_itens",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_audit_items_audit_id",
                table: "audit_items",
                column: "audit_id");

            migrationBuilder.CreateIndex(
                name: "ix_audit_items_ncm",
                table: "audit_items",
                column: "ncm");

            migrationBuilder.CreateIndex(
                name: "ix_audit_items_original_sale_item_id",
                table: "audit_items",
                column: "original_sale_item_id");

            migrationBuilder.CreateIndex(
                name: "ix_audit_items_return_item_id",
                table: "audit_items",
                column: "return_item_id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "audit_items");
        }
    }
}
