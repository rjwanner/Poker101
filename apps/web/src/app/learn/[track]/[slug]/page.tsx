import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LessonFooterControls } from "@/components/learn/LessonFooterControls";
import { LessonWidget } from "@/components/learn/LessonWidgets";
import {
  getAdjacentLessons,
  getLesson,
  getTrack,
  LESSONS,
} from "@/content/lessons";

interface LessonPageProps {
  params: Promise<{ track: string; slug: string }>;
}

export function generateStaticParams() {
  return LESSONS.map((l) => ({ track: l.track, slug: l.slug }));
}

export async function generateMetadata({
  params,
}: LessonPageProps): Promise<Metadata> {
  const { track, slug } = await params;
  const lesson = getLesson(track, slug);
  if (!lesson) return { title: "Lesson Not Found" };
  return {
    title: lesson.title,
    description: lesson.summary,
  };
}

export default async function LessonPage({ params }: LessonPageProps) {
  const { track: trackId, slug } = await params;
  const lesson = getLesson(trackId, slug);
  const track = getTrack(trackId);
  if (!lesson || !track) {
    notFound();
  }
  const { prev, next } = getAdjacentLessons(trackId, slug);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: lesson.title,
    description: lesson.summary,
    articleSection: track.title,
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Breadcrumb */}
      <nav className="mb-5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
        <Link href="/learn" className="hover:text-white">
          Learn
        </Link>
        <span>/</span>
        <span style={{ color: track.accent }} className="font-semibold">
          {track.title}
        </span>
        <span>/</span>
        <span className="text-[var(--text)]">Lesson {lesson.order}</span>
      </nav>

      {/* Header */}
      <header className="mb-8 space-y-2 border-b border-[var(--border)] pb-6">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className="rounded-full border px-2.5 py-0.5 font-semibold uppercase tracking-wide"
            style={{ borderColor: track.accent, color: track.accent }}
          >
            {track.level}
          </span>
          <span className="text-[var(--text-muted)]">
            {lesson.readMinutes} min read
          </span>
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
          {lesson.title}
        </h1>
        <p className="text-base text-[var(--text-muted)]">{lesson.subtitle}</p>
      </header>

      {/* Article Sections */}
      <article className="space-y-8">
        {lesson.sections.map((section) => (
          <section key={section.heading} className="space-y-3">
            <h2 className="text-xl font-bold text-white">{section.heading}</h2>
            {section.paragraphs?.map((p, idx) => (
              <p
                key={idx}
                className="text-sm leading-7 text-[var(--text)]/90 sm:text-[15px]"
              >
                {p}
              </p>
            ))}
            {section.formula && (
              <div className="rounded-lg border border-[var(--gold)]/40 bg-[var(--panel)] px-4 py-3 font-mono text-xs font-semibold text-[var(--gold)] sm:text-sm">
                {section.formula}
              </div>
            )}
            {section.bullets && (
              <ul className="space-y-2 pl-5 text-sm leading-relaxed text-[var(--text)]/90">
                {section.bullets.map((b, idx) => (
                  <li key={idx} className="list-disc">
                    {b}
                  </li>
                ))}
              </ul>
            )}
            {section.callout && (
              <div className="rounded-lg border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-4 py-3 text-xs leading-relaxed text-[var(--text)] sm:text-sm">
                {section.callout}
              </div>
            )}
          </section>
        ))}

        {/* Interactive Engine Widget */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--accent)]">
              Interactive Lab · {lesson.widgetTitle}
            </h2>
            <span className="rounded bg-[var(--panel-alt)] px-2 py-0.5 text-[10px] font-mono text-[var(--text-muted)]">
              Live Engine
            </span>
          </div>
          <LessonWidget type={lesson.widget} />
        </section>

        {/* Key Takeaways */}
        <section className="rounded-xl border border-[var(--green)]/40 bg-[var(--green)]/5 p-5">
          <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--green)]">
            Key Takeaways
          </h2>
          <ul className="mt-2.5 space-y-1.5 pl-5 text-sm text-[var(--text)]">
            {lesson.takeaways.map((t, idx) => (
              <li key={idx} className="list-disc">
                {t}
              </li>
            ))}
          </ul>
        </section>

        <LessonFooterControls lesson={lesson} prev={prev} next={next} />
      </article>
    </main>
  );
}
