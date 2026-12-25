import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const webIconsDir = path.join(rootDir, "apps", "web", "public", "icons");
const appIconSetDir = path.join(
  rootDir,
  "apps",
  "mobile",
  "ios",
  "App",
  "App",
  "Assets.xcassets",
  "AppIcon.appiconset"
);
const splashSetDir = path.join(
  rootDir,
  "apps",
  "mobile",
  "ios",
  "App",
  "App",
  "Assets.xcassets",
  "Splash.imageset"
);

// Opaque square SVG (zero transparent corners — required by Apple App Store)
const iconSvg = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <radialGradient id="felt" cx="50%" cy="38%" r="70%">
      <stop offset="0%" stop-color="#258057" />
      <stop offset="65%" stop-color="#17563c" />
      <stop offset="100%" stop-color="#0d3324" />
    </radialGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#felt)" />
  <rect x="64" y="64" width="896" height="896" rx="180" fill="none" stroke="#eab83e" stroke-opacity="0.35" stroke-width="14" />
  <text x="512" y="705" text-anchor="middle" font-size="600" fill="#ffffff" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif">♠</text>
</svg>
`);

const splashSvg = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732" viewBox="0 0 2732 2732">
  <defs>
    <radialGradient id="bgGlow" cx="50%" cy="46%" r="48%">
      <stop offset="0%" stop-color="#17563c" stop-opacity="0.45" />
      <stop offset="100%" stop-color="#0e1217" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="badge" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#20724e" />
      <stop offset="100%" stop-color="#0f3a28" />
    </linearGradient>
  </defs>
  <rect width="2732" height="2732" fill="#0e1217" />
  <rect width="2732" height="2732" fill="url(#bgGlow)" />
  <rect x="1186" y="1096" width="360" height="360" rx="84" fill="url(#badge)" stroke="#2eb872" stroke-opacity="0.45" stroke-width="8" />
  <text x="1366" y="1364" text-anchor="middle" font-size="240" fill="#ffffff" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif">♠</text>
  <text x="1366" y="1588" text-anchor="middle" font-size="96" font-weight="700" fill="#e6ecf4" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif">Holdem<tspan fill="#3898ec">Lab</tspan></text>
</svg>
`);

async function main() {
  fs.mkdirSync(webIconsDir, { recursive: true });

  // 1. Web / PWA icons (opaque PNG)
  const webTargets = [
    { name: "apple-touch-icon.png", size: 180 },
    { name: "icon-192.png", size: 192 },
    { name: "icon-512.png", size: 512 },
  ];
  for (const t of webTargets) {
    const outPath = path.join(webIconsDir, t.name);
    await sharp(iconSvg)
      .resize(t.size, t.size)
      .flatten({ background: "#17563c" })
      .png({ compressionLevel: 9 })
      .removeAlpha()
      .toFile(outPath);
    console.log(`Generated ${path.relative(rootDir, outPath)}`);
  }

  // 2. iOS AppIcon (must be 1024x1024 opaque PNG with NO alpha channel)
  if (fs.existsSync(appIconSetDir)) {
    const contentsPath = path.join(appIconSetDir, "Contents.json");
    const contents = JSON.parse(fs.readFileSync(contentsPath, "utf8"));
    const filenames = new Set(
      (contents.images || [])
        .map((img) => img.filename)
        .filter((f) => typeof f === "string" && f.length > 0)
    );
    if (filenames.size === 0) {
      filenames.add("AppIcon-512@2x.png");
    }
    for (const filename of filenames) {
      const outPath = path.join(appIconSetDir, filename);
      await sharp(iconSvg)
        .resize(1024, 1024)
        .flatten({ background: "#17563c" })
        .png({ compressionLevel: 9 })
        .removeAlpha()
        .toFile(outPath);
      const meta = await sharp(outPath).metadata();
      console.log(
        `Generated ${path.relative(rootDir, outPath)} (${meta.width}x${meta.height}, hasAlpha=${meta.hasAlpha})`
      );
    }
  } else {
    console.log("Skipping iOS AppIcon (apps/mobile/ios not yet scaffolded).");
  }

  // 3. iOS Splash images
  if (fs.existsSync(splashSetDir)) {
    const contentsPath = path.join(splashSetDir, "Contents.json");
    const contents = JSON.parse(fs.readFileSync(contentsPath, "utf8"));
    const filenames = new Set(
      (contents.images || [])
        .map((img) => img.filename)
        .filter((f) => typeof f === "string" && f.length > 0)
    );
    if (filenames.size === 0) {
      filenames.add("splash-2732x2732.png");
    }
    for (const filename of filenames) {
      const outPath = path.join(splashSetDir, filename);
      await sharp(splashSvg)
        .resize(2732, 2732)
        .flatten({ background: "#0e1217" })
        .png({ compressionLevel: 9 })
        .removeAlpha()
        .toFile(outPath);
      console.log(`Generated ${path.relative(rootDir, outPath)} (2732x2732)`);
    }
  } else {
    console.log("Skipping iOS Splash (apps/mobile/ios not yet scaffolded).");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
