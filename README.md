# HoldemLab (`HoldemWeb`)

Free, local-first **No-Limit Texas Hold'em EV & GTO Trainer** web platform — monorepo housing the pure TypeScript poker engine (`@holdem/poker-engine`) and Next.js 15 web application (`@holdem/web`).

> Educational play-money simulator & math trainer only. No real-money gambling or wagering.

## Features

- **`/play` — Play & Train Simulator**: 2–9 handed NL Hold'em cash game vs 6 calibrated bot archetypes (`GTO`, `TAG`, `LAG`, `NIT`, `STATION`, `MANIAC`), live / post-action / off EV & GTO advisor running off-thread in a Web Worker, keyboard shortcuts (`F`, `C`, `R`, `N`), 6 sizing presets (`33%`, `50%`, `75%`, `Pot`, `Geo`, `All-In`), study mode, and 1-click **"Open in Equity Calc →"**.
- **`/tools/equity` — Equity & Range Calculator**: 2–9 players with fixed hands or weighted ranges, exact enumeration or streaming Monte Carlo via Web Worker, bidirectional 13×13 drag-to-paint matrix, save/load custom ranges, board texture analysis, showdown category bars, and shareable URLs.
- **`/tools/ev` — EV & GTO Math Calculators**: Interactive sliders for Pot Odds & R-Factor Call EV, Semi-Bluff EV / Alpha / Polarized Bluff Ratios, Geometric Sizing & SPR plan, and Outs vs Rule of 2 & 4.
- **`/tools/charts` — Preflop GTO Charts**: 2–9 handed 100bb RFI, Facing Open, Facing 3-Bet, and Facing 4-Bet+ mixed-frequency grids with copyable notation and 1-click export to the Equity Calculator.
- **`/stats` — Session Stats Dashboard**: Local-first IndexedDB history (`holdemlab_db` v2), interactive Net BB vs All-In EV chart, Hero HUD vs GTO baseline, EV loss by street, decision grade breakdown, searchable decision log, 17-column CSV export, and JSON backup/restore.
- **`/learn` & `/reference` — Progressive Learning Hub**: 13 statically generated lessons across 3 tracks (`Fundamentals`, `Core Strategy`, `EV & GTO Theory`) each with a live interactive `@holdem/poker-engine` widget and local progress tracking, plus Hand Rankings, Pot Odds/Outs/MDF Reference Table, and a 35-term searchable Glossary.
- **`/account` — Saved Ranges, Backups & Optional Cloud Sync**: Zero-login local-first management for custom ranges, JSON/CSV backups, and optional Supabase Magic Link / Password / OAuth cross-device sync.

## Monorepo Structure

```text
HoldemWeb/
  packages/poker-engine/   # Pure zero-dependency TypeScript engine + Web Worker handler + Vitest parity suite
  apps/web/                # Next.js 15 + React 19 + Tailwind CSS v4 frontend
  supabase/schema.sql      # Optional Postgres + Row-Level Security schema for cloud sync
  scripts/run-npm.bat      # Helper script auto-detecting portable Node.js in ..\node-22
  scripts/export-golden/   # Read-only Java exporter used to generate parity fixtures from ..\CardGame
```

## Development & Verification Commands

On Windows with portable Node.js in `..\node-22`:

```bat
scripts\run-npm.bat install
scripts\run-npm.bat run typecheck
scripts\run-npm.bat test
scripts\run-npm.bat run test:exhaustive
scripts\run-npm.bat run build
scripts\run-npm.bat run dev
```

## Deploying on Cloudflare Pages (100% Free Static Export)

HoldemLab is configured for Next.js static export (`output: "export"`, `trailingSlash: true`, `images: { unoptimized: true }`) with security and caching headers in `apps/web/public/_headers`.

1. Push the repository to GitHub (GitHub Actions in `.github/workflows/ci.yml` runs `typecheck`, `test`, and `build` on every push and PR).
2. In the Cloudflare Dashboard, open **Workers & Pages → Create → Pages → Connect to Git** and select your repository.
3. Configure these monorepo build settings:
   - **Production branch**: `main`
   - **Framework preset**: `None`
   - **Root directory**: *(leave blank / `/`)*
   - **Build command**: `npm run build`
   - **Build output directory**: `apps/web/out`
4. Set environment variables (Production & Preview, see `apps/web/.env.example`):
   - `NODE_VERSION` = `22`
   - `NEXT_PUBLIC_SITE_URL` = `https://<your-project-name>.pages.dev` *(or your custom domain)*
   - `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY` *(optional)* — leave blank for 100% local-first mode, or run `supabase/schema.sql` in your Supabase SQL Editor and supply these keys to activate `/account` cloud sync.
5. **Free Analytics & SEO (post-deploy)**:
   - In your Cloudflare Pages project, open **Metrics → Enable Web Analytics** for cookie-free traffic stats.
   - Add `https://<your-project-name>.pages.dev` in **Google Search Console**, verify ownership, and submit `sitemap.xml` (then optionally import into **Bing Webmaster Tools**).
