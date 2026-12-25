"use client";

import { STREET_INFO, Table, type Seat } from "@holdem/poker-engine";
import { CardStrip, PlayingCard } from "../poker/PlayingCard";

export interface TableRenderSeat {
  index: number;
  name: string;
  position: string;
  profileShort: string | null;
  human: boolean;
  stack: number;
  streetBet: number;
  folded: boolean;
  allIn: boolean;
  hasCards: boolean;
  showCards: boolean;
  hole: [string | null, string | null];
  lastActionText: string;
  isButton: boolean;
  isActing: boolean;
}

export interface TableViewState {
  handNumber: number;
  street: keyof typeof STREET_INFO;
  board: string[];
  totalPot: number;
  pots: { amount: number; eligibleCount: number }[];
  seats: TableRenderSeat[];
  showBotCards: boolean;
  banner: string;
}

export function extractTableViewState(
  table: Table,
  showBotCards: boolean,
  banner: string
): TableViewState {
  const n = table.seatCount();
  const btn = table.buttonSeat();
  const actor = table.isHandInProgress() ? table.actingSeat() : -1;

  const seats: TableRenderSeat[] = [];
  for (let i = 0; i < n; i++) {
    const s: Seat = table.seat(i);
    seats.push({
      index: s.index,
      name: s.name,
      position: table.positionOf(i),
      profileShort: s.profile ? s.profile.shortName : null,
      human: s.human,
      stack: s.stack,
      streetBet: s.streetBet,
      folded: s.folded,
      allIn: s.allIn,
      hasCards: s.hasCards,
      showCards: s.showCards,
      hole: [
        s.hole[0] ? s.hole[0].toString() : null,
        s.hole[1] ? s.hole[1].toString() : null,
      ],
      lastActionText: s.lastActionText,
      isButton: i === btn,
      isActing: i === actor,
    });
  }

  return {
    handNumber: table.handNumber(),
    street: table.street(),
    board: table.board().map((c) => c.toString()),
    totalPot: table.totalPot(),
    pots: table.pots().map((p) => ({
      amount: p.amount,
      eligibleCount: p.eligible.length,
    })),
    seats,
    showBotCards,
    banner,
  };
}

interface SeatCoord {
  leftPct: number;
  topPct: number;
  betLeftPct: number;
  betTopPct: number;
}

function seatPosition(idx: number, total: number): SeatCoord {
  // Hero (idx = 0) anchored at bottom (90°); opponents distributed clockwise.
  const angle = Math.PI / 2 + (idx / total) * Math.PI * 2;
  const rx = total >= 7 ? 43 : 41.5;
  const ry = total === 2 ? 38.5 : 39.5;
  const betRx = total >= 7 ? 27.5 : 26.5;
  const betRy = total >= 7 ? 24 : 23.5;
  return {
    leftPct: 50 + rx * Math.cos(angle),
    topPct: 50 + ry * Math.sin(angle),
    betLeftPct: 50 + betRx * Math.cos(angle),
    betTopPct: 50 + betRy * Math.sin(angle),
  };
}

function archetypeAccentClass(shortName: string | null): string {
  switch (shortName) {
    case "GTO":
      return "border-[var(--accent)]/40 bg-[var(--accent)]/15 text-[#93c5fd]";
    case "TAG":
      return "border-[var(--green)]/40 bg-[var(--green)]/15 text-[#86efac]";
    case "LAG":
      return "border-[var(--purple)]/40 bg-[var(--purple)]/15 text-[#d8b4fe]";
    case "NIT":
      return "border-slate-400/35 bg-slate-500/20 text-slate-300";
    case "STN":
      return "border-[var(--gold)]/40 bg-[var(--gold)]/15 text-[#fde68a]";
    case "MAN":
      return "border-[var(--red)]/40 bg-[var(--red)]/15 text-[#fca5a5]";
    default:
      return "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)]";
  }
}

function actionBadgeColor(text: string): string {
  const lower = text.toLowerCase();
  if (lower.startsWith("fold")) return "border-[var(--red)]/50 bg-[var(--red)]/20 text-[#fca5a5]";
  if (lower.startsWith("all-in")) return "border-[var(--gold)]/70 bg-[var(--gold)]/20 text-[#fde68a]";
  if (lower.startsWith("raise") || lower.startsWith("bet")) {
    return "border-[var(--orange)]/60 bg-[var(--orange)]/20 text-[#fdba74]";
  }
  if (lower.startsWith("call")) return "border-[var(--accent)]/60 bg-[var(--accent)]/20 text-[#93c5fd]";
  if (lower.startsWith("check")) return "border-[var(--green)]/50 bg-[var(--green)]/15 text-[#86efac]";
  return "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)]";
}

interface PokerTableViewProps {
  state: TableViewState;
  canDeal?: boolean;
  onDeal?: () => void;
}

export function PokerTableView({
  state,
  canDeal = false,
  onDeal,
}: PokerTableViewProps) {
  const total = state.seats.length;
  const compact = total >= 8;

  return (
    <div className="no-callout relative w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-[#0b0f14] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] sm:p-4">
      <div className="relative mx-auto aspect-[4/5] w-full max-w-[900px] min-h-[400px] sm:aspect-[16/10] sm:min-h-[350px]">
        {/* Outer shadow & wooden rail */}
        <div
          className="absolute inset-x-[4%] inset-y-[6%] rounded-[999px] shadow-[0_22px_50px_rgba(0,0,0,0.72),0_0_0_1px_rgba(255,255,255,0.06)]"
          style={{
            background:
              "linear-gradient(180deg, #6e4e35 0%, #4b3321 55%, #342215 100%)",
          }}
        >
          {/* Subtle golden inner rail trim */}
          <div
            className="absolute inset-[7px] rounded-[999px] border border-[#eab83e]/30 sm:inset-[10px]"
            style={{
              background:
                "radial-gradient(ellipse at 50% 38%, #258057 0%, #17563c 62%, #0d3324 100%)",
              boxShadow: "inset 0 8px 26px rgba(0,0,0,0.45)",
            }}
          >
            {/* Subtle inner betting line */}
            <div className="pointer-events-none absolute inset-[12%] rounded-[999px] border border-white/15" />

            {/* Subtle watermark */}
            <div className="pointer-events-none absolute inset-x-0 bottom-[21%] hidden text-center text-[10px] font-bold tracking-[0.22em] text-white/15 sm:block">
              TEXAS HOLD&apos;EM · EV &amp; GTO TRAINER
            </div>
          </div>
        </div>

        {/* Center Board & Pot */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5">
          {state.pots.length > 1 && (
            <div className="rounded-full bg-black/60 px-2.5 py-0.5 text-[10px] font-medium text-[var(--text)] backdrop-blur-xs tabular-nums">
              {state.pots
                .map(
                  (p, i) =>
                    `${i === 0 ? "Main" : `Side ${i}`} ${Table.formatBb(p.amount)}`
                )
                .join("  ·  ")}
            </div>
          )}

          <div className="rounded-full border border-[var(--gold)]/70 bg-black/75 px-3.5 py-0.5 font-mono text-xs font-bold text-[var(--gold)] shadow-lg backdrop-blur-xs tabular-nums sm:text-sm">
            POT {Table.formatBb(state.totalPot)}
          </div>

          <CardStrip
            cards={state.board}
            slots={5}
            size="sm"
            className="scale-90 sm:scale-100"
          />

          <div className="text-[10px] font-semibold tracking-wide text-white/80 sm:text-xs">
            {state.handNumber > 0
              ? `Hand #${state.handNumber} · ${STREET_INFO[state.street].label}`
              : "Ready to deal"}
          </div>

          {state.banner && (
            <div className="max-w-[78%] truncate rounded-full border border-[var(--green)]/60 bg-black/80 px-3.5 py-1 text-[11px] font-semibold text-[#86efac] shadow-lg backdrop-blur-xs sm:text-xs">
              {state.banner}
            </div>
          )}

          {canDeal && onDeal && (
            <button
              type="button"
              onClick={onDeal}
              className="pointer-events-auto mt-1 inline-flex items-center gap-2 rounded-full border border-emerald-300/40 bg-[var(--green)] px-5 py-1.5 text-xs font-bold text-[#0a1911] shadow-[0_6px_20px_rgba(46,184,114,0.38)] transition-all hover:scale-[1.03] hover:bg-[#38c97f] active:scale-[0.98]"
            >
              <span>Deal Hand</span>
              <span className="rounded bg-black/15 px-1.5 py-px font-mono text-[10px] font-bold">
                N
              </span>
            </button>
          )}
        </div>

        {/* Street bet chips */}
        {state.seats.map((seat, i) => {
          if (seat.streetBet <= 0) return null;
          const pos = seatPosition(i, total);
          return (
            <div
              key={`bet-${seat.index}`}
              className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${pos.betLeftPct}%`, top: `${pos.betTopPct}%` }}
            >
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--gold)]/65 bg-black/80 px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--gold)] shadow-md backdrop-blur-xs tabular-nums">
                <span className="h-2 w-2 rounded-full bg-[var(--gold)] ring-1 ring-black/40" />
                {Table.formatBb(seat.streetBet)}
              </span>
            </div>
          );
        })}

        {/* Radial Seat Pods */}
        {state.seats.map((seat, i) => {
          const pos = seatPosition(i, total);
          const reveal =
            seat.hasCards &&
            (seat.human || seat.showCards || state.showBotCards);
          const cardSize = seat.human ? "md" : "xs";

          return (
            <div
              key={`seat-${seat.index}`}
              className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${pos.leftPct}%`, top: `${pos.topPct}%` }}
            >
              <div className="relative flex flex-col items-center">
                {/* Hole cards */}
                <div
                  className={`flex items-center gap-0.5 transition-opacity ${
                    seat.human ? "-mb-2.5 drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]" : "-mb-2"
                  } ${seat.folded ? "opacity-30 grayscale" : ""}`}
                >
                  {seat.hasCards ? (
                    <>
                      <PlayingCard
                        card={reveal ? seat.hole[0] : null}
                        faceDown={!reveal}
                        size={cardSize}
                        dimmed={seat.folded}
                      />
                      <PlayingCard
                        card={reveal ? seat.hole[1] : null}
                        faceDown={!reveal}
                        size={cardSize}
                        dimmed={seat.folded}
                      />
                    </>
                  ) : (
                    <div className={seat.human ? "h-[62px]" : "h-[32px]"} />
                  )}
                </div>

                {/* Seat plate */}
                <div
                  className={`relative rounded-xl border bg-[#121720]/90 px-2 py-1 text-center shadow-[0_10px_24px_rgba(0,0,0,0.55)] backdrop-blur-sm transition-all sm:px-2.5 sm:py-1.5 ${
                    compact ? "min-w-[78px] sm:min-w-[104px]" : "min-w-[88px] sm:min-w-[122px]"
                  } ${
                    seat.isActing
                      ? "border-[var(--gold)] ring-2 ring-[var(--gold)]/70 shadow-[0_0_20px_rgba(234,184,62,0.28)]"
                      : seat.human
                        ? "border-[var(--accent)]/80"
                        : "border-white/15"
                  } ${seat.folded ? "opacity-60" : ""}`}
                >
                  {/* Acting indicator dot */}
                  {seat.isActing && (
                    <span
                      className="absolute -left-1.5 -top-1.5 h-3 w-3 rounded-full bg-[var(--gold)] ring-2 ring-[#121720] animate-pulse"
                      title="Acting now"
                    />
                  )}

                  {/* Dealer Button */}
                  {seat.isButton && (
                    <span
                      className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full border border-neutral-400 bg-white text-[10px] font-black text-neutral-900 shadow"
                      title="Dealer Button"
                    >
                      D
                    </span>
                  )}

                  <div className="flex items-center justify-center gap-1">
                    <span className="max-w-[70px] truncate text-[10px] font-bold text-white sm:text-[11px]">
                      {seat.name}
                    </span>
                    {seat.position !== "-" && (
                      <span className="rounded bg-[var(--panel-alt)] px-1 py-px font-mono text-[9px] font-semibold text-[var(--accent)]">
                        {seat.position}
                      </span>
                    )}
                  </div>

                  <div className="mt-0.5 flex items-center justify-center gap-1.5 font-mono text-[10px] tabular-nums sm:text-[11px]">
                    <span className="font-semibold text-[var(--gold)]">
                      {Table.formatBb(seat.stack)}
                    </span>
                    {seat.profileShort && !seat.human && (
                      <span
                        className={`hidden rounded border px-1 py-px text-[8px] font-bold uppercase tracking-wide sm:inline ${archetypeAccentClass(
                          seat.profileShort
                        )}`}
                      >
                        {seat.profileShort}
                      </span>
                    )}
                  </div>
                </div>

                {/* Last action badge */}
                {seat.lastActionText && (
                  <span
                    className={`mt-1 whitespace-nowrap rounded-full border px-1.5 py-px text-[9px] font-semibold shadow-sm ${actionBadgeColor(
                      seat.lastActionText
                    )}`}
                  >
                    {seat.lastActionText}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
