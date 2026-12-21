import "server-only";
import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { prisma } from "@/lib/db";
import { sendWhatsApp } from "./whatsapp";
import { formatCurrency } from "@/lib/utils";

async function reportSettings() {
  return prisma.reportSettings.findUnique({ where: { id: "singleton" } });
}

/** Notify the CEO of a new operational-fund request. Fire-and-forget & safe. */
export async function notifyFundRequest(requesterName: string | null | undefined, amount: number, items: string[]) {
  try {
    const s = await reportSettings();
    if (s && !s.fundRequestAlerts) return;
    const purpose = items.slice(0, 12).map((i) => `• ${i}`).join("\n");
    await sendWhatsApp(
      `💰 ORA Fund Request\n\n${requesterName || "Finance"} has submitted a fund request.\n\nTotal Amount:\n${formatCurrency(amount)}\n\nPurpose:\n${purpose}\n\nPlease review in ORA OS.`,
    );
  } catch (e) {
    console.error("[notifyFundRequest]", e);
  }
}

/** Notify the CEO that Finance recorded COMPLETED expenses awaiting allocation.
 *  Deliberately says "recorded", not "requested" — the money is already spent. */
export async function notifyExpensesRecorded(
  recorderName: string | null | undefined,
  count: number,
  total: number,
) {
  try {
    const s = await reportSettings();
    // Reuses the fund-request alert toggle — same class of finance→CEO alert.
    if (s && !s.fundRequestAlerts) return;
    await sendWhatsApp(
      `🧾 ORA Expenses Recorded\n\n${recorderName || "Finance"} has recorded ${count} ORA ${count === 1 ? "expense" : "expenses"} totaling ${formatCurrency(total)}.\n\nPlease review and allocate the expenses to a company account in ORA OS.`,
    );
  } catch (e) {
    console.error("[notifyExpensesRecorded]", e);
  }
}

/** Notify the CEO when a rep/finance SELF-extends a credit due date — the first,
 *  no-approval extension. Carries the full credit detail + the new date, so the
 *  boss sees exactly what changed. Sent unconditionally (an important money
 *  event); a second extension goes through approval instead of this alert. */
export async function notifyCreditSelfExtended(p: {
  actorName: string | null | undefined;
  customer: string;
  saleCode: string;
  outstanding: number;
  oldDueDate: Date | null;
  newDueDate: Date;
}) {
  try {
    const oldDue = p.oldDueDate ? p.oldDueDate.toLocaleDateString("en-GB") : "—";
    const newDue = p.newDueDate.toLocaleDateString("en-GB");
    await sendWhatsApp(
      `🕒 Credit Extended\n\n${p.actorName || "A team member"} extended a customer's payment due date (first extension — no approval needed).\n\nCustomer: ${p.customer}\nSale: ${p.saleCode}\nOutstanding: ${formatCurrency(p.outstanding)}\nWas due: ${oldDue}\nNew due date: ${newDue}\n\nA second extension on this sale will need your approval.`,
    );
  } catch (e) {
    console.error("[notifyCreditSelfExtended]", e);
  }
}

/** Notify the CEO that a sales rep submitted their daily field report. */
export async function notifyRepReport(repName: string | null | undefined, location?: string | null) {
  try {
    const s = await reportSettings();
    if (s && !s.repReportAlerts) return;
    await sendWhatsApp(
      `📋 Daily Report Submitted\n${repName || "A sales rep"} has submitted today's field report${location ? ` from ${location}` : ""}.\n\nReview inside ORA OS.`,
    );
  } catch (e) {
    console.error("[notifyRepReport]", e);
  }
}

// ── Payment-confirmed alerts, grouped ───────────────────────────────────────
// Finance often confirms a pile of payments in a minute or two. One WhatsApp per
// payment flooded the owner's phone and hit CallMeBot's "too many requests" limit
// (21 Dec 2026: 14 confirmations in about 2 minutes, the last 2 never arrived).
// So each confirmation is queued, and once Finance has been quiet for QUIET_MS the
// queue goes out as ONE message (a lone payment still gets the usual message).
// The queue lives in SystemEvent (no schema change). A row is deleted as soon as
// its message is delivered; a failed send puts it back, and the next confirmation
// or the 07:00 / 19:00 jobs try again, so nothing is dropped.
type PaymentAlert = {
  customer: string;
  amount: number;
  method: string | null | undefined;
  verifiedBy: string | null | undefined;
};

const QUEUED = "PAY_ALERT_QUEUED";
const SENDING = "PAY_ALERT_SENDING";
const QUIET_MS = 15_000; // send once no new confirmation came for this long…
const MAX_HOLD_MS = 3 * 60_000; // …but never hold the oldest one longer than this
const STUCK_MS = 10 * 60_000; // a send that never finished (function stopped) is tried again after this
const MAX_LINES = 25;

function paymentMessage(list: PaymentAlert[]): string {
  if (list.length === 1) {
    const p = list[0];
    return `✅ Payment Confirmed\n\nCustomer:\n${p.customer}\n\nAmount:\n${formatCurrency(p.amount)}\n\nMethod:\n${p.method || "—"}\n\nVerified by:\n${p.verifiedBy || "Finance"}`;
  }
  const total = list.reduce((s, p) => s + p.amount, 0);
  const lines = list
    .slice(0, MAX_LINES)
    .map((p) => `• ${p.customer} — ${formatCurrency(p.amount)}${p.method ? ` (${p.method})` : ""}`);
  if (list.length > MAX_LINES) lines.push(`• …and ${list.length - MAX_LINES} more`);
  const by = Array.from(new Set(list.map((p) => p.verifiedBy || "Finance"))).join(", ");
  return `✅ ${list.length} Payments Confirmed\n\n${lines.join("\n")}\n\nTotal:\n${formatCurrency(total)}\n\nVerified by:\n${by}`;
}

/** Notify the CEO that Finance verified a payment (cash / bank / mobile / credit).
 *  Queued and sent a few seconds later, grouped with any others confirmed meanwhile. */
export async function notifyPaymentConfirmed(opts: PaymentAlert) {
  try {
    const s = await reportSettings();
    if (s && !s.paymentConfirmAlerts) return;
    const row = await prisma.systemEvent
      .create({ data: { kind: QUEUED, message: "PAYMENT_CONFIRMED", detail: JSON.stringify(opts) }, select: { id: true } })
      .catch((e) => {
        console.error("[notifyPaymentConfirmed] queue", e);
        return null;
      });
    if (!row) {
      // Could not queue it (database hiccup): send this one on its own rather than lose it.
      await sendWhatsApp(paymentMessage([opts]));
      return;
    }
    // After the response, so Finance's click never waits for WhatsApp.
    const later = () => flushPaymentAlerts({ waitFor: row.id });
    try {
      after(later);
    } catch {
      void later(); // outside a request (script / test)
    }
  } catch (e) {
    console.error("[notifyPaymentConfirmed]", e);
  }
}

/** Send the queued payment alerts as one WhatsApp. With `waitFor`, first wait for
 *  Finance to go quiet, and only send if that row is still the newest one waiting (a
 *  newer confirmation's own flush will carry it). Without it (the daily jobs), send
 *  whatever is waiting now. Never throws. */
export async function flushPaymentAlerts(opts: { waitFor?: string } = {}): Promise<void> {
  try {
    if (opts.waitFor) {
      await new Promise((r) => setTimeout(r, QUIET_MS));
      const [newest, oldest] = await Promise.all([
        prisma.systemEvent.findFirst({ where: { kind: QUEUED }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true } }),
        prisma.systemEvent.findFirst({ where: { kind: QUEUED }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
      ]);
      if (!newest) return; // another flush already sent them
      const heldTooLong = !!oldest && Date.now() - oldest.createdAt.getTime() > MAX_HOLD_MS;
      if (newest.id !== opts.waitFor && !heldTooLong) return;
    }

    // A send that started long ago and never finished goes back in the queue. The
    // claim token (message) is matched too, so a fresh claim is never undone.
    const sending = await prisma.systemEvent.findMany({ where: { kind: SENDING }, select: { id: true, message: true } });
    const stuck = sending.filter((r) => Date.now() - Number(r.message.split(":")[1] ?? 0) > STUCK_MS);
    if (stuck.length > 0) {
      await prisma.systemEvent.updateMany({
        where: { kind: SENDING, OR: stuck.map((r) => ({ id: r.id, message: r.message })) },
        data: { kind: QUEUED, message: "PAYMENT_CONFIRMED" },
      });
    }

    // Claim everything waiting in one statement, so two flushes never send the same payment.
    const token = `sending:${Date.now()}:${randomUUID()}`;
    const claimed = await prisma.systemEvent.updateMany({ where: { kind: QUEUED }, data: { kind: SENDING, message: token } });
    if (claimed.count === 0) return;
    const rows = await prisma.systemEvent.findMany({
      where: { kind: SENDING, message: token },
      orderBy: { createdAt: "asc" },
      select: { detail: true },
    });
    const alerts = rows.flatMap((r) => {
      try {
        return [JSON.parse(r.detail ?? "") as PaymentAlert];
      } catch {
        return [];
      }
    });

    const res = alerts.length > 0 ? await sendWhatsApp(paymentMessage(alerts)) : { ok: true, skipped: false };
    if (res.ok || res.skipped) {
      // Delivered (or WhatsApp is switched off): the queue keeps nothing.
      await prisma.systemEvent.deleteMany({ where: { kind: SENDING, message: token } });
    } else {
      // Not delivered: back in the queue for the next try.
      await prisma.systemEvent.updateMany({
        where: { kind: SENDING, message: token },
        data: { kind: QUEUED, message: "PAYMENT_CONFIRMED" },
      });
    }
  } catch (e) {
    console.error("[flushPaymentAlerts]", e);
  }
}
