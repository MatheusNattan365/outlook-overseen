import { Client } from "@microsoft/microsoft-graph-client";
import { getGraphToken, getAuthFlow } from "./msal.js";
import { moduleLogger } from "./logger.js";
import { cfg } from "./config.js";

const log = moduleLogger("graph");

// Create Graph client with authentication
const graphClient = Client.initWithMiddleware({
  authProvider: {
    getAccessToken: async () => {
      return await getGraphToken();
    }
  }
});

function getResourcePath(): string {
  const authFlow = getAuthFlow();
  if (authFlow === "application") {
    // Application permissions - use /users/{userId}
    return `/users/${cfg.TARGET_USER}/mailFolders('Inbox')/messages`;
  } else {
    // Delegated permissions - use /me
    return `/me/mailFolders('Inbox')/messages`;
  }
}

function getDeltaBasePath(): string {
  const authFlow = getAuthFlow();
  if (authFlow === "application") {
    // Application permissions - use /users/{userId}
    return `/users/${cfg.TARGET_USER}/mailFolders('Inbox')/messages/delta`;
  } else {
    // Delegated permissions - use /me
    return `/me/mailFolders('Inbox')/messages/delta`;
  }
}

export async function createSubscription(notificationUrl: string, clientState: string, customResource?: string) {
  try {
    // Use custom resource path if provided, otherwise use default
    const resource = customResource || getResourcePath();
    log.info({ resource, notificationUrl, authFlow: getAuthFlow() }, "Creating subscription");
    
    const subscription = {
      changeType: "created",
      notificationUrl,
      resource,
      clientState: clientState,
      expirationDateTime: new Date(Date.now() + 55 * 60 * 1000).toISOString()
    };
    
    const data = await graphClient.api('/subscriptions').post(subscription);
    log.info({ subscriptionId: data.id, resource }, "Subscription created successfully");
    return data;
  } catch (error) {
    log.error({ error }, "Failed to create subscription");
    throw error;
  }
}

export async function renewSubscription(id: string) {
  try {
    const body = {
      expirationDateTime: new Date(Date.now() + 55 * 60 * 1000).toISOString()
    };
    
    const data = await graphClient.api(`/subscriptions/${id}`).patch(body);
    log.info({ subscriptionId: id }, "Subscription renewed successfully");
    return data;
  } catch (error) {
    log.error({ error, subscriptionId: id }, "Failed to renew subscription");
    throw error;
  }
}

export async function listSubscriptions() {
  try {
    const data = await graphClient.api('/subscriptions').get();
    log.info({ count: data.value?.length || 0, subscriptions: data.value }, "Subscriptions listed");
    return data;
  } catch (error) {
    log.error({ error }, "Failed to list subscriptions");
    throw error;
  }
}

export async function deleteSubscription(id: string) {
  try {
    await graphClient.api(`/subscriptions/${id}`).delete();
    log.info({ subscriptionId: id }, "Subscription deleted successfully");
    return { success: true };
  } catch (error) {
    log.error({ error, subscriptionId: id }, "Failed to delete subscription");
    throw error;
  }
}

export async function getMessageByResourcePath(resourcePath: string) {
  const maxRetries = 5; // Increased from 3 to handle MailboxInfoStale
  let retryCount = 0;
  
  while (retryCount < maxRetries) {
    try {
      // Normalize resource path - webhook sends format: Users/.../Messages/...
      // Need to convert to API format or just use as-is
      let apiPath = resourcePath;
      
      // If path doesn't start with /, it might be in webhook format
      if (!apiPath.startsWith('/')) {
        // Try adding leading slash
        apiPath = '/' + apiPath;
      }
      
      const data = await graphClient.api(apiPath).get();
      log.info({ resourcePath, apiPath }, "Message retrieved successfully");
      return data;
    } catch (error: any) {
      // Check if it's a retryable error
      const statusCode = error?.statusCode;
      const code = error?.code;
      const isRetryable = statusCode === 503 || code === "MailboxInfoStale" || statusCode === 429;
      
      retryCount++;
      
      if (isRetryable && retryCount < maxRetries) {
        // Exponential backoff with jitter: 1s, 2s, 4s, 8s, 16s
        // Add small random jitter to avoid thundering herd
        const baseDelay = Math.pow(2, retryCount - 1) * 1000;
        const jitter = Math.random() * 0.5 * baseDelay; // Up to 50% jitter
        const delayMs = baseDelay + jitter;
        
        log.warn({ retryCount, resourcePath, delayMs: Math.round(delayMs), error: error?.message, maxRetries }, "Retryable error, will retry");
        await new Promise(resolve => setTimeout(resolve, delayMs));
        continue;
      }
      
      // After all retries failed, log but don't crash
      log.error({ 
        error, 
        resourcePath, 
        retryCount, 
        statusCode, 
        code,
        willSkip: true 
      }, "Failed to get message after all retries - will skip this notification");
      
      // Return a special marker to indicate this message should be skipped
      return { _skipped: true, error: error?.message, resourcePath };
    }
  }
  
  // This should never be reached, but TypeScript needs it
  throw new Error("Unreachable code");
}

export async function deltaMessages(deltaLink?: string) {
  try {
    const base = getDeltaBasePath();
    const path = deltaLink ? deltaLink.replace("https://graph.microsoft.com/v1.0", "") : base;
    
    const data = await graphClient.api(path).get();
    log.info({ path, hasNextLink: !!data["@odata.nextLink"], hasDeltaLink: !!data["@odata.deltaLink"] }, "Delta messages retrieved");
    return data;
  } catch (error) {
    log.error({ error, deltaLink }, "Failed to get delta messages");
    throw error;
  }
}