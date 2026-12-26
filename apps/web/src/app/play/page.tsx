import type { Metadata } from "next";
import { Suspense } from "react";
import { PlayWorkspace } from "@/components/play/PlayWorkspace";

export const metadata: Metadata = {
  title: "Play & Train",
  description:
    "Practice 2–9 handed No-Limit Texas Hold'em against 6 calibrated bot archetypes with live or post-action EV & GTO advisor grading.",
};

export default function PlayPage() {
  return (
    <main className="mx-auto max-w-[1400px] px-2 py-2 sm:px-6 sm:py-4">
      <Suspense
        fallback={
          <div className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-8 text-sm text-[var(--text-muted)]">
            Loading Poker Simulator...
          </div>
        }
      >
        <PlayWorkspace />
      </Suspense>
    </main>
  );
}
