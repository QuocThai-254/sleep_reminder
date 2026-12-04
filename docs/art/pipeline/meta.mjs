/* global process, console */
// Builds sprites.json (metadata) and the final asset set from the processed frames.
// Usage: SR_ART_ROOT=... node meta.mjs <repo assets dir>
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { loadRGBA } from './lib.mjs';

const R = process.env.SR_ART_ROOT;
const DEST = process.argv[2];
const PX = 2;
const measure = JSON.parse(readFileSync(`${R}/out/measure.json`, 'utf8'));
const patches = JSON.parse(readFileSync(`${R}/out/patches.json`, 'utf8'));

const r1 = (v) => Math.round(v * 2) / 2;
const pt = ([x, y]) => [r1(x), r1(y)];

/** Circle polygon (14 points). */
const circle = ([cx, cy], r, n = 14) =>
  Array.from({ length: n }, (_, k) => pt([cx + r * Math.cos((2 * Math.PI * k) / n), cy + r * Math.sin((2 * Math.PI * k) / n)]));

/** Ellipse polygon. */
const ellipse = ([cx, cy], rx, ry, n = 16) =>
  Array.from({ length: n }, (_, k) => pt([cx + rx * Math.cos((2 * Math.PI * k) / n), cy + ry * Math.sin((2 * Math.PI * k) / n)]));

function rdp(points, eps) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points[points.length - 1]];
  let best = -1, idx = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const d = Math.abs(dy * px - dx * py + b[0] * a[1] - b[1] * a[0]) / len;
    if (d > best) { best = d; idx = i; }
  }
  if (best <= eps) return [a, b];
  return [...rdp(points.slice(0, idx + 1), eps).slice(0, -1), ...rdp(points.slice(idx), eps)];
}

/** Douglas–Peucker for a closed ring: split at the point farthest from the first, simplify both chains. */
function simplifyClosed(points, eps) {
  if (points.length < 4) return points;
  let k = 0, far = -1;
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i][0] - points[0][0], points[i][1] - points[0][1]);
    if (d > far) { far = d; k = i; }
  }
  const a = rdp(points.slice(0, k + 1), eps);
  const b = rdp([...points.slice(k), points[0]], eps);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

/** Silhouette polygon of the opaque pixels between y0 and y1 (units), x limited to [xMin, xMax], padded. */
function band(img, y0, y1, { xMin = 0, xMax = 400, pad = 3, step = 3 } = {}) {
  const left = [], right = [];
  for (let y = y0; y <= y1; y += step) {
    let lo = Infinity, hi = -Infinity;
    for (let yy = Math.round(y * PX); yy < Math.min(img.height, Math.round((y + step) * PX)); yy++) {
      for (let xx = Math.round(xMin * PX); xx < Math.min(img.width, Math.round(xMax * PX)); xx++) {
        if (img.data[(yy * img.width + xx) * 4 + 3] > 96) {
          if (xx < lo) lo = xx;
          if (xx > hi) hi = xx;
        }
      }
    }
    if (lo === Infinity) continue;
    left.push([lo / PX - pad, y]);
    right.push([(hi + 1) / PX + pad, y]);
  }
  if (left.length === 0) return [];
  const top = left[0][1] - pad, bottom = Math.min(600, left[left.length - 1][1] + step + pad);
  const l = [[left[0][0], top], ...left, [left[left.length - 1][0], bottom]];
  const rr = [...right].reverse();
  const r = [[rr[0][0], bottom], ...rr, [rr[rr.length - 1][0], top]];
  return simplifyClosed([...l, ...r], 1.6).map(pt);
}

function convexHull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (const q of p.reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** Convex hull of pixels matching `test` in a unit rect, padded outward from the centroid. */
function hullOf(img, [x0, y0, x1, y1], test, pad = 3) {
  const pts = [];
  for (let y = Math.round(y0 * PX); y < Math.round(y1 * PX); y += 2) for (let x = Math.round(x0 * PX); x < Math.round(x1 * PX); x += 2) {
    const i = (y * img.width + x) * 4;
    if (img.data[i + 3] > 160 && test(img.data[i], img.data[i + 1], img.data[i + 2])) pts.push([x / PX, y / PX]);
  }
  const hull = convexHull(pts);
  const cx = hull.reduce((s, q) => s + q[0], 0) / hull.length, cy = hull.reduce((s, q) => s + q[1], 0) / hull.length;
  const grown = hull.map(([x, y]) => { const d = Math.hypot(x - cx, y - cy) || 1; return [x + ((x - cx) / d) * pad, y + ((y - cy) / d) * pad]; });
  return simplifyClosed(grown, 1.5).map(pt);
}

function headTopOf(img, cx, from = 0) {
  for (let y = Math.round(from * PX); y < img.height; y++) for (let x = Math.round((cx - 30) * PX); x < Math.round((cx + 30) * PX); x++) {
    if (img.data[(y * img.width + x) * 4 + 3] > 128) return y / PX;
  }
  return 0;
}

// Face geometry per sprite (units). eyes ordered screen-left → screen-right; hands: right = the character's
// right hand (screen left), left = the character's left hand (screen right).
const STAND_MOUTH = [200.5, 247.5];
const standFace = (eyes, mouth = STAND_MOUTH) => ({ eyes, mouth, brow: 202, chin: 272 });
const SPRITES = [
  ['stand-casual-jacket', 'stand', 'casual-jacket', 'base', standFace([[166.1, 216.4], [234.1, 213.9]]), { right: [125, 384, 21], left: [272, 384, 21] }],
  ['stand-pajamas', 'stand', 'pajamas', 'base', standFace([[166.2, 216.1], [233.2, 213.5]]), { right: [132.8, 441, 20], left: [265, 441, 20] }],
  ['stand-chef', 'stand', 'chef', 'base', { ...standFace([[168.5, 215.4], [231.7, 213.3]], [200.5, 246]), chin: 267 }, { right: [131.7, 429.6, 20], left: [265.7, 429.4, 20] }],
  ['stand-hoodie', 'stand', 'hoodie', 'base', standFace([[166.5, 215.8], [234, 212.9]]), { right: [150, 450, 22], left: [251, 450, 22] }],
  ['stand-office', 'stand', 'office', 'base', standFace([[166.6, 216.2], [234.2, 213.7]]), { right: [137.4, 433.7, 20], left: [259.7, 436.6, 20] }],
  ['stand-sporty', 'stand', 'sporty', 'base', standFace([[166.9, 216], [233.9, 213.5]]), { right: [134.5, 428, 20], left: [266.7, 425.4, 20] }],
  ['stand-streetwear', 'stand', 'streetwear', 'base', standFace([[166.4, 215.8], [234.2, 213.3]]), { right: [142.1, 421, 20], left: [260.2, 421, 20] }],
  ['stand-ao-dai', 'stand', 'ao-dai', 'base', standFace([[166.3, 216.3], [233.9, 213.7]]), { right: [136.3, 437.8, 20], left: [264.2, 437.5, 20] }],
  ['stand-beach', 'stand', 'beach', 'base', standFace([[166.5, 216.2], [233.6, 213.6]]), { right: [136.2, 437, 20], left: [266.1, 437, 20] }],
  ['stand-date-suit', 'stand', 'date-suit', 'base', standFace([[166.7, 216.4], [234.4, 213.8]]), { right: [136.3, 433.4, 21], left: [262.3, 441, 20] }],
  ['stand-casual-jacket-wave', 'stand', 'casual-jacket', 'wave', standFace([[167.5, 220.1], [232.2, 217.4]], [200, 248]), { right: [91.4, 236, 28], left: [272, 384, 21] }, 'react-wave'],
  ['stand-casual-jacket-laugh', 'stand', 'casual-jacket', 'laugh', standFace([[167.6, 217.9], [233.2, 214.8]], [201, 248]), { right: [183.3, 366, 17], left: [222.4, 373, 17] }, 'react-laugh'],
  ['stand-casual-jacket-shy-blush', 'stand', 'casual-jacket', 'shy-blush', { ...standFace([[167.6, 214.9], [232.2, 211]], [207, 243]), chin: 266 }, { right: [110, 252, 26], left: [272, 384, 21] }, 'react-shy-blush'],
  ['stand-casual-jacket-surprised', 'stand', 'casual-jacket', 'surprised', standFace([[167.9, 222], [231.4, 217.8]], [201, 251]), { right: [139.9, 302.7, 25], left: [254.9, 302.4, 25] }, 'react-surprised'],
  ['stand-casual-jacket-hug', 'stand', 'casual-jacket', 'hug', standFace([[167.3, 218.1], [232.8, 214.3]], [201, 249]), { right: [85.9, 315.7, 27], left: [311.1, 316, 27] }, 'react-hug'],
  ['sleepy-pajamas', 'sleepy', 'pajamas', 'base', { eyes: [[167.1, 222.4], [235.4, 210.6]], mouth: [207, 250], brow: 198, chin: 265 }, { right: [139, 447.3, 20], left: [262.4, 447.6, 20] }, 'sleepy-pajamas-drowsy'],
  ['sleepy-pajamas-yawn', 'sleepy', 'pajamas', 'yawn', { eyes: [[169.6, 212], [230.1, 205.5]], mouth: [212, 244], brow: 192, chin: 270 }, { right: [145.6, 231, 22], left: [265.3, 445.8, 20] }, 'sleepy-pajamas'],
  ['sleepy-pajamas-stretch', 'sleepy', 'pajamas', 'stretch', { eyes: [[167.2, 166], [232.9, 153]], mouth: [208, 192], brow: 140, chin: 215, headTop: [198, 62] }, { right: [181.7, 40, 19], left: [222.3, 41.2, 19] }],
  ['cook-chef', 'cook', 'chef', 'base', { eyes: [[168.4, 215.9], [231.8, 213.7]], mouth: [200.5, 247], brow: 201, chin: 267, extra: { pot: [197.5, 338] } }, { right: [136.3, 310.7, 24], left: [277.8, 358.8, 20] }],
  ['cook-chef-stir', 'cook', 'chef', 'stir', { eyes: [[168.4, 215.9], [231.8, 213.7]], mouth: [200.5, 247], brow: 201, chin: 267, extra: { pot: [197.5, 338] } }, { right: [151.4, 310.4, 24], left: [277.8, 358.9, 20] }],
  ['sit-laptop-pajamas', 'sit-laptop', 'pajamas', 'base', { eyes: [[166.5, 326.4], [233.9, 319.4]], mouth: [202, 358], brow: 306, chin: 378, extra: { laptop: [150, 470] } }, { right: [168, 500, 18], left: [214, 495, 20] }],
];

const out = { version: 1, viewBox: [0, 0, 400, 600], ground: [200, 590], pxPerUnit: PX, sprites: [] };

for (const [id, pose, outfit, variant, face, hands, src = id] of SPRITES) {
  let m = measure[src];
  if (!m && patches[src]?.full) {
    const md = await sharp(`${R}/out/webp/${src}.webp`).metadata();
    m = { place: patches[src].place, px: { width: md.width, height: md.height } };
  }
  if (!m) throw new Error(`no measure for ${src}`);
  const img = await loadRGBA(`${R}/out/frame/${src}.png`);
  const faceCx = (face.eyes[0][0] + face.eyes[1][0]) / 2;
  const eyeY = (face.eyes[0][1] + face.eyes[1][1]) / 2;
  const headTop = face.headTop ?? [faceCx, headTopOf(img, faceCx)];
  const cheeks = face.eyes.map(([x, y], i) => [x + (i === 0 ? -9 : 9), y + 23]);
  const faceCy = (face.brow + face.chin) / 2;
  const neck = face.chin + 2;
  const feetTop = pose === 'sit-laptop' ? 552 : 548;
  const zones = {
    body: band(img, neck, feetTop, { pad: 2 }),
    feet: band(img, feetTop, 590, { pad: 3 }),
    head: band(img, headTop[1], face.brow + 6, { xMin: faceCx - 112, xMax: faceCx + 112, pad: 3 }),
    face: ellipse([faceCx, faceCy + 2], Math.abs(face.eyes[1][0] - face.eyes[0][0]) / 2 + 30, (face.chin - face.brow) / 2 + 3),
    'hand-right': circle(hands.right.slice(0, 2), hands.right[2]),
    'hand-left': circle(hands.left.slice(0, 2), hands.left[2]),
  };
  out.sprites.push({
    id, pose, outfit, variant, layer: 'full', file: `${id}.webp`,
    size: [m.px.width, m.px.height],
    place: m.place,
    anchors: {
      headTop: pt(headTop), eyes: face.eyes.map(pt), cheeks: cheeks.map(pt), mouth: pt(face.mouth),
      hands: [pt(hands.right), pt(hands.left)].map((h) => h.slice(0, 2)),
      ...(face.extra ? Object.fromEntries(Object.entries(face.extra).map(([k, v]) => [k, pt(v)])) : {}),
    },
    zones,
    _src: src, _eyeY: eyeY,
  });
}

// Lying asleep: polygons from colour masks (hair, skin) and the blanket's right end.
{
  const id = 'lie-sleep-pajamas', src = id;
  const m = measure[src];
  const img = await loadRGBA(`${R}/out/frame/${src}.png`);
  const hair = (r, g, b) => r < 125 && g < 95 && b < 80 && r > g;
  const skin = (r, g, b) => r > 200 && g > 150 && g < 225 && b > 110 && b < 200 && r - g > 18 && g - b > 12;
  out.sprites.push({
    id, pose: 'lie-sleep', outfit: 'pajamas', variant: 'base', layer: 'full', file: `${id}.webp`,
    size: [m.px.width, m.px.height], place: m.place,
    anchors: {
      headTop: [114, 398], eyes: [[102, 477], [143.5, 461]], cheeks: [[106.5, 489], [152.5, 472]], mouth: [133.5, 487.5],
      hands: [[187.3, 507.6], [187, 541.3]],
    },
    zones: {
      body: [[150, 470], [205, 462], [262, 470], [330, 476], [382, 520], [382, 592], [150, 592], [128, 540]],
      feet: [[318, 488], [382, 500], [384, 592], [318, 592]],
      head: hullOf(img, [40, 393, 175, 470], hair, 4),
      face: hullOf(img, [80, 435, 165, 510], skin, 3),
      'hand-right': circle([187.3, 507.6], 15),
      'hand-left': circle([187, 541.3], 15),
    },
  });
}

// Patches (eyes, stir frame) sit on top of their base sprite.
const PATCHES = [
  ...['casual-jacket', 'pajamas', 'chef', 'hoodie', 'office', 'sporty', 'streetwear', 'ao-dai', 'beach', 'date-suit'].map((o) => [`stand-${o}-blink`, `stand-${o}`, 'blink', `stand-${o}-blink`]),
  ['stand-casual-jacket-look-screen-left', 'stand-casual-jacket', 'look-screen-left', 'stand-casual-jacket-look-a'],
  ['stand-casual-jacket-look-screen-right', 'stand-casual-jacket', 'look-screen-right', 'stand-casual-jacket-look-b'],
  ['stand-hoodie-look-screen-left', 'stand-hoodie', 'look-screen-left', 'stand-hoodie-look-a'],
  ['stand-hoodie-look-screen-right', 'stand-hoodie', 'look-screen-right', 'stand-hoodie-look-b'],
  ['sleepy-pajamas-blink', 'sleepy-pajamas', 'blink', 'sleepy-pajamas-drowsy-blink'],
  ['cook-chef-blink', 'cook-chef', 'blink', 'cook-chef-blink'],
  ['sit-laptop-pajamas-blink', 'sit-laptop-pajamas', 'blink', 'sit-laptop-pajamas-blink'],
  ['sit-laptop-pajamas-type', 'sit-laptop-pajamas', 'type', 'sit-laptop-pajamas-type'],
];
for (const [id, base, variant, src] of PATCHES) {
  const p = patches[src];
  if (!p || p.full) throw new Error(`bad patch ${src}`);
  const b = out.sprites.find((s) => s.id === base);
  const meta = await sharp(`${R}/out/webp/${src}.patch.webp`).metadata();
  out.sprites.push({ id, pose: b.pose, outfit: b.outfit, variant, layer: 'patch', base, file: `${id}.webp`, size: [meta.width, meta.height], place: p.place, _src: src, _patch: true });
}

// Copy the assets with their final names.
mkdirSync(DEST, { recursive: true });
for (const s of out.sprites) {
  const from = s._patch ? `${R}/out/webp/${s._src}.patch.webp` : `${R}/out/webp/${s._src ?? s.id}.webp`;
  copyFileSync(from, `${DEST}/${s.file}`);
  const meta = await sharp(from).metadata();
  if (meta.width !== s.size[0] || meta.height !== s.size[1]) throw new Error(`size mismatch ${s.id}`);
  if (Math.abs(meta.width / PX - s.place.width) > 0.01 || Math.abs(meta.height / PX - s.place.height) > 0.01) throw new Error(`place mismatch ${s.id}`);
  delete s._src; delete s._patch; delete s._eyeY;
}

// Wardrobe thumbnails: same crop for every outfit so the figures line up.
mkdirSync(`${DEST}/thumbs`, { recursive: true });
const THUMB = { x: 94, y: 48, width: 212, height: 546 };
for (const o of ['pajamas', 'casual-jacket', 'chef', 'hoodie', 'office', 'sporty', 'streetwear', 'ao-dai', 'beach', 'date-suit']) {
  await sharp(`${R}/out/frame/stand-${o}.png`)
    .extract({ left: THUMB.x * PX, top: THUMB.y * PX, width: THUMB.width * PX, height: THUMB.height * PX })
    .resize({ height: 312, kernel: 'lanczos3' })
    .webp({ quality: 86, alphaQuality: 100, effort: 6 })
    .toFile(`${DEST}/thumbs/${o}.webp`);
}
out.thumbnails = { place: THUMB, size: [Math.round((THUMB.width * 312) / THUMB.height), 312], file: 'thumbs/<outfit>.webp' };

// Compact JSON: one sprite per line block, polygons on one line.
const json = JSON.stringify(out, (k, v) => v, 2)
  .replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, '[$1, $2]')
  .replace(/\[\s+(\[[\d., -]+\](?:,\s+\[[\d., -]+\])*)\s+\]/g, (_, inner) => `[${inner.replace(/\s+/g, ' ')}]`)
  .replace(/\[\s+(\d+),\s+(\d+),\s+(\d+),\s+(\d+)\s+\]/g, '[$1, $2, $3, $4]');
writeFileSync(`${DEST}/sprites.json`, json + '\n');
writeFileSync(`${R}/out/sprites.json`, json + '\n');
console.log('sprites', out.sprites.length, 'full', out.sprites.filter((s) => s.layer === 'full').length);
