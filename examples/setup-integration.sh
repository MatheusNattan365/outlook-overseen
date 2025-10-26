#!/bin/bash

# 🚀 Script de Configuração Automática - Sistema Multi-Tenant
# Este script demonstra o uso completo da API

set -e  # Parar em caso de erro

# ========================================
# CONFIGURAÇÕES
# ========================================

USER_ID="user123"
EMAIL="joao@empresa.com"
BASE_URL="http://localhost:3000"

# Cores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# ========================================
# FUNÇÕES AUXILIARES
# ========================================

log_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

log_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

log_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

log_error() {
    echo -e "${RED}❌ $1${NC}"
}

check_health() {
    log_info "Verificando status da aplicação..."
    
    HEALTH=$(curl -s "$BASE_URL/health" || echo '{"ok": false}')
    
    if echo "$HEALTH" | jq -e '.ok == true' > /dev/null; then
        MODE=$(echo "$HEALTH" | jq -r '.mode')
        DB_STATUS=$(echo "$HEALTH" | jq -r '.database')
        log_success "Aplicação rodando em modo: $MODE (DB: $DB_STATUS)"
    else
        log_error "Aplicação não está respondendo em $BASE_URL"
        log_info "Certifique-se de que a aplicação está rodando com:"
        echo "  npm run dev"
        exit 1
    fi
}

# ========================================
# SCRIPT PRINCIPAL
# ========================================

echo "🏢 Sistema Multi-Tenant - Configuração Automática"
echo "=================================================="
echo ""

# 1. Verificar health
check_health
echo ""

# 2. Criar integração
log_info "Criando integração para usuário: $USER_ID ($EMAIL)"

CREATE_RESPONSE=$(curl -s -X POST "$BASE_URL/api/integrations" \
  -H "Content-Type: application/json" \
  -d "{\"userId\": \"$USER_ID\", \"email\": \"$EMAIL\"}")

if echo "$CREATE_RESPONSE" | jq -e '.success == true' > /dev/null; then
    INTEGRATION_ID=$(echo "$CREATE_RESPONSE" | jq -r '.integrationId')
    log_success "Integração criada com sucesso!"
    log_info "Integration ID: $INTEGRATION_ID"
else
    ERROR_MSG=$(echo "$CREATE_RESPONSE" | jq -r '.error // "Erro desconhecido"')
    log_error "Falha ao criar integração: $ERROR_MSG"
    exit 1
fi

echo ""

# 3. Listar pastas disponíveis
log_info "Listando pastas disponíveis..."

FOLDERS_RESPONSE=$(curl -s "$BASE_URL/api/integrations/$INTEGRATION_ID/folders?userId=$USER_ID")

if echo "$FOLDERS_RESPONSE" | jq -e '.success == true' > /dev/null; then
    log_success "Pastas encontradas:"
    echo "$FOLDERS_RESPONSE" | jq -r '.folders[] | "  📁 \(.displayName) (ID: \(.id[:20])...) - \(.unreadItemCount) não lidas"'
    
    # Obter ID da Inbox
    INBOX_ID=$(echo "$FOLDERS_RESPONSE" | jq -r '.folders[] | select(.wellKnownName == "inbox") | .id')
    
    # Fallback: buscar por nome se wellKnownName não funcionar
    if [ "$INBOX_ID" = "null" ] || [ -z "$INBOX_ID" ]; then
        INBOX_ID=$(echo "$FOLDERS_RESPONSE" | jq -r '.folders[] | select(.displayName | test("Inbox|Caixa de Entrada"; "i")) | .id')
    fi
    
    if [ "$INBOX_ID" != "null" ] && [ -n "$INBOX_ID" ]; then
        log_success "Inbox encontrada: ${INBOX_ID:0:20}..."
    else
        log_error "Inbox não encontrada nas pastas disponíveis"
        exit 1
    fi
else
    ERROR_MSG=$(echo "$FOLDERS_RESPONSE" | jq -r '.error // "Erro desconhecido"')
    log_error "Falha ao listar pastas: $ERROR_MSG"
    exit 1
fi

echo ""

# 4. Ativar monitoramento
log_info "Ativando monitoramento para a Inbox..."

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

if echo "$ACTIVATE_RESPONSE" | jq -e '.success == true' > /dev/null; then
    ACTIVATED_COUNT=$(echo "$ACTIVATE_RESPONSE" | jq -r '.activatedFolders')
    log_success "Monitoramento ativado para $ACTIVATED_COUNT pasta(s)!"
else
    ERROR_MSG=$(echo "$ACTIVATE_RESPONSE" | jq -r '.error // "Erro desconhecido"')
    log_error "Falha ao ativar monitoramento: $ERROR_MSG"
    exit 1
fi

echo ""

# 5. Verificar status final
log_info "Verificando status da integração..."

STATUS_RESPONSE=$(curl -s "$BASE_URL/api/integrations/$INTEGRATION_ID/status?userId=$USER_ID")

if echo "$STATUS_RESPONSE" | jq -e '.success == true' > /dev/null; then
    STATUS=$(echo "$STATUS_RESPONSE" | jq '.status')
    
    ACTIVE=$(echo "$STATUS" | jq -r '.active')
    FOLDERS_COUNT=$(echo "$STATUS" | jq -r '.monitoredFoldersCount')
    SUBS_COUNT=$(echo "$STATUS" | jq -r '.activeSubscriptionsCount')
    
    log_success "Status da integração:"
    echo "  🟢 Ativa: $ACTIVE"
    echo "  📁 Pastas monitoradas: $FOLDERS_COUNT"
    echo "  🔔 Subscriptions ativas: $SUBS_COUNT"
    
    echo ""
    log_info "Detalhes das subscriptions:"
    echo "$STATUS" | jq -r '.subscriptions[] | "  📡 \(.subscriptionId[:20])... expira em \(.expiresInMinutes) minutos"'
    
else
    ERROR_MSG=$(echo "$STATUS_RESPONSE" | jq -r '.error // "Erro desconhecido"')
    log_warning "Não foi possível obter status: $ERROR_MSG"
fi

echo ""

# 6. Resumo final
echo "🎉 Configuração Concluída com Sucesso!"
echo "======================================"
echo ""
echo "📋 Informações da Integração:"
echo "  👤 User ID: $USER_ID"
echo "  📧 Email: $EMAIL"
echo "  🆔 Integration ID: $INTEGRATION_ID"
echo ""
echo "🔧 Comandos úteis:"
echo ""
echo "# Verificar status:"
echo "curl \"$BASE_URL/api/integrations/$INTEGRATION_ID/status?userId=$USER_ID\""
echo ""
echo "# Listar integrações do usuário:"
echo "curl \"$BASE_URL/api/integrations/user/$USER_ID\""
echo ""
echo "# Desativar monitoramento:"
echo "curl -X POST \"$BASE_URL/api/integrations/$INTEGRATION_ID/deactivate\" \\"
echo "  -H \"Content-Type: application/json\" \\"
echo "  -d '{\"userId\": \"$USER_ID\"}'"
echo ""
echo "📧 Agora envie um email para $EMAIL para testar o monitoramento!"
echo ""

# Salvar informações em arquivo
cat > integration-info.txt << EOF
# Informações da Integração
USER_ID="$USER_ID"
EMAIL="$EMAIL"
INTEGRATION_ID="$INTEGRATION_ID"
INBOX_ID="$INBOX_ID"
BASE_URL="$BASE_URL"

# Comandos úteis
alias check-status='curl -s "$BASE_URL/api/integrations/$INTEGRATION_ID/status?userId=$USER_ID" | jq ".status | {active: .active, folders: .monitoredFoldersCount, subscriptions: .activeSubscriptionsCount, stats: .stats}"'
alias list-integrations='curl -s "$BASE_URL/api/integrations/user/$USER_ID" | jq ".integrations"'
alias deactivate-monitoring='curl -X POST "$BASE_URL/api/integrations/$INTEGRATION_ID/deactivate" -H "Content-Type: application/json" -d "{\"userId\": \"$USER_ID\"}"'
EOF

log_success "Informações salvas em: integration-info.txt"
log_info "Execute 'source integration-info.txt' para carregar os aliases"
