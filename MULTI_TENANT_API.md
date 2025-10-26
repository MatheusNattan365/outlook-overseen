# 🏢 API Multi-Tenant - Guia Completo

## 🎯 Visão Geral

O sistema multi-tenant permite gerenciar integrações do Outlook para múltiplos usuários através de uma API REST. Cada integração é armazenada no MongoDB Atlas e pode ser ativada/desativada independentemente.

## 🚀 Configuração

### 1. Ativar Modo Multi-Tenant

```env
# .env
MULTI_TENANT_MODE=true
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/
AUTH_FLOW=application
```

### 2. Iniciar Aplicação

```bash
npm run dev
```

O sistema detectará automaticamente o modo multi-tenant e conectará ao MongoDB.

## 📊 Endpoints da API

### Base URL: `/api/integrations`

---

## 1. Criar Integração

**POST** `/api/integrations`

Cria uma nova integração do Outlook para um usuário.

### Request Body
```json
{
  "userId": "user123",
  "email": "usuario@empresa.com",
  "tenantId": "optional-tenant-id"
}
```

### Response
```json
{
  "success": true,
  "integrationId": "64f7b1c2e4b0a1b2c3d4e5f6",
  "message": "Integration created successfully"
}
```

### Exemplo
```bash
curl -X POST http://localhost:3000/api/integrations \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user123",
    "email": "joao@empresa.com"
  }'
```

---

## 2. Listar Pastas Disponíveis

**GET** `/api/integrations/:integrationId/folders?userId=user123`

Lista todas as pastas de email disponíveis para monitoramento.

### Response
```json
{
  "success": true,
  "folders": [
    {
      "id": "AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQwAAAA=",
      "displayName": "Inbox",
      "parentFolderId": null,
      "unreadItemCount": 5,
      "totalItemCount": 127,
      "wellKnownName": "inbox",
      "childFolderCount": 0
    },
    {
      "id": "AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQsAAAA=",
      "displayName": "Sent Items",
      "parentFolderId": null,
      "unreadItemCount": 0,
      "totalItemCount": 89,
      "wellKnownName": "sentitems",
      "childFolderCount": 0
    }
  ]
}
```

### Exemplo
```bash
curl "http://localhost:3000/api/integrations/64f7b1c2e4b0a1b2c3d4e5f6/folders?userId=user123"
```

---

## 3. Ativar Monitoramento

**POST** `/api/integrations/:integrationId/activate`

Ativa o monitoramento para as pastas selecionadas.

### Request Body
```json
{
  "userId": "user123",
  "selectedFolders": [
    {
      "folderId": "AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQwAAAA=",
      "folderName": "Inbox"
    },
    {
      "folderId": "AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQsAAAA=",
      "folderName": "Sent Items"
    }
  ]
}
```

### Response
```json
{
  "success": true,
  "message": "Monitoring activated successfully",
  "activatedFolders": 2
}
```

### Exemplo
```bash
curl -X POST http://localhost:3000/api/integrations/64f7b1c2e4b0a1b2c3d4e5f6/activate \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user123",
    "selectedFolders": [
      {
        "folderId": "AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQwAAAA=",
        "folderName": "Inbox"
      }
    ]
  }'
```

---

## 4. Listar Integrações do Usuário

**GET** `/api/integrations/user/:userId`

Lista todas as integrações de um usuário.

### Response
```json
{
  "success": true,
  "integrations": [
    {
      "id": "64f7b1c2e4b0a1b2c3d4e5f6",
      "email": "joao@empresa.com",
      "active": true,
      "monitoredFolders": [
        {
          "folderId": "AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQwAAAA=",
          "folderName": "Inbox",
          "isActive": true,
          "createdAt": "2024-01-15T10:30:00.000Z"
        }
      ],
      "createdAt": "2024-01-15T10:00:00.000Z",
      "updatedAt": "2024-01-15T10:30:00.000Z",
      "lastActivityAt": "2024-01-15T10:30:00.000Z",
      "stats": {
        "totalMessagesProcessed": 25,
        "errorsCount": 0,
        "lastProcessedMessageAt": "2024-01-15T10:25:00.000Z"
      }
    }
  ]
}
```

### Exemplo
```bash
curl http://localhost:3000/api/integrations/user/user123
```

---

## 5. Obter Status da Integração

**GET** `/api/integrations/:integrationId/status?userId=user123`

Obtém status detalhado de uma integração.

### Response
```json
{
  "success": true,
  "status": {
    "integrationId": "64f7b1c2e4b0a1b2c3d4e5f6",
    "active": true,
    "email": "joao@empresa.com",
    "monitoredFoldersCount": 1,
    "activeSubscriptionsCount": 1,
    "subscriptions": [
      {
        "subscriptionId": "sub-12345",
        "folderId": "AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQwAAAA=",
        "status": "active",
        "expiresAt": "2024-01-15T11:30:00.000Z",
        "isExpired": false,
        "expiresInMinutes": 45
      }
    ],
    "stats": {
      "totalMessagesProcessed": 25,
      "errorsCount": 0,
      "lastProcessedMessageAt": "2024-01-15T10:25:00.000Z"
    },
    "lastActivityAt": "2024-01-15T10:30:00.000Z"
  }
}
```

### Exemplo
```bash
curl "http://localhost:3000/api/integrations/64f7b1c2e4b0a1b2c3d4e5f6/status?userId=user123"
```

---

## 6. Desativar Monitoramento

**POST** `/api/integrations/:integrationId/deactivate`

Desativa o monitoramento de uma integração.

### Request Body
```json
{
  "userId": "user123"
}
```

### Response
```json
{
  "success": true,
  "message": "Monitoring deactivated successfully"
}
```

### Exemplo
```bash
curl -X POST http://localhost:3000/api/integrations/64f7b1c2e4b0a1b2c3d4e5f6/deactivate \
  -H "Content-Type: application/json" \
  -d '{"userId": "user123"}'
```

---

## 7. Deletar Integração

**DELETE** `/api/integrations/:integrationId`

Remove completamente uma integração.

### Request Body
```json
{
  "userId": "user123"
}
```

### Response
```json
{
  "success": true,
  "message": "Integration deleted successfully"
}
```

### Exemplo
```bash
curl -X DELETE http://localhost:3000/api/integrations/64f7b1c2e4b0a1b2c3d4e5f6 \
  -H "Content-Type: application/json" \
  -d '{"userId": "user123"}'
```

---

## 🔄 Fluxo Completo de Uso

### 1. Criar Integração
```bash
# Criar integração
INTEGRATION_ID=$(curl -s -X POST http://localhost:3000/api/integrations \
  -H "Content-Type: application/json" \
  -d '{"userId": "user123", "email": "joao@empresa.com"}' | \
  jq -r '.integrationId')

echo "Integration ID: $INTEGRATION_ID"
```

### 2. Listar Pastas Disponíveis
```bash
# Listar pastas
curl "http://localhost:3000/api/integrations/$INTEGRATION_ID/folders?userId=user123" | \
  jq '.folders[] | {id: .id, name: .displayName, unread: .unreadItemCount}'
```

### 3. Ativar Monitoramento
```bash
# Ativar monitoramento para Inbox
curl -X POST "http://localhost:3000/api/integrations/$INTEGRATION_ID/activate" \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user123",
    "selectedFolders": [
      {
        "folderId": "AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQwAAAA=",
        "folderName": "Inbox"
      }
    ]
  }'
```

### 4. Verificar Status
```bash
# Verificar status
curl "http://localhost:3000/api/integrations/$INTEGRATION_ID/status?userId=user123" | \
  jq '.status | {active: .active, folders: .monitoredFoldersCount, subscriptions: .activeSubscriptionsCount}'
```

## 🛡️ Segurança e Validação

### Validação de Entrada
- **userId**: Obrigatório, string não vazia
- **email**: Obrigatório, formato de email válido
- **selectedFolders**: Array com pelo menos uma pasta
- **folderId**: Obrigatório para cada pasta
- **folderName**: Obrigatório para cada pasta

### Controle de Acesso
- Todas as operações requerem `userId`
- Usuários só podem acessar suas próprias integrações
- Validação de propriedade em todas as operações

### Tratamento de Erros
```json
{
  "success": false,
  "error": "Validation error",
  "details": [
    {
      "code": "invalid_type",
      "expected": "string",
      "received": "undefined",
      "path": ["userId"],
      "message": "userId is required"
    }
  ]
}
```

## 📊 Monitoramento e Logs

### Health Check
```bash
curl http://localhost:3000/health
```

### Response
```json
{
  "ok": true,
  "mode": "multi-tenant",
  "database": "connected"
}
```

### Logs Estruturados
```json
{
  "level": 30,
  "time": 1642234567890,
  "pid": 12345,
  "hostname": "server",
  "module": "integration-service",
  "userId": "user123",
  "email": "joao@empresa.com",
  "integrationId": "64f7b1c2e4b0a1b2c3d4e5f6",
  "msg": "Outlook integration created successfully"
}
```

## 🔧 Troubleshooting

### Erro: Integration not found
```json
{
  "success": false,
  "error": "Integration not found or access denied"
}
```
**Solução**: Verificar se o `integrationId` e `userId` estão corretos.

### Erro: No valid folders selected
```json
{
  "success": false,
  "error": "No valid folders selected for monitoring"
}
```
**Solução**: Verificar se as pastas selecionadas existem e podem ser monitoradas.

### Erro: MongoDB connection failed
```json
{
  "success": false,
  "error": "Failed to connect to MongoDB"
}
```
**Solução**: Verificar `MONGODB_URI` e conectividade com MongoDB Atlas.

## 📈 Escalabilidade

### Performance
- **Conexão MongoDB**: Pool de conexões otimizado
- **Subscriptions**: Renovação automática a cada 30 minutos
- **Processamento**: Queue assíncrona para mensagens
- **Logs**: Estruturados com correlation IDs

### Limites
- **Subscriptions por usuário**: Limitado pelas pastas selecionadas
- **Renovação**: Automática, sem intervenção manual
- **Cleanup**: Subscriptions órfãs são removidas automaticamente

## 🚀 Próximos Passos

1. **Implementar autenticação**: JWT ou API Keys
2. **Rate limiting**: Limitar requests por usuário
3. **Webhooks**: Notificações para eventos de integração
4. **Dashboard**: Interface web para gerenciamento
5. **Métricas**: Prometheus/Grafana para monitoramento
