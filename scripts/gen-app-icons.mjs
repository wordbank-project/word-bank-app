// Regenerates the app icons and splash from the SVGs in assets/brand/.
// Run after editing one of them: npm run gen:icons
//
// Outputs:
//   assets/icon.png                            1024² opaque  iOS + base launcher icon
//   assets/adaptive-icon-foreground.png        1024² alpha   Android adaptive icon + app splash
//   assets/images/android-icon-monochrome.png  1024² alpha   Android 13+ themed icon
//   assets/splash.png                          alpha         mark + wordmark; not the app splash (see app.config.js)
//   assets/favicon.png                         512² alpha    browser-tab favicon
//   public/icons/icon-192.png, icon-512.png    opaque        PWA install icons
//   public/icons/icon-maskable-512.png         opaque        PWA maskable icon (Android crops it)
//   public/icons/apple-touch-icon.png          180² opaque   iOS "Add to Home Screen" icon
//
// Icons and splash are native assets: changing them needs a rebuild, not an OTA.
import sharp from 'sharp';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ACCENT = '#208AEF';
const root = fileURLToPath(new URL('..', import.meta.url));
const src = (name) => readFileSync(`${root}assets/brand/${name}`);
// High density so the SVGs downscale crisply to the target raster sizes.
const render = (name, density = 1024) => sharp(src(name), { density });

// iOS / base icon — must be square and fully opaque (the OS masks the corners).
await render('icon.svg').resize(1024, 1024).flatten({ background: ACCENT }).removeAlpha()
    .png().toFile(`${root}assets/icon.png`);

// Android adaptive foreground — transparent, content inside the safe zone.
await render('adaptive-foreground.svg').resize(1024, 1024)
    .png().toFile(`${root}assets/adaptive-icon-foreground.png`);

// Android themed (monochrome) icon — transparent white silhouette.
await render('monochrome.svg').resize(1024, 1024)
    .png().toFile(`${root}assets/images/android-icon-monochrome.png`);

// Splash image (mark + wordmark) — transparent white art on the brand-blue
// splash background (no dark variant; see app.config.js). Width-driven; height
// follows the 560×400 viewBox aspect.
await render('splash.svg').resize({ width: 1024 })
    .png().toFile(`${root}assets/splash.png`);

// Web favicon (browser tab) — rounded tile, transparent corners (no flatten),
// matching the marketing site's favicon. Referenced by app.config web.favicon.
await render('favicon.svg').resize(512, 512)
    .png().toFile(`${root}assets/favicon.png`);

// PWA icons, listed in public/manifest.json. The maskable one uses the adaptive
// foreground, which stays inside Android's safe zone, so a crop never cuts the mark.
mkdirSync(`${root}public/icons`, { recursive: true });
for (const size of [192, 512]) {
    await render('icon.svg').resize(size, size).flatten({ background: ACCENT }).removeAlpha()
        .png().toFile(`${root}public/icons/icon-${size}.png`);
}
await render('adaptive-foreground.svg').resize(512, 512).flatten({ background: ACCENT }).removeAlpha()
    .png().toFile(`${root}public/icons/icon-maskable-512.png`);
await render('icon.svg').resize(180, 180).flatten({ background: ACCENT }).removeAlpha()
    .png().toFile(`${root}public/icons/apple-touch-icon.png`);

console.log('Generated icon.png, adaptive-icon-foreground.png, android-icon-monochrome.png, splash.png, favicon.png, public/icons/*');
