"use client";

import { Range } from "@holdem/poker-engine";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { LESSONS } from "@/content/lessons";
import { syncLocalWithCloud, type SyncSummary } from "@/lib/cloudSync";
import { useLessonProgress } from "@/lib/lessonProgress";
import { isCapacitorIos, subscribeAuthDeepLink } from "@/lib/platformBridge";
import {
  deleteSavedRange,
  exportBackupJson,
  exportDecisionsCsv,
  importBackupJson,
  loadAllDecisions,
  loadAllHands,
  loadSavedRanges,
  saveCustomRange,
  triggerFileDownload,
  type SavedRangeRecord,
  type StoredDecisionRecord,
  type StoredHandRecord,
} from "@/lib/sessionDb";
import {
  captureSessionFromHash,
  captureSessionFromUrl,
  getOAuthUrl,
  getStoredSession,
  isSupabaseConfigured,
  sendMagicLink,
  signInWithPassword,
  signOut,
  signUpWithPassword,
  type SupabaseSession,
} from "@/lib/supabaseClient";

export function AccountHub() {
  const { completedCount } = useLessonProgress();

  const [hands, setHands] = useState<StoredHandRecord[]>([]);
  const [decisions, setDecisions] = useState<StoredDecisionRecord[]>([]);
  const [savedRanges, setSavedRanges] = useState<SavedRangeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Saved range creator
  const [newRangeName, setNewRangeName] = useState("");
  const [newRangeNotation, setNewRangeNotation] = useState("");
  const [rangeError, setRangeError] = useState<string | null>(null);

  // Optional Supabase auth & sync
  const [supabaseReady, setSupabaseReady] = useState(false);
  const [isIosNative, setIsIosNative] = useState(false);
  const [session, setSession] = useState<SupabaseSession | null>(null);
  const [authMode, setAuthMode] = useState<"magic" | "password">("magic");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncSummary, setSyncSummary] = useState<SyncSummary | null>(null);

  const reloadLocal = useCallback(async () => {
    setLoading(true);
    const [h, d, r] = await Promise.all([
      loadAllHands(),
      loadAllDecisions(),
      loadSavedRanges(),
    ]);
    setHands(h);
    setDecisions(d);
    setSavedRanges(r);
    setLoading(false);
  }, []);

  useEffect(() => {
    void reloadLocal();
    setIsIosNative(isCapacitorIos());
    const configured = isSupabaseConfigured();
    setSupabaseReady(configured);
    if (!configured) return;

    void (async () => {
      try {
        const fromHash = await captureSessionFromHash();
        if (fromHash) {
          setSession(fromHash);
          setNotice({ kind: "ok", text: `Signed in as ${fromHash.user.email}.` });
          return;
        }
      } catch (err) {
        setNotice({
          kind: "err",
          text: err instanceof Error ? err.message : String(err),
        });
      }
      setSession(getStoredSession());
    })();

    return subscribeAuthDeepLink((url) => {
      if (!url.includes("access_token=")) return;
      void captureSessionFromUrl(url)
        .then((nextSession) => {
          if (nextSession) {
            setSession(nextSession);
            setNotice({
              kind: "ok",
              text: `Signed in as ${nextSession.user.email}.`,
            });
          }
        })
        .catch((err) => {
          setNotice({
            kind: "err",
            text: err instanceof Error ? err.message : String(err),
          });
        });
    });
  }, [reloadLocal]);

  const handleExportJson = () => {
    const json = exportBackupJson(hands, decisions, savedRanges);
    triggerFileDownload(
      "holdemlab_full_backup.json",
      json,
      "application/json;charset=utf-8"
    );
    setNotice({
      kind: "ok",
      text: `Exported ${hands.length} hands, ${decisions.length} decisions, and ${savedRanges.length} ranges.`,
    });
  };

  const handleExportCsv = () => {
    const csv = exportDecisionsCsv(decisions);
    triggerFileDownload("holdem_decisions.csv", csv, "text/csv;charset=utf-8");
    setNotice({
      kind: "ok",
      text: `Exported ${decisions.length} decisions to holdem_decisions.csv.`,
    });
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await importBackupJson(text);
      await reloadLocal();
      setNotice({
        kind: "ok",
        text: `Imported ${res.hands} hands, ${res.decisions} decisions, ${res.savedRanges} ranges, and ${res.lessons} lessons.`,
      });
    } catch (err) {
      setNotice({
        kind: "err",
        text: `Import failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      e.target.value = "";
    }
  };

  const handleCreateRange = async (e: React.FormEvent) => {
    e.preventDefault();
    setRangeError(null);
    const name = newRangeName.trim();
    const notation = newRangeNotation.trim();
    if (!name || !notation) {
      setRangeError("Enter both a range name and valid notation.");
      return;
    }
    try {
      const parsed = Range.parse(notation);
      if (parsed.isEmpty()) {
        setRangeError("Range notation cannot be empty.");
        return;
      }
      await saveCustomRange(name, notation);
      setNewRangeName("");
      setNewRangeNotation("");
      setSavedRanges(await loadSavedRanges());
      setNotice({ kind: "ok", text: `Saved custom range "${name}".` });
    } catch (err) {
      setRangeError(err instanceof Error ? err.message : "Invalid range notation.");
    }
  };

  const handleDeleteRange = async (id: string) => {
    await deleteSavedRange(id);
    setSavedRanges(await loadSavedRanges());
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setAuthBusy(true);
    setNotice(null);
    try {
      await sendMagicLink(email);
      setNotice({
        kind: "ok",
        text: `Magic link sent to ${email.trim()}. Check your inbox to finish signing in.`,
      });
    } catch (err) {
      setNotice({
        kind: "err",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePasswordAuth = async (mode: "signin" | "signup") => {
    if (!email.trim() || !password) return;
    setAuthBusy(true);
    setNotice(null);
    try {
      if (mode === "signin") {
        const s = await signInWithPassword(email, password);
        setSession(s);
        setPassword("");
        setNotice({ kind: "ok", text: `Signed in as ${s.user.email}.` });
      } else {
        const res = await signUpWithPassword(email, password);
        setPassword("");
        if (res.session) {
          setSession(res.session);
          setNotice({
            kind: "ok",
            text: `Account created and signed in as ${res.session.user.email}.`,
          });
        } else {
          setNotice({
            kind: "ok",
            text: "Account created! Confirm your email address, then sign in.",
          });
        }
      }
    } catch (err) {
      setNotice({
        kind: "err",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSyncNow = async () => {
    if (!session) return;
    setSyncing(true);
    setNotice(null);
    try {
      const summary = await syncLocalWithCloud(session);
      setSyncSummary(summary);
      await reloadLocal();
      setNotice({
        kind: "ok",
        text: "Local data and cloud account are now merged and in sync.",
      });
    } catch (err) {
      setNotice({
        kind: "err",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    setSession(null);
    setSyncSummary(null);
    setNotice({
      kind: "ok",
      text: "Signed out. Your local browser data remains intact.",
    });
  };

  const googleUrl = supabaseReady && !isIosNative ? getOAuthUrl("google") : null;
  const githubUrl = supabaseReady && !isIosNative ? getOAuthUrl("github") : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Sync, Saved Ranges &amp; Data
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          HoldemLab is local-first by default: your hands, graded decisions, custom ranges, and lesson progress stay right in your browser with optional Supabase cloud sync.
        </p>
      </div>

      {notice && (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs ${
            notice.kind === "ok"
              ? "border-[var(--green)]/50 bg-[var(--green)]/10 text-[#86efac]"
              : "border-[var(--red)]/50 bg-[var(--red)]/10 text-[#fca5a5]"
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="opacity-70 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      )}

      {/* Local Data Overview */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Local Browser Storage
          </h2>
          <span className="rounded-full border border-[var(--green)]/40 bg-[var(--green)]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--green)]">
            Local-First Active
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Link
            href="/stats"
            className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 transition-colors hover:border-[var(--accent)]"
          >
            <div className="text-[11px] text-[var(--text-muted)]">Hands Played</div>
            <div className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
              {loading ? "—" : hands.length}
            </div>
          </Link>
          <Link
            href="/stats"
            className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 transition-colors hover:border-[var(--accent)]"
          >
            <div className="text-[11px] text-[var(--text-muted)]">Graded Decisions</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[var(--accent)] tabular-nums">
              {loading ? "—" : decisions.length}
            </div>
          </Link>
          <Link
            href="/tools/equity"
            className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 transition-colors hover:border-[var(--gold)]"
          >
            <div className="text-[11px] text-[var(--text-muted)]">Saved Ranges</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[var(--gold)] tabular-nums">
              {loading ? "—" : savedRanges.length}
            </div>
          </Link>
          <Link
            href="/learn"
            className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 transition-colors hover:border-[var(--green)]"
          >
            <div className="text-[11px] text-[var(--text-muted)]">Lessons Completed</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[var(--green)] tabular-nums">
              {completedCount} / {LESSONS.length}
            </div>
          </Link>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => void handleImportJson(e)}
          />
          <button
            type="button"
            onClick={handleExportJson}
            className="rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2c86d6]"
          >
            Export Full JSON Backup
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-3.5 py-2 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
          >
            Import JSON Backup
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-3.5 py-2 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
          >
            Export Decisions CSV
          </button>
        </div>
      </section>

      <div className="grid min-w-0 gap-5 lg:grid-cols-12">
        {/* Saved Custom Ranges */}
        <section className="min-w-0 space-y-4 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4 sm:p-5 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Saved Custom Ranges
            </h2>
            <Link
              href="/tools/equity"
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Open Equity Calc →
            </Link>
          </div>

          <form onSubmit={(e) => void handleCreateRange(e)} className="space-y-2">
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={newRangeName}
                onChange={(e) => setNewRangeName(e.target.value)}
                placeholder="Name (e.g. CO 3-Bet Bluff)"
                className="rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 py-1.5 text-xs text-white placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:outline-none"
              />
              <input
                type="text"
                value={newRangeNotation}
                onChange={(e) => setNewRangeNotation(e.target.value)}
                placeholder="Notation (e.g. A5s-A2s, KQs:0.5)"
                className="rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 py-1.5 font-mono text-xs text-white placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
            {rangeError && (
              <p className="text-[11px] text-[var(--red)]">{rangeError}</p>
            )}
            <button
              type="submit"
              className="rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-1.5 text-xs font-semibold text-white hover:border-[var(--accent)]"
            >
              + Save Range
            </button>
          </form>

          <div className="space-y-2">
            {savedRanges.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--bg)]/40 p-5 text-center text-xs text-[var(--text-muted)]">
                No custom ranges saved yet. Save one above or directly from the Equity Calculator grid.
              </div>
            ) : (
              savedRanges.map((r) => (
                <div
                  key={r.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-[var(--border)]/70 bg-[var(--bg)]/50 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-white">{r.name}</div>
                    <div className="mt-0.5 truncate font-mono text-[11px] text-[var(--text-muted)]">
                      {r.notation}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Link
                      href={`/tools/equity?p0=AsKd&p1=${encodeURIComponent(r.notation)}`}
                      className="text-[11px] font-semibold text-[var(--accent)] hover:underline"
                    >
                      Load →
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleDeleteRange(r.id)}
                      className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] hover:border-[var(--red)] hover:text-[var(--red)]"
                      aria-label={`Delete range ${r.name}`}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Optional Supabase Cloud Sync */}
        <section className="min-w-0 space-y-4 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4 sm:p-5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Optional Cloud Sync (Supabase)
            </h2>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                session
                  ? "border-[var(--green)]/50 bg-[var(--green)]/10 text-[var(--green)]"
                  : supabaseReady
                    ? "border-[var(--accent)]/50 bg-[var(--accent)]/10 text-[var(--accent)]"
                    : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)]"
              }`}
            >
              {session ? "Connected" : supabaseReady ? "Ready" : "Optional"}
            </span>
          </div>

          {!supabaseReady ? (
            <div className="space-y-3 text-xs text-[var(--text-muted)]">
              <p className="leading-relaxed text-[var(--text)]">
                No cloud backend is configured on this deployment. Every feature runs 100% client-side with zero login required.
              </p>
              <details className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/50 p-3">
                <summary className="cursor-pointer font-semibold text-[var(--accent)]">
                  How to enable optional Supabase cloud sync
                </summary>
                <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-[11px] leading-relaxed">
                  <li>Create a free project on Supabase and open the SQL Editor.</li>
                  <li>
                    Run <code className="rounded bg-[var(--panel-alt)] px-1 text-white">supabase/schema.sql</code> to create the 4 RLS-protected tables.
                  </li>
                  <li>
                    Set <code className="rounded bg-[var(--panel-alt)] px-1 text-white">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                    <code className="rounded bg-[var(--panel-alt)] px-1 text-white">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in{" "}
                    <code className="rounded bg-[var(--panel-alt)] px-1 text-white">apps/web/.env.local</code> (or your Vercel/Cloudflare dashboard).
                  </li>
                  <li>Rebuild and redeploy — Magic Link, Password, and OAuth sync will activate automatically.</li>
                </ol>
              </details>
            </div>
          ) : session ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 text-xs">
                <div className="text-[var(--text-muted)]">Signed in as</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-white">
                  {session.user.email}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => void handleSyncNow()}
                  className="rounded-lg bg-[var(--green)] px-4 py-2 text-xs font-bold text-[#0c1a12] hover:bg-[#38c97f] disabled:opacity-50"
                >
                  {syncing ? "Syncing..." : "Merge & Sync Now"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="rounded-lg border border-[var(--border)] px-3.5 py-2 text-xs font-medium text-[var(--text-muted)] hover:border-[var(--red)] hover:text-[var(--red)]"
                >
                  Sign Out
                </button>
              </div>

              {syncSummary && (
                <div className="rounded-lg border border-[var(--green)]/40 bg-[var(--green)]/5 p-3 font-mono text-[11px] text-[var(--text)] tabular-nums">
                  <div>Hands: pushed {syncSummary.pushedHands} / pulled {syncSummary.pulledHands}</div>
                  <div>Decisions: pushed {syncSummary.pushedDecisions} / pulled {syncSummary.pulledDecisions}</div>
                  <div>Ranges: pushed {syncSummary.pushedRanges} / pulled {syncSummary.pulledRanges}</div>
                  <div>New lessons merged: {syncSummary.mergedLessons}</div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setAuthMode("magic")}
                  className={`rounded-md border px-3 py-1 font-medium ${
                    authMode === "magic"
                      ? "border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)]"
                      : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)]"
                  }`}
                >
                  Magic Link
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode("password")}
                  className={`rounded-md border px-3 py-1 font-medium ${
                    authMode === "password"
                      ? "border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)]"
                      : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)]"
                  }`}
                >
                  Email &amp; Password
                </button>
              </div>

              {authMode === "magic" ? (
                <form onSubmit={(e) => void handleMagicLink(e)} className="space-y-2.5">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-2 text-xs text-white placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2c86d6] disabled:opacity-50"
                  >
                    {authBusy ? "Sending..." : "Send Magic Link"}
                  </button>
                </form>
              ) : (
                <div className="space-y-2.5">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-2 text-xs text-white placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:outline-none"
                  />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="w-full rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-2 text-xs text-white placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void handlePasswordAuth("signin")}
                      className="flex-1 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white hover:bg-[#2c86d6] disabled:opacity-50"
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void handlePasswordAuth("signup")}
                      className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-2 text-xs font-semibold text-white hover:border-[var(--accent)] disabled:opacity-50"
                    >
                      Create Account
                    </button>
                  </div>
                </div>
              )}

              {(googleUrl || githubUrl) && (
                <div className="flex gap-2 border-t border-[var(--border)] pt-3">
                  {googleUrl && (
                    <a
                      href={googleUrl}
                      className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] py-2 text-center text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
                    >
                      Continue with Google
                    </a>
                  )}
                  {githubUrl && (
                    <a
                      href={githubUrl}
                      className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] py-2 text-center text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
                    >
                      Continue with GitHub
                    </a>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Legal links for mobile users (since web footer is hidden on mobile) */}
      <div className="flex items-center justify-center gap-5 pt-2 text-xs text-[var(--text-muted)] md:hidden">
        <Link href="/privacy" className="hover:text-white hover:underline">
          Privacy Policy
        </Link>
        <span aria-hidden="true">·</span>
        <Link href="/terms" className="hover:text-white hover:underline">
          Terms of Use
        </Link>
      </div>
    </div>
  );
}
