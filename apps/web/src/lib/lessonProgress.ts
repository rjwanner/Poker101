"use client";

import { useCallback, useEffect, useState } from "react";
import { LESSONS } from "@/content/lessons";

const STORAGE_KEY = "holdemlab.lessonProgress.v1";
const SYNC_EVENT = "holdemlab-progress";
const VALID_SLUGS = new Set(LESSONS.map((l) => l.slug));

function readStorage(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeStorage(next: Record<string, string>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(SYNC_EVENT));
  } catch {
    // Ignore storage errors (private browsing, quota, etc.)
  }
}

export function loadLessonProgressMap(): Record<string, string> {
  return readStorage();
}

export function mergeLessonProgressMap(
  incoming: Record<string, string>
): number {
  if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) {
    return 0;
  }
  const current = readStorage();
  const next = { ...current };
  let addedOrUpdated = 0;
  for (const [slug, completedAt] of Object.entries(incoming)) {
    if (!VALID_SLUGS.has(slug) || typeof completedAt !== "string") continue;
    const dt = new Date(completedAt);
    if (!Number.isFinite(dt.getTime())) continue;
    if (!next[slug]) {
      next[slug] = completedAt;
      addedOrUpdated++;
    }
  }
  if (addedOrUpdated > 0) {
    writeStorage(next);
  }
  return addedOrUpdated;
}

export function useLessonProgress() {
  const [completed, setCompleted] = useState<Record<string, string>>({});

  useEffect(() => {
    setCompleted(readStorage());
    const sync = () => setCompleted(readStorage());
    window.addEventListener(SYNC_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SYNC_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const isCompleted = useCallback(
    (slug: string) => Boolean(completed[slug]),
    [completed]
  );

  const toggleComplete = useCallback((slug: string) => {
    setCompleted((prev) => {
      const next = { ...prev };
      if (next[slug]) {
        delete next[slug];
      } else {
        next[slug] = new Date().toISOString();
      }
      writeStorage(next);
      return next;
    });
  }, []);

  const markComplete = useCallback((slug: string) => {
    setCompleted((prev) => {
      if (prev[slug]) return prev;
      const next = { ...prev, [slug]: new Date().toISOString() };
      writeStorage(next);
      return next;
    });
  }, []);

  return {
    completed,
    isCompleted,
    toggleComplete,
    markComplete,
    completedCount: Object.keys(completed).length,
  };
}
