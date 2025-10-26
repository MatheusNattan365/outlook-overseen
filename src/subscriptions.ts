import { webhookUrl } from "./config.js";
import { createSubscription, listSubscriptions, renewSubscription, deleteSubscription } from "./graph.js";
import { cfg } from "./config.js";
import { moduleLogger } from "./logger.js";
import { getAuthFlow } from "./msal.js";

const log = moduleLogger("subscriptions");

let activeSubscriptionId: string | null = null;

export async function ensureSubscription() {
  log.info({ webhookUrl }, "Ensuring subscription exists");
  const list = await listSubscriptions() as any;

  // Tenta reaproveitar uma existente para o mesmo resource
  // O formato varia baseado no auth flow
  const authFlow = getAuthFlow();
  let resourcePattern: string;
  
  if (authFlow === "application") {
    // Application flow usa /users/{userId}
    resourcePattern = `/users/${cfg.TARGET_USER}/mailFolders('Inbox')/messages`;
  } else {
    // Delegated flow usa /me
    resourcePattern = `/me/mailFolders('Inbox')/messages`;
  }

  const existing = (list.value || []).find((s: any) =>
    s.resource?.includes(resourcePattern)
  );

  if (existing) {
    activeSubscriptionId = existing.id;
    log.info({ subId: existing.id, exp: existing.expirationDateTime }, "Using existing subscription");
    return existing;
  }

  log.info("Creating new subscription");

  const sub = await createSubscription(webhookUrl, cfg.WEBHOOK_CLIENT_STATE) as any;
  activeSubscriptionId = sub.id;
  log.info({ subId: sub.id, exp: sub.expirationDateTime }, "Created subscription");
  return sub;
}

export async function autoRenewLoop() {
  // renova a cada 45min
  const renewMs = 45 * 60 * 1000;
  setInterval(async () => {
    if (!activeSubscriptionId) return;
    try {
      const renewed = await renewSubscription(activeSubscriptionId) as any;
      log.info({ subId: activeSubscriptionId, exp: renewed.expirationDateTime }, "Subscription renewed");
    } catch (err) {
      log.error({ err, subId: activeSubscriptionId }, "Failed to renew subscription");
      try {
        // recria se falhar
        const sub = await createSubscription(webhookUrl, cfg.WEBHOOK_CLIENT_STATE) as any;
        activeSubscriptionId = sub.id;
        log.warn({ subId: sub.id }, "Recreated subscription after renew failure");
      } catch (e) {
        log.fatal({ e }, "Failed to recreate subscription");
      }
    }
  }, renewMs);
}

export async function cleanupAllSubscriptions() {
  const list = await listSubscriptions() as any;
  for (const s of list.value || []) {
    try {
      await deleteSubscription(s.id);
      log.info({ subId: s.id }, "Deleted subscription");
    } catch (e) {
      log.warn({ subId: s.id }, "Failed to delete subscription");
    }
  }
}
