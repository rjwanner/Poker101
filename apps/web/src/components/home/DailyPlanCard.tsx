"use client";

import Link from "next/link";
import {
  activeStreakDays,
  SKILL_LEVELS,
  type DailyTask,
  type TrainingProfile,
} from "@/lib/trainingPlan";

interface DailyPlanCardProps {
  profile: TrainingProfile;
  tasks: readonly DailyTask[];
  onToggleTask: (taskId: string) => void;
  onEditPlan: () => void;
}

export function DailyPlanCard({
  profile,
  tasks,
  onToggleTask,
  onEditPlan,
}: DailyPlanCardProps) {
  const meta =
    SKILL_LEVELS.find((s) => s.id === profile.skillLevel) ?? SKILL_LEVELS[0];
  const streak = activeStreakDays(profile);
  const doneCount = tasks.filter((t) => t.completed).length;
  const pct = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;
  const allDone = tasks.length > 0 && doneCount === tasks.length;

  return (
    <section className="card-surface min-w-0 rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-bold text-white sm:text-lg">
            Today&apos;s Training Plan
          </h2>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${meta.badgeColor}`}
          >
            {meta.label} · {profile.dailyMinutes}m
          </span>
          {streak > 0 && (
            <span className="rounded-full border border-[var(--gold)]/45 bg-[var(--gold)]/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#fde68a]">
              🔥 {streak}-day streak
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono text-xs font-bold text-[var(--green)] tabular-nums">
            {doneCount} / {tasks.length} done
          </span>
          <button
            type="button"
            onClick={onEditPlan}
            className="rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 py-1 text-[11px] font-medium text-[var(--text)] transition-colors hover:border-[var(--accent)]"
          >
            Edit Plan
          </button>
        </div>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--bg)]">
        <div
          className="h-full rounded-full bg-[var(--green)] transition-[width] duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      {allDone && (
        <div className="mt-3 rounded-xl border border-[var(--green)]/45 bg-[var(--green)]/10 px-3.5 py-2 text-xs font-semibold text-[#86efac]">
          Daily plan complete! Great work — come back tomorrow to keep your streak going.
        </div>
      )}

      <div className="mt-3.5 grid gap-2 sm:grid-cols-2">
        {tasks.map((task) => (
          <div
            key={task.id}
            className={`flex min-w-0 items-center gap-3 rounded-xl border p-3 transition-colors ${
              task.completed
                ? "border-[var(--green)]/35 bg-[var(--green)]/[0.06]"
                : "border-[var(--border)] bg-[var(--bg)]/60"
            }`}
          >
            {task.autoTracked ? (
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                  task.completed
                    ? "border-[var(--green)] bg-[var(--green)] text-[#0a1911]"
                    : "border-[var(--border-strong)] bg-[var(--panel-alt)] text-[var(--text-muted)]"
                }`}
                title={task.completed ? "Auto-completed" : "Tracks automatically"}
              >
                {task.completed ? "✓" : "•"}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onToggleTask(task.id)}
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold transition-colors ${
                  task.completed
                    ? "border-[var(--green)] bg-[var(--green)] text-[#0a1911]"
                    : "border-[var(--border-strong)] bg-[var(--panel-alt)] text-transparent hover:border-[var(--accent)]"
                }`}
                aria-label={
                  task.completed
                    ? `Mark "${task.title}" incomplete`
                    : `Mark "${task.title}" complete`
                }
              >
                ✓
              </button>
            )}

            <div className="min-w-0 flex-1">
              <div
                className={`line-clamp-2 text-xs font-bold sm:text-[13px] ${
                  task.completed
                    ? "text-[var(--text-muted)] line-through"
                    : "text-white"
                }`}
              >
                {task.title}
              </div>
              <div className="line-clamp-2 text-[11px] text-[var(--text-muted)]">
                {task.progressText ? `${task.progressText} · ` : ""}
                {task.subtitle}
              </div>
            </div>

            <Link
              href={task.href}
              className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                task.completed
                  ? "border border-[var(--border)] text-[var(--text-muted)] hover:text-white"
                  : "bg-[var(--accent)]/15 text-[var(--accent)] ring-1 ring-[var(--accent)]/40 hover:bg-[var(--accent)]/25"
              }`}
            >
              {task.ctaLabel} →
            </Link>
          </div>
        ))}
      </div>
    </section>
  );
}
