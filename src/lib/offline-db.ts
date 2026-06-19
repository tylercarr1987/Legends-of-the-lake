import Dexie, { type Table } from 'dexie';
import type { CatchInput } from './catches';

// =============================================================================
// On-device store for offline catch logging (§10). A catch logged with no
// signal is written here (photo blob + all fields) and flushed to Supabase on
// reconnect. Dexie over IndexedDB; Blobs and Dates survive structured-clone.
// =============================================================================

export type QueueStatus = 'pending' | 'syncing' | 'error';

export interface QueuedCatch {
  id: string;
  input: CatchInput; // caughtAt is a Date — stored as-is
  photo: Blob;
  photoType: string;
  photoName: string;
  // denormalized for the pending list UI
  speciesKey: string;
  lengthIn: number;
  status: QueueStatus;
  error?: string;
  createdAt: number;
}

class LolDB extends Dexie {
  queuedCatches!: Table<QueuedCatch, string>;
  meta!: Table<{ key: string; value: unknown }, string>;

  constructor() {
    super('legends-of-the-lake');
    this.version(1).stores({
      queuedCatches: 'id, status, createdAt',
      meta: 'key',
    });
  }
}

let _db: LolDB | null = null;
export function db(): LolDB {
  if (!_db) _db = new LolDB();
  return _db;
}

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const row = await db().meta.get(key);
  return row ? (row.value as T) : fallback;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db().meta.put({ key, value });
}
