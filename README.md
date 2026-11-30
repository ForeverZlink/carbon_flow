# CarbonFlow

> **Transformando notas fiscais obrigatórias (NF-e 55 e CT-e 57) em inteligência financeira, operacional e climática para estancar perdas de alimentos perecíveis (FLV) no Brasil.**

![.NET 9](https://img.shields.io/badge/.NET-9.0-512BD4?style=flat-square&logo=dotnet)
![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![GHG Protocol](https://img.shields.io/badge/GHG%20Protocol-Escopos%201%20%26%203-10B981?style=flat-square)

---

## O Problema

No Brasil, entre **30% e 40% das frutas, legumes e verduras (FLV)** se perdem entre a distribuição e a gôndola. Na ponta do distribuidor de hortifrúti, esse desperdício gera uma **sangria dupla**:

1. **Prejuízo financeiro silencioso:** devoluções fiscais (`finNFe = 4`) com preço unitário divergente do faturado, devoluções fracionadas que somadas ultrapassam 100% do lote vendido e devoluções sem entrada física real na doca.
2. **Impacto climático evitável:** caminhões refrigerados rodando vazios ou retornando com carga recusada (**frete morto**) e toneladas de alimento perfeito indo para **aterro sanitário** (gerando metano, com potencial de aquecimento global $27{,}9\times$ maior que o $\text{CO}_2$).

---

## A Solução

Em vez de exigir sensores caros em cada caminhão, o **CarbonFlow** usa um "sensor" que toda empresa brasileira já emite por lei: **os arquivos XML de NF-e (venda e devolução) e CT-e (frete)**.

Com um único upload em `.ZIP`, a plataforma:

- **Cruza automaticamente a cadeia documental:** liga a NF-e de venda original às NF-es de devolução (incluindo vínculo item a item via `<DFeReferenciado>` — NT 2025.002) e aos CT-es de frete de retorno.
- **Filtra direto as divergências (`Só Divergentes` / `Glosa R$`):** aplica 12 regras de integridade (R01–R12), normaliza unidades (`UN × KG × CX`), soma devoluções parciais em ordem cronológica e gera **Minutas de Contestação Comercial em 1 clique**.
- **Salva o alimento antes de estragar:** calcula a janela de vida útil restante com base na temperatura real da carga na doca ($Q_{10} = 2$), traça o raio alcançável no **Mapa de Resgate** (com todos os 5.570 municípios do IBGE + faixas de CEP offline) e conecta a carga a **atacarejos, cozinhas industriais ou bancos de alimentos (Lei 14.016/2020)**.
- **Mensura carbono com rigor metodológico:** separa **Escopo 1** (frota própria) e **Escopo 3** (Cat. 4/9 frete contratado e Cat. 5/12 descarte), mantendo a produção embutida (**Cat. 1**) em separado para evitar dupla contagem, e calcula o **delta líquido evitado** (aterro baseline menos frete do desvio).

---

## Estrutura do Repositório

O projeto é organizado de forma limpa em 4 pastas principais:

| Pasta | O que contém | Para que serve |
| :--- | :--- | :--- |
| **`frontend/`** | Aplicação principal em React + TypeScript + Tailwind + Leaflet | O painel completo de operação: Visão Geral (KPIs + Calculadora de ROI), Importação de XMLs, Conferência de Devoluções (Grafo Interativo + Tabela R01–R12 + Check-in de Doca + Minuta de Glosa), Mapa de Resgate e Configurações. **Funciona tanto conectado à API real quanto em Modo Demo (sem banco de dados).** |
| **`backend/`** | Web API em .NET 9, motor fiscal, motor de auditoria/carbono e testes `xUnit` | Processa uploads `.ZIP` em fila assíncrona, faz o parse de NF-e 55 e CT-e 57, executa o cruzamento cumulativo de itens, calcula rotas/emissões e persiste tudo no PostgreSQL com notificações em tempo real (SignalR / SSE). |
| **`front-end-pitch/`** | Landing page interativa de apresentação (React + Vite) | Página visual voltada para storytelling e pitch: explica o problema, a causa ambiental e traz um simulador interativo de impacto (árvores, refeições e viagens evitadas). |
| **`demo_data/`** | `Lote_Ouro_Demo_Hackathon.zip` | Pacote pronto com **9 XMLs 100% sintéticos** (com chaves válidas em Módulo 11) cobrindo cenários reais: preço divergente (R06), devolução fracionada 60% + 60% = 120% (R04), desconto comercial proporcional sem falso positivo e frota própria (Escopo 1). |

---

## Arquitetura Simplificada

```mermaid
flowchart LR
    A["Upload .ZIP<br/>(NF-e Venda, Devolução e CT-e)"] --> B["API .NET 9<br/>Fila Assíncrona + Parser XML"]
    B --> C["Motor de Auditoria & Carbono<br/>Regras R01-R12 + IBGE/CEP + GHG"]
    C --> D[("PostgreSQL<br/>Blocos, Itens e Rotas")]
    D --> E["Painel React (frontend/)<br/>Grafo, Glosas e Mapa Q10=2"]
    B -. "Progresso ao vivo<br/>(SignalR / SSE)" .-> E
```

- **Camadas do Back-end (`backend/src/`):**
  - `CarbonEngine.Core` — Enums, contratos, fila em memória e segurança (validação estrutural de chave SEFAZ e assinatura HMAC-SHA256).
  - `CarbonEngine.Fiscal` — Leitura e extração de XMLs NF-e 55 (incluindo `<DFeReferenciado>`) e CT-e 57.
  - `CarbonEngine.Intelligence` — Cruzamento inteligente de itens, normalização de unidades (`UN/KG/CX`), catálogo offline dos 5.570 municípios do IBGE e cálculo de distâncias/emissões.
  - `CarbonEngine.Infrastructure` — Entidades EF Core, migrations PostgreSQL e repositórios.
  - `CarbonEngine.Api` — Endpoints REST (`/api/v1/*`), workers em background, Swagger e SignalR.

---

## Como Rodar Localmente (Automático em 1 Comando)

Criamos scripts prontos para que qualquer jurado consiga testar o projeto em segundos — seja **sem banco de dados (Modo Demo Rápido)** ou **completo com PostgreSQL + API .NET 9**.

### Opção 1 — Modo Demo Rápido (Mais fácil: apenas Node.js, sem banco)

Ideal para explorar toda a interface, gráficos, grafo fiscal, mapa de resgate, check-in de doca, minutas e landing page de pitch em menos de 1 minuto.

- **Windows (PowerShell):**
  ```powershell
  .\start-demo.ps1
  ```
- **macOS / Linux:**
  ```bash
  chmod +x start-demo.sh
  ./start-demo.sh
  ```

Isso instalará automaticamente as dependências (se ainda não estiverem instaladas) e abrirá:
- **Aplicação Principal:** `http://localhost:5173` *(na barra superior ou em **Configurações**, alterne para o modo **Mock / Demo** caso a API não esteja rodando)*
- **Página de Pitch:** `http://localhost:3000`

---

### Opção 2 — Modo Completo (API .NET 9 + PostgreSQL + Upload Real de XML)

Requer **Docker** (para subir o PostgreSQL automaticamente), **.NET 9 SDK** e **Node.js 20+**.

- **Windows (PowerShell):**
  ```powershell
  .\start-demo.ps1 -FullStack
  ```
- **macOS / Linux:**
  ```bash
  ./start-demo.sh --full
  ```

O script faz tudo sozinho:
1. Sobe o PostgreSQL 16 via `docker-compose.yml` (`localhost:5432`, banco `carbon_flow`).
2. Aplica automaticamente as migrations do banco de dados.
3. Inicia a **API .NET 9** em `http://localhost:5250` (Swagger em `http://localhost:5250/swagger`).
4. Inicia o **Front-end Principal** (`http://localhost:5173`) e a **Landing Page de Pitch** (`http://localhost:3000`).

<details>
<summary><strong>Prefere rodar manualmente passo a passo (sem script)? Clique aqui</strong></summary>

1. **Subir o PostgreSQL:**
   ```bash
   docker compose up -d
   ```
2. **Rodar a API .NET 9** *(as migrations EF Core e os seeds de receptores rodam automaticamente no startup)*:
   ```bash
   cd backend
   dotnet run --project src/CarbonEngine.Api
   ```
3. **Rodar o Front-end Principal:**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
4. **Rodar a Landing Page de Pitch (opcional):**
   ```bash
   cd front-end-pitch
   npm install
   npm run dev
   ```
</details>

---

## Roteiro Sugerido de Teste para os Jurados (3 Minutos)

Se você subiu no **Modo Completo**, siga estes 4 passos usando o arquivo pronto `demo_data/Lote_Ouro_Demo_Hackathon.zip`:

1. **Importar o lote:** acesse a aba **Importar XML**, arraste o arquivo `demo_data/Lote_Ouro_Demo_Hackathon.zip` e acompanhe o processamento em tempo real.
2. **Atacar as divergências:** vá para **Conferência de Devoluções** e clique em **`Só Divergentes`** ou **`Glosa R$`**:
   - Veja a NF `#90011` acusando **Preço Divergente (R06)** após converter caixas (`CX 15KG`) para `KG`.
   - Veja a NF `#90014` acusando **Acumulado > Vendido (R04)** (duas devoluções parciais de `60% + 60% = 120%`), enquanto a `#90012` (com desconto comercial proporcional e frota própria `modFrete = 3`) passa 100% **Conciliada** sem falso positivo.
3. **Agir na doca e gerar a contestação:** clique em **Check-in de Doca** para registrar peso/temperatura real da carga e clique em **Minuta de Glosa** para gerar a notificação comercial pronta em 1 clique.
4. **Salvar o alimento no mapa:** abra o **Mapa de Resgate de Cargas**, clique em uma loja, ajuste a temperatura do baú ($Q_{10} = 2$), escolha um **Banco de Alimentos / Atacarejo** dentro do raio alcançável e emita o **Termo da Lei 14.016/2020** com o cálculo do delta líquido de $\text{CO}_2\text{e}$ evitado.

---

## Testes Automatizados

```bash
# Back-end (.NET 9 / xUnit — validação de chaves SEFAZ, HMAC, DFeReferenciado, R04 cumulativo e simetria UN/KG)
dotnet test backend/tests/CarbonEngine.Tests/CarbonEngine.Tests.csproj -c Release

# Front-end (Vitest — adaptadores de API, HMAC Web Crypto e utilitários de domínio)
cd frontend && npm test
```

---

## Privacidade, Conformidade LGPD & Segurança (AppSec)

- **Dados 100% Sintéticos e Matematicamente Anonimizados (LGPD):**
  - Todos os **CNPJs** utilizados nos XMLs de demonstração (`demo_data/`), mocks e testes unitários foram gerados com dígito verificador **Módulo 11 intencionalmente inválido** — garantindo matematicamente **colisão zero** com empresas reais registradas na Receita Federal.
  - Telefones de contato utilizam a faixa fictícia `(DD) 0000-00XX` e placas veiculares de demonstração seguem o padrão sintético `DEM-0A01`.
  - Referências a entrepostos públicos e bancos de alimentos (ex.: CEASA, CEAGESP, SESC Mesa Brasil, COMLURB) possuem caráter **estritamente ilustrativo e acadêmico** para simulação logística no hackathon, sem representar vínculo comercial ou dados operacionais de terceiros.
- **Geolocalização Offline por Padrão (Zero Vazamento para Terceiros):**
  - O cálculo de distâncias e coordenadas opera **100% offline** via catálogo local do IBGE (5.570 municípios) e faixas de CEP (`Routing:EnableExternalOsrm=false` por padrão), evitando o envio automático de coordenadas logísticas para servidores externos. Caso habilitado opcionalmente, o worker aplica pseudonimização geográfica (arredondamento de precisão).
- **Defesas AppSec (OWASP) Ativas na API:**
  - **Proteção contra XXE / XML Bomb & Limites de Memória:** leitura de XMLs com `DtdProcessing.Prohibit`, `XmlResolver = null` e teto estrito de descompactação por lote.
  - **Integridade HMAC-SHA256 Estendida + Anti-Replay:** validação em tempo constante (`FixedTimeEquals`) cobrindo `/api/*` e `/hubs/*`, assinando `METHOD + PATH + QUERY_STRING + TIMESTAMP + X-Nonce + X-Content-Sha256` (hash SHA-256 do payload JSON) com bloqueio de replay de nonces em memória e tokens descartáveis (*one-time nonce*) para streams SSE.
  - **CORS Restritivo & Rate Limiting:** origens restritas a `Cors:AllowedOrigins` (e loopback em desenvolvimento), com suporte configurável a `ForwardedHeaders` (`Security:TrustForwardedHeaders`) para operação segura atrás de proxies reversos.
- **Credenciais de Desenvolvimento vs. Produção:**
  - Arquivos sensíveis locais (`.env*`, `appsettings.Development.json`, certificados `*.pfx/*.key`) são bloqueados no `.gitignore`.
  - Os valores padrão de `POSTGRES_CONNECTION` (`postgres/postgres`) e `Security:HmacSecret` existem **exclusivamente para execução local zero-config pelos avaliadores**. Em ambientes produtivos públicos, sobrescreva `ConnectionStrings__POSTGRES_CONNECTION`, `Security__HmacSecret`, `Cors__AllowLoopback=false` e utilize autenticação de identidade por sessão/usuário (OAuth2/OIDC + BFF/API Gateway) para não expor segredos simétricos no bundle cliente. Para testar rotas diretamente pelo Swagger local sem assinar cabeçalhos, inicie a API com `Security__HmacEnabled=false`.
