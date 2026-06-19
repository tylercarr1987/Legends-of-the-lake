import { db, getMeta, setMeta, type QueuedCatch } from './offline-db';
import { saveCatch, type CatchInput } from './catches';

// =============================================================================
// Offline catch queue + background sync (§10). Logging works fully offline:
// catches land in IndexedDB and flush to Supabase on reconnect or app load.
// A "lol:queue-changed" window event lets the UI (sync indicator, Downloads
// screen) refresh without polling.
// =============================================================================

const QUEUE_EVENT = 'lol:queue-changed';

function emitChange() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(QUEUE_EVENT));
}

export function onQueueChange(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(QUEUE_EVENT, cb);
  return () => window.removeEventListener(QUEUE_EVENT, cb);
}

export async function enqueueCatch(input: CatchInput, photo: File): Promise<string> {
  const id = crypto.randomUUID();
  await db().queuedCatches.add({
    id,
    input,
    photo,
    photoType: photo.type || 'image/jpeg',
    photoName: photo.name || 'catch.jpg',
    speciesKey: input.species,
    lengthIn: input.lengthIn,
    status: 'pending',
    createdAt: Date.now(),
  });
  emitChange();
  return id;
}

export async function pendingCount(): Promise<number> {
  return db().queuedCatches.count();
}

export async function listQueued(): Promise<QueuedCatch[]> {
  return db().queuedCatches.orderBy('createdAt').toArray();
}

export async function removeQueued(id: string): Promise<void> {
  await db().queuedCatches.delete(id);
  emitChange();
}

let syncing = false;

export interface SyncSummary {
  synced: number;
  failed: number;
  skipped: boolean; // true when offline / already running
}

// Flush the queue. Each item re-runs the normal save path (upload + insert);
// on success it's removed, on failure it's marked 'error' and retried later.
export async function syncQueue(): Promise<SyncSummary> {
  if (syncing) return { synced: 0, failed: 0, skipped: true };
  if (typeof navigator !== 'undefined' && !navigator.onLine)
    return { synced: 0, failed: 0, skipped: true };

  syncing = true;
  let synced = 0;
  let failed = 0;
  try {
    const items = await db().queuedCatches.orderBy('createdAt').toArray();
    for (const item of items) {
      await db().queuedCatches.update(item.id, { status: 'syncing', error: undefined });
      emitChange();
      try {
        const photo = new File([item.photo], item.photoName, { type: item.photoType });
        // caughtAt round-trips through IndexedDB as a Date already.
        const input: CatchInput = {
          ...item.input,
          caughtAt: new Date(item.input.caughtAt),
        };
        await saveCatch(input, photo);
        await db().queuedCatches.delete(item.id);
        synced++;
      } catch (err) {
        failed++;
        await db().queuedCatches.update(item.id, {
          status: 'error',
          error: err instanceof Error ? err.message : 'sync failed',
        });
      }
      emitChange();
    }
    if (synced > 0) await setMeta('lastSyncedAt', Date.now());
  } finally {
    syncing = false;
  }
  return { synced, failed, skipped: false };
}

export async function lastSyncedAt(): Promise<number | null> {
  return getMeta<number | null>('lastSyncedAt', null);
}

// Auto-flush on reconnect. Call once from a top-level client component.
let started = false;
export function startAutoSync() {
  if (started || typeof window === 'undefined') return;
  started = true;
  const tryFlush = () => {
    void syncQueue();
  };
  window.addEventListener('online', tryFlush);
  // Initial flush shortly after load (gives auth a moment to hydrate).
  setTimeout(tryFlush, 2500);
}
