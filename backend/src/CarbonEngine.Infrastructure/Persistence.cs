using CarbonEngine.Infrastructure.Entities;
using Microsoft.EntityFrameworkCore;

namespace CarbonEngine.Infrastructure.Persistence;

public class CarbonDbContext(DbContextOptions<CarbonDbContext> options) : DbContext(options)
{
    public DbSet<FiscalDocumentEntity> FiscalDocuments => Set<FiscalDocumentEntity>();
    public DbSet<FailedFiscalDocumentEntity> FailedFiscalDocuments => Set<FailedFiscalDocumentEntity>();
    public DbSet<Nfe55Entity> Nfes55 => Set<Nfe55Entity>();
    public DbSet<NfeVolEntity> NfeVolumes => Set<NfeVolEntity>();
    public DbSet<NfeItemEntity> NfeItens => Set<NfeItemEntity>();
    public DbSet<Cte57Entity> Ctes57 => Set<Cte57Entity>();

    public DbSet<AuditEntity> AuditEntities => Set<AuditEntity>();
    public DbSet<AuditItemEntity> AuditItems => Set<AuditItemEntity>();
    public DbSet<EmissionFactorEntity> EmissionFactors => Set<EmissionFactorEntity>();
    public DbSet<TransportEmissionFactorEntity> TransportEmissionFactors => Set<TransportEmissionFactorEntity>();
    public DbSet<AuditStopWordEntity> AuditStopWords => Set<AuditStopWordEntity>();
    public DbSet<RouteDistanceCacheEntity> RouteDistanceCache => Set<RouteDistanceCacheEntity>();
    public DbSet<SecondaryReceiverEntity> SecondaryReceivers => Set<SecondaryReceiverEntity>();
    public DbSet<SystemSettingEntity> SystemSettings => Set<SystemSettingEntity>();
    public DbSet<DockCheckinEntity> DockCheckins => Set<DockCheckinEntity>();
    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Aplica todas as configurações IEntityTypeConfiguration do assembly automaticamente
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(CarbonDbContext).Assembly);
    }
}