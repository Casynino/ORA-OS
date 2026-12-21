import { ShoppingCart, PlusCircle, UserPlus, Contact, Package, Receipt, MapPin } from "lucide-react";
import { requireRole } from "@/lib/rbac";
import { getRepOverview } from "@/lib/services/field";
import { getRepAnalysis } from "@/lib/services/rep-analysis";
import { DashboardHero } from "@/components/ui/dashboard-hero";
import { ActionPills, type ActionPill } from "@/components/ui/action-pills";
import { AttentionCenter, type AttnItem } from "@/components/admin/attention-center";
import {
  CollectLists, CreditToCollect, MySales, RecentSales, RepDaily, RepMonth, StockAndProducts, Targets, TodaySales,
  type TargetRow,
} from "@/components/rep/home-sections";
import { formatNumber } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** Large, always-visible quick actions — the rep's daily workflow. */
const ACTIONS: ActionPill[] = [
  { href: "/rep/sell", label: "Record sale", short: "Sale", icon: ShoppingCart, tone: "brand" },
  { href: "/rep/stock/request", label: "Request stock", short: "Request", icon: PlusCircle, tone: "violet" },
  { href: "/rep/customers/new", label: "Register customer", short: "Register", icon: UserPlus, tone: "success" },
  { href: "/rep/customers", label: "My customers", short: "Customers", icon: Contact, tone: "info" },
  { href: "/rep/stock", label: "My stock", short: "Stock", icon: Package, tone: "warning" },
  { href: "/rep/collections", label: "Record payment", short: "Payment", icon: Receipt, tone: "success" },
  { href: "/rep/reports", label: "Daily report", short: "Report", icon: MapPin, tone: "brand" },
];

/**
 * The sales rep's home, in the CEO home's arrangement (Nino, 21 Dec 2026): what
 * needs doing, the credit to collect, today, the month, the charts and the
 * stock they carry. Only the rep's own work: no company totals, no other reps,
 * no warehouse quantities, no cost or profit.
 */
export default async function RepOverviewPage() {
  const me = await requireRole("SALES_REP");
  const [d, a] = await Promise.all([getRepOverview(me.id), getRepAnalysis(me.id)]);
  const t = d.target;

  const targets: TargetRow[] = t
    ? [
        { label: "Sales", done: d.salesMonth, goal: t.salesTarget, money: true },
        { label: "Units", done: d.unitsMonth, goal: t.unitsTarget, money: false },
        { label: "Cash collected", done: d.cashCollectedMonth, goal: t.cashTarget, money: true },
        { label: "Credit recovered", done: d.creditCollectedMonth, goal: t.creditRecoveryTarget, money: true },
      ].filter((x) => x.goal > 0)
    : [];
  const salesTargetPct = t && t.salesTarget > 0 ? (d.salesMonth / t.salesTarget) * 100 : null;

  const pl = (n: number, one: string, many: string) => `${formatNumber(n)} ${n === 1 ? one : many}`;
  const low = a.stock.filter((s) => s.low);
  const o = a.owed;

  // ── Needs your attention: one quiet line per thing waiting on the rep ──
  const attnItems: AttnItem[] = [];
  if (o.overdueCount > 0)
    attnItems.push({ key: "overdue", category: "overdue", iconKey: "overdue", tone: "danger", label: pl(o.overdueCount, "late credit sale", "late credit sales"), hint: "visit these customers first, the oldest are hardest to collect", amount: o.overdueTotal, href: "/rep/collections" });
  if (a.waiting.count > 0)
    attnItems.push({ key: "waiting", category: "signoff", iconKey: "cash", tone: "info", label: `${pl(a.waiting.count, "sale", "sales")} waiting for Finance`, hint: "Finance has not confirmed these yet; hand over the cash if you hold it", amount: a.waiting.amount, href: "/rep/sales" });
  if (d.pendingStockRequests > 0)
    attnItems.push({ key: "requests", category: "funds", iconKey: "stock", tone: "info", label: `${pl(d.pendingStockRequests, "stock request", "stock requests")} waiting`, hint: "the warehouse has not issued these yet", amount: null, href: "/rep/stock/requests" });
  if (o.dueThisWeek > 0)
    attnItems.push({ key: "dueSoon", category: "dueSoon", iconKey: "dueSoon", tone: "warning", label: "Due in the next 7 days", hint: "remind these customers before the date", amount: o.dueThisWeek, href: "/rep/collections" });
  if (low.length > 0)
    attnItems.push({ key: "stock", category: "stock", iconKey: "stock", tone: "warning", label: `${pl(low.length, "product", "products")} running low`, hint: `less than a carton left: ${low.map((s) => s.name).join(", ")}`, amount: null, href: "/rep/stock/request" });

  const firstName = me.name?.split(" ")[0] ?? "Rep";

  return (
    <div className="space-y-6">
      {/* ── 1 · Welcome banner (no numbers — they live below) ── */}
      <DashboardHero name={firstName} role="Sales Rep" picture="blue" />

      {/* ── 2 · Shortcuts ── */}
      <ActionPills items={ACTIONS} />

      {/* ── 3 · Needs your attention — one quiet box, one line per item ── */}
      <AttentionCenter items={attnItems} />

      {/* ── 4 · The money to collect ── */}
      <CreditToCollect a={a} />

      {/* ── 5 · Today — six small cards ── */}
      <TodaySales a={a} stockInHand={d.stockInHand} samplesInHand={d.samplesInHand} />

      {/* ── 6 · This month against last ── */}
      <RepMonth a={a} customersTotal={d.customersCount} />

      {/* ── 7 · Targets ── */}
      <Targets rows={targets} />

      {/* ── 8 · Twelve months + my month in numbers ── */}
      <MySales a={a} customersTotal={d.customersCount} salesTargetPct={salesTargetPct} />

      {/* ── 9 · Who to collect from ── */}
      <CollectLists a={a} />

      {/* ── 10 · The last 30 days ── */}
      <RepDaily a={a} />

      {/* ── 11 · My stock + my best products ── */}
      <StockAndProducts a={a} />

      {/* ── 12 · My recent sales ── */}
      <RecentSales sales={d.recentSales} />
    </div>
  );
}
