using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace CarbonEngine.Core
{
    public interface IFiscalDocumentParser
    {
        void Parse(byte[] xmlBytes);
    }
}
