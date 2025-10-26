import { deltaMessages } from "./graph.js";
import { moduleLogger } from "./logger.js";

const log = moduleLogger("delta");

// simples em memória; em produção trocar por Redis/Mongo
const state = new Map<string, { deltaLink?: string }>();

export async function initialDeltaSync(userKey = "default") {
  const saved = state.get(userKey);
  if (saved?.deltaLink) return saved.deltaLink;

  const data = await deltaMessages() as any;
  let nextLink = data["@odata.deltaLink"] || data["@odata.nextLink"];
  while (data["@odata.nextLink"] && !data["@odata.deltaLink"]) {
    // itera até obter o deltaLink
    const next = await deltaMessages(nextLink) as any;
    nextLink = next["@odata.deltaLink"] || next["@odata.nextLink"];
  }
  state.set(userKey, { deltaLink: nextLink });
  log.info({ userKey, hasDelta: Boolean(nextLink) }, "Initial deltaSync complete");
  return nextLink;
}

export async function syncSinceLast(userKey = "default") {
  const saved = state.get(userKey);
  if (!saved?.deltaLink) {
    await initialDeltaSync(userKey);
    return { changes: [] as any[], deltaLink: state.get(userKey)?.deltaLink };
  }
  const data = await deltaMessages(saved.deltaLink) as any;
  const changes = data.value || [];
  const next = data["@odata.deltaLink"] || data["@odata.nextLink"];
  state.set(userKey, { deltaLink: next });
  log.info({ userKey, count: changes.length }, "Delta changes fetched");
  return { changes, deltaLink: next };
}
