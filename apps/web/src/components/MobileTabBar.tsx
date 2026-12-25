"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

interface TabItem {
  href: string;
  label: string;
  icon: string;
}

const MOBILE_TABS: readonly TabItem[] = [
  { href: "/play", label: "Play", icon: "♠" },
  { href: "/tools/equity", label: "Equity", icon: "%" },
  { href: "/tools/charts", label: "Charts", icon: "⊞" },
  { href: "/stats", label: "Stats", icon: "↗" },
  { href: "/learn", label: "Learn", icon: "◆" },
];

export function MobileTabBar() {
  const pathname = usePathname() || "/";
  const cleanPath = pathname.replace(/\/$/, "") || "/";

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[#0e1217]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <div className="grid h-14 grid-cols-5">
        {MOBILE_TABS.map((tab) => {
          const active =
            cleanPath === tab.href || cleanPath.startsWith(tab.href + "/");
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                active
                  ? "text-[var(--accent)]"
                  : "text-[var(--text-muted)] active:text-white"
              }`}
            >
              <span
                aria-hidden="true"
                className={`text-sm leading-none ${
                  active ? "scale-110 text-[var(--accent)]" : ""
                }`}
              >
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
