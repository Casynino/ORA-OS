import Link from "next/link";
import { ChevronRight, CircleCheck } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";

// The CEO's "Needs your attention", the ZELab way (Nino, 21 Dec 2026): one quiet
// box, one line per item — a dot for urgency, the words, the amount, an arrow —
// and nothing on top of it (no heading, pills, icon tiles or second line). Three
// rows show; the rest scroll inside the box, so a busy day never pushes the
// dashboard down. The reason for an item is its tooltip.

export type AttnCategory = "overdue" | "dueSoon" | "signoff" | "funds" | "stock";
export type AttnTone = "danger" | "warning" | "info";

export type AttnItem = {
  key: string;
  category: AttnCategory;
  iconKey: "overdue" | "dueSoon" | "stock" | "cash" | "credit" | "collect" | "fund";
  tone: AttnTone;
  label: string;
  hint: string;
  amount?: number | null;
  href: string;
};

// Priority order: overdue money → sign-offs → fund requests → due soon → low stock.
const PRIORITY: Record<AttnCategory, number> = { overdue: 0, signoff: 1, funds: 2, dueSoon: 3, stock: 4 };
const DOT: Record<AttnTone, string> = { danger: "bg-destructive", warning: "bg-warning", info: "bg-warning" };
const ROWS = 3;
const ROW_PX = 44;

export function AttentionCenter({ items }: { items: AttnItem[] }) {
  if (items.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-border/70 bg-card/40 px-3.5 py-2.5 text-[13px] text-muted-foreground">
        <CircleCheck className="size-3.5 shrink-0 text-success" /> All clear. Nothing is waiting on you.
      </div>
    );
  }
  const rows = [...items].sort((a, b) => PRIORITY[a.category] - PRIORITY[b.category]);
  return (
    <section aria-label="Needs your attention" className="overflow-hidden rounded-xl border border-border/70 bg-card/40 backdrop-blur-sm">
      <h2 className="sr-only">Needs your attention</h2>
      <div className="overflow-y-auto" style={{ maxHeight: ROWS * ROW_PX }}>
        <ul className="divide-y divide-border/60">
          {rows.map((i) => (
            <li key={i.key}>
              <Link
                href={i.href}
                title={i.hint}
                className="flex h-11 items-center gap-2.5 px-3.5 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/50"
              >
                <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", DOT[i.tone])} />
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{i.label}</span>
                {i.amount != null && <span className="shrink-0 text-[13px] font-semibold tabular-nums">{formatCurrency(i.amount)}</span>}
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
      {rows.length > ROWS && (
        <div className="border-t border-border/60 py-1.5 text-center text-[11px] text-muted-foreground">scroll for {rows.length - ROWS} more</div>
      )}
    </section>
  );
}
