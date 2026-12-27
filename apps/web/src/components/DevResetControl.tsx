"use client";

import { useState } from "react";
import { factoryResetApp } from "@/lib/sessionDb";

export function DevResetControl() {
  const [confirming, setConfirming] = useState(false);
  const [resetting, setResetting] = useState(false);

  const handleConfirm = async () => {
    if (resetting) return;
    setResetting(true);
    try {
      await factoryResetApp();
    } finally {
      window.location.replace("/");
    }
  };

  return (
    <div className="rounded-lg border border-amber-500/35 bg-amber-500/5 p-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-300">
          Dev / Testing
        </span>
        <span className="font-semibold text-white">Fresh Install Reset</span>
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
        Wipes all local hands, stats, saved ranges, lessons, settings, and
        onboarding so the app restarts like a brand-new install.
      </p>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {confirming ? (
          <>
            <span className="text-[11px] font-medium text-amber-200">
              Wipe all local data and restart onboarding?
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={resetting}
                onClick={() => void handleConfirm()}
                className="rounded-md bg-[var(--red)] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#e55d5d] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {resetting ? "Resetting…" : "Confirm Fresh Reset"}
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={() => setConfirming(false)}
                className="rounded-md border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--text-muted)] hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="rounded-md border border-[var(--red)]/60 bg-[var(--red)]/10 px-3 py-1.5 text-xs font-semibold text-[var(--red)] transition-colors hover:bg-[var(--red)]/20"
          >
            Reset App to Fresh State
          </button>
        )}
      </div>
    </div>
  );
}
