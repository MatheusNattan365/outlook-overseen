# Autenticação - Fluxos Delegated vs Application

Este documento descreve os dois fluxos de autenticação disponíveis na aplicação.

## 📋 Visão Geral

A aplicação suporta dois tipos de autenticação com Microsoft Graph:

1. **Delegated Permissions** - Requer login do usuário
2. **Application Permissions** - Não requer login do usuário

## 🔐 Fluxo Delegated (Delegated Permissions)

### Características
- ✅ Requer que o usuário faça login com sua conta Microsoft
- ✅ O usuário concede permissões à aplicação
- ✅ Acessa recursos em nome do usuário autenticado
- ⚠️ Limitações: Não pode acessar todos os recursos da organização

### Configuração no Azure AD
- **Delegated Permissions**: `Mail.Read`
- **Redirect URI**: `{PUBLIC_BASE_URL}/auth/callback`
- Não requer Client Secret (usa Public Client)

### Como Usar

```bash
npm run dev:delegated
```

Ou:

```bash
AUTH_FLOW=delegated npm run dev
```

### Fluxo de Autenticação

1. Usuário acessa `/auth/login`
2. É redirecionado para o login da Microsoft
3. Usuário faz login e concede permissões
4. Microsoft redireciona para `/auth/callback`
5. Aplicação obtém o token de acesso
6. Aplicação pode acessar recursos em nome do usuário

### Endpoints Disponíveis

- `GET /auth/login` - Inicia o fluxo de login
- `GET /auth/callback` - Processa o callback OAuth
- `GET /auth/status` - Verifica status da autenticação

## 🏢 Fluxo Application (Application Permissions)

### Características
- ✅ Não requer login do usuário
- ✅ Usa credenciais da aplicação (Client ID + Secret)
- ✅ Pode acessar recursos sem contexto de usuário
- ✅ Ideal para aplicações de serviço/daemon
- ⚠️ Requer admin consent no Azure AD

### Configuração no Azure AD
- **Application Permissions**: `Mail.Read`
- **Admin Consent**: Obrigatório
- Requer Client Secret

### Como Usar

```bash
npm run dev:application
```

Ou:

```bash
AUTH_FLOW=application npm run dev
```

### Fluxo de Autenticação

1. Aplicação usa Client ID + Client Secret
2. Obtém token automaticamente via `acquireTokenByClientCredential`
3. Não requer interação do usuário
4. Funciona imediatamente após o startup

### Endpoints usados

- **Application permissions**: Usa `/users/{userId}` nos endpoints do Microsoft Graph
- **Delegated permissions**: Usa `/me` nos endpoints do Microsoft Graph

> **Importante**: Com Application permissions, você deve especificar o usuário explicitamente usando `TARGET_USER` no arquivo `.env`.

## 🔄 Diferenças Principais

| Aspecto | Delegated | Application |
|---------|-----------|-------------|
| Login do Usuário | ✅ Obrigatório | ❌ Não necessário |
| Client Secret | ❌ Não requer | ✅ Obrigatório |
| Admin Consent | ⚠️ Pode ser necessário | ✅ Sempre obrigatório |
| Acesso sem usuário | ❌ Não | ✅ Sim |
| Limitações de permissão | ⚠️ Sim | ❌ Não |

## ⚙️ Configuração

### Variável de Ambiente

```env
AUTH_FLOW=delegated  # ou "application"
```

### Verificar Fluxo Ativo

```bash
curl http://localhost:3000/auth/flow
```

Resposta para delegated:
```json
{
  "flow": "delegated",
  "message": "Delegated permissions flow - login required"
}
```

Resposta para application:
```json
{
  "flow": "application",
  "message": "Application permissions flow - no login required"
}
```

## 🚀 Recomendações

### Use Delegated Quando:
- Precisa acessar recursos específicos de um usuário
- A aplicação será usada por usuários finais
- Você quer que cada usuário veja apenas seus próprios dados

### Use Application Quando:
- Precisa acessar recursos sem contexto de usuário
- É uma aplicação de serviço/daemon
- Precisa acessar recursos administrativos
- A aplicação processa dados de múltiplos usuários

## 🔧 Troubleshooting

### Erro: "No user account found"
**Causa**: Você está usando `AUTH_FLOW=delegated` mas não fez login
**Solução**: Acesse `/auth/login` para fazer login

### Erro: "This endpoint is not available for application permissions flow"
**Causa**: Você está tentando acessar `/auth/login` ou `/auth/callback` com `AUTH_FLOW=application`
**Solução**: Esses endpoints não são necessários para application flow

### Erro: "Application permissions authentication failed"
**Causa**: Client Secret incorreto ou permissões não concedidas
**Solução**: Verifique CLIENT_SECRET e admin consent no Azure AD

### Erro: "MailboxInfoStale" (503)
**Causa**: Erro temporário do Microsoft Exchange durante reorganização de mailbox
**Solução**: O sistema automaticamente retenta com backoff exponencial (1s, 2s, 4s). Se persistir, aguarde alguns minutos e tente novamente

## 📚 Recursos Adicionais

- [Microsoft Graph Permissions](https://docs.microsoft.com/en-us/graph/permissions-reference)
- [MSAL Node Documentation](https://github.com/AzureAD/microsoft-authentication-library-for-js/tree/dev/lib/msal-node)
