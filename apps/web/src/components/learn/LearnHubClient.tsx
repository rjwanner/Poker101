"use client";

import Link from "next/link";
import { getLessonsByTrack, LESSONS, TRACKS } from "@/content/lessons";
import { useLessonProgress } from "@/lib/lessonProgress";

export function LearnHubClient() {
  const { isCompleted, completedCount } = useLessonProgress();
  const total = LESSONS.length;
  const pct = total > 0 ? Math.round((completedCount / total) * 100) : 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Progressive Texas Hold&apos;em Learning Hub
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            13 hands-on lessons spanning Fundamentals, Core Strategy, and EV/GTO Theory — each paired with a live interactive widget powered by the simulator engine.
          </p>
        </div>

        <div className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-4 py-3 sm:w-auto sm:min-w-[220px]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text-muted)]">
              Course Progress
            </span>
            <span className="font-mono font-bold text-[var(--green)] tabular-nums">
              {completedCount} / {total} ({pct}%)
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--panel-alt)]">
            <div
              className="h-full bg-[var(--green)] transition-[width] duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* 3 Tracks */}
      <div className="grid gap-6 lg:grid-cols-3">
        {TRACKS.map((track) => {
          const lessons = getLessonsByTrack(track.id);
          const done = lessons.filter((l) => isCompleted(l.slug)).length;
          return (
            <section
              key={track.id}
              className="flex flex-col rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide"
                  style={{
                    borderColor: track.accent,
                    color: track.accent,
                  }}
                >
                  {track.level}
                </span>
                <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                  {done}/{lessons.length} done
                </span>
              </div>

              <h2 className="mt-3 text-xl font-bold text-white">
                {track.title}
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {track.description}
              </p>

              <div className="mt-4 flex-1 space-y-2">
                {lessons.map((lesson) => {
                  const finished = isCompleted(lesson.slug);
                  return (
                    <Link
                      key={lesson.slug}
                      href={`/learn/${lesson.track}/${lesson.slug}`}
                      className="group flex items-start gap-3 rounded-lg border border-[var(--border)]/70 bg-[var(--bg)]/50 p-3 transition-colors hover:border-[var(--accent)]"
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                          finished
                            ? "bg-[var(--green)] text-[#0c1a12]"
                            : "border border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)]"
                        }`}
                      >
                        {finished ? "✓" : lesson.order}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-white group-hover:text-[var(--accent)]">
                          {lesson.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {lesson.readMinutes} min read · Live widget
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Reference Library */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-white">Reference Library</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Link
            href="/reference/hand-rankings"
            className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 transition-colors hover:border-[var(--gold)]/70"
          >
            <div className="text-xs font-semibold uppercase tracking-wide text-[var(--gold)]">
              Cheat Sheet
            </div>
            <h3 className="mt-1 text-base font-bold text-white">
              Hand Rankings &amp; Probabilities
            </h3>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              All 10 ranks with visual card examples, exact 7-card counts, and kicker tie-break rules.
            </p>
          </Link>

          <Link
            href="/reference/odds-table"
            className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 transition-colors hover:border-[var(--green)]/70"
          >
            <div className="text-xs font-semibold uppercase tracking-wide text-[var(--green)]">
              Quick Reference
            </div>
            <h3 className="mt-1 text-base font-bold text-white">
              Pot Odds, Outs &amp; MDF Table
            </h3>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Exact draw percentages (1–20 outs) and bet-size benchmarks (25%–200% pot).
            </p>
          </Link>

          <Link
            href="/reference/glossary"
            className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 transition-colors hover:border-[var(--accent)]/70"
          >
            <div className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
              Dictionary
            </div>
            <h3 className="mt-1 text-base font-bold text-white">
              Texas Hold&apos;em &amp; GTO Glossary
            </h3>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Searchable definitions for 35 core poker, HUD, strategy, and solver terms.
            </p>
          </Link>
        </div>
      </section>
    </div>
  );
}
