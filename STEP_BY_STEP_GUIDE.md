# 📋 Guia Passo a Passo - Sistema Multi-Tenant

## 🚀 Configuração Inicial

### 1. Configurar Variáveis de Ambiente

```bash
# .env
MULTI_TENANT_MODE=true
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/
AUTH_FLOW=application
PUBLIC_BASE_URL=https://seu-dominio.com
TENANT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
CLIENT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
CLIENT_SECRET=your_client_secret
WEBHOOK_CLIENT_STATE=super_secret_string
```

### 2. Iniciar Aplicação

```bash
npm run dev
```

### 3. Verificar Status

```bash
curl http://localhost:3000/health
```

**Resposta esperada:**
```json
{
  "ok": true,
  "mode": "multi-tenant",
  "database": "connected"
}
```

---

## 📝 Passo 1: Criar Integração

### Comando
```bash
curl -X POST http://localhost:3000/api/integrations \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user123",
    "email": "joao@empresa.com",
    "tenantId": "optional-tenant-id"
  }'
```

### Resposta
```json
{
  "success": true,
  "integrationId": "64f7b1c2e4b0a1b2c3d4e5f6",
  "message": "Integration created successfully"
}
```

### Salvar o Integration ID
```bash
# Salvar para usar nos próximos comandos
INTEGRATION_ID="64f7b1c2e4b0a1b2c3d4e5f6"
USER_ID="user123"
```

---

## 📂 Passo 2: Listar Pastas Disponíveis

### Comando
```bash
curl "http://localhost:3000/api/integrations/$INTEGRATION_ID/folders?userId=$USER_ID"
```

### Resposta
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
    },
    {
      "id": "AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQ4AAAA=",
      "displayName": "Drafts",
      "parentFolderId": null,
      "unreadItemCount": 2,
      "totalItemCount": 15,
      "wellKnownName": "drafts",
      "childFolderCount": 0
    },
    {
      "id": "AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACARAAAAAA=",
      "displayName": "Projetos",
      "parentFolderId": null,
      "unreadItemCount": 3,
      "totalItemCount": 25,
      "wellKnownName": null,
      "childFolderCount": 2
    }
  ]
}
```

### Filtrar Pastas com jq (opcional)
```bash
curl -s "http://localhost:3000/api/integrations/$INTEGRATION_ID/folders?userId=$USER_ID" | \
  jq '.folders[] | {id: .id, name: .displayName, unread: .unreadItemCount, total: .totalItemCount}'
```

### Salvar IDs das Pastas
```bash
# Inbox
INBOX_ID="AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQwAAAA="

# Sent Items
SENT_ID="AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQsAAAA="

# Projetos
PROJETOS_ID="AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACARAAAAAA="
```

---

## ✅ Passo 3: Ativar Monitoramento

### Opção A: Monitorar Apenas Inbox
```bash
curl -X POST "http://localhost:3000/api/integrations/$INTEGRATION_ID/activate" \
  -H "Content-Type: application/json" \
  -d "{
    \"userId\": \"$USER_ID\",
    \"selectedFolders\": [
      {
        \"folderId\": \"$INBOX_ID\",
        \"folderName\": \"Inbox\"
      }
    ]
  }"
```

### Opção B: Monitorar Múltiplas Pastas
```bash
curl -X POST "http://localhost:3000/api/integrations/$INTEGRATION_ID/activate" \
  -H "Content-Type: application/json" \
  -d "{
    \"userId\": \"$USER_ID\",
    \"selectedFolders\": [
      {
        \"folderId\": \"$INBOX_ID\",
        \"folderName\": \"Inbox\"
      },
      {
        \"folderId\": \"$SENT_ID\",
        \"folderName\": \"Sent Items\"
      },
      {
        \"folderId\": \"$PROJETOS_ID\",
        \"folderName\": \"Projetos\"
      }
    ]
  }"
```

### Resposta
```json
{
  "success": true,
  "message": "Monitoring activated successfully",
  "activatedFolders": 3
}
```

---

## 📊 Passo 4: Verificar Status

### Comando
```bash
curl "http://localhost:3000/api/integrations/$INTEGRATION_ID/status?userId=$USER_ID"
```

### Resposta
```json
{
  "success": true,
  "status": {
    "integrationId": "64f7b1c2e4b0a1b2c3d4e5f6",
    "active": true,
    "email": "joao@empresa.com",
    "monitoredFoldersCount": 3,
    "activeSubscriptionsCount": 3,
    "subscriptions": [
      {
        "subscriptionId": "sub-12345-inbox",
        "folderId": "AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQwAAAA=",
        "status": "active",
        "expiresAt": "2024-01-15T11:30:00.000Z",
        "isExpired": false,
        "expiresInMinutes": 45
      },
      {
        "subscriptionId": "sub-12346-sent",
        "folderId": "AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQsAAAA=",
        "status": "active",
        "expiresAt": "2024-01-15T11:30:00.000Z",
        "isExpired": false,
        "expiresInMinutes": 45
      },
      {
        "subscriptionId": "sub-12347-projetos",
        "folderId": "AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACARAAAAAA=",
        "status": "active",
        "expiresAt": "2024-01-15T11:30:00.000Z",
        "isExpired": false,
        "expiresInMinutes": 45
      }
    ],
    "stats": {
      "totalMessagesProcessed": 0,
      "errorsCount": 0,
      "lastProcessedMessageAt": null
    },
    "lastActivityAt": "2024-01-15T10:30:00.000Z"
  }
}
```

---

## 📋 Passo 5: Listar Integrações do Usuário

### Comando
```bash
curl "http://localhost:3000/api/integrations/user/$USER_ID"
```

### Resposta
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
        },
        {
          "folderId": "AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQsAAAA=",
          "folderName": "Sent Items",
          "isActive": true,
          "createdAt": "2024-01-15T10:30:00.000Z"
        },
        {
          "folderId": "AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACARAAAAAA=",
          "folderName": "Projetos",
          "isActive": true,
          "createdAt": "2024-01-15T10:30:00.000Z"
        }
      ],
      "createdAt": "2024-01-15T10:00:00.000Z",
      "updatedAt": "2024-01-15T10:30:00.000Z",
      "lastActivityAt": "2024-01-15T10:30:00.000Z",
      "stats": {
        "totalMessagesProcessed": 0,
        "errorsCount": 0,
        "lastProcessedMessageAt": null
      }
    }
  ]
}
```

---

## 🔄 Operações Adicionais

### Desativar Monitoramento
```bash
curl -X POST "http://localhost:3000/api/integrations/$INTEGRATION_ID/deactivate" \
  -H "Content-Type: application/json" \
  -d "{\"userId\": \"$USER_ID\"}"
```

### Obter Detalhes da Integração
```bash
curl "http://localhost:3000/api/integrations/$INTEGRATION_ID?userId=$USER_ID"
```

### Deletar Integração
```bash
curl -X DELETE "http://localhost:3000/api/integrations/$INTEGRATION_ID" \
  -H "Content-Type: application/json" \
  -d "{\"userId\": \"$USER_ID\"}"
```

---

## 🛠️ Script Completo de Automação

### Criar arquivo `setup-integration.sh`
```bash
#!/bin/bash

# Configurações
USER_ID="user123"
EMAIL="joao@empresa.com"
BASE_URL="http://localhost:3000"

echo "🚀 Iniciando configuração da integração..."

# 1. Criar integração
echo "📝 Criando integração..."
RESPONSE=$(curl -s -X POST "$BASE_URL/api/integrations" \
  -H "Content-Type: application/json" \
  -d "{\"userId\": \"$USER_ID\", \"email\": \"$EMAIL\"}")

INTEGRATION_ID=$(echo $RESPONSE | jq -r '.integrationId')
echo "✅ Integração criada: $INTEGRATION_ID"

# 2. Listar pastas
echo "📂 Listando pastas disponíveis..."
FOLDERS=$(curl -s "$BASE_URL/api/integrations/$INTEGRATION_ID/folders?userId=$USER_ID")
echo $FOLDERS | jq '.folders[] | {name: .displayName, id: .id, unread: .unreadItemCount}'

# 3. Obter ID da Inbox
# Opção 1: Por wellKnownName (inferido automaticamente)
INBOX_ID=$(echo $FOLDERS | jq -r '.folders[] | select(.wellKnownName == "inbox") | .id')

# Opção 2: Por nome (fallback se wellKnownName não funcionar)
if [ "$INBOX_ID" = "null" ] || [ -z "$INBOX_ID" ]; then
  INBOX_ID=$(echo $FOLDERS | jq -r '.folders[] | select(.displayName | test("Inbox|Caixa de Entrada"; "i")) | .id')
fi

echo "📥 Inbox ID: $INBOX_ID"

# 4. Ativar monitoramento
echo "✅ Ativando monitoramento..."
ACTIVATE_RESPONSE=$(curl -s -X POST "$BASE_URL/api/integrations/$INTEGRATION_ID/activate" \
  -H "Content-Type: application/json" \
  -d "{
    \"userId\": \"$USER_ID\",
    \"selectedFolders\": [
      {
        \"folderId\": \"$INBOX_ID\",
        \"folderName\": \"Inbox\"
      }
    ]
  }")

echo $ACTIVATE_RESPONSE | jq '.'

# 5. Verificar status
echo "📊 Verificando status..."
STATUS=$(curl -s "$BASE_URL/api/integrations/$INTEGRATION_ID/status?userId=$USER_ID")
echo $STATUS | jq '.status | {active: .active, folders: .monitoredFoldersCount, subscriptions: .activeSubscriptionsCount}'

echo "🎉 Configuração concluída!"
echo "Integration ID: $INTEGRATION_ID"
echo "User ID: $USER_ID"
```

### Executar o script
```bash
chmod +x setup-integration.sh
./setup-integration.sh
```

---

## 🧪 Testando Webhooks

### 1. Enviar um email de teste
Envie um email para a conta configurada (`joao@empresa.com`)

### 2. Verificar logs da aplicação
```bash
# Nos logs você verá algo como:
[INFO] Notification enqueued
  module: "webhook"
  userId: "user123"
  resource: "Users/joao@empresa.com/Messages/AAMkADM5OWU2MzJiLWMxZDItNGVmMC04OTFhLThjZDRjNTdlYjAyOABGAAAAAACviGvodZnrSYDeev5HMnyeBwC0_gHl74rSRbTPMCe6KPQYAAHpgONKAAA="
  change: "created"

[INFO] Message retrieved successfully
  module: "graph"
  resourcePath: "Users/joao@empresa.com/Messages/..."

[INFO] Processed message
  module: "jobs"
  messageId: "AAMkADM5OWU2MzJiLWMxZDItNGVmMC04OTFhLThjZDRjNTdlYjAyOABGAAAAAACviGvodZnrSYDeev5HMnyeBwC0_gHl74rSRbTPMCe6KPQYAAHpgONKAAA="
  subject: "Email de teste"
```

### 3. Verificar estatísticas atualizadas
```bash
curl -s "http://localhost:3000/api/integrations/$INTEGRATION_ID/status?userId=$USER_ID" | \
  jq '.status.stats'
```

---

## 📊 Monitoramento Contínuo

### Script de monitoramento `monitor.sh`
```bash
#!/bin/bash

USER_ID="user123"
BASE_URL="http://localhost:3000"

while true; do
  echo "$(date): Verificando integrações..."
  
  # Listar todas as integrações do usuário
  curl -s "$BASE_URL/api/integrations/user/$USER_ID" | \
    jq '.integrations[] | {id: .id, email: .email, active: .active, processed: .stats.totalMessagesProcessed, errors: .stats.errorsCount}'
  
  echo "---"
  sleep 60  # Verificar a cada minuto
done
```

### Executar monitoramento
```bash
chmod +x monitor.sh
./monitor.sh
```

---

## 🚨 Troubleshooting

### Verificar conectividade com MongoDB
```bash
curl -X POST http://localhost:3000/api/database/connect
```

### Verificar health da aplicação
```bash
curl http://localhost:3000/health
```

### Verificar logs de erro
```bash
# Se usando Docker
docker logs outlook-monitor

# Se rodando diretamente
tail -f logs/app.log
```

### Erro: "Could not find a property named 'wellKnownName'"
```json
{
  "success": false,
  "error": "Failed to list folders",
  "message": "Parsing OData Select and Expand failed: Could not find a property named 'wellKnownName' on type 'microsoft.graph.mailFolder'."
}
```

**Solução**: Este erro foi corrigido na versão atual. O sistema agora infere o `wellKnownName` baseado no nome da pasta.

**Se ainda ocorrer**, use busca por nome:
```bash
# Buscar Inbox por nome em vez de wellKnownName
INBOX_ID=$(curl -s "$BASE_URL/api/integrations/$INTEGRATION_ID/folders?userId=$USER_ID" | \
  jq -r '.folders[] | select(.displayName | test("Inbox|Caixa de Entrada"; "i")) | .id')
```

### Reativar integração após erro
```bash
# 1. Verificar status
curl "http://localhost:3000/api/integrations/$INTEGRATION_ID/status?userId=$USER_ID"

# 2. Desativar
curl -X POST "http://localhost:3000/api/integrations/$INTEGRATION_ID/deactivate" \
  -H "Content-Type: application/json" \
  -d "{\"userId\": \"$USER_ID\"}"

# 3. Reativar
curl -X POST "http://localhost:3000/api/integrations/$INTEGRATION_ID/activate" \
  -H "Content-Type: application/json" \
  -d "{
    \"userId\": \"$USER_ID\",
    \"selectedFolders\": [
      {
        \"folderId\": \"$INBOX_ID\",
        \"folderName\": \"Inbox\"
      }
    ]
  }"
```

---

## 🎯 Resumo dos Comandos Essenciais

```bash
# Variáveis
USER_ID="user123"
EMAIL="joao@empresa.com"
BASE_URL="http://localhost:3000"

# 1. Criar integração
INTEGRATION_ID=$(curl -s -X POST "$BASE_URL/api/integrations" \
  -H "Content-Type: application/json" \
  -d "{\"userId\": \"$USER_ID\", \"email\": \"$EMAIL\"}" | \
  jq -r '.integrationId')

# 2. Listar pastas e obter Inbox ID
INBOX_ID=$(curl -s "$BASE_URL/api/integrations/$INTEGRATION_ID/folders?userId=$USER_ID" | \
  jq -r '.folders[] | select(.wellKnownName == "inbox") | .id')

# 3. Ativar monitoramento
curl -X POST "$BASE_URL/api/integrations/$INTEGRATION_ID/activate" \
  -H "Content-Type: application/json" \
  -d "{\"userId\": \"$USER_ID\", \"selectedFolders\": [{\"folderId\": \"$INBOX_ID\", \"folderName\": \"Inbox\"}]}"

# 4. Verificar status
curl "$BASE_URL/api/integrations/$INTEGRATION_ID/status?userId=$USER_ID"
```

Agora você tem um guia completo para usar o sistema multi-tenant! 🚀
