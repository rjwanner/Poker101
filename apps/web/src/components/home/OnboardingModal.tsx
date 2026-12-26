"use client";

import { useEffect, useState } from "react";
import {
  SKILL_LEVELS,
  type DailyMinutes,
  type SkillLevel,
} from "@/lib/trainingPlan";

interface OnboardingModalProps {
  open: boolean;
  initialSkill?: SkillLevel;
  initialMinutes?: DailyMinutes;
  isEditing?: boolean;
  onComplete: (skill: SkillLevel, minutes: DailyMinutes) => void;
  onSkip: () => void;
}

const MINUTE_OPTIONS: readonly { value: DailyMinutes; label: string; desc: string }[] = [
  { value: 10, label: "10 min", desc: "Quick warm-up" },
  { value: 20, label: "20 min", desc: "Balanced drill" },
  { value: 30, label: "30 min", desc: "Deep session" },
];

export function OnboardingModal({
  open,
  initialSkill = "beginner",
  initialMinutes = 20,
  isEditing = false,
  onComplete,
  onSkip,
}: OnboardingModalProps) {
  const [skill, setSkill] = useState<SkillLevel>(initialSkill);
  const [minutes, setMinutes] = useState<DailyMinutes>(initialMinutes);

  useEffect(() => {
    if (open) {
      setSkill(initialSkill);
      setMinutes(initialMinutes);
    }
  }, [open, initialSkill, initialMinutes]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSkip();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onSkip]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={isEditing ? onSkip : undefined}
      role="dialog"
      aria-modal="true"
      aria-label="Personalize your HoldemLab daily training plan"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-[var(--border)] bg-[var(--panel)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:p-6 sm:pb-6"
      >
        <div className="mb-3 flex justify-center sm:hidden">
          <span className="h-1 w-10 rounded-full bg-white/25" />
        </div>

        <div className="flex items-start gap-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/40 bg-gradient-to-br from-[#20724e] to-[#0f3a28] text-lg text-white shadow-sm"
            aria-hidden="true"
          >
            ♠
          </span>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-white sm:text-xl">
              {isEditing
                ? "Update Your Daily Training Plan"
                : "Welcome to HoldemLab"}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm">
              Pick your current Texas Hold&apos;em level and we&apos;ll build a daily practice plan tailored to improve your game.
            </p>
          </div>
        </div>

        {/* Step 1: Skill Level */}
        <div className="mt-5 space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            1. What&apos;s your skill level?
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {SKILL_LEVELS.map((meta) => {
              const selected = skill === meta.id;
              return (
                <button
                  key={meta.id}
                  type="button"
                  onClick={() => setSkill(meta.id)}
                  className={`rounded-xl border p-3.5 text-left transition-all ${
                    selected
                      ? "border-[var(--green)] bg-[var(--green)]/10 ring-1 ring-[var(--green)]/45"
                      : "border-[var(--border)] bg-[var(--bg)]/60 hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">
                      {meta.label}
                    </span>
                    <span
                      className={`h-4 w-4 rounded-full border ${
                        selected
                          ? "border-[var(--green)] bg-[var(--green)] ring-2 ring-black/40"
                          : "border-[var(--border-strong)]"
                      }`}
                    />
                  </div>
                  <p className="mt-1 text-xs leading-snug text-[var(--text-muted)]">
                    {meta.tagline}
                  </p>
                  <div className="mt-2 font-mono text-[10px] text-[var(--accent)]">
                    {meta.setupPreview}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Daily Time Commitment */}
        <div className="mt-5 space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            2. Daily practice goal
          </div>
          <div className="grid grid-cols-3 gap-2">
            {MINUTE_OPTIONS.map((opt) => {
              const selected = minutes === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setMinutes(opt.value)}
                  className={`rounded-xl border px-3 py-2.5 text-center transition-all ${
                    selected
                      ? "border-[var(--accent)] bg-[var(--accent)]/15 ring-1 ring-[var(--accent)]/45"
                      : "border-[var(--border)] bg-[var(--bg)]/60 hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="font-mono text-sm font-bold text-white">
                    {opt.label}
                  </div>
                  <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                    {opt.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row-reverse sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() => onComplete(skill, minutes)}
            className="min-h-[44px] w-full rounded-xl bg-[var(--green)] px-5 py-2.5 text-sm font-bold text-[#0c1a12] shadow-[0_6px_20px_rgba(46,184,114,0.3)] transition-all hover:bg-[#38c97f] sm:w-auto"
          >
            {isEditing ? "Save Daily Plan →" : "Build My Daily Plan →"}
          </button>
          <button
            type="button"
            onClick={onSkip}
            className="py-2 text-xs font-medium text-[var(--text-muted)] hover:text-white"
          >
            {isEditing ? "Cancel" : "Skip for now"}
          </button>
        </div>
      </div>
    </div>
  );
}
