"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Smartphone, X } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { LoginForm } from "@/components/auth/login-form";
import { InstallButton, InstallPrompt } from "@/components/app/install-app";
import { formatNumber } from "@/lib/utils";
import { NINO_PORTFOLIO_URL } from "@/lib/creator.mjs";

// Real ORA outreach photos, cross-fading slowly behind the brand overlay.
const SLIDES = [
  { src: "/ora/gallery/g2.jpg", alt: "An ORA ambassador speaking to schoolgirls" },
  { src: "/ora/event/e05.jpg", alt: "An ORA outreach event in Tanzania" },
  { src: "/ora/gallery/g3.jpg", alt: "Girls and pads at an ORA event" },
];

/**
 * The sign-in screen: a full-screen scene (real photos, the ORA mark, one line and a big
 * "Log in" button). Pressing it opens the sign-in as a pop-up — a sheet from the bottom on a
 * phone, a centred card on a bigger screen — while the scene stays visible, softly blurred,
 * behind it. The form itself (and the sign-in action) is the same `LoginForm` as before.
 */
export function LoginScreen({
  pads,
  communities,
  autoOpen = false,
}: {
  pads: number;
  communities: number;
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(autoOpen);
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <main data-login-scene className="relative flex min-h-scene flex-col bg-[#0b0014] text-white">
      {/* ── The scene ───────────────────────────────────────── */}
      <div aria-hidden className="absolute inset-0 overflow-hidden">
        {SLIDES.map((s, i) => (
          <div key={s.src} className="login-slide absolute inset-0 opacity-0" style={{ animationDelay: `${i * 6}s` }}>
            <Image src={s.src} alt="" fill priority={i === 0} sizes="100vw" className="object-cover" />
          </div>
        ))}
        {/* A dark plum base so the text always reads (no colour blobs) */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#0b0014]/80 via-[#0b0014]/50 to-[#0b0014]/95" />
      </div>

      {/* ── Content ─────────────────────────────────────────── */}
      <div className="relative z-10 flex flex-1 flex-col items-center px-6 pb-[max(1.25rem,var(--sab))] pt-[calc(var(--sat)+1rem)] text-center">
        {/* No browser bar in the home-screen app, so there is always a way back. */}
        <Link
          href="/"
          className="group mr-auto inline-flex h-10 items-center gap-2 text-[14px] text-white/75 transition-colors hover:text-white"
        >
          <ArrowLeft className="size-4 transition-transform duration-150 group-hover:-translate-x-0.5" strokeWidth={1.5} />
          Back to site
        </Link>
        <Link href="/" aria-label="ORA-Pads home" className="mt-3 sm:mt-6">
          <Logo mark="light" priority className="h-28 sm:h-36 [@media(max-height:560px)]:h-16 [@media(max-height:560px)]:sm:h-16" />
        </Link>
        <span className="mt-4 text-[13px] text-white/65 [@media(max-height:480px)]:hidden">
          The ORA Movement · Tanzania
        </span>

        <div className="min-h-6 flex-1" />

        <div className="w-full max-w-md pb-2">
          <h1 className="text-balance font-display text-[2rem] font-semibold leading-[1.1] tracking-[-0.02em] sm:text-4xl [@media(max-height:480px)]:text-2xl">
            Put a pad in <span className="text-[hsl(322_100%_72%)]">every girl&apos;s hand.</span>
          </h1>
          <p className="mt-3 text-[15px] text-white/80 [@media(max-height:480px)]:hidden">Orders, stock, sales and credit in one place.</p>

          <button
            ref={trigger}
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            className="mx-auto mt-7 [@media(max-height:480px)]:mt-3 inline-flex h-14 items-center justify-center gap-2 rounded-full bg-primary px-10 text-base font-medium text-white transition-[background-color,transform] duration-150 hover:bg-primary/90 active:scale-[0.97]"
          >
            Log in <ArrowRight className="size-5" />
          </button>

          <p className="mt-4 text-sm text-white/70">
            New here?{" "}
            <Link href="/request-access" className="font-medium text-white underline-offset-4 hover:underline">
              Request access
            </Link>
          </p>

          {/* A browser tab always keeps the browser's bars; the home-screen app is full screen.
              Only phones that haven't installed it see this. */}
          <InstallButton
            render={(openSheet) => (
              <button
                type="button"
                onClick={openSheet}
                className="mx-auto mt-4 inline-flex items-center gap-1.5 text-[13px] text-white/65 underline-offset-4 transition-colors hover:text-white hover:underline"
              >
                <Smartphone className="size-3.5" />
                Get the full-screen app
              </button>
            )}
          />
        </div>

        <p className="install-hide mt-6 text-[11px] text-white/55 [@media(max-height:480px)]:hidden">
          {formatNumber(pads)}+ pads delivered · {formatNumber(communities)} communities reached
        </p>
        <p className="install-hide mt-1 text-[11px] text-white/40 [@media(max-height:480px)]:hidden">© {new Date().getFullYear()} ORA-Pads · Period dignity for all</p>

        {/* Who made the system — one quiet line to Nino's portfolio (casynino.com, new tab): the system's name
            ("Pad Distribution Chain", owner's words) and "by Nino", worded like the other systems' sign-in pages ("The Distribution Chain by Nino", "Sales Inventory
            System by Nino", "Sea Freight System by Nino"), plain text with no pill or badge around it (owner, 2026-11-09). */}
        <p className="install-hide mt-1 flex flex-wrap items-center justify-center gap-x-1.5 text-xs text-white/55">
          <span>Pad Distribution Chain</span>
          <a
            href={NINO_PORTFOLIO_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Pad Distribution Chain by Nino: see his work (opens in a new tab)"
            className="group inline-flex min-h-10 items-center gap-1 rounded-sm transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
          >
            by <span className="font-semibold text-white/80 transition-colors group-hover:text-primary">Nino</span>
            <ArrowUpRight
              className="size-3.5 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transition-none"
              aria-hidden="true"
            />
          </a>
        </p>
      </div>

      {/* A phone that has not installed ORA is offered the full-screen app once, right here on arrival
          (never on top of the sign-in pop-up). */}
      {!open && <InstallPrompt />}

      {open && (
        <SignInSheet
          onClose={() => {
            setOpen(false);
            trigger.current?.focus();
          }}
        />
      )}
    </main>
  );
}

/** The pop-up. Esc, the X and a tap on the blurred scene all close it. */
function SignInSheet({ onClose }: { onClose: () => void }) {
  const sheet = useRef<HTMLDivElement>(null);
  // How much of the bottom of the screen the phone keyboard covers, so the sheet sits above it.
  const [kb, setKb] = useState(0);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setKb(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // A mouse user can start typing at once; on a touch screen don't pop the keyboard up unasked.
    if (window.matchMedia("(pointer: fine)").matches) document.getElementById("email")?.focus();
    else sheet.current?.focus();
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      onClose();
      return;
    }
    if (e.key !== "Tab" || !sheet.current) return;
    const items = Array.from(
      sheet.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled])'),
    );
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center px-3 pb-[calc(var(--sab,0px)+0.75rem)] sm:items-center sm:p-6"
      style={{ paddingBottom: kb || undefined }}
      onKeyDown={onKeyDown}
    >
      <button
        type="button"
        aria-label="Close sign in"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 animate-fade-in bg-black/40"
      />
      <div
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby="signin-title"
        tabIndex={-1}
        style={{ "--kb": `${kb}px` } as React.CSSProperties}
        className="sheet-max ora-rise relative w-full max-w-[22rem] overflow-y-auto rounded-2xl border border-white/10 bg-[#1b0d24]/85 px-5 pb-5 pt-4 text-white shadow-[0_12px_32px_rgba(0,0,0,0.4)] outline-none backdrop-blur-xl"
      >
        {/* Matches the small "use it like an app" card: dark plum glass, one-line title, a cross — no big sheet */}
        <div className="flex items-center justify-between gap-3">
          <h2 id="signin-title" className="text-[17px] font-medium leading-tight">
            Sign in
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 grid size-9 shrink-0 place-items-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="size-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="mt-4">
          <LoginForm />
        </div>
      </div>
    </div>
  );
}
