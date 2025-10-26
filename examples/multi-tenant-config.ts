// Exemplo de configuração multi-tenant
import { z } from "zod";

// Configuração para múltiplos usuários
const multiTenantSchema = z.object({
  PORT: z.coerce.number().default(3000),
  PUBLIC_BASE_URL: z.string().url(),
  TENANT_ID: z.string().min(1),
  CLIENT_ID: z.string().min(1),
  CLIENT_SECRET: z.string().min(1),
  
  // Múltiplos usuários separados por vírgula
  TARGET_USERS: z.string().transform(v => v.split(',').map(u => u.trim())),
  
  // Configurações de escala
  MAX_CONCURRENT_SUBSCRIPTIONS: z.coerce.number().default(10),
  WORKER_CONCURRENCY: z.coerce.number().default(5),
  
  // Queue configuration
  QUEUE_TYPE: z.enum(['memory', 'redis']).default('memory'),
  REDIS_URL: z.string().url().optional(),
  
  // Rate limiting
  RATE_LIMIT_PER_USER: z.coerce.number().default(100), // requests per minute
  
  WEBHOOK_CLIENT_STATE: z.string().min(1),
  LOG_LEVEL: z.enum(["trace","debug","info","warn","error","fatal"]).default("info"),
  LOG_PRETTY: z.string().transform(v => v === "true").default("false"),
  AUTH_FLOW: z.enum(["delegated", "application"]).default("application"), // Application para multi-tenant
});

export const multiTenantConfig = multiTenantSchema.parse(process.env);

// Exemplo de uso:
// TARGET_USERS=user1@empresa.com,user2@empresa.com,user3@empresa.com
// MAX_CONCURRENT_SUBSCRIPTIONS=20
// WORKER_CONCURRENCY=10
// QUEUE_TYPE=redis
// REDIS_URL=redis://localhost:6379
