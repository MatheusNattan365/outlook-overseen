import { z } from "zod";
import { config } from "dotenv";

config();

const schema = z.object({
  PORT: z.coerce.number().default(3000),
  PUBLIC_BASE_URL: z.string().url(),
  TENANT_ID: z.string().min(1),
  CLIENT_ID: z.string().min(1),
  CLIENT_SECRET: z.string().min(1),
  
  // Multi-tenant mode configuration
  MULTI_TENANT_MODE: z.string().transform(v => v === "true").default("false"),
  MONGODB_URI: z.string().url().optional(),
  
  // Legacy single-tenant configuration (usado quando MULTI_TENANT_MODE=false)
  TARGET_USER: z.string().min(1).optional(),
  MONITOR_FOLDERS: z.string().default("Inbox").transform(v => v.split(',').map(f => f.trim())),
  
  WEBHOOK_CLIENT_STATE: z.string().min(1),
  LOG_LEVEL: z.enum(["trace","debug","info","warn","error","fatal"]).default("info"),
  LOG_PRETTY: z.string().transform(v => v === "true").default("false"),
  AUTH_FLOW: z.enum(["delegated", "application"]).default("application"), // Default to application for multi-tenant
  PROCESS_IMMEDIATELY: z.string().transform(v => v === "true").default("false"),
});

export const cfg = schema.parse(process.env);

export const webhookUrl = `${cfg.PUBLIC_BASE_URL.replace(/\/+$/, "")}/webhook`;
