using CarbonEngine.Api.Services;
using CarbonEngine.Infrastructure.Entities;
using CarbonEngine.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace CarbonEngine.Api.Infrastructure;

/// <summary>
/// Garante no startup que as tabelas auxiliares (secondary_receivers e system_settings)
/// existam no PostgreSQL e estejam populadas com cobertura multi-estado (SP, RJ, PR, MG),
/// evitando erros caso uma migration manual ainda não tenha sido executada.
/// </summary>
public static class DatabaseBootstrapExtensions
{
    public static async Task EnsureAuxiliaryTablesAndSeedsAsync(this WebApplication app)
    {
        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<CarbonDbContext>();
        var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("DatabaseBootstrap");

        try
        {
            // Aplica migrations pendentes do EF Core automaticamente no startup (permite subir via Docker sem precisar do dotnet-ef)
            await db.Database.MigrateAsync();

            await db.Database.ExecuteSqlRawAsync("""
                CREATE TABLE IF NOT EXISTS secondary_receivers (
                    id uuid PRIMARY KEY,
                    nome varchar(160) NOT NULL,
                    tipo varchar(30) NOT NULL,
                    lat double precision NOT NULL,
                    lng double precision NOT NULL,
                    regiao_doca varchar(80) NOT NULL,
                    ibge_code varchar(7) NULL,
                    endereco varchar(240) NOT NULL,
                    contato_telefone varchar(40) NULL,
                    capacidade_recebimento_kg numeric(12,2) NOT NULL DEFAULT 2000,
                    active boolean NOT NULL DEFAULT true,
                    created_at_utc timestamp with time zone NOT NULL DEFAULT now()
                );

                CREATE TABLE IF NOT EXISTS system_settings (
                    key varchar(40) PRIMARY KEY,
                    urban_speed_kmh numeric(6,2) NOT NULL DEFAULT 38.0,
                    gwp_version varchar(80) NOT NULL DEFAULT 'IPCC AR6 (GWP-100: CH4 = 27.9)',
                    gwp_fonte varchar(160) NOT NULL DEFAULT 'IPCC AR6 WG1 Table 7.15',
                    score_critica integer NOT NULL DEFAULT 40,
                    score_alta integer NOT NULL DEFAULT 20,
                    score_media integer NOT NULL DEFAULT 8,
                    score_baixa integer NOT NULL DEFAULT 3,
                    discount_recovery_pct numeric(5,2) NOT NULL DEFAULT 72,
                    composting_ch4_abatement_pct numeric(5,2) NOT NULL DEFAULT 85,
                    updated_at_utc timestamp with time zone NOT NULL DEFAULT now()
                );

                ALTER TABLE nfe_55_itens
                    ADD COLUMN IF NOT EXISTS v_desc numeric(15,2) NOT NULL DEFAULT 0,
                    ADD COLUMN IF NOT EXISTS v_frete numeric(15,2) NOT NULL DEFAULT 0,
                    ADD COLUMN IF NOT EXISTS v_seg numeric(15,2) NOT NULL DEFAULT 0,
                    ADD COLUMN IF NOT EXISTS v_outro numeric(15,2) NOT NULL DEFAULT 0,
                    ADD COLUMN IF NOT EXISTS v_ipi numeric(15,2) NOT NULL DEFAULT 0,
                    ADD COLUMN IF NOT EXISTS v_icms_st numeric(15,2) NOT NULL DEFAULT 0,
                    ADD COLUMN IF NOT EXISTS ref_nfe_key varchar(44) NULL,
                    ADD COLUMN IF NOT EXISTS ref_nfe_item integer NULL;

                CREATE TABLE IF NOT EXISTS dock_checkins (
                    id uuid PRIMARY KEY,
                    audit_id uuid NOT NULL,
                    block_audit_id uuid NOT NULL,
                    return_nfe_access_key varchar(44) NULL,
                    physical_status varchar(40) NOT NULL,
                    scale_weight_kg numeric(15,3) NOT NULL DEFAULT 0,
                    measured_temp_c numeric(6,2) NOT NULL DEFAULT 8.0,
                    sanitary_condition varchar(40) NOT NULL DEFAULT 'HUMAN_CONSUMPTION',
                    vehicle_plate varchar(16) NULL,
                    romaneio_number varchar(40) NULL,
                    inspector_name varchar(100) NOT NULL DEFAULT 'Conferência Portaria/Doca',
                    notes varchar(500) NULL,
                    checked_in_at_utc timestamp with time zone NOT NULL DEFAULT now()
                );

                CREATE INDEX IF NOT EXISTS ix_dock_checkins_block_audit_id ON dock_checkins (block_audit_id);
                """);

            if (!await db.SystemSettings.AnyAsync())
            {
                db.SystemSettings.Add(new SystemSettingEntity
                {
                    Key = "DEFAULT",
                    UrbanSpeedKmh = 38.0m,
                    GwpVersion = "IPCC AR6 (GWP-100: CH4 = 27.9)",
                    GwpFonte = "IPCC AR6 WG1 Table 7.15",
                    ScoreCritica = 40,
                    ScoreAlta = 20,
                    ScoreMedia = 8,
                    ScoreBaixa = 3,
                    DiscountRecoveryPct = 72m,
                    CompostingCh4AbatementPct = 85m,
                    UpdatedAtUtc = DateTime.UtcNow
                });
                await db.SaveChangesAsync();
            }

            var existingReceiverIds = (await db.SecondaryReceivers
                .AsNoTracking()
                .Select(r => r.Id)
                .ToListAsync())
                .ToHashSet();

            var missingReceivers = GetInitialReceivers()
                .Where(r => !existingReceiverIds.Contains(r.Id))
                .ToList();

            if (missingReceivers.Count > 0)
            {
                db.SecondaryReceivers.AddRange(missingReceivers);
                await db.SaveChangesAsync();
                logger.LogInformation(
                    "Seed complementar de secondary_receivers aplicado ({Count} receptores adicionados).",
                    missingReceivers.Count);
            }

            // Sincroniza metadados e telefones sintéticos anonimizados (padrão LGPD 0000-00XX) nos registros de seed determinístico
            var seedReceiversById = GetInitialReceivers().ToDictionary(r => r.Id);
            var seedReceiverIds = seedReceiversById.Keys.ToList();
            var trackedSeedReceivers = await db.SecondaryReceivers
                .Where(r => seedReceiverIds.Contains(r.Id))
                .ToListAsync();
            var updatedSeedRows = false;
            foreach (var existingReceiver in trackedSeedReceivers)
            {
                if (seedReceiversById.TryGetValue(existingReceiver.Id, out var canonicalSeed) &&
                    (!string.Equals(existingReceiver.ContatoTelefone, canonicalSeed.ContatoTelefone, StringComparison.Ordinal) ||
                     !string.Equals(existingReceiver.RegiaoDoca, canonicalSeed.RegiaoDoca, StringComparison.Ordinal) ||
                     !string.Equals(existingReceiver.Nome, canonicalSeed.Nome, StringComparison.Ordinal)))
                {
                    existingReceiver.Nome = canonicalSeed.Nome;
                    existingReceiver.Tipo = canonicalSeed.Tipo;
                    existingReceiver.Lat = canonicalSeed.Lat;
                    existingReceiver.Lng = canonicalSeed.Lng;
                    existingReceiver.RegiaoDoca = canonicalSeed.RegiaoDoca;
                    existingReceiver.IbgeCode = canonicalSeed.IbgeCode;
                    existingReceiver.Endereco = canonicalSeed.Endereco;
                    existingReceiver.ContatoTelefone = canonicalSeed.ContatoTelefone;
                    updatedSeedRows = true;
                }
            }
            if (updatedSeedRows)
            {
                await db.SaveChangesAsync();
            }

            // Migração automática de recálculo quando o motor de normalização e soma cumulativa entre blocos avança de versão,
            // reparando imediatamente notas já importadas no banco (ex: devoluções parciais multi-item e referências cruzadas) em ordem cronológica sem exigir clique manual!
            const string CurrentAuditFormulaVersion = "v2.3-cumulative-fix";
            await db.Database.ExecuteSqlRawAsync("""
                ALTER TABLE system_settings
                    ADD COLUMN IF NOT EXISTS audit_formula_version varchar(40) NULL;
                """);

            var appliedVersion = await db.Database
                .SqlQueryRaw<string>("SELECT COALESCE(audit_formula_version, '') AS \"Value\" FROM system_settings WHERE key = 'DEFAULT' LIMIT 1")
                .FirstOrDefaultAsync();

            if (!string.Equals(appliedVersion, CurrentAuditFormulaVersion, StringComparison.Ordinal))
            {
                var activeAuditRows = await db.AuditEntities
                    .AsNoTracking()
                    .Where(a => a.Active)
                    .Select(a => new { a.IdGuidBlockAudit, a.AccessKey, a.DateInserted })
                    .ToListAsync();

                var returnKeys = activeAuditRows.Select(x => x.AccessKey).Distinct().ToList();
                var returnDhEmiByKey = returnKeys.Count == 0
                    ? new Dictionary<string, DateTimeOffset>(StringComparer.Ordinal)
                    : await db.Nfes55
                        .AsNoTracking()
                        .Where(n => returnKeys.Contains(n.AccessKey) && n.FinNFe == 4)
                        .GroupBy(n => n.AccessKey)
                        .Select(g => new { AccessKey = g.Key, DhEmi = g.Min(x => x.DhEmi) })
                        .ToDictionaryAsync(x => x.AccessKey, x => x.DhEmi, StringComparer.Ordinal);

                var activeBlockIds = activeAuditRows
                    .GroupBy(a => a.IdGuidBlockAudit)
                    .OrderBy(g => g
                        .Where(x => returnDhEmiByKey.ContainsKey(x.AccessKey))
                        .Select(x => returnDhEmiByKey[x.AccessKey])
                        .DefaultIfEmpty(DateTimeOffset.MaxValue)
                        .Min())
                    .ThenBy(g => g.Min(x => x.DateInserted))
                    .Select(g => g.Key)
                    .ToList();

                if (activeBlockIds.Count > 0)
                {
                    var processor = scope.ServiceProvider.GetRequiredService<ReturnAuditProcessor>();
                    foreach (var blockId in activeBlockIds)
                    {
                        await processor.ProcessBlockAsync(blockId);
                    }
                    logger.LogInformation(
                        "Recálculo automático de migração ({Version}) concluído para {Count} bloco(s) existentes.",
                        CurrentAuditFormulaVersion,
                        activeBlockIds.Count);
                }

                await db.Database.ExecuteSqlRawAsync(
                    "UPDATE system_settings SET audit_formula_version = {0} WHERE key = 'DEFAULT'",
                    CurrentAuditFormulaVersion);
            }
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Não foi possível executar bootstrap auxiliar das tabelas no startup.");
        }
    }

    private static List<SecondaryReceiverEntity> GetInitialReceivers() =>
    [
        // São Paulo / Campinas (SP) — telefones sintéticos (padrão LGPD 0000-00XX)
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000001"), Nome = "CEASA Campinas — Entreposto Secundário FLV", Tipo = "ATACAREJO", Lat = -22.8428, Lng = -47.1058, RegiaoDoca = "Campinas - SP", IbgeCode = "3509502", Endereco = "Rod. Dom Pedro I, km 140,5 - Campinas/SP", ContatoTelefone = "(19) 0000-0001", CapacidadeRecebimentoKg = 4500m },
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000002"), Nome = "Atacarejo BomPreço Sumaré (Venda Rápida)", Tipo = "ATACAREJO", Lat = -22.8219, Lng = -47.1668, RegiaoDoca = "Campinas - SP", IbgeCode = "3552403", Endereco = "Av. Rebouças, 1890 - Sumaré/SP", ContatoTelefone = "(19) 0000-0002", CapacidadeRecebimentoKg = 2800m },
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000003"), Nome = "Mesa Brasil SESC Campinas", Tipo = "BANCO_ALIMENTOS", Lat = -22.9056, Lng = -47.0608, RegiaoDoca = "Campinas - SP", IbgeCode = "3509502", Endereco = "Rua Dom José I, 270 - Bonfim, Campinas/SP", ContatoTelefone = "(19) 0000-0003", CapacidadeRecebimentoKg = 2200m },
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000004"), Nome = "BioCiclo Compostagem Paulínia", Tipo = "COMPOSTAGEM", Lat = -22.7611, Lng = -47.1542, RegiaoDoca = "Campinas - SP", IbgeCode = "3536505", Endereco = "Estrada Municipal PLN-339 - Paulínia/SP", ContatoTelefone = "(19) 0000-0004", CapacidadeRecebimentoKg = 10000m },
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000005"), Nome = "CEAGESP São Paulo — Banco de Alimentos", Tipo = "BANCO_ALIMENTOS", Lat = -23.5364, Lng = -46.7367, RegiaoDoca = "São Paulo - SP", IbgeCode = "3550308", Endereco = "Av. Dr. Gastão Vidigal, 1946 - Vila Leopoldina, SP", ContatoTelefone = "(11) 0000-0005", CapacidadeRecebimentoKg = 6000m },
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000006"), Nome = "Cozinha Central Sabor & Saúde (SP)", Tipo = "COZINHA", Lat = -23.5505, Lng = -46.6333, RegiaoDoca = "São Paulo - SP", IbgeCode = "3550308", Endereco = "Av. do Estado, 4200 - São Paulo/SP", ContatoTelefone = "(11) 0000-0006", CapacidadeRecebimentoKg = 1800m },

        // Minas Gerais — Região Metropolitana BH / Contagem (MG)
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000007"), Nome = "CEASAMinas Contagem — Entreposto Central MG", Tipo = "ATACAREJO", Lat = -19.8858, Lng = -44.0419, RegiaoDoca = "Contagem - MG", IbgeCode = "3118601", Endereco = "BR-040, km 688 - Kennedy, Contagem/MG", ContatoTelefone = "(31) 0000-0007", CapacidadeRecebimentoKg = 6500m },
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000008"), Nome = "Mesa Brasil SESC Minas — Unidade Contagem", Tipo = "BANCO_ALIMENTOS", Lat = -19.9320, Lng = -44.0536, RegiaoDoca = "Contagem - MG", IbgeCode = "3118601", Endereco = "Rua Padre José Maria Deman, 805 - Contagem/MG", ContatoTelefone = "(31) 0000-0008", CapacidadeRecebimentoKg = 3200m },
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000009"), Nome = "Central de Reprocessamento Industrial Contagem", Tipo = "COZINHA", Lat = -19.9512, Lng = -44.0984, RegiaoDoca = "Contagem - MG", IbgeCode = "3118601", Endereco = "Av. Cardeal Eugênio Pacelli, 2200 - Contagem/MG", ContatoTelefone = "(31) 0000-0009", CapacidadeRecebimentoKg = 2400m },
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000010"), Nome = "EcoMinas Valorização & Compostagem Orgânica", Tipo = "COMPOSTAGEM", Lat = -19.8740, Lng = -44.0710, RegiaoDoca = "Contagem - MG", IbgeCode = "3118601", Endereco = "Via Expressa de Contagem, km 14 - MG", ContatoTelefone = "(31) 0000-0010", CapacidadeRecebimentoKg = 9000m },

        // Rio de Janeiro Capital / Niterói (RJ)
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000015"), Nome = "CEASA-RJ Grande Rio — Pavilhão Irajá", Tipo = "ATACAREJO", Lat = -22.8261, Lng = -43.3372, RegiaoDoca = "Rio de Janeiro - RJ", IbgeCode = "3304557", Endereco = "Av. Brasil, 19001 - Irajá, Rio de Janeiro/RJ", ContatoTelefone = "(21) 0000-0015", CapacidadeRecebimentoKg = 7500m },
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000016"), Nome = "Mesa Brasil SESC Rio — Unidade Ramos", Tipo = "BANCO_ALIMENTOS", Lat = -22.8492, Lng = -43.2564, RegiaoDoca = "Rio de Janeiro - RJ", IbgeCode = "3304557", Endereco = "Rua Barreiros, 181 - Ramos, Rio de Janeiro/RJ", ContatoTelefone = "(21) 0000-0016", CapacidadeRecebimentoKg = 4500m },
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000017"), Nome = "Cozinha Industrial Carioca — Jacarepaguá", Tipo = "COZINHA", Lat = -22.9486, Lng = -43.3591, RegiaoDoca = "Rio de Janeiro - RJ", IbgeCode = "3304557", Endereco = "Estr. dos Bandeirantes, 4800 - Rio de Janeiro/RJ", ContatoTelefone = "(21) 0000-0017", CapacidadeRecebimentoKg = 2600m },
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000018"), Nome = "Banco de Alimentos Herbert de Souza — Niterói", Tipo = "BANCO_ALIMENTOS", Lat = -22.8858, Lng = -43.1153, RegiaoDoca = "Niterói - RJ", IbgeCode = "3303302", Endereco = "Rua Barão do Amazonas, 318 - Centro, Niterói/RJ", ContatoTelefone = "(21) 0000-0018", CapacidadeRecebimentoKg = 3000m },
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000019"), Nome = "Ecoparque Caju — Compostagem Orgânica COMLURB", Tipo = "COMPOSTAGEM", Lat = -22.8803, Lng = -43.2219, RegiaoDoca = "Rio de Janeiro - RJ", IbgeCode = "3304557", Endereco = "Rua Carlos Seidl, 1180 - Caju, Rio de Janeiro/RJ", ContatoTelefone = "(21) 0000-0019", CapacidadeRecebimentoKg = 12000m },

        // Paraná / Curitiba / São José dos Pinhais (PR)
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000011"), Nome = "CEASA Paraná — Unidade Curitiba / SJP", Tipo = "ATACAREJO", Lat = -25.5522, Lng = -49.2611, RegiaoDoca = "São José dos Pinhais - PR", IbgeCode = "4125506", Endereco = "BR-116, km 111 - Tatuquara / SJP - PR", ContatoTelefone = "(41) 0000-0011", CapacidadeRecebimentoKg = 5000m },
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000012"), Nome = "Banco de Alimentos Mesa Brasil SESC PR", Tipo = "BANCO_ALIMENTOS", Lat = -25.5349, Lng = -49.2064, RegiaoDoca = "São José dos Pinhais - PR", IbgeCode = "4125506", Endereco = "Av. Rui Barbosa, 5800 - São José dos Pinhais/PR", ContatoTelefone = "(41) 0000-0012", CapacidadeRecebimentoKg = 2500m },
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000013"), Nome = "Cozinha Industrial Araucária Sul", Tipo = "COZINHA", Lat = -25.5280, Lng = -49.1950, RegiaoDoca = "São José dos Pinhais - PR", IbgeCode = "4125506", Endereco = "Rua Joinville, 2900 - SJP/PR", ContatoTelefone = "(41) 0000-0013", CapacidadeRecebimentoKg = 1500m },

        // Minas Gerais / Pouso Alegre (MG)
        new() { Id = Guid.Parse("33333333-3333-3333-3333-000000000014"), Nome = "CEASA Sul de Minas — Pouso Alegre", Tipo = "ATACAREJO", Lat = -22.2300, Lng = -45.9364, RegiaoDoca = "Pouso Alegre - MG", IbgeCode = "3152501", Endereco = "Rod. Fernão Dias, km 854 - Pouso Alegre/MG", ContatoTelefone = "(35) 0000-0014", CapacidadeRecebimentoKg = 3800m },
    ];
}

