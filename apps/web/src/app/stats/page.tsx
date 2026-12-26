import type { Metadata } from "next";
import { StatsDashboard } from "@/components/stats/StatsDashboard";

export const metadata: Metadata = {
  title: "Session Stats",
  description:
    "Track cumulative winnings vs All-In EV, Hero HUD stats vs GTO baselines, EV loss by street, graded decision history, and CSV/JSON exports.",
};

export default function StatsPage() {
  return (
    <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-8">
      <StatsDashboard />
    </main>
  );
}
