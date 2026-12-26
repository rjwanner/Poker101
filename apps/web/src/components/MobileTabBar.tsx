"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

interface TabItem {
  href: string;
  label: string;
  icon: string;
  match: (cleanPath: string) => boolean;
}

const MOBILE_TABS: readonly TabItem[] = [
  {
    href: "/play",
    label: "Play",
    icon: "♠",
    match: (p) => p === "/play" || p.startsWith("/play/"),
  },
  {
    href: "/tools/equity",
    label: "Tools",
    icon: "⊞",
    match: (p) => p.startsWith("/tools"),
  },
  {
    href: "/stats",
    label: "Stats",
    icon: "↗",
    match: (p) => p === "/stats" || p.startsWith("/stats/"),
  },
  {
    href: "/learn",
    label: "Learn",
    icon: "◆",
    match: (p) => p.startsWith("/learn") || p.startsWith("/reference"),
  },
  {
    href: "/account",
    label: "Sync",
    icon: "◎",
    match: (p) => p === "/account" || p.startsWith("/account/"),
  },
];

export function MobileTabBar() {
  const pathname = usePathname() || "/";
  const cleanPath = pathname.replace(/\/$/, "") || "/";

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[#0e1217]/95 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <div className="grid h-14 grid-cols-5">
        {MOBILE_TABS.map((tab) => {
          const active = tab.match(cleanPath);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                active
                  ? "text-[var(--accent)]"
                  : "text-[var(--text-muted)] active:text-white"
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-0.5 w-8 rounded-full bg-[var(--accent)]"
                />
              )}
              <span aria-hidden="true" className="text-[15px] leading-none">
                {tab.icon}
              </span>
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
