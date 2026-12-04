/* global process, console, Buffer, URL */
// Sprite pipeline: key → match the face to the base → place in the shared frame → trimmed WebP.
// Usage: SR_ART_ROOT=<session files> node pipeline.mjs [name ...]   (no names = all)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { bbox, chromaKey, loadRGBA, lumaOnGrey, matchTemplate, placeOnCanvas, saveRGBA } from './lib.mjs';

const ROOT = process.env.SR_ART_ROOT;
const GEN = `${ROOT}/gen`;
const OUT = `${ROOT}/out`;
for (const d of ['keyed', 'frame', 'webp', 'debug']) mkdirSync(`${OUT}/${d}`, { recursive: true });

export const PX = 2; // frame pixels per viewBox unit
export const W = 400 * PX, H = 600 * PX;
const GROUND = 590 * PX;
const HAIR_TOP = 90 * PX; // base sprite: top of the hair
const FACE_X = 200 * PX;

const config = JSON.parse(readFileSync(new URL('./sprites.config.json', import.meta.url)));
const base = config.base; // { file, faceRect }
const only = process.argv.slice(2);

async function keyed(name, file) {
  const out = `${OUT}/keyed/${name}.png`;
  if (existsSync(out) && !process.env.REKEY) return loadRGBA(out);
  const img = chromaKey(await loadRGBA(`${GEN}/${file}`), config.keyOpts?.[name] ?? {});
  await saveRGBA(img, out);
  return img;
}

/** Centre x of the opaque pixels of row y. */
function rowCenter(img, y) {
  let x0 = -1, x1 = -1;
  for (let x = 0; x < img.width; x++) if (img.data[(y * img.width + x) * 4 + 3] > 128) { if (x0 < 0) x0 = x; x1 = x; }
  return (x0 + x1 + 1) / 2;
}

const measurePath = `${OUT}/measure.json`;
const results = existsSync(measurePath) ? JSON.parse(readFileSync(measurePath, 'utf8')) : {};

const baseImg = await keyed('base', base.file);
const bb = bbox(baseImg);
const baseScale = (GROUND - HAIR_TOP) / (bb.y1 + 1 - bb.y0);
const r = base.faceRect;
const baseFaceCx = rowCenter(baseImg, r.y + Math.round(r.h * 0.55));
const baseT = { s: baseScale, tx: FACE_X - baseFaceCx * baseScale, ty: GROUND - (bb.y1 + 1) * baseScale };
const baseLuma = lumaOnGrey(baseImg);

for (const sp of config.sprites) {
  if (only.length && !only.includes(sp.name)) continue;
  const img = await keyed(sp.name, sp.file);
  const ib = bbox(img);
  let t;
  let info = {};
  const contact = bbox(img, sp.contactThr ?? 128).y1 + 1;
  if (sp.name === config.baseName) {
    t = baseT;
  } else if (sp.mode === 'fit') {
    // Explicit placement: width of the figure, centre x, lowest point on the ground.
    const s = (sp.fitWidth * PX) / ib.w;
    t = { s, tx: sp.centerX * PX - (ib.x0 + ib.w / 2) * s, ty: GROUND - contact * s };
  } else {
    const mr = sp.matchRect ?? r;
    const m = matchTemplate(baseLuma, lumaOnGrey(img), mr, {
      guessX: mr.x + (sp.guess?.dx ?? 0),
      guessY: mr.y + (sp.guess?.dy ?? 0),
      window: sp.window ?? 260,
      sMin: sp.sMin ?? 0.75,
      sMax: sp.sMax ?? 1.3,
    });
    // Same face size and place as the base: base rect → frame equals target match → frame.
    let s = (baseT.s / m.s) * (sp.scaleMul ?? 1);
    const fx = baseT.tx + baseT.s * (mr.x + mr.w / 2);
    const fy = baseT.ty + baseT.s * (mr.y + mr.h / 2);
    const mx = m.x + (mr.w * m.s) / 2, my = m.y + (mr.h * m.s) / 2;
    let tx = fx - mx * s, ty = fy - my * s;
    info = { match: { s: +m.s.toFixed(4), x: m.x, y: m.y, score: +m.score.toFixed(3) }, contactBefore: +((ty + contact * s) / PX).toFixed(1) };
    if (sp.mode === 'stand') {
      // Keep the face centre and stretch uniformly so the soles land on the ground.
      const s2 = (GROUND - fy) / (contact - my);
      info.scaleCorrection = +(s2 / s).toFixed(4);
      s = s2; tx = fx - mx * s; ty = fy - my * s;
    } else if (sp.mode === 'contact') {
      // Same head size; move vertically so the lowest point rests on the contact line.
      ty += GROUND - (ty + contact * s);
    }
    t = { s, tx, ty };
  }
  if (sp.dx) t.tx += sp.dx * PX;
  if (sp.dy) t.ty += sp.dy * PX;
  const frame = await placeOnCanvas(img, t.s, t.tx, t.ty, W, H);
  await saveRGBA(frame, `${OUT}/frame/${sp.name}.png`);
  // Trim to whole viewBox units around the opaque pixels (1 unit margin).
  const fb = bbox(frame, 0);
  const ux0 = Math.max(0, Math.floor(fb.x0 / PX) - 1), uy0 = Math.max(0, Math.floor(fb.y0 / PX) - 1);
  const ux1 = Math.min(400, Math.ceil((fb.x1 + 1) / PX) + 1), uy1 = Math.min(600, Math.ceil((fb.y1 + 1) / PX) + 1);
  const crop = { left: ux0 * PX, top: uy0 * PX, width: (ux1 - ux0) * PX, height: (uy1 - uy0) * PX };
  const webp = await sharp(Buffer.from(frame.data.buffer, frame.data.byteOffset, frame.data.length), {
    raw: { width: W, height: H, channels: 4 },
  })
    .extract(crop)
    .webp({ quality: sp.quality ?? 88, alphaQuality: 100, effort: 6, smartSubsample: true })
    .toBuffer();
  writeFileSync(`${OUT}/webp/${sp.name}.webp`, webp);
  const tight = bbox(frame, 128);
  results[sp.name] = {
    file: sp.file,
    transform: { s: +t.s.toFixed(5), tx: +t.tx.toFixed(2), ty: +t.ty.toFixed(2) },
    place: { x: ux0, y: uy0, width: ux1 - ux0, height: uy1 - uy0 },
    px: { width: crop.width, height: crop.height },
    bounds: { x0: +(tight.x0 / PX).toFixed(1), y0: +(tight.y0 / PX).toFixed(1), x1: +((tight.x1 + 1) / PX).toFixed(1), y1: +((tight.y1 + 1) / PX).toFixed(1) },
    webpKB: +(webp.length / 1024).toFixed(1),
    ...info,
  };
  console.log(sp.name.padEnd(28), JSON.stringify(results[sp.name]));
}
writeFileSync(measurePath, JSON.stringify(results, null, 2));
