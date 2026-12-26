"use client";

import {
  SessionTracker,
  type DecisionRecord,
  type GameSettings,
} from "@holdem/poker-engine";
import { loadLessonProgressMap, mergeLessonProgressMap } from "./lessonProgress";
import { saveOrShareFile } from "./platformBridge";

export interface StoredHandRecord {
  id: string;
  timestamp: number;
  handNumber: number;
  position?: string;
  netBb: number;
  evNetBb: number;
  vpip: boolean;
  pfr: boolean;
  sawFlop: boolean;
  wentToShowdown: boolean;
  wonAtShowdown: boolean;
  facedPostflopBet: number;
  foldedToPostflopBet: number;
  postflopBetsRaises: number;
  postflopCalls: number;
}

export interface StoredDecisionRecord extends DecisionRecord {
  id: string;
  timestamp: number;
}

export interface SavedRangeRecord {
  id: string;
  name: string;
  notation: string;
  updatedAt: number;
}

export interface PersistedBackup {
  version: 1;
  exportedAt: string;
  hands: StoredHandRecord[];
  decisions: StoredDecisionRecord[];
  savedRanges?: SavedRangeRecord[];
  lessonProgress?: Record<string, string>;
}

const DB_NAME = "holdemlab_db";
const DB_VERSION = 2;
const STORE_HANDS = "hands";
const STORE_DECISIONS = "decisions";
const STORE_META = "meta";
const STORE_RANGES = "saved_ranges";
const SETTINGS_KEY = "game_settings";

// Graceful in-memory fallback when IndexedDB is unavailable (private mode / SSR tests).
let memHands: StoredHandRecord[] = [];
let memDecisions: StoredDecisionRecord[] = [];
let memRanges: SavedRangeRecord[] = [];
let memSettings: GameSettings | null = null;

function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // Fallback RFC-4122 v4-shaped UUID so Postgres uuid columns accept every generated id.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function hasIndexedDb(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_HANDS)) {
        const hands = db.createObjectStore(STORE_HANDS, { keyPath: "id" });
        hands.createIndex("timestamp", "timestamp", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_DECISIONS)) {
        const decs = db.createObjectStore(STORE_DECISIONS, { keyPath: "id" });
        decs.createIndex("timestamp", "timestamp", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(STORE_RANGES)) {
        const ranges = db.createObjectStore(STORE_RANGES, { keyPath: "id" });
        ranges.createIndex("updatedAt", "updatedAt", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open IndexedDB"));
  });
}

function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
        tx.oncomplete = () => db.close();
        tx.onerror = () => {
          db.close();
          reject(tx.error ?? new Error("IndexedDB transaction failed"));
        };
      })
  );
}

async function putBatch<T extends { id: string }>(
  storeName: string,
  rows: readonly T[],
  fallbackMerge: (rows: readonly T[]) => void
): Promise<void> {
  if (rows.length === 0) return;
  if (!hasIndexedDb()) {
    fallbackMerge(rows);
    return;
  }
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      for (const row of rows) {
        store.put(row);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error(`Failed batch upsert into ${storeName}`));
      };
    });
  } catch {
    fallbackMerge(rows);
  }
}

export async function appendHand(
  hand: Omit<StoredHandRecord, "id" | "timestamp">
): Promise<StoredHandRecord> {
  const rec: StoredHandRecord = {
    ...hand,
    id: generateId(),
    timestamp: Date.now(),
  };
  if (!hasIndexedDb()) {
    memHands.push(rec);
    return rec;
  }
  try {
    await withStore(STORE_HANDS, "readwrite", (s) => s.put(rec));
  } catch {
    memHands.push(rec);
  }
  return rec;
}

export async function appendDecision(
  dec: DecisionRecord
): Promise<StoredDecisionRecord> {
  const rec: StoredDecisionRecord = {
    ...dec,
    id: generateId(),
    timestamp: Date.now(),
  };
  if (!hasIndexedDb()) {
    memDecisions.push(rec);
    return rec;
  }
  try {
    await withStore(STORE_DECISIONS, "readwrite", (s) => s.put(rec));
  } catch {
    memDecisions.push(rec);
  }
  return rec;
}

export async function saveCustomRange(
  name: string,
  notation: string,
  existingId?: string
): Promise<SavedRangeRecord> {
  const rec: SavedRangeRecord = {
    id: existingId ?? generateId(),
    name: name.trim(),
    notation: notation.trim(),
    updatedAt: Date.now(),
  };
  if (!hasIndexedDb()) {
    const map = new Map(memRanges.map((r) => [r.id, r]));
    map.set(rec.id, rec);
    memRanges = Array.from(map.values());
    return rec;
  }
  try {
    await withStore(STORE_RANGES, "readwrite", (s) => s.put(rec));
  } catch {
    const map = new Map(memRanges.map((r) => [r.id, r]));
    map.set(rec.id, rec);
    memRanges = Array.from(map.values());
  }
  return rec;
}

export async function loadSavedRanges(): Promise<SavedRangeRecord[]> {
  if (!hasIndexedDb()) {
    return memRanges.slice().sort((a, b) => b.updatedAt - a.updatedAt);
  }
  try {
    const rows = await withStore<SavedRangeRecord[]>(STORE_RANGES, "readonly", (s) =>
      s.getAll()
    );
    return rows.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return memRanges.slice().sort((a, b) => b.updatedAt - a.updatedAt);
  }
}

export async function deleteSavedRange(id: string): Promise<void> {
  memRanges = memRanges.filter((r) => r.id !== id);
  if (!hasIndexedDb()) return;
  try {
    await withStore(STORE_RANGES, "readwrite", (s) => s.delete(id));
  } catch {
    // Fallback already updated
  }
}

export async function upsertHands(hands: readonly StoredHandRecord[]): Promise<void> {
  await putBatch(STORE_HANDS, hands, (rows) => {
    const map = new Map(memHands.map((h) => [h.id, h]));
    for (const h of rows) map.set(h.id, h);
    memHands = Array.from(map.values());
  });
}

export async function upsertDecisions(
  decisions: readonly StoredDecisionRecord[]
): Promise<void> {
  await putBatch(STORE_DECISIONS, decisions, (rows) => {
    const map = new Map(memDecisions.map((d) => [d.id, d]));
    for (const d of rows) map.set(d.id, d);
    memDecisions = Array.from(map.values());
  });
}

export async function upsertSavedRanges(
  ranges: readonly SavedRangeRecord[]
): Promise<void> {
  await putBatch(STORE_RANGES, ranges, (rows) => {
    const map = new Map(memRanges.map((r) => [r.id, r]));
    for (const r of rows) {
      const existing = map.get(r.id);
      if (!existing || r.updatedAt >= existing.updatedAt) {
        map.set(r.id, r);
      }
    }
    memRanges = Array.from(map.values());
  });
}

export async function loadAllHands(): Promise<StoredHandRecord[]> {
  if (!hasIndexedDb()) {
    return memHands.slice().sort((a, b) => a.timestamp - b.timestamp);
  }
  try {
    const rows = await withStore<StoredHandRecord[]>(STORE_HANDS, "readonly", (s) =>
      s.getAll()
    );
    return rows.sort((a, b) => a.timestamp - b.timestamp || a.handNumber - b.handNumber);
  } catch {
    return memHands.slice().sort((a, b) => a.timestamp - b.timestamp);
  }
}

export async function loadAllDecisions(): Promise<StoredDecisionRecord[]> {
  if (!hasIndexedDb()) {
    return memDecisions.slice().sort((a, b) => a.timestamp - b.timestamp);
  }
  try {
    const rows = await withStore<StoredDecisionRecord[]>(
      STORE_DECISIONS,
      "readonly",
      (s) => s.getAll()
    );
    return rows.sort((a, b) => a.timestamp - b.timestamp || a.handNumber - b.handNumber);
  } catch {
    return memDecisions.slice().sort((a, b) => a.timestamp - b.timestamp);
  }
}

export async function clearSessionData(): Promise<void> {
  memHands = [];
  memDecisions = [];
  if (!hasIndexedDb()) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_HANDS, STORE_DECISIONS], "readwrite");
      tx.objectStore(STORE_HANDS).clear();
      tx.objectStore(STORE_DECISIONS).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error("Failed to clear session stores"));
      };
    });
  } catch {
    // Already cleared in-memory fallback
  }
}

export async function saveGameSettings(settings: GameSettings): Promise<void> {
  memSettings = { ...settings, profiles: settings.profiles.slice() };
  if (!hasIndexedDb()) return;
  try {
    await withStore(STORE_META, "readwrite", (s) =>
      s.put({ key: SETTINGS_KEY, value: memSettings })
    );
  } catch {
    // Fallback already updated
  }
}

export async function loadGameSettings(): Promise<GameSettings | null> {
  if (!hasIndexedDb()) return memSettings;
  try {
    const row = await withStore<{ key: string; value: GameSettings } | undefined>(
      STORE_META,
      "readonly",
      (s) => s.get(SETTINGS_KEY)
    );
    return row?.value ?? memSettings;
  } catch {
    return memSettings;
  }
}

export function exportDecisionsCsv(decisions: readonly DecisionRecord[]): string {
  const tracker = new SessionTracker();
  for (let i = 0; i < decisions.length; i++) {
    tracker.recordDecision(decisions[i]);
  }
  return tracker.exportCsvString();
}

export function exportBackupJson(
  hands: readonly StoredHandRecord[],
  decisions: readonly StoredDecisionRecord[],
  savedRanges?: readonly SavedRangeRecord[],
  lessonProgress?: Record<string, string>
): string {
  const payload: PersistedBackup = {
    version: 1,
    exportedAt: new Date().toISOString(),
    hands: hands.slice(),
    decisions: decisions.slice(),
    savedRanges: savedRanges ? savedRanges.slice() : undefined,
    lessonProgress: lessonProgress ?? loadLessonProgressMap(),
  };
  return JSON.stringify(payload, null, 2);
}

function isValidHand(row: unknown): row is StoredHandRecord {
  if (!row || typeof row !== "object") return false;
  const r = row as Record<string, unknown>;
  return (
    typeof r.id === "string" &&
    typeof r.timestamp === "number" &&
    typeof r.handNumber === "number" &&
    typeof r.netBb === "number" &&
    typeof r.evNetBb === "number"
  );
}

function isValidDecision(row: unknown): row is StoredDecisionRecord {
  if (!row || typeof row !== "object") return false;
  const r = row as Record<string, unknown>;
  return (
    typeof r.id === "string" &&
    typeof r.timestamp === "number" &&
    typeof r.handNumber === "number" &&
    typeof r.street === "string" &&
    typeof r.grade === "string" &&
    typeof r.evLossBb === "number"
  );
}

function isValidSavedRange(row: unknown): row is SavedRangeRecord {
  if (!row || typeof row !== "object") return false;
  const r = row as Record<string, unknown>;
  return (
    typeof r.id === "string" &&
    typeof r.name === "string" &&
    typeof r.notation === "string" &&
    typeof r.updatedAt === "number"
  );
}

export async function importBackupJson(jsonText: string): Promise<{
  hands: number;
  decisions: number;
  savedRanges: number;
  lessons: number;
}> {
  const parsed = JSON.parse(jsonText) as Partial<PersistedBackup>;
  if (!parsed || typeof parsed !== "object" || parsed.version !== 1) {
    throw new Error("Invalid backup format (expected version 1 JSON).");
  }
  const hands = Array.isArray(parsed.hands) ? parsed.hands.filter(isValidHand) : [];
  const decisions = Array.isArray(parsed.decisions)
    ? parsed.decisions.filter(isValidDecision)
    : [];
  const savedRanges = Array.isArray(parsed.savedRanges)
    ? parsed.savedRanges.filter(isValidSavedRange)
    : [];

  await upsertHands(hands);
  await upsertDecisions(decisions);
  await upsertSavedRanges(savedRanges);

  const lessons =
    parsed.lessonProgress && typeof parsed.lessonProgress === "object"
      ? mergeLessonProgressMap(parsed.lessonProgress)
      : 0;

  return {
    hands: hands.length,
    decisions: decisions.length,
    savedRanges: savedRanges.length,
    lessons,
  };
}

export function triggerFileDownload(
  filename: string,
  content: string,
  mimeType: string
): void {
  void saveOrShareFile(filename, content, mimeType);
}
