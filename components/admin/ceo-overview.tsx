import type { ActionPill } from "@/components/ui/action-pills";
import Link from "next/link";
import Image from "next/image";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight, Star, PackageX, TrendingDown, ShoppingCart, RotateCcw,
  FileBarChart, Users, ShieldAlert, Package, ScrollText,
  UserPlus, ClipboardList, BadgeCheck, Receipt, PackagePlus, Truck, Undo2, ArrowLeftRight,
} from "lucide-react";
import type { CustomerIntelligence } from "@/lib/services/intelligence";
import { productMeta } from "@/lib/product-meta";
import { cn, formatNumber } from "@/lib/utils";

function SectionLabel({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{children}</p>
      {action}
    </div>
  );
}

// The "Needs your attention" command center now lives in its own client
// component — components/admin/attention-center.tsx (filter + scroll + animation).

// ── 3b · Executive shortcuts — the pages a CEO acts from, drawn by <ActionPills> under the banner
//        (the money actions — record expense / issue funds / add capital — are the live dialog
//        triggers that lead the same row). ─────────────────────────────────────────────────────

export const EXEC_ACTIONS: ActionPill[] = [
  { icon: ClipboardList, label: "Approve orders", short: "Orders", tone: "info", href: "/admin/requests" },
  { icon: PackagePlus, label: "Receive stock", short: "Stock", tone: "brand", href: "/admin/imports" },
  { icon: Package, label: "Inventory", tone: "violet", href: "/admin/inventory" },
  { icon: FileBarChart, label: "Profit & Loss", short: "Profit", tone: "success", href: "/admin/finance/profit" },
  { icon: Users, label: "Customers", tone: "info", href: "/admin/customers" },
  { icon: ShieldAlert, label: "Credit risk", short: "Credit", tone: "signal", href: "/admin/credit" },
  { icon: ScrollText, label: "General Ledger", short: "Ledger", tone: "warning", href: "/admin/finance/ledger" },
];

// ── 3c · Operations at a glance — the pipeline the CEO oversees ──────────────

export type OpsCounts = {
  pendingApplications: number; pendingApprovals: number; pendingRepRequests: number;
  pendingPayments: number; readyForFulfillment: number; inTransitOrders: number;
  pendingReturns: number; transfersInProgress: number;
};

export function OperationsStatus({ ops }: { ops: OpsCounts }) {
  const tiles: { icon: LucideIcon; label: string; value: number; href: string }[] = [
    { icon: UserPlus, label: "Applications", value: ops.pendingApplications, href: "/admin/users" },
    { icon: ClipboardList, label: "Order approvals", value: ops.pendingApprovals, href: "/admin/requests" },
    { icon: BadgeCheck, label: "Rep stock requests", value: ops.pendingRepRequests, href: "/admin/reps" },
    { icon: Receipt, label: "Payments to confirm", value: ops.pendingPayments, href: "/admin/requests" },
    { icon: PackagePlus, label: "Ready to fulfil", value: ops.readyForFulfillment, href: "/admin/requests" },
    { icon: Truck, label: "In transit", value: ops.inTransitOrders, href: "/admin/requests" },
    { icon: Undo2, label: "Pending returns", value: ops.pendingReturns, href: "/admin/returns" },
    { icon: ArrowLeftRight, label: "Transfers active", value: ops.transfersInProgress, href: "/admin/transfers" },
  ];
  return (
    <section>
      <SectionLabel>Operations · at a glance</SectionLabel>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {tiles.map((t) => {
          const active = t.value > 0;
          return (
            <Link
              key={t.label}
              href={t.href}
              className={cn(
                "rounded-2xl border p-4 transition-colors",
                active ? "border-warning/30 bg-warning/5 hover:bg-warning/10" : "border-border bg-card hover:bg-muted/40",
              )}
            >
              <div className="flex items-center justify-between">
                <t.icon className={cn("size-4", active ? "text-warning" : "text-muted-foreground")} />
                <span className="font-display text-2xl font-bold">{formatNumber(t.value)}</span>
              </div>
              <p className="mt-1 truncate text-xs text-muted-foreground">{t.label}</p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

// ── 6b · Customer summary strip (compact; full analytics one click away) ─────

export function CustomerSummaryStrip({ cust }: { cust: CustomerIntelligence }) {
  const cells = [
    { label: "Total", value: cust.total },
    { label: "Active", value: cust.activeThisMonth },
    { label: "On credit", value: cust.creditCustomers },
    { label: "Cash only", value: cust.cashCustomers },
    { label: "New", value: cust.newThisMonth },
    { label: "Partners", value: cust.partners },
  ];
  return (
    <section>
      <SectionLabel action={<Link href="/admin/customers" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">Customer analytics <ArrowRight className="size-3.5" /></Link>}>
        Customers · who ORA sells to
      </SectionLabel>
      <div className="grid grid-cols-3 gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft sm:grid-cols-6">
        {cells.map((c) => (
          <div key={c.label} className="text-center sm:text-left">
            <p className="font-display text-2xl font-bold tracking-tight">{formatNumber(c.value)}</p>
            <p className="truncate text-xs text-muted-foreground">{c.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

// ── 7 · Product performance — visual product intelligence ────────────────────

type Perf = { name: string; sku: string; qty: number; caption: string } | null | undefined;

export function ProductPerformance({
  best, slow, low, returned, requested,
}: {
  best: Perf; slow: Perf; low: Perf; returned: Perf; requested: Perf;
}) {
  const items: { icon: LucideIcon; accent: string; title: string; p: Perf }[] = [
    { icon: Star, accent: "text-success", title: "Best seller", p: best },
    { icon: TrendingDown, accent: "text-muted-foreground", title: "Slow mover", p: slow },
    { icon: PackageX, accent: "text-warning", title: "Lowest stock", p: low },
    { icon: RotateCcw, accent: "text-info", title: "Most returned", p: returned },
    { icon: ShoppingCart, accent: "text-primary", title: "Most requested", p: requested },
  ];
  return (
    <section>
      <SectionLabel action={<Link href="/admin/products" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">All products <ArrowRight className="size-3.5" /></Link>}>
        Product performance
      </SectionLabel>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {items.map((it) => (
          <div key={it.title} className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
            <div className="relative aspect-[4/3] bg-muted">
              {it.p && <Image src={productMeta(it.p.sku).image} alt={it.p.name} fill sizes="220px" className="object-cover" />}
              <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur">
                <it.icon className={cn("size-3", it.accent)} /> {it.title}
              </span>
            </div>
            <div className="p-3">
              <p className="truncate text-sm font-medium">{it.p?.name ?? "—"}</p>
              <p className="truncate text-xs text-muted-foreground">{it.p ? `${formatNumber(it.p.qty)} ${it.p.caption}` : "no data"}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
