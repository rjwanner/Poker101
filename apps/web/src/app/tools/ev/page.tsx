import type { Metadata } from "next";
import { EvCalculators } from "@/components/tools/EvCalculators";

export const metadata: Metadata = {
  title: "EV & GTO Math Calculators",
  description:
    "Interactive calculators for Pot Odds, Call EV with R-factor, Semi-Bluff EV, Alpha, Polarized Bluff Ratios, SPR, Geometric Sizing, and Outs.",
};

export default function EvPage() {
  return (
    <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-8">
      <EvCalculators />
    </main>
  );
}
