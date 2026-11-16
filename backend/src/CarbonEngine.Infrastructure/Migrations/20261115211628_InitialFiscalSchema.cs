using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarbonEngine.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class InitialFiscalSchema : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "fiscal_documents",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    document_type = table.Column<int>(type: "integer", nullable: false),
                    access_key = table.Column<string>(type: "character varying(44)", maxLength: 44, nullable: false),
                    issued_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    issuer_cnpj = table.Column<string>(type: "character varying(14)", maxLength: 14, nullable: false),
                    status = table.Column<int>(type: "integer", nullable: false),
                    processing_message = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    error_message = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: true),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_fiscal_documents", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "cte_57",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    dh_emi = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    tp_c_te = table.Column<int>(type: "integer", nullable: false),
                    tp_serv = table.Column<int>(type: "integer", nullable: false),
                    toma = table.Column<int>(type: "integer", nullable: true),
                    emit_doc = table.Column<string>(type: "character varying(14)", maxLength: 14, nullable: false),
                    rem_doc = table.Column<string>(type: "character varying(14)", maxLength: 14, nullable: false),
                    dest_doc = table.Column<string>(type: "character varying(14)", maxLength: 14, nullable: false),
                    c_mun_ini = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                    uf_ini = table.Column<string>(type: "character varying(2)", maxLength: 2, nullable: false),
                    c_mun_fim = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                    uf_fim = table.Column<string>(type: "character varying(2)", maxLength: 2, nullable: false),
                    pro_pred = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    v_carga = table.Column<decimal>(type: "numeric(15,2)", precision: 15, scale: 2, nullable: false),
                    q_carga_kg = table.Column<decimal>(type: "numeric(15,4)", precision: 15, scale: 4, nullable: false),
                    vt_prest = table.Column<decimal>(type: "numeric(15,2)", precision: 15, scale: 2, nullable: false),
                    modal = table.Column<int>(type: "integer", nullable: false),
                    chaves_n_fe = table.Column<List<string>>(type: "text[]", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_cte_57", x => x.id);
                    table.ForeignKey(
                        name: "fk_cte_57_fiscal_documents_id",
                        column: x => x.id,
                        principalTable: "fiscal_documents",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "failed_fiscal_documents",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_failed_fiscal_documents", x => x.id);
                    table.ForeignKey(
                        name: "fk_failed_fiscal_documents_fiscal_documents_id",
                        column: x => x.id,
                        principalTable: "fiscal_documents",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "nfe_55",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    nat_op = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    nnf = table.Column<long>(type: "bigint", nullable: false),
                    dh_emi = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    dh_sai_ent = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    emit_cnpj_cpf = table.Column<string>(type: "character varying(14)", maxLength: 14, nullable: true),
                    emit_x_nome = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: true),
                    emit_c_mun = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: true),
                    emit_x_mun = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: true),
                    emit_uf = table.Column<string>(type: "character varying(2)", maxLength: 2, nullable: true),
                    emit_cep = table.Column<string>(type: "character varying(8)", maxLength: 8, nullable: true),
                    emit_x_pais = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: true),
                    dest_cnpj_cpf = table.Column<string>(type: "character varying(14)", maxLength: 14, nullable: true),
                    dest_x_nome = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: true),
                    dest_c_mun = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: true),
                    dest_x_mun = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: true),
                    dest_uf = table.Column<string>(type: "character varying(2)", maxLength: 2, nullable: true),
                    dest_cep = table.Column<string>(type: "character varying(8)", maxLength: 8, nullable: true),
                    dest_x_pais = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: true),
                    mod_frete = table.Column<int>(type: "integer", nullable: false),
                    fin_n_fe = table.Column<int>(type: "integer", nullable: false),
                    inf_cpl = table.Column<string>(type: "text", nullable: false),
                    inf_ad_fisco = table.Column<string>(type: "text", nullable: false),
                    c_stat = table.Column<int>(type: "integer", nullable: false),
                    chaves_n_fe_referenciadas = table.Column<List<string>>(type: "text[]", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_nfe_55", x => x.id);
                    table.ForeignKey(
                        name: "fk_nfe_55_fiscal_documents_id",
                        column: x => x.id,
                        principalTable: "fiscal_documents",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_nfe_55_nfe_55_id",
                        column: x => x.id,
                        principalTable: "fiscal_documents",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "nfe_55_itens",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    nfe55id = table.Column<Guid>(type: "uuid", nullable: false),
                    c_prod = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: false),
                    ncm = table.Column<string>(type: "character varying(8)", maxLength: 8, nullable: false),
                    x_prod = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    cfop = table.Column<int>(type: "integer", nullable: false),
                    u_com = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false),
                    q_com = table.Column<decimal>(type: "numeric(15,4)", precision: 15, scale: 4, nullable: false),
                    v_prod = table.Column<decimal>(type: "numeric(15,2)", precision: 15, scale: 2, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_nfe_55_itens", x => x.id);
                    table.ForeignKey(
                        name: "fk_nfe_55_itens_nfe_55_nfe55id",
                        column: x => x.nfe55id,
                        principalTable: "nfe_55",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "nfe_55_volumes",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    nfe55id = table.Column<Guid>(type: "uuid", nullable: false),
                    q_vol = table.Column<int>(type: "integer", nullable: true),
                    esp = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: true),
                    peso_l = table.Column<decimal>(type: "numeric(15,3)", precision: 15, scale: 3, nullable: true),
                    peso_b = table.Column<decimal>(type: "numeric(15,3)", precision: 15, scale: 3, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_nfe_55_volumes", x => x.id);
                    table.ForeignKey(
                        name: "fk_nfe_55_volumes_nfe_55_nfe55id",
                        column: x => x.nfe55id,
                        principalTable: "nfe_55",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_cte_57_chaves_n_fe",
                table: "cte_57",
                column: "chaves_n_fe")
                .Annotation("Npgsql:IndexMethod", "gin");

            migrationBuilder.CreateIndex(
                name: "ix_fiscal_documents_access_key",
                table: "fiscal_documents",
                column: "access_key");

            migrationBuilder.CreateIndex(
                name: "ix_fiscal_documents_issuer_cnpj_issued_at",
                table: "fiscal_documents",
                columns: new[] { "issuer_cnpj", "issued_at" });

            migrationBuilder.CreateIndex(
                name: "ix_nfe_55_itens_ncm",
                table: "nfe_55_itens",
                column: "ncm");

            migrationBuilder.CreateIndex(
                name: "ix_nfe_55_itens_nfe55id",
                table: "nfe_55_itens",
                column: "nfe55id");

            migrationBuilder.CreateIndex(
                name: "ix_nfe_55_volumes_nfe55id",
                table: "nfe_55_volumes",
                column: "nfe55id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "cte_57");

            migrationBuilder.DropTable(
                name: "failed_fiscal_documents");

            migrationBuilder.DropTable(
                name: "nfe_55_itens");

            migrationBuilder.DropTable(
                name: "nfe_55_volumes");

            migrationBuilder.DropTable(
                name: "nfe_55");

            migrationBuilder.DropTable(
                name: "fiscal_documents");
        }
    }
}
