import sharp from "sharp";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GROUND, iconSvg, markSvg } from "./fatty-mark.mjs";

// Generates the native app icons (iPhone and watch) and the launch-screen
// mark from Fatty's mark (scripts/fatty-mark.mjs), so the app, the watch and
// the home-screen PWA look identical.
// Run after changing the mark: node scripts/generate-ios-assets.mjs
const __dirname = dirname(fileURLToPath(import.meta.url));
const ios = join(__dirname, "..", "ios", "App");

/** Launch mark size in points; must match BootSplash (size-11, 44px). */
const MARK_PT = 44;

// App icons: 1024 square, full bleed (iOS and watchOS apply their own mask),
// no alpha channel (App Store Connect rejects icons with one).
async function icon(path) {
  await sharp(Buffer.from(iconSvg(1024)))
    .flatten({ background: GROUND })
    .removeAlpha()
    .png()
    .toFile(path);
  console.log("✓", path.slice(ios.length + 1));
}
await icon(join(ios, "App", "Assets.xcassets", "AppIcon.appiconset", "AppIcon-512@2x.png"));
await icon(join(ios, "Watch", "Assets.xcassets", "AppIcon.appiconset", "AppIcon.png"));

// Launch screen: the mark alone on transparent; LaunchScreen.storyboard
// centres it at 44pt on true black.
const splash = join(ios, "App", "Assets.xcassets", "Splash.imageset");
const images = [];
for (const scale of [1, 2, 3]) {
  const file = `splash-mark@${scale}x.png`;
  await sharp(Buffer.from(markSvg(MARK_PT * scale)))
    .png()
    .toFile(join(splash, file));
  images.push({ idiom: "universal", filename: file, scale: `${scale}x` });
  console.log("✓", file);
}
writeFileSync(
  join(splash, "Contents.json"),
  JSON.stringify({ images, info: { version: 1, author: "xcode" } }, null, 2) + "\n",
);
