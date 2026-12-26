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
  const [activeSuit, setActiveSuit] = useState<number>(3);

  useEffect(() => {
    if (open) {
      const blocked = new Set(disabledCards.map((c) => c.toLowerCase()));
      setSelected(
        initialCards
          .filter((c) => !blocked.has(c.toLowerCase()))
          .slice(0, maxCards)
      );
    }
  }, [open, initialCards, disabledCards, maxCards]);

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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="animate-sheet-up max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-[var(--border)] bg-[var(--panel)] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-xl sm:p-5 sm:pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-2 flex justify-center sm:hidden">
          <span className="h-1 w-10 rounded-full bg-white/25" />
        </div>
        <div className="mb-3 flex items-center justify-between gap-2 sm:mb-4">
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

        {/* Mobile zero-scroll suit tabs + 5-col rank buttons */}
        <div className="space-y-3 sm:hidden">
          <div className="grid grid-cols-4 gap-1.5">
            {SUIT_ROWS.map((suit) => {
              const sample = Card.ofRankSuit(12, suit);
              const count = selected.filter(
                (code) => code.slice(1).toLowerCase() === sample.suitChar.toLowerCase()
              ).length;
              const isSuitActive = activeSuit === suit;
              return (
                <button
                  key={suit}
                  type="button"
                  onClick={() => setActiveSuit(suit)}
                  className={`flex h-11 items-center justify-center gap-1.5 rounded-xl border text-base font-bold transition-all ${
                    isSuitActive
                      ? "border-[var(--accent)] bg-[#f8f9fb] ring-2 ring-[var(--accent)]"
                      : "border-[var(--border)] bg-[#e8edf3]"
                  }`}
                  style={{ color: suitColorHex(suit, fourColorDeck) }}
                >
                  <span>{sample.suitSymbol}</span>
                  {count > 0 && (
                    <span className="rounded-full bg-[var(--accent)] px-1.5 py-px font-mono text-[10px] font-bold text-white">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {RANK_COLS.map((rank) => {
              const c = Card.ofRankSuit(rank, activeSuit);
              const code = c.toString();
              const lower = code.toLowerCase();
              const isSelected = selectedSet.has(lower);
              const isDisabled =
                !isSelected &&
                (disabledSet.has(lower) || selected.length >= maxCards);
              const textColor = suitColorHex(activeSuit, fourColorDeck);

              return (
                <button
                  key={code}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => toggleCard(code)}
                  className={`flex h-12 flex-col items-center justify-center rounded-lg border text-sm font-bold transition-all ${
                    isSelected
                      ? "border-[var(--accent)] bg-[#f8f9fb] ring-2 ring-[var(--accent)]"
                      : isDisabled
                        ? "cursor-not-allowed border-[var(--border)]/40 bg-[var(--bg)] opacity-30"
                        : "border-[var(--border)] bg-[#eef2f6] active:scale-95"
                  }`}
                  style={{ color: isDisabled ? "#64748b" : textColor }}
                >
                  <span className="leading-none">
                    {c.rankChar === "T" ? "10" : c.rankChar}
                  </span>
                  <span className="text-[11px] leading-none">
                    {c.suitSymbol}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Desktop 4x13 full-deck matrix */}
        <div className="hidden overflow-x-auto sm:block">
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
