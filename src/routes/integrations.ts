import { Router } from 'express';
import { integrationService } from '../services/IntegrationService.js';
import { moduleLogger } from '../logger.js';
import { z } from 'zod';

const router = Router();
const log = moduleLogger('integrations-api');

// Validation schemas
const createIntegrationSchema = z.object({
  userId: z.string().min(1, 'userId is required'),
  email: z.string().email('Valid email is required'),
  tenantId: z.string().optional()
});

const activateMonitoringSchema = z.object({
  userId: z.string().min(1, 'userId is required'),
  selectedFolders: z.array(z.object({
    folderId: z.string().min(1, 'folderId is required'),
    folderName: z.string().min(1, 'folderName is required')
  })).min(1, 'At least one folder must be selected')
});

const userIdSchema = z.object({
  userId: z.string().min(1, 'userId is required')
});

/**
 * POST /api/integrations
 * Cria uma nova integração do Outlook
 */
router.post('/', async (req, res) => {
  try {
    const { userId, email, tenantId } = createIntegrationSchema.parse(req.body);
    
    log.info({ userId, email, tenantId }, 'Creating new integration');
    
    const integrationId = await integrationService.createIntegration(userId, email, tenantId);
    
    res.status(201).json({
      success: true,
      integrationId,
      message: 'Integration created successfully'
    });
    
  } catch (error) {
    if (error instanceof z.ZodError) {
      log.warn({ error: error.errors }, 'Validation error creating integration');
      return res.status(400).json({
        success: false,
        error: 'Validation error',
        details: error.errors
      });
    }
    
    log.error({ error }, 'Failed to create integration');
    res.status(500).json({
      success: false,
      error: 'Failed to create integration',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/integrations/:integrationId/folders
 * Lista pastas disponíveis para monitoramento
 */
router.get('/:integrationId/folders', async (req, res) => {
  try {
    const { integrationId } = req.params;
    const { userId } = userIdSchema.parse(req.query);
    
    log.info({ integrationId, userId }, 'Listing folders for integration');
    
    const folders = await integrationService.listAvailableFolders(integrationId, userId);
    
    res.json({
      success: true,
      folders: folders.map(folder => ({
        id: folder.id,
        displayName: folder.displayName,
        parentFolderId: folder.parentFolderId,
        unreadItemCount: folder.unreadItemCount,
        totalItemCount: folder.totalItemCount,
        wellKnownName: folder.wellKnownName,
        childFolderCount: folder.childFolderCount
      }))
    });
    
  } catch (error) {
    if (error instanceof z.ZodError) {
      log.warn({ error: error.errors }, 'Validation error listing folders');
      return res.status(400).json({
        success: false,
        error: 'Validation error',
        details: error.errors
      });
    }
    
    log.error({ error, integrationId: req.params.integrationId }, 'Failed to list folders');
    res.status(500).json({
      success: false,
      error: 'Failed to list folders',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * POST /api/integrations/:integrationId/activate
 * Ativa monitoramento para pastas selecionadas
 */
router.post('/:integrationId/activate', async (req, res) => {
  try {
    const { integrationId } = req.params;
    const { userId, selectedFolders } = activateMonitoringSchema.parse(req.body);
    
    log.info({ 
      integrationId, 
      userId, 
      folderCount: selectedFolders.length 
    }, 'Activating monitoring');
    
    await integrationService.activateMonitoring(integrationId, userId, selectedFolders);
    
    res.json({
      success: true,
      message: 'Monitoring activated successfully',
      activatedFolders: selectedFolders.length
    });
    
  } catch (error) {
    if (error instanceof z.ZodError) {
      log.warn({ error: error.errors }, 'Validation error activating monitoring');
      return res.status(400).json({
        success: false,
        error: 'Validation error',
        details: error.errors
      });
    }
    
    log.error({ error, integrationId: req.params.integrationId }, 'Failed to activate monitoring');
    res.status(500).json({
      success: false,
      error: 'Failed to activate monitoring',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * POST /api/integrations/:integrationId/deactivate
 * Desativa monitoramento
 */
router.post('/:integrationId/deactivate', async (req, res) => {
  try {
    const { integrationId } = req.params;
    const { userId } = userIdSchema.parse(req.body);
    
    log.info({ integrationId, userId }, 'Deactivating monitoring');
    
    await integrationService.deactivateMonitoring(integrationId, userId);
    
    res.json({
      success: true,
      message: 'Monitoring deactivated successfully'
    });
    
  } catch (error) {
    if (error instanceof z.ZodError) {
      log.warn({ error: error.errors }, 'Validation error deactivating monitoring');
      return res.status(400).json({
        success: false,
        error: 'Validation error',
        details: error.errors
      });
    }
    
    log.error({ error, integrationId: req.params.integrationId }, 'Failed to deactivate monitoring');
    res.status(500).json({
      success: false,
      error: 'Failed to deactivate monitoring',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/integrations/user/:userId
 * Lista integrações de um usuário
 */
router.get('/user/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    
    log.info({ userId }, 'Getting user integrations');
    
    const integrations = await integrationService.getUserIntegrations(userId);
    
    res.json({
      success: true,
      integrations: integrations.map(integration => ({
        id: integration.id,
        email: integration.email,
        active: integration.active,
        monitoredFolders: integration.monitoredFolders.filter(f => f.isActive),
        createdAt: integration.createdAt,
        updatedAt: integration.updatedAt,
        lastActivityAt: integration.lastActivityAt,
        stats: integration.stats
      }))
    });
    
  } catch (error) {
    log.error({ error, userId: req.params.userId }, 'Failed to get user integrations');
    res.status(500).json({
      success: false,
      error: 'Failed to get user integrations',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/integrations/:integrationId
 * Obtém detalhes de uma integração
 */
router.get('/:integrationId', async (req, res) => {
  try {
    const { integrationId } = req.params;
    const { userId } = userIdSchema.parse(req.query);
    
    log.info({ integrationId, userId }, 'Getting integration details');
    
    const integration = await integrationService.getIntegrationDetails(integrationId, userId);
    
    if (!integration) {
      return res.status(404).json({
        success: false,
        error: 'Integration not found'
      });
    }
    
    res.json({
      success: true,
      integration: {
        id: integration.id,
        userId: integration.userId,
        email: integration.email,
        tenantId: integration.tenantId,
        active: integration.active,
        authFlow: integration.authFlow,
        monitoredFolders: integration.monitoredFolders,
        subscriptions: integration.subscriptions,
        settings: integration.settings,
        stats: integration.stats,
        createdAt: integration.createdAt,
        updatedAt: integration.updatedAt,
        lastActivityAt: integration.lastActivityAt
      }
    });
    
  } catch (error) {
    if (error instanceof z.ZodError) {
      log.warn({ error: error.errors }, 'Validation error getting integration details');
      return res.status(400).json({
        success: false,
        error: 'Validation error',
        details: error.errors
      });
    }
    
    log.error({ error, integrationId: req.params.integrationId }, 'Failed to get integration details');
    res.status(500).json({
      success: false,
      error: 'Failed to get integration details',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * DELETE /api/integrations/:integrationId
 * Remove uma integração
 */
router.delete('/:integrationId', async (req, res) => {
  try {
    const { integrationId } = req.params;
    const { userId } = userIdSchema.parse(req.body);
    
    log.info({ integrationId, userId }, 'Deleting integration');
    
    await integrationService.deleteIntegration(integrationId, userId);
    
    res.json({
      success: true,
      message: 'Integration deleted successfully'
    });
    
  } catch (error) {
    if (error instanceof z.ZodError) {
      log.warn({ error: error.errors }, 'Validation error deleting integration');
      return res.status(400).json({
        success: false,
        error: 'Validation error',
        details: error.errors
      });
    }
    
    log.error({ error, integrationId: req.params.integrationId }, 'Failed to delete integration');
    res.status(500).json({
      success: false,
      error: 'Failed to delete integration',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/integrations/:integrationId/status
 * Obtém status detalhado de uma integração
 */
router.get('/:integrationId/status', async (req, res) => {
  try {
    const { integrationId } = req.params;
    const { userId } = userIdSchema.parse(req.query);
    
    const integration = await integrationService.getIntegrationDetails(integrationId, userId);
    
    if (!integration) {
      return res.status(404).json({
        success: false,
        error: 'Integration not found'
      });
    }
    
    // Calcular status das subscriptions
    const now = new Date();
    const subscriptionStatus = integration.subscriptions.map(sub => ({
      subscriptionId: sub.subscriptionId,
      folderId: sub.folderId,
      status: sub.status,
      expiresAt: sub.expiresAt,
      isExpired: sub.expiresAt <= now,
      expiresInMinutes: Math.round((sub.expiresAt.getTime() - now.getTime()) / (1000 * 60))
    }));
    
    res.json({
      success: true,
      status: {
        integrationId: integration.id,
        active: integration.active,
        email: integration.email,
        monitoredFoldersCount: integration.monitoredFolders.filter(f => f.isActive).length,
        activeSubscriptionsCount: integration.subscriptions.filter(s => s.status === 'active').length,
        subscriptions: subscriptionStatus,
        stats: integration.stats,
        lastActivityAt: integration.lastActivityAt
      }
    });
    
  } catch (error) {
    if (error instanceof z.ZodError) {
      log.warn({ error: error.errors }, 'Validation error getting integration status');
      return res.status(400).json({
        success: false,
        error: 'Validation error',
        details: error.errors
      });
    }
    
    log.error({ error, integrationId: req.params.integrationId }, 'Failed to get integration status');
    res.status(500).json({
      success: false,
      error: 'Failed to get integration status',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

export { router as integrationsRouter };
