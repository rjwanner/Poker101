"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { usePreferences } from "./PreferencesProvider";

interface NavItem {
  href: string;
  label: string;
  soon?: boolean;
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
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="safe-top sticky top-0 z-40 border-b border-[var(--border)] bg-[#0e1217]/88 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6">
        {/* Zone 1: Brand */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 text-base font-bold tracking-tight text-[var(--text)]"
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

        {/* Zone 2: Pill-grouped primary navigation */}
        <nav
          className="hidden items-center gap-0.5 rounded-xl border border-[var(--border)] bg-[var(--panel)]/80 p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] md:flex"
          aria-label="Primary"
        >
          {NAV_ITEMS.map((item) => {
            const active =
              !item.soon &&
              (cleanPath === item.href || cleanPath.startsWith(item.href + "/"));
            if (item.soon) {
              return (
                <span
                  key={item.href}
                  className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium text-[var(--text-muted)]/60"
                  title="Coming in an upcoming phase"
                >
                  {item.label}
                  <span className="rounded bg-[var(--panel-alt)] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)]/70">
                    Soon
                  </span>
                </span>
              );
            }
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
            className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] transition-colors hover:border-[var(--accent)]/60 hover:bg-[var(--panel-alt)]"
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
            className={`hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors sm:inline-flex ${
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

          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--panel)] text-[var(--text-muted)] hover:text-[var(--text)] md:hidden"
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
          >
            <span className="text-sm leading-none">{menuOpen ? "✕" : "☰"}</span>
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          className="border-t border-[var(--border)] bg-[var(--panel)] px-4 py-2 md:hidden"
          aria-label="Mobile"
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active =
                !item.soon &&
                (cleanPath === item.href ||
                  cleanPath.startsWith(item.href + "/"));
              if (item.soon) {
                return (
                  <span
                    key={item.href}
                    className="flex items-center justify-between rounded-md px-3 py-2 text-sm text-[var(--text-muted)]/60"
                  >
                    <span>{item.label}</span>
                    <span className="rounded bg-[var(--panel-alt)] px-1.5 py-0.5 text-[10px] uppercase">
                      Soon
                    </span>
                  </span>
                );
              }
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={`rounded-md px-3 py-2 text-sm font-medium ${
                    active
                      ? "bg-[var(--panel-alt)] text-white"
                      : "text-[var(--text-muted)] hover:bg-[var(--panel-alt)] hover:text-[var(--text)]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <Link
              href="/account"
              onClick={() => setMenuOpen(false)}
              className={`rounded-md px-3 py-2 text-sm font-medium ${
                cleanPath === "/account"
                  ? "bg-[var(--panel-alt)] text-white"
                  : "text-[var(--text-muted)] hover:bg-[var(--panel-alt)] hover:text-[var(--text)]"
              }`}
            >
              Sync &amp; Saved Data
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
