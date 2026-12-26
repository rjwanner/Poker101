import type { Metadata } from "next";
import { LearnHubClient } from "@/components/learn/LearnHubClient";

export const metadata: Metadata = {
  title: "Learn Texas Hold'em",
  description:
    "Progressive 13-lesson Texas Hold'em curriculum covering Fundamentals, Core Strategy, and EV/GTO Theory with live interactive widgets and reference guides.",
};

export default function LearnPage() {
  return (
    <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-10">
      <LearnHubClient />
    </main>
  );
}
