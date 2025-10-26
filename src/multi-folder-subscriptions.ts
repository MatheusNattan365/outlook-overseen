import { webhookUrl } from "./config.js";
import { createSubscription, listSubscriptions, renewSubscription, deleteSubscription } from "./graph.js";
import { cfg } from "./config.js";
import { moduleLogger } from "./logger.js";
import { getAuthFlow } from "./msal.js";
import { findFolderByName, validateFolderForMonitoring, type MailFolder } from "./folders.js";

const log = moduleLogger("multi-subscriptions");

interface FolderSubscription {
  folderId: string;
  folderName: string;
  subscriptionId: string;
  expiresAt: Date;
  status: 'active' | 'expired' | 'failed';
}

// Map de subscriptions por pasta
const folderSubscriptions = new Map<string, FolderSubscription>();

function getResourcePathForFolder(folderId: string): string {
  const authFlow = getAuthFlow();
  if (authFlow === "application") {
    return `/users/${cfg.TARGET_USER}/mailFolders('${folderId}')/messages`;
  } else {
    return `/me/mailFolders('${folderId}')/messages`;
  }
}

/**
 * Resolve nomes de pastas para IDs
 */
async function resolveFolderIds(folderNamesOrIds: string[]): Promise<Array<{id: string, name: string}>> {
  const resolved: Array<{id: string, name: string}> = [];
  
  for (const folderRef of folderNamesOrIds) {
    try {
      // Primeiro, tentar como ID direto
      if (folderRef.length > 10 && !folderRef.includes(' ')) {
        // Parece ser um ID
        const validation = await validateFolderForMonitoring(folderRef);
        if (validation.valid) {
          resolved.push({ id: folderRef, name: folderRef });
          continue;
        }
      }
      
      // Tentar encontrar por nome
      const folder = await findFolderByName(folderRef);
      if (folder) {
        const validation = await validateFolderForMonitoring(folder.id);
        if (validation.valid) {
          resolved.push({ id: folder.id, name: folder.displayName });
        } else {
          log.warn({ folderRef, reason: validation.reason }, "Folder cannot be monitored");
        }
      } else {
        log.warn({ folderRef }, "Folder not found");
      }
    } catch (error) {
      log.error({ error, folderRef }, "Failed to resolve folder");
    }
  }
  
  return resolved;
}

/**
 * Garante que todas as pastas configuradas tenham subscriptions
 */
export async function ensureMultiFolderSubscriptions(): Promise<void> {
  log.info({ folders: cfg.MONITOR_FOLDERS }, "Ensuring subscriptions for multiple folders");
  
  try {
    // Resolver nomes/IDs de pastas
    const resolvedFolders = await resolveFolderIds(cfg.MONITOR_FOLDERS);
    
    if (resolvedFolders.length === 0) {
      throw new Error("No valid folders found to monitor");
    }
    
    log.info({ resolvedCount: resolvedFolders.length }, "Folders resolved successfully");
    
    // Listar subscriptions existentes
    const existingSubscriptions = await listSubscriptions() as any;
    const existingSubs = existingSubscriptions.value || [];
    
    // Para cada pasta, garantir que existe subscription
    for (const folder of resolvedFolders) {
      await ensureFolderSubscription(folder.id, folder.name, existingSubs);
    }
    
    // Limpar subscriptions de pastas que não estão mais sendo monitoradas
    await cleanupUnusedSubscriptions(resolvedFolders, existingSubs);
    
    log.info({ 
      activeSubscriptions: folderSubscriptions.size,
      folders: Array.from(folderSubscriptions.values()).map(s => s.folderName)
    }, "Multi-folder subscriptions setup complete");
    
  } catch (error) {
    log.error({ error }, "Failed to ensure multi-folder subscriptions");
    throw error;
  }
}

/**
 * Garante subscription para uma pasta específica
 */
async function ensureFolderSubscription(folderId: string, folderName: string, existingSubs: any[]): Promise<void> {
  try {
    const resourcePath = getResourcePathForFolder(folderId);
    
    // Verificar se já existe subscription para esta pasta
    const existing = existingSubs.find((s: any) => s.resource?.includes(`mailFolders('${folderId}')`));
    
    if (existing) {
      folderSubscriptions.set(folderId, {
        folderId,
        folderName,
        subscriptionId: existing.id,
        expiresAt: new Date(existing.expirationDateTime),
        status: 'active'
      });
      
      log.info({ 
        folderId, 
        folderName, 
        subscriptionId: existing.id,
        expiresAt: existing.expirationDateTime 
      }, "Using existing subscription for folder");
      
      return;
    }
    
    // Criar nova subscription
    log.info({ folderId, folderName }, "Creating new subscription for folder");
    
    const subscription = await createSubscription(webhookUrl, cfg.WEBHOOK_CLIENT_STATE, resourcePath);
    
    folderSubscriptions.set(folderId, {
      folderId,
      folderName,
      subscriptionId: subscription.id,
      expiresAt: new Date(subscription.expirationDateTime),
      status: 'active'
    });
    
    log.info({ 
      folderId, 
      folderName,
      subscriptionId: subscription.id,
      expiresAt: subscription.expirationDateTime 
    }, "Created subscription for folder");
    
  } catch (error) {
    log.error({ error, folderId, folderName }, "Failed to ensure subscription for folder");
    
    // Marcar como failed
    folderSubscriptions.set(folderId, {
      folderId,
      folderName,
      subscriptionId: '',
      expiresAt: new Date(),
      status: 'failed'
    });
  }
}

/**
 * Remove subscriptions de pastas que não estão mais sendo monitoradas
 */
async function cleanupUnusedSubscriptions(currentFolders: Array<{id: string, name: string}>, existingSubs: any[]): Promise<void> {
  const currentFolderIds = new Set(currentFolders.map(f => f.id));
  const authFlow = getAuthFlow();
  
  for (const sub of existingSubs) {
    try {
      // Verificar se esta subscription é nossa (baseado no resource path)
      const isOurSubscription = authFlow === "application" 
        ? sub.resource?.includes(`/users/${cfg.TARGET_USER}/mailFolders(`)
        : sub.resource?.includes(`/me/mailFolders(`);
      
      if (!isOurSubscription) continue;
      
      // Extrair folder ID do resource path
      const match = sub.resource?.match(/mailFolders\('([^']+)'\)/);
      if (!match) continue;
      
      const folderId = match[1];
      
      // Se esta pasta não está mais sendo monitorada, remover subscription
      if (!currentFolderIds.has(folderId)) {
        log.info({ subscriptionId: sub.id, folderId }, "Removing unused subscription");
        
        try {
          await deleteSubscription(sub.id);
          log.info({ subscriptionId: sub.id, folderId }, "Unused subscription removed");
        } catch (error) {
          log.warn({ error, subscriptionId: sub.id, folderId }, "Failed to remove unused subscription");
        }
      }
    } catch (error) {
      log.warn({ error, subscription: sub }, "Error processing subscription for cleanup");
    }
  }
}

/**
 * Loop de renovação automática para todas as pastas
 */
export async function autoRenewMultiFolderLoop(): Promise<void> {
  const renewMs = 45 * 60 * 1000; // 45 minutos
  
  setInterval(async () => {
    if (folderSubscriptions.size === 0) return;
    
    log.info({ subscriptionCount: folderSubscriptions.size }, "Starting renewal cycle for all folder subscriptions");
    
    const renewalPromises = Array.from(folderSubscriptions.values()).map(sub => 
      renewFolderSubscription(sub)
    );
    
    const results = await Promise.allSettled(renewalPromises);
    
    const successful = results.filter(r => r.status === 'fulfilled').length;
    const failed = results.filter(r => r.status === 'rejected').length;
    
    log.info({ successful, failed, total: renewalPromises.length }, "Renewal cycle completed");
    
  }, renewMs);
  
  log.info("Multi-folder subscription renewal loop started");
}

/**
 * Renova subscription de uma pasta específica
 */
async function renewFolderSubscription(subscription: FolderSubscription): Promise<void> {
  try {
    if (subscription.status === 'failed' || !subscription.subscriptionId) {
      // Tentar recriar subscription
      log.info({ folderId: subscription.folderId }, "Recreating failed subscription");
      
      const resourcePath = getResourcePathForFolder(subscription.folderId);
      const newSub = await createSubscription(webhookUrl, cfg.WEBHOOK_CLIENT_STATE, resourcePath);
      
      subscription.subscriptionId = newSub.id;
      subscription.expiresAt = new Date(newSub.expirationDateTime);
      subscription.status = 'active';
      
      log.info({ 
        folderId: subscription.folderId,
        folderName: subscription.folderName,
        newSubscriptionId: newSub.id 
      }, "Subscription recreated successfully");
      
      return;
    }
    
    // Renovar subscription existente
    const renewed = await renewSubscription(subscription.subscriptionId);
    
    subscription.expiresAt = new Date(renewed.expirationDateTime);
    subscription.status = 'active';
    
    log.info({ 
      folderId: subscription.folderId,
      folderName: subscription.folderName,
      subscriptionId: subscription.subscriptionId,
      newExpiresAt: renewed.expirationDateTime 
    }, "Folder subscription renewed successfully");
    
  } catch (error) {
    log.error({ 
      error,
      folderId: subscription.folderId,
      folderName: subscription.folderName,
      subscriptionId: subscription.subscriptionId 
    }, "Failed to renew folder subscription");
    
    subscription.status = 'failed';
  }
}

/**
 * Obtém status de todas as subscriptions
 */
export function getMultiFolderSubscriptionStatus(): Array<{
  folderId: string;
  folderName: string;
  subscriptionId: string;
  expiresAt: Date;
  status: string;
}> {
  return Array.from(folderSubscriptions.values()).map(sub => ({
    folderId: sub.folderId,
    folderName: sub.folderName,
    subscriptionId: sub.subscriptionId,
    expiresAt: sub.expiresAt,
    status: sub.status
  }));
}

/**
 * Limpa todas as subscriptions (cleanup)
 */
export async function cleanupAllMultiFolderSubscriptions(): Promise<void> {
  log.info({ subscriptionCount: folderSubscriptions.size }, "Cleaning up all folder subscriptions");
  
  const cleanupPromises = Array.from(folderSubscriptions.values())
    .filter(sub => sub.subscriptionId)
    .map(sub => deleteSubscription(sub.subscriptionId));
  
  const results = await Promise.allSettled(cleanupPromises);
  
  const successful = results.filter(r => r.status === 'fulfilled').length;
  const failed = results.filter(r => r.status === 'rejected').length;
  
  folderSubscriptions.clear();
  
  log.info({ successful, failed }, "Multi-folder subscription cleanup completed");
}
