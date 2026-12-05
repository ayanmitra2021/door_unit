import { mkdir, writeFile, readdir, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type Database from 'better-sqlite3';

let snapshotDir: string;

export function initSnapshotStore(dataDir: string): void {
  snapshotDir = join(dataDir, 'snapshots');
}

export async function saveSnapshot(eventId: string, jpeg: Buffer): Promise<string> {
  await mkdir(snapshotDir, { recursive: true });
  const filename = `${eventId}.jpg`;
  const fullPath = join(snapshotDir, filename);
  await writeFile(fullPath, jpeg);
  return fullPath;
}

/** Delete snapshots and DB event rows older than retentionDays. Enforce maxDiskMB. */
export async function runRetention(
  db: Database.Database,
  retentionDays: number,
  maxDiskMB: number,
): Promise<void> {
  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;

  // Delete old event rows and their snapshot files
  const oldEvents = db
    .prepare('SELECT id, snapshot_path FROM events WHERE ts < ?')
    .all(cutoff) as { id: string; snapshot_path: string | null }[];

  for (const ev of oldEvents) {
    if (ev.snapshot_path) {
      try { await unlink(ev.snapshot_path); } catch { /* already gone */ }
    }
  }

  if (oldEvents.length > 0) {
    db.prepare(`DELETE FROM events WHERE ts < ?`).run(cutoff);
  }

  // Enforce maxDiskMB — delete oldest first until under limit
  const maxBytes = maxDiskMB * 1024 * 1024;
  await enforceMaxDisk(db, maxBytes);
}

async function enforceMaxDisk(db: Database.Database, maxBytes: number): Promise<void> {
  try {
    const files = await readdir(snapshotDir);
    const entries: { path: string; size: number; mtime: number }[] = [];

    for (const f of files) {
      if (!f.endsWith('.jpg')) continue;
      const p = join(snapshotDir, f);
      try {
        const s = await stat(p);
        entries.push({ path: p, size: s.size, mtime: s.mtimeMs });
      } catch { /* skip */ }
    }

    entries.sort((a, b) => a.mtime - b.mtime); // oldest first

    let totalBytes = entries.reduce((sum, e) => sum + e.size, 0);
    for (const entry of entries) {
      if (totalBytes <= maxBytes) break;
      try {
        await unlink(entry.path);
        totalBytes -= entry.size;
        // Also remove the DB row if still present
        db.prepare('DELETE FROM events WHERE snapshot_path = ?').run(entry.path);
      } catch { /* skip */ }
    }
  } catch { /* snapshot dir may not exist yet */ }
}
