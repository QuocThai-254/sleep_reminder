/* global process, console, Buffer, URL */
// Patch builder: places a variant with its BASE sprite's transform, finds what changed inside a search
// region, and exports a feathered patch (WebP) that is composited over the base at runtime.
// Usage: SR_ART_ROOT=... node patches.mjs            (all pairs from patches.config.json)
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { loadRGBA, placeOnCanvas, saveRGBA } from './lib.mjs';

const R = process.env.SR_ART_ROOT;
const PX = 2, W = 800, H = 1200;
const measure = JSON.parse(readFileSync(`${R}/out/measure.json`, 'utf8'));
const pairs = JSON.parse(readFileSync(new URL('./patches.config.json', import.meta.url), 'utf8'));
const only = process.argv.slice(2);
const results = {};

for (const p of pairs) {
  if (only.length && !only.includes(p.variant)) continue;
  const t = measure[p.base].transform;
  const baseFrame = await loadRGBA(`${R}/out/frame/${p.base}.png`);
  const varImg = await loadRGBA(`${R}/out/keyed/${p.variant}.png`);
  const varFrame = await placeOnCanvas(varImg, t.s, t.tx, t.ty, W, H);
  await saveRGBA(varFrame, `${R}/out/frame/${p.variant}.png`);
  const [sx0, sy0, sx1, sy1] = p.search.map((v) => v * PX);
  // Changed pixels inside the search region.
  let x0 = W, y0 = H, x1 = -1, y1 = -1, changed = 0;
  const thr = p.threshold ?? 90;
  for (let y = sy0; y < sy1; y++) for (let x = sx0; x < sx1; x++) {
    const i = (y * W + x) * 4;
    let d = Math.abs(baseFrame.data[i + 3] - varFrame.data[i + 3]);
    for (let c = 0; c < 3; c++) d += Math.abs(baseFrame.data[i + c] - varFrame.data[i + c]);
    if (d > thr) {
      changed++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  const margin = (p.margin ?? 5) * PX;
  const feather = (p.feather ?? 4) * PX;
  // Whole viewBox units.
  const ux0 = Math.max(0, Math.floor((x0 - margin) / PX)), uy0 = Math.max(0, Math.floor((y0 - margin) / PX));
  const ux1 = Math.min(400, Math.ceil((x1 + 1 + margin) / PX)), uy1 = Math.min(600, Math.ceil((y1 + 1 + margin) / PX));
  const rect = { left: ux0 * PX, top: uy0 * PX, width: (ux1 - ux0) * PX, height: (uy1 - uy0) * PX };
  // Alignment check: mean abs RGB diff in a ring just outside the patch, where both should match.
  let ring = 0, ringN = 0;
  for (let y = rect.top - 6; y < rect.top + rect.height + 6; y++) for (let x = rect.left - 6; x < rect.left + rect.width + 6; x++) {
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    const inside = x >= rect.left && x < rect.left + rect.width && y >= rect.top && y < rect.top + rect.height;
    if (inside) continue;
    const i = (y * W + x) * 4;
    if (baseFrame.data[i + 3] < 250 || varFrame.data[i + 3] < 250) continue;
    for (let c = 0; c < 3; c++) ring += Math.abs(baseFrame.data[i + c] - varFrame.data[i + c]);
    ringN += 3;
  }
  if (p.full) {
    // Full frame: base outside the rect, variant inside (alpha included, so it can erase), feathered.
    const full = Buffer.alloc(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const lx = x - rect.left, ly = y - rect.top;
      const inside = lx >= 0 && ly >= 0 && lx < rect.width && ly < rect.height;
      const edge = inside ? Math.min(lx + 0.5, ly + 0.5, rect.width - lx - 0.5, rect.height - ly - 0.5) : 0;
      const f = Math.max(0, Math.min(1, edge / feather));
      const ab = baseFrame.data[i + 3] / 255, av = varFrame.data[i + 3] / 255;
      const a = ab * (1 - f) + av * f;
      for (let c = 0; c < 3; c++) {
        const pm = baseFrame.data[i + c] * ab * (1 - f) + varFrame.data[i + c] * av * f;
        full[i + c] = a > 0 ? Math.round(pm / a) : 0;
      }
      full[i + 3] = Math.round(a * 255);
    }
    const img = { data: new Uint8ClampedArray(full.buffer), width: W, height: H };
    await saveRGBA(img, `${R}/out/frame/${p.variant}.png`);
    let bx0 = W, by0 = H, bx1 = -1, by1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (full[(y * W + x) * 4 + 3] > 0) {
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
    }
    const fx0 = Math.max(0, Math.floor(bx0 / PX) - 1), fy0 = Math.max(0, Math.floor(by0 / PX) - 1);
    const fx1 = Math.min(400, Math.ceil((bx1 + 1) / PX) + 1), fy1 = Math.min(600, Math.ceil((by1 + 1) / PX) + 1);
    const webp = await sharp(full, { raw: { width: W, height: H, channels: 4 } })
      .extract({ left: fx0 * PX, top: fy0 * PX, width: (fx1 - fx0) * PX, height: (fy1 - fy0) * PX })
      .webp({ quality: 88, alphaQuality: 100, effort: 6, smartSubsample: true })
      .toBuffer();
    writeFileSync(`${R}/out/webp/${p.variant}.webp`, webp);
    results[p.variant] = {
      base: p.base,
      kind: p.kind,
      full: true,
      place: { x: fx0, y: fy0, width: fx1 - fx0, height: fy1 - fy0 },
      region: { x: ux0, y: uy0, width: ux1 - ux0, height: uy1 - uy0 },
      ringDiff: +(ring / Math.max(1, ringN)).toFixed(2),
      kb: +(webp.length / 1024).toFixed(1),
    };
    console.log(p.variant.padEnd(30), JSON.stringify(results[p.variant]));
    continue;
  }
  // Patch pixels with a feathered rectangle mask (opaque inside, fading to 0 at the edges).
  const out = Buffer.alloc(rect.width * rect.height * 4);
  for (let y = 0; y < rect.height; y++) for (let x = 0; x < rect.width; x++) {
    const i = ((rect.top + y) * W + (rect.left + x)) * 4;
    const o = (y * rect.width + x) * 4;
    const edge = Math.min(x + 0.5, y + 0.5, rect.width - x - 0.5, rect.height - y - 0.5);
    const f = Math.max(0, Math.min(1, edge / feather));
    const a = Math.min(varFrame.data[i + 3], baseFrame.data[i + 3]) * f;
    out[o] = varFrame.data[i]; out[o + 1] = varFrame.data[i + 1]; out[o + 2] = varFrame.data[i + 2]; out[o + 3] = Math.round(a);
  }
  const webp = await sharp(out, { raw: { width: rect.width, height: rect.height, channels: 4 } })
    .webp({ quality: 90, alphaQuality: 100, effort: 6 })
    .toBuffer();
  writeFileSync(`${R}/out/webp/${p.variant}.patch.webp`, webp);
  await sharp(out, { raw: { width: rect.width, height: rect.height, channels: 4 } }).png().toFile(`${R}/out/debug/patch-${p.variant}.png`);
  results[p.variant] = {
    base: p.base,
    kind: p.kind,
    place: { x: ux0, y: uy0, width: ux1 - ux0, height: uy1 - uy0 },
    changed,
    ringDiff: +(ring / Math.max(1, ringN)).toFixed(2),
    kb: +(webp.length / 1024).toFixed(1),
  };
  console.log(p.variant.padEnd(30), JSON.stringify(results[p.variant]));
}
const path = `${R}/out/patches.json`;
let all = {};
try { all = JSON.parse(readFileSync(path, 'utf8')); } catch { /* first run */ }
writeFileSync(path, JSON.stringify({ ...all, ...results }, null, 2));
