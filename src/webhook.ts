import { Router } from "express";
import { moduleLogger } from "./logger.js";
import type { GraphNotification } from "./types.js";
import { enqueue } from "./jobs/processor.js";
import { cfg } from "./config.js";

const log = moduleLogger("webhook");

export const router = Router();

// Microsoft pode validar via query ?validationToken=...
router.get("/webhook", (req, res) => {
  const token = req.query["validationToken"];
  if (token) {
    res.set("Content-Type", "text/plain");
    return res.status(200).send(String(token));
  }
  return res.status(200).send("ok");
});

router.post("/webhook", (req, res) => {
  // validação alternativa (às vezes o token vem em POST)
  // e entrega de notificações normais
  const token = (req.query["validationToken"] || req.body?.validationToken) as string | undefined;
  if (token) {
    log.info({ token }, "Validation token received");
    return res.status(200).type("text/plain").send(String(token));
  }

  const notifications: GraphNotification[] = req.body?.value || [];
  for (const n of notifications) {
    // segurança: verifique clientState se vier
    if (n && (req.body?.clientState || cfg.WEBHOOK_CLIENT_STATE)) {
      // Algumas orgs retornam clientState por item; verifique conforme seu tenant
    }
    // empilha o resource para processamento assíncrono
    if (n.resource) {
      enqueue(n.resource);
      log.info({ subId: n.subscriptionId, resource: n.resource, change: n.changeType }, "Notification enqueued");
    }
  }

  // aceite rápido; reprocesso feito em background
  return res.status(202).send();
});
