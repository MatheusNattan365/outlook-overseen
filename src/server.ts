import { buildApp } from "./app.js";
import { cfg } from "./config.js";
import { moduleLogger } from "./logger.js";
import { ensureSubscription, autoRenewLoop } from "./subscriptions.js";
import { startWorker, stopWorker } from "./jobs/processor.js";
import { getAuthFlow } from "./msal.js";
import { connectToMongoDB, disconnectFromMongoDB } from "./database/connection.js";
import { integrationService } from "./services/IntegrationService.js";

const log = moduleLogger("server");

const app = buildApp();
const server = app.listen(cfg.PORT, async () => {
  log.info({ port: cfg.PORT, mode: cfg.MULTI_TENANT_MODE ? 'multi-tenant' : 'single-tenant' }, "HTTP server started");
  
  const authFlow = getAuthFlow();
  log.info({ authFlow }, `Using ${authFlow} permissions flow`);
  
  if (cfg.MULTI_TENANT_MODE) {
    // Multi-tenant mode
    log.info("Multi-tenant mode enabled");
    
    if (cfg.MONGODB_URI) {
      try {
        await connectToMongoDB(cfg.MONGODB_URI);
        log.info("Connected to MongoDB Atlas");
        
        // Start subscription renewal service for multi-tenant
        setInterval(async () => {
          try {
            await integrationService.renewExpiredSubscriptions();
          } catch (error) {
            log.error({ error }, "Failed to renew expired subscriptions");
          }
        }, 30 * 60 * 1000); // Every 30 minutes
        
        log.info("Multi-tenant subscription renewal service started");
        
      } catch (error) {
        log.error({ error }, "Failed to connect to MongoDB - multi-tenant features disabled");
      }
    } else {
      log.warn("MONGODB_URI not configured - multi-tenant features disabled");
    }
    
    // Start worker for multi-tenant message processing
    startWorker();
    
  } else {
    // Single-tenant mode (legacy)
    log.info("Single-tenant mode - using legacy configuration");
    
    if (!cfg.TARGET_USER) {
      log.error("TARGET_USER is required for single-tenant mode");
      process.exit(1);
    }
    
    if (authFlow === "delegated") {
      log.info({ loginUrl: `${cfg.PUBLIC_BASE_URL}/auth/login` }, "Please login first to use the application");
    } else {
      log.info("Using application permissions - automatic authentication enabled");
    }
    
    try {
      await ensureSubscription();
      autoRenewLoop();
      startWorker();
    } catch (e) {
      const error = e instanceof Error ? e : new Error(String(e));
      const message = error.message;
      
      if (authFlow === "delegated" && message?.includes("No user account found")) {
        log.warn({ loginUrl: `${cfg.PUBLIC_BASE_URL}/auth/login` }, "User not authenticated. Please login first.");
        log.info("Application is running but requires user authentication.");
      } else if (authFlow === "application") {
        log.error({ err: error }, "Application permissions authentication failed");
        log.fatal({ err: error }, "Startup failure");
        process.exit(1);
      } else {
        log.fatal({ err: error }, "Startup failure");
        process.exit(1);
      }
    }
  }
});

// Graceful shutdown
async function shutdown(sig: string) {
  log.warn({ sig }, "Shutting down...");
  stopWorker();
  
  if (cfg.MULTI_TENANT_MODE) {
    try {
      await disconnectFromMongoDB();
      log.info("Disconnected from MongoDB");
    } catch (error) {
      log.error({ error }, "Error disconnecting from MongoDB");
    }
  }
  
  server.close(() => {
    log.info("HTTP server closed");
    process.exit(0);
  });
  setTimeout(() => {
    log.error("Force exit after timeout");
    process.exit(1);
  }, 10_000).unref();
}

["SIGINT","SIGTERM"].forEach(s => process.on(s, () => shutdown(s)));
