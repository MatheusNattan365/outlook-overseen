// Exemplo de gerenciamento de subscriptions para múltiplos usuários
import { moduleLogger } from "../src/logger.js";
import { createSubscription, renewSubscription, deleteSubscription } from "../src/graph.js";

const log = moduleLogger("multi-subscriptions");

interface UserSubscription {
  userId: string;
  subscriptionId: string;
  expiresAt: Date;
  status: 'active' | 'expired' | 'failed';
  retryCount: number;
}

class MultiTenantSubscriptionManager {
  private subscriptions = new Map<string, UserSubscription>();
  private renewalInterval: NodeJS.Timeout | null = null;

  async initialize(users: string[]) {
    log.info({ userCount: users.length }, "Initializing subscriptions for multiple users");
    
    // Criar subscriptions em paralelo (com limite)
    const concurrency = 5; // Máximo 5 subscriptions simultâneas
    for (let i = 0; i < users.length; i += concurrency) {
      const batch = users.slice(i, i + concurrency);
      await Promise.allSettled(
        batch.map(user => this.ensureUserSubscription(user))
      );
    }
    
    // Iniciar loop de renovação
    this.startRenewalLoop();
  }

  async ensureUserSubscription(userId: string): Promise<void> {
    try {
      log.info({ userId }, "Creating subscription for user");
      
      const webhookUrl = `${process.env.PUBLIC_BASE_URL}/webhook/${userId}`;
      const resource = `/users/${userId}/mailFolders('Inbox')/messages`;
      
      const subscription = await createSubscription(webhookUrl, process.env.WEBHOOK_CLIENT_STATE!);
      
      this.subscriptions.set(userId, {
        userId,
        subscriptionId: subscription.id,
        expiresAt: new Date(subscription.expirationDateTime),
        status: 'active',
        retryCount: 0
      });
      
      log.info({ 
        userId, 
        subscriptionId: subscription.id,
        expiresAt: subscription.expirationDateTime 
      }, "Subscription created successfully");
      
    } catch (error) {
      log.error({ userId, error }, "Failed to create subscription for user");
      
      // Marcar como failed para retry posterior
      this.subscriptions.set(userId, {
        userId,
        subscriptionId: '',
        expiresAt: new Date(),
        status: 'failed',
        retryCount: 1
      });
    }
  }

  private startRenewalLoop() {
    // Verificar renovações a cada 30 minutos
    this.renewalInterval = setInterval(() => {
      this.renewExpiredSubscriptions();
    }, 30 * 60 * 1000);
    
    log.info("Subscription renewal loop started");
  }

  private async renewExpiredSubscriptions() {
    const now = new Date();
    const renewalThreshold = new Date(now.getTime() + 15 * 60 * 1000); // 15 min antes de expirar
    
    const toRenew = Array.from(this.subscriptions.values())
      .filter(sub => sub.expiresAt <= renewalThreshold || sub.status === 'failed');
    
    if (toRenew.length === 0) {
      log.debug("No subscriptions need renewal");
      return;
    }
    
    log.info({ count: toRenew.length }, "Renewing subscriptions");
    
    // Renovar em paralelo
    const renewalPromises = toRenew.map(sub => this.renewUserSubscription(sub));
    const results = await Promise.allSettled(renewalPromises);
    
    const successful = results.filter(r => r.status === 'fulfilled').length;
    const failed = results.filter(r => r.status === 'rejected').length;
    
    log.info({ successful, failed, total: toRenew.length }, "Subscription renewal completed");
  }

  private async renewUserSubscription(subscription: UserSubscription): Promise<void> {
    try {
      if (subscription.status === 'failed' || !subscription.subscriptionId) {
        // Recriar subscription
        await this.ensureUserSubscription(subscription.userId);
        return;
      }
      
      const renewed = await renewSubscription(subscription.subscriptionId);
      
      // Atualizar estado local
      subscription.expiresAt = new Date(renewed.expirationDateTime);
      subscription.status = 'active';
      subscription.retryCount = 0;
      
      log.info({ 
        userId: subscription.userId,
        subscriptionId: subscription.subscriptionId,
        newExpiresAt: renewed.expirationDateTime 
      }, "Subscription renewed successfully");
      
    } catch (error) {
      subscription.retryCount++;
      
      if (subscription.retryCount >= 3) {
        log.error({ 
          userId: subscription.userId,
          subscriptionId: subscription.subscriptionId,
          retryCount: subscription.retryCount,
          error 
        }, "Max retries reached, marking subscription as failed");
        
        subscription.status = 'failed';
      } else {
        log.warn({ 
          userId: subscription.userId,
          retryCount: subscription.retryCount,
          error 
        }, "Failed to renew subscription, will retry");
      }
    }
  }

  async addUser(userId: string): Promise<void> {
    if (this.subscriptions.has(userId)) {
      log.warn({ userId }, "User already has subscription");
      return;
    }
    
    await this.ensureUserSubscription(userId);
  }

  async removeUser(userId: string): Promise<void> {
    const subscription = this.subscriptions.get(userId);
    if (!subscription) {
      log.warn({ userId }, "No subscription found for user");
      return;
    }
    
    try {
      if (subscription.subscriptionId) {
        await deleteSubscription(subscription.subscriptionId);
      }
      
      this.subscriptions.delete(userId);
      log.info({ userId }, "User subscription removed successfully");
      
    } catch (error) {
      log.error({ userId, error }, "Failed to remove user subscription");
    }
  }

  getSubscriptionStatus(): Array<{userId: string, status: string, expiresAt: Date}> {
    return Array.from(this.subscriptions.values()).map(sub => ({
      userId: sub.userId,
      status: sub.status,
      expiresAt: sub.expiresAt
    }));
  }

  async cleanup(): Promise<void> {
    if (this.renewalInterval) {
      clearInterval(this.renewalInterval);
      this.renewalInterval = null;
    }
    
    // Opcional: limpar todas as subscriptions
    const cleanupPromises = Array.from(this.subscriptions.values())
      .filter(sub => sub.subscriptionId)
      .map(sub => deleteSubscription(sub.subscriptionId));
    
    await Promise.allSettled(cleanupPromises);
    this.subscriptions.clear();
    
    log.info("Multi-tenant subscription manager cleaned up");
  }
}

export { MultiTenantSubscriptionManager };

// Exemplo de uso:
/*
const manager = new MultiTenantSubscriptionManager();

// Inicializar com lista de usuários
await manager.initialize([
  'user1@empresa.com',
  'user2@empresa.com',
  'user3@empresa.com'
]);

// Adicionar usuário dinamicamente
await manager.addUser('user4@empresa.com');

// Remover usuário
await manager.removeUser('user1@empresa.com');

// Verificar status
const status = manager.getSubscriptionStatus();
console.log(status);

// Cleanup ao encerrar
process.on('SIGTERM', async () => {
  await manager.cleanup();
  process.exit(0);
});
*/
