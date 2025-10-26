# 📋 Exemplos Práticos - Sistema Multi-Tenant

Esta pasta contém scripts e exemplos práticos para usar o sistema multi-tenant.

## 🚀 Scripts Disponíveis

### 1. `setup-integration.sh` - Configuração Automática
Script completo que demonstra todo o fluxo de criação de uma integração.

**Como usar:**
```bash
# Linux/Mac
./setup-integration.sh

# Windows (Git Bash)
bash setup-integration.sh

# Windows (PowerShell)
wsl bash setup-integration.sh
```

**O que faz:**
- ✅ Verifica status da aplicação
- ✅ Cria uma nova integração
- ✅ Lista pastas disponíveis
- ✅ Ativa monitoramento da Inbox
- ✅ Verifica status final
- ✅ Salva informações em `integration-info.txt`

### 2. `monitor-integrations.sh` - Monitoramento Contínuo
Script para monitorar integrações em tempo real.

**Como usar:**
```bash
# Monitorar usuário padrão (user123)
bash monitor-integrations.sh

# Monitorar usuário específico
bash monitor-integrations.sh user456

# URL customizada
bash monitor-integrations.sh user456 http://api.empresa.com

# Intervalo customizado (60 segundos)
bash monitor-integrations.sh user456 http://api.empresa.com 60
```

**Funcionalidades:**
- 📊 Status da aplicação e banco de dados
- 📈 Resumo das integrações por usuário
- 🔍 Detalhes de cada integração
- ⏰ Alertas de subscriptions próximas do vencimento
- 🔄 Atualização automática

### 3. `test-multi-users.sh` - Teste Multi-Usuários
Script para testar o sistema com múltiplos usuários.

**Como usar:**
```bash
# Teste sequencial (padrão)
bash test-multi-users.sh

# Teste paralelo (carga)
bash test-multi-users.sh http://localhost:3000 parallel

# Limpar integrações de teste
bash test-multi-users.sh http://localhost:3000 cleanup

# Mostrar estatísticas
bash test-multi-users.sh http://localhost:3000 stats
```

**Usuários de teste:**
- user001:joao@empresa.com
- user002:maria@empresa.com
- user003:pedro@empresa.com
- user004:ana@empresa.com
- user005:carlos@empresa.com

## 📝 Comandos Curl Manuais

### Configuração Básica
```bash
# Variáveis
USER_ID="user123"
EMAIL="joao@empresa.com"
BASE_URL="http://localhost:3000"
```

### 1. Criar Integração
```bash
curl -X POST "$BASE_URL/api/integrations" \
  -H "Content-Type: application/json" \
  -d "{\"userId\": \"$USER_ID\", \"email\": \"$EMAIL\"}"
```

### 2. Listar Pastas
```bash
# Salvar Integration ID da resposta anterior
INTEGRATION_ID="64f7b1c2e4b0a1b2c3d4e5f6"

curl "$BASE_URL/api/integrations/$INTEGRATION_ID/folders?userId=$USER_ID"
```

### 3. Ativar Monitoramento
```bash
# Salvar Folder ID da resposta anterior
INBOX_ID="AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQwAAAA="

curl -X POST "$BASE_URL/api/integrations/$INTEGRATION_ID/activate" \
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

### 4. Verificar Status
```bash
curl "$BASE_URL/api/integrations/$INTEGRATION_ID/status?userId=$USER_ID"
```

### 5. Listar Integrações do Usuário
```bash
curl "$BASE_URL/api/integrations/user/$USER_ID"
```

### 6. Desativar Monitoramento
```bash
curl -X POST "$BASE_URL/api/integrations/$INTEGRATION_ID/deactivate" \
  -H "Content-Type: application/json" \
  -d "{\"userId\": \"$USER_ID\"}"
```

### 7. Deletar Integração
```bash
curl -X DELETE "$BASE_URL/api/integrations/$INTEGRATION_ID" \
  -H "Content-Type: application/json" \
  -d "{\"userId\": \"$USER_ID\"}"
```

## 🔧 Comandos Úteis com jq

### Filtrar Pastas por Nome
```bash
curl -s "$BASE_URL/api/integrations/$INTEGRATION_ID/folders?userId=$USER_ID" | \
  jq '.folders[] | select(.displayName | contains("Inbox"))'
```

### Obter ID da Inbox
```bash
INBOX_ID=$(curl -s "$BASE_URL/api/integrations/$INTEGRATION_ID/folders?userId=$USER_ID" | \
  jq -r '.folders[] | select(.wellKnownName == "inbox") | .id')
```

### Mostrar Apenas Estatísticas
```bash
curl -s "$BASE_URL/api/integrations/$INTEGRATION_ID/status?userId=$USER_ID" | \
  jq '.status.stats'
```

### Listar Subscriptions Próximas do Vencimento
```bash
curl -s "$BASE_URL/api/integrations/$INTEGRATION_ID/status?userId=$USER_ID" | \
  jq '.status.subscriptions[] | select(.expiresInMinutes < 10)'
```

## 🐛 Troubleshooting

### Verificar Conectividade
```bash
curl "$BASE_URL/health"
```

### Verificar Logs da Aplicação
```bash
# Se usando Docker
docker logs outlook-monitor

# Se rodando diretamente
tail -f logs/app.log
```

### Testar MongoDB
```bash
curl -X POST "$BASE_URL/api/database/connect"
```

### Limpar Todas as Integrações de um Usuário
```bash
# Obter todas as integrações
INTEGRATIONS=$(curl -s "$BASE_URL/api/integrations/user/$USER_ID" | jq -r '.integrations[].id')

# Deletar cada uma
for integration_id in $INTEGRATIONS; do
  curl -X DELETE "$BASE_URL/api/integrations/$integration_id" \
    -H "Content-Type: application/json" \
    -d "{\"userId\": \"$USER_ID\"}"
done
```

## 📊 Exemplos de Resposta

### Integração Criada
```json
{
  "success": true,
  "integrationId": "64f7b1c2e4b0a1b2c3d4e5f6",
  "message": "Integration created successfully"
}
```

### Lista de Pastas
```json
{
  "success": true,
  "folders": [
    {
      "id": "AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQwAAAA=",
      "displayName": "Inbox",
      "unreadItemCount": 5,
      "totalItemCount": 127,
      "wellKnownName": "inbox"
    }
  ]
}
```

### Status da Integração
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
    }
  }
}
```

## 🎯 Fluxo Completo Resumido

```bash
# 1. Configurar variáveis
USER_ID="user123"
EMAIL="joao@empresa.com"
BASE_URL="http://localhost:3000"

# 2. Criar integração e obter ID
INTEGRATION_ID=$(curl -s -X POST "$BASE_URL/api/integrations" \
  -H "Content-Type: application/json" \
  -d "{\"userId\": \"$USER_ID\", \"email\": \"$EMAIL\"}" | \
  jq -r '.integrationId')

# 3. Obter ID da Inbox
INBOX_ID=$(curl -s "$BASE_URL/api/integrations/$INTEGRATION_ID/folders?userId=$USER_ID" | \
  jq -r '.folders[] | select(.wellKnownName == "inbox") | .id')

# 4. Ativar monitoramento
curl -X POST "$BASE_URL/api/integrations/$INTEGRATION_ID/activate" \
  -H "Content-Type: application/json" \
  -d "{\"userId\": \"$USER_ID\", \"selectedFolders\": [{\"folderId\": \"$INBOX_ID\", \"folderName\": \"Inbox\"}]}"

# 5. Verificar status
curl "$BASE_URL/api/integrations/$INTEGRATION_ID/status?userId=$USER_ID"
```

## 📚 Documentação Adicional

- `../STEP_BY_STEP_GUIDE.md` - Guia passo a passo detalhado
- `../MULTI_TENANT_API.md` - Documentação completa da API
- `../README.md` - Documentação geral do projeto
