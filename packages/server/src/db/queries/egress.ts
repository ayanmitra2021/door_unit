import type Database from 'better-sqlite3';

export function addEgressBytes(
  db: Database.Database,
  date: string,
  category: string,
  bytes: number,
): void {
  db.prepare(
    `INSERT INTO egress_daily (date, category, bytes) VALUES (?, ?, ?)
     ON CONFLICT(date, category) DO UPDATE SET bytes = bytes + excluded.bytes`,
  ).run(date, category, bytes);
}

export function getMonthlyEgress(db: Database.Database, month: string): number {
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(bytes), 0) AS total FROM egress_daily WHERE date LIKE ?`,
    )
    .get(`${month}%`) as { total: number };
  return row.total;
}

export function getDailyBreakdown(
  db: Database.Database,
  date: string,
): Record<string, number> {
  const rows = db
    .prepare('SELECT category, bytes FROM egress_daily WHERE date = ?')
    .all(date) as { category: string; bytes: number }[];
  return Object.fromEntries(rows.map((r) => [r.category, r.bytes]));
}
