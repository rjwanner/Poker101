import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "HoldemLab — Texas Hold'em EV & GTO Trainer",
    short_name: "HoldemLab",
    description:
      "Free No-Limit Texas Hold'em simulator, equity & range calculator, EV/GTO math tools, preflop charts, and progressive learning hub.",
    start_url: "/",
    display: "standalone",
    background_color: "#0e1217",
    theme_color: "#0e1217",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
