import { prisma } from "@/lib/db";
import { dayKey, eatMidnight, eatParts, growthPct, monthKey, monthLabel, pgTs } from "@/lib/services/admin-analysis";

// ─────────────────────────────────────────────────────────────────────────────
//  One warehouse's own stock figures, for the warehouse home (/warehouse).
//  Pieces only: never money, prices, cost or other warehouses' stock.
//
//  Read from the stock movement log of this warehouse (lib/services/inventory.ts
//  applyMovement), summed in Postgres by Tanzania day:
//    · received      INBOUND                                   (stock in)
//    · to reps       ASSIGNED without an order, not a void     (rep collections)
//    · to partners   DISTRIBUTED against a partner order       (dispatches)
//    · returned      RESTOCKED                                 (back on the shelf)
// ─────────────────────────────────────────────────────────────────────────────

export type MoveFigures = { received: number; toReps: number; toPartners: number; returned: number; out: number };
export type MovePoint = MoveFigures & { key: string; label: string };

export type WarehouseAnalysis = {
  today: MoveFigures;
  month: MoveFigures & { label: string };
  lastMonth: MoveFigures & { label: string };
  growth: { received: number | null; out: number | null; toReps: number | null; toPartners: number | null };
  months: MovePoint[]; // last 12, oldest first
  daily: MovePoint[]; // last 30 days, oldest first
  topOut: { name: string; sku: string; units: number }[]; // this month
};

type Row = { d: string; received: number; reps: number; partners: number; returned: number };
const zero = (): MoveFigures => ({ received: 0, toReps: 0, toPartners: 0, returned: 0, out: 0 });

export async function getWarehouseAnalysis(warehouseName: string): Promise<WarehouseAnalysis> {
  const now = new Date();
  const { y, m, d } = eatParts(now);
  const since = pgTs(eatMidnight(y, m - 11, 1));
  const mo = pgTs(eatMidnight(y, m, 1));

  const [rows, top] = await Promise.all([
    prisma.$queryRaw<Row[]>`
      SELECT to_char(sm."createdAt" + interval '3 hours', 'YYYY-MM-DD') AS d,
             SUM(CASE WHEN sm.type = 'INBOUND' THEN sm.quantity ELSE 0 END)::float8 AS received,
             SUM(CASE WHEN sm.type = 'ASSIGNED' AND sm."requestId" IS NULL
                       AND COALESCE(sm.reference, '') NOT LIKE 'VOID%' THEN sm.quantity ELSE 0 END)::float8 AS reps,
             SUM(CASE WHEN sm.type = 'DISTRIBUTED' AND sm."requestId" IS NOT NULL THEN sm.quantity ELSE 0 END)::float8 AS partners,
             SUM(CASE WHEN sm.type = 'RESTOCKED' THEN sm.quantity ELSE 0 END)::float8 AS returned
      FROM "StockMovement" sm
      WHERE sm."warehouseName" = ${warehouseName} AND sm."createdAt" >= ${since}::timestamp
      GROUP BY 1`,
    prisma.$queryRaw<{ name: string; sku: string; units: number }[]>`
      SELECT p.name, p.sku, SUM(sm.quantity)::float8 AS units
      FROM "StockMovement" sm JOIN "Product" p ON p.id = sm."productId"
      WHERE sm."warehouseName" = ${warehouseName} AND sm."createdAt" >= ${mo}::timestamp
        AND ((sm.type = 'ASSIGNED' AND sm."requestId" IS NULL AND COALESCE(sm.reference, '') NOT LIKE 'VOID%')
          OR (sm.type = 'DISTRIBUTED' AND sm."requestId" IS NOT NULL))
      GROUP BY p.id, p.name, p.sku
      ORDER BY units DESC
      LIMIT 6`,
  ]);

  const byDay = new Map(rows.map((r) => [r.d, r]));
  const fig = (r?: Row): MoveFigures => {
    if (!r) return zero();
    return { received: r.received, toReps: r.reps, toPartners: r.partners, returned: r.returned, out: r.reps + r.partners };
  };
  const sumRange = (from: string, to: string): MoveFigures => {
    const f = zero();
    for (const r of rows) {
      if (r.d < from || r.d > to) continue;
      f.received += r.received;
      f.toReps += r.reps;
      f.toPartners += r.partners;
      f.returned += r.returned;
    }
    f.out = f.toReps + f.toPartners;
    return f;
  };

  const todayKey = dayKey(y, m, d);
  const month = { ...sumRange(dayKey(y, m, 1), todayKey), label: monthLabel(y, m, "long") };
  const lastMonth = { ...sumRange(dayKey(y, m - 1, 1), dayKey(y, m, 0)), label: monthLabel(y, m - 1) };

  const months: MovePoint[] = [];
  for (let i = 11; i >= 0; i--) {
    const dt = new Date(Date.UTC(y, m - i, 1));
    const yy = dt.getUTCFullYear();
    const mm = dt.getUTCMonth();
    months.push({ key: monthKey(yy, mm), label: monthLabel(yy, mm), ...sumRange(dayKey(yy, mm, 1), i === 0 ? todayKey : dayKey(yy, mm + 1, 0)) });
  }
  const daily: MovePoint[] = [];
  for (let i = 29; i >= 0; i--) {
    const k = dayKey(y, m, d - i);
    daily.push({
      key: k,
      label: new Date(`${k}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
      ...fig(byDay.get(k)),
    });
  }

  return {
    today: fig(byDay.get(todayKey)),
    month,
    lastMonth,
    growth: {
      received: growthPct(month.received, lastMonth.received),
      out: growthPct(month.out, lastMonth.out),
      toReps: growthPct(month.toReps, lastMonth.toReps),
      toPartners: growthPct(month.toPartners, lastMonth.toPartners),
    },
    months,
    daily,
    topOut: top,
  };
}
