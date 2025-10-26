#!/bin/bash

# 📊 Script de Monitoramento Contínuo - Sistema Multi-Tenant
# Monitora o status das integrações em tempo real

set -e

# ========================================
# CONFIGURAÇÕES
# ========================================

USER_ID="${1:-user123}"
BASE_URL="${2:-http://localhost:3000}"
INTERVAL="${3:-30}"  # Intervalo em segundos

# Cores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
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

log_header() {
    echo -e "${CYAN}$1${NC}"
}

format_timestamp() {
    date '+%Y-%m-%d %H:%M:%S'
}

check_app_health() {
    local health_response
    health_response=$(curl -s "$BASE_URL/health" 2>/dev/null || echo '{"ok": false}')
    
    if echo "$health_response" | jq -e '.ok == true' > /dev/null 2>&1; then
        local mode db_status
        mode=$(echo "$health_response" | jq -r '.mode')
        db_status=$(echo "$health_response" | jq -r '.database')
        echo "🟢 App: OK ($mode, DB: $db_status)"
    else
        echo "🔴 App: DOWN"
        return 1
    fi
}

get_integrations_summary() {
    local response
    response=$(curl -s "$BASE_URL/api/integrations/user/$USER_ID" 2>/dev/null || echo '{"success": false}')
    
    if echo "$response" | jq -e '.success == true' > /dev/null 2>&1; then
        local integrations
        integrations=$(echo "$response" | jq '.integrations')
        
        local total active inactive
        total=$(echo "$integrations" | jq 'length')
        active=$(echo "$integrations" | jq '[.[] | select(.active == true)] | length')
        inactive=$((total - active))
        
        echo "📊 Integrações: $total total ($active ativas, $inactive inativas)"
        
        # Mostrar detalhes de cada integração
        echo "$integrations" | jq -r '.[] | "  📧 \(.email) - \(if .active then "🟢 ATIVA" else "🔴 INATIVA" end) - \(.stats.totalMessagesProcessed) msgs processadas"'
        
        return 0
    else
        echo "❌ Erro ao obter integrações"
        return 1
    fi
}

get_detailed_status() {
    local integration_id="$1"
    local response
    response=$(curl -s "$BASE_URL/api/integrations/$integration_id/status?userId=$USER_ID" 2>/dev/null || echo '{"success": false}')
    
    if echo "$response" | jq -e '.success == true' > /dev/null 2>&1; then
        local status
        status=$(echo "$response" | jq '.status')
        
        local email active folders_count subs_count processed errors
        email=$(echo "$status" | jq -r '.email')
        active=$(echo "$status" | jq -r '.active')
        folders_count=$(echo "$status" | jq -r '.monitoredFoldersCount')
        subs_count=$(echo "$status" | jq -r '.activeSubscriptionsCount')
        processed=$(echo "$status" | jq -r '.stats.totalMessagesProcessed')
        errors=$(echo "$status" | jq -r '.stats.errorsCount')
        
        echo "    📧 $email"
        echo "    🟢 Status: $([ "$active" = "true" ] && echo "ATIVA" || echo "INATIVA")"
        echo "    📁 Pastas: $folders_count | 🔔 Subscriptions: $subs_count"
        echo "    📊 Processadas: $processed | ❌ Erros: $errors"
        
        # Mostrar subscriptions próximas do vencimento
        echo "$status" | jq -r '.subscriptions[] | select(.expiresInMinutes < 10) | "    ⏰ Subscription \(.subscriptionId[:20])... expira em \(.expiresInMinutes) min"'
        
    else
        echo "    ❌ Erro ao obter status detalhado"
    fi
}

show_system_stats() {
    log_header "📈 Estatísticas do Sistema"
    
    # Health check
    check_app_health
    
    # Resumo das integrações
    get_integrations_summary
    
    echo ""
}

show_detailed_monitoring() {
    log_header "🔍 Monitoramento Detalhado"
    
    local response
    response=$(curl -s "$BASE_URL/api/integrations/user/$USER_ID" 2>/dev/null || echo '{"success": false}')
    
    if echo "$response" | jq -e '.success == true' > /dev/null 2>&1; then
        local integrations
        integrations=$(echo "$response" | jq -r '.integrations[].id')
        
        if [ -n "$integrations" ]; then
            while IFS= read -r integration_id; do
                echo "  🆔 $integration_id"
                get_detailed_status "$integration_id"
                echo ""
            done <<< "$integrations"
        else
            log_warning "Nenhuma integração encontrada para o usuário: $USER_ID"
        fi
    else
        log_error "Falha ao conectar com a API"
    fi
}

show_help() {
    echo "📊 Monitor de Integrações Multi-Tenant"
    echo ""
    echo "Uso: $0 [USER_ID] [BASE_URL] [INTERVAL]"
    echo ""
    echo "Parâmetros:"
    echo "  USER_ID   - ID do usuário para monitorar (padrão: user123)"
    echo "  BASE_URL  - URL base da API (padrão: http://localhost:3000)"
    echo "  INTERVAL  - Intervalo entre verificações em segundos (padrão: 30)"
    echo ""
    echo "Exemplos:"
    echo "  $0                                    # Usar valores padrão"
    echo "  $0 user456                           # Monitorar usuário específico"
    echo "  $0 user456 http://api.empresa.com    # URL customizada"
    echo "  $0 user456 http://api.empresa.com 60 # Intervalo de 60 segundos"
    echo ""
    echo "Controles:"
    echo "  Ctrl+C    - Parar monitoramento"
    echo "  q + Enter - Sair"
    echo ""
}

# ========================================
# SCRIPT PRINCIPAL
# ========================================

# Verificar se foi solicitada ajuda
if [ "$1" = "-h" ] || [ "$1" = "--help" ]; then
    show_help
    exit 0
fi

# Verificar dependências
if ! command -v jq &> /dev/null; then
    log_error "jq não está instalado. Instale com: sudo apt-get install jq"
    exit 1
fi

if ! command -v curl &> /dev/null; then
    log_error "curl não está instalado. Instale com: sudo apt-get install curl"
    exit 1
fi

# Header
clear
log_header "📊 Monitor de Integrações Multi-Tenant"
log_header "======================================"
echo ""
log_info "Usuário: $USER_ID"
log_info "API: $BASE_URL"
log_info "Intervalo: ${INTERVAL}s"
echo ""
log_info "Pressione Ctrl+C para parar ou digite 'q' para sair"
echo ""

# Função para cleanup
cleanup() {
    echo ""
    log_info "Parando monitoramento..."
    exit 0
}

# Capturar Ctrl+C
trap cleanup SIGINT SIGTERM

# Loop principal de monitoramento
iteration=0
while true; do
    iteration=$((iteration + 1))
    
    # Limpar tela a cada 10 iterações
    if [ $((iteration % 10)) -eq 1 ]; then
        clear
        log_header "📊 Monitor de Integrações Multi-Tenant - $(format_timestamp)"
        log_header "================================================================"
        echo ""
    fi
    
    echo "🔄 Atualização #$iteration - $(format_timestamp)"
    echo "================================================"
    
    # Mostrar estatísticas do sistema
    show_system_stats
    
    # Mostrar monitoramento detalhado
    show_detailed_monitoring
    
    echo "⏱️  Próxima atualização em ${INTERVAL}s... (Ctrl+C para parar)"
    echo ""
    
    # Aguardar próxima iteração (com possibilidade de interrupção)
    for i in $(seq 1 $INTERVAL); do
        sleep 1
        
        # Verificar se o usuário quer sair
        if read -t 0; then
            read -r input
            if [ "$input" = "q" ] || [ "$input" = "quit" ] || [ "$input" = "exit" ]; then
                cleanup
            fi
        fi
    done
done
