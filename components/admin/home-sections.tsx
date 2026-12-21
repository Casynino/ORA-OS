import Link from "next/link";
import Image from "next/image";
import type { LucideIcon } from "lucide-react";
import {
  TrendingUp, Scale, Receipt, Coins, Package, ArrowDownLeft, ArrowUpRight, Wallet, Landmark,
  Smartphone, Banknote, CircleCheck, ChevronRight, CreditCard,
} from "lucide-react";
import type { AdminAnalysis } from "@/lib/services/admin-analysis";
import type { CollectionsIntelligence } from "@/lib/services/intelligence";
import { LineChart, PairBars } from "@/components/admin/home-charts";
import { productMeta } from "@/lib/product-meta";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";

// The CEO home (/admin), laid out the way ZELab's owner dashboard is: the money
// first, today in six small cards, then the month against the last one, the
// charts and ratios that give those figures a shape, and where every unit is.
// Every number appears once; cash and credit are always kept apart.

export const HOME_COLORS = {
  revenue: "hsl(var(--primary))",
  cost: "hsl(var(--muted-foreground) / 0.7)",
  profit: "hsl(var(--success))",
  in: "hsl(var(--success))",
  out: "hsl(var(--destructive) / 0.8)",
  lastYear: "hsl(var(--muted-foreground) / 0.55)",
};

const TONE: Record<string, string> = {
  primary: "bg-primary/10 text-primary",
  accent: "bg-accent/15 text-accent",
  success: "bg-success/15 text-success",
  warning: "bg-warning/15 text-warning",
  danger: "bg-destructive/10 text-destructive",
  info: "bg-info/15 text-info",
};

const pctText = (v: number, digits = 1) => `${v.toFixed(digits).replace(/\.0$/, "")}%`;

export function SectionHeading({ title, sub, action }: { title: string; sub?: string; action?: { label: string; href: string } }) {
  return (
    <div className="mb-2.5 flex items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{title}</h2>
        {sub && <p className="text-xs text-muted-foreground/80">{sub}</p>}
      </div>
      {action && (
        <Link href={action.href} className="shrink-0 text-xs font-medium text-primary hover:underline">
          {action.label} →
        </Link>
      )}
    </div>
  );
}

export function Panel({ title, sub, right, children, className }: { title: string; sub?: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("glass-card min-w-0 overflow-hidden rounded-2xl", className)}>
      <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
        <div className="min-w-0">
          <h3 className="truncate font-display text-[15px] font-semibold">{title}</h3>
          {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
        </div>
        {right && <div className="shrink-0 text-right">{right}</div>}
      </div>
      {children}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-4 py-10 text-center text-sm text-muted-foreground">{children}</p>;
}

// ── A money card with a ring: the total, the ring of its parts, the parts ────
// Three fixed columns on a computer (total · ring · list) so every figure sits
// next to its own label, however wide the screen (Nino, 21 Dec 2026).

export type RingPart = { key: string; label: string; value: number; color: string; icon?: LucideIcon; tone?: string; /** shown instead of the formatted value */ display?: string };

function Ring({ parts, center, format }: { parts: RingPart[]; center?: { value: string; label: string }; format: (n: number) => string }) {
  const total = parts.reduce((n, p) => n + Math.max(0, p.value), 0);
  const size = 136;
  const th = 15;
  const rad = (size - th) / 2;
  const circ = 2 * Math.PI * rad;
  const shown = parts.filter((p) => p.value > 0);
  let off = 0;
  return (
    <div className="relative size-[108px] shrink-0 sm:size-[136px]">
      <svg viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={rad} fill="none" stroke="hsl(var(--muted))" strokeWidth={th} />
        {total > 0 &&
          shown.map((p) => {
            const len = (p.value / total) * circ;
            const gap = shown.length > 1 ? 2 : 0;
            const el = (
              <circle key={p.key} cx={size / 2} cy={size / 2} r={rad} fill="none" stroke={p.color} strokeWidth={th}
                strokeDasharray={`${Math.max(0, len - gap)} ${circ - Math.max(0, len - gap)}`} strokeDashoffset={-off}>
                <title>{`${p.label}: ${p.display ?? format(p.value)}`}</title>
              </circle>
            );
            off += len;
            return el;
          })}
      </svg>
      {center && (
        <div className="absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
          <span className="font-display text-lg font-bold leading-none tabular-nums sm:text-xl">{center.value}</span>
          <span className="mt-1 text-[10px] leading-tight text-muted-foreground">{center.label}</span>
        </div>
      )}
    </div>
  );
}

export function RingCard({
  href, title, value, valueTone, sub, center, parts, facts, format = formatCurrency,
}: {
  href: string;
  title: string;
  value: string;
  valueTone?: string;
  sub: string;
  /** One figure worth reading in the ring's middle, or nothing. */
  center?: { value: string; label: string };
  parts: RingPart[];
  facts?: { label: string; value: string; tone?: string }[];
  /** How the parts' values read; money by default. */
  format?: (n: number) => string;
}) {
  const total = parts.reduce((n, p) => n + Math.max(0, p.value), 0);
  return (
    <Link href={href} className="glass-card group block rounded-2xl p-4 transition-colors hover:border-primary/30 sm:p-5">
      {/* Phone: total, then ring + list side by side, then the small facts.
          Computer: total and facts on the left, ring and list on the right. */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] xl:gap-x-10 xl:gap-y-3">
        <div className={cn("min-w-0 xl:col-start-1 xl:row-start-1", facts?.length ? "xl:self-end" : "xl:row-span-2 xl:self-center")}>
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {title} <ChevronRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
          </p>
          <p className={cn("mt-1 font-display text-[28px] font-bold leading-tight tabular-nums tracking-tight sm:text-3xl", valueTone)}>{value}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>
        </div>

        <div className="flex min-w-0 items-center gap-4 sm:gap-6 xl:col-start-2 xl:row-span-2 xl:row-start-1">
          <Ring parts={parts} center={center} format={format} />
          <div className="min-w-0 max-w-md flex-1 space-y-2.5 sm:space-y-0 sm:divide-y sm:divide-border/60">
            {parts.map((p) => (
              <div key={p.key} className="flex items-center gap-2.5 sm:py-2">
                {p.icon ? (
                  <span className="hidden size-7 shrink-0 place-items-center rounded-lg bg-muted/70 sm:grid">
                    <p.icon className="size-3.5" style={{ color: p.color }} />
                  </span>
                ) : null}
                <span className={cn("size-2.5 shrink-0 rounded-full", p.icon && "sm:hidden")} style={{ background: p.color }} />
                <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-3">
                  <p className="truncate text-[12px] text-muted-foreground sm:flex-1 sm:text-[13px]">{p.label}</p>
                  <p className={cn("text-[13px] font-semibold tabular-nums sm:shrink-0", p.value < 0 && "text-destructive", p.tone)}>{p.display ?? format(p.value)}</p>
                </div>
                <span className="hidden w-9 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground sm:block">
                  {p.value > 0 && total > 0 ? `${Math.round((p.value / total) * 100)}%` : "—"}
                </span>
              </div>
            ))}
          </div>
        </div>

        {facts && facts.length > 0 && (
          <dl className="flex flex-col gap-1.5 border-t border-border/60 pt-3 sm:flex-row sm:flex-wrap sm:gap-x-8 xl:col-start-1 xl:row-start-2 xl:self-start xl:border-0 xl:pt-0">
            {facts.map((f) => (
              <div key={f.label} className="flex min-w-0 items-baseline justify-between gap-3 sm:justify-start">
                <dt className="truncate text-[12px] text-muted-foreground">{f.label}</dt>
                <dd className={cn("shrink-0 text-[13px] font-semibold tabular-nums", f.tone)}>{f.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </Link>
  );
}

// ── Money available — the total, then where it sits ─────────────────────────

const ACCOUNT_LOOK: Record<string, { icon: LucideIcon; color: string }> = {
  CASH: { icon: Banknote, color: "hsl(145 60% 48%)" },
  BANK: { icon: Landmark, color: "hsl(251 90% 68%)" },
  MOBILE_MONEY: { icon: Smartphone, color: "hsl(322 90% 60%)" },
};

export function AccountsCard({
  total, accounts,
}: {
  total: number;
  accounts: { id: string; name: string; type: string; balance: number }[];
}) {
  const linked = accounts.reduce((n, a) => n + a.balance, 0);
  const rest = total - linked; // money older than account tracking, or not linked to one
  // The middle of the ring: how much of the money sits safely in the bank.
  const positive = accounts.reduce((n, a) => n + Math.max(0, a.balance), 0) + Math.max(0, rest);
  const bank = accounts.filter((a) => a.type === "BANK").reduce((n, a) => n + Math.max(0, a.balance), 0);
  const inBank = positive > 0 ? { value: `${Math.round((bank / positive) * 100)}%`, label: "in the bank" } : undefined;
  const parts: RingPart[] = [
    ...accounts.map((a) => ({ key: a.id, label: a.name, value: a.balance, ...(ACCOUNT_LOOK[a.type] ?? { icon: Wallet, color: "hsl(var(--muted-foreground))" }) })),
    ...(Math.abs(rest) >= 1 ? [{ key: "rest", label: "Not linked to an account", value: rest, icon: Wallet, color: "hsl(var(--muted-foreground) / 0.5)" }] : []),
  ];
  return (
    <RingCard
      href="/admin/finance/accounts"
      title="Money available"
      value={formatCurrency(total)}
      valueTone={total < 0 ? "text-destructive" : undefined}
      sub="everything in minus everything out"
      center={inBank}
      parts={parts}
    />
  );
}

// ── Today's business — six small cards ───────────────────────────────────────

export function Tile({
  label, value, icon: Icon, tone, hint, href, valueTone,
}: {
  label: string; value: string; icon: LucideIcon; tone: string; hint?: string; href?: string; valueTone?: string;
}) {
  const body = (
    <>
      <div className="flex items-center gap-2">
        <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", TONE[tone])}>
          <Icon className="size-3.5" />
        </span>
        <span className="min-w-0 truncate text-[13px] font-medium text-muted-foreground">{label}</span>
      </div>
      <p className={cn("mt-2 whitespace-nowrap font-display text-base font-bold leading-tight tabular-nums min-[400px]:text-lg sm:text-xl xl:text-lg 2xl:text-xl", valueTone)}>{value}</p>
      {hint && <p className="mt-1 truncate text-[11px] text-muted-foreground">{hint}</p>}
    </>
  );
  const cls = "glass-card block min-w-0 rounded-2xl p-3.5 sm:p-4";
  return href ? <Link href={href} className={cn(cls, "transition-colors hover:border-primary/30")}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function TodayBusiness({ a }: { a: AdminAnalysis }) {
  const t = a.today;
  const flow = t.moneyIn - t.moneyOut;
  const cmp = a.dailyAverage;
  return (
    <section>
      <div className="mb-2.5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Today&apos;s business</h2>
          <p className="text-xs text-muted-foreground/80">Sales and money since midnight</p>
        </div>
        {cmp && t.revenue > 0 && (
          <span
            title={`Average of the ${cmp.days} days with sales in the last fortnight, today not counted. Today is still running, so it is a part-day against whole ones.`}
            className={cn("cursor-help rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums", cmp.pct >= 0 ? "bg-success/15 text-success" : "bg-destructive/10 text-destructive")}
          >
            {cmp.pct >= 0 ? "▲" : "▼"} {Math.abs(cmp.pct)}% vs the {formatCurrency(Math.round(cmp.avg))} daily average
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Tile label="Revenue" value={formatCurrency(t.revenue)} icon={TrendingUp} tone="primary" hint={t.revenue > 0 ? `cash ${formatCurrency(t.cashRevenue)} · credit ${formatCurrency(t.creditRevenue)}` : "no sales yet today"} href="/admin/sales" />
        <Tile label="Gross profit" value={formatCurrency(t.grossProfit)} icon={Scale} tone="success" hint="revenue − cost of units" href="/admin/finance/profit" />
        <Tile label="Expenses" value={formatCurrency(t.opex)} icon={Receipt} tone="warning" hint="running costs" href="/admin/finance/expenses" />
        <Tile label="Net profit" value={formatCurrency(t.netProfit)} icon={Coins} tone={t.netProfit >= 0 ? "accent" : "danger"} valueTone={t.netProfit < 0 ? "text-destructive" : undefined} hint="gross − expenses" />
        <Tile label="Units sold" value={formatNumber(t.units)} icon={Package} tone="info" hint="confirmed today" />
        <Tile label="Cash flow" value={formatCurrency(flow)} icon={flow >= 0 ? ArrowDownLeft : ArrowUpRight} tone={flow >= 0 ? "success" : "danger"} valueTone={flow < 0 ? "text-destructive" : undefined} hint={`in ${formatCurrency(t.moneyIn)} · out ${formatCurrency(t.moneyOut)}`} href="/admin/finance/ledger" />
      </div>
    </section>
  );
}

// ── This month, against last ─────────────────────────────────────────────────

function Delta({ pct, goodWhenDown = false }: { pct: number | null; goodWhenDown?: boolean }) {
  if (pct == null) return null;
  const flat = Math.abs(pct) < 0.05;
  const good = flat ? null : goodWhenDown ? pct < 0 : pct > 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
        good === null ? "bg-muted text-muted-foreground" : good ? "bg-success/15 text-success" : "bg-destructive/10 text-destructive",
      )}
    >
      {flat ? "—" : pct > 0 ? <ArrowUpRight className="size-3" /> : <ArrowDownLeft className="size-3" />}
      {pctText(Math.abs(pct))}
    </span>
  );
}

export function MonthCard({
  label, icon: Icon, tone, value, delta, before, goodWhenDown, note, valueTone,
}: {
  label: string; icon: LucideIcon; tone: string; value: string; delta?: number | null; before?: string;
  goodWhenDown?: boolean; note?: string; valueTone?: string;
}) {
  return (
    <div className="glass-card min-w-0 rounded-2xl p-3.5 sm:p-4">
      <div className="flex items-center gap-2">
        <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", TONE[tone])}>
          <Icon className="size-3.5" />
        </span>
        <span className="min-w-0 truncate text-[13px] font-medium text-muted-foreground">{label}</span>
      </div>
      <p className={cn("mt-2 whitespace-nowrap font-display text-base font-bold leading-tight tabular-nums min-[400px]:text-lg sm:text-xl xl:text-lg 2xl:text-xl", valueTone)}>{value}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        {delta !== undefined && <Delta pct={delta} goodWhenDown={goodWhenDown} />}
        <span className="truncate text-[11px] text-muted-foreground">{note ?? `last month ${before}`}</span>
      </div>
    </div>
  );
}

export function MonthAgainst({ a, owed, overdue }: { a: AdminAnalysis; owed: number; overdue: number }) {
  const mo = a.month;
  const lm = a.lastMonth;
  return (
    <section>
      <SectionHeading title={`This month · against ${lm.label}`} action={{ label: "Profit & loss", href: "/admin/finance/profit" }} />
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <MonthCard label="Revenue" icon={TrendingUp} tone="primary" value={formatCurrency(mo.revenue)} delta={a.growth.revenue} before={formatCurrency(lm.revenue)} />
        <MonthCard label="Gross profit" icon={Scale} tone="success" value={formatCurrency(mo.grossProfit)} delta={a.growth.grossProfit} before={formatCurrency(lm.grossProfit)} />
        <MonthCard label="Expenses" icon={Receipt} tone="warning" value={formatCurrency(mo.opex)} delta={a.growth.opex} before={formatCurrency(lm.opex)} goodWhenDown />
        <MonthCard label="Net profit" icon={Coins} tone={mo.netProfit >= 0 ? "accent" : "danger"} valueTone={mo.netProfit < 0 ? "text-destructive" : undefined} value={formatCurrency(mo.netProfit)} delta={a.growth.netProfit} before={formatCurrency(lm.netProfit)} />
        <MonthCard label="Units sold" icon={Package} tone="info" value={formatNumber(mo.units)} delta={a.growth.units} before={formatNumber(lm.units)} />
        {/* Not a month's figure: what customers owe right now, so no comparison. */}
        <MonthCard label="Customers owe" icon={CreditCard} tone="danger" value={formatCurrency(owed)} note={overdue > 0 ? `${formatCurrency(overdue)} overdue` : "none of it overdue"} />
      </div>
    </section>
  );
}

// ── Revenue, cost and profit (12 months) + Financial health ─────────────────

export function Ratio({ label, value, hint, bands }: { label: string; value: number | null; hint: string; bands?: "up" | "down" | "high" }) {
  const tone =
    value == null ? "text-muted-foreground"
    : bands === "up" ? (value >= 0 ? "text-success" : "text-destructive")
    : bands === "high" ? (value >= 80 ? "text-success" : value >= 50 ? "text-warning" : "text-destructive")
    : bands === "down" ? (value <= 25 ? "text-success" : value <= 50 ? "text-warning" : "text-destructive")
    : value >= 30 ? "text-success" : value >= 10 ? "text-warning" : "text-destructive";
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border/60 py-2.5 last:border-0" title={hint}>
      <span className="min-w-0 truncate text-[13px] text-muted-foreground">{label}</span>
      <span className={cn("shrink-0 text-sm font-bold tabular-nums sm:text-base", tone)}>
        {value == null ? "—" : `${value > 0 && bands === "up" ? "+" : ""}${pctText(value)}`}
      </span>
    </div>
  );
}

export function ShapeOfBusiness({ a, owed, overdue }: { a: AdminAnalysis; owed: number; overdue: number }) {
  const mo = a.month;
  const any = a.months.some((x) => x.revenue || x.moneyIn || x.moneyOut);
  const r = mo.revenue;
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <Panel title="Revenue, cost and what was left" sub="The last twelve months · TSh">
        <div className="px-3 pb-3 pt-3">
          {any ? (
            <LineChart
              data={a.months.map((x) => ({ label: x.label, revenue: x.revenue, cost: x.cost, profit: x.profit }))}
              series={[
                { key: "revenue", name: "Revenue", color: HOME_COLORS.revenue },
                { key: "cost", name: "Cost of units", color: HOME_COLORS.cost },
                { key: "profit", name: "What was left", color: HOME_COLORS.profit },
              ]}
              height={250}
            />
          ) : (
            <Empty>Nothing sold in the last twelve months yet.</Empty>
          )}
        </div>
      </Panel>
      <Panel title="Financial health" sub={`This month, read against ${a.lastMonth.label}`}>
        <div className="px-4 py-1">
          <Ratio label="Gross margin" value={r > 0 ? (mo.grossProfit / r) * 100 : null} hint="What is left of each shilling of sales after the cost of the units" />
          <Ratio label="Expense ratio" value={r > 0 ? (mo.opex / r) * 100 : null} bands="down" hint="How much of the month's revenue the running costs took" />
          <Ratio label="Net margin" value={r > 0 ? (mo.netProfit / r) * 100 : null} hint="What ORA actually kept, after the units and the expenses" />
          <Ratio label="Revenue growth" value={a.growth.revenue} bands="up" hint={`Against all of ${a.lastMonth.label}`} />
          <Ratio label="Profit growth" value={a.growth.netProfit} bands="up" hint={`Net profit against all of ${a.lastMonth.label}`} />
          <Ratio label="Sold on credit" value={r > 0 ? (mo.creditRevenue / r) * 100 : null} bands="down" hint="Share of this month's sales that still has to be collected" />
          <Ratio label="Overdue share of credit" value={owed > 0 ? (overdue / owed) * 100 : null} bands="down" hint="How much of the money customers owe is already past its due date" />
        </div>
      </Panel>
    </div>
  );
}

// ── Money in and out + credit by how late it is ──────────────────────────────

const AGE_COLOR: Record<string, string> = {
  current: "hsl(var(--success))",
  late30: "hsl(var(--info))",
  late60: "hsl(var(--warning))",
  late60plus: "hsl(var(--destructive))",
};

export function MoneyAndCredit({
  a, c, collectedMonth, creditLink = { label: "Credit risk", href: "/admin/credit" },
}: {
  a: AdminAnalysis; c: CollectionsIntelligence; collectedMonth: number; creditLink?: { label: string; href: string };
}) {
  const net = a.months[a.months.length - 1]?.net ?? 0;
  const any = a.months.some((x) => x.moneyIn || x.moneyOut);
  const owed = c.outstandingTotal || 1;
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <Panel
        title="Money in and out"
        sub="Customer money against every expense, month by month"
        right={
          <>
            <p className={cn("text-sm font-bold tabular-nums", net >= 0 ? "text-success" : "text-destructive")}>{formatCurrency(net)}</p>
            <p className="text-[11px] text-muted-foreground">net this month</p>
          </>
        }
      >
        <div className="px-3 pb-3 pt-3">
          {any ? (
            <PairBars
              data={a.months.map((x) => ({ label: x.label, moneyIn: x.moneyIn, moneyOut: x.moneyOut }))}
              series={[
                { key: "moneyIn", name: "Money in", color: HOME_COLORS.in },
                { key: "moneyOut", name: "Money out", color: HOME_COLORS.out },
              ]}
              height={230}
            />
          ) : (
            <Empty>No money has moved through the accounts yet.</Empty>
          )}
        </div>
      </Panel>

      <Panel
        title="Credit · how late it is"
        sub="What customers owe, by days past the due date"
        right={
          <Link href={creditLink.href} className="text-xs font-medium text-primary hover:underline">{creditLink.label} →</Link>
        }
      >
        <div className="p-4">
          {c.outstandingTotal > 0 ? (
            <>
              <div className="flex h-2.5 overflow-hidden rounded-full bg-muted">
                {c.aging.filter((b) => b.value > 0).map((b) => (
                  <div key={b.key} style={{ width: `${(b.value / owed) * 100}%`, background: AGE_COLOR[b.key] }} />
                ))}
              </div>
              <div className="mt-2 divide-y divide-border/60">
                {c.aging.map((b) => (
                  <div key={b.key} className="flex items-center gap-3 py-2">
                    <span className="size-2 shrink-0 rounded-full" style={{ background: AGE_COLOR[b.key] }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px]">{b.label}</span>
                      <span className="block text-[11px] text-muted-foreground">{formatNumber(b.count)} {b.count === 1 ? "balance" : "balances"}</span>
                    </span>
                    <span className="shrink-0 text-sm font-bold tabular-nums">{formatCurrency(b.value)}</span>
                    <span className="w-10 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">{Math.round((b.value / owed) * 100)}%</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="py-8 text-center">
              <CircleCheck className="mx-auto size-7 text-success" />
              <p className="mt-2 text-sm text-muted-foreground">No customer owes ORA anything right now.</p>
            </div>
          )}
          <div className="mt-3 divide-y divide-border/60 rounded-xl bg-muted/50 px-3">
            {[
              { label: "Collected this month", value: formatCurrency(collectedMonth), tone: "text-success", hint: undefined },
              { label: "Due in the next 7 days", value: formatCurrency(c.dueThisWeek), tone: undefined, hint: undefined },
              { label: "Collection rate", value: `${c.collectionRate}%`, tone: undefined, hint: "Collected ÷ billed, across all credit ORA has given" },
            ].map((f) => (
              <div key={f.label} className="flex items-center justify-between gap-3 py-2" title={f.hint}>
                <span className="min-w-0 truncate text-[12px] text-muted-foreground">{f.label}</span>
                <span className={cn("shrink-0 text-sm font-bold tabular-nums", f.tone)}>{f.value}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            {formatNumber(c.activeCreditCustomers)} customers on credit · <span className="text-success">{formatNumber(c.goodPayers)} in good standing</span> ·{" "}
            <span className={c.atRiskCustomers > 0 ? "text-destructive" : undefined}>{formatNumber(c.atRiskCustomers)} at risk</span>
          </p>
        </div>
      </Panel>
    </div>
  );
}

// ── Where money is spent + units this year against last ──────────────────────

export function SpendAndUnits({ a }: { a: AdminAnalysis }) {
  const anyYear = a.unitsByYear.some((b) => b.thisYear || b.lastYear);
  const year = new Date(Date.now() + 3 * 3600_000).getUTCFullYear();
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <Panel
        title="Where money is spent"
        sub="This month's running costs, largest first"
        right={<span className="text-sm font-bold tabular-nums text-warning">{formatCurrency(a.month.opex)}</span>}
      >
        <div className="p-4">
          {a.spend.length ? (
            <div className="divide-y divide-border/60">
              {a.spend.slice(0, 7).map((row) => (
                <div key={row.label} className="py-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-[13px]">{row.label}</span>
                    <span className="shrink-0 text-sm font-bold tabular-nums">{formatCurrency(row.amount)}</span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-warning/80" style={{ width: `${row.share}%` }} />
                    </div>
                    <span className="w-10 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">{Math.round(row.share)}%</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Empty>No running costs recorded this month.</Empty>
          )}
        </div>
      </Panel>
      <Panel
        title="Units this year against last"
        sub="Every unit sold, month by month"
        right={
          <>
            <p className="text-sm font-bold tabular-nums">{formatNumber(a.thisYear)}</p>
            <p className="text-[11px] text-muted-foreground">in {year}</p>
          </>
        }
      >
        <div className="px-3 pb-3 pt-3">
          {anyYear ? (
            <LineChart
              data={a.unitsByYear.map((b) => ({ label: b.label, thisYear: b.thisYear, lastYear: b.lastYear }))}
              series={[
                { key: "thisYear", name: String(year), color: HOME_COLORS.revenue },
                { key: "lastYear", name: String(year - 1), color: HOME_COLORS.lastYear },
              ]}
              money={false}
              height={230}
            />
          ) : (
            <Empty>No units sold in either year yet.</Empty>
          )}
        </div>
      </Panel>
    </div>
  );
}

// ── Inventory · where every unit is ──────────────────────────────────────────

const DIST_COLORS = ["hsl(322 90% 58%)", "hsl(251 90% 68%)", "hsl(199 89% 55%)", "hsl(38 95% 58%)"];

export type InventoryCounts = {
  total: number; warehouse: number; reps: number; partner: number; credit: number; distributed: number;
};

export function InventoryCard({
  value, sellingValue, inv, soldThisMonth,
}: {
  value: number; sellingValue: number; inv: InventoryCounts; soldThisMonth: number;
}) {
  const parts = [
    { label: "In warehouse", value: inv.warehouse, color: DIST_COLORS[0], href: "/admin/warehouses" },
    { label: "With sales reps", value: inv.reps, color: DIST_COLORS[1], href: "/admin/reps" },
    { label: "With partners", value: inv.partner, color: DIST_COLORS[2], href: "/admin/inventory" },
    { label: "With customers · on credit", value: inv.credit, color: DIST_COLORS[3], href: "/admin/credit" },
  ];
  const held = parts.reduce((n, p) => n + p.value, 0) || 1;
  return (
    <section>
      <SectionHeading title="Inventory · where every unit is" sub="Everything ORA is carrying, in the warehouse and out in the field" action={{ label: "Inventory", href: "/admin/inventory" }} />
      <div className="glass-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-display text-3xl font-bold tabular-nums tracking-tight">{formatCurrency(value)}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">stock value · at buying price · selling value {formatCurrency(sellingValue)}</p>
          </div>
          <p className="text-sm font-semibold tabular-nums text-muted-foreground">{formatNumber(inv.total)} units in stock</p>
        </div>
        <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-muted">
          {parts.map((p) => (
            <div key={p.label} style={{ width: `${(p.value / held) * 100}%`, background: p.color }} title={`${p.label}: ${formatNumber(p.value)}`} />
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3 2xl:grid-cols-6">
          {parts.map((p) => (
            <Link key={p.label} href={p.href} className="min-w-0 rounded-lg transition-opacity hover:opacity-80">
              <span className="flex items-center gap-1.5">
                <span className="size-2 shrink-0 rounded-full" style={{ background: p.color }} />
                <span className="truncate text-xs text-muted-foreground">{p.label}</span>
              </span>
              <p className="mt-0.5 font-display text-xl font-bold tabular-nums">{formatNumber(p.value)}</p>
              <p className="text-[11px] text-muted-foreground">{Math.round((p.value / held) * 100)}% of stock held</p>
            </Link>
          ))}
          <div className="min-w-0">
            <span className="flex items-center gap-1.5">
              <span className="size-2 shrink-0 rounded-full bg-success" />
              <span className="truncate text-xs text-muted-foreground">Sold this month</span>
            </span>
            <p className="mt-0.5 font-display text-xl font-bold tabular-nums text-success">{formatNumber(soldThisMonth)}</p>
            <p className="text-[11px] text-muted-foreground">units confirmed</p>
          </div>
          <div className="min-w-0">
            <span className="flex items-center gap-1.5">
              <span className="size-2 shrink-0 rounded-full bg-muted-foreground/40" />
              <span className="truncate text-xs text-muted-foreground">Distributed to date</span>
            </span>
            <p className="mt-0.5 font-display text-xl font-bold tabular-nums">{formatNumber(inv.distributed)}</p>
            <p className="text-[11px] text-muted-foreground">units, all time</p>
          </div>
        </div>
      </div>
    </section>
  );
}

// ── Trend: the last 30 days, and who carries the month ───────────────────────

const REGION_COLORS = ["hsl(322 90% 58%)", "hsl(251 90% 68%)", "hsl(199 89% 55%)", "hsl(145 60% 48%)", "hsl(38 95% 58%)", "hsl(0 75% 62%)", "hsl(280 70% 65%)", "hsl(var(--muted-foreground))"];

function RegionRing({ regions }: { regions: { name: string; value: number; color: string }[] }) {
  const total = regions.reduce((n, r) => n + r.value, 0) || 1;
  const size = 132;
  const th = 16;
  const rad = (size - th) / 2;
  const circ = 2 * Math.PI * rad;
  let off = 0;
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden>
          <circle cx={size / 2} cy={size / 2} r={rad} fill="none" stroke="hsl(var(--muted))" strokeWidth={th} />
          {regions.map((r) => {
            const len = (r.value / total) * circ;
            const el = (
              <circle key={r.name} cx={size / 2} cy={size / 2} r={rad} fill="none" stroke={r.color} strokeWidth={th}
                strokeDasharray={`${Math.max(0, len - 2)} ${circ - Math.max(0, len - 2)}`} strokeDashoffset={-off} />
            );
            off += len;
            return el;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-lg font-bold tabular-nums">{regions.length}</span>
          <span className="text-[10px] text-muted-foreground">{regions.length === 1 ? "region" : "regions"}</span>
        </div>
      </div>
      <div className="w-full divide-y divide-border/60">
        {regions.map((r) => (
          <div key={r.name} className="flex items-center gap-2.5 py-1.5">
            <span className="size-2 shrink-0 rounded-full" style={{ background: r.color }} />
            <span className="min-w-0 flex-1 truncate text-[13px]">{r.name}</span>
            <span className="shrink-0 text-[13px] font-semibold tabular-nums">{formatCurrency(r.value)}</span>
            <span className="w-9 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">{Math.round((r.value / total) * 100)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TrendAndLeaders({
  a, trend = true, repsHref = "/admin/reps",
}: {
  a: AdminAnalysis;
  /** false: leave out the 30-day revenue chart (a page that draws its own trend). */
  trend?: boolean;
  /** null: no link to the reps page (a role that has none). */
  repsHref?: string | null;
}) {
  const anyDaily = a.daily.some((d) => d.revenue);
  const regions = a.byRegion.length > 7
    ? [...a.byRegion.slice(0, 6), { name: "Other regions", value: a.byRegion.slice(6).reduce((n, r) => n + r.value, 0) }]
    : a.byRegion;
  const topRep = a.byRep[0]?.value || 1;
  const topProduct = a.topProducts[0]?.value || 1;
  return (
    <section className="space-y-3">
      <SectionHeading
        title={trend ? "Trend" : "Pads this month"}
        sub={trend ? "Where the money has been going, and who is bringing it in" : "Which pads sell, where, and who is selling them"}
      />
      {trend && <Panel title="Revenue and gross profit" sub="The last 30 days">
        <div className="px-3 pb-3 pt-3">
          {anyDaily ? (
            <LineChart
              data={a.daily.map((d) => ({ label: d.label, revenue: d.revenue, profit: d.profit }))}
              series={[
                { key: "revenue", name: "Revenue", color: HOME_COLORS.revenue },
                { key: "profit", name: "Gross profit", color: HOME_COLORS.profit },
              ]}
              height={240}
              labelEvery={5}
            />
          ) : (
            <Empty>No sales in the last 30 days.</Empty>
          )}
        </div>
      </Panel>}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Panel title="Revenue by region" sub="This month">
          <div className="p-4">
            {regions.length ? (
              <RegionRing regions={regions.map((r, i) => ({ ...r, color: REGION_COLORS[i % REGION_COLORS.length] }))} />
            ) : (
              <Empty>No sales recorded this month.</Empty>
            )}
          </div>
        </Panel>

        <Panel title="Top reps" sub="Field sales this month" right={repsHref ? <Link href={repsHref} className="text-xs font-medium text-primary hover:underline">Reps →</Link> : undefined}>
          <div className="space-y-2.5 p-4">
            {a.byRep.length ? (
              a.byRep.map((r, i) => (
                <div key={r.id}>
                  <div className="flex items-center gap-2.5">
                    <span className={cn("grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-bold", i === 0 ? "bg-warning text-warning-foreground" : "bg-muted text-muted-foreground")}>{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate text-sm">{r.name}</span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">{formatCurrency(r.value)}</span>
                  </div>
                  <div className="ml-7 mt-1 h-1 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-accent/80" style={{ width: `${Math.max(4, (r.value / topRep) * 100)}%` }} />
                  </div>
                  <p className="ml-7 mt-0.5 truncate text-[11px] text-muted-foreground">{[r.region, `${formatNumber(r.units)} units`].filter(Boolean).join(" · ")}</p>
                </div>
              ))
            ) : (
              <Empty>No rep sales this month.</Empty>
            )}
          </div>
        </Panel>

        <Panel title="Top products" sub="Revenue this month" className="md:col-span-2 xl:col-span-1">
          <div className="space-y-3 p-4">
            {a.topProducts.length ? (
              a.topProducts.map((p) => (
                <div key={p.sku} className="flex items-center gap-3">
                  <span className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-muted">
                    <Image src={productMeta(p.sku).image} alt="" fill sizes="40px" className="object-cover" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 truncate text-[13px]">{p.name}</span>
                      <span className="shrink-0 text-[13px] font-semibold tabular-nums">{formatCurrency(p.value)}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary/80" style={{ width: `${Math.max(4, (p.value / topProduct) * 100)}%` }} />
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{formatNumber(p.units)} units</p>
                  </div>
                </div>
              ))
            ) : (
              <Empty>Nothing sold this month.</Empty>
            )}
          </div>
        </Panel>
      </div>
    </section>
  );
}
