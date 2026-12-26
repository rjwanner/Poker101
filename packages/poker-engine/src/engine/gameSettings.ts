import { BotProfile, type BotProfileId } from "../strategy/botProfile";

export type AdvisorMode = "LIVE" | "AFTER_ACTION" | "OFF";

export const BIG_BLIND = 100;
export const SMALL_BLIND = 50;

export interface GameSettings {
  numPlayers: number;
  startingStackBb: number;
  autoRebuy: boolean;
  resetStacksEachHand: boolean;
  heroName: string;
  profiles: (BotProfileId | null)[];
  advisorMode: AdvisorMode;
  equityIterations: number;
  botDelayMs: number;
  autoDeal: boolean;
  showBotCards: boolean;
}

export function defaultProfiles(): (BotProfileId | null)[] {
  const cycle: BotProfileId[] = [
    "GTO",
    "TAG",
    "STATION",
    "LAG",
    "NIT",
    "MANIAC",
    "GTO",
    "TAG",
  ];
  const p: (BotProfileId | null)[] = new Array(9).fill(null);
  for (let i = 1; i < 9; i++) {
    p[i] = cycle[(i - 1) % cycle.length];
  }
  return p;
}

export function createDefaultSettings(
  overrides?: Partial<GameSettings>
): GameSettings {
  const base: GameSettings = {
    numPlayers: 6,
    startingStackBb: 100,
    autoRebuy: true,
    resetStacksEachHand: false,
    heroName: "You",
    profiles: defaultProfiles(),
    advisorMode: "AFTER_ACTION",
    equityIterations: 6000,
    botDelayMs: 650,
    autoDeal: false,
    showBotCards: false,
  };
  if (!overrides) {
    return base;
  }
  return {
    ...base,
    ...overrides,
    profiles: overrides.profiles
      ? overrides.profiles.slice()
      : base.profiles.slice(),
  };
}

export function copySettings(s: GameSettings): GameSettings {
  return {
    ...s,
    resetStacksEachHand: Boolean(s.resetStacksEachHand),
    profiles: s.profiles.slice(),
  };
}

export function resolveProfile(id: BotProfileId | null | undefined) {
  return id ? BotProfile[id] : BotProfile.GTO;
}

export function startingStackChips(s: GameSettings): number {
  return s.startingStackBb * BIG_BLIND;
}
