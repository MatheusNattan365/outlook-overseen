#!/bin/bash

# 🧪 Script de Teste Multi-Usuários - Sistema Multi-Tenant
# Testa o sistema com múltiplos usuários simultaneamente

set -e

# ========================================
# CONFIGURAÇÕES
# ========================================

BASE_URL="${1:-http://localhost:3000}"

# Lista de usuários de teste
USERS=(
    "user001:joao@empresa.com"
    "user002:maria@empresa.com"
    "user003:pedro@empresa.com"
    "user004:ana@empresa.com"
    "user005:carlos@empresa.com"
)

# Cores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
PURPLE='\033[0;35m'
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

log_user() {
    echo -e "${PURPLE}👤 $1${NC}"
}

# Função para testar um usuário específico
test_user() {
    local user_info="$1"
    local user_id="${user_info%:*}"
    local email="${user_info#*:}"
    
    log_user "Testando usuário: $user_id ($email)"
    
    # 1. Criar integração
    log_info "  Criando integração..."
    local create_response
    create_response=$(curl -s -X POST "$BASE_URL/api/integrations" \
        -H "Content-Type: application/json" \
        -d "{\"userId\": \"$user_id\", \"email\": \"$email\"}")
    
    if echo "$create_response" | jq -e '.success == true' > /dev/null; then
        local integration_id
        integration_id=$(echo "$create_response" | jq -r '.integrationId')
        log_success "  Integração criada: ${integration_id:0:20}..."
        
        # 2. Listar pastas
        log_info "  Listando pastas..."
        local folders_response
        folders_response=$(curl -s "$BASE_URL/api/integrations/$integration_id/folders?userId=$user_id")
        
        if echo "$folders_response" | jq -e '.success == true' > /dev/null; then
            local folder_count
            folder_count=$(echo "$folders_response" | jq '.folders | length')
            log_success "  $folder_count pastas encontradas"
            
            # Obter ID da Inbox
            local inbox_id
            inbox_id=$(echo "$folders_response" | jq -r '.folders[] | select(.wellKnownName == "inbox") | .id')
            
            # Fallback: buscar por nome se wellKnownName não funcionar
            if [ "$inbox_id" = "null" ] || [ -z "$inbox_id" ]; then
                inbox_id=$(echo "$folders_response" | jq -r '.folders[] | select(.displayName | test("Inbox|Caixa de Entrada"; "i")) | .id')
            fi
            
            if [ "$inbox_id" != "null" ] && [ -n "$inbox_id" ]; then
                # 3. Ativar monitoramento
                log_info "  Ativando monitoramento..."
                local activate_response
                activate_response=$(curl -s -X POST "$BASE_URL/api/integrations/$integration_id/activate" \
                    -H "Content-Type: application/json" \
                    -d "{
                        \"userId\": \"$user_id\",
                        \"selectedFolders\": [
                            {
                                \"folderId\": \"$inbox_id\",
                                \"folderName\": \"Inbox\"
                            }
                        ]
                    }")
                
                if echo "$activate_response" | jq -e '.success == true' > /dev/null; then
                    log_success "  Monitoramento ativado"
                    
                    # 4. Verificar status
                    log_info "  Verificando status..."
                    local status_response
                    status_response=$(curl -s "$BASE_URL/api/integrations/$integration_id/status?userId=$user_id")
                    
                    if echo "$status_response" | jq -e '.success == true' > /dev/null; then
                        local active subs_count
                        active=$(echo "$status_response" | jq -r '.status.active')
                        subs_count=$(echo "$status_response" | jq -r '.status.activeSubscriptionsCount')
                        log_success "  Status: Ativo=$active, Subscriptions=$subs_count"
                        
                        # Salvar informações para cleanup posterior
                        echo "$user_id:$integration_id" >> /tmp/test_integrations.txt
                        
                        return 0
                    else
                        log_error "  Falha ao verificar status"
                    fi
                else
                    log_error "  Falha ao ativar monitoramento"
                fi
            else
                log_error "  Inbox não encontrada"
            fi
        else
            log_error "  Falha ao listar pastas"
        fi
    else
        local error_msg
        error_msg=$(echo "$create_response" | jq -r '.error // "Erro desconhecido"')
        log_error "  Falha ao criar integração: $error_msg"
    fi
    
    return 1
}

# Função para limpar integrações de teste
cleanup_test_integrations() {
    log_header "🧹 Limpando integrações de teste..."
    
    if [ -f /tmp/test_integrations.txt ]; then
        while IFS=':' read -r user_id integration_id; do
            log_info "Removendo integração $integration_id do usuário $user_id"
            
            local delete_response
            delete_response=$(curl -s -X DELETE "$BASE_URL/api/integrations/$integration_id" \
                -H "Content-Type: application/json" \
                -d "{\"userId\": \"$user_id\"}")
            
            if echo "$delete_response" | jq -e '.success == true' > /dev/null; then
                log_success "Integração removida com sucesso"
            else
                log_warning "Falha ao remover integração (pode já ter sido removida)"
            fi
        done < /tmp/test_integrations.txt
        
        rm -f /tmp/test_integrations.txt
    else
        log_info "Nenhuma integração de teste para limpar"
    fi
}

# Função para mostrar estatísticas finais
show_final_stats() {
    log_header "📊 Estatísticas Finais"
    
    for user_info in "${USERS[@]}"; do
        local user_id="${user_info%:*}"
        local email="${user_info#*:}"
        
        log_info "Verificando usuário: $user_id"
        
        local integrations_response
        integrations_response=$(curl -s "$BASE_URL/api/integrations/user/$user_id")
        
        if echo "$integrations_response" | jq -e '.success == true' > /dev/null; then
            local count active_count
            count=$(echo "$integrations_response" | jq '.integrations | length')
            active_count=$(echo "$integrations_response" | jq '[.integrations[] | select(.active == true)] | length')
            
            echo "  📊 $count integrações ($active_count ativas)"
        else
            echo "  ❌ Erro ao verificar integrações"
        fi
    done
}

# Função para teste de carga
load_test() {
    log_header "⚡ Teste de Carga - Criação Simultânea"
    
    # Criar arquivo temporário para PIDs
    local pids_file="/tmp/load_test_pids.txt"
    > "$pids_file"
    
    # Iniciar testes em paralelo
    for user_info in "${USERS[@]}"; do
        test_user "$user_info" &
        echo $! >> "$pids_file"
    done
    
    # Aguardar todos os processos terminarem
    log_info "Aguardando conclusão de todos os testes..."
    while IFS= read -r pid; do
        wait "$pid"
    done < "$pids_file"
    
    rm -f "$pids_file"
    log_success "Todos os testes paralelos concluídos"
}

# Função para teste sequencial
sequential_test() {
    log_header "🔄 Teste Sequencial"
    
    local success_count=0
    local total_count=${#USERS[@]}
    
    for user_info in "${USERS[@]}"; do
        if test_user "$user_info"; then
            success_count=$((success_count + 1))
        fi
        echo ""
        sleep 1  # Pequena pausa entre testes
    done
    
    log_header "📊 Resultado do Teste Sequencial"
    log_info "Sucessos: $success_count/$total_count"
    
    if [ $success_count -eq $total_count ]; then
        log_success "Todos os testes passaram! 🎉"
    else
        log_warning "Alguns testes falharam"
    fi
}

# Função para mostrar ajuda
show_help() {
    echo "🧪 Teste Multi-Usuários - Sistema Multi-Tenant"
    echo ""
    echo "Uso: $0 [BASE_URL] [MODO]"
    echo ""
    echo "Parâmetros:"
    echo "  BASE_URL  - URL base da API (padrão: http://localhost:3000)"
    echo "  MODO      - Modo de teste: sequential, parallel, cleanup, stats"
    echo ""
    echo "Modos disponíveis:"
    echo "  sequential - Testa usuários um por vez (padrão)"
    echo "  parallel   - Testa todos os usuários simultaneamente"
    echo "  cleanup    - Remove todas as integrações de teste"
    echo "  stats      - Mostra estatísticas dos usuários"
    echo ""
    echo "Exemplos:"
    echo "  $0                                    # Teste sequencial"
    echo "  $0 http://localhost:3000 parallel    # Teste paralelo"
    echo "  $0 http://localhost:3000 cleanup     # Limpar testes"
    echo ""
}

# ========================================
# SCRIPT PRINCIPAL
# ========================================

MODE="${2:-sequential}"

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

# Header
log_header "🧪 Teste Multi-Usuários - Sistema Multi-Tenant"
log_header "=============================================="
echo ""
log_info "API: $BASE_URL"
log_info "Modo: $MODE"
log_info "Usuários de teste: ${#USERS[@]}"
echo ""

# Verificar conectividade
log_info "Verificando conectividade com a API..."
if ! curl -s "$BASE_URL/health" > /dev/null; then
    log_error "Não foi possível conectar com a API em $BASE_URL"
    log_info "Certifique-se de que a aplicação está rodando"
    exit 1
fi
log_success "Conectividade OK"
echo ""

# Executar modo selecionado
case "$MODE" in
    "sequential")
        sequential_test
        ;;
    "parallel")
        load_test
        ;;
    "cleanup")
        cleanup_test_integrations
        ;;
    "stats")
        show_final_stats
        ;;
    *)
        log_error "Modo inválido: $MODE"
        log_info "Modos válidos: sequential, parallel, cleanup, stats"
        exit 1
        ;;
esac

echo ""

# Mostrar estatísticas finais (exceto no modo cleanup)
if [ "$MODE" != "cleanup" ]; then
    show_final_stats
    echo ""
    
    log_header "🧹 Limpeza"
    log_info "Para limpar as integrações de teste, execute:"
    echo "  $0 $BASE_URL cleanup"
fi

log_success "Teste concluído!"
