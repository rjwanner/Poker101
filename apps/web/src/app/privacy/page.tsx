import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How HoldemLab handles your hand history, settings, and optional cloud sync data.",
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--green)]">
          Privacy
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-white">
          Privacy Policy
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Last updated: December 25, 2026
        </p>
      </div>

      <section className="card-surface space-y-4 rounded-xl p-6 text-sm leading-relaxed text-[var(--text)]">
        <h2 className="text-lg font-bold text-white">
          1. Local-First by Default
        </h2>
        <p className="text-[var(--text-muted)]">
          HoldemLab runs 100% client-side. Your played hands, graded decisions,
          custom ranges, lesson progress, and app preferences (such as 4-color
          deck and table settings) are stored locally on your device using
          IndexedDB and localStorage. We do not collect or sell this data.
        </p>

        <h2 className="text-lg font-bold text-white">
          2. Zero Ads &amp; Zero Behavioral Tracking
        </h2>
        <p className="text-[var(--text-muted)]">
          HoldemLab contains no third-party advertising SDKs, tracking pixels,
          or cross-app fingerprinting.
        </p>

        <h2 className="text-lg font-bold text-white">
          3. Optional Cloud Sync (Supabase)
        </h2>
        <p className="text-[var(--text-muted)]">
          If a deployment enables optional Supabase Cloud Sync and you choose to
          sign in, only your email address and the data you explicitly sync
          (hands, graded decisions, saved ranges, and lesson completion) are
          stored in your user-isolated database account protected by Postgres
          Row-Level Security. You may sign out, export a full JSON backup, or
          clear your local data at any time from{" "}
          <Link href="/account" className="text-[var(--accent)] hover:underline">
            Sync &amp; Saved Data
          </Link>
          .
        </p>

        <h2 className="text-lg font-bold text-white">
          4. Educational Use &amp; Play Money
        </h2>
        <p className="text-[var(--text-muted)]">
          HoldemLab is an educational Texas Hold&apos;em simulator and math
          trainer. It involves no real-money gambling, wagering, or cash prizes.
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
