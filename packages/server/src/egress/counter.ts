import { readFileSync } from 'node:fs';
import type Database from 'better-sqlite3';
import { addEgressBytes, getDailyBreakdown, getMonthlyEgress } from '../db/queries/egress.js';

export type EgressCategory = 'console_ws' | 'notify' | 'relay' | 'turn';

// In-memory accumulators flushed to DB every minute
const pending: Partial<Record<EgressCategory, number>> = {};

function today(): string {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD
}

function month(): string {
  return new Date().toISOString().slice(0, 7); // YYYY-MM
}

export function countBytes(category: EgressCategory, bytes: number): void {
  pending[category] = (pending[category] ?? 0) + bytes;
}

export function flushToDb(db: Database.Database): void {
  const date = today();
  for (const [cat, bytes] of Object.entries(pending) as [EgressCategory, number][]) {
    if (bytes > 0) {
      addEgressBytes(db, date, cat, bytes);
      pending[cat] = 0;
    }
  }
}

export function getEgressSummary(
  db: Database.Database,
): { monthlyBudgetMB: number; usedMB: number; pct: number; byCategory: Record<string, number>; month: string } {
  flushToDb(db);
  const mon = month();
  const usedBytes = getMonthlyEgress(db, mon);
  const breakdown = getDailyBreakdown(db, today());
  // Add pending (not yet flushed)
  for (const [cat, bytes] of Object.entries(pending) as [EgressCategory, number][]) {
    if (bytes > 0) breakdown[cat] = (breakdown[cat] ?? 0) + bytes;
  }
  const budgetMB = 900; // conservative cap below GCP 1 GB free tier
  const usedMB = usedBytes / (1024 * 1024);
  return {
    monthlyBudgetMB: budgetMB,
    usedMB: Math.round(usedMB * 100) / 100,
    pct: Math.round((usedMB / budgetMB) * 10000) / 100,
    byCategory: breakdown,
    month: mon,
  };
}

/** Parse /proc/net/dev and return bytes transmitted on the given interface. */
export function readProcNetDevTx(iface: string): number | undefined {
  try {
    const content = readFileSync('/proc/net/dev', 'utf8');
    for (const line of content.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed.startsWith(iface + ':')) continue;
      const cols = trimmed.split(/\s+/);
      // Format: iface: rx_bytes rx_pkts ... tx_bytes tx_pkts ...
      // Columns: 0=iface, 1-8=rx fields, 9=tx_bytes
      const txBytes = Number(cols[9]);
      return isNaN(txBytes) ? undefined : txBytes;
    }
    return undefined;
  } catch {
    return undefined;
  }
}
