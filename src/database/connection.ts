import mongoose from 'mongoose';
import { moduleLogger } from '../logger.js';

const log = moduleLogger('database');

let isConnected = false;

export async function connectToMongoDB(connectionString: string): Promise<void> {
  if (isConnected) {
    log.info('Already connected to MongoDB');
    return;
  }

  try {
    await mongoose.connect(connectionString, {
      dbName: 'outlookMonitor',
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });

    isConnected = true;
    log.info('Successfully connected to MongoDB Atlas');

    // Handle connection events
    mongoose.connection.on('error', (error: any) => {
      log.error({ error }, 'MongoDB connection error');
    });

    mongoose.connection.on('disconnected', () => {
      log.warn('MongoDB disconnected');
      isConnected = false;
    });

    mongoose.connection.on('reconnected', () => {
      log.info('MongoDB reconnected');
      isConnected = true;
    });

  } catch (error) {
    log.error({ error }, 'Failed to connect to MongoDB');
    throw error;
  }
}

export async function disconnectFromMongoDB(): Promise<void> {
  if (!isConnected) {
    return;
  }

  try {
    await mongoose.disconnect();
    isConnected = false;
    log.info('Disconnected from MongoDB');
  } catch (error) {
    log.error({ error }, 'Error disconnecting from MongoDB');
    throw error;
  }
}

export function getConnectionStatus(): boolean {
  return isConnected && mongoose.connection.readyState === 1;
}
