# 📁 Gerenciamento de Pastas - Guia Completo

## 🎯 Visão Geral

O sistema permite monitorar múltiplas pastas de email além da Inbox padrão. Você pode escolher quais pastas monitorar e o sistema criará subscriptions separadas para cada uma.

## 🚀 Como Usar

### 1. Listar Pastas Disponíveis

```bash
# Listar todas as pastas
curl http://localhost:3000/folders

# Apenas pastas bem conhecidas (Inbox, Sent Items, etc.)
curl http://localhost:3000/folders/well-known

# Hierarquia formatada
curl http://localhost:3000/folders/hierarchy
```

**Resposta exemplo:**
```json
{
  "folders": [
    {
      "id": "AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQwAAAA=",
      "displayName": "Inbox",
      "wellKnownName": "inbox",
      "unreadItemCount": 5,
      "totalItemCount": 127
    },
    {
      "id": "AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQsAAAA=",
      "displayName": "Sent Items",
      "wellKnownName": "sentitems",
      "unreadItemCount": 0,
      "totalItemCount": 89
    }
  ]
}
```

### 2. Buscar Pasta por Nome

```bash
# Buscar por nome
curl http://localhost:3000/folders/search/Inbox
curl http://localhost:3000/folders/search/Sent%20Items

# Buscar pasta personalizada
curl http://localhost:3000/folders/search/Projetos
```

### 3. Validar Pasta para Monitoramento

```bash
# Validar se uma pasta pode ser monitorada
curl http://localhost:3000/folders/{FOLDER_ID}/validate
```

**Resposta:**
```json
{
  "valid": true,
  "folder": {
    "id": "...",
    "displayName": "Inbox",
    "unreadItemCount": 5
  }
}
```

## ⚙️ Configuração

### Método 1: Variável de Ambiente

```bash
# Monitorar apenas Inbox (padrão)
MONITOR_FOLDERS=Inbox

# Monitorar múltiplas pastas por nome
MONITOR_FOLDERS=Inbox,Sent Items,Drafts

# Monitorar usando IDs de pasta
MONITOR_FOLDERS=AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQwAAAA=,AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQsAAAA=

# Misturar nomes e IDs
MONITOR_FOLDERS=Inbox,Projetos,AQMkADAwATYwMAItOTRkOS0zY2ZiLTAwAi0wMAoALgAAA9MmGHt4b1pMqqoAsMmgtWalAQAUKEpnQ_gKQq4CeBbpm3_tAAACAQ4AAAA=
```

### Método 2: Arquivo .env

```env
# Pastas para monitorar (separadas por vírgula)
MONITOR_FOLDERS=Inbox,Sent Items,Drafts,Projetos
```

## 📊 Endpoints da API

### GET /folders
Lista todas as pastas disponíveis com detalhes completos.

### GET /folders/well-known
Lista apenas pastas bem conhecidas (Inbox, Sent Items, Drafts, etc.).

### GET /folders/hierarchy
Retorna hierarquia de pastas formatada para visualização.

### GET /folders/search/:name
Busca pasta por nome (case-insensitive).

### GET /folders/:id/validate
Valida se uma pasta pode ser monitorada.

### GET /folders/subscriptions/status
Mostra status das subscriptions por pasta.

## 🔄 Fluxo de Funcionamento

### 1. Inicialização
```
Sistema inicia → Lê MONITOR_FOLDERS → Resolve nomes para IDs → Cria subscriptions
```

### 2. Resolução de Pastas
```typescript
// O sistema automaticamente:
// 1. Tenta usar como ID direto
// 2. Se falhar, busca por nome
// 3. Valida se pode ser monitorada
// 4. Cria subscription se válida
```

### 3. Monitoramento
```
Pasta 1 → Subscription 1 → Webhook → Processamento
Pasta 2 → Subscription 2 → Webhook → Processamento  
Pasta 3 → Subscription 3 → Webhook → Processamento
```

## 🛡️ Validações e Restrições

### Pastas Permitidas
- ✅ Inbox
- ✅ Sent Items  
- ✅ Drafts
- ✅ Pastas personalizadas
- ✅ Subpastas

### Pastas Não Permitidas
- ❌ Deleted Items (Lixeira)
- ❌ Outbox
- ❌ Junk Email (algumas configurações)

### Validação Automática
```typescript
// O sistema verifica automaticamente:
// - Se a pasta existe
// - Se tem permissão de acesso
// - Se não é uma pasta restrita
// - Se pode receber subscriptions
```

## 📈 Monitoramento e Status

### Verificar Status das Subscriptions

```bash
curl http://localhost:3000/folders/subscriptions/status
```

**Resposta:**
```json
{
  "multiFolder": true,
  "subscriptions": [
    {
      "folderId": "...",
      "folderName": "Inbox",
      "subscriptionId": "...",
      "expiresAt": "2024-01-15T12:00:00Z",
      "status": "active"
    },
    {
      "folderId": "...",
      "folderName": "Projetos",
      "subscriptionId": "...",
      "expiresAt": "2024-01-15T12:00:00Z",
      "status": "active"
    }
  ]
}
```

### Logs de Monitoramento

```bash
# O sistema registra:
[INFO] Ensuring subscriptions for multiple folders: ["Inbox", "Projetos"]
[INFO] Folders resolved successfully: 2
[INFO] Created subscription for folder: Projetos
[INFO] Using existing subscription for folder: Inbox
[INFO] Multi-folder subscriptions setup complete
```

## 🔧 Troubleshooting

### Pasta não encontrada
```json
{
  "error": "Folder not found",
  "searchTerm": "MinhasPastas"
}
```
**Solução**: Verifique o nome exato da pasta ou use o ID.

### Pasta não pode ser monitorada
```json
{
  "valid": false,
  "reason": "Folder 'Deleted Items' is not suitable for monitoring"
}
```
**Solução**: Escolha uma pasta diferente.

### Subscription falhou
```
[ERROR] Failed to ensure subscription for folder: Projetos
```
**Solução**: Verifique permissões e se a pasta ainda existe.

## 💡 Exemplos Práticos

### Cenário 1: Monitorar Inbox + Projetos
```bash
# 1. Descobrir ID da pasta Projetos
curl http://localhost:3000/folders/search/Projetos

# 2. Configurar no .env
MONITOR_FOLDERS=Inbox,Projetos

# 3. Reiniciar aplicação
npm run dev
```

### Cenário 2: Monitorar Múltiplas Pastas de Cliente
```bash
# 1. Listar todas as pastas
curl http://localhost:3000/folders/hierarchy

# 2. Escolher pastas relevantes
MONITOR_FOLDERS=Inbox,Cliente A,Cliente B,Suporte

# 3. Verificar status
curl http://localhost:3000/folders/subscriptions/status
```

### Cenário 3: Migrar de Single para Multi-Folder
```bash
# Antes: apenas Inbox
MONITOR_FOLDERS=Inbox

# Depois: múltiplas pastas
MONITOR_FOLDERS=Inbox,Sent Items,Drafts,Projetos

# O sistema automaticamente:
# - Mantém subscription da Inbox
# - Cria novas para as outras pastas
# - Remove subscriptions não utilizadas
```

## 🚀 Próximos Passos

1. **Descobrir pastas**: `GET /folders/hierarchy`
2. **Escolher pastas**: Anotar nomes ou IDs
3. **Configurar**: Atualizar `MONITOR_FOLDERS`
4. **Testar**: Verificar status das subscriptions
5. **Monitorar**: Acompanhar logs de funcionamento

## 📝 Notas Importantes

- **Limite de Subscriptions**: Microsoft Graph tem limite de subscriptions por app
- **Renovação Automática**: Todas as subscriptions são renovadas automaticamente
- **Cleanup Automático**: Subscriptions não utilizadas são removidas
- **Fallback**: Se uma pasta falhar, as outras continuam funcionando
