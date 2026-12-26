import type { Seat } from "../engine/seat";
import type { Table, TableListener } from "../engine/table";
import { type Action, isAggressiveAction } from "../engine/types";
import { BoardStrength } from "../math/boardStrength";
import { Combos } from "../math/combos";
import { EvMath } from "../math/evMath";
import { HandStrength } from "../math/handStrength";
import { Range } from "../math/range";
import { PreflopCharts } from "./preflopCharts";

/**
 * Maintains an estimated Range for every seat across a hand, narrowing each
 * player's holdings whenever they act based on preflop charts, profile /
 * Bayesian HUD tendencies, pot odds, and postflop board-relative hand strength.
 */
export class RangeTracker implements TableListener {
  private ranges: Range[] = [];

  reset(table: Table): void {
    const n = table.seatCount();
    this.ranges = Array.from({ length: n }, () => Range.all());
  }

  rangeOf(seatIdx: number): Range {
    if (seatIdx < 0 || seatIdx >= this.ranges.length || !this.ranges[seatIdx]) {
      return Range.all();
    }
    return this.ranges[seatIdx].copy();
  }

  liveRangeOf(seatIdx: number, deadLo: number, deadHi: number): Range {
    const r = this.rangeOf(seatIdx).without(deadLo, deadHi);
    if (!r.isEmpty() && r.combos() >= 1.0) {
      return r;
    }
    const fallback = Range.all().without(deadLo, deadHi);
    return fallback.isEmpty() ? Range.all() : fallback;
  }

  onHandStart(table: Table): void {
    this.reset(table);
  }

  onAction(table: Table, action: Action): void {
    if (this.ranges.length !== table.seatCount()) {
      this.reset(table);
    }
    const sIdx = action.seat;
    const t = action.type;
    if (t === "POST_SB" || t === "POST_BB" || t === "FOLD") {
      return;
    }
    const seat = table.seat(sIdx);
    const vpipScale = estimateVpipScale(seat);
    const cur = this.ranges[sIdx];

    const prevRange = this.ranges[sIdx].copy();
    if (action.street === "PREFLOP") {
      this.updatePreflop(table, action, seat, vpipScale, cur);
    } else {
      this.updatePostflop(table, action, seat, cur);
    }

    // Preserve a soft floor from the seat's prior range instead of injecting Range.all() trash nuts.
    if (this.ranges[sIdx].combos() < 12.0 && prevRange.combos() >= 1.0) {
      const bm = table.boardMask();
      const strength =
        action.street === "PREFLOP"
          ? HandStrength.comboStrengths()
          : BoardStrength.get(bm.lo, bm.hi);
      const keepFrac = Math.min(1.0, 12.0 / Math.max(1.0, prevRange.combos()));
      const floor = prevRange.without(bm.lo, bm.hi).topFraction(keepFrac, strength);
      this.ranges[sIdx].addAll(floor);
    }
  }

  private updatePreflop(
    table: Table,
    action: Action,
    seat: Seat,
    vpipScale: number,
    cur: Range
  ): void {
    const n = Math.max(2, table.activeCount());
    const pos = table.positionOf(seat.index);
    const raisesBefore = Math.max(
      0,
      table.preflopRaises() - (isAggressiveAction(action.type) ? 1 : 0)
    );
    const baseOpen = PreflopCharts.rfiChart(n, pos).raiseFreq();

    if (action.type === "CHECK") {
      const top = HandStrength.top(0.08);
      for (let c = 0; c < Combos.COUNT; c++) {
        cur.multiply(c, 1.0 - 0.75 * top.weight(c));
      }
      return;
    }

    if (isAggressiveAction(action.type)) {
      let targetFrac: number;
      if (raisesBefore === 0) {
        targetFrac = clamp(baseOpen * vpipScale, 0.06, 0.88);
      } else if (raisesBefore === 1) {
        const pfrBias = seat.profile
          ? 0.45 + 0.7 * seat.profile.pfrShare
          : 1.0;
        targetFrac = clamp(
          (0.05 + 0.14 * baseOpen) * vpipScale * pfrBias,
          0.03,
          0.28
        );
      } else {
        targetFrac = clamp(0.035 * Math.sqrt(vpipScale), 0.015, 0.1);
      }
      this.ranges[seat.index] = HandStrength.top(targetFrac);
      return;
    }

    // CALL preflop
    if (raisesBefore === 0) {
      const limpTop = clamp(baseOpen * vpipScale * 1.15, 0.12, 0.9);
      const raiseCut = seat.profile
        ? clamp(baseOpen * seat.profile.pfrShare * 0.65, 0.0, 0.2)
        : 0.07;
      const wide = HandStrength.top(limpTop);
      const raised = HandStrength.top(raiseCut);
      for (let c = 0; c < Combos.COUNT; c++) {
        const w = wide.weight(c) * (1.0 - 0.7 * raised.weight(c));
        cur.set(c, Math.max(0.02, w));
      }
    } else {
      let defendFrac: number;
      if (pos === "BB") {
        const openerSeat = table.preflopAggressorSeat();
        const openerPos =
          openerSeat >= 0
            ? table.positionOf(openerSeat)
            : PreflopCharts.defaultOpener(n, pos);
        const vsOpenDefend = PreflopCharts.vsOpenChart(n, "BB", openerPos)
          .continueRange()
          .fraction();
        defendFrac = clamp(vsOpenDefend * vpipScale, 0.16, 0.85);
      } else {
        defendFrac = clamp((0.18 + 0.55 * baseOpen) * vpipScale, 0.07, 0.65);
      }
      const removeTop = seat.profile
        ? clamp(0.04 * seat.profile.pfrShare, 0.0, 0.06)
        : 0.035;
      const def = HandStrength.top(defendFrac);
      const top = HandStrength.top(removeTop);
      for (let c = 0; c < Combos.COUNT; c++) {
        cur.multiply(
          c,
          Math.max(0.05, def.weight(c) * (1.0 - 0.65 * top.weight(c)))
        );
      }
    }
  }

  private updatePostflop(
    table: Table,
    action: Action,
    seat: Seat,
    cur: Range
  ): void {
    const bm = table.boardMask();
    const strength = BoardStrength.get(bm.lo, bm.hi);
    const agg = seat.profile ? seat.profile.aggression : 1.0;
    const bluff = seat.profile ? seat.profile.bluffScale : 1.0;

    switch (action.type) {
      case "CHECK": {
        const cap = clamp(0.35 + 0.2 * agg, 0.25, 0.65);
        for (let c = 0; c < Combos.COUNT; c++) {
          if (strength[c] > 0.85) {
            cur.multiply(c, 1.0 - cap * 0.75);
          }
        }
        break;
      }
      case "CALL": {
        const mdf = EvMath.mdf(
          Math.max(1, action.potBefore - action.toCallBefore),
          action.toCallBefore
        );
        const keep = clamp(
          mdf * (1.0 / (seat.profile ? Math.sqrt(seat.profile.foldScale) : 1.0)),
          0.25,
          0.9
        );
        this.ranges[seat.index] = cur.topFraction(keep, strength);
        break;
      }
      case "BET":
      case "RAISE": {
        const isRaise = action.type === "RAISE";
        const effectiveBet = isRaise
          ? Math.max(1, action.added - action.toCallBefore)
          : action.added;
        const effectivePot = isRaise
          ? Math.max(1, action.potBefore + action.toCallBefore)
          : Math.max(1, action.potBefore);
        const betFrac = effectiveBet / effectivePot;
        let bluffShare = clamp(
          EvMath.bluffShare(effectivePot, effectiveBet) * bluff,
          0.08,
          0.55
        );
        let valueFrac = clamp(
          0.38 - 0.14 * Math.min(betFrac, 1.5),
          0.14,
          0.45
        );
        if (isRaise) {
          valueFrac *= 0.62;
          bluffShare *= 0.8;
        }
        const valuePart = cur.topFraction(valueFrac, strength);
        const isRiver = action.street === "RIVER";
        for (let c = 0; c < Combos.COUNT; c++) {
          const vw = valuePart.weight(c);
          let bw = 0;
          if (isRiver) {
            if (strength[c] < 0.3) {
              bw = bluffShare * 0.75 * cur.weight(c);
            } else if (strength[c] < 0.45) {
              bw = bluffShare * 0.12 * cur.weight(c);
            }
          } else {
            if (strength[c] >= 0.35 && strength[c] <= 0.72) {
              bw = bluffShare * 0.55 * cur.weight(c);
            } else if (strength[c] < 0.25) {
              bw = bluffShare * 0.3 * cur.weight(c);
            }
          }
          cur.set(c, Math.min(1.0, Math.max(vw, bw)));
        }
        break;
      }
      default:
        break;
    }
  }
}

function estimateVpipScale(seat: Seat): number {
  const priorScale = seat.profile ? seat.profile.vpipScale : 1.0;
  if (seat.stats.hands < 8) {
    return priorScale;
  }
  const priorVpip = clamp(0.24 * priorScale, 0.1, 0.65);
  const est = seat.stats.vpipEstimate(priorVpip);
  return clamp(est / 0.24, 0.45, 2.6);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
