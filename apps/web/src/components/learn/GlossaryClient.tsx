"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { GLOSSARY_TERMS, type GlossaryCategory } from "@/content/reference";

const CATEGORIES: readonly ("All" | GlossaryCategory)[] = [
  "All",
  "Fundamentals",
  "HUD & Stats",
  "Strategy",
  "EV & GTO Math",
];

export function GlossaryClient() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"All" | GlossaryCategory>("All");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GLOSSARY_TERMS.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (!q) return true;
      return (
        item.term.toLowerCase().includes(q) ||
        item.definition.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                category === cat
                  ? "border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)]"
                  : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)] hover:text-white"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search terms or definitions..."
          className="w-full rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-1.5 text-xs text-white placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:outline-none sm:w-64"
        />
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {filtered.length === 0 ? (
          <div className="col-span-full rounded-xl border border-[var(--border)] bg-[var(--panel)] p-8 text-center text-sm text-[var(--text-muted)]">
            No glossary terms match your search.
          </div>
        ) : (
          filtered.map((item) => (
            <article
              key={item.term}
              id={item.term.toLowerCase().replace(/[^a-z0-9]+/g, "-")}
              className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-white">{item.term}</h2>
                  <span className="rounded bg-[var(--panel-alt)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                    {item.category}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  {item.definition}
                </p>
              </div>
              {item.relatedHref && (
                <Link
                  href={item.relatedHref}
                  className="text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  {item.relatedLabel ?? "Open"} →
                </Link>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
}
