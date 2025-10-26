import mongoose, { Schema, Document } from 'mongoose';

export interface IMonitoredFolder {
  folderId: string;
  folderName: string;
  subscriptionId?: string;
  isActive: boolean;
  createdAt: Date;
  lastSyncAt?: Date;
}

export interface IOutlookIntegration extends Document {
  userId: string;
  email: string;
  tenantId?: string;
  active: boolean;
  monitoredFolders: IMonitoredFolder[];
  authFlow: 'delegated' | 'application';
  
  // Subscription management
  subscriptions: {
    subscriptionId: string;
    folderId: string;
    expiresAt: Date;
    status: 'active' | 'expired' | 'failed';
  }[];
  
  // Metadata
  createdAt: Date;
  updatedAt: Date;
  lastActivityAt?: Date;
  
  // Configuration
  settings: {
    processImmediately: boolean;
    webhookUrl?: string;
    notificationPreferences?: {
      email?: boolean;
      webhook?: boolean;
    };
  };
  
  // Statistics
  stats: {
    totalMessagesProcessed: number;
    lastProcessedMessageAt?: Date;
    errorsCount: number;
    lastErrorAt?: Date;
  };
}

const MonitoredFolderSchema = new Schema<IMonitoredFolder>({
  folderId: {
    type: String,
    required: true,
    index: true
  },
  folderName: {
    type: String,
    required: true
  },
  subscriptionId: {
    type: String,
    sparse: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  lastSyncAt: {
    type: Date
  }
});

const SubscriptionSchema = new Schema({
  subscriptionId: {
    type: String,
    required: true,
  },
  folderId: {
    type: String,
    required: true
  },
  expiresAt: {
    type: Date,
    required: true,
    index: { expireAfterSeconds: 0 }
  },
  status: {
    type: String,
    enum: ['active', 'expired', 'failed'],
    default: 'active'
  }
});

const OutlookIntegrationSchema = new Schema<IOutlookIntegration>({
  userId: {
    type: String,
    required: true,
    index: true
  },
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
    index: true
  },
  tenantId: {
    type: String,
    sparse: true
  },
  active: {
    type: Boolean,
    default: false,
    index: true
  },
  monitoredFolders: [MonitoredFolderSchema],
  authFlow: {
    type: String,
    enum: ['delegated', 'application'],
    default: 'application'
  },
  subscriptions: [SubscriptionSchema],
  
  // Metadata
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  },
  lastActivityAt: {
    type: Date
  },
  
  // Configuration
  settings: {
    processImmediately: {
      type: Boolean,
      default: false
    },
    webhookUrl: {
      type: String
    },
    notificationPreferences: {
      email: {
        type: Boolean,
        default: true
      },
      webhook: {
        type: Boolean,
        default: true
      }
    }
  },
  
  // Statistics
  stats: {
    totalMessagesProcessed: {
      type: Number,
      default: 0
    },
    lastProcessedMessageAt: {
      type: Date
    },
    errorsCount: {
      type: Number,
      default: 0
    },
    lastErrorAt: {
      type: Date
    }
  }
}, {
  timestamps: true,
  collection: 'outlookIntegrations'
});

// Indexes
OutlookIntegrationSchema.index({ userId: 1, email: 1 }, { unique: true });
OutlookIntegrationSchema.index({ active: 1, updatedAt: -1 });
OutlookIntegrationSchema.index({ 'subscriptions.expiresAt': 1 });

// Pre-save middleware
OutlookIntegrationSchema.pre('save', function(this: IOutlookIntegration, next: any) {
  this.updatedAt = new Date();
  next();
});

// Methods
OutlookIntegrationSchema.methods.addFolder = function(folderId: string, folderName: string) {
  const existingFolder = this.monitoredFolders.find((f: IMonitoredFolder) => f.folderId === folderId);
  
  if (existingFolder) {
    existingFolder.isActive = true;
    existingFolder.folderName = folderName; // Update name in case it changed
  } else {
    this.monitoredFolders.push({
      folderId,
      folderName,
      isActive: true,
      createdAt: new Date()
    });
  }
};

OutlookIntegrationSchema.methods.removeFolder = function(folderId: string) {
  const folderIndex = this.monitoredFolders.findIndex((f: IMonitoredFolder) => f.folderId === folderId);
  if (folderIndex > -1) {
    this.monitoredFolders[folderIndex].isActive = false;
  }
};

OutlookIntegrationSchema.methods.addSubscription = function(subscriptionId: string, folderId: string, expiresAt: Date) {
  // Remove existing subscription for this folder
  this.subscriptions = this.subscriptions.filter((s: any) => s.folderId !== folderId);
  
  // Add new subscription
  this.subscriptions.push({
    subscriptionId,
    folderId,
    expiresAt,
    status: 'active'
  });
  
  // Update folder subscription ID
  const folder = this.monitoredFolders.find((f: IMonitoredFolder) => f.folderId === folderId);
  if (folder) {
    folder.subscriptionId = subscriptionId;
  }
};

OutlookIntegrationSchema.methods.updateStats = function(messagesProcessed: number = 1, hasError: boolean = false) {
  this.stats.totalMessagesProcessed += messagesProcessed;
  this.stats.lastProcessedMessageAt = new Date();
  this.lastActivityAt = new Date();
  
  if (hasError) {
    this.stats.errorsCount += 1;
    this.stats.lastErrorAt = new Date();
  }
};

// Static methods
OutlookIntegrationSchema.statics.findByUserId = function(userId: string) {
  return this.find({ userId, active: true });
};

OutlookIntegrationSchema.statics.findByEmail = function(email: string) {
  return this.findOne({ email: email.toLowerCase(), active: true });
};

OutlookIntegrationSchema.statics.findActiveIntegrations = function() {
  return this.find({ active: true }).sort({ updatedAt: -1 });
};

OutlookIntegrationSchema.statics.findExpiredSubscriptions = function() {
  const now = new Date();
  return this.find({
    'subscriptions.expiresAt': { $lte: now },
    'subscriptions.status': 'active'
  });
};

export const OutlookIntegration = mongoose.model<IOutlookIntegration>('OutlookIntegration', OutlookIntegrationSchema);
