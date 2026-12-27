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
    req.onblocked = () =>
      reject(new Error("IndexedDB upgrade blocked by another open tab."));
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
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
        let result: T;
        let failed = false;
        req.onsuccess = () => {
          result = req.result;
        };
        req.onerror = () => {
          failed = true;
          reject(req.error ?? new Error("IndexedDB request failed"));
        };
        tx.oncomplete = () => {
          db.close();
          if (!failed) resolve(result);
        };
        tx.onabort = () => {
          db.close();
          if (!failed) {
            failed = true;
            reject(tx.error ?? new Error("IndexedDB transaction aborted"));
          }
        };
        tx.onerror = () => {
          db.close();
          if (!failed) {
            failed = true;
            reject(tx.error ?? new Error("IndexedDB transaction failed"));
          }
        };
      })
  );
}

async function putBatch<T extends { id: string }>(
  storeName: string,
  rows: readonly T[],
  fallbackMerge: (rows: readonly T[]) => void,
  rethrowOnError = false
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
      tx.onabort = () => {
        db.close();
        reject(tx.error ?? new Error(`Transaction aborted on ${storeName}`));
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error(`Failed batch upsert into ${storeName}`));
      };
    });
  } catch (err) {
    if (rethrowOnError) throw err;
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

export async function upsertHands(
  hands: readonly StoredHandRecord[],
  rethrowOnError = false
): Promise<void> {
  if (hands.length === 0) return;
  if (!hasIndexedDb()) {
    const map = new Map(memHands.map((h) => [h.id, h]));
    for (const h of hands) {
      const prev = map.get(h.id);
      map.set(h.id, prev?.position && !h.position ? { ...h, position: prev.position } : h);
    }
    memHands = Array.from(map.values());
    return;
  }
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_HANDS, "readwrite");
      const store = tx.objectStore(STORE_HANDS);
      for (const h of hands) {
        if (!h.position) {
          const getReq = store.get(h.id);
          getReq.onsuccess = () => {
            const existing = getReq.result as StoredHandRecord | undefined;
            store.put(
              existing?.position ? { ...h, position: existing.position } : h
            );
          };
        } else {
          store.put(h);
        }
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error ?? new Error("Transaction aborted while saving hands"));
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error("Failed batch upsert into hands"));
      };
    });
  } catch (err) {
    if (rethrowOnError) throw err;
    const map = new Map(memHands.map((h) => [h.id, h]));
    for (const h of hands) map.set(h.id, h);
    memHands = Array.from(map.values());
  }
}

export async function upsertDecisions(
  decisions: readonly StoredDecisionRecord[],
  rethrowOnError = false
): Promise<void> {
  await putBatch(
    STORE_DECISIONS,
    decisions,
    (rows) => {
      const map = new Map(memDecisions.map((d) => [d.id, d]));
      for (const d of rows) map.set(d.id, d);
      memDecisions = Array.from(map.values());
    },
    rethrowOnError
  );
}

export async function upsertSavedRanges(
  ranges: readonly SavedRangeRecord[],
  rethrowOnError = false
): Promise<void> {
  if (ranges.length === 0) return;
  if (!hasIndexedDb()) {
    const map = new Map(memRanges.map((r) => [r.id, r]));
    for (const r of ranges) {
      const existing = map.get(r.id);
      if (!existing || r.updatedAt >= existing.updatedAt) {
        map.set(r.id, r);
      }
    }
    memRanges = Array.from(map.values());
    return;
  }
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_RANGES, "readwrite");
      const store = tx.objectStore(STORE_RANGES);
      for (const r of ranges) {
        const getReq = store.get(r.id);
        getReq.onsuccess = () => {
          const existing = getReq.result as SavedRangeRecord | undefined;
          if (!existing || r.updatedAt >= existing.updatedAt) {
            store.put(r);
          }
        };
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error ?? new Error("Transaction aborted while saving ranges"));
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error("Failed batch upsert into saved_ranges"));
      };
    });
  } catch (err) {
    if (rethrowOnError) throw err;
    const map = new Map(memRanges.map((r) => [r.id, r]));
    for (const r of ranges) {
      const existing = map.get(r.id);
      if (!existing || r.updatedAt >= existing.updatedAt) {
        map.set(r.id, r);
      }
    }
    memRanges = Array.from(map.values());
  }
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
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_HANDS, STORE_DECISIONS], "readwrite");
    tx.objectStore(STORE_HANDS).clear();
    tx.objectStore(STORE_DECISIONS).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error ?? new Error("Clear session transaction aborted"));
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("Failed to clear session stores"));
    };
  });
}

const KNOWN_LOCAL_STORAGE_KEYS = [
  "holdemlab.training_profile.v1",
  "holdemlab.lessonProgress.v1",
  "holdemweb.fourColorDeck",
  "holdemlab.supabase.session.v1",
] as const;

export async function factoryResetApp(): Promise<void> {
  memHands = [];
  memDecisions = [];
  memRanges = [];
  memSettings = null;

  if (hasIndexedDb()) {
    try {
      const db = await openDb();
      const targetStores = [
        STORE_HANDS,
        STORE_DECISIONS,
        STORE_META,
        STORE_RANGES,
      ].filter((name) => db.objectStoreNames.contains(name));
      if (targetStores.length > 0) {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(targetStores, "readwrite");
          for (const storeName of targetStores) {
            tx.objectStore(storeName).clear();
          }
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => {
            db.close();
            reject(tx.error ?? new Error("Factory reset transaction aborted"));
          };
          tx.onerror = () => {
            db.close();
            reject(tx.error ?? new Error("Failed to clear IndexedDB stores"));
          };
        });
      } else {
        db.close();
      }
    } catch {
      // Proceed to deleteDatabase and storage cleanup even if openDb failed.
    }

    try {
      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          resolve();
        };
        const timer = window.setTimeout(finish, 1500);
        try {
          const req = window.indexedDB.deleteDatabase(DB_NAME);
          req.onsuccess = finish;
          req.onerror = finish;
          req.onblocked = finish;
        } catch {
          finish();
        }
      });
    } catch {
      // Continue clearing web storage.
    }
  }

  if (typeof window !== "undefined") {
    try {
      for (const key of KNOWN_LOCAL_STORAGE_KEYS) {
        window.localStorage.removeItem(key);
      }
      const snapshotKeys: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key) snapshotKeys.push(key);
      }
      for (const key of snapshotKeys) {
        if (key.startsWith("holdemlab.") || key.startsWith("holdemweb.")) {
          window.localStorage.removeItem(key);
        }
      }
    } catch {
      // Ignore storage access errors (private browsing / restricted webview).
    }

    try {
      window.sessionStorage.clear();
    } catch {
      // Ignore sessionStorage errors.
    }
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

const VALID_STREETS = new Set(["PREFLOP", "FLOP", "TURN", "RIVER"]);
const VALID_GRADES = new Set([
  "BEST",
  "GOOD",
  "INACCURACY",
  "MISTAKE",
  "BLUNDER",
]);
const MAX_BACKUP_BYTES = 25 * 1024 * 1024;

function isFiniteNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function sanitizeHand(row: unknown): StoredHandRecord | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  if (
    typeof r.id !== "string" ||
    !r.id.trim() ||
    !isFiniteNum(r.timestamp) ||
    !isFiniteNum(r.handNumber) ||
    !isFiniteNum(r.netBb) ||
    !isFiniteNum(r.evNetBb)
  ) {
    return null;
  }
  return {
    id: r.id,
    timestamp: r.timestamp,
    handNumber: r.handNumber,
    position: typeof r.position === "string" && r.position && r.position !== "-" ? r.position : undefined,
    netBb: r.netBb,
    evNetBb: r.evNetBb,
    vpip: Boolean(r.vpip),
    pfr: Boolean(r.pfr),
    sawFlop: Boolean(r.sawFlop),
    wentToShowdown: Boolean(r.wentToShowdown),
    wonAtShowdown: Boolean(r.wonAtShowdown),
    facedPostflopBet: isFiniteNum(r.facedPostflopBet) ? Math.max(0, r.facedPostflopBet) : 0,
    foldedToPostflopBet: isFiniteNum(r.foldedToPostflopBet) ? Math.max(0, r.foldedToPostflopBet) : 0,
    postflopBetsRaises: isFiniteNum(r.postflopBetsRaises) ? Math.max(0, r.postflopBetsRaises) : 0,
    postflopCalls: isFiniteNum(r.postflopCalls) ? Math.max(0, r.postflopCalls) : 0,
  };
}

function sanitizeDecision(row: unknown): StoredDecisionRecord | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  if (
    typeof r.id !== "string" ||
    !r.id.trim() ||
    !isFiniteNum(r.timestamp) ||
    !isFiniteNum(r.handNumber) ||
    typeof r.street !== "string" ||
    !VALID_STREETS.has(r.street) ||
    typeof r.grade !== "string" ||
    !VALID_GRADES.has(r.grade) ||
    !isFiniteNum(r.evLossBb)
  ) {
    return null;
  }
  return {
    id: r.id,
    timestamp: r.timestamp,
    handNumber: r.handNumber,
    street: r.street as StoredDecisionRecord["street"],
    position: typeof r.position === "string" ? r.position : "-",
    holeText: typeof r.holeText === "string" ? r.holeText : "",
    boardText: typeof r.boardText === "string" ? r.boardText : "",
    potBb: isFiniteNum(r.potBb) ? r.potBb : 0,
    toCallBb: isFiniteNum(r.toCallBb) ? r.toCallBb : 0,
    equity: isFiniteNum(r.equity) ? r.equity : 0,
    requiredEquity: isFiniteNum(r.requiredEquity) ? r.requiredEquity : 0,
    mdf: isFiniteNum(r.mdf) ? r.mdf : 0,
    chosenLabel: typeof r.chosenLabel === "string" ? r.chosenLabel : "",
    bestLabel: typeof r.bestLabel === "string" ? r.bestLabel : "",
    chosenEvBb: isFiniteNum(r.chosenEvBb) ? r.chosenEvBb : 0,
    bestEvBb: isFiniteNum(r.bestEvBb) ? r.bestEvBb : 0,
    evLossBb: Math.max(0, r.evLossBb),
    grade: r.grade as StoredDecisionRecord["grade"],
    explanation: typeof r.explanation === "string" ? r.explanation : "",
  };
}

function isValidSavedRange(row: unknown): row is SavedRangeRecord {
  if (!row || typeof row !== "object") return false;
  const r = row as Record<string, unknown>;
  return (
    typeof r.id === "string" &&
    r.id.trim().length > 0 &&
    typeof r.name === "string" &&
    r.name.trim().length > 0 &&
    typeof r.notation === "string" &&
    r.notation.trim().length > 0 &&
    isFiniteNum(r.updatedAt)
  );
}

export async function importBackupJson(jsonText: string): Promise<{
  hands: number;
  decisions: number;
  savedRanges: number;
  lessons: number;
}> {
  if (jsonText.length > MAX_BACKUP_BYTES) {
    throw new Error("Backup file is too large (max 25 MB).");
  }
  const parsed = JSON.parse(jsonText) as Partial<PersistedBackup>;
  if (!parsed || typeof parsed !== "object" || parsed.version !== 1) {
    throw new Error("Invalid backup format (expected version 1 JSON).");
  }
  const hands = Array.isArray(parsed.hands)
    ? parsed.hands.map(sanitizeHand).filter((x): x is StoredHandRecord => x !== null)
    : [];
  const decisions = Array.isArray(parsed.decisions)
    ? parsed.decisions
        .map(sanitizeDecision)
        .filter((x): x is StoredDecisionRecord => x !== null)
    : [];
  const savedRanges = Array.isArray(parsed.savedRanges)
    ? parsed.savedRanges.filter(isValidSavedRange)
    : [];

  await upsertHands(hands, true);
  await upsertDecisions(decisions, true);
  await upsertSavedRanges(savedRanges, true);

  const lessons =
    parsed.lessonProgress &&
    typeof parsed.lessonProgress === "object" &&
    !Array.isArray(parsed.lessonProgress)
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
