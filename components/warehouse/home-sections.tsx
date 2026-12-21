import Link from "next/link";
import Image from "next/image";
import { ArrowDownToLine, ArrowUpFromLine, ChevronRight, CircleCheck, Truck, Undo2, Users } from "lucide-react";
import type { WarehouseAnalysis } from "@/lib/services/warehouse-analysis";
import { LineChart } from "@/components/admin/home-charts";
import { Empty, MonthCard, Panel, RingCard, SectionHeading, Tile } from "@/components/admin/home-sections";
import { StatusBadge } from "@/components/ui/status-badge";
import { productMeta } from "@/lib/product-meta";
import { cn, formatNumber, timeAgo } from "@/lib/utils";

// The warehouse home (/warehouse), in the CEO home's arrangement: what needs
// doing, the stock on the shelves, today, the month, the charts, the queues.
// Pieces only: no money, prices, cost or other warehouses' stock.

const IN = "hsl(var(--success))";
const REPS = "hsl(var(--info))";
const PARTNERS = "hsl(var(--primary))";
const PRODUCT_COLORS = [
  "hsl(322 85% 60%)", "hsl(251 85% 68%)", "hsl(200 85% 55%)", "hsl(165 60% 45%)", "hsl(38 92% 55%)", "hsl(0 75% 60%)",
];
const pcs = (n: number) => `${formatNumber(n)} pcs`;

// ── Stock on the shelves — total, then by product ────────────────────────────

export type ShelfRow = { id: string; name: string; onHand: number; reserved: number; minLevel: number; perCarton: number };

export function StockOnHand({ rows }: { rows: ShelfRow[] }) {
  const total = rows.reduce((n, r) => n + r.onHand, 0);
  const reserved = rows.reduce((n, r) => n + r.reserved, 0);
  const cartons = rows.reduce((n, r) => n + Math.floor(r.onHand / r.perCarton), 0);
  const sorted = [...rows].sort((a, b) => b.onHand - a.onHand);
  return (
    <RingCard
      href="/warehouse/inventory"
      title="Stock on hand"
      value={pcs(total)}
      sub={total > 0 ? "on the shelves in this warehouse" : "The shelves are empty. Receive stock to start"}
      center={{ value: formatNumber(cartons), label: cartons === 1 ? "full carton" : "full cartons" }}
      format={pcs}
      parts={sorted.map((r, i) => {
        const full = Math.floor(r.onHand / r.perCarton);
        const state = r.onHand <= 0 ? "out" : r.onHand <= r.minLevel ? "low" : null;
        const amount = full > 0 ? `${formatNumber(full)} ctn · ${pcs(r.onHand)}` : pcs(r.onHand);
        return {
          key: r.id,
          label: r.name.replace(/^ORA\s+/i, ""), // every product is ORA's; keep the name short
          value: r.onHand,
          color: PRODUCT_COLORS[i % PRODUCT_COLORS.length],
          tone: state === "out" ? "text-destructive" : state === "low" ? "text-warning" : undefined,
          display: state === "out" ? "Out of stock" : state === "low" ? `${amount} · low` : amount,
        };
      })}
      facts={reserved > 0 ? [{ label: "Set aside for reps to collect", value: pcs(reserved) }] : undefined}
    />
  );
}

// ── Today — four small cards ─────────────────────────────────────────────────

export function TodayMoves({ a }: { a: WarehouseAnalysis }) {
  const t = a.today;
  return (
    <section>
      <div className="mb-2.5">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Today</h2>
        <p className="text-xs text-muted-foreground/80">Pieces in and out since midnight</p>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        <Tile label="Received" value={pcs(t.received)} icon={ArrowDownToLine} tone="success" hint="stock in" href="/warehouse/receive" />
        <Tile label="To reps" value={pcs(t.toReps)} icon={Users} tone="info" hint="collected by reps" href="/warehouse/rep-requests" />
        <Tile label="To partners" value={pcs(t.toPartners)} icon={Truck} tone="primary" hint="orders dispatched" href="/warehouse/orders" />
        <Tile label="Returned" value={pcs(t.returned)} icon={Undo2} tone="warning" hint="returns restocked" href="/warehouse/returns" />
      </div>
    </section>
  );
}

// ── This month, against last ─────────────────────────────────────────────────

export function MovesMonth({ a }: { a: WarehouseAnalysis }) {
  const mo = a.month;
  const lm = a.lastMonth;
  const g = a.growth;
  return (
    <section>
      <SectionHeading title={`This month · against ${lm.label}`} action={{ label: "Inventory", href: "/warehouse/inventory" }} />
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        <MonthCard label="Received" icon={ArrowDownToLine} tone="success" value={pcs(mo.received)} delta={g.received} before={pcs(lm.received)} />
        <MonthCard label="To reps" icon={Users} tone="info" value={pcs(mo.toReps)} delta={g.toReps} before={pcs(lm.toReps)} />
        <MonthCard label="To partners" icon={Truck} tone="primary" value={pcs(mo.toPartners)} delta={g.toPartners} before={pcs(lm.toPartners)} />
        <MonthCard label="Total out" icon={ArrowUpFromLine} tone="accent" value={pcs(mo.out)} delta={g.out} before={pcs(lm.out)} />
      </div>
    </section>
  );
}

// ── Stock in and out, 12 months + what moves most ────────────────────────────

export function InAndOut({ a }: { a: WarehouseAnalysis }) {
  const any = a.months.some((x) => x.received || x.out);
  const top = a.topOut[0]?.units || 1;
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <Panel title="Stock in and out" sub="The last twelve months · pieces">
        <div className="px-3 pb-3 pt-3">
          {any ? (
            <LineChart
              data={a.months.map((x) => ({ label: x.label, received: x.received, toReps: x.toReps, toPartners: x.toPartners }))}
              series={[
                { key: "received", name: "Received", color: IN },
                { key: "toReps", name: "Issued to reps", color: REPS },
                { key: "toPartners", name: "Sent to partners", color: PARTNERS },
              ]}
              height={250}
            />
          ) : (
            <Empty>No stock has moved here in the last twelve months.</Empty>
          )}
        </div>
      </Panel>
      <Panel title="Moving fastest" sub={`What left the shelves most in ${a.month.label}`}>
        {a.topOut.length ? (
          <div className="space-y-3 p-4">
            {a.topOut.map((p) => (
              <div key={p.sku} className="flex items-center gap-3">
                <span className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-muted">
                  <Image src={productMeta(p.sku).image} alt="" fill sizes="40px" className="object-cover" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate text-[13px]">{p.name}</span>
                    <span className="shrink-0 text-[13px] font-semibold tabular-nums">{pcs(p.units)}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary/80" style={{ width: `${Math.max(4, (p.units / top) * 100)}%` }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Empty>Nothing has left the shelves yet this month.</Empty>
        )}
      </Panel>
    </div>
  );
}

// ── The queues: reps and partners waiting on the warehouse ───────────────────

export type RepQueueRow = { id: string; code: string; status: string; rep: string; pieces: number; since: Date };
export type OrderQueueRow = { id: string; code: string; partner: string; pieces: number; since: Date };

function QueueLine({ href, title, sub, right, dot }: { href: string; title: string; sub: string; right: string; dot: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/40">
      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", dot)} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium">{title}</span>
        <span className="block truncate text-[11px] text-muted-foreground">{sub}</span>
      </span>
      <span className="shrink-0 text-[13px] font-semibold tabular-nums">{right}</span>
      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
    </Link>
  );
}

function AllClear({ children }: { children: React.ReactNode }) {
  return (
    <div className="py-8 text-center">
      <CircleCheck className="mx-auto size-7 text-success" />
      <p className="mt-2 text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

export function Queues({ reps, orders }: { reps: RepQueueRow[]; orders: OrderQueueRow[] }) {
  return (
    <section className="space-y-2.5">
      <SectionHeading title="Waiting on the warehouse" sub="Oldest first, so nobody waits too long" />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Panel title="Rep requests" sub="To review, or packed and waiting for the rep" right={<Link href="/warehouse/rep-requests" className="text-xs font-medium text-primary hover:underline">All →</Link>}>
          {reps.length ? (
            <div className="divide-y divide-border/60">
              {reps.map((r) => (
                <QueueLine
                  key={r.id}
                  href="/warehouse/rep-requests"
                  title={r.rep}
                  sub={`${r.code} · ${r.status === "READY" ? "packed, waiting for the rep" : "to review"} · ${timeAgo(r.since)}`}
                  right={pcs(r.pieces)}
                  dot={r.status === "READY" ? "bg-info" : "bg-warning"}
                />
              ))}
            </div>
          ) : (
            <AllClear>No rep is waiting.</AllClear>
          )}
        </Panel>
        <Panel title="Partner orders to dispatch" sub="Paid or cleared, ready to go out" right={<Link href="/warehouse/orders" className="text-xs font-medium text-primary hover:underline">All →</Link>}>
          {orders.length ? (
            <div className="divide-y divide-border/60">
              {orders.map((o) => (
                <QueueLine key={o.id} href="/warehouse/orders" title={o.partner} sub={`${o.code} · approved ${timeAgo(o.since)}`} right={pcs(o.pieces)} dot="bg-primary" />
              ))}
            </div>
          ) : (
            <AllClear>No order is waiting to go out.</AllClear>
          )}
        </Panel>
      </div>
    </section>
  );
}

// ── The last 30 days ─────────────────────────────────────────────────────────

export function MovesDaily({ a }: { a: WarehouseAnalysis }) {
  const any = a.daily.some((d) => d.received || d.out);
  const out = a.daily.reduce((n, d) => n + d.out, 0);
  return (
    <Panel
      title="In and out, day by day"
      sub="The last 30 days · pieces"
      right={
        <>
          <p className="text-sm font-bold tabular-nums">{pcs(out)}</p>
          <p className="text-[11px] text-muted-foreground">out in 30 days</p>
        </>
      }
    >
      <div className="px-3 pb-3 pt-3">
        {any ? (
          <LineChart
            data={a.daily.map((d) => ({ label: d.label, received: d.received, out: d.out }))}
            series={[
              { key: "received", name: "Received", color: IN },
              { key: "out", name: "Out", color: PARTNERS },
            ]}
            height={220}
            labelEvery={5}
          />
        ) : (
          <Empty>No stock has moved here in the last 30 days.</Empty>
        )}
      </div>
    </Panel>
  );
}

// ── Recent activity ──────────────────────────────────────────────────────────

export type ActivityRow = { id: string; label: string; sub: string; time: Date; status?: string };

export function WarehouseActivity({ rows }: { rows: ActivityRow[] }) {
  return (
    <Panel title="Recent activity" sub="Stock moves and transfers here, newest first">
      {rows.length ? (
        <ul className="divide-y divide-border/60">
          {rows.map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-4 py-2.5">
              <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary/70" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">{e.label}</span>
                <span className="block truncate text-[11px] text-muted-foreground">{e.sub} · {timeAgo(e.time)}</span>
              </span>
              {e.status && <StatusBadge status={e.status} className="shrink-0" />}
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Stock moves will show here.</Empty>
      )}
    </Panel>
  );
}
