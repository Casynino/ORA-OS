import { Landmark, Receipt, ClipboardCheck, BadgeCheck, UserCheck, Users } from "lucide-react";
import { requireRole } from "@/lib/rbac";
import { prisma } from "@/lib/db";
import { getLedger } from "@/lib/services/finance";
import { getOperationalFundBalance } from "@/lib/services/operational-fund";
import { getCollectionsIntelligence } from "@/lib/services/intelligence";
import { getCashSummary } from "@/lib/services/cash";
import { getAdminAnalysis } from "@/lib/services/admin-analysis";
import { AttentionCenter, type AttnItem } from "@/components/admin/attention-center";
import { MoneyAndCredit, SpendAndUnits, TrendAndLeaders } from "@/components/admin/home-sections";
import {
  CashInHand, ChaseLists, CollectedAndBanked, DailyMoney, FinanceMonth, RecentActivity, TodayMoney,
} from "@/components/finance/home-sections";
import { DashboardHero } from "@/components/ui/dashboard-hero";
import { ActionPills } from "@/components/ui/action-pills";
import { formatNumber } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * Finance's home, in the CEO home's arrangement (Nino, 21 Dec 2026): what is
 * waiting, the cash Finance holds, today, the month, then the charts. Only
 * Finance's side: money coming in, money owed, cash to bank, expenses. Account
 * balances, business capital, cost and profit stay on the CEO's home.
 */
export default async function FinanceDashboardPage() {
  const me = await requireRole("FINANCE");

  const [
    analysis,
    collections,
    cash,
    opFund,
    recent,
    pendingSaleGroups,
    pendingColl,
    pendingPayments,
    claimedPayments,
    pendingApplications,
    lastDeposit,
  ] = await Promise.all([
    getAdminAnalysis(),
    getCollectionsIntelligence(),
    getCashSummary(),
    getOperationalFundBalance(),
    getLedger("month", 8),
    prisma.fieldSale.groupBy({
      by: ["type"],
      where: { financeStatus: "PENDING", voided: false },
      _count: { _all: true },
      _sum: { total: true },
    }),
    prisma.fieldPayment.aggregate({
      _count: true,
      _sum: { amount: true },
      where: { financeStatus: "PENDING", sale: { voided: false } },
    }),
    prisma.request.aggregate({
      _count: true,
      _sum: { totalAmount: true },
      where: { status: "APPROVED", paymentType: "IMMEDIATE", paymentStatus: "UNPAID" },
    }),
    prisma.request.count({
      where: { status: "APPROVED", paymentType: "IMMEDIATE", paymentStatus: "UNPAID", paymentClaimedAt: { not: null } },
    }),
    prisma.user.count({ where: { role: "PARTNER", status: "PENDING" } }),
    prisma.cashDeposit.findFirst({ orderBy: { depositDate: "desc" }, select: { total: true, depositDate: true } }),
  ]);

  const cashGroup = pendingSaleGroups.find((g) => g.type === "CASH");
  const creditGroup = pendingSaleGroups.find((g) => g.type === "CREDIT");
  const pendingCash = cashGroup?._count._all ?? 0;
  const pendingCredit = creditGroup?._count._all ?? 0;
  const pendingPay = pendingPayments._count;
  const pendingCollections = pendingColl._count;
  const firstName = me.name?.split(" ")[0] ?? "Finance";
  const pl = (n: number, one: string, many: string) => `${formatNumber(n)} ${n === 1 ? one : many}`;

  // ── Needs your attention: one quiet line per thing waiting on Finance ──
  const attnItems: AttnItem[] = [];
  if (collections.overdueCount > 0)
    attnItems.push({ key: "overdue", category: "overdue", iconKey: "overdue", tone: "danger", label: pl(collections.overdueCount, "overdue account", "overdue accounts"), hint: "call these customers first, the oldest are hardest to collect", amount: collections.overdueTotal || null, href: "/finance/credit" });
  if (pendingCash > 0)
    attnItems.push({ key: "cash", category: "signoff", iconKey: "cash", tone: "warning", label: `${pl(pendingCash, "cash sale", "cash sales")} to confirm`, hint: "rep cash sales to receive and bank", amount: cashGroup?._sum.total ?? null, href: "/finance/sales-approvals" });
  if (pendingCredit > 0)
    attnItems.push({ key: "credit", category: "signoff", iconKey: "credit", tone: "info", label: `${pl(pendingCredit, "credit sale", "credit sales")} to approve`, hint: "they become debts to collect once approved", amount: creditGroup?._sum.total ?? null, href: "/finance/sales-approvals" });
  if (pendingPay > 0)
    attnItems.push({ key: "payments", category: "signoff", iconKey: "collect", tone: "warning", label: `${pl(pendingPay, "customer payment", "customer payments")} to verify`, hint: claimedPayments > 0 ? `${claimedPayments} marked as paid by the partner — check the money arrived` : "partner orders waiting for payment", amount: pendingPayments._sum.totalAmount ?? null, href: "/finance/payments" });
  if (pendingCollections > 0)
    attnItems.push({ key: "collect", category: "signoff", iconKey: "collect", tone: "info", label: `${pl(pendingCollections, "rep collection", "rep collections")} to verify`, hint: "debt repayments the reps collected", amount: pendingColl._sum.amount ?? null, href: "/finance/sales-approvals" });
  if (pendingApplications > 0)
    attnItems.push({ key: "apps", category: "signoff", iconKey: "credit", tone: "info", label: `${pl(pendingApplications, "partner application", "partner applications")} to review`, hint: "new partners waiting to be approved", amount: null, href: "/finance/applications" });
  if (cash.onHand.total > 0)
    attnItems.push({ key: "bank", category: "funds", iconKey: "fund", tone: "warning", label: "Cash to bank", hint: `${pl(cash.onHand.count, "cash payment", "cash payments")} received from reps, not yet deposited`, amount: cash.onHand.total, href: "/finance/cash" });
  if (collections.dueThisWeek > 0)
    attnItems.push({ key: "dueSoon", category: "dueSoon", iconKey: "dueSoon", tone: "warning", label: "Due in the next 7 days", hint: "remind these customers before the date", amount: collections.dueThisWeek, href: "/finance/credit" });

  return (
    <div className="space-y-6">
      {/* ── 1 · Welcome banner (no numbers — they live below) ── */}
      <DashboardHero name={firstName} role="Finance" picture="purple" />

      {/* ── 2 · Shortcuts ── */}
      <ActionPills
        items={[
          { icon: ClipboardCheck, label: "Confirm payment", short: "Payments", tone: "info", href: "/finance/payments", badge: pendingPay },
          { icon: BadgeCheck, label: "Review credit sales", short: "Credit", tone: "warning", href: "/finance/sales-approvals", badge: pendingCredit },
          { icon: Landmark, label: "Record deposit", short: "Deposit", tone: "success", href: "/finance/cash", badge: pendingCollections },
          { icon: Receipt, label: "Operational expense", short: "Expense", tone: "brand", href: "/finance/operational-fund" },
          { icon: UserCheck, label: "Review application", short: "Apply", tone: "violet", href: "/finance/applications", badge: pendingApplications },
          { icon: Users, label: "View customers", short: "Clients", tone: "info", href: "/finance/customers" },
        ]}
      />

      {/* ── 3 · Needs your attention — one quiet box, one line per item ── */}
      <AttentionCenter items={attnItems} />

      {/* ── 4 · The cash Finance is holding ── */}
      <CashInHand
        cash={cash.onHand}
        bankedMonth={analysis.month.banked}
        lastDeposit={lastDeposit ? { total: lastDeposit.total, date: lastDeposit.depositDate } : null}
        fund={opFund.balance}
      />

      {/* ── 5 · Today's money — six small cards ── */}
      <TodayMoney a={analysis} />

      {/* ── 6 · This month against last ── */}
      <FinanceMonth a={analysis} owed={collections.outstandingTotal} overdue={collections.overdueTotal} />

      {/* ── 7 · Sold, collected and banked + collection health ── */}
      <CollectedAndBanked a={analysis} c={collections} />

      {/* ── 8 · Money in and out + credit by how late it is ── */}
      <MoneyAndCredit a={analysis} c={collections} collectedMonth={analysis.month.moneyIn} creditLink={{ label: "Debts", href: "/finance/credit" }} />

      {/* ── 9 · Who to chase ── */}
      <ChaseLists c={collections} />

      {/* ── 10 · The last 30 days ── */}
      <DailyMoney a={analysis} />

      {/* ── 11 · Where money is spent + units this year against last ── */}
      <SpendAndUnits a={analysis} />

      {/* ── 12 · Pads this month: regions, reps, products ── */}
      <TrendAndLeaders a={analysis} trend={false} repsHref={null} />

      {/* ── 13 · Recent financial activity ── */}
      <RecentActivity entries={recent} />
    </div>
  );
}
