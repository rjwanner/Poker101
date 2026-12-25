import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Use",
  description:
    "Terms of use for HoldemLab, a free educational Texas Hold'em simulator and math trainer.",
};

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
          Legal
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-white">
          Terms of Use
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Last updated: December 25, 2026
        </p>
      </div>

      <section className="card-surface space-y-4 rounded-xl p-6 text-sm leading-relaxed text-[var(--text)]">
        <h2 className="text-lg font-bold text-white">
          1. Educational Simulator Only
        </h2>
        <p className="text-[var(--text-muted)]">
          HoldemLab is provided solely for educational and entertainment
          purposes. All chips, stakes, and bankroll figures inside the simulator
          represent play-money big blinds with zero monetary value. No real-money
          gambling, wagering, deposits, or prizes exist in this software.
        </p>

        <h2 className="text-lg font-bold text-white">
          2. Approximated Strategy Guidance
        </h2>
        <p className="text-[var(--text-muted)]">
          Equity, EV, and preflop GTO chart calculations are mathematical
          approximations intended to help study poker concepts. They do not
          guarantee outcomes in live or online games.
        </p>

        <h2 className="text-lg font-bold text-white">
          3. Local Data &amp; Backups
        </h2>
        <p className="text-[var(--text-muted)]">
          Because data is stored locally in your browser or device WebView by
          default, clearing app storage or uninstalling the app can erase local
          history unless you export a JSON backup from{" "}
          <Link href="/account" className="text-[var(--accent)] hover:underline">
            Sync &amp; Saved Data
          </Link>{" "}
          or enable optional Cloud Sync.
        </p>

        <h2 className="text-lg font-bold text-white">
          4. Provided &ldquo;As Is&rdquo;
        </h2>
        <p className="text-[var(--text-muted)]">
          HoldemLab is provided &ldquo;as is&rdquo; without warranties of any
          kind, express or implied.
        </p>
      </section>

      <div>
        <Link
          href="/"
          className="text-sm font-medium text-[var(--accent)] hover:underline"
        >
          ← Back to HoldemLab
        </Link>
      </div>
    </main>
  );
}
