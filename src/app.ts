import express from "express";
import { httpLogger, moduleLogger } from "./logger.js";
import { router as webhook } from "./webhook.js";
import { syncSinceLast, initialDeltaSync } from "./delta.js";
import { initiateLogin, handleAuthCallback, getAuthFlow } from "./msal.js";
import { cfg } from "./config.js";
import { cleanupAllSubscriptions } from "./subscriptions.js";
import { integrationsRouter } from "./routes/integrations.js";
import { connectToMongoDB, getConnectionStatus } from "./database/connection.js";

const log = moduleLogger("app");

export function buildApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));
  app.use(httpLogger);

  app.get("/health", (_req, res) => {
    const dbStatus = cfg.MULTI_TENANT_MODE ? getConnectionStatus() : true;
    res.status(200).json({ 
      ok: true,
      mode: cfg.MULTI_TENANT_MODE ? 'multi-tenant' : 'single-tenant',
      database: cfg.MULTI_TENANT_MODE ? (dbStatus ? 'connected' : 'disconnected') : 'not-required'
    });
  });

  // Endpoint para verificar o fluxo de autenticação ativo
  app.get("/auth/flow", (_req, res) => {
    res.json({ 
      flow: getAuthFlow(),
      message: getAuthFlow() === "application" 
        ? "Application permissions flow - no login required" 
        : "Delegated permissions flow - login required"
    });
  });

  // Endpoint para iniciar o login (apenas delegated flow)
  app.get("/auth/login", async (req, res) => {
    if (getAuthFlow() === "application") {
      return res.status(400).json({ 
        error: "This endpoint is not available for application permissions flow",
        currentFlow: "application",
        message: "Application permissions flow does not require user login. Authentication happens automatically."
      });
    }

    try {
      const loginUrl = await initiateLogin();
      res.redirect(loginUrl);
    } catch (error) {
      log.error({ error }, "Failed to initiate login");
      res.status(500).json({ error: "Failed to initiate login" });
    }
  });
  
  // Callback do OAuth (apenas delegated flow)
  app.get("/auth/callback", async (req, res) => {
    if (getAuthFlow() === "application") {
      return res.status(400).json({ 
        error: "This endpoint is not available for application permissions flow",
        currentFlow: "application"
      });
    }

    try {
      const { code, error, error_description } = req.query;
      
      // Log para debug
      log.info({ code, error, error_description, query: req.query }, "Auth callback received");
      
      if (error) {
        log.error({ error, error_description, fullQuery: req.query }, "OAuth error from Microsoft");
        return res.status(400).json({ 
          error: "OAuth error", 
          details: error_description || error,
          fullQuery: req.query
        });
      }
      
      if (!code) {
        return res.status(400).json({ error: "Authorization code not provided" });
      }
      
      await handleAuthCallback(code as string);
      res.json({ message: "Authentication successful! You can now use the application." });
    } catch (error) {
      log.error({ error }, "Failed to handle auth callback");
      res.status(500).json({ error: "Authentication failed" });
    }
  });
  
  // Endpoint para verificar status de autenticação
  app.get("/auth/status", async (req, res) => {
    try {
      const { getGraphToken } = await import("./msal.js");
      await getGraphToken();
      res.json({ 
        authenticated: true,
        flow: getAuthFlow()
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      res.json({ 
        authenticated: false, 
        error: errorMessage,
        flow: getAuthFlow()
      });
    }
  });

  // Endpoint para gerar link de consentimento admin
  app.get("/auth/admin-consent-link", (_req, res) => {
    const consentUrl = `https://login.microsoftonline.com/${cfg.TENANT_ID}/adminconsent?client_id=${cfg.CLIENT_ID}&redirect_uri=${cfg.PUBLIC_BASE_URL}/auth/admin-callback`;
    
    res.json({ 
      consentUrl,
      instructions: "Admin should visit this URL to grant permissions",
      redirectUri: `${cfg.PUBLIC_BASE_URL}/auth/admin-callback`
    });
  });

  // Callback de consentimento admin
  app.get("/auth/admin-callback", (req, res) => {
    const { admin_consent, tenant, error, error_description } = req.query;
    
    if (error) {
      log.error({ error, error_description }, "Admin consent error");
      return res.status(400).json({ 
        error: "Admin consent failed",
        details: error_description || error
      });
    }
    
    if (admin_consent === "True") {
      log.info({ tenant }, "Admin consent granted successfully");
      res.json({ 
        success: true,
        message: "Admin consent granted successfully! You can now use the application.",
        tenant
      });
    } else {
      log.warn({ tenant }, "Admin consent was not granted");
      res.json({ 
        success: false,
        message: "Admin consent was not granted"
      });
    }
  });

  // endpoint opcional: força um delta sync manual (debug)
  app.post("/debug/delta-sync", async (_req, res) => {
    await initialDeltaSync();
    const { changes } = await syncSinceLast();
    log.info({ count: changes.length }, "Manual delta sync");
    res.json({ fetched: changes.length });
  });

  // endpoint para limpar todas as subscriptions (debug/cleanup)
  app.post("/debug/cleanup-subscriptions", async (_req, res) => {
    try {
      await cleanupAllSubscriptions();
      log.info("All subscriptions cleaned up");
      res.json({ message: "All subscriptions cleaned up successfully" });
    } catch (error) {
      log.error({ error }, "Failed to cleanup subscriptions");
      res.status(500).json({ error: "Failed to cleanup subscriptions" });
    }
  });

  // endpoint para listar todas as subscriptions (debug)
  app.get("/debug/list-subscriptions", async (_req, res) => {
    try {
      const { listSubscriptions } = await import("./graph.js");
      const subscriptions = await listSubscriptions();
      res.json(subscriptions);
    } catch (error) {
      log.error({ error }, "Failed to list subscriptions");
      res.status(500).json({ error: "Failed to list subscriptions" });
    }
  });

  // Endpoints para gerenciamento de pastas
  
  // Listar todas as pastas disponíveis
  app.get("/folders", async (_req, res) => {
    try {
      const { listMailFoldersWithChildren } = await import("./folders.js");
      const folders = await listMailFoldersWithChildren();
      res.json({ folders });
    } catch (error) {
      log.error({ error }, "Failed to list folders");
      res.status(500).json({ error: "Failed to list folders" });
    }
  });

  // Listar apenas pastas bem conhecidas (Inbox, Sent Items, etc.)
  app.get("/folders/well-known", async (_req, res) => {
    try {
      const { getWellKnownFolders } = await import("./folders.js");
      const folders = await getWellKnownFolders();
      res.json({ folders });
    } catch (error) {
      log.error({ error }, "Failed to list well-known folders");
      res.status(500).json({ error: "Failed to list well-known folders" });
    }
  });

  // Obter hierarquia de pastas formatada
  app.get("/folders/hierarchy", async (_req, res) => {
    try {
      const { listMailFoldersWithChildren, formatFoldersHierarchy } = await import("./folders.js");
      const folders = await listMailFoldersWithChildren();
      const hierarchy = formatFoldersHierarchy(folders);
      res.json({ hierarchy, folders });
    } catch (error) {
      log.error({ error }, "Failed to get folders hierarchy");
      res.status(500).json({ error: "Failed to get folders hierarchy" });
    }
  });

  // Buscar pasta por nome
  app.get("/folders/search/:name", async (req, res) => {
    try {
      const { name } = req.params;
      const { findFolderByName } = await import("./folders.js");
      const folder = await findFolderByName(name);
      
      if (folder) {
        res.json({ folder });
      } else {
        res.status(404).json({ error: "Folder not found", searchTerm: name });
      }
    } catch (error) {
      log.error({ error }, "Failed to search folder");
      res.status(500).json({ error: "Failed to search folder" });
    }
  });

  // Validar se uma pasta pode ser monitorada
  app.get("/folders/:id/validate", async (req, res) => {
    try {
      const { id } = req.params;
      const { validateFolderForMonitoring, getFolderDetails } = await import("./folders.js");
      
      const validation = await validateFolderForMonitoring(id);
      
      if (validation.valid) {
        const folder = await getFolderDetails(id);
        res.json({ valid: true, folder });
      } else {
        res.json({ valid: false, reason: validation.reason });
      }
    } catch (error) {
      log.error({ error }, "Failed to validate folder");
      res.status(500).json({ error: "Failed to validate folder" });
    }
  });

  // Status das subscriptions por pasta (se usando multi-folder)
  app.get("/folders/subscriptions/status", async (_req, res) => {
    try {
      // Verificar se está usando multi-folder
      if (cfg.MONITOR_FOLDERS.length > 1 || cfg.MONITOR_FOLDERS[0] !== 'Inbox') {
        const { getMultiFolderSubscriptionStatus } = await import("./multi-folder-subscriptions.js");
        const status = getMultiFolderSubscriptionStatus();
        res.json({ multiFolder: true, subscriptions: status });
      } else {
        // Single folder mode
        res.json({ 
          multiFolder: false, 
          message: "Using single folder mode (Inbox only)",
          configuredFolders: cfg.MONITOR_FOLDERS 
        });
      }
    } catch (error) {
      log.error({ error }, "Failed to get folder subscription status");
      res.status(500).json({ error: "Failed to get folder subscription status" });
    }
  });

  // Multi-tenant API routes (apenas se MULTI_TENANT_MODE estiver ativo)
  if (cfg.MULTI_TENANT_MODE) {
    app.use('/api/integrations', integrationsRouter);
    
    // Endpoint para inicializar conexão com MongoDB
    app.post('/api/database/connect', async (_req, res) => {
      try {
        if (!cfg.MONGODB_URI) {
          return res.status(400).json({
            success: false,
            error: 'MONGODB_URI not configured'
          });
        }
        
        await connectToMongoDB(cfg.MONGODB_URI);
        res.json({
          success: true,
          message: 'Connected to MongoDB successfully'
        });
      } catch (error) {
        log.error({ error }, 'Failed to connect to MongoDB');
        res.status(500).json({
          success: false,
          error: 'Failed to connect to MongoDB',
          message: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    });
    
    log.info('Multi-tenant mode enabled - API routes registered');
  } else {
    log.info('Single-tenant mode - using legacy configuration');
  }

  app.use(webhook);
  return app;
}
