import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const SVG_PATH = path.join(ROOT, 'public', 'icon.svg');
const OUT_BADGE_96 = path.join(ROOT, 'public', 'notification-badge-96.png');
const OUT_ICON_192 = path.join(ROOT, 'public', 'icon-192.png');
const OUT_ICON_512 = path.join(ROOT, 'public', 'icon-512.png');
const OUT_ANDROID_VECTOR = path.join(
  ROOT,
  'capacitor-plugins',
  'android',
  'res',
  'drawable',
  'ic_stat_kahrabji.xml'
);
const OUT_ANDROID_PNG = path.join(
  ROOT,
  'capacitor-plugins',
  'android',
  'res',
  'drawable',
  'ic_stat_notification.png'
);

const rawSvg = fs.readFileSync(SVG_PATH, 'utf8');

// Extract inner SVG shapes excluding the background <rect>
const innerWithoutRect = rawSvg
  .replace(/<svg[^>]*>/i, '')
  .replace(/<\/svg>/i, '')
  .replace(/<rect\b[^>]*\/?>/gi, '')
  .trim();

// 1) Colored icon on #181c22 rounded-corners background (transparent outside corners)
const coloredSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="108" fill="#181c22"/>
  ${innerWithoutRect}
</svg>`;

// 2) Monochrome white icon on fully transparent background for notification badge
// Slightly boost stroke width & circle radius so the circuit ك remains crisp at 24px-96px
const monoShapes = innerWithoutRect
  .replace(/\bstroke="(?!none)[^"]*"/gi, 'stroke="#FFFFFF"')
  .replace(/\bfill="(?!none)[^"]*"/gi, 'fill="#FFFFFF"')
  .replace(/\bstroke-width="([\d.]+)"/gi, (_m, w) => `stroke-width="${Number(w) + 12}"`)
  .replace(/\br="([\d.]+)"/gi, (_m, r) => `r="${Number(r) + 6}"`);

// Scale slightly up around center (256, 256) so it fills the badge cleanly with safe padding
const badgeSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <g transform="translate(256 256) scale(1.28) translate(-256 -256)">
    ${monoShapes}
  </g>
</svg>`;

// 3) Android Vector Drawable (monochrome white #FFFFFF on transparent background)
function circleToPath(cx, cy, r) {
  const x0 = (cx - r).toFixed(2);
  const rs = r.toFixed(2);
  const d2 = (r * 2).toFixed(2);
  return `M${x0},${cy.toFixed(2)} a${rs},${rs} 0 1,0 ${d2},0 a${rs},${rs} 0 1,0 -${d2},0Z`;
}

const vectorChildren = [];
for (const m of monoShapes.matchAll(/<path\b([^>]*)\/?\s*>/gi)) {
  const attrs = m[1];
  const dMatch = attrs.match(/\bd="([^"]+)"/i);
  const swMatch = attrs.match(/\bstroke-width="([\d.]+)"/i);
  if (!dMatch) continue;
  const sw = swMatch ? swMatch[1] : '40';
  vectorChildren.push(`        <path
            android:pathData="${dMatch[1]}"
            android:fillColor="#00000000"
            android:strokeColor="#FFFFFFFF"
            android:strokeWidth="${sw}"
            android:strokeLineCap="round"
            android:strokeLineJoin="round" />`);
}
for (const m of monoShapes.matchAll(/<circle\b([^>]*)\/?\s*>/gi)) {
  const attrs = m[1];
  const cx = Number(attrs.match(/\bcx="([\d.]+)"/i)?.[1] ?? 0);
  const cy = Number(attrs.match(/\bcy="([\d.]+)"/i)?.[1] ?? 0);
  const r = Number(attrs.match(/\br="([\d.]+)"/i)?.[1] ?? 0);
  if (r <= 0) continue;
  vectorChildren.push(`        <path
            android:pathData="${circleToPath(cx, cy, r)}"
            android:fillColor="#FFFFFFFF" />`);
}

const androidVectorXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="512"
    android:viewportHeight="512">
    <group
        android:pivotX="256"
        android:pivotY="256"
        android:scaleX="1.28"
        android:scaleY="1.28">
${vectorChildren.join('\n')}
    </group>
</vector>
`;

async function main() {
  fs.mkdirSync(path.dirname(OUT_ANDROID_VECTOR), { recursive: true });

  await sharp(Buffer.from(badgeSvg), { density: 144 })
    .resize(96, 96)
    .png({ compressionLevel: 9 })
    .toFile(OUT_BADGE_96);

  await sharp(Buffer.from(badgeSvg), { density: 144 })
    .resize(96, 96)
    .png({ compressionLevel: 9 })
    .toFile(OUT_ANDROID_PNG);

  await sharp(Buffer.from(coloredSvg), { density: 144 })
    .resize(192, 192)
    .png({ compressionLevel: 9 })
    .toFile(OUT_ICON_192);

  await sharp(Buffer.from(coloredSvg), { density: 144 })
    .resize(512, 512)
    .png({ compressionLevel: 9 })
    .toFile(OUT_ICON_512);

  fs.writeFileSync(OUT_ANDROID_VECTOR, androidVectorXml, 'utf8');

  for (const file of [OUT_BADGE_96, OUT_ANDROID_PNG, OUT_ICON_192, OUT_ICON_512, OUT_ANDROID_VECTOR]) {
    const stat = fs.statSync(file);
    console.log(`Generated ${path.relative(ROOT, file)} (${stat.size} bytes)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
