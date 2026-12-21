"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => setMounted(true), []);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!mounted || !open) return null;

  return createPortal(
    // Sized to the part of the screen the browser actually shows (dvh), not the
    // whole phone: on iPhone Safari 90vh ran under the address bar and toolbar,
    // hiding the form's title and its save button (Nino, 21 Dec 2026).
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,var(--sat))] sm:p-4">
      <div
        className="absolute inset-0 animate-fade-in bg-foreground/40 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          "relative z-10 flex max-h-[calc(100dvh-1.5rem)] w-full max-w-lg animate-slide-up flex-col overflow-hidden rounded-xl border border-border bg-card shadow-glow sm:max-h-[min(90vh,calc(100dvh-2rem))]",
          className,
        )}
      >
        {/* The title and the close button stay put while the form scrolls,
            so the pop-up can always be closed with one tap. */}
        <div className={cn("flex shrink-0 items-center gap-3", title ? "border-b border-border py-2.5 pl-5 pr-2.5 sm:py-3 sm:pl-6" : "absolute right-2 top-2 z-10")}>
          {title && <h2 className="min-w-0 flex-1 font-display text-lg font-semibold leading-snug tracking-tight">{title}</h2>}
          <button
            type="button"
            onClick={onClose}
            className="grid size-10 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-thin p-5 sm:p-6">
          {description && <p className={cn("mb-5 text-[13px] leading-relaxed text-muted-foreground sm:text-sm", !title && "pr-10")}>{description}</p>}
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
