import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 py-16 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-500/30 bg-[var(--felt)] text-3xl text-white shadow-lg">
        ♠
      </div>
      <h1 className="mt-6 text-3xl font-bold tracking-tight text-white">
        Page Not Found
      </h1>
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        This hand missed the flop. Jump back into a live table, calculator, or lesson below.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2.5">
        <Link
          href="/"
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2c86d6]"
        >
          Home
        </Link>
        <Link
          href="/play"
          className="rounded-lg bg-[var(--green)] px-4 py-2 text-xs font-bold text-[#0c1a12] hover:bg-[#38c97f]"
        >
          Play &amp; Train
        </Link>
        <Link
          href="/tools/equity"
          className="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-4 py-2 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
        >
          Equity Calc
        </Link>
        <Link
          href="/learn"
          className="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-4 py-2 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
        >
          Learning Hub
        </Link>
      </div>
    </main>
  );
}
