using CarbonEngine.Core;
using CarbonEngine.Infrastructure.Entities;

namespace CarbonEngine.Infrastructure.Mappers;

public static class FiscalDocumentMapper
{
    public static FiscalDocumentEntity ToEntity(this ParsedFiscalDocument doc) => doc switch
    {
        ParsedNfe55 nfe => new Nfe55Entity
        {
            DocumentType = nfe.DocumentType,
            AccessKey = nfe.AccessKey,
            IssuedAt = nfe.IssuedAt,
            IssuerCnpj = nfe.IssuerCnpj,
            Status = nfe.Status,
            ProcessingMessage = nfe.ProcessingMessage,
            ErrorMessage = nfe.ErrorMessage,
            DocumentModel = doc.DocumentModel,
            CalculationStatus = CarbonCalculationStatus.Pending,
            ProcessingStatus = ProcessingStatus.Pending,
            NatOp = nfe.natOp,
            NNF = nfe.nNF,
            DhEmi = nfe.dhEmi,
            DhSaiEnt = nfe.dhSaiEnt,
            Emit = new NfeActorOwned
            {
                CnpjCpf = nfe.emit.CnpjCpf,
                XNome = nfe.emit.xNome,
                CMun = nfe.emit.cMun,
                XMun = nfe.emit.xMun,
                UF = nfe.emit.UF,
                CEP = nfe.emit.CEP,
                XPais = nfe.emit.xPais
            },
            Dest = nfe.dest is null ? null : new NfeActorOwned
            {
                CnpjCpf = nfe.dest.CnpjCpf,
                XNome = nfe.dest.xNome,
                CMun = nfe.dest.cMun,
                XMun = nfe.dest.xMun,
                UF = nfe.dest.UF,
                CEP = nfe.dest.CEP,
                XPais = nfe.dest.xPais
            },
            ModFrete = nfe.modFrete,
            FinNFe = nfe.finNFe,
            InfCpl = nfe.infCpl,
            InfAdFisco = nfe.infAdFisco,
            CStat = nfe.cStat,
            ChavesNFeReferenciadas = [.. nfe.ChavesNFeReferenciadas],
            Volumes = nfe.vol.Select(v => new NfeVolEntity
            {
                QVol = v.qVol,
                Esp = v.esp,
                PesoL = v.pesoL,
                PesoB = v.pesoB
            }).ToList(),
            Itens = nfe.prod.Select(p => new NfeItemEntity
            {
                CProd = p.cProd,
                NCM = p.NCM,
                XProd = p.xProd,
                CFOP = p.CFOP,
                UCom = p.uCom,
                QCom = p.qCom,
                VProd = p.vProd,
                VDesc = p.vDesc,
                VFrete = p.vFrete,
                VSeg = p.vSeg,
                VOutro = p.vOutro,
                VIpi = p.vIpi,
                VIcmsSt = p.vIcmsSt,
                CEAN = p.cEAN ?? string.Empty,
                NItem = p.det,
                RefNfeKey = p.refNfeKey,
                RefNfeItem = p.refNfeItem
            }).ToList()
        },

        ParsedCte57 cte => new Cte57Entity
        {
            DocumentType = cte.DocumentType,
            AccessKey = cte.AccessKey,
            IssuedAt = cte.IssuedAt,
            IssuerCnpj = cte.IssuerCnpj,
            Status = cte.Status,
            ProcessingMessage = cte.ProcessingMessage,
            ErrorMessage = cte.ErrorMessage,
            DocumentModel = doc.DocumentModel,
            CalculationStatus = CarbonCalculationStatus.Pending,
            ProcessingStatus = ProcessingStatus.Pending,
            DhEmi = cte.dhEmi,
            TpCTe = cte.tpCTe,
            TpServ = cte.tpServ,
            Toma = cte.Toma,
            EmitDoc = cte.emitDoc,
            RemDoc = cte.remDoc,
            DestDoc = cte.destDoc,
            CMunIni = cte.cMunIni,
            UfIni = cte.UfIni,
            CMunFim = cte.cMunFim,
            UfFim = cte.UfFim,
            ProPred = cte.proPred,
            VCarga = cte.vCarga,
            QCargaKg = cte.qCargaKg,
            VTPrest = cte.vTPrest,
            Modal = cte.modal,
            ChavesNFe = [.. cte.ChavesNFe]
        },

        FailedFiscalDocument failed => new FailedFiscalDocumentEntity
        {
            DocumentType = failed.DocumentType,
            AccessKey = failed.AccessKey,
            IssuedAt = failed.IssuedAt,
            IssuerCnpj = failed.IssuerCnpj,
            Status = failed.Status,
            ProcessingMessage = failed.ProcessingMessage,
            ErrorMessage = failed.ErrorMessage,
            CalculationStatus = CarbonCalculationStatus.Failed
        },

        _ => throw new NotSupportedException($"Tipo de documento não suportado para persistência: {doc.GetType().Name}")
    };
}