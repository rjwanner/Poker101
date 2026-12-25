import type { Metadata } from "next";
import { AccountHub } from "@/components/account/AccountHub";

export const metadata: Metadata = {
  title: "Sync & Saved Data",
  description:
    "Manage locally stored hands, decisions, saved custom ranges, JSON/CSV backups, and optional Supabase cloud sync.",
};

export default function AccountPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <AccountHub />
    </main>
  );
}
