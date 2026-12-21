import Link from "next/link";
import { Wallet, Users } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/rbac";
import { getCommandCenter } from "@/lib/services/command-center";
import { getFinanceOverview } from "@/lib/services/finance";
import { getOperationalFund } from "@/lib/services/operational-fund";
import {
  getCollectionsIntelligence,
  getCustomerIntelligence,
} from "@/lib/services/intelligence";
import { getAdminAnalysis } from "@/lib/services/admin-analysis";
import { EXEC_ACTIONS, OperationsStatus, ProductPerformance } from "@/components/admin/ceo-overview";
import { AttentionCenter, type AttnItem } from "@/components/admin/attention-center";
import { ActionPills } from "@/components/ui/action-pills";
import { HumanActivityFeed, CustomerIntelligencePanel } from "@/components/admin/command-sections";
import {
  AccountsCard, TodayBusiness, MonthAgainst, ShapeOfBusiness, MoneyAndCredit, SpendAndUnits,
  InventoryCard, TrendAndLeaders,
} from "@/components/admin/home-sections";
import { PeriodStrip } from "@/components/admin/home-charts";
import { AddExpenseButton, IssueFundsButton, AddCapitalButton } from "@/components/admin/finance-forms";
import { getSelectableAccounts } from "@/lib/services/accounts";
import { getSelectableCategories } from "@/lib/services/categories";
import { getPendingExpenseClaimStats } from "@/lib/services/expense-claims";
import { DashboardHero } from "@/components/ui/dashboard-hero";
import { formatCurrency, timeAgo } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminCommandCenter() {
  const me = await requireRole("ADMIN");

  const [d, fin, collections, customers, analysis, opFund, accounts, categories, fundCategories, expenseClaimStats, pettyPendingAgg, pendingSaleGroups, pendingCollAgg, lastPaidPayroll, meUser] =
    await Promise.all([
      getCommandCenter(),
      getFinanceOverview("month"),
      getCollectionsIntelligence(),
      getCustomerIntelligence(),
      getAdminAnalysis(),
      getOperationalFund(),
      getSelectableAccounts(),
      getSelectableCategories(),
      // Issuing funds uses the Operational-Fund list, not the full expense list.
      getSelectableCategories("operational"),
      // Finance-recorded completed expenses awaiting CEO review + allocation.
      getPendingExpenseClaimStats(),
      prisma.pettyCashRequest.aggregate({ _count: true, _sum: { amount: true }, where: { status: "PENDING" } }),
      // Rep-recorded money awaiting finance/CEO sign-off (not yet company money).
      prisma.fieldSale.groupBy({ by: ["type"], where: { financeStatus: "PENDING", voided: false }, _count: { _all: true }, _sum: { total: true } }),
      prisma.fieldPayment.aggregate({ _count: true, _sum: { amount: true }, where: { financeStatus: "PENDING", sale: { voided: false } } }),
      prisma.payrollRun.findFirst({
        where: { status: "PAID" },
        orderBy: { paidAt: "desc" },
        include: { items: { select: { net: true } } },
      }),
      prisma.user.findUnique({ where: { id: me.id }, select: { name: true, preferredName: true } }),
    ]);

  // Finance sign-off pipeline the CEO can see (and act on at /admin/sales-approvals).
  const cashGroup = pendingSaleGroups.find((g) => g.type === "CASH");
  const creditGroup = pendingSaleGroups.find((g) => g.type === "CREDIT");
  const pettyPending = pettyPendingAgg._count;
  const approvalCounts = {
    cashSales: { count: cashGroup?._count._all ?? 0, amount: cashGroup?._sum.total ?? 0 },
    creditSales: { count: creditGroup?._count._all ?? 0, amount: creditGroup?._sum.total ?? 0 },
    collections: { count: pendingCollAgg._count, amount: pendingCollAgg._sum.amount ?? 0 },
    fundRequests: { count: pettyPending, amount: pettyPendingAgg._sum.amount ?? 0 },
  };

  const firstName = meUser?.preferredName || (meUser?.name ?? "there").split(" ")[0];


  // ── "Needs your attention" — one bounded command center merging the CEO's
  //    credit/stock alerts with the finance sign-off pipeline. Priority order:
  //    overdue money → sign-offs → fund requests → due-soon → low stock. It scrolls
  //    internally, so a busy queue never pushes the rest of the dashboard down. ──
  const o = d.operations;
  const attnItems: AttnItem[] = [];
  if (collections.overdueCount > 0)
    attnItems.push({ key: "overdue", category: "overdue", iconKey: "overdue", tone: "danger", label: `${collections.overdueCount} overdue credit ${collections.overdueCount === 1 ? "account" : "accounts"}`, hint: "chase these before they age further", amount: collections.overdueTotal || null, href: "/admin/credit" });
  if (approvalCounts.cashSales.count > 0)
    attnItems.push({ key: "cash", category: "signoff", iconKey: "cash", tone: "warning", label: `${approvalCounts.cashSales.count} cash ${approvalCounts.cashSales.count === 1 ? "sale" : "sales"} to confirm`, hint: "rep money awaiting your verification", amount: approvalCounts.cashSales.amount, href: "/admin/sales-approvals" });
  if (approvalCounts.creditSales.count > 0)
    attnItems.push({ key: "credit", category: "signoff", iconKey: "credit", tone: "info", label: `${approvalCounts.creditSales.count} credit ${approvalCounts.creditSales.count === 1 ? "sale" : "sales"} to approve`, hint: "become receivables once you approve the terms", amount: approvalCounts.creditSales.amount, href: "/admin/sales-approvals" });
  if (approvalCounts.collections.count > 0)
    attnItems.push({ key: "collect", category: "signoff", iconKey: "collect", tone: "info", label: `${approvalCounts.collections.count} ${approvalCounts.collections.count === 1 ? "collection" : "collections"} to verify`, hint: "rep-collected repayments awaiting sign-off", amount: approvalCounts.collections.amount, href: "/admin/sales-approvals" });
  if (approvalCounts.fundRequests.count > 0)
    attnItems.push({ key: "fund", category: "funds", iconKey: "fund", tone: "warning", label: `${approvalCounts.fundRequests.count} operational fund ${approvalCounts.fundRequests.count === 1 ? "request" : "requests"}`, hint: "Finance is waiting on your approval", amount: approvalCounts.fundRequests.amount, href: "/admin/finance/operational-fund" });
  if (expenseClaimStats.count > 0)
    attnItems.push({ key: "expenses", category: "signoff", iconKey: "collect", tone: "warning", label: `${expenseClaimStats.count} recorded ${expenseClaimStats.count === 1 ? "expense" : "expenses"} to review`, hint: "Finance recorded completed expenses — review receipts & allocate an account", amount: expenseClaimStats.total, href: "/admin/finance/operational-fund" });
  if (collections.dueSoon.length > 0)
    attnItems.push({ key: "dueSoon", category: "dueSoon", iconKey: "dueSoon", tone: "warning", label: `${collections.dueSoon.length} ${collections.dueSoon.length === 1 ? "customer" : "customers"} approaching payment`, hint: "payment dates coming up — plan the follow-ups", amount: null, href: "/admin/credit" });
  if (d.network.lowStock > 0)
    attnItems.push({ key: "stock", category: "stock", iconKey: "stock", tone: "warning", label: `${d.network.lowStock} ${d.network.lowStock === 1 ? "product" : "products"} low on stock`, hint: "reorder before it runs out", amount: null, href: "/admin/inventory" });

  const latestPayrollTotal = lastPaidPayroll?.items.reduce((s, i) => s + i.net, 0) ?? 0;

  const todayLabel = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Dar_es_Salaam" });
  const strip = (p: typeof analysis.today) => ({
    revenue: p.revenue, cashRevenue: p.cashRevenue, creditRevenue: p.creditRevenue, grossProfit: p.grossProfit, units: p.units,
    opex: p.opex, netProfit: p.netProfit,
  });

  return (
    <div className="space-y-6">
      {/* ── 1 · Welcome banner (no numbers — they live below) ── */}
      <DashboardHero
        name={firstName}
        role="Director (MD)"
        picture="pink"
      />

      {/* ── 2 · Shortcuts, on a computer only (Nino, 21 Dec 2026): a phone goes
           straight to what needs attention; everything here is also in the menu. */}
      <div className="hidden lg:block">
        <ActionPills
          leadTiles={3}
          lead={
            <>
              <AddExpenseButton accounts={accounts} categories={categories} label="Record expense" short="Expense" look="action" />
              <IssueFundsButton accounts={accounts} categories={fundCategories} label="Issue funds" short="Funds" look="action" />
              <AddCapitalButton accounts={accounts} label="Add capital" short="Capital" look="action" />
            </>
          }
          items={EXEC_ACTIONS}
        />
      </div>

      {/* ── 3 · Needs your attention — one quiet box, one line per item ── */}
      <AttentionCenter items={attnItems} />

      {/* ── 4 · The money: what is available and where it sits ── */}
      <AccountsCard total={fin.position.businessCapital} accounts={accounts} />

      {/* ── 5 · Today's business — six small cards ── */}
      <TodayBusiness a={analysis} />

      {/* ── 6 · The running total: today, this week or this month ── */}
      <PeriodStrip
        periods={[
          { key: "today", tab: "Today", heading: "Today", when: todayLabel, ...strip(analysis.today) },
          { key: "week", tab: "This week", heading: "This week", when: analysis.week.label, ...strip(analysis.week) },
          { key: "month", tab: "This month", heading: `This month · ${analysis.month.label}`, when: "From the 1st to today", ...strip(analysis.month) },
        ]}
      />

      {/* ── 7 · The shape of the business: the month against the last, and why ── */}
      <MonthAgainst a={analysis} owed={collections.outstandingTotal} overdue={collections.overdueTotal} />
      <ShapeOfBusiness a={analysis} owed={collections.outstandingTotal} overdue={collections.overdueTotal} />
      <MoneyAndCredit a={analysis} c={collections} collectedMonth={d.finance.collectionsMonth} />
      <SpendAndUnits a={analysis} />

      {/* ── 8 · Inventory · where every unit is ── */}
      <InventoryCard value={fin.position.stockValue} sellingValue={fin.position.stockPotentialRevenue} inv={d.inventory} soldThisMonth={analysis.month.units} />

      {/* ── 9 · Trend + who carries the month (region, reps, products) ── */}
      <TrendAndLeaders a={analysis} />

      {/* ── 10 · Product performance (visual — best / slow / low / returned / requested) ── */}
      <ProductPerformance
        best={d.productPerformance.best}
        slow={d.productPerformance.slow}
        low={d.productPerformance.low}
        returned={d.productPerformance.returned}
        requested={d.productPerformance.requested}
      />

      {/* ── 11 · Customer intelligence (who ORA sells to — types + top customers) ── */}
      <CustomerIntelligencePanel cust={customers} />

      {/* ── 12 · Operations · at a glance (the pipeline the CEO oversees) ── */}
      <OperationsStatus ops={o} />

      {/* ── 13 · Financial activity + oversight ── */}
      <section>
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Financial activity</p>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <HumanActivityFeed
            rows={d.financialActivity}
            title="Recent money movements"
            empty="Confirmed sales, deposits, expenses and fund events will stream here."
          />
          <div className="space-y-4">
            <Link href="/admin/finance/operational-fund" className="glass-card block rounded-2xl p-5 transition-colors hover:border-primary/30">
              <h3 className="flex items-center gap-2 font-display font-semibold"><Wallet className="size-4" /> Operational Fund</h3>
              <p className="mt-2 stat-num font-display font-bold">{formatCurrency(opFund.balance)}</p>
              <p className="text-xs text-muted-foreground">{formatCurrency(opFund.funded)} allocated · {formatCurrency(opFund.spent)} spent</p>
            </Link>
            <Link href="/admin/finance/payroll" className="glass-card block rounded-2xl p-5 transition-colors hover:border-primary/30">
              <h3 className="flex items-center gap-2 font-display font-semibold"><Users className="size-4" /> Latest payroll</h3>
              {lastPaidPayroll ? (
                <>
                  <p className="mt-2 stat-num font-display font-bold">{formatCurrency(latestPayrollTotal)}</p>
                  <p className="text-xs text-muted-foreground">
                    {lastPaidPayroll.month}/{lastPaidPayroll.year} · {lastPaidPayroll.items.length} paid{lastPaidPayroll.paidAt ? ` · ${timeAgo(lastPaidPayroll.paidAt)}` : ""}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">No payroll processed yet.</p>
              )}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
