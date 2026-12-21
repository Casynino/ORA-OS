import { prisma } from "@/lib/db";
import { EXPENSE_LABELS } from "@/lib/expense-categories";
import type { ExpenseCategory } from "@prisma/client";

// ─────────────────────────────────────────────────────────────────────────────
//  The shape of the business, for the CEO's home (/admin) and Finance's home
//  (/finance), which reads the same figures plus what was banked.
//
//  Same definitions as the Profit & Loss (lib/services/finance.ts), so the two
//  pages can never disagree:
//    · Revenue ...... fulfilled partner/warehouse orders (by fulfilledAt) +
//                     finance-approved, not-voided field sales (by createdAt)
//    · Cost ......... product buying price × units sold
//    · Running costs  expenses except STOCK_PURCHASE (that reaches profit as cost)
//    · Money in ..... paid orders + partner payments + approved field cash sales
//                     + approved field collections (owner capital kept apart)
//    · Money out .... every expense, stock purchases included
//    · Banked ....... cash deposits taken to the bank (by deposit date)
//
//  Every total is summed inside Postgres and grouped by Tanzania day (EAT,
//  UTC+3), so a dashboard load moves a few hundred small rows, not every sale.
//  Dates go in as plain UTC text cast to `timestamp`: the columns hold UTC and
//  a timestamptz parameter would be shifted by the session's time zone.
// ─────────────────────────────────────────────────────────────────────────────

const EAT_OFFSET_MS = 3 * 60 * 60 * 1000;

export function eatParts(now: Date) {
  const e = new Date(now.getTime() + EAT_OFFSET_MS);
  return { y: e.getUTCFullYear(), m: e.getUTCMonth(), d: e.getUTCDate(), dow: e.getUTCDay() };
}
/** UTC instant of Tanzania midnight on y/m/d (month may overflow either way). */
export const eatMidnight = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d) - EAT_OFFSET_MS);
/** "YYYY-MM-DD" of a calendar date (no time zone maths — the parts are already EAT). */
export const dayKey = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
export const monthKey = (y: number, m: number) => new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
export const monthLabel = (y: number, m: number, style: "short" | "long" = "short") =>
  new Date(Date.UTC(y, m, 1)).toLocaleString("en-GB", { month: style, timeZone: "UTC" });
/** UTC instant as text Postgres reads as a plain timestamp. */
export const pgTs = (d: Date) => d.toISOString().slice(0, 23).replace("T", " ");

export type PeriodFigures = {
  revenue: number;
  cashRevenue: number;
  creditRevenue: number;
  cost: number;
  grossProfit: number;
  units: number;
  /** Running costs (expenses except stock purchases). */
  opex: number;
  netProfit: number;
  /** Customer money received. */
  moneyIn: number;
  /** Owner capital in (withdrawals negative) — kept out of money in. */
  capitalIn: number;
  /** Every expense, stock purchases included. */
  moneyOut: number;
  /** Cash taken to the bank (cash deposits, by deposit date). Moves money, earns none. */
  banked: number;
};

export type MonthPoint = {
  key: string;
  label: string;
  revenue: number;
  cost: number;
  profit: number;
  units: number;
  moneyIn: number;
  moneyOut: number;
  net: number;
  banked: number;
};

export type DayPoint = {
  key: string; label: string; revenue: number; profit: number; units: number;
  moneyIn: number; moneyOut: number; banked: number;
};

export type AdminAnalysis = {
  today: PeriodFigures & { label: string };
  week: PeriodFigures & { label: string };
  month: PeriodFigures & { label: string };
  lastMonth: PeriodFigures & { label: string };
  /** % change, this month against last; null when last month gives no fair base. */
  growth: {
    revenue: number | null; grossProfit: number | null; opex: number | null; netProfit: number | null; units: number | null;
    moneyIn: number | null; banked: number | null; creditRevenue: number | null;
  };
  /** Today's revenue against the average of the recent days that had sales. */
  dailyAverage: { pct: number; avg: number; days: number } | null;
  /** Today's customer money in against the recent days that had collections. */
  collectAverage: { pct: number; avg: number; days: number } | null;
  months: MonthPoint[]; // last 12, oldest first
  unitsByYear: { label: string; thisYear: number | null; lastYear: number }[]; // Jan–Dec
  thisYear: number;
  daily: DayPoint[]; // last 30 days, oldest first
  /** Money out by category for today, this week, this month and this year (EAT days). */
  spend: SpendPeriod[];
  byRegion: { name: string; value: number }[];
  byRep: { id: string; name: string; region: string | null; value: number; units: number }[];
  topProducts: { name: string; sku: string; value: number; units: number }[];
};

export type SpendPeriod = {
  key: "today" | "week" | "month" | "year";
  /** Every expense booked in the period, stock purchases included. */
  total: number;
  /** Running costs: everything except stock purchases (the Expenses figure). */
  running: number;
  stock: number;
  rows: { label: string; amount: number; share: number; stock: boolean }[];
};

type SalesDay = { d: string; revenue: number; cost: number; units: number; credit: number };
type MoneyDay = { d: string; kind: "in" | "capital" | "opex" | "stock"; v: number };

const emptyPeriod = (): PeriodFigures => ({
  revenue: 0, cashRevenue: 0, creditRevenue: 0, cost: 0, grossProfit: 0, units: 0,
  opex: 0, netProfit: 0, moneyIn: 0, capitalIn: 0, moneyOut: 0, banked: 0,
});

/** Growth as a percentage — null from a zero base, or from a loss (a percentage of a negative is not an answer). */
export function growthPct(now: number, before: number): number | null {
  if (before <= 0) return null;
  return ((now - before) / before) * 100;
}

export async function getAdminAnalysis(): Promise<AdminAnalysis> {
  const now = new Date();
  const { y, m, d, dow } = eatParts(now);

  const salesSince = eatMidnight(y - 1, 0, 1); // Jan 1 last year — units this year vs last
  const moneySince = eatMidnight(y, m - 11, 1); // 12 months of money in/out
  const monthStart = eatMidnight(y, m, 1);
  const s = pgTs(salesSince);
  const ms = pgTs(moneySince);
  const mo = pgTs(monthStart);

  const [salesRows, moneyRows, spendRows, regionRows, repRows, productRows, depositRows] = await Promise.all([
    prisma.$queryRaw<SalesDay[]>`
      SELECT to_char(x.t, 'YYYY-MM-DD') AS d,
             SUM(x.rev)::float8 AS revenue, SUM(x.cost)::float8 AS cost,
             SUM(x.qty)::float8 AS units,
             SUM(CASE WHEN x.credit THEN x.rev ELSE 0 END)::float8 AS credit
      FROM (
        SELECT r."fulfilledAt" + interval '3 hours' AS t,
               COALESCE(ri."lineTotal", COALESCE(ri."unitPrice", 0) * ri.quantity) AS rev,
               p."costPrice" * ri.quantity AS cost, ri.quantity AS qty,
               (r."paymentType" = 'CREDIT') AS credit
        FROM "RequestItem" ri
        JOIN "Request" r ON r.id = ri."requestId"
        JOIN "Product" p ON p.id = ri."productId"
        WHERE r.status = 'FULFILLED' AND r."fulfilledAt" >= ${s}::timestamp
        UNION ALL
        SELECT fs."createdAt" + interval '3 hours', fi."lineTotal",
               p."costPrice" * fi.quantity, fi.quantity, (fs.type = 'CREDIT')
        FROM "FieldSaleItem" fi
        JOIN "FieldSale" fs ON fs.id = fi."saleId"
        JOIN "Product" p ON p.id = fi."productId"
        WHERE fs.voided = false AND fs."financeStatus" = 'APPROVED' AND fs."createdAt" >= ${s}::timestamp
      ) x
      GROUP BY 1`,
    prisma.$queryRaw<MoneyDay[]>`
      SELECT to_char(x.t, 'YYYY-MM-DD') AS d, x.kind, SUM(x.amt)::float8 AS v
      FROM (
        SELECT r."fulfilledAt" + interval '3 hours' AS t, 'in' AS kind, COALESCE(r."totalAmount", 0) AS amt
        FROM "Request" r WHERE r."paymentStatus" = 'PAID' AND r."fulfilledAt" >= ${ms}::timestamp
        UNION ALL
        SELECT p."createdAt" + interval '3 hours', 'in', p.amount
        FROM "Payment" p WHERE p."createdAt" >= ${ms}::timestamp
        UNION ALL
        SELECT fs."createdAt" + interval '3 hours', 'in', fs.total
        FROM "FieldSale" fs
        WHERE fs.type = 'CASH' AND fs.voided = false AND fs."financeStatus" = 'APPROVED' AND fs."createdAt" >= ${ms}::timestamp
        UNION ALL
        SELECT fp."createdAt" + interval '3 hours', 'in', fp.amount
        FROM "FieldPayment" fp JOIN "FieldSale" fs ON fs.id = fp."saleId"
        WHERE fp."financeStatus" = 'APPROVED' AND fs.voided = false AND fp."createdAt" >= ${ms}::timestamp
        UNION ALL
        SELECT c."entryDate" + interval '3 hours', 'capital', c.amount
        FROM "CapitalEntry" c WHERE c."entryDate" >= ${ms}::timestamp
        UNION ALL
        SELECT e."expenseDate" + interval '3 hours',
               CASE WHEN e.category = 'STOCK_PURCHASE' THEN 'stock' ELSE 'opex' END, e.amount
        FROM "Expense" e WHERE e."expenseDate" >= ${ms}::timestamp
      ) x
      GROUP BY 1, 2`,
    // Every expense this year by EAT day and category, so money out can be read
    // for today, this week, this month or the year (Nino, 21 Dec 2026).
    prisma.$queryRaw<{ d: string; cat: string; v: number }[]>`
      SELECT to_char(e."expenseDate" + interval '3 hours', 'YYYY-MM-DD') AS d,
             e.category::text AS cat, SUM(e.amount)::float8 AS v
      FROM "Expense" e
      WHERE e."expenseDate" >= ${pgTs(eatMidnight(y, 0, 1))}::timestamp
      GROUP BY 1, 2`,
    prisma.$queryRaw<{ name: string; value: number }[]>`
      SELECT COALESCE(NULLIF(TRIM(x.reg), ''), 'Region not set') AS name, SUM(x.rev)::float8 AS value
      FROM (
        SELECT COALESCE(NULLIF(TRIM(c.region), ''), u.region) AS reg, fi."lineTotal" AS rev
        FROM "FieldSaleItem" fi
        JOIN "FieldSale" fs ON fs.id = fi."saleId"
        JOIN "User" u ON u.id = fs."repId"
        LEFT JOIN "FieldCustomer" c ON c.id = fs."customerId"
        WHERE fs.voided = false AND fs."financeStatus" = 'APPROVED' AND fs."createdAt" >= ${mo}::timestamp
        UNION ALL
        SELECT u.region, COALESCE(ri."lineTotal", COALESCE(ri."unitPrice", 0) * ri.quantity)
        FROM "RequestItem" ri
        JOIN "Request" r ON r.id = ri."requestId"
        JOIN "User" u ON u.id = r."requesterId"
        WHERE r.status = 'FULFILLED' AND r."fulfilledAt" >= ${mo}::timestamp
      ) x
      GROUP BY 1
      HAVING SUM(x.rev) > 0
      ORDER BY 2 DESC`,
    prisma.$queryRaw<{ id: string; name: string; region: string | null; value: number; units: number }[]>`
      SELECT u.id, COALESCE(NULLIF(u."preferredName", ''), u.name) AS name, u.region,
             SUM(fi."lineTotal")::float8 AS value, SUM(fi.quantity)::float8 AS units
      FROM "FieldSaleItem" fi
      JOIN "FieldSale" fs ON fs.id = fi."saleId"
      JOIN "User" u ON u.id = fs."repId"
      WHERE fs.voided = false AND fs."financeStatus" = 'APPROVED' AND fs."createdAt" >= ${mo}::timestamp
        AND u.role = 'SALES_REP'
      GROUP BY u.id, u.name, u."preferredName", u.region
      HAVING SUM(fi."lineTotal") > 0
      ORDER BY value DESC
      LIMIT 6`,
    prisma.$queryRaw<{ name: string; sku: string; value: number; units: number }[]>`
      SELECT p.name, p.sku, SUM(x.rev)::float8 AS value, SUM(x.qty)::float8 AS units
      FROM (
        SELECT ri."productId" AS pid,
               COALESCE(ri."lineTotal", COALESCE(ri."unitPrice", 0) * ri.quantity) AS rev, ri.quantity AS qty
        FROM "RequestItem" ri JOIN "Request" r ON r.id = ri."requestId"
        WHERE r.status = 'FULFILLED' AND r."fulfilledAt" >= ${mo}::timestamp
        UNION ALL
        SELECT fi."productId", fi."lineTotal", fi.quantity
        FROM "FieldSaleItem" fi JOIN "FieldSale" fs ON fs.id = fi."saleId"
        WHERE fs.voided = false AND fs."financeStatus" = 'APPROVED' AND fs."createdAt" >= ${mo}::timestamp
      ) x
      JOIN "Product" p ON p.id = x.pid
      GROUP BY p.id, p.name, p.sku
      HAVING SUM(x.rev) > 0
      ORDER BY value DESC
      LIMIT 6`,
    // Cash taken to the bank, by the day it was banked.
    prisma.$queryRaw<{ d: string; v: number }[]>`
      SELECT to_char(c."depositDate" + interval '3 hours', 'YYYY-MM-DD') AS d, SUM(c.total)::float8 AS v
      FROM "CashDeposit" c
      WHERE c."depositDate" >= ${ms}::timestamp
      GROUP BY 1`,
  ]);

  const sales = new Map(salesRows.map((r) => [r.d, r]));
  const money = new Map<string, { in: number; capital: number; opex: number; stock: number }>();
  for (const r of moneyRows) {
    const cur = money.get(r.d) ?? { in: 0, capital: 0, opex: 0, stock: 0 };
    cur[r.kind] += r.v;
    money.set(r.d, cur);
  }
  const banked = new Map(depositRows.map((r) => [r.d, r.v]));

  /** Every figure for the days from..to (inclusive, "YYYY-MM-DD"). */
  const sumRange = (from: string, to: string): PeriodFigures => {
    const p = emptyPeriod();
    for (const r of salesRows) {
      if (r.d < from || r.d > to) continue;
      p.revenue += r.revenue;
      p.cost += r.cost;
      p.units += r.units;
      p.creditRevenue += r.credit;
    }
    for (const [k, v] of money) {
      if (k < from || k > to) continue;
      p.moneyIn += v.in;
      p.capitalIn += v.capital;
      p.opex += v.opex;
      p.moneyOut += v.opex + v.stock;
    }
    for (const [k, v] of banked) if (k >= from && k <= to) p.banked += v;
    p.cashRevenue = p.revenue - p.creditRevenue;
    p.grossProfit = p.revenue - p.cost;
    p.netProfit = p.grossProfit - p.opex;
    return p;
  };

  const todayKey = dayKey(y, m, d);
  const weekFrom = (dow + 6) % 7; // days since Monday
  const weekStartKey = dayKey(y, m, d - weekFrom);
  const lastMonthEndKey = dayKey(y, m, 0);

  const today = { ...sumRange(todayKey, todayKey), label: "Today" };
  const week = {
    ...sumRange(weekStartKey, todayKey),
    label: `${new Date(`${weekStartKey}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })} – today`,
  };
  const month = { ...sumRange(dayKey(y, m, 1), todayKey), label: monthLabel(y, m, "long") };
  const lastMonth = { ...sumRange(dayKey(y, m - 1, 1), lastMonthEndKey), label: monthLabel(y, m - 1) };

  // 12 months, oldest first.
  const months: MonthPoint[] = [];
  for (let i = 11; i >= 0; i--) {
    const dt = new Date(Date.UTC(y, m - i, 1));
    const yy = dt.getUTCFullYear();
    const mm = dt.getUTCMonth();
    const last = i === 0 ? todayKey : dayKey(yy, mm + 1, 0);
    const p = sumRange(dayKey(yy, mm, 1), last);
    months.push({
      key: monthKey(yy, mm),
      label: monthLabel(yy, mm),
      revenue: p.revenue,
      cost: p.cost,
      profit: p.grossProfit,
      units: p.units,
      // Customer money against every expense, as Finance's monthly trend reads it
      // (owner capital is not earned, so it stays out of both).
      moneyIn: p.moneyIn,
      moneyOut: p.moneyOut,
      net: p.moneyIn - p.moneyOut,
      banked: p.banked,
    });
  }

  // Units sold, month by month: this year against last.
  const unitsByYear: AdminAnalysis["unitsByYear"] = [];
  for (let mm = 0; mm < 12; mm++) {
    const sumUnits = (yy: number) => {
      const prefix = monthKey(yy, mm);
      let u = 0;
      for (const r of salesRows) if (r.d.startsWith(prefix)) u += r.units;
      return u;
    };
    unitsByYear.push({ label: monthLabel(y, mm), thisYear: mm <= m ? sumUnits(y) : null, lastYear: sumUnits(y - 1) });
  }
  const thisYear = unitsByYear.reduce((n, b) => n + (b.thisYear ?? 0), 0);

  // Last 30 days, oldest first.
  const daily: DayPoint[] = [];
  for (let i = 29; i >= 0; i--) {
    const k = dayKey(y, m, d - i);
    const r = sales.get(k);
    const mv = money.get(k);
    daily.push({
      key: k,
      label: new Date(`${k}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
      revenue: r?.revenue ?? 0,
      profit: r ? r.revenue - r.cost : 0,
      units: r?.units ?? 0,
      moneyIn: mv?.in ?? 0,
      moneyOut: mv ? mv.opex + mv.stock : 0,
      banked: banked.get(k) ?? 0,
    });
  }

  // Today against the fortnight behind it — only the days that had sales, and
  // only once there are three of them (one quiet day is no average).
  const past = daily.slice(0, -1).slice(-14).filter((p) => p.revenue > 0);
  const avg = past.length ? past.reduce((a, p) => a + p.revenue, 0) / past.length : 0;
  const dailyAverage =
    past.length >= 3 && avg > 0
      ? { pct: Math.round(((today.revenue - avg) / avg) * 100), avg, days: past.length }
      : null;
  // The same for customer money in (Finance's home).
  const pastIn = daily.slice(0, -1).slice(-14).filter((p) => p.moneyIn > 0);
  const avgIn = pastIn.length ? pastIn.reduce((a, p) => a + p.moneyIn, 0) / pastIn.length : 0;
  const collectAverage =
    pastIn.length >= 3 && avgIn > 0
      ? { pct: Math.round(((today.moneyIn - avgIn) / avgIn) * 100), avg: avgIn, days: pastIn.length }
      : null;

  const spendFor = (key: SpendPeriod["key"], from: string): SpendPeriod => {
    const by = new Map<string, number>();
    for (const r of spendRows) if (r.d >= from && r.d <= todayKey) by.set(r.cat, (by.get(r.cat) ?? 0) + r.v);
    const total = [...by.values()].reduce((n, v) => n + v, 0);
    const stock = by.get("STOCK_PURCHASE") ?? 0;
    const rows = [...by]
      .filter(([, amount]) => amount > 0)
      .map(([cat, amount]) => ({
        label: EXPENSE_LABELS[cat as ExpenseCategory] ?? cat,
        amount,
        share: total > 0 ? (amount / total) * 100 : 0,
        stock: cat === "STOCK_PURCHASE",
      }))
      .sort((a, b) => b.amount - a.amount);
    return { key, total, running: total - stock, stock, rows };
  };
  const spend: SpendPeriod[] = [
    spendFor("today", todayKey),
    spendFor("week", weekStartKey),
    spendFor("month", dayKey(y, m, 1)),
    spendFor("year", dayKey(y, 0, 1)),
  ];

  return {
    today,
    week,
    month,
    lastMonth,
    growth: {
      revenue: growthPct(month.revenue, lastMonth.revenue),
      grossProfit: growthPct(month.grossProfit, lastMonth.grossProfit),
      opex: growthPct(month.opex, lastMonth.opex),
      netProfit: growthPct(month.netProfit, lastMonth.netProfit),
      units: growthPct(month.units, lastMonth.units),
      moneyIn: growthPct(month.moneyIn, lastMonth.moneyIn),
      banked: growthPct(month.banked, lastMonth.banked),
      creditRevenue: growthPct(month.creditRevenue, lastMonth.creditRevenue),
    },
    dailyAverage,
    collectAverage,
    months,
    unitsByYear,
    thisYear,
    daily,
    spend,
    byRegion: regionRows,
    byRep: repRows,
    topProducts: productRows,
  };
}
