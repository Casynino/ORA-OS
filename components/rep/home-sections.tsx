import Link from "next/link";
import Image from "next/image";
import {
  ArrowDownLeft, Banknote, ChevronRight, CircleCheck, CreditCard, Package, ShoppingCart, Users, Wallet,
} from "lucide-react";
import type { RepAnalysis, OwedRow } from "@/lib/services/rep-analysis";
import { LineChart } from "@/components/admin/home-charts";
import { HOME_COLORS, Empty, MonthCard, Panel, Ratio, RingCard, SectionHeading, Tile } from "@/components/admin/home-sections";
import { productMeta } from "@/lib/product-meta";
import { cn, formatCurrency, formatNumber, timeAgo } from "@/lib/utils";

// A sales rep's home (/rep), in the CEO home's arrangement: what needs doing,
// the money the rep has to collect, today, the month, the charts, their stock.
// Only the rep's own side: their sales, customers, collections and the stock
// they carry. No company totals, other reps, warehouse quantities or profit.

const AGE_COLOR: Record<string, string> = {
  current: "hsl(var(--success))",
  late30: "hsl(var(--info))",
  late60: "hsl(var(--warning))",
  late60plus: "hsl(var(--destructive))",
};
const CASH = "hsl(var(--success))";
const CREDIT = "hsl(var(--warning))";
const COLLECTED = "hsl(var(--info))";

// ── Credit to collect — what the rep's customers owe, by how late ────────────

export function CreditToCollect({ a }: { a: RepAnalysis }) {
  const o = a.owed;
  const balances = o.aging.reduce((n, b) => n + b.count, 0);
  return (
    <RingCard
      href="/rep/collections"
      title="Credit to collect"
      value={formatCurrency(o.total)}
      sub={
        o.total > 0
          ? o.overdueCount > 0
            ? `${formatCurrency(o.overdueTotal)} of it is late`
            : "none of it is late"
          : "Your customers owe nothing right now"
      }
      center={{ value: formatNumber(balances), label: balances === 1 ? "sale to collect" : "sales to collect" }}
      parts={o.aging.map((b) => ({ key: b.key, label: b.label, value: b.value, color: AGE_COLOR[b.key] }))}
      facts={[
        { label: "Collected this month", value: formatCurrency(a.month.collected), tone: "text-success" },
        { label: "Due in 7 days", value: formatCurrency(o.dueThisWeek) },
        { label: a.waiting.count > 0 ? `Waiting for Finance · ${formatNumber(a.waiting.count)}` : "Waiting for Finance", value: a.waiting.count > 0 ? formatCurrency(a.waiting.amount) : "none" },
      ]}
    />
  );
}

// ── Today — six small cards ──────────────────────────────────────────────────

export function TodaySales({ a, stockInHand, samplesInHand }: { a: RepAnalysis; stockInHand: number; samplesInHand: number }) {
  const t = a.today;
  const cmp = a.dailyAverage;
  return (
    <section>
      <div className="mb-2.5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Today</h2>
          <p className="text-xs text-muted-foreground/80">Your sales and collections since midnight</p>
        </div>
        {cmp && (
          <span
            title={`Average of the ${cmp.days} days you sold in the last fortnight, today not counted. Today is still running.`}
            className={cn("cursor-help rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums", cmp.pct >= 0 ? "bg-success/15 text-success" : "bg-destructive/10 text-destructive")}
          >
            {cmp.pct >= 0 ? "▲" : "▼"} {Math.abs(cmp.pct)}% vs your {formatCurrency(Math.round(cmp.avg))} daily average
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Tile label="Sales" value={formatCurrency(t.sales)} icon={ShoppingCart} tone="primary" hint={t.sales > 0 ? "recorded today" : "no sales yet today"} href="/rep/sales" />
        <Tile label="Cash sales" value={formatCurrency(t.cash)} icon={Banknote} tone="success" hint="paid on the spot" />
        <Tile label="Credit sales" value={formatCurrency(t.credit)} icon={CreditCard} tone="warning" hint="to collect later" />
        <Tile label="Collected" value={formatCurrency(t.collected)} icon={ArrowDownLeft} tone="info" hint="credit paid back today" href="/rep/collections" />
        <Tile label="Units sold" value={formatNumber(t.units)} icon={Package} tone="accent" hint="pieces today" />
        <Tile label="Stock in hand" value={`${formatNumber(stockInHand)} pcs`} icon={Wallet} tone="primary" hint={samplesInHand > 0 ? `+ ${formatNumber(samplesInHand)} samples` : "ready to sell"} href="/rep/stock" />
      </div>
    </section>
  );
}

// ── This month, against last ─────────────────────────────────────────────────

export function RepMonth({ a, customersTotal }: { a: RepAnalysis; customersTotal: number }) {
  const mo = a.month;
  const lm = a.lastMonth;
  const g = a.growth;
  return (
    <section>
      <SectionHeading title={`This month · against ${lm.label}`} action={{ label: "My sales", href: "/rep/sales" }} />
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <MonthCard label="Sales" icon={ShoppingCart} tone="primary" value={formatCurrency(mo.sales)} delta={g.sales} before={formatCurrency(lm.sales)} />
        <MonthCard label="Cash sales" icon={Banknote} tone="success" value={formatCurrency(mo.cash)} delta={g.cash} before={formatCurrency(lm.cash)} />
        <MonthCard label="Credit sales" icon={CreditCard} tone="warning" value={formatCurrency(mo.credit)} delta={g.credit} before={formatCurrency(lm.credit)} goodWhenDown />
        <MonthCard label="Collected" icon={ArrowDownLeft} tone="info" value={formatCurrency(mo.collected)} delta={g.collected} before={formatCurrency(lm.collected)} />
        <MonthCard label="Units sold" icon={Package} tone="accent" value={formatNumber(mo.units)} delta={g.units} before={formatNumber(lm.units)} />
        <MonthCard label="Customers" icon={Users} tone="primary" value={formatNumber(a.customersBoughtMonth)} note={`bought this month, of ${formatNumber(customersTotal)}`} />
      </div>
    </section>
  );
}

// ── Monthly targets ──────────────────────────────────────────────────────────

export type TargetRow = { label: string; done: number; goal: number; money: boolean };

export function Targets({ rows }: { rows: TargetRow[] }) {
  if (!rows.length) return null;
  return (
    <Panel title="Monthly targets" sub="Set by the office for this month" right={<Link href="/rep/targets" className="text-xs font-medium text-primary hover:underline">Details →</Link>}>
      <div className="grid gap-x-6 gap-y-4 p-4 sm:grid-cols-2">
        {rows.map((x) => {
          const pct = Math.min(100, Math.round((x.done / x.goal) * 100));
          return (
            <div key={x.label} className="min-w-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-[13px] text-muted-foreground">{x.label}</span>
                <span className={cn("shrink-0 text-sm font-bold tabular-nums", pct >= 100 ? "text-success" : undefined)}>{pct}%</span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                <div className={cn("h-full rounded-full", pct >= 100 ? "bg-success" : "bg-primary")} style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1 truncate text-[11px] tabular-nums text-muted-foreground">
                {x.money ? formatCurrency(x.done) : formatNumber(x.done)} of {x.money ? formatCurrency(x.goal) : formatNumber(x.goal)}
              </p>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

// ── My sales, 12 months + my month in numbers ────────────────────────────────

export function MySales({ a, customersTotal, salesTargetPct }: { a: RepAnalysis; customersTotal: number; salesTargetPct: number | null }) {
  const mo = a.month;
  const any = a.months.some((x) => x.sales || x.collected);
  const o = a.owed;
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <Panel title="My sales and collections" sub="The last twelve months · TSh">
        <div className="px-3 pb-3 pt-3">
          {any ? (
            <LineChart
              data={a.months.map((x) => ({ label: x.label, sales: x.sales, cash: x.cash, collected: x.collected }))}
              series={[
                { key: "sales", name: "Sales", color: HOME_COLORS.revenue },
                { key: "cash", name: "Cash sales", color: CASH },
                { key: "collected", name: "Credit collected", color: COLLECTED },
              ]}
              height={250}
            />
          ) : (
            <Empty>No sales in the last twelve months yet.</Empty>
          )}
        </div>
      </Panel>
      <Panel title="My month in numbers" sub={`${mo.label}, read against ${a.lastMonth.label}`}>
        <div className="px-4 py-1">
          {salesTargetPct != null && <Ratio label="Sales target reached" value={salesTargetPct} bands="high" hint="This month's sales against the target the office set" />}
          <Ratio label="Sales growth" value={a.growth.sales} bands="up" hint={`Against all of ${a.lastMonth.label}`} />
          <Ratio label="Sold for cash" value={mo.sales > 0 ? (mo.cash / mo.sales) * 100 : null} bands="high" hint="Share of this month's sales paid on the spot" />
          <Ratio label="Customers who bought" value={customersTotal > 0 ? (a.customersBoughtMonth / customersTotal) * 100 : null} bands="high" hint="Your customers who bought at least once this month" />
          <Ratio label="Late share of my credit" value={o.total > 0 ? (o.overdueTotal / o.total) * 100 : null} bands="down" hint="How much of what your customers owe is past its due date" />
        </div>
      </Panel>
    </div>
  );
}

// ── Who to collect from ──────────────────────────────────────────────────────

const owedHref = (r: OwedRow) => (r.customerId ? `/rep/customers/${r.customerId}` : "/rep/collections");

function dueWhen(d: Date | null) {
  if (!d) return "no due date";
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  return days <= 0 ? "due today" : days === 1 ? "due tomorrow" : `due in ${days} days`;
}

function OwedLine({ r, sub, dot }: { r: OwedRow; sub: string; dot: string }) {
  return (
    <Link href={owedHref(r)} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/40">
      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", dot)} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium">{r.customer}</span>
        <span className="block truncate text-[11px] text-muted-foreground">{sub}</span>
      </span>
      <span className="shrink-0 text-[13px] font-semibold tabular-nums">{formatCurrency(r.amount)}</span>
      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
    </Link>
  );
}

export function CollectLists({ a }: { a: RepAnalysis }) {
  const o = a.owed;
  return (
    <section className="space-y-2.5">
      <SectionHeading title="Money to collect" sub="Who to visit first, and what is coming due" action={{ label: "Collections", href: "/rep/collections" }} />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Panel title="Collect first · late" sub="Most days late first" right={<span className="text-sm font-bold tabular-nums text-destructive">{formatCurrency(o.overdueTotal)}</span>}>
          {o.overdue.length ? (
            <div className="divide-y divide-border/60">
              {o.overdue.map((r) => (
                <OwedLine key={r.id} r={r} dot="bg-destructive" sub={`${r.daysOverdue} ${r.daysOverdue === 1 ? "day" : "days"} late`} />
              ))}
              {o.overdueCount > o.overdue.length && (
                <Link href="/rep/collections" className="block px-4 py-2.5 text-xs font-medium text-primary hover:underline">
                  All {formatNumber(o.overdueCount)} late →
                </Link>
              )}
            </div>
          ) : (
            <div className="py-8 text-center">
              <CircleCheck className="mx-auto size-7 text-success" />
              <p className="mt-2 text-sm text-muted-foreground">Nobody is late. Well done.</p>
            </div>
          )}
        </Panel>
        <Panel title="Coming due" sub="Before the end of the month, soonest first">
          {o.dueSoon.length ? (
            <div className="divide-y divide-border/60">
              {o.dueSoon.map((r) => (
                <OwedLine key={r.id} r={r} dot="bg-warning" sub={dueWhen(r.dueDate)} />
              ))}
            </div>
          ) : (
            <Empty>Nothing falls due before the end of the month.</Empty>
          )}
        </Panel>
      </div>
    </section>
  );
}

// ── The last 30 days ─────────────────────────────────────────────────────────

export function RepDaily({ a }: { a: RepAnalysis }) {
  const any = a.daily.some((d) => d.sales || d.collected);
  const total = a.daily.reduce((n, d) => n + d.sales, 0);
  return (
    <Panel
      title="Sales and collections"
      sub="The last 30 days, day by day"
      right={
        <>
          <p className="text-sm font-bold tabular-nums">{formatCurrency(total)}</p>
          <p className="text-[11px] text-muted-foreground">sold in 30 days</p>
        </>
      }
    >
      <div className="px-3 pb-3 pt-3">
        {any ? (
          <LineChart
            data={a.daily.map((d) => ({ label: d.label, cash: d.cash, credit: d.credit, collected: d.collected }))}
            series={[
              { key: "cash", name: "Cash sales", color: CASH },
              { key: "credit", name: "Credit sales", color: CREDIT },
              { key: "collected", name: "Collected", color: COLLECTED },
            ]}
            height={240}
            labelEvery={5}
          />
        ) : (
          <Empty>No sales in the last 30 days.</Empty>
        )}
      </div>
    </Panel>
  );
}

// ── My stock + my best products ──────────────────────────────────────────────

function Thumb({ sku }: { sku: string }) {
  return (
    <span className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-muted">
      <Image src={productMeta(sku).image} alt="" fill sizes="40px" className="object-cover" />
    </span>
  );
}

export function StockAndProducts({ a }: { a: RepAnalysis }) {
  const top = a.topProducts[0]?.value || a.topProducts[0]?.units || 1;
  return (
    <section className="space-y-2.5">
      <SectionHeading title="My pads" sub="What you carry, and what sells best for you" />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Panel title="My stock" sub="Pieces in your hands now" right={<Link href="/rep/stock/request" className="text-xs font-medium text-primary hover:underline">Request stock →</Link>}>
          {a.stock.length ? (
            <div className="divide-y divide-border/60">
              {a.stock.map((s) => (
                <div key={s.sku} className="flex items-center gap-3 px-4 py-2.5">
                  <Thumb sku={s.sku} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{s.name}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {s.forSale ? `${formatNumber(Math.floor(s.sellable / s.perCarton))} cartons + ${formatNumber(s.sellable % s.perCarton)} pcs` : "sample packs"}
                      {s.samples > 0 && s.forSale ? ` · ${formatNumber(s.samples)} samples` : ""}
                    </span>
                  </span>
                  <span className={cn("shrink-0 text-right text-[13px] font-semibold tabular-nums", s.low && "text-warning")}>
                    {formatNumber(s.forSale ? s.sellable : s.samples)} pcs
                    {s.low && <span className="block text-[10px] font-medium">running low</span>}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <Empty>You are not carrying any stock. Request some to start selling.</Empty>
          )}
        </Panel>
        <Panel title="My best products" sub="What you sold most this month">
          {a.topProducts.length ? (
            <div className="space-y-3 p-4">
              {a.topProducts.map((p) => (
                <div key={p.sku} className="flex items-center gap-3">
                  <Thumb sku={p.sku} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 truncate text-[13px]">{p.name}</span>
                      <span className="shrink-0 text-[13px] font-semibold tabular-nums">{formatCurrency(p.value)}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary/80" style={{ width: `${Math.max(4, ((p.value || p.units) / top) * 100)}%` }} />
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{formatNumber(p.units)} pieces</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Empty>Nothing sold yet this month.</Empty>
          )}
        </Panel>
      </div>
    </section>
  );
}

// ── Recent sales ─────────────────────────────────────────────────────────────

export type RecentSale = {
  id: string; code: string; type: string; total: number; financeStatus: string; createdAt: Date;
  customerName: string | null; customer: { name: string } | null; items: { quantity: number }[];
};

const STATUS: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "waiting for Finance", cls: "text-warning" },
  APPROVED: { label: "confirmed", cls: "text-success" },
  REJECTED: { label: "rejected", cls: "text-destructive" },
};

export function RecentSales({ sales }: { sales: RecentSale[] }) {
  return (
    <Panel title="My recent sales" sub="Newest first" right={<Link href="/rep/sales" className="text-xs font-medium text-primary hover:underline">All sales →</Link>}>
      {sales.length ? (
        <ul className="divide-y divide-border/60">
          {sales.map((s) => {
            const st = STATUS[s.financeStatus] ?? STATUS.PENDING;
            const pcs = s.items.reduce((n, i) => n + i.quantity, 0);
            return (
              <li key={s.id} className="flex items-center gap-3 px-4 py-2.5">
                <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", s.type === "CREDIT" ? "bg-warning" : "bg-success")} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{s.customer?.name ?? s.customerName ?? "Walk-in customer"}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {[s.type === "CREDIT" ? "credit" : "cash", `${formatNumber(pcs)} pcs`, timeAgo(s.createdAt)].join(" · ")} · <span className={st.cls}>{st.label}</span>
                  </span>
                </span>
                <span className="shrink-0 text-[13px] font-semibold tabular-nums">{formatCurrency(s.total)}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>Your sales appear here as you record them.</Empty>
      )}
    </Panel>
  );
}
