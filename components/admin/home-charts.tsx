"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";
import type { SpendPeriod } from "@/lib/services/admin-analysis";

// Charts for the CEO home (/admin). Plain SVG + HTML, no chart library: smooth
// lines on a quiet grid, and paired bars. Both answer a tap or a hover with the
// figures for that point, and both use the theme's colours, so they read in day
// and night mode alike.

export type Series = { key: string; name: string; color: string };
type Row = { label: string } & Record<string, string | number | null>;

const W = 1000; // SVG drawing space; the svg stretches to its box

function niceStep(range: number, count: number) {
  const raw = range / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
}

/** A scale from 0 (or the lowest negative) to a round top, with 3–4 ticks. */
function scaleOf(values: number[]) {
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  if (max === min) return { lo: 0, hi: 1, ticks: [0] };
  const step = niceStep(max - min, 3);
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let t = lo; t <= hi + step / 2; t += step) ticks.push(Math.round(t));
  return { lo, hi, ticks };
}

function compact(v: number) {
  const a = Math.abs(v);
  if (a >= 1_000_000_000) return `${+(v / 1_000_000_000).toFixed(1)}B`;
  if (a >= 1_000_000) return `${+(v / 1_000_000).toFixed(1)}M`;
  if (a >= 1_000) return `${+(v / 1_000).toFixed(0)}K`;
  return String(Math.round(v));
}

/** Monotone cubic through the points (Fritsch–Carlson): smooth, and never
 *  swings above or below the data the way a plain spline would. */
function smoothPath(pts: [number, number][]) {
  const n = pts.length;
  if (n === 0) return "";
  if (n === 1) return `M${pts[0][0]},${pts[0][1]}`;
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1][0] - pts[i][0];
    m[i] = (pts[i + 1][1] - pts[i][1]) / (dx[i] || 1);
  }
  const t: number[] = new Array(n);
  t[0] = m[0];
  t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i] / m[i];
    const b = t[i + 1] / m[i];
    const s = a * a + b * b;
    if (s > 9) {
      const k = 3 / Math.sqrt(s);
      t[i] = k * a * m[i];
      t[i + 1] = k * b * m[i];
    }
  }
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${pts[i][0] + h},${pts[i][1] + t[i] * h} ${pts[i + 1][0] - h},${pts[i + 1][1] - t[i + 1] * h} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  }
  return d;
}

function Legend({ series }: { series: Series[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[11px] text-muted-foreground">
      {series.map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: s.color }} />
          {s.name}
        </span>
      ))}
    </div>
  );
}

function Tip({ row, series, money, leftPct }: { row: Row; series: Series[]; money: boolean; leftPct: number }) {
  const align = leftPct < 18 ? "left" : leftPct > 82 ? "right" : "center";
  return (
    <div
      className="pointer-events-none absolute top-0 z-10 min-w-[9.5rem] rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lg"
      style={{
        left: `${leftPct}%`,
        transform: align === "center" ? "translateX(-50%)" : align === "right" ? "translateX(-100%)" : undefined,
      }}
    >
      <p className="mb-1 font-semibold text-foreground">{row.label}</p>
      {series.map((s) => {
        const v = row[s.key];
        if (v == null) return null;
        return (
          <p key={s.key} className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <span className="size-1.5 rounded-full" style={{ background: s.color }} />
              {s.name}
            </span>
            <span className="font-medium tabular-nums text-foreground">{money ? formatCurrency(Number(v)) : formatNumber(Number(v))}</span>
          </p>
        );
      })}
    </div>
  );
}

/** Smooth lines over a soft fill — for a trend (months, days). */
export function LineChart({
  data, series, height = 240, money = true, labelEvery = 1, fill = true,
}: {
  data: Row[]; series: Series[]; height?: number; money?: boolean; labelEvery?: number; fill?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  const n = data.length;
  const values = data.flatMap((r) => series.map((s) => r[s.key]).filter((v): v is number => typeof v === "number"));
  const { lo, hi, ticks } = scaleOf(values);
  const x = (i: number) => (n === 1 ? W / 2 : (i / (n - 1)) * W);
  const y = (v: number) => W - ((v - lo) / (hi - lo)) * W;
  const base = y(Math.max(lo, 0));

  const lines = series.map((s) => {
    const pts: [number, number][] = [];
    data.forEach((r, i) => {
      const v = r[s.key];
      if (typeof v === "number") pts.push([x(i), y(v)]);
    });
    const d = smoothPath(pts);
    const area = pts.length > 1 ? `${d} L${pts[pts.length - 1][0]},${base} L${pts[0][0]},${base} Z` : "";
    return { s, d, area };
  });

  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left) / r.width) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  return (
    <div className="space-y-2">
      <Legend series={series} />
      <div className="relative select-none" style={{ height }}>
        {/* y axis */}
        <div className="absolute bottom-6 left-0 top-3 w-11">
          {ticks.map((t) => (
            <span key={t} className="absolute right-2 -translate-y-1/2 text-[10px] tabular-nums text-muted-foreground" style={{ top: `${(y(t) / W) * 100}%` }}>
              {compact(t)}
            </span>
          ))}
        </div>
        <div className="absolute bottom-6 left-11 right-4 top-3">
          <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 ${W} ${W}`} preserveAspectRatio="none" aria-hidden>
            <defs>
              {series.map((s) => (
                <linearGradient key={s.key} id={`${uid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            {ticks.map((t) => (
              <line key={t} x1={0} x2={W} y1={y(t)} y2={y(t)} stroke="hsl(var(--border))" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
            ))}
            {fill && lines.map(({ s, area }) => area && <path key={`a-${s.key}`} d={area} fill={`url(#${uid}-${s.key})`} />)}
            {lines.map(({ s, d }) => (
              <path key={s.key} d={d} fill="none" stroke={s.color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
            ))}
          </svg>
          {hover != null && (
            <>
              <div className="pointer-events-none absolute inset-y-0 w-px bg-foreground/15" style={{ left: `${(x(hover) / W) * 100}%` }} />
              {series.map((s) => {
                const v = data[hover][s.key];
                if (typeof v !== "number") return null;
                return (
                  <span
                    key={s.key}
                    className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card"
                    style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(v) / W) * 100}%`, background: s.color }}
                  />
                );
              })}
              <Tip row={data[hover]} series={series} money={money} leftPct={(x(hover) / W) * 100} />
            </>
          )}
          <div className="absolute inset-0 touch-pan-y" onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHover(null)} />
        </div>
        {/* x axis */}
        <div className="absolute bottom-0 left-11 right-4 h-5">
          {data.map((r, i) =>
            i % labelEvery === 0 || i === n - 1 ? (
              <span
                key={i}
                className={cn("absolute top-1 whitespace-nowrap text-[10px] text-muted-foreground", labelEvery === 1 && n >= 10 && i % 2 === 1 && "max-sm:hidden")}
                style={{ left: `${(x(i) / W) * 100}%`, transform: "translateX(-50%)" }}
              >
                {r.label}
              </span>
            ) : null,
          )}
        </div>
      </div>
    </div>
  );
}

/** Columns side by side, month by month — what came in against what went out
 *  (amounts are never negative, so the bars stand on zero). */
export function PairBars({ data, series, height = 220 }: { data: Row[]; series: Series[]; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const values = data.flatMap((r) => series.map((s) => Number(r[s.key] ?? 0)));
  const { lo, hi, ticks } = scaleOf(values);
  const pct = (v: number) => ((v - lo) / (hi - lo)) * 100;
  const n = data.length;

  return (
    <div className="space-y-2">
      <Legend series={series} />
      <div className="relative select-none" style={{ height }}>
        <div className="absolute bottom-6 left-0 top-3 w-11">
          {ticks.map((t) => (
            <span key={t} className="absolute right-2 translate-y-1/2 text-[10px] tabular-nums text-muted-foreground" style={{ bottom: `${pct(t)}%` }}>
              {compact(t)}
            </span>
          ))}
        </div>
        <div className="absolute bottom-6 left-11 right-2 top-3">
          {ticks.map((t) => (
            <div key={t} className="absolute inset-x-0 border-t border-dashed border-border" style={{ bottom: `${pct(t)}%` }} />
          ))}
          <div className="absolute inset-0 flex items-stretch gap-1 sm:gap-2" onPointerLeave={() => setHover(null)}>
            {data.map((r, i) => (
              <div
                key={i}
                className={cn("relative flex flex-1 items-end justify-center gap-[2px] rounded-md transition-colors", hover === i && "bg-foreground/[0.04]")}
                onPointerEnter={() => setHover(i)}
                onPointerDown={() => setHover(i)}
              >
                {series.map((s) => {
                  const v = Number(r[s.key] ?? 0);
                  return (
                    <div
                      key={s.key}
                      className="w-full max-w-[12px] rounded-t-[3px]"
                      style={{ height: `${Math.max(pct(v), v > 0 ? 1.5 : 0)}%`, background: s.color }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
          {hover != null && <Tip row={data[hover]} series={series} money leftPct={((hover + 0.5) / n) * 100} />}
        </div>
        <div className="absolute bottom-0 left-11 right-2 flex h-5 gap-1 sm:gap-2">
          {data.map((r, i) => (
            <span key={i} className="flex flex-1 justify-center whitespace-nowrap pt-1 text-[10px] text-muted-foreground">
              <span className={cn(n >= 10 && i % 2 === 1 && "max-sm:invisible")}>{r.label}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── The running total: today, this week or this month, one tap apart ────────

export type StripPeriod = {
  key: "today" | "week" | "month";
  tab: string;
  heading: string;
  when: string;
  revenue: number;
  cashRevenue: number;
  creditRevenue: number;
  grossProfit: number;
  units: number;
  /** Running costs (expenses except stock purchases), as on the Expenses card. */
  opex: number;
  /** Gross profit less running costs. */
  netProfit: number;
};

export function PeriodStrip({
  periods, link = { label: "Open Finance", href: "/admin/finance" },
}: {
  periods: StripPeriod[];
  /** The page the figures come from; null for none. */
  link?: { label: string; href: string } | null;
}) {
  const [key, setKey] = useState<StripPeriod["key"]>("week");
  const p = periods.find((x) => x.key === key) ?? periods[0];
  const margin = p.revenue > 0 ? (p.grossProfit / p.revenue) * 100 : null;
  const cells = [
    { label: "Revenue", value: formatCurrency(p.revenue), sub: `cash ${formatCurrency(p.cashRevenue)} · credit ${formatCurrency(p.creditRevenue)}`, tone: "text-foreground" },
    { label: "Gross profit", value: formatCurrency(p.grossProfit), sub: margin == null ? "no sales yet" : `${margin.toFixed(1)}% margin`, tone: p.grossProfit >= 0 ? "text-success" : "text-destructive" },
    { label: "Expenses", value: formatCurrency(p.opex), sub: `net profit ${formatCurrency(p.netProfit)}`, tone: "text-foreground" },
    { label: "Units sold", value: formatNumber(p.units), sub: p.units > 0 ? `${formatCurrency(Math.round(p.revenue / p.units))} a unit` : "nothing sold yet", tone: "text-foreground" },
  ];
  return (
    <section>
      <div className="mb-2.5 flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{p.heading}</h2>
          <p className="text-xs text-muted-foreground/80">{p.when}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-xl border border-border bg-muted/50 p-0.5" role="tablist" aria-label="Period">
            {periods.map((o) => (
              <button
                key={o.key}
                type="button"
                role="tab"
                aria-selected={o.key === key}
                onClick={() => setKey(o.key)}
                className={cn(
                  "rounded-[10px] px-3 py-1.5 text-xs font-semibold transition-colors",
                  o.key === key ? "bg-card text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {o.tab}
              </button>
            ))}
          </div>
          {link && (
            <Link href={link.href} className="hidden shrink-0 text-xs font-medium text-primary hover:underline sm:inline">
              {link.label} →
            </Link>
          )}
        </div>
      </div>
      <div className="glass-card grid grid-cols-1 divide-y divide-border/70 overflow-hidden rounded-2xl lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        {cells.map((c) => (
          // Phone: label and small line on the left, figure on the right.
          // Computer (four across): label, figure, small line, one under another.
          <div key={c.label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 lg:grid-cols-1">
            <p className="col-start-1 row-start-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{c.label}</p>
            <p className={cn("col-start-2 row-span-2 row-start-1 whitespace-nowrap font-display text-base font-bold tabular-nums lg:col-start-1 lg:row-span-1 lg:row-start-2 lg:mt-1 lg:text-lg", c.tone)}>{c.value}</p>
            <p className="col-start-1 row-start-2 truncate text-[11px] text-muted-foreground/80 lg:row-start-3 lg:mt-0.5">{c.sub}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

// ── Where money is spent: every expense by category, for the period picked ───
// Today, this week, this month or this year (Nino, 21 Dec 2026: money out was
// only readable for the month). Stock purchases are listed on their own colour,
// since they reach profit as cost of units, not as a running cost.

const SPEND_TABS: { key: SpendPeriod["key"]; tab: string; when: string }[] = [
  { key: "today", tab: "Today", when: "today" },
  { key: "week", tab: "Week", when: "this week" },
  { key: "month", tab: "Month", when: "this month" },
  { key: "year", tab: "Year", when: "this year" },
];

export function SpendByPeriod({ periods }: { periods: SpendPeriod[] }) {
  const [key, setKey] = useState<SpendPeriod["key"]>("week");
  const p = periods.find((x) => x.key === key) ?? periods[0];
  const when = SPEND_TABS.find((t) => t.key === p.key)?.when ?? "";
  const shown = p.rows.slice(0, 7);
  const more = p.rows.length - shown.length;
  return (
    <div className="glass-card min-w-0 overflow-hidden rounded-2xl">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border/70 px-4 py-3">
        <div className="min-w-0">
          <h3 className="truncate font-display text-[15px] font-semibold">Where money is spent</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">Every expense {when}, largest first</p>
        </div>
        <div className="inline-flex rounded-xl border border-border bg-muted/50 p-0.5" role="tablist" aria-label="Period">
          {SPEND_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={t.key === key}
              onClick={() => setKey(t.key)}
              className={cn(
                "rounded-[10px] px-2.5 py-1.5 text-xs font-semibold transition-colors",
                t.key === key ? "bg-card text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.tab}
            </button>
          ))}
        </div>
      </div>
      <div className="p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="whitespace-nowrap font-display text-xl font-bold tabular-nums text-warning">{formatCurrency(p.total)}</p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-warning/80" aria-hidden />
              running costs <span className="font-semibold tabular-nums text-foreground">{formatCurrency(p.running)}</span>
            </span>
            {p.stock > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-info/80" aria-hidden />
                stock bought <span className="font-semibold tabular-nums text-foreground">{formatCurrency(p.stock)}</span>
              </span>
            )}
          </p>
        </div>
        {shown.length ? (
          <div className="mt-3 divide-y divide-border/60">
            {shown.map((row) => (
              <div key={row.label} className="py-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate text-[13px]">{row.label}</span>
                  <span className="shrink-0 text-sm font-bold tabular-nums">{formatCurrency(row.amount)}</span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div className={cn("h-full rounded-full", row.stock ? "bg-info/80" : "bg-warning/80")} style={{ width: `${row.share}%` }} />
                  </div>
                  <span className="w-10 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">{Math.round(row.share)}%</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nothing spent {when}.</p>
        )}
        <div className="mt-2 flex items-center justify-between gap-3 text-xs">
          <span className="text-muted-foreground">{more > 0 ? `and ${more} more ${more === 1 ? "category" : "categories"}` : ""}</span>
          <Link href="/admin/finance/expenses" className="shrink-0 font-medium text-primary hover:underline">All expenses →</Link>
        </div>
      </div>
    </div>
  );
}
