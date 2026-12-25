const NAMES: readonly (readonly string[])[] = [
  [],
  [],
  ["BTN", "BB"],
  ["BTN", "SB", "BB"],
  ["CO", "BTN", "SB", "BB"],
  ["HJ", "CO", "BTN", "SB", "BB"],
  ["UTG", "HJ", "CO", "BTN", "SB", "BB"],
  ["UTG", "LJ", "HJ", "CO", "BTN", "SB", "BB"],
  ["UTG", "UTG+1", "LJ", "HJ", "CO", "BTN", "SB", "BB"],
  ["UTG", "UTG+1", "UTG+2", "LJ", "HJ", "CO", "BTN", "SB", "BB"],
];

/** Position names for 2-9 handed tables, listed in preflop action order. */
export const Positions = {
  names(players: number): string[] {
    const idx = Math.max(2, Math.min(9, players));
    return NAMES[idx].slice();
  },

  playersBehind(players: number, position: string): number {
    const n = Positions.names(players);
    const i = n.indexOf(position);
    return i >= 0 ? n.length - 1 - i : 0;
  },
} as const;
