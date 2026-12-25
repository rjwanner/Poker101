import Link from "next/link";
import { BotProfile, EvMath, PreflopCharts } from "@holdem/poker-engine";

export default function HomePage() {
  const mdfHalfPot = (EvMath.mdf(100, 50) * 100).toFixed(1);
  const btnRfi = (PreflopCharts.rfiChart(6, "BTN").raiseFreq() * 100).toFixed(1);
  const profileCount = Object.keys(BotProfile).length;

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:py-14">
      <section className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-gradient-to-br from-[#17563c]/60 via-[var(--panel)] to-[var(--panel)] p-8 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_20px_50px_rgba(0,0,0,0.35)] sm:p-12">
        <div
          className="pointer-events-none absolute -right-12 -top-12 hidden select-none text-[180px] leading-none text-white/[0.03] sm:block"
          aria-hidden="true"
        >
          ♠
        </div>
        <div className="relative max-w-3xl space-y-5">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-[#86efac]">
            Learn → Practice → Analyze
          </span>
          <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
            Master Texas Hold&apos;em with Real Math &amp; Live Grading
          </h1>
          <p className="text-lg leading-relaxed text-[var(--text-muted)]">
            Play 2–9 handed cash games against {profileCount} calibrated bot archetypes, track Net BB vs All-In EV locally in your browser, and sharpen decisions with instant equity, EV, and preflop GTO tools — 100% free and client-side with zero login required.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/play"
              className="rounded-xl bg-[var(--green)] px-5 py-2.5 text-sm font-bold text-[#0c1a12] shadow-[0_6px_20px_rgba(46,184,114,0.3)] transition-all hover:-translate-y-0.5 hover:bg-[#38c97f]"
            >
              Play &amp; Train Now
            </Link>
            <Link
              href="/tools/equity"
              className="rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-[#2c86d6]"
            >
              Open Equity Calculator
            </Link>
            <Link
              href="/tools/charts"
              className="rounded-xl border border-[var(--border)] bg-[var(--panel-alt)] px-5 py-2.5 text-sm font-semibold text-[var(--text)] transition-all hover:-translate-y-0.5 hover:border-[var(--accent)]/60"
            >
              Browse GTO Charts
            </Link>
            <Link
              href="/stats"
              className="rounded-xl border border-[var(--border)] bg-[var(--panel)] px-5 py-2.5 text-sm font-semibold text-[var(--text)] transition-all hover:-translate-y-0.5 hover:border-[var(--gold)]/60"
            >
              Session Stats
            </Link>
          </div>
        </div>
      </section>

      <section className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        <Link
          href="/play"
          className="card-surface group rounded-xl p-6 transition-all hover:-translate-y-0.5 hover:border-[var(--green)]/70 hover:shadow-[0_12px_28px_rgba(0,0,0,0.35)]"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--green)]/35 bg-[var(--green)]/15 text-sm text-[var(--green)]">
                ♠
              </span>
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--green)]">
                Simulator
              </span>
            </div>
            <span className="text-xs font-medium text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--green)]">
              Play →
            </span>
          </div>
          <h2 className="mt-3 text-xl font-bold text-white">
            Play &amp; Train Table
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
            2–9 handed NL Hold&apos;em against GTO, TAG, LAG, Nit, Calling Station, and Maniac bots with live or post-action EV grading and keyboard shortcuts.
          </p>
        </Link>

        <Link
          href="/stats"
          className="card-surface group rounded-xl p-6 transition-all hover:-translate-y-0.5 hover:border-[var(--accent)]/70 hover:shadow-[0_12px_28px_rgba(0,0,0,0.35)]"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--accent)]/35 bg-[var(--accent)]/15 text-sm font-bold text-[var(--accent)]">
                ↗
              </span>
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
                Analytics
              </span>
            </div>
            <span className="text-xs font-medium text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent)]">
              Open →
            </span>
          </div>
          <h2 className="mt-3 text-xl font-bold text-white">
            Session Stats Dashboard
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
            Local-first IndexedDB history plotting Net BB vs All-In EV, Hero HUD vs GTO baselines, street EV loss, decision history, and CSV/JSON export.
          </p>
        </Link>

        <Link
          href="/tools/equity"
          className="card-surface group rounded-xl p-6 transition-all hover:-translate-y-0.5 hover:border-[var(--accent)]/70 hover:shadow-[0_12px_28px_rgba(0,0,0,0.35)]"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--accent)]/35 bg-[var(--accent)]/15 text-sm font-bold text-[var(--accent)]">
                %
              </span>
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
                Workbench
              </span>
            </div>
            <span className="text-xs font-medium text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent)]">
              Open →
            </span>
          </div>
          <h2 className="mt-3 text-xl font-bold text-white">
            Equity &amp; Range Calculator
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
            2–9 players with fixed hands or weighted ranges, drag-to-paint 13×13 grid, board texture analysis, showdown distributions, and shareable links.
          </p>
        </Link>

        <Link
          href="/tools/ev"
          className="card-surface group rounded-xl p-6 transition-all hover:-translate-y-0.5 hover:border-[var(--green)]/70 hover:shadow-[0_12px_28px_rgba(0,0,0,0.35)]"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--green)]/35 bg-[var(--green)]/15 text-sm font-bold text-[var(--green)]">
                Σ
              </span>
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--green)]">
                Math Lab
              </span>
            </div>
            <span className="text-xs font-medium text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--green)]">
              Open →
            </span>
          </div>
          <h2 className="mt-3 text-xl font-bold text-white">
            EV &amp; GTO Calculators
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
            Live sliders for Pot Odds &amp; R-Factor Call EV, Semi-Bluff EV &amp; Polarized Bluff Ratios, SPR &amp; Geometric Sizing, and Outs vs Rule of 2 &amp; 4.
          </p>
        </Link>

        <Link
          href="/tools/charts"
          className="card-surface group rounded-xl p-6 transition-all hover:-translate-y-0.5 hover:border-[var(--gold)]/70 hover:shadow-[0_12px_28px_rgba(0,0,0,0.35)]"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--gold)]/35 bg-[var(--gold)]/15 text-sm font-bold text-[var(--gold)]">
                ⊞
              </span>
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--gold)]">
                100bb NLHE
              </span>
            </div>
            <span className="text-xs font-medium text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--gold)]">
              Open →
            </span>
          </div>
          <h2 className="mt-3 text-xl font-bold text-white">
            Preflop GTO Charts
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
            Interactive 2–9 handed RFI, Facing Open, Facing 3-Bet, and Facing 4-Bet+ mixed-frequency matrices with 1-click export to the Equity Calculator.
          </p>
        </Link>

        <Link
          href="/learn"
          className="card-surface group rounded-xl p-6 transition-all hover:-translate-y-0.5 hover:border-[var(--gold)]/70 hover:shadow-[0_12px_28px_rgba(0,0,0,0.35)]"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--gold)]/35 bg-[var(--gold)]/15 text-sm font-bold text-[var(--gold)]">
                ◆
              </span>
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--gold)]">
                Curriculum
              </span>
            </div>
            <span className="text-xs font-medium text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--gold)]">
              Start →
            </span>
          </div>
          <h2 className="mt-3 text-xl font-bold text-white">
            Progressive Learning Hub
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
            13 interactive lessons across Fundamentals, Core Strategy, and EV/GTO Theory — plus Hand Rankings, Odds Table, and a 35-term Glossary.
          </p>
        </Link>
      </section>

      <section className="mt-10 grid gap-4 sm:grid-cols-3">
        <div className="card-surface rounded-xl border-t-2 border-t-[var(--green)] p-5">
          <div className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
            MDF vs Half-Pot Bet
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-[var(--green)] tabular-nums">
            {mdfHalfPot}%
          </div>
        </div>
        <div className="card-surface rounded-xl border-t-2 border-t-[var(--gold)] p-5">
          <div className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
            6-Max BTN RFI Frequency
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-[var(--gold)] tabular-nums">
            {btnRfi}%
          </div>
        </div>
        <div className="card-surface rounded-xl border-t-2 border-t-[var(--accent)] p-5">
          <div className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
            Calibrated Bot Archetypes
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-[var(--accent)] tabular-nums">
            {profileCount}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            GTO · TAG · LAG · NIT · STN · MAN
          </div>
        </div>
      </section>
    </main>
  );
}
