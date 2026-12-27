"use client";

import {
  BOT_PROFILE_LIST,
  copySettings,
  type AdvisorMode,
  type BotProfileId,
  type GameSettings,
} from "@holdem/poker-engine";
import { useEffect, useState } from "react";
import { DevResetControl } from "../DevResetControl";
import { usePreferences } from "../PreferencesProvider";

interface SettingsModalProps {
  open: boolean;
  current: GameSettings;
  onApply: (next: GameSettings) => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  current,
  onApply,
  onClose,
}: SettingsModalProps) {
  const { fourColorDeck, setFourColorDeck } = usePreferences();
  const [draft, setDraft] = useState<GameSettings>(() => copySettings(current));
  const [localFourColor, setLocalFourColor] = useState(fourColorDeck);

  useEffect(() => {
    if (open) {
      setDraft(copySettings(current));
      setLocalFourColor(fourColorDeck);
    }
  }, [open, current, fourColorDeck]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const setProfile = (seatIdx: number, id: BotProfileId) => {
    setDraft((prev) => {
      const profiles = prev.profiles.slice();
      profiles[seatIdx] = id;
      return { ...prev, profiles };
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Table and Trainer Settings"
    >
      <div
        className="animate-sheet-up max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-[var(--border)] bg-[var(--panel)] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl sm:max-h-[90vh] sm:rounded-xl sm:p-5 sm:pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-2 flex justify-center sm:hidden">
          <span className="h-1 w-10 rounded-full bg-white/25" />
        </div>
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
          <div>
            <h2 className="text-base font-bold text-white">
              Table &amp; Trainer Settings
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Applying starts a fresh table with the selected configuration.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--text-muted)] hover:bg-[var(--panel-alt)] hover:text-white"
            aria-label="Close settings"
          >
            ✕
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-xs">
            <span className="font-medium text-[var(--text-muted)]">Your Name</span>
            <input
              type="text"
              value={draft.heroName}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, heroName: e.target.value }))
              }
              className="w-full rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 py-1.5 text-white focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-medium text-[var(--text-muted)]">
              Advisor Mode
            </span>
            <select
              value={draft.advisorMode}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  advisorMode: e.target.value as AdvisorMode,
                }))
              }
              className="w-full rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 py-1.5 text-white focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="LIVE">Live hints (before you act)</option>
              <option value="AFTER_ACTION">Feedback after each decision</option>
              <option value="OFF">Off</option>
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-medium text-[var(--text-muted)]">
              Players (2–9):{" "}
              <strong className="font-mono text-white">{draft.numPlayers}</strong>
            </span>
            <input
              type="range"
              min={2}
              max={9}
              step={1}
              value={draft.numPlayers}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  numPlayers: Number(e.target.value),
                }))
              }
              className="w-full"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-medium text-[var(--text-muted)]">
              Starting Stack:{" "}
              <strong className="font-mono text-white">
                {draft.startingStackBb} BB
              </strong>
            </span>
            <input
              type="range"
              min={20}
              max={300}
              step={10}
              value={draft.startingStackBb}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  startingStackBb: Number(e.target.value),
                }))
              }
              className="w-full"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-medium text-[var(--text-muted)]">
              Equity MC Iterations:{" "}
              <strong className="font-mono text-white">
                {draft.equityIterations.toLocaleString()}
              </strong>
            </span>
            <input
              type="range"
              min={1000}
              max={25000}
              step={1000}
              value={draft.equityIterations}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  equityIterations: Number(e.target.value),
                }))
              }
              className="w-full"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-medium text-[var(--text-muted)]">
              Bot Action Delay:{" "}
              <strong className="font-mono text-white">
                {draft.botDelayMs} ms
              </strong>
            </span>
            <input
              type="range"
              min={0}
              max={2000}
              step={50}
              value={draft.botDelayMs}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  botDelayMs: Number(e.target.value),
                }))
              }
              className="w-full"
            />
          </label>
        </div>

        {/* Toggles */}
        <div className="mt-4 grid gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)]/50 p-3 text-xs sm:grid-cols-2">
          <label
            className={`flex items-center gap-2 text-[var(--text)] ${
              draft.resetStacksEachHand
                ? "cursor-not-allowed opacity-50"
                : "cursor-pointer"
            }`}
          >
            <input
              type="checkbox"
              disabled={Boolean(draft.resetStacksEachHand)}
              checked={draft.autoRebuy}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, autoRebuy: e.target.checked }))
              }
              className="accent-[var(--accent)]"
            />
            Auto-rebuy when below 1 BB
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-[var(--text)]">
            <input
              type="checkbox"
              checked={Boolean(draft.resetStacksEachHand)}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  resetStacksEachHand: e.target.checked,
                }))
              }
              className="accent-[var(--accent)]"
            />
            Reset stacks after each hand ({draft.startingStackBb} BB)
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-[var(--text)]">
            <input
              type="checkbox"
              checked={draft.autoDeal}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, autoDeal: e.target.checked }))
              }
              className="accent-[var(--accent)]"
            />
            Auto-deal next hand
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-[var(--text)]">
            <input
              type="checkbox"
              checked={draft.showBotCards}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  showBotCards: e.target.checked,
                }))
              }
              className="accent-[var(--accent)]"
            />
            Show bot hole cards (study mode)
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-[var(--text)]">
            <input
              type="checkbox"
              checked={localFourColor}
              onChange={(e) => setLocalFourColor(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            4-color deck (green ♣, blue ♦)
          </label>
        </div>

        {/* Per-seat opponent profiles */}
        <div className="mt-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Opponent Archetypes (Seats 1–8)
          </h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {Array.from({ length: 8 }, (_, k) => k + 1).map((seatIdx) => {
              const disabled = seatIdx >= draft.numPlayers;
              const selectedId = (draft.profiles[seatIdx] ?? "GTO") as BotProfileId;
              const def =
                BOT_PROFILE_LIST.find((p) => p.id === selectedId) ??
                BOT_PROFILE_LIST[0];
              return (
                <div
                  key={seatIdx}
                  className={`rounded-lg border border-[var(--border)] bg-[var(--bg)]/50 p-2 ${
                    disabled ? "opacity-35" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-muted)]">
                      Seat {seatIdx}
                    </span>
                    <select
                      disabled={disabled}
                      value={selectedId}
                      onChange={(e) =>
                        setProfile(seatIdx, e.target.value as BotProfileId)
                      }
                      className="rounded border border-[var(--border)] bg-[var(--panel-alt)] px-2 py-1 text-xs text-white focus:border-[var(--accent)] focus:outline-none disabled:cursor-not-allowed"
                    >
                      {BOT_PROFILE_LIST.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.displayName} ({p.shortName})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mt-1 truncate text-[10px] text-[var(--text-muted)]">
                    {def.targetStatsText}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-4">
          <DevResetControl />
        </div>

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border)] px-3.5 py-2 text-xs font-medium text-[var(--text-muted)] hover:text-white"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              setFourColorDeck(localFourColor);
              onApply({
                ...draft,
                heroName: draft.heroName.trim() || "You",
              });
              onClose();
            }}
            className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2c86d6]"
          >
            Apply &amp; Start New Table
          </button>
        </div>
      </div>
    </div>
  );
}
