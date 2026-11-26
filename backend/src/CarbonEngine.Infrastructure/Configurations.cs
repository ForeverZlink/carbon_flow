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
        builder.Property(x => x.VDesc).HasPrecision(15, 2).HasDefaultValue(0m);
        builder.Property(x => x.VFrete).HasPrecision(15, 2).HasDefaultValue(0m);
        builder.Property(x => x.VSeg).HasPrecision(15, 2).HasDefaultValue(0m);
        builder.Property(x => x.VOutro).HasPrecision(15, 2).HasDefaultValue(0m);
        builder.Property(x => x.VIpi).HasPrecision(15, 2).HasDefaultValue(0m);
        builder.Property(x => x.VIcmsSt).HasPrecision(15, 2).HasDefaultValue(0m);
        builder.Property(x => x.CEAN).HasMaxLength(120);
        builder.Property(x => x.RefNfeKey).HasMaxLength(44);
        builder.Property(x => x.RefNfeItem);
        builder.HasIndex(x => x.NCM);
        builder.Property(x => x.NItem);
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
}

public class AuditConfiguration : IEntityTypeConfiguration<AuditEntity>
{
    public void Configure(EntityTypeBuilder<AuditEntity> builder)
    {
        builder.ToTable("audit_documents");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.AccessKey).HasMaxLength(44).IsRequired();
        builder.Property(x => x.DocumentModel);
        builder.Property(x => x.DocumentType);
        builder.Property(x => x.Active).HasDefaultValue(true);

        builder.Property(x => x.FiscalObjectRefKeys)
               .HasColumnType("text[]");

        builder.Property(x => x.ProcessingStatus);

        // Rota e Totais Físicos/Financeiros Consolidados
        builder.Property(x => x.OriginMunCode).HasMaxLength(7);
        builder.Property(x => x.DestinationMunCode).HasMaxLength(7);
        builder.Property(x => x.RouteDistanceKm).HasPrecision(10, 2);
        builder.Property(x => x.TotalReturnedWeightKg).HasPrecision(15, 4);
        builder.Property(x => x.TotalFinancialLossBrl).HasPrecision(15, 2);

        // Emissões Consolidadas de Escopo 3 (kg CO2e)
        builder.Property(x => x.TotalEmbeddedFoodCo2eKg).HasPrecision(15, 4);
        builder.Property(x => x.TotalDeadFreightCo2eKg).HasPrecision(15, 4);
        builder.Property(x => x.TotalDisposalCo2eKg).HasPrecision(15, 4);
        builder.Property(x => x.TotalCo2eKg).HasPrecision(15, 4);

        // Causa Raiz (extraída do InfCpl)
        builder.Property(x => x.LossReasonCategory).HasMaxLength(60);
        builder.Property(x => x.LossReasonSummary).HasMaxLength(500);

        // Garante 1 registro ativo por chave de acesso dentro do bloco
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

public class AuditItemConfiguration : IEntityTypeConfiguration<AuditItemEntity>
{
    public void Configure(EntityTypeBuilder<AuditItemEntity> builder)
    {
        builder.ToTable("audit_items");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).ValueGeneratedNever(); 

        builder.Property(x => x.Ncm).HasMaxLength(8).IsRequired();
        builder.Property(x => x.CFOP).HasMaxLength(4);
        builder.Property(x => x.Ean).HasMaxLength(120);
        builder.Property(x => x.ProductDescription).HasMaxLength(255).IsRequired();
        builder.Property(x => x.EmissionCategoryName).HasMaxLength(120).IsRequired();
        builder.Property(x => x.SoldUnit).HasMaxLength(10).IsRequired();
        builder.Property(x => x.ReturnedUnit).HasMaxLength(10).IsRequired();

        // Precisão decimal alinhada com o restante do seu banco
        builder.Property(x => x.SoldQuantity).HasPrecision(15, 4);
        builder.Property(x => x.ReturnedQuantity).HasPrecision(15, 4);
        builder.Property(x => x.SoldWeightKg).HasPrecision(15, 4);
        builder.Property(x => x.ReturnedWeightKg).HasPrecision(15, 4);
        builder.Property(x => x.PhysicalLossPercent).HasPrecision(8, 2);

        builder.Property(x => x.SoldUnitPrice).HasPrecision(15, 4);
        builder.Property(x => x.ReturnedUnitPrice).HasPrecision(15, 4);
        builder.Property(x => x.UnitPriceDifference).HasPrecision(15, 4);
        builder.Property(x => x.SoldTotalValue).HasPrecision(15, 2);
        builder.Property(x => x.ReturnedTotalValue).HasPrecision(15, 2);

        builder.Property(x => x.EmbeddedFoodCo2eKg).HasPrecision(15, 4);
        builder.Property(x => x.DeadFreightCo2eKg).HasPrecision(15, 4);
        builder.Property(x => x.DisposalCo2eKg).HasPrecision(15, 4);

        builder.Ignore(x => x.TotalCo2eKg);

        builder.Property(x => x.MatchStrategy).HasConversion<int>();
        builder.Property(x => x.DiscrepancyFlags).HasConversion<int>();
        builder.Property(x => x.DisposalDestination).HasConversion<int>();

        // Relacionamentos
        builder.HasOne(x => x.Audit)
               .WithMany(a => a.Items)
               .HasForeignKey(x => x.AuditId)
               .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(x => x.OriginalSaleItem)
               .WithMany()
               .HasForeignKey(x => x.OriginalSaleItemId)
               .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.ReturnItem)
               .WithMany()
               .HasForeignKey(x => x.ReturnItemId)
               .OnDelete(DeleteBehavior.Restrict);

        // Índices para busca rápida por auditoria, item original (devoluções parciais) e NCM
        builder.HasIndex(x => x.AuditId);
        builder.HasIndex(x => x.OriginalSaleItemId);
        builder.HasIndex(x => x.Ncm);

        // Mantém consistência com o HasQueryFilter da AuditEntity (Active)
        builder.HasQueryFilter(x => x.Audit.Active);
    }
}

public class EmissionFactorConfiguration : IEntityTypeConfiguration<EmissionFactorEntity>
{
    public void Configure(EntityTypeBuilder<EmissionFactorEntity> builder)
    {
        builder.ToTable("emission_factors");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.NcmPrefix).HasMaxLength(8).IsRequired();
        builder.Property(x => x.CategoryName).HasMaxLength(120).IsRequired();
        builder.Property(x => x.SourceReference).HasMaxLength(200).IsRequired();

        builder.Property(x => x.ProductionCo2ePerKg).HasPrecision(10, 4);
        builder.Property(x => x.LandfillCo2ePerKg).HasPrecision(10, 4);
        builder.Property(x => x.CompostingCo2ePerKg).HasPrecision(10, 4);
        builder.Property(x => x.AverageWeightPerBoxKg).HasPrecision(10, 3);

        builder.HasIndex(x => x.NcmPrefix).IsUnique();
    }
}
public class TransportEmissionFactorConfiguration : IEntityTypeConfiguration<TransportEmissionFactorEntity>
{
    public void Configure(EntityTypeBuilder<TransportEmissionFactorEntity> builder)
    {
        builder.ToTable("transport_emission_factors");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.Code).HasMaxLength(40).IsRequired();
        builder.Property(x => x.Description).HasMaxLength(150).IsRequired();
        builder.Property(x => x.Co2ePerTonKm).HasPrecision(10, 4);
        builder.Property(x => x.SourceReference).HasMaxLength(200).IsRequired();
        builder.Property(x => x.Active).HasDefaultValue(true);

        builder.HasIndex(x => x.Code).IsUnique();
        builder.HasQueryFilter(x => x.Active);

        builder.HasData(
            new TransportEmissionFactorEntity
            {
                Id = Guid.Parse("11111111-1111-1111-1111-111111111101"),
                Code = "DRY_TRUCK",
                Description = "Caminhão Baú Seco (Diesel)",
                Co2ePerTonKm = 0.13m,
                SourceReference = "GHG Protocol Brasil",
                Active = true
            },
            new TransportEmissionFactorEntity
            {
                Id = Guid.Parse("11111111-1111-1111-1111-111111111102"),
                Code = "REFRIGERATED_TRUCK",
                Description = "Caminhão Refrigerado (Diesel + Fluido)",
                Co2ePerTonKm = 0.21m,
                SourceReference = "GHG Protocol Brasil",
                Active = true
            }
        );
    }
}

public class AuditStopWordConfiguration : IEntityTypeConfiguration<AuditStopWordEntity>
{
    public void Configure(EntityTypeBuilder<AuditStopWordEntity> builder)
    {
        builder.ToTable("audit_stop_words");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.Word).HasMaxLength(50).IsRequired();
        builder.Property(x => x.Active).HasDefaultValue(true);

        builder.HasIndex(x => x.Word).IsUnique();
        builder.HasQueryFilter(x => x.Active);

        string[] initialWords =
        [
            "CX", "CAIXA", "KG", "UN", "UND", "FD", "FARDO", "SC", "SACO",
            "PCT", "PACOTE", "DE", "DA", "DO", "COM", "TIPO", "EXTRA", "ESP", "ESPECIAL"
        ];

        builder.HasData(initialWords.Select((word, index) => new AuditStopWordEntity
        {
            Id = Guid.Parse($"22222222-2222-2222-2222-{(index + 1):D12}"),
            Word = word,
            Active = true
        }));
    }
}
public class RouteDistanceCacheConfiguration : IEntityTypeConfiguration<RouteDistanceCacheEntity>
{
    public void Configure(EntityTypeBuilder<RouteDistanceCacheEntity> builder)
    {
        builder.ToTable("route_distance_cache");

        builder.HasKey(x => new
        {
            x.OriginCep,
            x.OriginIbgeCode,
            x.DestinationCep,
            x.DestinationIbgeCode
        });

        builder.Property(x => x.OriginCep).HasColumnName("origin_cep").HasMaxLength(8).IsRequired();
        builder.Property(x => x.OriginIbgeCode).HasColumnName("origin_ibge_code").HasMaxLength(7).IsRequired();
        builder.Property(x => x.DestinationCep).HasColumnName("destination_cep").HasMaxLength(8).IsRequired();
        builder.Property(x => x.DestinationIbgeCode).HasColumnName("destination_ibge_code").HasMaxLength(7).IsRequired();

        builder.Property(x => x.OriginLat).HasColumnName("origin_lat").IsRequired();
        builder.Property(x => x.OriginLon).HasColumnName("origin_lon").IsRequired();
        builder.Property(x => x.DestinationLat).HasColumnName("destination_lat").IsRequired();
        builder.Property(x => x.DestinationLon).HasColumnName("destination_lon").IsRequired();

        builder.Property(x => x.DistanceKm).HasColumnName("distance_km").HasPrecision(10, 2).IsRequired();
        builder.Property(x => x.Source).HasColumnName("source").HasMaxLength(20).IsRequired();
        builder.Property(x => x.CreatedAt).HasColumnName("created_at").IsRequired();
    }
}

public class SecondaryReceiverConfiguration : IEntityTypeConfiguration<SecondaryReceiverEntity>
{
    public void Configure(EntityTypeBuilder<SecondaryReceiverEntity> builder)
    {
        builder.ToTable("secondary_receivers");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.Nome).HasMaxLength(160).IsRequired();
        builder.Property(x => x.Tipo).HasMaxLength(30).IsRequired();
        builder.Property(x => x.RegiaoDoca).HasMaxLength(80).IsRequired();
        builder.Property(x => x.IbgeCode).HasMaxLength(7);
        builder.Property(x => x.Endereco).HasMaxLength(240).IsRequired();
        builder.Property(x => x.ContatoTelefone).HasMaxLength(40);
        builder.Property(x => x.CapacidadeRecebimentoKg).HasPrecision(12, 2);
    }
}

public class SystemSettingConfiguration : IEntityTypeConfiguration<SystemSettingEntity>
{
    public void Configure(EntityTypeBuilder<SystemSettingEntity> builder)
    {
        builder.ToTable("system_settings");
        builder.HasKey(x => x.Key);

        builder.Property(x => x.Key).HasMaxLength(40).IsRequired();
        builder.Property(x => x.UrbanSpeedKmh).HasPrecision(6, 2);
        builder.Property(x => x.GwpVersion).HasMaxLength(80).IsRequired();
        builder.Property(x => x.GwpFonte).HasMaxLength(160).IsRequired();
        builder.Property(x => x.DiscountRecoveryPct).HasPrecision(5, 2);
        builder.Property(x => x.CompostingCh4AbatementPct).HasPrecision(5, 2);
    }
}

public class DockCheckinConfiguration : IEntityTypeConfiguration<DockCheckinEntity>
{
    public void Configure(EntityTypeBuilder<DockCheckinEntity> builder)
    {
        builder.ToTable("dock_checkins");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.ReturnNfeAccessKey).HasMaxLength(44);
        builder.Property(x => x.PhysicalStatus).HasMaxLength(40).IsRequired();
        builder.Property(x => x.ScaleWeightKg).HasPrecision(15, 3);
        builder.Property(x => x.MeasuredTempC).HasPrecision(6, 2);
        builder.Property(x => x.SanitaryCondition).HasMaxLength(40).IsRequired();
        builder.Property(x => x.VehiclePlate).HasMaxLength(16);
        builder.Property(x => x.RomaneioNumber).HasMaxLength(40);
        builder.Property(x => x.InspectorName).HasMaxLength(100).IsRequired();
        builder.Property(x => x.Notes).HasMaxLength(500);

        builder.HasIndex(x => x.BlockAuditId);
    }
}