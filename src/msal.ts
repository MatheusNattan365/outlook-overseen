import { ConfidentialClientApplication, PublicClientApplication, AuthenticationResult } from "@azure/msal-node";
import { cfg } from "./config.js";
import { moduleLogger } from "./logger.js";

const log = moduleLogger("msal");

const authority = `https://login.microsoftonline.com/${cfg.TENANT_ID}`;

// Instância para aplicativo confidencial (application permissions)
const confidentialApp = new ConfidentialClientApplication({
  auth: {
    clientId: cfg.CLIENT_ID,
    clientSecret: cfg.CLIENT_SECRET,
    authority: authority
  },
  system: { 
    loggerOptions: { 
      loggerCallback: (level, message, containsPii) => {
        if (containsPii) return;
        log.info({ level, message }, "MSAL log");
      }
    } 
  }
});

// Instância para aplicativo público (delegated permissions)
const publicApp = new PublicClientApplication({
  auth: {
    clientId: cfg.CLIENT_ID,
    authority: "https://login.microsoftonline.com/common" // Use common para contas pessoais
  },
  system: { 
    loggerOptions: { 
      loggerCallback: (level, message, containsPii) => {
        if (containsPii) return;
        log.info({ level, message }, "MSAL log");
      }
    } 
  }
});

// Cache para armazenar tokens
let cachedToken: string | null = null;
let tokenExpiry: number = 0;

export async function getGraphToken(): Promise<string> {
  try {
    // Verifica se temos um token válido em cache
    if (cachedToken && Date.now() < tokenExpiry) {
      return cachedToken;
    }

    let result: AuthenticationResult | null = null;

    if (cfg.AUTH_FLOW === "application") {
      // Application permissions flow
      log.info("Using application permissions flow");
      result = await confidentialApp.acquireTokenByClientCredential({
        scopes: ["https://graph.microsoft.com/.default"]
      });
    } else {
      // Delegated permissions flow
      log.info("Using delegated permissions flow");
      const accounts = await publicApp.getTokenCache().getAllAccounts();
      
      if (accounts.length === 0) {
        throw new Error("No user account found. Please login first using the login endpoint.");
      }

      const account = accounts[0];
      result = await publicApp.acquireTokenSilent({
        scopes: ["https://graph.microsoft.com/Mail.Read"],
        account: account
      });
    }

    if (!result?.accessToken) {
      throw new Error("No access token received from Microsoft Graph");
    }

    // Cache o token
    cachedToken = result.accessToken;
    tokenExpiry = result.expiresOn?.getTime() || Date.now() + 3600000; // 1 hora

    return result.accessToken;
  } catch (error) {
    log.error({ error }, "Failed to get Graph token");
    throw new Error(`Failed to get Graph token: ${error}`);
  }
}

// Função para iniciar o fluxo de login (apenas para delegated flow)
export async function initiateLogin(): Promise<string> {
  if (cfg.AUTH_FLOW === "application") {
    throw new Error("Login endpoint is not available for application permissions flow");
  }

  try {
    const loginUrl = await publicApp.getAuthCodeUrl({
      scopes: ["https://graph.microsoft.com/Mail.Read"],
      redirectUri: `${cfg.PUBLIC_BASE_URL}/auth/callback`,
      prompt: "select_account" // Força seleção de conta
    });
    
    return loginUrl;
  } catch (error) {
    log.error({ error }, "Failed to initiate login");
    throw error;
  }
}

// Função para processar o callback de autenticação (apenas para delegated flow)
export async function handleAuthCallback(code: string): Promise<void> {
  if (cfg.AUTH_FLOW === "application") {
    throw new Error("Auth callback is not available for application permissions flow");
  }

  try {
    const result = await publicApp.acquireTokenByCode({
      scopes: ["https://graph.microsoft.com/Mail.Read"],
      code: code,
      redirectUri: `${cfg.PUBLIC_BASE_URL}/auth/callback`
    });

    if (result?.accessToken) {
      cachedToken = result.accessToken;
      tokenExpiry = result.expiresOn?.getTime() || Date.now() + 3600000;
      log.info("User authenticated successfully");
    }
  } catch (error) {
    log.error({ error }, "Failed to handle auth callback");
    throw error;
  }
}

export function getAuthFlow(): "delegated" | "application" {
  return cfg.AUTH_FLOW;
}
