"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePreferences } from "./PreferencesProvider";

interface NavItem {
  href: string;
  label: string;
}

const NAV_ITEMS: readonly NavItem[] = [
  { href: "/play", label: "Play" },
  { href: "/tools/equity", label: "Equity" },
  { href: "/tools/ev", label: "EV Math" },
  { href: "/tools/charts", label: "GTO Charts" },
  { href: "/stats", label: "Stats" },
  { href: "/learn", label: "Learn" },
];

export function Navbar() {
  const pathname = usePathname() || "/";
  const cleanPath = pathname.replace(/\/$/, "") || "/";
  const { fourColorDeck, toggleFourColorDeck } = usePreferences();

  return (
    <header className="safe-top sticky top-0 z-40 border-b border-[var(--border)] bg-[#0e1217]/90 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] backdrop-blur-md">
      <div className="mx-auto flex h-12 max-w-[1400px] items-center justify-between gap-3 px-3 sm:px-6 md:h-14">
        {/* Zone 1: Brand */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 text-[15px] font-bold tracking-tight text-[var(--text)] md:gap-2.5 md:text-base"
        >
          <span
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-400/40 bg-gradient-to-br from-[#20724e] to-[#0f3a28] text-sm text-white shadow-sm ring-1 ring-white/10"
            aria-hidden="true"
          >
            ♠
          </span>
          <span>
            Holdem<span className="text-[var(--accent)]">Lab</span>
          </span>
        </Link>

        {/* Zone 2: Desktop pill-grouped primary navigation */}
        <nav
          className="hidden items-center gap-0.5 rounded-xl border border-[var(--border)] bg-[var(--panel)]/80 p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] md:flex"
          aria-label="Primary"
        >
          {NAV_ITEMS.map((item) => {
            const active =
              cleanPath === item.href || cleanPath.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3 py-1 text-[13px] font-medium transition-all ${
                  active
                    ? "bg-[var(--panel-alt)] text-white shadow-sm ring-1 ring-white/10"
                    : "text-[var(--text-muted)] hover:bg-white/[0.04] hover:text-[var(--text)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Utility pills */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={toggleFourColorDeck}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1 text-xs font-medium text-[var(--text)] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] transition-colors hover:border-[var(--accent)]/60 hover:bg-[var(--panel-alt)] md:gap-2 md:px-3 md:py-1.5"
            title="Toggle 4-color vs classic 2-color deck"
          >
            <span className="flex items-center gap-0.5" aria-hidden="true">
              <span className="h-2 w-2 rounded-full bg-[#181c24] ring-1 ring-white/40" />
              <span className="h-2 w-2 rounded-full bg-[#cc2a2e]" />
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: fourColorDeck ? "#246cd4" : "#cc2a2e",
                }}
              />
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: fourColorDeck ? "#1a8648" : "#181c24",
                  boxShadow: fourColorDeck
                    ? "none"
                    : "inset 0 0 0 1px rgba(255,255,255,0.4)",
                }}
              />
            </span>
            <span>{fourColorDeck ? "4-Color" : "2-Color"}</span>
          </button>

          <Link
            href="/account"
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors md:px-3 md:py-1.5 ${
              cleanPath === "/account"
                ? "border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]"
                : "border-[var(--border)] bg-[var(--panel)] text-[var(--text-muted)] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] hover:border-[var(--accent)]/60 hover:text-[var(--text)]"
            }`}
          >
            <span
              className="h-1.5 w-1.5 rounded-full bg-[var(--green)]"
              aria-hidden="true"
            />
            <span>Sync</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
