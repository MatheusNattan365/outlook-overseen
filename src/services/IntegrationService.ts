import { OutlookIntegration, IOutlookIntegration, IMonitoredFolder } from '../database/models/OutlookIntegration.js';
import { listMailFoldersWithChildren, findFolderByName, validateFolderForMonitoring, type MailFolder } from '../folders.js';
import { createSubscription, deleteSubscription, renewSubscription } from '../graph.js';
import { moduleLogger } from '../logger.js';
import { cfg } from '../config.js';

const log = moduleLogger('integration-service');

export class IntegrationService {
  
  /**
   * Cria uma nova integração do Outlook
   */
  async createIntegration(userId: string, email: string, tenantId?: string): Promise<string> {
    try {
      log.info({ userId, email, tenantId }, 'Creating new Outlook integration');
      
      // Verificar se já existe integração para este usuário/email
      const existing = await OutlookIntegration.findOne({ userId, email: email.toLowerCase() });
      
      if (existing) {
        log.info({ userId, email, integrationId: existing._id }, 'Integration already exists');
        return (existing as any)._id.toString();
      }
      
      // Criar nova integração
      const integration = new OutlookIntegration({
        userId,
        email: email.toLowerCase(),
        tenantId,
        active: false, // Será ativada quando pastas forem selecionadas
        authFlow: cfg.AUTH_FLOW,
        monitoredFolders: [],
        subscriptions: [],
        settings: {
          processImmediately: cfg.PROCESS_IMMEDIATELY,
          webhookUrl: `${cfg.PUBLIC_BASE_URL}/webhook/${userId}`
        },
        stats: {
          totalMessagesProcessed: 0,
          errorsCount: 0
        }
      });
      
      await (integration as any).save();
      
      log.info({ 
        userId, 
        email, 
        integrationId: integration.id 
      }, 'Outlook integration created successfully');
      
      return integration.id.toString();
      
    } catch (error) {
      log.error({ error, userId, email }, 'Failed to create Outlook integration');
      throw error;
    }
  }
  
  /**
   * Lista pastas disponíveis para uma integração
   */
  async listAvailableFolders(integrationId: string, userId: string): Promise<MailFolder[]> {
    try {
      log.info({ integrationId, userId }, 'Listing available folders for integration');
      
      // Verificar se a integração existe e pertence ao usuário
      const integration = await OutlookIntegration.findOne({ 
        _id: integrationId, 
        userId 
      });
      
      if (!integration) {
        throw new Error('Integration not found or access denied');
      }
      
      // Temporariamente configurar TARGET_USER para esta integração
      const originalTargetUser = process.env.TARGET_USER;
      process.env.TARGET_USER = integration.email;
      
      try {
        // Listar pastas usando o sistema existente
        const folders = await listMailFoldersWithChildren();
        
        log.info({ 
          integrationId, 
          userId, 
          folderCount: folders.length 
        }, 'Folders listed successfully');
        
        return folders;
        
      } finally {
        // Restaurar TARGET_USER original
        if (originalTargetUser) {
          process.env.TARGET_USER = originalTargetUser;
        }
      }
      
    } catch (error) {
      log.error({ error, integrationId, userId }, 'Failed to list folders for integration');
      throw error;
    }
  }
  
  /**
   * Ativa monitoramento para pastas selecionadas
   */
  async activateMonitoring(
    integrationId: string, 
    userId: string, 
    selectedFolders: Array<{folderId: string, folderName: string}>
  ): Promise<void> {
    try {
      log.info({ 
        integrationId, 
        userId, 
        folderCount: selectedFolders.length 
      }, 'Activating monitoring for selected folders');
      
      // Buscar integração
      const integration = await OutlookIntegration.findOne({ 
        _id: integrationId, 
        userId 
      });
      
      if (!integration) {
        throw new Error('Integration not found or access denied');
      }
      
      // Validar pastas selecionadas
      const validatedFolders: Array<{folderId: string, folderName: string}> = [];
      
      for (const folder of selectedFolders) {
        const validation = await this.validateFolderForIntegration(integration.email, folder.folderId);
        if (validation.valid) {
          validatedFolders.push(folder);
        } else {
          log.warn({ 
            folderId: folder.folderId, 
            folderName: folder.folderName, 
            reason: validation.reason 
          }, 'Folder validation failed');
        }
      }
      
      if (validatedFolders.length === 0) {
        throw new Error('No valid folders selected for monitoring');
      }
      
      // Limpar pastas existentes
      integration.monitoredFolders = [];
      
      // Adicionar novas pastas
      for (const folder of validatedFolders) {
        const existingFolder = integration.monitoredFolders.find(f => f.folderId === folder.folderId);
        
        if (existingFolder) {
          existingFolder.isActive = true;
          existingFolder.folderName = folder.folderName;
        } else {
          integration.monitoredFolders.push({
            folderId: folder.folderId,
            folderName: folder.folderName,
            isActive: true,
            createdAt: new Date()
          });
        }
      }
      
      // Criar subscriptions para as pastas
      await this.createSubscriptionsForIntegration(integration);
      
      // Ativar integração
      integration.active = true;
      integration.lastActivityAt = new Date();
      
      await (integration as any).save();
      
      log.info({ 
        integrationId, 
        userId, 
        activeFolders: validatedFolders.length 
      }, 'Monitoring activated successfully');
      
    } catch (error) {
      log.error({ error, integrationId, userId }, 'Failed to activate monitoring');
      throw error;
    }
  }
  
  /**
   * Desativa monitoramento de uma integração
   */
  async deactivateMonitoring(integrationId: string, userId: string): Promise<void> {
    try {
      log.info({ integrationId, userId }, 'Deactivating monitoring');
      
      const integration = await OutlookIntegration.findOne({ 
        _id: integrationId, 
        userId 
      });
      
      if (!integration) {
        throw new Error('Integration not found or access denied');
      }
      
      // Remover todas as subscriptions
      await this.removeSubscriptionsForIntegration(integration);
      
      // Desativar integração
      integration.active = false;
      integration.lastActivityAt = new Date();
      
      await (integration as any).save();
      
      log.info({ integrationId, userId }, 'Monitoring deactivated successfully');
      
    } catch (error) {
      log.error({ error, integrationId, userId }, 'Failed to deactivate monitoring');
      throw error;
    }
  }
  
  /**
   * Lista integrações de um usuário
   */
  async getUserIntegrations(userId: string): Promise<IOutlookIntegration[]> {
    try {
      const integrations = await OutlookIntegration.find({ userId }).sort({ updatedAt: -1 });
      
      log.info({ userId, count: integrations.length }, 'User integrations retrieved');
      
      return integrations;
      
    } catch (error) {
      log.error({ error, userId }, 'Failed to get user integrations');
      throw error;
    }
  }
  
  /**
   * Obtém detalhes de uma integração
   */
  async getIntegrationDetails(integrationId: string, userId: string): Promise<IOutlookIntegration | null> {
    try {
      const integration = await OutlookIntegration.findOne({ 
        _id: integrationId, 
        userId 
      });
      
      if (integration) {
        log.info({ integrationId, userId }, 'Integration details retrieved');
      } else {
        log.warn({ integrationId, userId }, 'Integration not found');
      }
      
      return integration;
      
    } catch (error) {
      log.error({ error, integrationId, userId }, 'Failed to get integration details');
      throw error;
    }
  }
  
  /**
   * Remove uma integração completamente
   */
  async deleteIntegration(integrationId: string, userId: string): Promise<void> {
    try {
      log.info({ integrationId, userId }, 'Deleting integration');
      
      const integration = await OutlookIntegration.findOne({ 
        _id: integrationId, 
        userId 
      });
      
      if (!integration) {
        throw new Error('Integration not found or access denied');
      }
      
      // Remover subscriptions primeiro
      await this.removeSubscriptionsForIntegration(integration);
      
      // Deletar integração
      await OutlookIntegration.deleteOne({ _id: integrationId, userId });
      
      log.info({ integrationId, userId }, 'Integration deleted successfully');
      
    } catch (error) {
      log.error({ error, integrationId, userId }, 'Failed to delete integration');
      throw error;
    }
  }
  
  /**
   * Valida pasta para uma integração específica
   */
  private async validateFolderForIntegration(email: string, folderId: string): Promise<{valid: boolean, reason?: string}> {
    // Temporariamente configurar TARGET_USER
    const originalTargetUser = process.env.TARGET_USER;
    process.env.TARGET_USER = email;
    
    try {
      return await validateFolderForMonitoring(folderId);
    } finally {
      if (originalTargetUser) {
        process.env.TARGET_USER = originalTargetUser;
      }
    }
  }
  
  /**
   * Cria subscriptions para uma integração
   */
  private async createSubscriptionsForIntegration(integration: IOutlookIntegration): Promise<void> {
    const originalTargetUser = process.env.TARGET_USER;
    process.env.TARGET_USER = integration.email;
    
    try {
      for (const folder of integration.monitoredFolders) {
        if (!folder.isActive) continue;
        
        try {
          const resourcePath = integration.authFlow === "application" 
            ? `/users/${integration.email}/mailFolders('${folder.folderId}')/messages`
            : `/me/mailFolders('${folder.folderId}')/messages`;
          
          const webhookUrl = `${cfg.PUBLIC_BASE_URL}/webhook/${integration.userId}`;
          
          const subscription = await createSubscription(
            webhookUrl,
            cfg.WEBHOOK_CLIENT_STATE,
            resourcePath
          );
          
          // Add subscription to integration
          integration.subscriptions = integration.subscriptions.filter(s => s.folderId !== folder.folderId);
          integration.subscriptions.push({
            subscriptionId: subscription.id,
            folderId: folder.folderId,
            expiresAt: new Date(subscription.expirationDateTime),
            status: 'active'
          });
          
          // Update folder subscription ID
          const folderToUpdate = integration.monitoredFolders.find(f => f.folderId === folder.folderId);
          if (folderToUpdate) {
            folderToUpdate.subscriptionId = subscription.id;
          }
          
          log.info({ 
            integrationId: integration.id,
            folderId: folder.folderId,
            subscriptionId: subscription.id 
          }, 'Subscription created for folder');
          
        } catch (error) {
          log.error({ 
            error, 
            integrationId: integration.id,
            folderId: folder.folderId 
          }, 'Failed to create subscription for folder');
        }
      }
    } finally {
      if (originalTargetUser) {
        process.env.TARGET_USER = originalTargetUser;
      }
    }
  }
  
  /**
   * Remove subscriptions de uma integração
   */
  private async removeSubscriptionsForIntegration(integration: IOutlookIntegration): Promise<void> {
    for (const subscription of integration.subscriptions) {
      try {
        await deleteSubscription(subscription.subscriptionId);
        log.info({ 
          integrationId: integration.id,
          subscriptionId: subscription.subscriptionId 
        }, 'Subscription removed');
      } catch (error) {
        log.warn({ 
          error, 
          integrationId: integration.id,
          subscriptionId: subscription.subscriptionId 
        }, 'Failed to remove subscription');
      }
    }
    
    // Limpar subscriptions da integração
    integration.subscriptions = [];
    
    // Limpar subscription IDs das pastas
    for (const folder of integration.monitoredFolders) {
      folder.subscriptionId = undefined;
    }
  }
  
  /**
   * Renova subscriptions expiradas
   */
  async renewExpiredSubscriptions(): Promise<void> {
    try {
      const now = new Date();
      const integrations = await OutlookIntegration.find({
        'subscriptions.expiresAt': { $lte: now },
        'subscriptions.status': 'active'
      });
      
      log.info({ count: integrations.length }, 'Found integrations with expired subscriptions');
      
      for (const integration of integrations) {
        await this.renewIntegrationSubscriptions(integration);
      }
      
    } catch (error) {
      log.error({ error }, 'Failed to renew expired subscriptions');
    }
  }
  
  /**
   * Renova subscriptions de uma integração específica
   */
  private async renewIntegrationSubscriptions(integration: IOutlookIntegration): Promise<void> {
    const originalTargetUser = process.env.TARGET_USER;
    process.env.TARGET_USER = integration.email;
    
    try {
      for (const subscription of integration.subscriptions) {
        if (subscription.status !== 'active') continue;
        
        try {
          const renewed = await renewSubscription(subscription.subscriptionId);
          
          subscription.expiresAt = new Date(renewed.expirationDateTime);
          subscription.status = 'active';
          
          log.info({ 
            integrationId: integration.id,
            subscriptionId: subscription.subscriptionId,
            newExpiresAt: renewed.expirationDateTime 
          }, 'Subscription renewed');
          
        } catch (error) {
          log.error({ 
            error,
            integrationId: integration.id,
            subscriptionId: subscription.subscriptionId 
          }, 'Failed to renew subscription');
          
          subscription.status = 'failed';
        }
      }
      
      await (integration as any).save();
      
    } finally {
      if (originalTargetUser) {
        process.env.TARGET_USER = originalTargetUser;
      }
    }
  }
}

export const integrationService = new IntegrationService();
