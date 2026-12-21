import Link from "next/link";
import {
  ArrowDownLeft, ArrowUpRight, Banknote, ChevronRight, CircleCheck, CreditCard, Landmark, Package,
  Receipt, TrendingUp, Wallet,
} from "lucide-react";
import type { AdminAnalysis } from "@/lib/services/admin-analysis";
import type { CollectionsIntelligence, CollectionRow } from "@/lib/services/intelligence";
import type { LedgerEntry } from "@/lib/services/finance";
import { LineChart } from "@/components/admin/home-charts";
import { HOME_COLORS, Empty, MonthCard, Panel, Ratio, SectionHeading, Tile } from "@/components/admin/home-sections";
import { cn, formatCurrency, formatNumber, timeAgo } from "@/lib/utils";

// Finance's home (/finance), in the same arrangement as the CEO's: what is waiting,
// then the money Finance is holding, today, the month, and the charts. Everything
// here is Finance's own side of the business: money coming in, money owed, cash
// to bank. No account balances, business capital, cost or profit: those are
// the CEO's (Nino, 21 Dec 2026: the admin stays on top).

const BANKED = "hsl(var(--info))";

// ── Cash in hand — received, not yet taken to the bank ───────────────────────

export function CashInHand({
  cash, bankedMonth, lastDeposit, fund,
}: {
  cash: { total: number; today: number; week: number; count: number };
  bankedMonth: number;
  lastDeposit: { total: number; date: Date } | null;
  fund: number;
}) {
  const today = Math.max(0, cash.today);
  const week = Math.max(0, cash.week - cash.today);
  const older = Math.max(0, cash.total - cash.week);
  const parts = [
    { key: "today", label: "Received today", value: today, color: "hsl(var(--success))" },
    { key: "week", label: "Earlier this week", value: week, color: BANKED },
    { key: "older", label: "Older · bank these first", value: older, color: "hsl(var(--warning))" },
  ];
  const bar = cash.total || 1;

  return (
    <Link href="/finance/cash" className="glass-card group block rounded-2xl p-4 transition-colors hover:border-primary/30 sm:p-5">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-center lg:gap-8">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Cash in hand <ChevronRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
          </p>
          <p className="mt-1 font-display text-3xl font-bold tabular-nums tracking-tight">{formatCurrency(cash.total)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {cash.total > 0
              ? `${formatNumber(cash.count)} cash ${cash.count === 1 ? "payment" : "payments"} received, not yet banked`
              : "Everything received in cash has been banked"}
          </p>
        </div>
        <div className="min-w-0">
          <div className="flex h-2.5 overflow-hidden rounded-full bg-muted">
            {parts.filter((p) => p.value > 0).map((p) => (
              <div key={p.key} style={{ width: `${(p.value / bar) * 100}%`, background: p.color }} title={`${p.label}: ${formatCurrency(p.value)}`} />
            ))}
          </div>
          <div className="mt-3 grid grid-cols-1 gap-y-2">
            {parts.map((p) => (
              <div key={p.key} className="flex min-w-0 items-center gap-2.5">
                <span className="size-2 shrink-0 rounded-full" style={{ background: p.color }} />
                <span className="min-w-0 flex-1 truncate text-[13px] text-muted-foreground">{p.label}</span>
                <span className={cn("shrink-0 text-[13px] font-semibold tabular-nums", p.key === "older" && p.value > 0 && "text-warning")}>{formatCurrency(p.value)}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 divide-y divide-border/60 rounded-xl bg-muted/50 px-3">
            {[
              { label: "Banked this month", value: formatCurrency(bankedMonth) },
              { label: "Last deposit", value: lastDeposit ? `${formatCurrency(lastDeposit.total)} · ${timeAgo(lastDeposit.date)}` : "none yet" },
              { label: "Operational Fund left", value: formatCurrency(fund) },
            ].map((f) => (
              <div key={f.label} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 truncate text-[12px] text-muted-foreground">{f.label}</span>
                <span className="shrink-0 text-[13px] font-semibold tabular-nums">{f.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Link>
  );
}

// ── Today's money — six small cards ──────────────────────────────────────────

export function TodayMoney({ a }: { a: AdminAnalysis }) {
  const t = a.today;
  const cmp = a.collectAverage;
  return (
    <section>
      <div className="mb-2.5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Today&apos;s money</h2>
          <p className="text-xs text-muted-foreground/80">Collected, banked and sold since midnight</p>
        </div>
        {cmp && (
          <span
            title={`Average of the ${cmp.days} days with collections in the last fortnight, today not counted. Today is still running, so it is a part-day against whole ones.`}
            className={cn("cursor-help rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums", cmp.pct >= 0 ? "bg-success/15 text-success" : "bg-destructive/10 text-destructive")}
          >
            {cmp.pct >= 0 ? "▲" : "▼"} {Math.abs(cmp.pct)}% vs the {formatCurrency(Math.round(cmp.avg))} daily collections
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Tile label="Collected" value={formatCurrency(t.moneyIn)} icon={ArrowDownLeft} tone="success" hint="customer money confirmed" href="/finance/payments" />
        <Tile label="Banked" value={formatCurrency(t.banked)} icon={Landmark} tone="info" hint="cash taken to the bank" href="/finance/cash" />
        <Tile label="Sales confirmed" value={formatCurrency(t.revenue)} icon={TrendingUp} tone="primary" hint={t.revenue > 0 ? `cash ${formatCurrency(t.cashRevenue)} · credit ${formatCurrency(t.creditRevenue)}` : "no sales yet today"} href="/finance/sales" />
        <Tile label="Given on credit" value={formatCurrency(t.creditRevenue)} icon={CreditCard} tone="warning" hint="to collect later" href="/finance/credit" />
        <Tile label="Paid out" value={formatCurrency(t.moneyOut)} icon={ArrowUpRight} tone="danger" hint="expenses recorded" href="/finance/expenses" />
        <Tile label="Units sold" value={formatNumber(t.units)} icon={Package} tone="accent" hint="packs confirmed today" />
      </div>
    </section>
  );
}

// ── This month, against last ─────────────────────────────────────────────────

export function FinanceMonth({ a, owed, overdue }: { a: AdminAnalysis; owed: number; overdue: number }) {
  const mo = a.month;
  const lm = a.lastMonth;
  const g = a.growth;
  return (
    <section>
      <SectionHeading title={`This month · against ${lm.label}`} action={{ label: "Reports", href: "/finance/reports" }} />
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <MonthCard label="Collected" icon={ArrowDownLeft} tone="success" value={formatCurrency(mo.moneyIn)} delta={g.moneyIn} before={formatCurrency(lm.moneyIn)} />
        <MonthCard label="Banked" icon={Landmark} tone="info" value={formatCurrency(mo.banked)} delta={g.banked} before={formatCurrency(lm.banked)} />
        <MonthCard label="Sales confirmed" icon={TrendingUp} tone="primary" value={formatCurrency(mo.revenue)} delta={g.revenue} before={formatCurrency(lm.revenue)} />
        <MonthCard label="Given on credit" icon={CreditCard} tone="warning" value={formatCurrency(mo.creditRevenue)} delta={g.creditRevenue} before={formatCurrency(lm.creditRevenue)} goodWhenDown />
        <MonthCard label="Expenses" icon={Receipt} tone="warning" value={formatCurrency(mo.opex)} delta={g.opex} before={formatCurrency(lm.opex)} goodWhenDown />
        {/* Not a month's figure: what customers owe right now, so no comparison. */}
        <MonthCard label="Customers owe" icon={Wallet} tone="danger" value={formatCurrency(owed)} note={overdue > 0 ? `${formatCurrency(overdue)} overdue` : "none of it overdue"} />
      </div>
    </section>
  );
}

// ── Sales, collected and banked (12 months) + Collection health ─────────────

export function CollectedAndBanked({ a, c }: { a: AdminAnalysis; c: CollectionsIntelligence }) {
  const mo = a.month;
  const r = mo.revenue;
  const any = a.months.some((x) => x.revenue || x.moneyIn || x.banked);
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <Panel title="Sold, collected and banked" sub="The last twelve months · TSh">
        <div className="px-3 pb-3 pt-3">
          {any ? (
            <LineChart
              data={a.months.map((x) => ({ label: x.label, revenue: x.revenue, moneyIn: x.moneyIn, banked: x.banked }))}
              series={[
                { key: "revenue", name: "Sales confirmed", color: HOME_COLORS.revenue },
                { key: "moneyIn", name: "Collected", color: HOME_COLORS.in },
                { key: "banked", name: "Banked", color: BANKED },
              ]}
              height={250}
            />
          ) : (
            <Empty>No money has come in over the last twelve months yet.</Empty>
          )}
        </div>
      </Panel>
      <Panel title="Collection health" sub={`This month, and all credit given`}>
        <div className="px-4 py-1">
          <Ratio label="Collected against sales" value={r > 0 ? (mo.moneyIn / r) * 100 : null} bands="high" hint="Customer money in this month for every shilling sold. Over 100% means old debt is coming back in." />
          <Ratio label="Collection rate" value={c.collectionRate} bands="high" hint="Collected ÷ billed, across all credit ORA has given" />
          <Ratio label="Customers in good standing" value={c.activeCreditCustomers > 0 ? (c.goodPayers / c.activeCreditCustomers) * 100 : null} bands="high" hint="Customers on credit with nothing overdue" />
          <Ratio label="Sold on credit" value={r > 0 ? (mo.creditRevenue / r) * 100 : null} bands="down" hint="Share of this month's sales that still has to be collected" />
          <Ratio label="Overdue share of credit" value={c.outstandingTotal > 0 ? (c.overdueTotal / c.outstandingTotal) * 100 : null} bands="down" hint="How much of the money customers owe is already past its due date" />
        </div>
      </Panel>
    </div>
  );
}

// ── Who to chase: overdue first, then what is coming due ─────────────────────

/** Field credit opens the debt (collect there); partner credit opens the account. */
const debtHref = (r: CollectionRow) =>
  r.id.startsWith("fs-") ? `/finance/credit/sale/${r.id.slice(3)}` : r.id.startsWith("ca-") ? `/finance/credit/${r.id.slice(3)}` : "/finance/credit";

function dueWhen(d: Date | null) {
  if (!d) return "no due date";
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  return days <= 0 ? "due today" : days === 1 ? "due tomorrow" : `due in ${days} days`;
}

function DebtRow({ r, sub, tone }: { r: CollectionRow; sub: string; tone: string }) {
  return (
    <Link href={debtHref(r)} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/40">
      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", tone)} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium">{r.customer}</span>
        <span className="block truncate text-[11px] text-muted-foreground">{sub}</span>
      </span>
      <span className="shrink-0 text-[13px] font-semibold tabular-nums">{formatCurrency(r.amount)}</span>
      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
    </Link>
  );
}

export function ChaseLists({ c }: { c: CollectionsIntelligence }) {
  const overdue = c.overdue.slice(0, 6);
  const soon = c.dueSoon.slice(0, 6);
  const who = (r: CollectionRow) => r.rep ?? (r.channel === "partner" ? "partner" : null);
  return (
    <section className="space-y-2.5">
      <SectionHeading title="Money to bring in" sub="Who to call first, and what is coming due" action={{ label: "Debts", href: "/finance/credit" }} />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Panel
          title="Chase first · overdue"
          sub="Most days late first"
          right={<span className="text-sm font-bold tabular-nums text-destructive">{formatCurrency(c.overdueTotal)}</span>}
        >
          {overdue.length ? (
            <div className="divide-y divide-border/60">
              {overdue.map((r) => (
                <DebtRow key={r.id} r={r} tone="bg-destructive" sub={[`${r.daysOverdue} ${r.daysOverdue === 1 ? "day" : "days"} late`, who(r)].filter(Boolean).join(" · ")} />
              ))}
              {c.overdueCount > overdue.length && (
                <Link href="/finance/credit" className="block px-4 py-2.5 text-xs font-medium text-primary hover:underline">
                  All {formatNumber(c.overdueCount)} overdue →
                </Link>
              )}
            </div>
          ) : (
            <div className="py-8 text-center">
              <CircleCheck className="mx-auto size-7 text-success" />
              <p className="mt-2 text-sm text-muted-foreground">Nobody is late. Nothing to chase.</p>
            </div>
          )}
        </Panel>
        <Panel
          title="Coming due"
          sub="Before the end of the month, soonest first"
          right={<span className="text-sm font-bold tabular-nums">{formatCurrency(c.dueThisMonth)}</span>}
        >
          {soon.length ? (
            <div className="divide-y divide-border/60">
              {soon.map((r) => (
                <DebtRow key={r.id} r={r} tone="bg-warning" sub={[dueWhen(r.dueDate), who(r)].filter(Boolean).join(" · ")} />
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

// ── The last 30 days: collected and banked ───────────────────────────────────

export function DailyMoney({ a }: { a: AdminAnalysis }) {
  const any = a.daily.some((d) => d.moneyIn || d.banked);
  const collected = a.daily.reduce((n, d) => n + d.moneyIn, 0);
  return (
    <Panel
      title="Collected and banked"
      sub="The last 30 days, day by day"
      right={
        <>
          <p className="text-sm font-bold tabular-nums text-success">{formatCurrency(collected)}</p>
          <p className="text-[11px] text-muted-foreground">collected in 30 days</p>
        </>
      }
    >
      <div className="px-3 pb-3 pt-3">
        {any ? (
          <LineChart
            data={a.daily.map((d) => ({ label: d.label, moneyIn: d.moneyIn, banked: d.banked }))}
            series={[
              { key: "moneyIn", name: "Collected", color: HOME_COLORS.in },
              { key: "banked", name: "Banked", color: BANKED },
            ]}
            height={240}
            labelEvery={5}
          />
        ) : (
          <Empty>No money collected in the last 30 days.</Empty>
        )}
      </div>
    </Panel>
  );
}

// ── Recent financial activity ────────────────────────────────────────────────

export function RecentActivity({ entries }: { entries: LedgerEntry[] }) {
  return (
    <Panel
      title="Recent financial activity"
      sub="Every money movement, newest first"
      right={<Banknote className="size-4 text-muted-foreground" />}
    >
      {entries.length ? (
        <ul className="divide-y divide-border/60">
          {entries.map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-4 py-2.5">
              <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", e.amount >= 0 ? "bg-success" : "bg-destructive")} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">{e.label}</span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {[e.category, e.reference, e.method, timeAgo(e.date)].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className={cn("shrink-0 text-[13px] font-semibold tabular-nums", e.amount >= 0 ? "text-success" : "text-destructive")}>
                {e.amount >= 0 ? "+" : "−"}{formatCurrency(Math.abs(e.amount))}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Money movements appear here as they happen.</Empty>
      )}
    </Panel>
  );
}
