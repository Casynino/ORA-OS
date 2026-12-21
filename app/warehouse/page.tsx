import { Package, PackagePlus, ClipboardList, Truck, ArrowLeftRight, Undo2, Boxes } from "lucide-react";
import { requireRole } from "@/lib/rbac";
import { prisma } from "@/lib/db";
import { getWarehouseAnalysis } from "@/lib/services/warehouse-analysis";
import { DashboardHero } from "@/components/ui/dashboard-hero";
import { EmptyState } from "@/components/ui/empty-state";
import { ActionPills, type ActionPill } from "@/components/ui/action-pills";
import { AttentionCenter, type AttnItem } from "@/components/admin/attention-center";
import {
  InAndOut, MovesDaily, MovesMonth, Queues, StockOnHand, TodayMoves, WarehouseActivity, type ActivityRow,
} from "@/components/warehouse/home-sections";
import { formatNumber, humanize } from "@/lib/utils";

export const dynamic = "force-dynamic";

const MOVE_LABEL: Record<string, string> = {
  ASSIGNED: "Issued",
  DISTRIBUTED: "Dispatched",
  RESTOCKED: "Back on the shelf",
  INBOUND: "Stock received",
  ADJUSTMENT: "Stock adjusted",
};

const ACTIONS: ActionPill[] = [
  { href: "/warehouse/rep-requests", label: "Rep requests", short: "Reps", icon: ClipboardList, tone: "brand" },
  { href: "/warehouse/orders", label: "Partner orders", short: "Orders", icon: Truck, tone: "violet" },
  { href: "/warehouse/receive", label: "Receive stock", short: "Receive", icon: PackagePlus, tone: "success" },
  { href: "/warehouse/transfers", label: "Transfers", short: "Transfers", icon: ArrowLeftRight, tone: "info" },
  { href: "/warehouse/returns", label: "Returns", short: "Returns", icon: Undo2, tone: "warning" },
  { href: "/warehouse/inventory", label: "Inventory", short: "Inventory", icon: Boxes, tone: "brand" },
];

/**
 * The warehouse home, in the CEO home's arrangement (Nino, 21 Dec 2026): what
 * needs doing, the stock on the shelves, today, the month, the charts and the
 * queues. Stock only, in pieces and cartons: no money anywhere.
 */
export default async function WarehouseOverviewPage() {
  const session = await requireRole("WAREHOUSE");
  const me = await prisma.user.findUnique({
    where: { id: session.id },
    include: { warehouse: true },
  });

  if (!me?.warehouse) {
    return (
      <div className="space-y-6">
        <EmptyState
          icon={Package}
          title="No warehouse assigned"
          description="Your account isn't linked to a warehouse yet. Ask an ORA admin to assign you to one."
        />
      </div>
    );
  }

  const wh = me.warehouse;
  const whName = wh.name;

  const [a, stock, pendingRepRequests, awaitingPickup, toDispatch, incomingTransfers, returnsToInspect, repQueue, orderQueue, movements, transfers] =
    await Promise.all([
      getWarehouseAnalysis(whName),
      prisma.warehouseStock.findMany({
        where: { warehouseId: wh.id },
        include: { product: { select: { name: true, unitsPerCarton: true } } },
      }),
      // Rep requests waiting for review — any warehouse can approve.
      prisma.repStockRequest.count({ where: { status: "PENDING" } }),
      // Packed here, waiting for the rep to collect.
      prisma.repStockRequest.count({ where: { status: "READY", warehouseId: wh.id } }),
      // Only payment-cleared orders ever reach the warehouse.
      prisma.request.count({ where: { warehouseName: whName, status: "APPROVED", paymentStatus: { in: ["PAID", "OUTSTANDING"] } } }),
      prisma.warehouseTransfer.count({ where: { toId: wh.id, status: "IN_TRANSIT" } }),
      prisma.returnRequest.count({ where: { warehouseName: whName, status: "IN_TRANSIT" } }),
      prisma.repStockRequest.findMany({
        where: { OR: [{ status: "PENDING" }, { status: "READY", warehouseId: wh.id }] },
        orderBy: { createdAt: "asc" },
        take: 6,
        select: { id: true, code: true, status: true, createdAt: true, preparedAt: true, rep: { select: { name: true } }, items: { select: { quantity: true } } },
      }),
      prisma.request.findMany({
        where: { warehouseName: whName, status: "APPROVED", paymentStatus: { in: ["PAID", "OUTSTANDING"] } },
        orderBy: { createdAt: "asc" },
        take: 6,
        select: { id: true, code: true, createdAt: true, requester: { select: { name: true } }, items: { select: { quantity: true } } },
      }),
      prisma.stockMovement.findMany({
        where: { warehouseName: whName },
        take: 8,
        orderBy: { createdAt: "desc" },
        include: { product: { select: { name: true } }, createdBy: { select: { name: true } } },
      }),
      prisma.warehouseTransfer.findMany({
        where: { OR: [{ fromId: wh.id }, { toId: wh.id }] },
        orderBy: { createdAt: "desc" },
        take: 6,
        include: { from: { select: { name: true } }, to: { select: { name: true } }, items: { select: { quantity: true } } },
      }),
    ]);

  const out = stock.filter((r) => r.onHand <= 0);
  const low = stock.filter((r) => r.onHand > 0 && r.onHand <= r.minLevel);
  const pl = (n: number, one: string, many: string) => `${formatNumber(n)} ${n === 1 ? one : many}`;

  // ── Needs your attention: one quiet line per thing waiting on the warehouse ──
  const attnItems: AttnItem[] = [];
  if (out.length > 0)
    attnItems.push({ key: "out", category: "overdue", iconKey: "stock", tone: "danger", label: `${pl(out.length, "product", "products")} out of stock`, hint: out.map((r) => r.product.name).join(", "), amount: null, href: "/warehouse/receive" });
  if (pendingRepRequests > 0)
    attnItems.push({ key: "reps", category: "signoff", iconKey: "collect", tone: "warning", label: `${pl(pendingRepRequests, "rep request", "rep requests")} to review`, hint: "approve and pack them for collection", amount: null, href: "/warehouse/rep-requests" });
  if (toDispatch > 0)
    attnItems.push({ key: "orders", category: "signoff", iconKey: "stock", tone: "warning", label: `${pl(toDispatch, "partner order", "partner orders")} to dispatch`, hint: "paid or cleared, ready to go out", amount: null, href: "/warehouse/orders" });
  if (returnsToInspect > 0)
    attnItems.push({ key: "returns", category: "signoff", iconKey: "stock", tone: "warning", label: `${pl(returnsToInspect, "return", "returns")} to inspect`, hint: "check them and put good stock back", amount: null, href: "/warehouse/returns" });
  if (awaitingPickup > 0)
    attnItems.push({ key: "pickup", category: "funds", iconKey: "collect", tone: "info", label: `${pl(awaitingPickup, "rep", "reps")} to collect here`, hint: "packed and waiting for the rep", amount: null, href: "/warehouse/rep-requests" });
  if (incomingTransfers > 0)
    attnItems.push({ key: "transfers", category: "dueSoon", iconKey: "stock", tone: "info", label: `${pl(incomingTransfers, "transfer", "transfers")} on the way in`, hint: "receive them when they arrive", amount: null, href: "/warehouse/transfers" });
  if (low.length > 0)
    attnItems.push({ key: "low", category: "stock", iconKey: "stock", tone: "warning", label: `${pl(low.length, "product", "products")} running low`, hint: low.map((r) => r.product.name).join(", "), amount: null, href: "/warehouse/inventory" });

  const sum = (items: { quantity: number }[]) => items.reduce((n, i) => n + i.quantity, 0);

  const activity: ActivityRow[] = [
    ...transfers.map((t) => ({
      id: t.id,
      label: t.fromId === wh.id ? `Transfer out to ${t.to.name}` : `Transfer in from ${t.from.name}`,
      sub: `${t.code} · ${formatNumber(sum(t.items))} pcs`,
      time: t.createdAt,
      status: t.status,
    })),
    ...movements.map((m) => ({
      id: m.id,
      label: `${MOVE_LABEL[m.type] ?? humanize(m.type)} · ${m.product.name}`,
      sub: `${formatNumber(m.quantity)} pcs · ${m.createdBy.name}`,
      time: m.createdAt,
    })),
  ]
    .sort((x, y) => y.time.getTime() - x.time.getTime())
    .slice(0, 8);

  return (
    <div className="space-y-6">
      {/* ── 1 · Welcome banner (no numbers — they live below) ── */}
      <DashboardHero name={me.name?.split(" ")[0] ?? "Team"} role={`${whName}${me.position ? ` · ${me.position}` : ""}`} picture="purple" />

      {/* ── 2 · Shortcuts ── */}
      <ActionPills items={ACTIONS} />

      {/* ── 3 · Needs your attention ── */}
      <AttentionCenter items={attnItems} />

      {/* ── 4 · Stock on the shelves ── */}
      <StockOnHand
        rows={stock.map((r) => ({ id: r.id, name: r.product.name, onHand: r.onHand, reserved: r.reserved, minLevel: r.minLevel, perCarton: r.product.unitsPerCarton || 24 }))}
      />

      {/* ── 5 · Today ── */}
      <TodayMoves a={a} />

      {/* ── 6 · This month against last ── */}
      <MovesMonth a={a} />

      {/* ── 7 · Twelve months in and out + what moves fastest ── */}
      <InAndOut a={a} />

      {/* ── 8 · Who is waiting on the warehouse ── */}
      <Queues
        reps={repQueue.map((r) => ({ id: r.id, code: r.code, status: r.status, rep: r.rep.name, pieces: sum(r.items), since: r.status === "READY" ? (r.preparedAt ?? r.createdAt) : r.createdAt }))}
        orders={orderQueue.map((o) => ({ id: o.id, code: o.code, partner: o.requester.name, pieces: sum(o.items), since: o.createdAt }))}
      />

      {/* ── 9 · The last 30 days ── */}
      <MovesDaily a={a} />

      {/* ── 10 · Recent activity ── */}
      <WarehouseActivity rows={activity} />
    </div>
  );
}
