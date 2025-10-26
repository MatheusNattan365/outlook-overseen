# 🔐 Guia de Consentimento Admin - Como Automatizar

## ⚠️ Limitação Importante

**Não é possível automatizar 100% o consentimento de admin.** A Microsoft exige decisão manual por razões de segurança. Isso é intencional e não pode ser contornado.

## ✅ O que PODEMOS automatizar

1. **Geração de links de consentimento**
2. **Envio de emails com links**
3. **Tracking de status de consentimento**
4. **Facilitar o processo para o admin**

## 🚀 Como Usar

### Opção 1: Gerar Link Manualmente

Acesse o endpoint para obter o link:

```bash
curl http://localhost:3000/auth/admin-consent-link
```

Resposta:
```json
{
  "consentUrl": "https://login.microsoftonline.com/.../adminconsent?...",
  "instructions": "Admin should visit this URL to grant permissions",
  "redirectUri": "https://seu-app.com/auth/admin-callback"
}
```

### Opção 2: Criar Fluxo de Onboarding

```typescript
// Exemplo de integração em seu frontend
app.get('/onboarding/start', async (req, res) => {
  // 1. Obter link de consentimento
  const consentResponse = await fetch('http://localhost:3000/auth/admin-consent-link');
  const { consentUrl } = await consentResponse.json();
  
  // 2. Enviar email para admin
  await sendEmail({
    to: 'admin@empresa.com',
    subject: 'Aprovação necessária para monitoramento',
    html: `
      <h2>Aprovação Necessária</h2>
      <p>Você precisa aprovar o acesso ao monitoramento de email.</p>
      <a href="${consentUrl}">Clique aqui para aprovar</a>
    `
  });
  
  res.json({ message: 'Email sent to admin' });
});
```

### Opção 3: Página Web de Onboarding

Crie uma página HTML simples:

```html
<!DOCTYPE html>
<html>
<head>
  <title>Onboarding - Monitoramento de Email</title>
</head>
<body>
  <h1>Bem-vindo ao Monitoramento de Email</h1>
  <p>Para começar, o administrador precisa aprovar o acesso.</p>
  
  <button onclick="requestAdminConsent()">Solicitar Aprovação</button>
  
  <div id="result"></div>
  
  <script>
    async function requestAdminConsent() {
      const response = await fetch('/auth/admin-consent-link');
      const data = await response.json();
      
      // Abre em nova janela
      window.open(data.consentUrl, '_blank');
      
      // Mostra status
      document.getElementById('result').innerHTML = 
        '<p>Aguarde a aprovação do administrador...</p>';
    }
  </script>
</body>
</html>
```

## 📧 Exemplo de Email Automatizado

```typescript
import nodemailer from 'nodemailer';

async function sendConsentEmail(adminEmail: string) {
  // 1. Obter link de consentimento
  const consentResponse = await fetch('http://localhost:3000/auth/admin-consent-link');
  const { consentUrl } = await consentResponse.json();
  
  // 2. Configurar transporter
  const transporter = nodemailer.createTransport({
    // Configuração SMTP
  });
  
  // 3. Enviar email
  await transporter.sendMail({
    to: adminEmail,
    subject: 'Aprovação necessária - Monitoramento de Email',
    html: `
      <h2>Aprovação Necessária</h2>
      <p>Olá,</p>
      <p>Você precisa aprovar o acesso ao sistema de monitoramento de email.</p>
      <p><a href="${consentUrl}" style="background: #0078d4; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Aprovar Acesso</a></p>
      <p>Ou copie e cole este link:</p>
      <p>${consentUrl}</p>
      <p>Este link expira em 24 horas.</p>
    `
  });
}
```

## 🔄 Fluxo Completo de Onboarding

```mermaid
sequenceDiagram
    participant Cliente
    participant Sistema
    participant Admin
    participant Microsoft

    Cliente->>Sistema: Solicita onboarding
    Sistema->>Sistema: Gera link de consentimento
    Sistema->>Admin: Envia email com link
    Admin->>Microsoft: Acessa link
    Microsoft->>Admin: Solicita aprovação
    Admin->>Microsoft: Aprova
    Microsoft->>Sistema: Redirect para /auth/admin-callback
    Sistema->>Cliente: Confirma ativação
```

## 📊 Endpoints Disponíveis

### GET /auth/admin-consent-link

Gera link de consentimento admin.

**Resposta:**
```json
{
  "consentUrl": "https://login.microsoftonline.com/.../adminconsent?...",
  "instructions": "Admin should visit this URL to grant permissions",
  "redirectUri": "https://seu-app.com/auth/admin-callback"
}
```

### GET /auth/admin-callback

Callback após consentimento (chamado pela Microsoft).

**Query params:**
- `admin_consent`: "True" ou "False"
- `tenant`: ID do tenant
- `error`: Código de erro (se houver)
- `error_description`: Descrição do erro (se houver)

**Resposta de sucesso:**
```json
{
  "success": true,
  "message": "Admin consent granted successfully!",
  "tenant": "tenant-id"
}
```

## 🛡️ Segurança

### Boas Práticas

1. **Nunca** armazene senhas ou credenciais do admin
2. **Sempre** valide o callback da Microsoft
3. **Use HTTPS** em produção
4. **Expire** links após 24 horas
5. **Log** todos os consentimentos

### Exemplo de Validação

```typescript
app.get("/auth/admin-callback", (req, res) => {
  const { admin_consent, tenant, error } = req.query;
  
  // Validar origin
  const origin = req.headers.origin;
  if (!isValidOrigin(origin)) {
    return res.status(403).json({ error: "Invalid origin" });
  }
  
  // Log para auditoria
  auditLog({
    action: 'admin_consent',
    tenant,
    success: admin_consent === "True",
    ip: req.ip,
    timestamp: new Date()
  });
  
  // Processar consentimento
  // ...
});
```

## 🔍 Troubleshooting

### Admin não recebe email

1. Verifique spam/lixo eletrônico
2. Valide configuração SMTP
3. Teste link manualmente
4. Verifique logs do servidor

### Link não funciona

1. Verifique se `PUBLIC_BASE_URL` está correto
2. Certifique-se de que está usando HTTPS em produção
3. Verifique se o redirect URI está configurado no Azure Portal

### Consentimento não é refletido

1. Aguarde alguns minutos (sincronização)
2. Verifique logs em `/debug/list-subscriptions`
3. Reinicie a aplicação se necessário

## 📝 Exemplo Completo

Veja a pasta `examples/` para exemplos completos de integração.
