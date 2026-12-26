import { BotProfile, EvMath, PreflopCharts } from "@holdem/poker-engine";
import { HomeDashboardClient } from "@/components/home/HomeDashboardClient";

export default function HomePage() {
  const mdfHalfPot = (EvMath.mdf(100, 50) * 100).toFixed(1);
  const btnRfi = (PreflopCharts.rfiChart(6, "BTN").raiseFreq() * 100).toFixed(1);
  const profileCount = Object.keys(BotProfile).length;

  return (
    <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-10">
      <HomeDashboardClient
        mdfHalfPot={mdfHalfPot}
        btnRfi={btnRfi}
        profileCount={profileCount}
      />
    </main>
  );
}
