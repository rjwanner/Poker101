import type { MetadataRoute } from "next";
import { LESSONS } from "@/content/lessons";

export const dynamic = "force-static";

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://holdemlab.app"
).replace(/\/+$/, "");

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes = [
    "",
    "/play",
    "/stats",
    "/tools/equity",
    "/tools/ev",
    "/tools/charts",
    "/learn",
    "/reference/hand-rankings",
    "/reference/odds-table",
    "/reference/glossary",
    "/account",
    "/privacy",
    "/terms",
  ];

  const lessonRoutes = LESSONS.map((l) => `/learn/${l.track}/${l.slug}`);

  return [...staticRoutes, ...lessonRoutes].map((route) => ({
    url: `${SITE_URL}${route}`,
    lastModified: new Date(),
    changeFrequency: route.startsWith("/learn") ? "monthly" : "weekly",
    priority: route === "" ? 1.0 : route.startsWith("/tools") || route === "/play" ? 0.9 : 0.8,
  }));
}
