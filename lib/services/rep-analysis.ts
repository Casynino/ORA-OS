import { prisma } from "@/lib/db";
import { dayKey, eatMidnight, eatParts, growthPct, monthKey, monthLabel, pgTs } from "@/lib/services/admin-analysis";

// ─────────────────────────────────────────────────────────────────────────────
//  One sales rep's own figures, for their home (/rep). Only their sales, their
//  collections, their credit customers and the stock they carry: never company
//  totals, other reps, warehouse quantities, cost or profit.
//
//  Same rules as the rep's other pages (lib/services/field.ts getRepOverview):
//    · a sale counts while Finance has not rejected it (pending shows: it is the
//      rep's own submitted work), never when voided
//    · opening balances (migrated debt) are owed, but are not sales
//    · "collected" = credit repayments the rep recorded, not rejected
//  Summed in Postgres by Tanzania day (EAT), like the CEO and Finance homes.
// ─────────────────────────────────────────────────────────────────────────────

export type RepFigures = { sales: number; cash: number; credit: number; units: number; collected: number };
export type RepPoint = RepFigures & { key: string; label: string };
export type OwedRow = {
  id: string;
  customerId: string | null;
  customer: string;
  amount: number;
  dueDate: Date | null;
  daysOverdue: number;
};

export type RepAnalysis = {
  today: RepFigures;
  month: RepFigures & { label: string };
  lastMonth: RepFigures & { label: string };
  growth: { sales: number | null; cash: number | null; credit: number | null; units: number | null; collected: number | null };
  /** Today's sales against the recent days that had sales. */
  dailyAverage: { pct: number; avg: number; days: number } | null;
  months: RepPoint[]; // last 12, oldest first
  daily: RepPoint[]; // last 30 days, oldest first
  topProducts: { name: string; sku: string; value: number; units: number }[];
  owed: {
    total: number;
    overdueTotal: number;
    overdueCount: number;
    dueThisWeek: number;
    aging: { key: "current" | "late30" | "late60" | "late60plus"; label: string; value: number; count: number }[];
    overdue: OwedRow[]; // most days late first
    dueSoon: OwedRow[]; // soonest first, before month-end
  };
  /** Sales Finance has not confirmed yet. */
  waiting: { count: number; amount: number };
  customersBoughtMonth: number;
  stock: { name: string; sku: string; sellable: number; samples: number; perCarton: number; low: boolean; forSale: boolean }[];
};

const DAY_MS = 86_400_000;
const zero = (): RepFigures => ({ sales: 0, cash: 0, credit: 0, units: 0, collected: 0 });

export async function getRepAnalysis(repId: string): Promise<RepAnalysis> {
  const now = new Date();
  const { y, m, d } = eatParts(now);
  const since = pgTs(eatMidnight(y, m - 11, 1));
  const monthStart = eatMidnight(y, m, 1);
  const mo = pgTs(monthStart);
  const monthEnd = eatMidnight(y, m + 1, 1);

  const [salesRows, collectRows, productRows, openCredit, waiting, bought, stock] = await Promise.all([
    prisma.$queryRaw<{ d: string; sales: number; credit: number; units: number }[]>`
      SELECT to_char(fs."createdAt" + interval '3 hours', 'YYYY-MM-DD') AS d,
             SUM(fs.total)::float8 AS sales,
             SUM(CASE WHEN fs.type = 'CREDIT' THEN fs.total ELSE 0 END)::float8 AS credit,
             SUM(COALESCE(u.qty, 0))::float8 AS units
      FROM "FieldSale" fs
      LEFT JOIN (SELECT "saleId", SUM(quantity) AS qty FROM "FieldSaleItem" GROUP BY "saleId") u ON u."saleId" = fs.id
      WHERE fs."repId" = ${repId} AND fs.voided = false AND fs."financeStatus" <> 'REJECTED'
        AND fs."isOpeningBalance" = false AND fs."createdAt" >= ${since}::timestamp
      GROUP BY 1`,
    prisma.$queryRaw<{ d: string; v: number }[]>`
      SELECT to_char(fp."createdAt" + interval '3 hours', 'YYYY-MM-DD') AS d, SUM(fp.amount)::float8 AS v
      FROM "FieldPayment" fp JOIN "FieldSale" fs ON fs.id = fp."saleId"
      WHERE fs."repId" = ${repId} AND fs.voided = false AND fp."financeStatus" <> 'REJECTED'
        AND fp."createdAt" >= ${since}::timestamp
      GROUP BY 1`,
    prisma.$queryRaw<{ name: string; sku: string; value: number; units: number }[]>`
      SELECT p.name, p.sku, SUM(fi."lineTotal")::float8 AS value, SUM(fi.quantity)::float8 AS units
      FROM "FieldSaleItem" fi
      JOIN "FieldSale" fs ON fs.id = fi."saleId"
      JOIN "Product" p ON p.id = fi."productId"
      WHERE fs."repId" = ${repId} AND fs.voided = false AND fs."financeStatus" <> 'REJECTED'
        AND fs."createdAt" >= ${mo}::timestamp
      GROUP BY p.id, p.name, p.sku
      HAVING SUM(fi.quantity) > 0
      ORDER BY value DESC, units DESC
      LIMIT 6`,
    prisma.fieldSale.findMany({
      where: {
        repId, voided: false, financeStatus: { not: "REJECTED" }, type: "CREDIT",
        creditStatus: { in: ["PENDING", "PARTIAL", "OVERDUE"] },
      },
      select: {
        id: true, total: true, amountPaid: true, dueDate: true, creditStatus: true, customerName: true,
        customer: { select: { id: true, businessName: true, name: true } },
      },
    }),
    prisma.fieldSale.aggregate({
      _count: true,
      _sum: { total: true },
      where: { repId, voided: false, financeStatus: "PENDING", isOpeningBalance: false },
    }),
    prisma.fieldSale.groupBy({
      by: ["customerId"],
      where: {
        repId, voided: false, financeStatus: { not: "REJECTED" }, isOpeningBalance: false,
        createdAt: { gte: monthStart }, customerId: { not: null },
      },
    }),
    prisma.repStock.findMany({
      where: { repId },
      select: {
        sellableQty: true, sampleQty: true,
        product: { select: { name: true, sku: true, unitsPerCarton: true, notForSale: true, isActive: true } },
      },
    }),
  ]);

  const sales = new Map(salesRows.map((r) => [r.d, r]));
  const collected = new Map(collectRows.map((r) => [r.d, r.v]));
  const sumRange = (from: string, to: string): RepFigures => {
    const f = zero();
    for (const r of salesRows) {
      if (r.d < from || r.d > to) continue;
      f.sales += r.sales;
      f.credit += r.credit;
      f.units += r.units;
    }
    for (const r of collectRows) if (r.d >= from && r.d <= to) f.collected += r.v;
    f.cash = f.sales - f.credit;
    return f;
  };

  const todayKey = dayKey(y, m, d);
  const today = sumRange(todayKey, todayKey);
  const month = { ...sumRange(dayKey(y, m, 1), todayKey), label: monthLabel(y, m, "long") };
  const lastMonth = { ...sumRange(dayKey(y, m - 1, 1), dayKey(y, m, 0)), label: monthLabel(y, m - 1) };

  const months: RepPoint[] = [];
  for (let i = 11; i >= 0; i--) {
    const dt = new Date(Date.UTC(y, m - i, 1));
    const yy = dt.getUTCFullYear();
    const mm = dt.getUTCMonth();
    months.push({ key: monthKey(yy, mm), label: monthLabel(yy, mm), ...sumRange(dayKey(yy, mm, 1), i === 0 ? todayKey : dayKey(yy, mm + 1, 0)) });
  }

  const daily: RepPoint[] = [];
  for (let i = 29; i >= 0; i--) {
    const k = dayKey(y, m, d - i);
    const r = sales.get(k);
    daily.push({
      key: k,
      label: new Date(`${k}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
      sales: r?.sales ?? 0,
      credit: r?.credit ?? 0,
      cash: r ? r.sales - r.credit : 0,
      units: r?.units ?? 0,
      collected: collected.get(k) ?? 0,
    });
  }
  const past = daily.slice(0, -1).slice(-14).filter((p) => p.sales > 0);
  const avg = past.length ? past.reduce((a, p) => a + p.sales, 0) / past.length : 0;
  const dailyAverage = past.length >= 3 && avg > 0 ? { pct: Math.round(((today.sales - avg) / avg) * 100), avg, days: past.length } : null;

  // What the rep's customers owe, by how late it is.
  const weekEnd = new Date(now.getTime() + 7 * DAY_MS);
  const rows = openCredit
    .map((s) => {
      const amount = Math.max(0, s.total - s.amountPaid);
      const late = s.creditStatus === "OVERDUE" || (!!s.dueDate && s.dueDate < now);
      // Same count as Finance's collections view (intelligence.ts), so both read alike.
      const daysOverdue = late && s.dueDate ? Math.max(0, Math.floor((now.getTime() - s.dueDate.getTime()) / DAY_MS)) : 0;
      return {
        id: s.id,
        customerId: s.customer?.id ?? null,
        customer: s.customer?.businessName || s.customer?.name || s.customerName || "Walk-in customer",
        amount,
        dueDate: s.dueDate,
        daysOverdue,
        late,
      };
    })
    .filter((r) => r.amount > 0);
  const bucket = (key: RepAnalysis["owed"]["aging"][number]["key"], label: string, test: (r: (typeof rows)[number]) => boolean) => {
    const list = rows.filter(test);
    return { key, label, value: list.reduce((n, r) => n + r.amount, 0), count: list.length };
  };
  const lateRows = rows.filter((r) => r.late);
  const strip = ({ late: _late, ...r }: (typeof rows)[number]): OwedRow => r;

  return {
    today,
    month,
    lastMonth,
    growth: {
      sales: growthPct(month.sales, lastMonth.sales),
      cash: growthPct(month.cash, lastMonth.cash),
      credit: growthPct(month.credit, lastMonth.credit),
      units: growthPct(month.units, lastMonth.units),
      collected: growthPct(month.collected, lastMonth.collected),
    },
    dailyAverage,
    months,
    daily,
    topProducts: productRows,
    owed: {
      total: rows.reduce((n, r) => n + r.amount, 0),
      overdueTotal: lateRows.reduce((n, r) => n + r.amount, 0),
      overdueCount: lateRows.length,
      dueThisWeek: rows.filter((r) => !r.late && r.dueDate && r.dueDate <= weekEnd).reduce((n, r) => n + r.amount, 0),
      aging: [
        bucket("current", "Not due yet", (r) => !r.late),
        bucket("late30", "1–30 days late", (r) => r.late && r.daysOverdue <= 30),
        bucket("late60", "31–60 days late", (r) => r.late && r.daysOverdue > 30 && r.daysOverdue <= 60),
        bucket("late60plus", "Over 60 days late", (r) => r.late && r.daysOverdue > 60),
      ],
      overdue: [...lateRows].sort((a, b) => b.daysOverdue - a.daysOverdue).slice(0, 6).map(strip),
      dueSoon: rows
        .filter((r) => !r.late && r.dueDate && r.dueDate < monthEnd)
        .sort((a, b) => a.dueDate!.getTime() - b.dueDate!.getTime())
        .slice(0, 6)
        .map(strip),
    },
    waiting: { count: waiting._count, amount: waiting._sum.total ?? 0 },
    customersBoughtMonth: bought.length,
    stock: stock
      .filter((s) => s.product.isActive && (s.sellableQty > 0 || s.sampleQty > 0 || !s.product.notForSale))
      .map((s) => ({
        name: s.product.name,
        sku: s.product.sku,
        sellable: s.sellableQty,
        samples: s.sampleQty,
        perCarton: s.product.unitsPerCarton || 24,
        forSale: !s.product.notForSale,
        low: !s.product.notForSale && s.sellableQty < (s.product.unitsPerCarton || 24),
      }))
      .sort((a, b) => Number(b.forSale) - Number(a.forSale) || b.sellable - a.sellable),
  };
}
