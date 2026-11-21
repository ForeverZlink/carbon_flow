using CarbonEngine.Infrastructure.Entities;
using CarbonEngine.Infrastructure.Repositories;

namespace CarbonEngine.Intelligence;

public class AnalisysRelationshipFromFiscalDocuments
{
    private IAuditRepository _auditRepository {  get; set; }
    private IFiscalDocumentRepository _fiscalDocumentRepository { get; set; }
    public AnalisysRelationshipFromFiscalDocuments(
        IAuditRepository auditRepository,
        IFiscalDocumentRepository fiscalDocumentRepository
    )
    {
        _fiscalDocumentRepository = fiscalDocumentRepository;
        _auditRepository = auditRepository;

    }

}
