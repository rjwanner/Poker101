"use client";

import { SessionTracker } from "@holdem/poker-engine";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LESSONS } from "@/content/lessons";
import { useLessonProgress } from "@/lib/lessonProgress";
import { loadAllDecisions, loadAllHands } from "@/lib/sessionDb";
import { buildDailyPlan, useTrainingProfile } from "@/lib/trainingPlan";
import { DailyPlanCard } from "./DailyPlanCard";
import { OnboardingModal } from "./OnboardingModal";

interface HomeDashboardClientProps {
  mdfHalfPot: string;
  btnRfi: string;
  profileCount: number;
}

interface QuickStats {
  loaded: boolean;
  hands: number;
  netBb: number;
  accuracyPct: number;
  decisions: number;
  todayHands: number;
  todayDecisions: number;
  todayAccuracyPct: number;
  todayAvgEvLossBb: number;
}

export function HomeDashboardClient({
  mdfHalfPot,
  btnRfi,
  profileCount,
}: HomeDashboardClientProps) {
  const { completed, completedCount } = useLessonProgress();
  const training = useTrainingProfile();
  const [editPlanOpen, setEditPlanOpen] = useState(false);

  const [stats, setStats] = useState<QuickStats>({
    loaded: false,
    hands: 0,
    netBb: 0,
    accuracyPct: 0,
    decisions: 0,
    todayHands: 0,
    todayDecisions: 0,
    todayAccuracyPct: 0,
    todayAvgEvLossBb: 0,
  });

  useEffect(() => {
    let active = true;
    void Promise.all([loadAllHands(), loadAllDecisions()]).then(([hands, decs]) => {
      if (!active) return;
      const tr = new SessionTracker();
      const todayTr = new SessionTracker();
      const now = new Date();
      const startOfToday = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
      ).getTime();

      for (const h of hands) {
        tr.recordHand(h.netBb, h.evNetBb);
        if (h.timestamp >= startOfToday) {
          todayTr.recordHand(h.netBb, h.evNetBb);
        }
      }
      for (const d of decs) {
        tr.recordDecision(d);
        if (d.timestamp >= startOfToday) {
          todayTr.recordDecision(d);
        }
      }
      const todayDecCount = todayTr.decisions().length;
      setStats({
        loaded: true,
        hands: tr.hands(),
        netBb: tr.totalNetBb(),
        accuracyPct: tr.accuracyPct(),
        decisions: decs.length,
        todayHands: todayTr.hands(),
        todayDecisions: todayDecCount,
        todayAccuracyPct: todayTr.accuracyPct(),
        todayAvgEvLossBb:
          todayDecCount > 0 ? todayTr.totalEvLostBb() / todayDecCount : 0,
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const completedSlugs = useMemo(
    () => new Set(Object.keys(completed)),
    [completed]
  );

  const dailyTasks = useMemo(
    () =>
      buildDailyPlan(training.profile, {
        todayHands: stats.todayHands,
        todayDecisions: stats.todayDecisions,
        todayAccuracyPct: stats.todayAccuracyPct,
        todayAvgEvLossBb: stats.todayAvgEvLossBb,
        completedLessonSlugs: completedSlugs,
        completedLessons: completed,
      }),
    [training.profile, stats, completedSlugs]
  );

  const allDailyDone =
    dailyTasks.length > 0 && dailyTasks.every((t) => t.completed);

  const { loaded: trainingLoaded, recordFullDayComplete } = training;
  useEffect(() => {
    if (trainingLoaded && stats.loaded && allDailyDone) {
      recordFullDayComplete();
    }
  }, [allDailyDone, stats.loaded, trainingLoaded, recordFullDayComplete]);

  const hasSession = stats.loaded && stats.hands > 0;
  const showOnboarding =
    training.loaded && (!training.profile.completedOnboarding || editPlanOpen);

  return (
    <div className="space-y-5 sm:space-y-8">
      {/* Focused Quick-Resume Hero Card */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-gradient-to-br from-[#17563c]/60 via-[var(--panel)] to-[var(--panel)] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_20px_50px_rgba(0,0,0,0.35)] sm:p-10">
        <div
          className="pointer-events-none absolute -right-10 -top-10 hidden select-none text-[180px] leading-none text-white/[0.03] sm:block"
          aria-hidden="true"
        >
          ♠
        </div>
        <div className="relative max-w-3xl space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-[#86efac]">
              Learn → Practice → Analyze
            </span>
            {hasSession && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-black/30 px-2.5 py-1 text-[11px] font-medium text-[var(--text)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--green)]" />
                Active local session
              </span>
            )}
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-5xl">
            {hasSession
              ? "Welcome Back to HoldemLab"
              : "Master Texas Hold'em with Real Math & Live Grading"}
          </h1>

          {hasSession ? (
            <div className="grid grid-cols-3 gap-2 pt-1 sm:max-w-md sm:gap-3">
              <div className="min-w-0 rounded-xl border border-white/10 bg-black/30 px-3 py-2.5">
                <div className="text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                  Hands
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-white tabular-nums sm:text-xl">
                  {stats.hands}
                </div>
              </div>
              <div className="min-w-0 rounded-xl border border-white/10 bg-black/30 px-3 py-2.5">
                <div className="text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                  Net BB
                </div>
                <div
                  className={`mt-0.5 font-mono text-lg font-bold tabular-nums sm:text-xl ${
                    stats.netBb >= 0 ? "text-[var(--green)]" : "text-[var(--red)]"
                  }`}
                >
                  {stats.netBb >= 0 ? "+" : ""}
                  {stats.netBb.toFixed(1)}
                </div>
              </div>
              <div className="min-w-0 rounded-xl border border-white/10 bg-black/30 px-3 py-2.5">
                <div className="text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                  Accuracy
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[var(--accent)] tabular-nums sm:text-xl">
                  {stats.decisions > 0 ? `${stats.accuracyPct.toFixed(0)}%` : "—"}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm leading-relaxed text-[var(--text-muted)] sm:text-lg">
              Play 2–9 handed cash games against {profileCount} calibrated bot archetypes, track Net BB vs All-In EV locally on your device, and sharpen decisions with instant equity, EV, and preflop GTO tools.
            </p>
          )}

          <div className="flex flex-wrap gap-2.5 pt-1 sm:gap-3">
            <Link
              href="/play"
              className="flex-1 rounded-xl bg-[var(--green)] px-5 py-2.5 text-center text-sm font-bold text-[#0c1a12] shadow-[0_6px_20px_rgba(46,184,114,0.3)] transition-all hover:-translate-y-0.5 hover:bg-[#38c97f] sm:flex-none"
            >
              {hasSession ? "Resume Table →" : "Deal First Hand →"}
            </Link>
            <Link
              href="/tools/equity"
              className="flex-1 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-center text-sm font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-[#2c86d6] sm:flex-none sm:px-5"
            >
              Equity Calc
            </Link>
            <Link
              href="/tools/charts"
              className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--panel-alt)] px-4 py-2.5 text-center text-sm font-semibold text-[var(--text)] transition-all hover:-translate-y-0.5 hover:border-[var(--accent)]/60 sm:flex-none sm:px-5"
            >
              GTO Charts
            </Link>
            <Link
              href={hasSession ? "/stats" : "/learn"}
              className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-4 py-2.5 text-center text-sm font-semibold text-[var(--text)] transition-all hover:-translate-y-0.5 hover:border-[var(--gold)]/60 sm:flex-none sm:px-5"
            >
              {hasSession ? "View Stats" : "Learn"}
            </Link>
          </div>
        </div>
      </section>

      {/* Personalized Daily Training Plan */}
      {training.loaded && (
        <DailyPlanCard
          profile={training.profile}
          tasks={dailyTasks}
          onToggleTask={training.toggleManualTask}
          onEditPlan={() => setEditPlanOpen(true)}
        />
      )}

      {/* Feature Grid (2-col compact on mobile, 3-col on desktop) */}
      <section className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
        <Link
          href="/play"
          className="card-surface group min-w-0 rounded-xl p-4 transition-all hover:-translate-y-0.5 hover:border-[var(--green)]/70 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--green)]/35 bg-[var(--green)]/15 text-sm text-[var(--green)]">
              ♠
            </span>
            <span className="hidden text-xs font-medium text-[var(--text-muted)] group-hover:text-[var(--green)] sm:inline">
              Play →
            </span>
          </div>
          <h2 className="mt-3 text-sm font-bold text-white sm:text-xl">
            Play &amp; Train
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)] sm:mt-2 sm:text-sm">
            2–9 handed NLHE vs {profileCount} bot styles with live EV grading.
          </p>
        </Link>

        <Link
          href="/stats"
          className="card-surface group min-w-0 rounded-xl p-4 transition-all hover:-translate-y-0.5 hover:border-[var(--accent)]/70 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--accent)]/35 bg-[var(--accent)]/15 text-sm font-bold text-[var(--accent)]">
              ↗
            </span>
            <span className="hidden text-xs font-medium text-[var(--text-muted)] group-hover:text-[var(--accent)] sm:inline">
              Open →
            </span>
          </div>
          <h2 className="mt-3 text-sm font-bold text-white sm:text-xl">
            Session Stats
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)] sm:mt-2 sm:text-sm">
            Net BB vs EV chart, HUD leaks &amp; CSV/JSON backup.
          </p>
        </Link>

        <Link
          href="/tools/equity"
          className="card-surface group min-w-0 rounded-xl p-4 transition-all hover:-translate-y-0.5 hover:border-[var(--accent)]/70 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--accent)]/35 bg-[var(--accent)]/15 text-sm font-bold text-[var(--accent)]">
              %
            </span>
            <span className="hidden text-xs font-medium text-[var(--text-muted)] group-hover:text-[var(--accent)] sm:inline">
              Open →
            </span>
          </div>
          <h2 className="mt-3 text-sm font-bold text-white sm:text-xl">
            Equity Calc
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)] sm:mt-2 sm:text-sm">
            Exact/MC equity &amp; touch 13×13 range painting.
          </p>
        </Link>

        <Link
          href="/tools/ev"
          className="card-surface group min-w-0 rounded-xl p-4 transition-all hover:-translate-y-0.5 hover:border-[var(--green)]/70 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--green)]/35 bg-[var(--green)]/15 text-sm font-bold text-[var(--green)]">
              Σ
            </span>
            <span className="hidden text-xs font-medium text-[var(--text-muted)] group-hover:text-[var(--green)] sm:inline">
              Open →
            </span>
          </div>
          <h2 className="mt-3 text-sm font-bold text-white sm:text-xl">
            EV &amp; Math
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)] sm:mt-2 sm:text-sm">
            Pot odds, semi-bluff EV, SPR &amp; Rule of 2 &amp; 4.
          </p>
        </Link>

        <Link
          href="/tools/charts"
          className="card-surface group min-w-0 rounded-xl p-4 transition-all hover:-translate-y-0.5 hover:border-[var(--gold)]/70 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--gold)]/35 bg-[var(--gold)]/15 text-sm font-bold text-[var(--gold)]">
              ⊞
            </span>
            <span className="hidden text-xs font-medium text-[var(--text-muted)] group-hover:text-[var(--gold)] sm:inline">
              Open →
            </span>
          </div>
          <h2 className="mt-3 text-sm font-bold text-white sm:text-xl">
            GTO Charts
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)] sm:mt-2 sm:text-sm">
            100bb RFI, vs Open, 3-Bet &amp; 4-Bet matrices.
          </p>
        </Link>

        <Link
          href="/learn"
          className="card-surface group min-w-0 rounded-xl p-4 transition-all hover:-translate-y-0.5 hover:border-[var(--gold)]/70 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--gold)]/35 bg-[var(--gold)]/15 text-sm font-bold text-[var(--gold)]">
              ◆
            </span>
            <span className="font-mono text-[11px] font-semibold text-[var(--green)]">
              {completedCount}/{LESSONS.length}
            </span>
          </div>
          <h2 className="mt-3 text-sm font-bold text-white sm:text-xl">
            Learn Hub
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)] sm:mt-2 sm:text-sm">
            {LESSONS.length} interactive lessons, odds table &amp; glossary.
          </p>
        </Link>
      </section>

      {/* Benchmarks Strip */}
      <section className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <div className="card-surface min-w-0 rounded-xl border-t-2 border-t-[var(--green)] p-3 sm:p-5">
          <div className="truncate text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)] sm:text-xs">
            MDF (½ Pot)
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-[var(--green)] tabular-nums sm:mt-2 sm:text-2xl">
            {mdfHalfPot}%
          </div>
        </div>
        <div className="card-surface min-w-0 rounded-xl border-t-2 border-t-[var(--gold)] p-3 sm:p-5">
          <div className="truncate text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)] sm:text-xs">
            BTN RFI
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-[var(--gold)] tabular-nums sm:mt-2 sm:text-2xl">
            {btnRfi}%
          </div>
        </div>
        <div className="card-surface min-w-0 rounded-xl border-t-2 border-t-[var(--accent)] p-3 sm:p-5">
          <div className="truncate text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)] sm:text-xs">
            Bot Styles
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-[var(--accent)] tabular-nums sm:mt-2 sm:text-2xl">
            {profileCount}
          </div>
        </div>
      </section>

      <OnboardingModal
        open={showOnboarding}
        initialSkill={training.profile.skillLevel}
        initialMinutes={training.profile.dailyMinutes}
        isEditing={editPlanOpen && training.profile.completedOnboarding}
        onComplete={(skill, minutes) => {
          training.saveOnboarding(skill, minutes);
          setEditPlanOpen(false);
        }}
        onSkip={() => {
          if (!training.profile.completedOnboarding) {
            training.skipOnboarding();
          }
          setEditPlanOpen(false);
        }}
      />
    </div>
  );
}
