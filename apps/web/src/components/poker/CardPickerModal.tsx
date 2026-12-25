"use client";

import { Card } from "@holdem/poker-engine";
import { useEffect, useState } from "react";
import { usePreferences } from "../PreferencesProvider";
import { suitColorHex } from "./PlayingCard";

interface CardPickerModalProps {
  open: boolean;
  title: string;
  initialCards: string[];
  disabledCards?: string[];
  maxCards: number;
  onApply: (cards: string[]) => void;
  onClose: () => void;
}

const SUIT_ROWS = [3, 2, 1, 0] as const; // Spades, Hearts, Diamonds, Clubs
const RANK_COLS = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0] as const; // A -> 2

export function CardPickerModal({
  open,
  title,
  initialCards,
  disabledCards = [],
  maxCards,
  onApply,
  onClose,
}: CardPickerModalProps) {
  const { fourColorDeck } = usePreferences();
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setSelected(initialCards.slice(0, maxCards));
    }
  }, [open, initialCards, maxCards]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const disabledSet = new Set(disabledCards.map((c) => c.toLowerCase()));
  const selectedSet = new Set(selected.map((c) => c.toLowerCase()));

  const toggleCard = (code: string) => {
    const lower = code.toLowerCase();
    if (selectedSet.has(lower)) {
      setSelected((prev) => prev.filter((c) => c.toLowerCase() !== lower));
      return;
    }
    if (disabledSet.has(lower) || selected.length >= maxCards) {
      return;
    }
    setSelected((prev) => [...prev, code]);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-w-2xl rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4 shadow-2xl sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-white">{title}</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Selected{" "}
              <span className="font-mono font-semibold text-[var(--text)]">
                {selected.length} / {maxCards}
              </span>
              {selected.length > 0 && (
                <span className="ml-2 font-mono text-[var(--accent)]">
                  {selected.join(" ")}
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--text-muted)] hover:bg-[var(--panel-alt)] hover:text-white"
            aria-label="Close card picker"
          >
            ✕
          </button>
        </div>

        <div className="overflow-x-auto">
          <div className="grid min-w-[520px] grid-cols-13 gap-1.5">
            {SUIT_ROWS.map((suit) =>
              RANK_COLS.map((rank) => {
                const c = Card.ofRankSuit(rank, suit);
                const code = c.toString();
                const lower = code.toLowerCase();
                const isSelected = selectedSet.has(lower);
                const isDisabled =
                  !isSelected &&
                  (disabledSet.has(lower) || selected.length >= maxCards);
                const textColor = suitColorHex(suit, fourColorDeck);

                return (
                  <button
                    key={code}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => toggleCard(code)}
                    className={`flex h-11 flex-col items-center justify-center rounded-md border text-xs font-bold transition-all ${
                      isSelected
                        ? "border-[var(--accent)] bg-[#f8f9fb] ring-2 ring-[var(--accent)]"
                        : isDisabled
                          ? "cursor-not-allowed border-[var(--border)]/40 bg-[var(--bg)] opacity-30"
                          : "border-[var(--border)] bg-[#eef2f6] hover:-translate-y-0.5 hover:border-[var(--accent)]"
                    }`}
                    style={{
                      color: isDisabled ? "#64748b" : textColor,
                    }}
                    title={c.longName()}
                  >
                    <span className="leading-none">
                      {c.rankChar === "T" ? "10" : c.rankChar}
                    </span>
                    <span className="text-[11px] leading-none">
                      {c.suitSymbol}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
          <button
            type="button"
            onClick={() => setSelected([])}
            className="rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--text-muted)]"
          >
            Clear
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(selected);
                onClose();
              }}
              className="rounded-lg bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2c86d6]"
            >
              Apply Cards
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
