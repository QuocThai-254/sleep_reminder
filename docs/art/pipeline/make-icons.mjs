/* global process, console, Buffer */
/**
 * App icons from the committed stand sprite (head and shoulders of stand-casual-jacket) with a small
 * moon and star, on a pastel background.
 * - Default: public/icons/ icon-192.png and icon-512.png (rounded square, purpose "any") and
 *   icon-maskable-512.png (full bleed; everything important inside the 80 % safe circle).
 * - `--android <folder>`: the Android adaptive-icon layers ic_launcher_foreground.png and
 *   ic_launcher_monochrome.png (864 × 864, transparent): the maskable composition scaled about the
 *   centre so its safe circle (409.6 of 512 px) becomes Android's 66-of-108 dp circle (528 px). The
 *   monochrome layer is a white stencil: hair and face filled, glasses, eyes and mouth cut out.
 * Run from the repository root with sharp installed outside the repository (docs/art/CHARACTER.md):
 *   SR_SHARP=<folder of a sharp install> node docs/art/pipeline/make-icons.mjs [--android <folder>]
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const sharp = createRequire(import.meta.url)(process.env.SR_SHARP ?? 'sharp');

const SHEET = JSON.parse(readFileSync('src/assets/character/sprites.json', 'utf8'));
const SPRITE = SHEET.sprites.find((sprite) => sprite.id === 'stand-casual-jacket');
const PX = SHEET.pxPerUnit;
/** Head and shoulders: the sprite's full width, from its top down to this viewBox y. */
const CROP_BOTTOM = 405;

const { data: SRC, info: SRC_INFO } = await sharp(`src/assets/character/${SPRITE.file}`)
  .extract({
    left: 0,
    top: 0,
    width: SPRITE.place.width * PX,
    height: (CROP_BOTTOM - SPRITE.place.y) * PX,
  })
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const RAW = { raw: { width: SRC_INFO.width, height: SRC_INFO.height, channels: 4 } };

/** Layouts in 512 px icon coordinates; the moon group is drawn at `moon`, scaled by `moonScale`. */
const ANY = { headWidth: 352, headTop: 104, moon: [404, 100], moonScale: 0.82 };
const MASKABLE = { headWidth: 296, headTop: 122, moon: [366, 136], moonScale: 0.82 };
const SAFE_RADIUS = 0.4 * 512;

const MOON = 'M6-30a32 32 0 1 0 28 48A26 26 0 1 1 6-30Z';
const STAR = 'M-28-44l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z';
/** Points that bound the moon and the star, in their own units. */
const DECOR_BOUNDS = [
  [-26, -30],
  [34, -30],
  [34, 34],
  [-26, 34],
  [-28, -44],
  [-38, -34],
  [-18, -34],
];

function decor([x, y], scale, white) {
  const paint = white
    ? 'fill="#fff" stroke="none"'
    : 'stroke="#4b3434" stroke-width="4" stroke-linejoin="round"';
  return `<g transform="translate(${x} ${y}) scale(${scale})" ${paint}>
    <path d="${MOON}"${white ? '' : ' fill="#cdbcf6"'}/>
    <path d="${STAR}"${white ? '' : ' fill="#fff1a8" stroke-width="3"'}/>
  </g>`;
}

const ROUNDED = '<rect x="16" y="16" width="480" height="480" rx="112"/>';

function background(layout, rounded) {
  const shape = rounded
    ? ROUNDED.replace('/>', ' fill="url(#bg)"/>')
    : '<rect width="512" height="512" fill="url(#bg)"/>';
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
  ${decor(layout.moon, layout.moonScale, false)}
</svg>`);
}

/** Head layer `width` px wide, cut to `rows` rows (what remains inside the canvas). */
async function headLayer(source, width, rows) {
  const layer = await sharp(source, RAW).resize({ width, kernel: 'lanczos3' }).png().toBuffer();
  const meta = await sharp(layer).metadata();
  const height = Math.max(1, Math.min(meta.height, Math.floor(rows)));
  return sharp(layer).extract({ left: 0, top: 0, width: meta.width, height }).png().toBuffer();
}

async function icon(layout, rounded) {
  const head = await headLayer(SRC, layout.headWidth, 512 - layout.headTop);
  const width = (await sharp(head).metadata()).width;
  const flat = await sharp(background(layout, rounded))
    .composite([{ input: head, left: Math.round((512 - width) / 2), top: layout.headTop }])
    .png()
    .toBuffer();
  if (!rounded) return flat;
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${ROUNDED}</svg>`,
  );
  return sharp(flat)
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

/**
 * White stencil of the head: dark pixels close to skin below the brows (face outline, glasses, ears,
 * mouth) and inside the eyes become transparent; the rest of the figure is white.
 */
function stencil() {
  const { width: W, height: H } = SRC_INFO;
  const N = W * H;
  const at = (p, c) => SRC[p * 4 + c];
  const luma = (p) => 0.299 * at(p, 0) + 0.587 * at(p, 1) + 0.114 * at(p, 2);
  const neck = (300 - SPRITE.place.y) * PX;
  const brow = (198 - SPRITE.place.y) * PX;
  const eyes = SPRITE.anchors.eyes.map(([x, y]) => [
    (x - SPRITE.place.x) * PX,
    (y - SPRITE.place.y) * PX,
  ]);
  const inEye = (x, y) => eyes.some(([ex, ey]) => ((x - ex) / 26) ** 2 + ((y - ey) / 20) ** 2 <= 1);
  const solid = new Uint8Array(N);
  const skin = new Uint8Array(N);
  const dark = new Uint8Array(N);
  for (let p = 0; p < N; p++) {
    if (at(p, 3) <= 128) continue;
    solid[p] = 1;
    const l = luma(p);
    if (Math.floor(p / W) < neck && l >= 165 && at(p, 0) - at(p, 2) >= 35) skin[p] = 1;
    if (l < 135) dark[p] = 1;
  }
  const dilate = (mask, radius) => {
    const out = new Uint8Array(N);
    for (let p = 0; p < N; p++) {
      if (!mask[p]) continue;
      const x = p % W;
      const y = (p - x) / W;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const [xx, yy] = [x + dx, y + dy];
          if (dx * dx + dy * dy <= radius * radius && xx >= 0 && yy >= 0 && xx < W && yy < H) {
            out[yy * W + xx] = 1;
          }
        }
      }
    }
    return out;
  };
  /** Flips connected areas of `value` smaller than `minArea` px. */
  const dropSmall = (mask, value, minArea) => {
    const seen = new Uint8Array(N);
    for (let p = 0; p < N; p++) {
      if (seen[p] || mask[p] !== value) continue;
      const area = [p];
      seen[p] = 1;
      for (let i = 0; i < area.length; i++) {
        const q = area[i];
        const x = q % W;
        for (const r of [q - 1, q + 1, q - W, q + W]) {
          if (r < 0 || r >= N || (r === q - 1 && x === 0) || (r === q + 1 && x === W - 1)) continue;
          if (!seen[r] && mask[r] === value) {
            seen[r] = 1;
            area.push(r);
          }
        }
      }
      if (area.length < minArea) for (const q of area) mask[q] = 1 - value;
    }
  };
  const nearSkin = dilate(skin, 5);
  const cut = new Uint8Array(N);
  for (let p = 0; p < N; p++) {
    const x = p % W;
    const y = (p - x) / W;
    cut[p] = dark[p] && ((nearSkin[p] && y >= brow) || inEye(x, y)) ? 1 : 0;
  }
  dropSmall(cut, 1, 30);
  const bold = dilate(cut, 2);
  const keep = new Uint8Array(N);
  for (let p = 0; p < N; p++) keep[p] = solid[p] && !bold[p] ? 1 : 0;
  dropSmall(keep, 1, 60);
  const out = Buffer.alloc(N * 4);
  for (let p = 0; p < N; p++) {
    out.fill(255, p * 4, p * 4 + 3);
    out[p * 4 + 3] = keep[p] ? at(p, 3) : 0;
  }
  return out;
}

/** One adaptive-icon layer: the maskable layout scaled onto an 864 px canvas. */
async function androidLayer(source, white) {
  const size = 864;
  const k = 528 / (2 * SAFE_RADIUS);
  const map = (v) => size / 2 + (v - 256) * k;
  const top = Math.round(map(MASKABLE.headTop));
  const head = await headLayer(source, Math.round(MASKABLE.headWidth * k), size - top);
  const width = (await sharp(head).metadata()).width;
  const svg = (body) =>
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${body}</svg>`);
  const moon = decor(MASKABLE.moon.map(map), MASKABLE.moonScale * k, white);
  const layers = [{ input: head, left: Math.round((size - width) / 2), top }];
  if (white) {
    // One colour: a transparent gap keeps the moon apart from the hair, then the moon on top.
    const gap = moon.replace('stroke="none"', 'stroke="#fff" stroke-width="9"');
    layers.push({ input: svg(gap), left: 0, top: 0, blend: 'dest-out' });
    layers.push({ input: svg(moon), left: 0, top: 0 });
  } else {
    layers.unshift({ input: svg(moon), left: 0, top: 0 });
  }
  return sharp({
    create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(layers)
    .png()
    .toBuffer();
}

/** Palette PNG (libimagequant): a fraction of the size, no visible banding on these gradients. */
const PNG = { palette: true, quality: 90, effort: 10, dither: 0.8, compressionLevel: 9 };

// The moon and star must stay inside the maskable safe circle.
for (const [x, y] of DECOR_BOUNDS) {
  const px = MASKABLE.moon[0] + x * MASKABLE.moonScale;
  const py = MASKABLE.moon[1] + y * MASKABLE.moonScale;
  if (Math.hypot(px - 256, py - 256) > SAFE_RADIUS) {
    throw new Error(`moon/star point (${px}, ${py}) is outside the maskable safe circle`);
  }
}

const androidAt = process.argv.indexOf('--android');
if (androidAt >= 0) {
  const folder = process.argv[androidAt + 1];
  if (!folder) throw new Error('--android needs an output folder');
  mkdirSync(folder, { recursive: true });
  await sharp(await androidLayer(SRC, false))
    .png(PNG)
    .toFile(`${folder}/ic_launcher_foreground.png`);
  await sharp(await androidLayer(stencil(), true))
    .png(PNG)
    .toFile(`${folder}/ic_launcher_monochrome.png`);
  console.log('adaptive-icon layers written to', folder);
} else {
  const OUT = 'public/icons';
  mkdirSync(OUT, { recursive: true });
  const any = await icon(ANY, true);
  await sharp(any).png(PNG).toFile(`${OUT}/icon-512.png`);
  await sharp(any)
    .resize(192, 192, { kernel: 'lanczos3' })
    .png(PNG)
    .toFile(`${OUT}/icon-192.png`);
  await sharp(await icon(MASKABLE, false))
    .png(PNG)
    .toFile(`${OUT}/icon-maskable-512.png`);
  console.log('icons written to', OUT);
}
