import { moduleLogger } from "../logger.js";
import { getMessageByResourcePath } from "../graph.js";
import { cfg } from "../config.js";

const log = moduleLogger("jobs");

// fila simples em memória; substitua por BullMQ/Redis em prod
const q: string[] = [];
let running = false;

async function processMessage(resourcePath: string) {
  try {
    // buscar mensagem
    const msg = await getMessageByResourcePath(resourcePath) as any;
    
    // Check if message was skipped due to persistent errors (e.g., MailboxInfoStale)
    if (msg._skipped) {
      log.warn({ resource: resourcePath, reason: msg.error }, "Message skipped due to persistent error - will be handled by delta sync");
      return; // Exit gracefully
    }
    
    // faça seu processamento aqui: classificar, armazenar, etc.
    const messageId = msg.id;
    log.info({ messageId, subject: msg.subject }, "Processed message");
  } catch (e) {
    log.error({ err: e, resource: resourcePath }, "Failed processing");
  }
}

export function enqueue(resourcePath: string) {
  if (cfg.PROCESS_IMMEDIATELY) {
    // Processa imediatamente em background
    processMessage(resourcePath).catch(err => {
      log.error({ err, resource: resourcePath }, "Failed immediate processing");
    });
  } else {
    // Adiciona à fila para processamento assíncrono
    q.push(resourcePath);
  }
}

export async function startWorker() {
  if (running) return;
  running = true;

  // Se PROCESS_IMMEDIATELY está ativo, não precisa do worker
  if (cfg.PROCESS_IMMEDIATELY) {
    log.info("Process immediately mode - worker not needed");
    return;
  }

  log.info("Queue worker started");
  while (running) {
    const item = q.shift();
    if (!item) {
      await new Promise(r => setTimeout(r, 200)); // pequeno backoff
      continue;
    }
    await processMessage(item);
  }
}

export function stopWorker() {
  running = false;
}
