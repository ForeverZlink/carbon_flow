using CarbonEngine.Infrastructure.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CarbonEngine.Infrastructure.Configurations;

public class FiscalDocumentConfiguration : IEntityTypeConfiguration<FiscalDocumentEntity>
{
    public void Configure(EntityTypeBuilder<FiscalDocumentEntity> builder)
    {
        builder.ToTable("fiscal_documents");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.AccessKey).HasMaxLength(44);
        builder.Property(x => x.IssuerCnpj).HasMaxLength(14);
        builder.Property(x => x.ProcessingMessage).HasMaxLength(500);
        builder.Property(x => x.ErrorMessage).HasMaxLength(2000);
        builder.Property(x => x.CalculationEngineVersion).HasMaxLength(20);
        builder.Property(x => x.CalculationError).HasMaxLength(2000);
        builder.Property(x => x.DocumentModel);
        // Garante 1 registro ativo por chave de acesso válida
        builder.HasIndex(x => x.AccessKey)
               .IsUnique()
               .HasFilter("\"status\" = 1 AND \"is_deactivated\" = false");

        // Índice parcial para buscar rapidamente os documentos pendentes de cálculo
        builder.HasIndex(x => x.CalculationStatus)
               .HasFilter("\"status\" = 1 AND \"is_deactivated\" = false AND \"calculation_status\" = 0");

        builder.HasIndex(x => new { x.IssuerCnpj, x.IssuedAt });

        // Ignora registros desativados por padrão
        builder.HasQueryFilter(x => !x.IsDeactivated);
    }
}

public class FailedFiscalDocumentConfiguration : IEntityTypeConfiguration<FailedFiscalDocumentEntity>
{
    public void Configure(EntityTypeBuilder<FailedFiscalDocumentEntity> builder)
    {
        builder.ToTable("failed_fiscal_documents");
    }
}

public class Nfe55Configuration : IEntityTypeConfiguration<Nfe55Entity>
{
    public void Configure(EntityTypeBuilder<Nfe55Entity> builder)
    {
        builder.ToTable("nfe_55");

        builder.Property(x => x.NatOp).HasMaxLength(120);
        builder.Property(x => x.ChavesNFeReferenciadas).HasColumnType("text[]");

        builder.OwnsOne(x => x.Emit, emit =>
        {
            emit.Property(p => p.CnpjCpf).HasColumnName("emit_cnpj_cpf").HasMaxLength(14);
            emit.Property(p => p.XNome).HasColumnName("emit_x_nome").HasMaxLength(120);
            emit.Property(p => p.CMun).HasColumnName("emit_c_mun").HasMaxLength(7);
            emit.Property(p => p.XMun).HasColumnName("emit_x_mun").HasMaxLength(60);
            emit.Property(p => p.UF).HasColumnName("emit_uf").HasMaxLength(2);
            emit.Property(p => p.CEP).HasColumnName("emit_cep").HasMaxLength(8);
            emit.Property(p => p.XPais).HasColumnName("emit_x_pais").HasMaxLength(60);
        });

        builder.OwnsOne(x => x.Dest, dest =>
        {
            dest.Property(p => p.CnpjCpf).HasColumnName("dest_cnpj_cpf").HasMaxLength(14);
            dest.Property(p => p.XNome).HasColumnName("dest_x_nome").HasMaxLength(120);
            dest.Property(p => p.CMun).HasColumnName("dest_c_mun").HasMaxLength(7);
            dest.Property(p => p.XMun).HasColumnName("dest_x_mun").HasMaxLength(60);
            dest.Property(p => p.UF).HasColumnName("dest_uf").HasMaxLength(2);
            dest.Property(p => p.CEP).HasColumnName("dest_cep").HasMaxLength(8);
            dest.Property(p => p.XPais).HasColumnName("dest_x_pais").HasMaxLength(60);
        });

        builder.HasMany(x => x.Volumes)
               .WithOne(v => v.Nfe55)
               .HasForeignKey(v => v.Nfe55Id)
               .OnDelete(DeleteBehavior.Cascade);

        builder.HasMany(x => x.Itens)
               .WithOne(i => i.Nfe55)
               .HasForeignKey(i => i.Nfe55Id)
               .OnDelete(DeleteBehavior.Cascade);
    }
}

public class NfeVolConfiguration : IEntityTypeConfiguration<NfeVolEntity>
{
    public void Configure(EntityTypeBuilder<NfeVolEntity> builder)
    {
        builder.ToTable("nfe_55_volumes");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.Esp).HasMaxLength(60);
        builder.Property(x => x.PesoL).HasPrecision(15, 3);
        builder.Property(x => x.PesoB).HasPrecision(15, 3);

        builder.HasQueryFilter(x => !x.Nfe55.IsDeactivated);
    }
}

public class NfeItemConfiguration : IEntityTypeConfiguration<NfeItemEntity>
{
    public void Configure(EntityTypeBuilder<NfeItemEntity> builder)
    {
        builder.ToTable("nfe_55_itens");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.CProd).HasMaxLength(60);
        builder.Property(x => x.NCM).HasMaxLength(8);
        builder.Property(x => x.XProd).HasMaxLength(120);
        builder.Property(x => x.UCom).HasMaxLength(10);
        builder.Property(x => x.QCom).HasPrecision(15, 4);
        builder.Property(x => x.VProd).HasPrecision(15, 2);
        builder.Property(x => x.CEAN).HasMaxLength(120);
        builder.HasIndex(x => x.NCM);

        builder.HasQueryFilter(x => !x.Nfe55.IsDeactivated);
    }
}

public class Cte57Configuration : IEntityTypeConfiguration<Cte57Entity>
{
    public void Configure(EntityTypeBuilder<Cte57Entity> builder)
    {
        builder.ToTable("cte_57");

        builder.Property(x => x.EmitDoc).HasMaxLength(14);
        builder.Property(x => x.RemDoc).HasMaxLength(14);
        builder.Property(x => x.DestDoc).HasMaxLength(14);

        builder.Property(x => x.CMunIni).HasMaxLength(7);
        builder.Property(x => x.UfIni).HasMaxLength(2);
        builder.Property(x => x.CMunFim).HasMaxLength(7);
        builder.Property(x => x.UfFim).HasMaxLength(2);

        builder.Property(x => x.ProPred).HasMaxLength(120);
        builder.Property(x => x.VCarga).HasPrecision(15, 2);
        builder.Property(x => x.QCargaKg).HasPrecision(15, 4);
        builder.Property(x => x.VTPrest).HasPrecision(15, 2);

        builder.Property(x => x.ChavesNFe).HasColumnType("text[]");
        builder.HasIndex(x => x.ChavesNFe).HasMethod("gin");
    }
    public class AuditConfiguration : IEntityTypeConfiguration<AuditEntity>
    {
        public void Configure(EntityTypeBuilder<AuditEntity> builder)
        {
            builder.ToTable("audit_documents");
            builder.HasKey(x => x.Id);

  
            builder.Property(x => x.DocumentModel);
            builder.Property(x => x.DocumentType);
            builder.Property(x => x.Active).HasDefaultValue(true);

            builder.Property(x => x.FiscalObjectRefKeys)
                   .HasColumnType("text[]");

            // Garante 1 registro ativo por chave de acesso
            builder.HasIndex(x => x.IdGuidBlockAudit);

            builder.HasIndex(x => new { x.IdGuidBlockAudit, x.AccessKey })
                   .IsUnique()
                   .HasFilter("\"active\" = true");


            // Índice GIN para buscar rapidamente por chaves referenciadas no array
            builder.HasIndex(x => x.FiscalObjectRefKeys)
                   .HasMethod("gin");

            // Ignora registros inativos por padrão (mesmo padrão do IsDeactivated)
            builder.HasQueryFilter(x => x.Active);
        }
    }
}