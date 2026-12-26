import { EvMath } from "@holdem/poker-engine";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GlossaryClient } from "@/components/learn/GlossaryClient";
import { CardStrip } from "@/components/poker/PlayingCard";
import { HAND_RANKINGS_TABLE, TOTAL_7CARD_HANDS } from "@/content/reference";

const REF_SLUGS = ["hand-rankings", "odds-table", "glossary"] as const;
type RefSlug = (typeof REF_SLUGS)[number];

interface RefPageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return REF_SLUGS.map((slug) => ({ slug }));
}

const META_MAP: Record<RefSlug, { title: string; description: string }> = {
  "hand-rankings": {
    title: "Hand Rankings Cheat Sheet",
    description:
      "All 10 Texas Hold'em poker hand rankings with card examples, exact 7-card counts, probabilities, and tie-break rules.",
  },
  "odds-table": {
    title: "Pot Odds, Outs & MDF Quick Reference",
    description:
      "Exact hypergeometric draw probabilities (1–20 outs) and bet-size benchmarks for Required Equity, MDF, Alpha, and Value:Bluff ratio.",
  },
  glossary: {
    title: "Texas Hold'em & GTO Glossary",
    description:
      "Searchable glossary of 35 Texas Hold'em, HUD, strategy, and Game Theory Optimal (GTO) terms.",
  },
};

export async function generateMetadata({
  params,
}: RefPageProps): Promise<Metadata> {
  const { slug } = await params;
  const info = META_MAP[slug as RefSlug];
  if (!info) return { title: "Reference Not Found" };
  return info;
}

export default async function ReferencePage({ params }: RefPageProps) {
  const { slug } = await params;
  if (!REF_SLUGS.includes(slug as RefSlug)) {
    notFound();
  }
  const refSlug = slug as RefSlug;
  const info = META_MAP[refSlug];

  const outsRows = Array.from({ length: 20 }, (_, i) => {
    const outs = i + 1;
    const turnPct = EvMath.hitProbability(outs, 47, 1) * 100;
    const riverPct = EvMath.hitProbability(outs, 46, 1) * 100;
    const flopToRiver = EvMath.hitProbability(outs, 47, 2) * 100;
    const rule4 = EvMath.ruleOf2And4(outs, 2) * 100;
    return { outs, turnPct, riverPct, flopToRiver, rule4 };
  });

  const betSizeRows = [25, 33, 50, 66, 75, 100, 150, 200].map((pct) => {
    const b = pct / 100;
    return {
      pct,
      reqEq: EvMath.requiredEquity(b, 1 + b) * 100,
      oddsRatio: (1 + b) / b,
      mdf: EvMath.mdf(1, b) * 100,
      alpha: EvMath.alpha(1, b) * 100,
      bluffShare: EvMath.bluffShare(1, b) * 100,
      vtb: EvMath.valuePerBluff(1, b),
    };
  });

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <nav className="mb-5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
        <Link href="/learn" className="hover:text-white">
          Learn
        </Link>
        <span>/</span>
        <span>Reference</span>
        <span>/</span>
        <span className="text-[var(--text)]">{info.title}</span>
      </nav>

      <header className="mb-8 space-y-2 border-b border-[var(--border)] pb-5">
        <h1 className="text-3xl font-bold tracking-tight text-white">
          {info.title}
        </h1>
        <p className="text-sm text-[var(--text-muted)]">{info.description}</p>
        <div className="flex flex-wrap gap-2 pt-2">
          {REF_SLUGS.map((s) => (
            <Link
              key={s}
              href={`/reference/${s}`}
              className={`rounded-md border px-3 py-1 text-xs font-medium ${
                s === refSlug
                  ? "border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)]"
                  : "border-[var(--border)] bg-[var(--panel)] text-[var(--text-muted)] hover:text-white"
              }`}
            >
              {META_MAP[s].title}
            </Link>
          ))}
        </div>
      </header>

      {refSlug === "hand-rankings" && (
        <div className="space-y-3">
          {HAND_RANKINGS_TABLE.map((row) => {
            const pct = (row.combos7 / TOTAL_7CARD_HANDS) * 100;
            return (
              <section
                key={row.name}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4"
              >
                <div className="flex items-center gap-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--panel-alt)] font-mono text-sm font-bold text-[var(--gold)]">
                    {row.rank}
                  </span>
                  <div className="space-y-1">
                    <div className="text-base font-bold text-white">
                      {row.name}
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">
                      {row.description}
                    </p>
                    <p className="text-[11px] text-[var(--text)]/80">
                      <strong>Tie-break:</strong> {row.tieBreak}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-5">
                  <CardStrip cards={row.example} size="xs" />
                  <div className="w-28 text-right font-mono tabular-nums">
                    <div className="text-sm font-bold text-white">
                      {pct < 0.01 ? pct.toFixed(4) : pct.toFixed(2)}%
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {row.combos7.toLocaleString()} hands
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
          <p className="pt-2 text-right font-mono text-[11px] text-[var(--text-muted)]">
            Exact distribution verified across all {TOTAL_7CARD_HANDS.toLocaleString()} possible 7-card Hold&apos;em hands.
          </p>
        </div>
      )}

      {refSlug === "odds-table" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4">
            <h2 className="mb-3 text-sm font-bold text-white">
              Draw Probabilities (1–20 Clean Outs)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs tabular-nums">
                <thead className="border-b border-[var(--border)] font-sans text-[var(--text-muted)]">
                  <tr>
                    <th className="pb-2 pr-2 font-semibold">Outs</th>
                    <th className="pb-2 pr-2 text-right font-semibold">Turn (1)</th>
                    <th className="pb-2 pr-2 text-right font-semibold">River (1)</th>
                    <th className="pb-2 pr-2 text-right font-semibold">Flop→Riv</th>
                    <th className="pb-2 text-right font-semibold">Rule of 4</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]/40">
                  {outsRows.map((r) => (
                    <tr
                      key={r.outs}
                      className={
                        r.outs === 4 || r.outs === 8 || r.outs === 9 || r.outs === 12
                          ? "bg-[var(--accent)]/10"
                          : ""
                      }
                    >
                      <td className="py-1.5 pr-2 font-bold text-white">
                        {r.outs}
                      </td>
                      <td className="py-1.5 pr-2 text-right text-[var(--text)]">
                        {r.turnPct.toFixed(1)}%
                      </td>
                      <td className="py-1.5 pr-2 text-right text-[var(--text)]">
                        {r.riverPct.toFixed(1)}%
                      </td>
                      <td className="py-1.5 pr-2 text-right font-bold text-[var(--green)]">
                        {r.flopToRiver.toFixed(1)}%
                      </td>
                      <td className="py-1.5 text-right text-[var(--text-muted)]">
                        {r.rule4.toFixed(0)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4">
            <h2 className="mb-3 text-sm font-bold text-white">
              Bet Sizing Benchmarks (% of Pot)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs tabular-nums">
                <thead className="border-b border-[var(--border)] font-sans text-[var(--text-muted)]">
                  <tr>
                    <th className="pb-2 pr-2 font-semibold">Bet</th>
                    <th className="pb-2 pr-2 text-right font-semibold">Odds</th>
                    <th className="pb-2 pr-2 text-right font-semibold">Req Eq</th>
                    <th className="pb-2 pr-2 text-right font-semibold">MDF</th>
                    <th className="pb-2 pr-2 text-right font-semibold">Alpha</th>
                    <th className="pb-2 text-right font-semibold">Val:Bluff</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]/40">
                  {betSizeRows.map((r) => (
                    <tr key={r.pct}>
                      <td className="py-2 pr-2 font-bold text-white">
                        {r.pct}%
                      </td>
                      <td className="py-2 pr-2 text-right text-[var(--text)]">
                        {r.oddsRatio.toFixed(1)}:1
                      </td>
                      <td className="py-2 pr-2 text-right font-bold text-[var(--accent)]">
                        {r.reqEq.toFixed(1)}%
                      </td>
                      <td className="py-2 pr-2 text-right text-[var(--green)]">
                        {r.mdf.toFixed(1)}%
                      </td>
                      <td className="py-2 pr-2 text-right text-[var(--gold)]">
                        {r.alpha.toFixed(1)}%
                      </td>
                      <td className="py-2 text-right text-[var(--text)]">
                        {r.vtb.toFixed(2)}:1
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-4 text-xs text-[var(--text-muted)]">
              All values are computed directly from <code className="rounded bg-[var(--panel-alt)] px-1 text-[11px] text-white">EvMath</code>. Highlighted outs rows correspond to Gutshot (4), OESD (8), Flush Draw (9), and FD+Gutshot (12).
            </p>
          </section>
        </div>
      )}

      {refSlug === "glossary" && <GlossaryClient />}
    </main>
  );
}
