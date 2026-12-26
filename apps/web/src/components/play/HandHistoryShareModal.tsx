"use client";

import { useEffect, useState } from "react";
import {
  formatHandHistoryText,
  renderHandHistoryPng,
  type HandHistoryExportData,
} from "@/lib/handHistoryImage";
import { saveOrShareImage } from "@/lib/platformBridge";
import { usePreferences } from "../PreferencesProvider";

interface HandHistoryShareModalProps {
  open: boolean;
  data: HandHistoryExportData | null;
  onClose: () => void;
}

export function HandHistoryShareModal({
  open,
  data,
  onClose,
}: HandHistoryShareModalProps) {
  const { fourColorDeck } = usePreferences();
  const [showArchetypes, setShowArchetypes] = useState(true);
  const [includeGrade, setIncludeGrade] = useState(true);
  const [pngUrl, setPngUrl] = useState("");
  const [sharing, setSharing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !data) {
      setPngUrl("");
      return;
    }
    const url = renderHandHistoryPng(data, {
      fourColorDeck,
      showArchetypes,
      includeGrade,
    });
    setPngUrl(url);
    setFeedback(null);
  }, [open, data, fourColorDeck, showArchetypes, includeGrade]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !data) return null;

  const handleSharePng = async () => {
    if (!pngUrl) return;
    setSharing(true);
    setFeedback(null);
    try {
      const outcome = await saveOrShareImage(
        `holdemlab_hand_${data.handNumber}.png`,
        pngUrl
      );
      setFeedback(
        outcome === "shared"
          ? "Share sheet opened!"
          : `Saved holdemlab_hand_${data.handNumber}.png`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!/abort|cancel/i.test(msg)) {
        setFeedback("Could not share screenshot. Please try again.");
      }
    } finally {
      setSharing(false);
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(formatHandHistoryText(data));
      setFeedback("Copied text hand history!");
    } catch {
      setFeedback("Could not access clipboard.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Share Hand History Screenshot"
    >
      <div
        className="animate-sheet-up flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[var(--border)] bg-[var(--panel)] pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 justify-center py-2 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-white/25" />
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] px-4 pb-3 pt-1 sm:pt-4">
          <div>
            <h2 className="text-base font-bold text-white">
              Share Hand #{data.handNumber}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {data.inProgress
                ? `Snapshot up to ${data.currentStreetLabel} with live stacks & bets`
                : "Complete hand history with stacks, bets & outcome"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--text-muted)] hover:text-white"
            aria-label="Close share dialog"
          >
            ✕
          </button>
        </div>

        {/* Toggle options */}
        <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-[var(--border)]/60 bg-[var(--bg)]/50 px-4 py-2 text-xs">
          <label className="flex cursor-pointer items-center gap-1.5 text-[var(--text)]">
            <input
              type="checkbox"
              checked={showArchetypes}
              onChange={(e) => setShowArchetypes(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            Bot Tags
          </label>
          <label className="flex cursor-pointer items-center gap-1.5 text-[var(--text)]">
            <input
              type="checkbox"
              checked={includeGrade}
              onChange={(e) => setIncludeGrade(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            Include Advisor Grade
          </label>
          {feedback && (
            <span className="ml-auto font-medium text-[var(--green)]">
              {feedback}
            </span>
          )}
        </div>

        {/* Rendered PNG Preview */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          {pngUrl ? (
            <img
              src={pngUrl}
              alt={`Hand #${data.handNumber} history screenshot`}
              className="h-auto w-full rounded-xl border border-[var(--border)] shadow-lg"
            />
          ) : (
            <div className="flex h-48 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text-muted)]">
              Generating screenshot...
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] px-4 py-3">
          <button
            type="button"
            onClick={() => void handleCopyText()}
            className="min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--panel-alt)] px-4 py-2 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
          >
            Copy Text
          </button>
          <button
            type="button"
            disabled={sharing || !pngUrl}
            onClick={() => void handleSharePng()}
            className="min-h-[42px] flex-1 rounded-xl bg-[var(--green)] px-5 py-2 text-sm font-bold text-[#0c1a12] shadow-md transition-colors hover:bg-[#38c97f] disabled:opacity-50 sm:flex-none"
          >
            {sharing ? "Preparing..." : "Share / Save Screenshot"}
          </button>
        </div>
      </div>
    </div>
  );
}
