"use client";

import { Card } from "@holdem/poker-engine";
import { useId } from "react";
import { usePreferences } from "../PreferencesProvider";

export type CardSize = "xs" | "sm" | "md" | "lg";

const SIZE_MAP: Record<CardSize, { w: number; h: number }> = {
  xs: { w: 28, h: 40 },
  sm: { w: 38, h: 54 },
  md: { w: 50, h: 70 },
  lg: { w: 64, h: 90 },
};

export function suitColorHex(suit: number, fourColorDeck: boolean): string {
  switch (suit) {
    case 0:
      return fourColorDeck ? "#1a8648" : "#181c24"; // clubs
    case 1:
      return fourColorDeck ? "#246cd4" : "#cc2a2e"; // diamonds
    case 2:
      return "#cc2a2e"; // hearts
    default:
      return "#181c24"; // spades
  }
}

interface PlayingCardProps {
  card?: string | Card | null;
  faceDown?: boolean;
  size?: CardSize;
  dimmed?: boolean;
  onClick?: () => void;
  className?: string;
  title?: string;
}

export function PlayingCard({
  card,
  faceDown = false,
  size = "md",
  dimmed = false,
  onClick,
  className = "",
  title,
}: PlayingCardProps) {
  const { fourColorDeck } = usePreferences();
  const gradId = `cardBackGrad-${useId().replace(/:/g, "")}`;
  const { w, h } = SIZE_MAP[size];

  const parsed =
    typeof card === "string"
      ? card.trim().length >= 2
        ? (() => {
            try {
              return Card.parse(card);
            } catch {
              return null;
            }
          })()
        : null
      : (card ?? null);

  const interactiveCls = onClick
    ? "cursor-pointer transition-transform hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
    : "";

  const handleKeyDown = onClick
    ? (e: React.KeyboardEvent<SVGSVGElement>) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }
    : undefined;

  // Empty dashed slot
  if (!parsed && !faceDown) {
    return (
      <svg
        width={w}
        height={h}
        viewBox="0 0 50 70"
        className={`shrink-0 rounded-md ${interactiveCls} ${className}`}
        onClick={onClick}
        onKeyDown={handleKeyDown}
        tabIndex={onClick ? 0 : undefined}
        role={onClick ? "button" : undefined}
        aria-label={title ?? "Empty card slot"}
      >
        <rect
          x="1"
          y="1"
          width="48"
          height="68"
          rx="6"
          fill="rgba(0,0,0,0.28)"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />
      </svg>
    );
  }

  // Face-down card back
  if (faceDown || !parsed) {
    return (
      <svg
        width={w}
        height={h}
        viewBox="0 0 50 70"
        className={`shrink-0 drop-shadow-md ${interactiveCls} ${dimmed ? "opacity-45" : ""} ${className}`}
        onClick={onClick}
        onKeyDown={handleKeyDown}
        tabIndex={onClick ? 0 : undefined}
        role={onClick ? "button" : undefined}
        aria-label={title ?? "Face-down card"}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#224888" />
            <stop offset="100%" stopColor="#162e5c" />
          </linearGradient>
        </defs>
        <rect
          x="0.75"
          y="0.75"
          width="48.5"
          height="68.5"
          rx="6"
          fill="#ebf0f6"
          stroke="#9aa7b8"
          strokeWidth="1"
        />
        <rect
          x="3.5"
          y="3.5"
          width="43"
          height="63"
          rx="4"
          fill={`url(#${gradId})`}
        />
        <rect
          x="6.5"
          y="6.5"
          width="37"
          height="57"
          rx="2.5"
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1"
        />
      </svg>
    );
  }

  const color = suitColorHex(parsed.suit, fourColorDeck);
  const rank = parsed.rankChar === "T" ? "10" : parsed.rankChar;
  const sym = parsed.suitSymbol;

  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 50 70"
      className={`shrink-0 drop-shadow-md ${interactiveCls} ${dimmed ? "opacity-40" : ""} ${className}`}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      tabIndex={onClick ? 0 : undefined}
      role={onClick ? "button" : undefined}
      aria-label={title ?? parsed.longName()}
    >
      <title>{title ?? parsed.longName()}</title>
      <rect
        x="0.75"
        y="0.75"
        width="48.5"
        height="68.5"
        rx="6"
        fill="#f8f9fb"
        stroke="#b4bcc6"
        strokeWidth="1.2"
      />
      <text
        x="5.5"
        y="19"
        fill={color}
        fontSize={rank === "10" ? "14" : "16"}
        fontWeight="700"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        {rank}
      </text>
      <text
        x="44"
        y="18"
        textAnchor="end"
        fill={color}
        fontSize="13.5"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        {sym}
      </text>
      <text
        x="25"
        y="50"
        textAnchor="middle"
        fill={color}
        fontSize="30"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        {sym}
      </text>
    </svg>
  );
}

interface CardStripProps {
  cards: readonly (string | Card)[];
  slots?: number;
  size?: CardSize;
  onSlotClick?: () => void;
  className?: string;
}

export function CardStrip({
  cards,
  slots,
  size = "sm",
  onSlotClick,
  className = "",
}: CardStripProps) {
  const total = slots ?? cards.length;
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {Array.from({ length: total }, (_, i) => (
        <PlayingCard
          key={i}
          card={cards[i] ?? null}
          size={size}
          onClick={onSlotClick}
        />
      ))}
    </div>
  );
}
