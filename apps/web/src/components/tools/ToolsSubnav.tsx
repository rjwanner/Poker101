"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TOOL_LINKS = [
  { href: "/tools/equity", label: "Equity" },
  { href: "/tools/ev", label: "EV Math" },
  { href: "/tools/charts", label: "GTO Charts" },
] as const;

export function ToolsSubnav() {
  const pathname = usePathname() || "/";
  const cleanPath = pathname.replace(/\/$/, "") || "/";

  return (
    <nav
      className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-1 lg:hidden"
      aria-label="Poker tools"
    >
      {TOOL_LINKS.map((item) => {
        const active = cleanPath === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-lg py-2 text-center text-xs font-semibold transition-all ${
              active
                ? "bg-[var(--accent)] text-white shadow-sm"
                : "text-[var(--text-muted)] hover:text-white"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
