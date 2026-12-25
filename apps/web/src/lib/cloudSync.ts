"use client";

import type { DecisionGrade, Street } from "@holdem/poker-engine";
import { loadLessonProgressMap, mergeLessonProgressMap } from "./lessonProgress";
import {
  loadAllDecisions,
  loadAllHands,
  loadSavedRanges,
  upsertDecisions,
  upsertHands,
  upsertSavedRanges,
  type SavedRangeRecord,
  type StoredDecisionRecord,
  type StoredHandRecord,
} from "./sessionDb";
import { restRequest, type SupabaseSession } from "./supabaseClient";

const CHUNK_SIZE = 250;

export interface SyncSummary {
  pushedHands: number;
  pushedDecisions: number;
  pushedRanges: number;
  pulledHands: number;
  pulledDecisions: number;
  pulledRanges: number;
  mergedLessons: number;
  syncedAt: string;
}

interface RemoteHandRow {
  id: string;
  user_id: string;
  timestamp: number;
  hand_number: number;
  net_bb: number;
  ev_net_bb: number;
  vpip: boolean;
  pfr: boolean;
  saw_flop: boolean;
  went_to_showdown: boolean;
  won_at_showdown: boolean;
  faced_postflop_bet: number;
  folded_to_postflop_bet: number;
  postflop_bets_raises: number;
  postflop_calls: number;
}

interface RemoteDecisionRow {
  id: string;
  user_id: string;
  timestamp: number;
  hand_number: number;
  street: Street;
  position: string;
  hole_text: string;
  board_text: string;
  pot_bb: number;
  to_call_bb: number;
  equity: number;
  required_equity: number;
  mdf: number;
  chosen_label: string;
  best_label: string;
  chosen_ev_bb: number;
  best_ev_bb: number;
  ev_loss_bb: number;
  grade: DecisionGrade;
  explanation: string;
}

interface RemoteRangeRow {
  id: string;
  user_id: string;
  name: string;
  notation: string;
  updated_at: number;
}

interface RemoteLessonRow {
  user_id: string;
  slug: string;
  completed_at: string;
}

function chunks<T>(arr: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

export async function syncLocalWithCloud(
  session: SupabaseSession
): Promise<SyncSummary> {
  const userId = session.user.id;
  const [localHands, localDecisions, localRanges] = await Promise.all([
    loadAllHands(),
    loadAllDecisions(),
    loadSavedRanges(),
  ]);
  const localLessons = loadLessonProgressMap();

  // 1. Push local records idempotently
  const handRows: RemoteHandRow[] = localHands.map((h) => ({
    id: h.id,
    user_id: userId,
    timestamp: h.timestamp,
    hand_number: h.handNumber,
    net_bb: h.netBb,
    ev_net_bb: h.evNetBb,
    vpip: h.vpip,
    pfr: h.pfr,
    saw_flop: h.sawFlop,
    went_to_showdown: h.wentToShowdown,
    won_at_showdown: h.wonAtShowdown,
    faced_postflop_bet: h.facedPostflopBet,
    folded_to_postflop_bet: h.foldedToPostflopBet,
    postflop_bets_raises: h.postflopBetsRaises,
    postflop_calls: h.postflopCalls,
  }));
  for (const batch of chunks(handRows, CHUNK_SIZE)) {
    await restRequest<void>(session, "hands?on_conflict=id", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify(batch),
    });
  }

  const decisionRows: RemoteDecisionRow[] = localDecisions.map((d) => ({
    id: d.id,
    user_id: userId,
    timestamp: d.timestamp,
    hand_number: d.handNumber,
    street: d.street,
    position: d.position,
    hole_text: d.holeText,
    board_text: d.boardText,
    pot_bb: d.potBb,
    to_call_bb: d.toCallBb,
    equity: d.equity,
    required_equity: d.requiredEquity,
    mdf: d.mdf,
    chosen_label: d.chosenLabel,
    best_label: d.bestLabel,
    chosen_ev_bb: d.chosenEvBb,
    best_ev_bb: d.bestEvBb,
    ev_loss_bb: d.evLossBb,
    grade: d.grade,
    explanation: d.explanation,
  }));
  for (const batch of chunks(decisionRows, CHUNK_SIZE)) {
    await restRequest<void>(session, "decisions?on_conflict=id", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify(batch),
    });
  }

  const rangeRows: RemoteRangeRow[] = localRanges.map((r) => ({
    id: r.id,
    user_id: userId,
    name: r.name,
    notation: r.notation,
    updated_at: r.updatedAt,
  }));
  for (const batch of chunks(rangeRows, CHUNK_SIZE)) {
    await restRequest<void>(session, "saved_ranges?on_conflict=id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(batch),
    });
  }

  const lessonRows: RemoteLessonRow[] = Object.entries(localLessons).map(
    ([slug, completed_at]) => ({
      user_id: userId,
      slug,
      completed_at,
    })
  );
  for (const batch of chunks(lessonRows, CHUNK_SIZE)) {
    await restRequest<void>(
      session,
      "lesson_progress?on_conflict=user_id,slug",
      {
        method: "POST",
        headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
        body: JSON.stringify(batch),
      }
    );
  }

  // 2. Pull cloud records and merge into local storage
  const [remoteHands, remoteDecisions, remoteRanges, remoteLessons] =
    await Promise.all([
      restRequest<RemoteHandRow[]>(session, "hands?select=*&order=timestamp.asc"),
      restRequest<RemoteDecisionRow[]>(
        session,
        "decisions?select=*&order=timestamp.asc"
      ),
      restRequest<RemoteRangeRow[]>(
        session,
        "saved_ranges?select=*&order=updated_at.desc"
      ),
      restRequest<RemoteLessonRow[]>(session, "lesson_progress?select=*"),
    ]);

  const mappedHands: StoredHandRecord[] = (remoteHands ?? []).map((h) => ({
    id: h.id,
    timestamp: Number(h.timestamp),
    handNumber: h.hand_number,
    netBb: h.net_bb,
    evNetBb: h.ev_net_bb,
    vpip: h.vpip,
    pfr: h.pfr,
    sawFlop: h.saw_flop,
    wentToShowdown: h.went_to_showdown,
    wonAtShowdown: h.won_at_showdown,
    facedPostflopBet: h.faced_postflop_bet,
    foldedToPostflopBet: h.folded_to_postflop_bet,
    postflopBetsRaises: h.postflop_bets_raises,
    postflopCalls: h.postflop_calls,
  }));
  await upsertHands(mappedHands);

  const mappedDecisions: StoredDecisionRecord[] = (remoteDecisions ?? []).map(
    (d) => ({
      id: d.id,
      timestamp: Number(d.timestamp),
      handNumber: d.hand_number,
      street: d.street,
      position: d.position,
      holeText: d.hole_text,
      boardText: d.board_text,
      potBb: d.pot_bb,
      toCallBb: d.to_call_bb,
      equity: d.equity,
      requiredEquity: d.required_equity,
      mdf: d.mdf,
      chosenLabel: d.chosen_label,
      bestLabel: d.best_label,
      chosenEvBb: d.chosen_ev_bb,
      bestEvBb: d.best_ev_bb,
      evLossBb: d.ev_loss_bb,
      grade: d.grade,
      explanation: d.explanation,
    })
  );
  await upsertDecisions(mappedDecisions);

  const mappedRanges: SavedRangeRecord[] = (remoteRanges ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    notation: r.notation,
    updatedAt: Number(r.updated_at),
  }));
  await upsertSavedRanges(mappedRanges);

  const lessonMap: Record<string, string> = {};
  for (const row of remoteLessons ?? []) {
    lessonMap[row.slug] = row.completed_at;
  }
  const mergedLessons = mergeLessonProgressMap(lessonMap);

  return {
    pushedHands: localHands.length,
    pushedDecisions: localDecisions.length,
    pushedRanges: localRanges.length,
    pulledHands: mappedHands.length,
    pulledDecisions: mappedDecisions.length,
    pulledRanges: mappedRanges.length,
    mergedLessons,
    syncedAt: new Date().toISOString(),
  };
}
