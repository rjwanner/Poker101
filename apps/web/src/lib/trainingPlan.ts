"use client";

import { useCallback, useEffect, useState } from "react";
import { getLessonsByTrack, type TrackId } from "@/content/lessons";

export type SkillLevel = "beginner" | "intermediate" | "advanced" | "sharp";
export type DailyMinutes = 10 | 20 | 30;

export interface TrainingProfile {
  skillLevel: SkillLevel;
  dailyMinutes: DailyMinutes;
  completedOnboarding: boolean;
  createdAt: number;
  streakDays: number;
  lastFullCompletionDate: string | null;
  manualDoneByDate: Record<string, string[]>;
}

export interface DailyPlanContext {
  todayHands: number;
  todayDecisions: number;
  todayAccuracyPct: number;
  todayAvgEvLossBb: number;
  completedLessonSlugs: ReadonlySet<string>;
  completedLessons?: Readonly<Record<string, string>>;
}

export interface DailyTask {
  id: string;
  title: string;
  subtitle: string;
  category: "lesson" | "play" | "tool" | "review";
  href: string;
  ctaLabel: string;
  completed: boolean;
  autoTracked: boolean;
  progressText?: string;
}

export interface SkillMeta {
  id: SkillLevel;
  label: string;
  tagline: string;
  badgeColor: string;
  setupPreview: string;
}

export const SKILL_LEVELS: readonly SkillMeta[] = [
  {
    id: "beginner",
    label: "Beginner",
    tagline: "Learning rules, hand rankings, pot odds & starting hands",
    badgeColor: "border-[var(--green)]/45 bg-[var(--green)]/15 text-[#86efac]",
    setupPreview: "Fundamentals · Live hints · TAG bots",
  },
  {
    id: "intermediate",
    label: "Intermediate",
    tagline: "Knows basics; improving ranges, c-bets & postflop discipline",
    badgeColor: "border-[var(--accent)]/45 bg-[var(--accent)]/15 text-[#93c5fd]",
    setupPreview: "Core Strategy · After-action grading",
  },
  {
    id: "advanced",
    label: "Advanced",
    tagline: "Comfortable with ranges; sharpening MDF, bluffing & exploits",
    badgeColor: "border-[var(--gold)]/45 bg-[var(--gold)]/15 text-[#fde68a]",
    setupPreview: "EV/GTO Theory · GTO bots · 3-bet charts",
  },
  {
    id: "sharp",
    label: "Sharp / Grinder",
    tagline: "Experienced player drilling accuracy & plugging small leaks",
    badgeColor: "border-[var(--purple)]/45 bg-[var(--purple)]/15 text-[#d8b4fe]",
    setupPreview: "High volume vs GTO · 80%+ accuracy target",
  },
];

const STORAGE_KEY = "holdemlab.training_profile.v1";

const DEFAULT_PROFILE: TrainingProfile = {
  skillLevel: "beginner",
  dailyMinutes: 20,
  completedOnboarding: false,
  createdAt: 0,
  streakDays: 0,
  lastFullCompletionDate: null,
  manualDoneByDate: {},
};

export function todayDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function yesterdayDateKey(now = new Date()): string {
  const prev = new Date(now);
  prev.setDate(prev.getDate() - 1);
  return todayDateKey(prev);
}

function readProfile(): TrainingProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TrainingProfile>;
    if (!parsed || typeof parsed !== "object") return null;
    const validSkills: SkillLevel[] = [
      "beginner",
      "intermediate",
      "advanced",
      "sharp",
    ];
    const validMinutes: DailyMinutes[] = [10, 20, 30];
    return {
      skillLevel: validSkills.includes(parsed.skillLevel as SkillLevel)
        ? (parsed.skillLevel as SkillLevel)
        : "beginner",
      dailyMinutes: validMinutes.includes(parsed.dailyMinutes as DailyMinutes)
        ? (parsed.dailyMinutes as DailyMinutes)
        : 20,
      completedOnboarding: Boolean(parsed.completedOnboarding),
      createdAt: typeof parsed.createdAt === "number" ? parsed.createdAt : Date.now(),
      streakDays: typeof parsed.streakDays === "number" ? parsed.streakDays : 0,
      lastFullCompletionDate:
        typeof parsed.lastFullCompletionDate === "string"
          ? parsed.lastFullCompletionDate
          : null,
      manualDoneByDate:
        parsed.manualDoneByDate && typeof parsed.manualDoneByDate === "object"
          ? parsed.manualDoneByDate
          : {},
    };
  } catch {
    return null;
  }
}

function writeProfile(next: TrainingProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function activeStreakDays(
  profile: TrainingProfile,
  now = new Date()
): number {
  if (profile.streakDays <= 0 || !profile.lastFullCompletionDate) return 0;
  const today = todayDateKey(now);
  const yest = yesterdayDateKey(now);
  return profile.lastFullCompletionDate === today ||
    profile.lastFullCompletionDate === yest
    ? profile.streakDays
    : 0;
}

function pruneManualDates(
  map: Record<string, string[]>,
  now = new Date()
): Record<string, string[]> {
  const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 14);
  const cutoffKey = todayDateKey(cutoff);
  const out: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(map)) {
    if (k >= cutoffKey) {
      out[k] = v;
    }
  }
  return out;
}

function lessonTaskForTrack(
  track: TrackId,
  completedSlugs: ReadonlySet<string>,
  completedLessons: Readonly<Record<string, string>> | undefined,
  dateKey: string
): { slug: string; title: string; href: string; allDone: boolean; doneToday: boolean } {
  const lessons = getLessonsByTrack(track);
  if (completedLessons) {
    const doneToday = lessons.find((l) => {
      const ts = completedLessons[l.slug];
      if (!ts) return false;
      const dt = new Date(ts);
      return Number.isFinite(dt.getTime()) && todayDateKey(dt) === dateKey;
    });
    if (doneToday) {
      return {
        slug: doneToday.slug,
        title: doneToday.title,
        href: `/learn/${doneToday.track}/${doneToday.slug}`,
        allDone: lessons.every((l) => completedSlugs.has(l.slug)),
        doneToday: true,
      };
    }
  }
  const next = lessons.find((l) => !completedSlugs.has(l.slug));
  if (!next) {
    const first = lessons[0];
    return {
      slug: first.slug,
      title: `Review ${first.title}`,
      href: `/learn/${first.track}/${first.slug}`,
      allDone: true,
      doneToday: false,
    };
  }
  return {
    slug: next.slug,
    title: next.title,
    href: `/learn/${next.track}/${next.slug}`,
    allDone: false,
    doneToday: false,
  };
}

function targetHandsFor(skill: SkillLevel, minutes: DailyMinutes): number {
  const table: Record<SkillLevel, Record<DailyMinutes, number>> = {
    beginner: { 10: 10, 20: 15, 30: 20 },
    intermediate: { 10: 15, 20: 25, 30: 35 },
    advanced: { 10: 20, 20: 35, 30: 50 },
    sharp: { 10: 30, 20: 50, 30: 75 },
  };
  return table[skill][minutes];
}

export function buildDailyPlan(
  profile: TrainingProfile,
  ctx: DailyPlanContext,
  dateKey = todayDateKey()
): DailyTask[] {
  const manualDone = new Set(profile.manualDoneByDate[dateKey] ?? []);
  const handTarget = targetHandsFor(profile.skillLevel, profile.dailyMinutes);
  const handsDone = ctx.todayHands >= handTarget;

  if (profile.skillLevel === "beginner") {
    const lesson = lessonTaskForTrack(
      "fundamentals",
      ctx.completedLessonSlugs,
      ctx.completedLessons,
      dateKey
    );
    return [
      {
        id: `beg-lesson-${lesson.slug}`,
        title: lesson.doneToday
          ? lesson.title
          : lesson.allDone
            ? "Revisit Fundamentals Lesson"
            : lesson.title,
        subtitle: "Interactive fundamentals lesson with live engine widget",
        category: "lesson",
        href: lesson.href,
        ctaLabel: lesson.doneToday || lesson.allDone ? "Review" : "Read",
        completed: lesson.doneToday
          ? true
          : lesson.allDone
            ? manualDone.has(`beg-lesson-${lesson.slug}`)
            : false,
        autoTracked: !lesson.allDone || lesson.doneToday,
        progressText: lesson.doneToday
          ? "Completed today"
          : lesson.allDone
            ? "Track complete"
            : "Fundamentals",
      },
      {
        id: "beg-play-guided",
        title: `Play ${handTarget} Guided Hands`,
        subtitle: "6-max vs TAG bots with Live EV hints turned on",
        category: "play",
        href: "/play?players=6&advisor=LIVE&profile=TAG",
        ctaLabel: "Play",
        completed: handsDone,
        autoTracked: true,
        progressText: `${Math.min(ctx.todayHands, handTarget)} / ${handTarget} hands`,
      },
      {
        id: "beg-charts",
        title: "Study 6-Max Opening Charts",
        subtitle: "Compare UTG, CO & BTN Raise-First-In ranges",
        category: "tool",
        href: "/tools/charts",
        ctaLabel: "Open",
        completed: manualDone.has("beg-charts"),
        autoTracked: false,
      },
      {
        id: "beg-ev-odds",
        title: "Practice Pot Odds & Rule of 2/4",
        subtitle: "Test flush draw & OESD call thresholds with sliders",
        category: "tool",
        href: "/tools/ev",
        ctaLabel: "Open",
        completed: manualDone.has("beg-ev-odds"),
        autoTracked: false,
      },
    ];
  }

  if (profile.skillLevel === "intermediate") {
    const lesson = lessonTaskForTrack(
      "strategy",
      ctx.completedLessonSlugs,
      ctx.completedLessons,
      dateKey
    );
    return [
      {
        id: `int-lesson-${lesson.slug}`,
        title: lesson.doneToday
          ? lesson.title
          : lesson.allDone
            ? "Revisit Core Strategy Lesson"
            : lesson.title,
        subtitle: "Core strategy concept with live simulator examples",
        category: "lesson",
        href: lesson.href,
        ctaLabel: lesson.doneToday || lesson.allDone ? "Review" : "Read",
        completed: lesson.doneToday
          ? true
          : lesson.allDone
            ? manualDone.has(`int-lesson-${lesson.slug}`)
            : false,
        autoTracked: !lesson.allDone || lesson.doneToday,
        progressText: lesson.doneToday
          ? "Completed today"
          : lesson.allDone
            ? "Track complete"
            : "Core Strategy",
      },
      {
        id: "int-play-after",
        title: `Play ${handTarget} Graded Hands`,
        subtitle: "After-action grading so you think before seeing EV",
        category: "play",
        href: "/play?players=6&advisor=AFTER_ACTION",
        ctaLabel: "Play",
        completed: handsDone,
        autoTracked: true,
        progressText: `${Math.min(ctx.todayHands, handTarget)} / ${handTarget} hands`,
      },
      {
        id: "int-equity",
        title: "Run a Range vs Range Drill",
        subtitle: "Test your hand vs villain's opening range on a wet flop",
        category: "tool",
        href: "/tools/equity",
        ctaLabel: "Open",
        completed: manualDone.has("int-equity"),
        autoTracked: false,
      },
      {
        id: "int-stats",
        title: "Review Today's Mistakes & Blunders",
        subtitle: "Filter errors on Stats and note your biggest EV leak",
        category: "review",
        href: "/stats",
        ctaLabel: "Review",
        completed: manualDone.has("int-stats"),
        autoTracked: false,
      },
    ];
  }

  if (profile.skillLevel === "advanced") {
    const lesson = lessonTaskForTrack(
      "gto-math",
      ctx.completedLessonSlugs,
      ctx.completedLessons,
      dateKey
    );
    return [
      {
        id: `adv-lesson-${lesson.slug}`,
        title: lesson.doneToday
          ? lesson.title
          : lesson.allDone
            ? "Revisit EV/GTO Theory Lesson"
            : lesson.title,
        subtitle: "Deep-dive MDF, realization, alpha & geometric sizing",
        category: "lesson",
        href: lesson.href,
        ctaLabel: lesson.doneToday || lesson.allDone ? "Review" : "Read",
        completed: lesson.doneToday
          ? true
          : lesson.allDone
            ? manualDone.has(`adv-lesson-${lesson.slug}`)
            : false,
        autoTracked: !lesson.allDone || lesson.doneToday,
        progressText: lesson.doneToday
          ? "Completed today"
          : lesson.allDone
            ? "Track complete"
            : "EV/GTO Theory",
      },
      {
        id: "adv-play-gto",
        title: `Play ${handTarget} Hands vs GTO Bots`,
        subtitle: "After-action EV grading against balanced opponents",
        category: "play",
        href: "/play?players=6&advisor=AFTER_ACTION&profile=GTO",
        ctaLabel: "Play",
        completed: handsDone,
        autoTracked: true,
        progressText: `${Math.min(ctx.todayHands, handTarget)} / ${handTarget} hands`,
      },
      {
        id: "adv-charts-3b",
        title: "Audit 3-Bet & 4-Bet+ Charts",
        subtitle: "Check mixed-frequency defends across late positions",
        category: "tool",
        href: "/tools/charts",
        ctaLabel: "Open",
        completed: manualDone.has("adv-charts-3b"),
        autoTracked: false,
      },
      {
        id: "adv-stats-hud",
        title: "Check Street EV Loss & HUD Gaps",
        subtitle: "Compare VPIP/PFR/AF & Fold-to-Bet vs GTO baselines",
        category: "review",
        href: "/stats",
        ctaLabel: "Review",
        completed: manualDone.has("adv-stats-hud"),
        autoTracked: false,
      },
    ];
  }

  // Sharp / Grinder
  const accMet = ctx.todayDecisions >= 10 && ctx.todayAccuracyPct >= 80;
  return [
    {
      id: "sharp-play-vol",
      title: `Grind ${handTarget} Hands vs GTO Lineup`,
      subtitle: "High-volume disciplined session with post-action EV grading",
      category: "play",
      href: "/play?players=6&advisor=AFTER_ACTION&profile=GTO",
      ctaLabel: "Play",
      completed: handsDone,
      autoTracked: true,
      progressText: `${Math.min(ctx.todayHands, handTarget)} / ${handTarget} hands`,
    },
    {
      id: "sharp-accuracy",
      title: "Hit ≥ 80% Advisor Accuracy Today",
      subtitle: "Across at least 10 graded decisions today",
      category: "review",
      href: "/play?players=6&advisor=AFTER_ACTION&profile=GTO",
      ctaLabel: "Train",
      completed: accMet,
      autoTracked: true,
      progressText:
        ctx.todayDecisions > 0
          ? `${ctx.todayAccuracyPct.toFixed(0)}% (${ctx.todayDecisions}/10 decs)`
          : "0 / 10 decs",
    },
    {
      id: "sharp-multiway",
      title: "Stress-Test a Multiway Equity Spot",
      subtitle: "Model blockers & weighted ranges in Equity Calculator",
      category: "tool",
      href: "/tools/equity",
      ctaLabel: "Open",
      completed: manualDone.has("sharp-multiway"),
      autoTracked: false,
    },
    {
      id: "sharp-export",
      title: "Review Leaks & Share a Tough Hand",
      subtitle: "Audit EV lost per decision or export a hand screenshot",
      category: "review",
      href: "/stats",
      ctaLabel: "Review",
      completed: manualDone.has("sharp-export"),
      autoTracked: false,
    },
  ];
}

export function useTrainingProfile() {
  const [loaded, setLoaded] = useState(false);
  const [profile, setProfile] = useState<TrainingProfile>(DEFAULT_PROFILE);

  useEffect(() => {
    const stored = readProfile();
    if (stored) {
      setProfile(stored);
    }
    setLoaded(true);
  }, []);

  const updateProfile = useCallback(
    (updater: (prev: TrainingProfile) => TrainingProfile) => {
      setProfile((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        writeProfile(next);
        return next;
      });
    },
    []
  );

  const saveOnboarding = useCallback(
    (skillLevel: SkillLevel, dailyMinutes: DailyMinutes) => {
      updateProfile((prev) => ({
        ...prev,
        skillLevel,
        dailyMinutes,
        completedOnboarding: true,
        createdAt: prev.createdAt || Date.now(),
      }));
    },
    [updateProfile]
  );

  const skipOnboarding = useCallback(() => {
    updateProfile((prev) => ({
      ...prev,
      completedOnboarding: true,
      createdAt: prev.createdAt || Date.now(),
    }));
  }, [updateProfile]);

  const toggleManualTask = useCallback(
    (taskId: string) => {
      const key = todayDateKey();
      updateProfile((prev) => {
        const pruned = pruneManualDates(prev.manualDoneByDate);
        const curList = pruned[key] ?? [];
        const set = new Set(curList);
        if (set.has(taskId)) {
          set.delete(taskId);
        } else {
          set.add(taskId);
        }
        return {
          ...prev,
          manualDoneByDate: {
            ...pruned,
            [key]: Array.from(set),
          },
        };
      });
    },
    [updateProfile]
  );

  const recordFullDayComplete = useCallback(() => {
    const today = todayDateKey();
    const yest = yesterdayDateKey();
    updateProfile((prev) => {
      if (prev.lastFullCompletionDate === today) return prev;
      const nextStreak =
        prev.lastFullCompletionDate === yest ? prev.streakDays + 1 : 1;
      return {
        ...prev,
        streakDays: nextStreak,
        lastFullCompletionDate: today,
      };
    });
  }, [updateProfile]);

  const resetOnboarding = useCallback(() => {
    updateProfile((prev) => ({ ...prev, completedOnboarding: false }));
  }, [updateProfile]);

  return {
    loaded,
    profile,
    saveOnboarding,
    skipOnboarding,
    toggleManualTask,
    recordFullDayComplete,
    resetOnboarding,
  };
}
