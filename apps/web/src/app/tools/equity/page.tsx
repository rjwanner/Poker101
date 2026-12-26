import type { Metadata } from "next";
import { Suspense } from "react";
import { EquityWorkbench } from "@/components/tools/EquityWorkbench";

export const metadata: Metadata = {
  title: "Equity & Range Calculator",
  description:
    "Multi-way No-Limit Texas Hold'em exact and Monte Carlo equity calculator with interactive 13×13 range painting, board texture analysis, and shareable links.",
};

export default function EquityPage() {
  return (
    <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-8">
      <Suspense
        fallback={
          <div className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-8 text-sm text-[var(--text-muted)]">
            Loading Equity &amp; Range Calculator...
          </div>
        }
      >
        <EquityWorkbench />
      </Suspense>
    </main>
  );
}
