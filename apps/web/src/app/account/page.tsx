import type { Metadata } from "next";
import { AccountHub } from "@/components/account/AccountHub";

export const metadata: Metadata = {
  title: "Sync & Saved Data",
  description:
    "Manage locally stored hands, decisions, saved custom ranges, JSON/CSV backups, and optional Supabase cloud sync.",
};

export default function AccountPage() {
  return (
    <main className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-8">
      <AccountHub />
    </main>
  );
}
