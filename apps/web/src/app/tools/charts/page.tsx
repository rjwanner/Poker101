import type { Metadata } from "next";
import { PreflopChartsViewer } from "@/components/tools/PreflopChartsViewer";

export const metadata: Metadata = {
  title: "Preflop GTO Charts (100bb)",
  description:
    "Interactive 2–9 handed 100bb No-Limit Texas Hold'em GTO preflop charts for RFI, Facing Open, Facing 3-Bet, and Facing 4-Bet+.",
};

export default function ChartsPage() {
  return (
    <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-8">
      <PreflopChartsViewer />
    </main>
  );
}
