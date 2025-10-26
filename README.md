# Outlook Inbox Monitor (Graph Webhooks + Delta) com Pino Logger

Sistema completo para monitorar a inbox do Outlook usando Microsoft Graph Change Notifications (webhooks) com Delta Query para sincronização, implementado em Node.js + TypeScript com estratégia robusta de logging usando Pino.

## 🚀 Funcionalidades

- **Webhooks em tempo real**: Recebe notificações instantâneas de mudanças na inbox
- **Delta Query**: Sincronização eficiente de alterações usando Microsoft Graph Delta API
- **Multi-tenant**: Suporte a múltiplos usuários com MongoDB Atlas
- **Gerenciamento de pastas**: Seleção flexível de pastas para monitoramento
- **API REST**: Endpoints completos para gerenciamento de integrações
- **Logging robusto**: Sistema de logs estruturado com Pino, correlation IDs e redaction de dados sensíveis
- **Autenticação MSAL**: Integração com Microsoft Entra ID usando client credentials
- **Graceful shutdown**: Encerramento elegante com cleanup de recursos
- **Health checks**: Endpoints para monitoramento da aplicação
- **Docker ready**: Containerização completa com Dockerfile e docker-compose

## 📋 Pré-requisitos

1. **App registrado no Microsoft Entra ID (Azure AD)** com:
   - **Application Permissions** (se usar `AUTH_FLOW=application`): `Mail.Read` (Application)
   - **Delegated Permissions** (se usar `AUTH_FLOW=delegated`): `Mail.Read` (Delegated)
   - **Admin consent** concedido para as permissões necessárias
   - Client ID, Client Secret e Tenant ID
   - Redirect URI configurado: `{PUBLIC_BASE_URL}/auth/callback` (apenas para delegated flow)

2. **Endpoint HTTPS público** para `PUBLIC_BASE_URL` (pode usar ngrok para testes)

### 🔗 Monitorando Múltiplos Usuários

#### Opção 1: Multi-instâncias (Recomendado)
Execute uma instância para cada email:

```bash
# Instância 1
docker run -p 3000:3000 -e TARGET_USER=usuario1@empresa.com outlook-monitor

# Instância 2
docker run -p 3001:3000 -e TARGET_USER=usuario2@empresa.com outlook-monitor
```

#### Opção 2: Email de Outras Empresas
Para monitorar emails de outras organizações:

**Application Permissions:**
- O admin da outra empresa precisa dar consentimento ao seu app
- Configure no Azure Portal do tenant deles
- Use `TARGET_USER=email@outraempresa.com` na instância

**Delegated Permissions:**
- Cada usuário faz login e autoriza o app
- Funciona naturalmente cross-tenant

Consulte `env.example` para mais detalhes.

### 🔐 Automatizando/Simplificando o Consentimento Admin

**⚠️ IMPORTANTE:** Não é possível automatizar 100% o consentimento de admin via API. O Microsoft exige decisão manual por segurança.

#### Opção 1: Link de Consentimento Direto (Mais Simples)

Crie um link pré-configurado que o admin pode clicar:

```bash
https://login.microsoftonline.com/{TENANT_ID}/adminconsent?client_id={CLIENT_ID}&redirect_uri={PUBLIC_BASE_URL}/auth/admin-callback
```

Exemplo:
```
https://login.microsoftonline.com/12345678-abcd-1234-abcd-123456789012/adminconsent?client_id=87654321-dcba-4321-dcba-210987654321&redirect_uri=https://seu-app.com/auth/admin-callback
```

O admin:
1. Clica no link
2. Faz login
3. Vê as permissões solicitadas
4. Clica em "Aceitar"
5. É redirecionado para seu app

#### Opção 2: Portal de Administração

Crie uma página web simples em `/auth/consent` que:
1. Mostra as permissões necessárias
2. Explica o que o app faz
3. Fornece o link de consentimento
4. Após consentimento, redireciona para configuração

#### Opção 3: PowerShell (Para Testes)

Para ambientes de desenvolvimento/teste, você pode usar:

```powershell
# PowerShell (Azure AD Graph Module)
Connect-AzureAD -TenantId "seu-tenant-id"
Grant-AzureADApplicationPermission -ObjectId "client-id" -PrincipalId "admin-object-id" -ResourceId "microsoft-graph-resource-id" -Scope "Mail.Read"
```

**Limitado a:** Testes locais, não funciona para clientes externos.

#### Opção 4: Email Automatizado

Envie um email automático para o admin com:
- Link de consentimento
- Instruções claras
- QR code opcional
- Data de expiração

```typescript
// Exemplo de endpoint para gerar link
app.get('/auth/generate-consent-link', (req, res) => {
  const consentUrl = `https://login.microsoftonline.com/${cfg.TENANT_ID}/adminconsent?client_id=${cfg.CLIENT_ID}&redirect_uri=${cfg.PUBLIC_BASE_URL}/auth/admin-callback`;
  res.json({ consentUrl, instructions: "Send this link to the tenant admin" });
});
```

### 📝 Fluxo Recomendado de Onboarding

1. **Cliente acessa seu portal** → `/onboarding`
2. **Informa email da empresa** → `cliente@empresa.com`
3. **Sistema gera link personalizado** → Envia email para admin
4. **Admin clica no link** → Consente permissões
5. **Callback confirma consentimento** → Ativa monitoramento

```typescript
// Exemplo de endpoint de onboarding
app.post('/onboarding/request-access', async (req, res) => {
  const { tenantEmail, adminEmail } = req.body;
  
  // Gerar link de consentimento
  const consentUrl = generateConsentLink();
  
  // Enviar email para admin
  await sendEmail(adminEmail, {
    subject: 'Aprovação necessária para monitoramento de email',
    body: `Clique aqui para aprovar: ${consentUrl}`
  });
  
  res.json({ success: true, message: 'Email sent to admin' });
});
```

**⚠️ Não automatize o CLIQUE do admin - isso seria uma falha de segurança!**

## ��️ Configuração

### 1. Configurar variáveis de ambiente

```bash
cp env.example .env
```

Edite o arquivo `.env` com suas credenciais:

```env
# Porta HTTP
PORT=3000

# URL pública HTTPS do seu webhook (precisa ser acessível pela Microsoft)
PUBLIC_BASE_URL=https://your-domain.example.com

# Client credentials do App Registrado no Entra ID (Azure AD)
TENANT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
CLIENT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
CLIENT_SECRET=YOUR_CLIENT_SECRET

# Usuário a monitorar (UPN ou id)
TARGET_USER=seu.email@empresa.com

# Segurança do webhook
WEBHOOK_CLIENT_STATE=superSecretString

# Nível de log: trace|debug|info|warn|error|fatal
LOG_LEVEL=info

# Ativar pretty logs em dev (true/false)
LOG_PRETTY=true

# Tipo de fluxo de autenticação: delegated | application
# delegated: Requer login do usuário (Microsoft Account)
# application: Não requer login (usa apenas Application Permissions)
AUTH_FLOW=delegated

# Processamento: fila (false) ou imediato (true)
# true: Processa notificações assim que chegam (faster response)
# false: Enfileira e processa assincronamente (better for high volume)
PROCESS_IMMEDIATELY=false
```

### 2. Instalar dependências

```bash
npm install
```

## 🚀 Execução

### Desenvolvimento

#### Usando Delegated Permissions (requer login do usuário)

**Linux/Mac:**
```bash
npm run dev:delegated
# ou
AUTH_FLOW=delegated npm run dev
```

**Windows:**
```bash
set AUTH_FLOW=delegated && npm run dev
```

#### Usando Application Permissions (não requer login)

**Linux/Mac:**
```bash
npm run dev:application
# ou
AUTH_FLOW=application npm run dev
```

**Windows:**
```bash
set AUTH_FLOW=application && npm run dev
```

#### Modo padrão (usa AUTH_FLOW do .env)

```bash
npm run dev
```

> **Nota:** Configure `AUTH_FLOW` no arquivo `.env` para definir o fluxo padrão.
> Consulte [AUTH_FLOWS.md](./AUTH_FLOWS.md) para mais detalhes sobre os fluxos de autenticação.

### Produção

```bash
npm run build
npm start
```

### Docker

```bash
# Build e run
docker compose up --build
```

## 📊 Endpoints

### Autenticação e Status
- `GET /health` → Status da aplicação
- `GET /auth/flow` → Informa qual fluxo de autenticação está ativo
- `GET /auth/status` → Status da autenticação
- `GET /auth/login` → Inicia o login (apenas para delegated flow)
- `GET /auth/callback` → Callback OAuth (apenas para delegated flow)
- `GET /auth/admin-consent-link` → Gera link de consentimento admin
- `GET /auth/admin-callback` → Callback de consentimento admin

### API Multi-Tenant (se `MULTI_TENANT_MODE=true`)
- `POST /api/integrations` → Cria nova integração
- `GET /api/integrations/:id/folders` → Lista pastas disponíveis
- `POST /api/integrations/:id/activate` → Ativa monitoramento
- `POST /api/integrations/:id/deactivate` → Desativa monitoramento
- `GET /api/integrations/user/:userId` → Lista integrações do usuário
- `GET /api/integrations/:id/status` → Status da integração
- `DELETE /api/integrations/:id` → Remove integração

### Gerenciamento de Pastas (modo single-tenant)
- `GET /folders` → Lista todas as pastas disponíveis
- `GET /folders/well-known` → Lista pastas bem conhecidas (Inbox, Sent Items, etc.)
- `GET /folders/hierarchy` → Hierarquia de pastas formatada
- `GET /folders/search/:name` → Busca pasta por nome
- `GET /folders/:id/validate` → Valida se pasta pode ser monitorada
- `GET /folders/subscriptions/status` → Status das subscriptions por pasta

### Debug e Manutenção
- `POST /debug/delta-sync` → Força sincronização manual (debug)
- `GET /debug/list-subscriptions` → Lista todas as subscriptions (debug)
- `POST /debug/cleanup-subscriptions` → Remove todas as subscriptions (debug)
- `GET/POST /webhook` → Endpoint para webhooks da Microsoft

## 📝 Logs

### Estratégia de Logging

- **JSON estruturado** em produção, **pretty logs** em desenvolvimento
- **Correlation ID** (`x-request-id`) em toda requisição
- **Redaction automática** de dados sensíveis (tokens, secrets)
- **Contexto por módulo** (ex.: `module: "subscriptions"`)
- **Campos importantes**: `subId`, `messageId`, `deltaSync`, `jobId`

### Níveis de Log

- `info`: Fluxo normal (criação/renovação de subscription, processamento)
- `warn`/`error`: Falhas recuperáveis
- `fatal`: Erros críticos de startup

### Exemplo de Log

```json
{
  "level": 30,
  "time": "2024-01-15T10:30:00.000Z",
  "module": "subscriptions",
  "subId": "abc123",
  "exp": "2024-01-15T11:30:00.000Z",
  "msg": "Subscription renewed"
}
```

## 🔄 Fluxo de Funcionamento

1. **Startup**: Cria subscriptions no Microsoft Graph para as pastas configuradas
2. **Webhook**: Microsoft envia notificações para `/webhook`
3. **Processamento**: 
   - **Modo Fila** (`PROCESS_IMMEDIATELY=false`): Notificações são enfileiradas e processadas assincronamente
   - **Modo Imediato** (`PROCESS_IMMEDIATELY=true`): Notificações são processadas assim que chegam
4. **Delta Sync**: Sincronização periódica usando Delta Query
5. **Renovação**: Subscriptions são renovadas automaticamente a cada 45 minutos

## 📁 Monitoramento de Pastas

### Configuração Básica
```env
# Monitorar apenas Inbox (padrão)
MONITOR_FOLDERS=Inbox

# Monitorar múltiplas pastas
MONITOR_FOLDERS=Inbox,Sent Items,Drafts,Projetos
```

### Descobrir Pastas Disponíveis
```bash
# Listar todas as pastas
curl http://localhost:3000/folders/hierarchy

# Buscar pasta específica
curl http://localhost:3000/folders/search/Projetos
```

### Validar Pasta
```bash
# Verificar se pasta pode ser monitorada
curl http://localhost:3000/folders/{FOLDER_ID}/validate
```

**Consulte `FOLDER_MANAGEMENT.md` para guia completo.**

## 🏢 Modo Multi-Tenant

### Configuração
```env
# Ativar modo multi-tenant
MULTI_TENANT_MODE=true
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/
AUTH_FLOW=application
```

### Fluxo de Uso
```bash
# 1. Criar integração
curl -X POST http://localhost:3000/api/integrations \
  -H "Content-Type: application/json" \
  -d '{"userId": "user123", "email": "joao@empresa.com"}'

# 2. Listar pastas disponíveis
curl "http://localhost:3000/api/integrations/{integrationId}/folders?userId=user123"

# 3. Ativar monitoramento
curl -X POST http://localhost:3000/api/integrations/{integrationId}/activate \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user123",
    "selectedFolders": [
      {"folderId": "...", "folderName": "Inbox"}
    ]
  }'
```

### Características
- ✅ **Múltiplos usuários**: Cada usuário tem suas próprias integrações
- ✅ **Isolamento**: Dados separados por usuário no MongoDB
- ✅ **Escalável**: Suporta centenas de usuários
- ✅ **API REST**: Interface programática completa
- ✅ **Renovação automática**: Subscriptions renovadas automaticamente

**Consulte:**
- `STEP_BY_STEP_GUIDE.md` - Guia passo a passo com comandos curl
- `MULTI_TENANT_API.md` - Documentação completa da API
- `examples/` - Scripts prontos para uso

### 🎯 Modos de Processamento

#### Modo Fila (Recomendado para Alta Volume)
- **`PROCESS_IMMEDIATELY=false`**
- ✅ Melhor para altos volumes de notificações
- ✅ Controle de fluxo e rate limiting
- ✅ Melhor uso de recursos
- ⚠️ Ligeiro delay no processamento

#### Modo Imediato (Recomendado para Tempo Real)
- **`PROCESS_IMMEDIATELY=true`**
- ✅ Processamento instantâneo
- ✅ Melhor para alertas em tempo real
- ⚠️ Pode sobrecarregar em alto volume

## 🏗️ Arquitetura

```
src/
├─ server.ts          # Servidor principal com graceful shutdown
├─ app.ts             # Configuração Express com middlewares
├─ logger.ts          # Sistema de logging com Pino
├─ config.ts          # Configuração e validação com Zod
├─ msal.ts            # Autenticação Microsoft Entra ID
├─ graph.ts           # Cliente Microsoft Graph API
├─ subscriptions.ts   # Gerenciamento de subscriptions
├─ delta.ts           # Delta Query para sincronização
├─ webhook.ts         # Handler de webhooks
├─ jobs/
│  └─ processor.ts    # Processamento assíncrono de jobs
└─ types.ts           # Definições TypeScript
```

## 🔒 Segurança

- **Redaction automática** de tokens e secrets nos logs
- **Client State validation** para webhooks
- **Non-root user** no Docker
- **Graceful shutdown** com cleanup de recursos
- **Flexible authentication**: Suporte para ambos os fluxos (delegated e application permissions)

## 🐳 Docker

### Build

```bash
docker build -t outlook-monitor .
```

### Run

```bash
docker run -p 3000:3000 --env-file .env outlook-monitor
```

### Docker Compose

```bash
docker compose up --build
```

## 📈 Monitoramento

### Health Check

```bash
curl http://localhost:3000/health
```

### Debug Delta Sync

```bash
curl -X POST http://localhost:3000/debug/delta-sync
```

### List All Subscriptions

```bash
curl http://localhost:3000/debug/list-subscriptions
```

### Cleanup All Subscriptions

```bash
curl -X POST http://localhost:3000/debug/cleanup-subscriptions
```

## 🔧 Desenvolvimento

### Estrutura de Logs

```typescript
// Logger por módulo
const log = moduleLogger("subscriptions");

// Log com contexto
log.info({ subId: "abc123", exp: "2024-01-15T11:30:00.000Z" }, "Subscription renewed");
```

### Adicionando Novos Processadores

```typescript
// Em jobs/processor.ts
export function enqueue(resourcePath: string) {
  q.push(resourcePath);
  // Adicione sua lógica de processamento aqui
}
```

## 🚨 Troubleshooting

### Problemas Comuns

1. **Subscription não criada**: Verifique permissões e admin consent
2. **Webhook não recebido**: Confirme URL pública HTTPS
3. **Token expirado**: Verifique client credentials
4. **Logs não aparecem**: Verifique `LOG_LEVEL` e `LOG_PRETTY`
5. **"No user account found"**: Certifique-se de ter feito login em `/auth/login` se usar `AUTH_FLOW=delegated`
6. **Authentication failed**: Verifique se as permissões corretas estão configuradas no Entra ID
7. **MailboxInfoStale (503)**: Erro temporário do Exchange Online indicando reorganização da mailbox. O sistema tenta novamente até 5 vezes com backoff exponencial. Se persistir, a mensagem é ignorada e será recuperada pela Delta Sync.

#### Erro MailboxInfoStale

Este erro indica que a mailbox do usuário está sendo reorganizada no Exchange Online. É um erro temporário e não indica um problema com sua aplicação.

**O que acontece:**
- A aplicação tenta até **5 vezes** com backoff exponencial (1s, 2s, 4s, 8s, 16s)
- Se ainda falhar, a mensagem é **ignorada** e registrada como aviso
- A **Delta Sync** recupera essa mensagem automaticamente na próxima sincronização

**Você verá logs como:**
```
WARN: Retryable error, will retry - code: MailboxInfoStale
ERROR: Failed to get message after all retries - will skip this notification
```

**Não é necessário fazer nada** - o sistema se recupera automaticamente.

### Debug

```bash
# Logs detalhados
LOG_LEVEL=debug npm run dev

# Pretty logs
LOG_PRETTY=true npm run dev
```

## 📚 Recursos

- [Microsoft Graph Change Notifications](https://docs.microsoft.com/en-us/graph/api/resources/webhooks)
- [Microsoft Graph Delta Query](https://docs.microsoft.com/en-us/graph/delta-query-overview)
- [Pino Logger](https://getpino.io/)
- [MSAL Node](https://github.com/AzureAD/microsoft-authentication-library-for-js/tree/dev/lib/msal-node)

## 📄 Licença

MIT
