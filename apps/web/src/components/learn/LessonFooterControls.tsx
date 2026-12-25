"use client";

import Link from "next/link";
import type { LessonDef } from "@/content/lessons";
import { useLessonProgress } from "@/lib/lessonProgress";

interface LessonFooterControlsProps {
  lesson: LessonDef;
  prev: LessonDef | null;
  next: LessonDef | null;
}

export function LessonFooterControls({
  lesson,
  prev,
  next,
}: LessonFooterControlsProps) {
  const { isCompleted, toggleComplete } = useLessonProgress();
  const done = isCompleted(lesson.slug);

  return (
    <div className="space-y-6">
      {/* Completion Toggle + Practice CTA */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Lesson Status
            </div>
            <p className="mt-1 text-sm text-[var(--text)]">
              {done
                ? "Completed! Your progress is saved locally in this browser."
                : "Ready to move on? Mark this lesson complete to track your progress."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => toggleComplete(lesson.slug)}
            className={`w-fit rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
              done
                ? "border border-[var(--green)]/60 bg-[var(--green)]/20 text-[#86efac] hover:bg-[var(--green)]/30"
                : "bg-[var(--green)] text-[#0c1a12] hover:bg-[#38c97f]"
            }`}
          >
            {done ? "✓ Completed (Click to Undo)" : "Mark Lesson Complete"}
          </button>
        </div>

        <div className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--accent)]/50 bg-[var(--accent)]/10 p-5">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
              Practice This Concept
            </div>
            <p className="mt-1 text-sm text-[var(--text)]">
              {lesson.practiceCta.description}
            </p>
          </div>
          <Link
            href={lesson.practiceCta.href}
            className="w-fit rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#2c86d6]"
          >
            {lesson.practiceCta.label}
          </Link>
        </div>
      </div>

      {/* Prev / Next Navigation */}
      <nav className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-5">
        {prev ? (
          <Link
            href={`/learn/${prev.track}/${prev.slug}`}
            className="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-4 py-2.5 text-left transition-colors hover:border-[var(--accent)]"
          >
            <div className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
              ← Previous
            </div>
            <div className="text-sm font-semibold text-white">{prev.title}</div>
          </Link>
        ) : (
          <Link
            href="/learn"
            className="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-4 py-2.5 text-sm font-medium text-[var(--text-muted)] hover:text-white"
          >
            ← Back to Curriculum
          </Link>
        )}

        {next ? (
          <Link
            href={`/learn/${next.track}/${next.slug}`}
            className="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-4 py-2.5 text-right transition-colors hover:border-[var(--accent)]"
          >
            <div className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
              Next →
            </div>
            <div className="text-sm font-semibold text-white">{next.title}</div>
          </Link>
        ) : (
          <Link
            href="/play"
            className="rounded-lg bg-[var(--green)] px-4 py-2.5 text-sm font-bold text-[#0c1a12] hover:bg-[#38c97f]"
          >
            Finish &amp; Play Simulator →
          </Link>
        )}
      </nav>
    </div>
  );
}
