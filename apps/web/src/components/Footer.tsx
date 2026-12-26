import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-10 hidden border-t border-[var(--border)] bg-[#0f1318] md:block">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-[var(--text-muted)] sm:flex-row sm:px-6">
        <p>
          <span className="font-semibold text-[var(--text)]">HoldemLab</span> · Free play-money Texas Hold&apos;em educational simulator &amp; EV/GTO math trainer. No real-money wagering.
        </p>
        <div className="flex items-center gap-4 text-[11px] text-[var(--text-muted)]/85">
          <Link href="/privacy" className="hover:text-white hover:underline">
            Privacy
          </Link>
          <Link href="/terms" className="hover:text-white hover:underline">
            Terms
          </Link>
          <span className="hidden font-mono sm:inline">
            @holdem/poker-engine
          </span>
        </div>
      </div>
    </footer>
  );
}
