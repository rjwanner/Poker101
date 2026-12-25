/** A main pot or side pot and the seats eligible to win it. */
export interface Pot {
  readonly amount: number;
  readonly eligible: number[];
}

/**
 * Builds main and side pots from each seat's total contribution.
 * Folded players' chips stay in the pots, but they cannot win them.
 * A pot with a single eligible player is an uncalled bet returned to that player.
 */
export function buildPots(committed: readonly number[], contesting: readonly boolean[]): Pot[] {
  const rem = committed.slice();
  const pots: Pot[] = [];
  while (true) {
    let level = Number.POSITIVE_INFINITY;
    for (let i = 0; i < rem.length; i++) {
      if (contesting[i] && rem[i] > 0 && rem[i] < level) {
        level = rem[i];
      }
    }
    if (level === Number.POSITIVE_INFINITY) {
      let left = 0;
      for (let i = 0; i < rem.length; i++) {
        left += rem[i];
        rem[i] = 0;
      }
      if (left > 0 && pots.length > 0) {
        const last = pots.pop()!;
        pots.push({ amount: last.amount + left, eligible: last.eligible });
      }
      break;
    }
    let amount = 0;
    const eligible: number[] = [];
    for (let i = 0; i < rem.length; i++) {
      const take = Math.min(rem[i], level);
      if (take > 0) {
        amount += take;
        rem[i] -= take;
        if (contesting[i]) {
          eligible.push(i);
        }
      }
    }
    const prev = pots.length > 0 ? pots[pots.length - 1] : null;
    if (
      prev &&
      prev.eligible.length === eligible.length &&
      prev.eligible.every((s, idx) => s === eligible[idx])
    ) {
      pots.pop();
      pots.push({ amount: prev.amount + amount, eligible });
    } else {
      pots.push({ amount, eligible });
    }
  }
  return pots;
}
