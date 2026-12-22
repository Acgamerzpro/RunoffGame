import { getApp, getApps, initializeApp } from 'firebase/app';
import { getDatabase, type Database } from 'firebase/database';
import { firebaseConfig, isFirebaseConfigured } from './config';

let cached: Database | null = null;

export function db(): Database {
  if (cached) return cached;
  if (!isFirebaseConfigured) {
    throw new Error('Firebase is not configured. Fill in .env and restart the dev server.');
  }
  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  cached = getDatabase(app);
  return cached;
}

export const DB_PATHS = {
  game: (code: string) => `games/${code}`,
  live: (code: string) => `live/${code}`,
  feed: (code: string) => `feed/${code}`,
  pushToken: (playerId: string) => `pushTokens/${playerId}`,
};
