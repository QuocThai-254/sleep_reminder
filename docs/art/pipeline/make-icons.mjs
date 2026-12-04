/* global process, console, Buffer */
/**
 * Builds the app icons in public/icons/ from the committed stand sprite (head and collar of
 * stand-casual-jacket) on a pastel background: a rounded square ("any", 192 and 512 px) and a
 * full-bleed square whose face stays inside the 80 % safe circle ("maskable", 512 px).
 * Run from the repository root with sharp installed outside the repository (docs/art/CHARACTER.md):
 *   SR_SHARP=<folder of a sharp install> node docs/art/pipeline/make-icons.mjs
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const sharp = createRequire(import.meta.url)(process.env.SR_SHARP ?? 'sharp');

const SHEET = JSON.parse(readFileSync('src/assets/character/sprites.json', 'utf8'));
const SPRITE = SHEET.sprites.find((sprite) => sprite.id === 'stand-casual-jacket');
const PX = SHEET.pxPerUnit;
const OUT = 'public/icons';
/** Head, collar and shoulders: the sprite's full width, from its top down to this viewBox y. */
const CROP_BOTTOM = 372;

const head = await sharp(`src/assets/character/${SPRITE.file}`)
  .extract({
    left: 0,
    top: 0,
    width: SPRITE.place.width * PX,
    height: (CROP_BOTTOM - SPRITE.place.y) * PX,
  })
  .png()
  .toBuffer();
const headMeta = await sharp(head).metadata();

const ROUNDED = '<rect x="16" y="16" width="480" height="480" rx="112"/>';

function background(rounded) {
  const shape = rounded
    ? ROUNDED.replace('/>', ' fill="url(#bg)"/>')
    : '<rect width="512" height="512" fill="url(#bg)"/>';
  // Moon and stars in the corner: a sleepy companion.
  const [mx, my] = rounded ? [404, 100] : [366, 132];
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stop-color="#ffe6ef"/>
      <stop offset="1" stop-color="#ffd3c0"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.45" r="0.5">
      <stop offset="0" stop-color="#fffaf6" stop-opacity="0.95"/>
      <stop offset="1" stop-color="#fffaf6" stop-opacity="0"/>
    </radialGradient>
  </defs>
  ${shape}
  <circle cx="256" cy="250" r="190" fill="url(#glow)"/>
  <g transform="translate(${mx} ${my}) scale(0.82)" stroke="#4b3434" stroke-width="4" stroke-linejoin="round">
    <path d="M6-30a32 32 0 1 0 28 48A26 26 0 1 1 6-30Z" fill="#cdbcf6"/>
    <path d="M44-40l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z" fill="#fff1a8" stroke-width="3"/>
  </g>
</svg>`);
}

async function icon(rounded, headWidth, headTop) {
  const scale = headWidth / headMeta.width;
  const layer = await sharp(head)
    .resize({ width: Math.round(headMeta.width * scale), kernel: 'lanczos3' })
    .toBuffer();
  const layerMeta = await sharp(layer).metadata();
  // Keep only what lies inside the canvas (the collar may run past the bottom edge).
  const visible = Math.min(layerMeta.height, 512 - headTop);
  const cropped = await sharp(layer)
    .extract({ left: 0, top: 0, width: layerMeta.width, height: visible })
    .toBuffer();
  let image = sharp(background(rounded)).composite([
    { input: cropped, left: Math.round((512 - layerMeta.width) / 2), top: headTop },
  ]);
  if (rounded) {
    const flat = await image.png().toBuffer();
    const mask = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${ROUNDED}</svg>`,
    );
    image = sharp(flat).composite([{ input: mask, blend: 'dest-in' }]);
  }
  return image.png().toBuffer();
}

/** Palette PNG (libimagequant): a fraction of the size, no visible banding on these gradients. */
const PNG = { palette: true, quality: 90, effort: 10, dither: 0.8, compressionLevel: 9 };

mkdirSync(OUT, { recursive: true });
const any = await icon(true, 352, 104);
await sharp(any).png(PNG).toFile(`${OUT}/icon-512.png`);
await sharp(any).resize(192, 192, { kernel: 'lanczos3' }).png(PNG).toFile(`${OUT}/icon-192.png`);
await sharp(await icon(false, 296, 122))
  .png(PNG)
  .toFile(`${OUT}/icon-maskable-512.png`);
console.log('icons written to', OUT);
