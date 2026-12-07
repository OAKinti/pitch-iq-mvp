import AsyncStorage from '@react-native-async-storage/async-storage';
import { createMemoryStorage, type KeyValueStorage } from './localProfile';

export const SQUAD_KEY = 'pitchiq.squad.v1';

/** The Live-mode squad created for one anonymous user; reused only while that same user is signed in. */
export interface StoredSquad {
  id: string;
  userId: string;
}

export interface SquadStore {
  load(): Promise<StoredSquad | null>;
  /** Never throws (falls back to memory). */
  save(squad: StoredSquad): Promise<void>;
}

export function parseSquad(raw: string | null): StoredSquad | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    return typeof o.id === 'string' && o.id && typeof o.userId === 'string' && o.userId
      ? { id: o.id, userId: o.userId }
      : null;
  } catch {
    return null;
  }
}

export function createSquadStore(storage: KeyValueStorage = AsyncStorage): SquadStore {
  const fallback = createMemoryStorage();
  let useFallback = false;
  const pick = (): KeyValueStorage => (useFallback ? fallback : storage);
  return {
    async load() {
      try {
        return parseSquad(await pick().getItem(SQUAD_KEY));
      } catch {
        useFallback = true;
        return parseSquad(await fallback.getItem(SQUAD_KEY));
      }
    },
    async save(squad) {
      try {
        await pick().setItem(SQUAD_KEY, JSON.stringify(squad));
      } catch {
        useFallback = true;
        await fallback.setItem(SQUAD_KEY, JSON.stringify(squad));
      }
    },
  };
}
