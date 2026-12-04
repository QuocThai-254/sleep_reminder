/* global Buffer */
// Art pipeline helpers. The pipeline runs in a scratch folder outside the repository (docs/art/CHARACTER.md).
import sharp from 'sharp';

export async function loadRGBA(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), width: info.width, height: info.height };
}

export async function saveRGBA(img, file) {
  await sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.length), {
    raw: { width: img.width, height: img.height, channels: 4 },
  })
    .png()
    .toFile(file);
}

/** Median of the border pixels (key colour). */
export function estimateKey(img) {
  const { data, width, height } = img;
  const rs = [], gs = [], bs = [];
  const take = (x, y) => {
    const i = (y * width + x) * 4;
    rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2]);
  };
  for (let x = 0; x < width; x += 4) { take(x, 0); take(x, 1); take(x, height - 1); take(x, height - 2); }
  for (let y = 0; y < height; y += 4) { take(0, y); take(1, y); take(width - 1, y); take(width - 2, y); }
  const med = (a) => a.sort((p, q) => p - q)[a.length >> 1];
  return [med(rs), med(gs), med(bs)];
}

/**
 * Chroma key: alpha from the greenness d = G - max(R, B), colour unmixing on partial pixels, despill
 * only near the edge (protects muted green-greys inside the figure), island removal, ~1 px soft edge.
 */
export function chromaKey(img, opts = {}) {
  const { data, width, height } = img;
  const key = opts.key ?? estimateKey(img);
  const dKey = key[1] - Math.max(key[0], key[2]);
  const dHi = opts.dHi ?? Math.min(dKey - 18, 215);
  const dLo = opts.dLo ?? 22;
  const n = width * height;
  const alpha = new Float32Array(n);
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    const d = data[i + 1] - Math.max(data[i], data[i + 2]);
    alpha[p] = d <= dLo ? 1 : d >= dHi ? 0 : (dHi - d) / (dHi - dLo);
  }
  // Island removal: keep components (alpha > 0.5, 8-connected) bigger than minArea.
  const minArea = opts.minArea ?? 400;
  const label = new Int32Array(n).fill(-1);
  const stack = new Int32Array(n);
  const keep = new Uint8Array(n);
  let comp = 0;
  for (let p = 0; p < n; p++) {
    if (alpha[p] <= 0.5 || label[p] !== -1) continue;
    let top = 0, area = 0;
    stack[top++] = p; label[p] = comp;
    const members = [];
    while (top > 0) {
      const q = stack[--top];
      members.push(q); area++;
      const x = q % width, y = (q / width) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
        const r = yy * width + xx;
        if (alpha[r] > 0.5 && label[r] === -1) { label[r] = comp; stack[top++] = r; }
      }
    }
    if (area >= minArea) for (const q of members) keep[q] = 1;
    comp++;
  }
  // Partial pixels survive only next to a kept component (within 2 px).
  const near = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    if (!keep[p]) continue;
    const x = p % width, y = (p / width) | 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < width && yy < height) near[yy * width + xx] = 1;
    }
  }
  for (let p = 0; p < n; p++) {
    if (alpha[p] > 0.5 && !keep[p]) alpha[p] = 0;
    else if (alpha[p] <= 0.5 && !near[p]) alpha[p] = 0;
  }
  // Edge band: pixels within 2 px of a (nearly) transparent pixel.
  const edge = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    if (alpha[p] >= 0.02) continue;
    const x = p % width, y = (p / width) | 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < width && yy < height) edge[yy * width + xx] = 1;
    }
  }
  // Soft edge: alpha' = min(alpha, blur3x3(alpha)).
  const soft = new Float32Array(n);
  const k = [1, 2, 1, 2, 4, 2, 1, 2, 1];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let s = 0, w = 0, j = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++, j++) {
      const xx = Math.min(width - 1, Math.max(0, x + dx)), yy = Math.min(height - 1, Math.max(0, y + dy));
      s += alpha[yy * width + xx] * k[j]; w += k[j];
    }
    const p = y * width + x;
    soft[p] = Math.min(alpha[p], s / w);
  }
  const out = new Uint8ClampedArray(n * 4);
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    const a = soft[p];
    if (a <= 0.004) { out[i] = out[i + 1] = out[i + 2] = out[i + 3] = 0; continue; }
    let r = data[i], g = data[i + 1], b = data[i + 2];
    if (alpha[p] < 0.999) {
      // Unmix from the key colour: C = a F + (1 - a) K.
      const am = Math.max(alpha[p], 0.08);
      r = (r - (1 - am) * key[0]) / am;
      g = (g - (1 - am) * key[1]) / am;
      b = (b - (1 - am) * key[2]) / am;
    }
    if (edge[p]) g = Math.min(g, Math.max(r, b) + 4); // despill on the edge band only
    out[i] = r; out[i + 1] = g; out[i + 2] = b; out[i + 3] = Math.round(a * 255);
  }
  return { data: out, width, height, key };
}

/** Bounding box of pixels with alpha > thr. */
export function bbox(img, thr = 128) {
  const { data, width, height } = img;
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] > thr) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  return { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Luma on mid-grey (transparent → 128) as Float32 for matching. */
export function lumaOnGrey(img) {
  const { data, width, height } = img;
  const out = new Float32Array(width * height);
  for (let p = 0, i = 0; p < out.length; p++, i += 4) {
    const a = data[i + 3] / 255;
    const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    out[p] = l * a + 128 * (1 - a);
  }
  return { data: out, width, height };
}

/** Box-downsample a float image by an integer factor. */
export function downsample(img, f) {
  const w = Math.floor(img.width / f), h = Math.floor(img.height / f);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) s += img.data[(y * f + dy) * img.width + x * f + dx];
    out[y * w + x] = s / (f * f);
  }
  return { data: out, width: w, height: h };
}

/** Bilinear sample of a float image. */
function sample(img, x, y) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const get = (xx, yy) => img.data[Math.min(img.height - 1, Math.max(0, yy)) * img.width + Math.min(img.width - 1, Math.max(0, xx))];
  return (get(x0, y0) * (1 - fx) + get(x0 + 1, y0) * fx) * (1 - fy) + (get(x0, y0 + 1) * (1 - fx) + get(x0 + 1, y0 + 1) * fx) * fy;
}

/** Template (rect of `base`) scaled by s, as zero-mean unit vector. */
function scaledTemplate(base, rect, s) {
  const w = Math.max(4, Math.round(rect.w * s)), h = Math.max(4, Math.round(rect.h * s));
  const t = new Float32Array(w * h);
  let mean = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = sample(base, rect.x + (x + 0.5) / s - 0.5, rect.y + (y + 0.5) / s - 0.5);
    t[y * w + x] = v; mean += v;
  }
  mean /= t.length;
  let norm = 0;
  for (let i = 0; i < t.length; i++) { t[i] -= mean; norm += t[i] * t[i]; }
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < t.length; i++) t[i] /= norm;
  return { t, w, h };
}

function ncc(target, tpl, ox, oy) {
  const { t, w, h } = tpl;
  if (ox < 0 || oy < 0 || ox + w > target.width || oy + h > target.height) return -2;
  let sum = 0, sumSq = 0, dot = 0;
  for (let y = 0; y < h; y++) {
    const row = (oy + y) * target.width + ox;
    for (let x = 0; x < w; x++) {
      const v = target.data[row + x];
      sum += v; sumSq += v * v; dot += v * t[y * w + x];
    }
  }
  const n = w * h;
  const varT = sumSq - (sum * sum) / n;
  return varT <= 1e-6 ? -2 : dot / Math.sqrt(varT);
}

/**
 * Finds `rect` of `base` inside `target` (both luma images at full resolution).
 * Returns { s, x, y, score }: the rect's top-left lands at (x, y) in target, scaled by s.
 */
export function matchTemplate(base, target, rect, opts = {}) {
  const sMin = opts.sMin ?? 0.75, sMax = opts.sMax ?? 1.3;
  const levels = [8, 2, 1];
  let best = null;
  for (const f of levels) {
    const b = f === 1 ? base : downsample(base, f);
    const t = f === 1 ? target : downsample(target, f);
    const r = { x: rect.x / f, y: rect.y / f, w: rect.w / f, h: rect.h / f };
    let scales, xs, ys;
    if (!best) {
      scales = [];
      for (let s = sMin; s <= sMax + 1e-9; s += 0.025) scales.push(s);
      const cx = opts.guessX ?? rect.x, cy = opts.guessY ?? rect.y;
      const win = (opts.window ?? 220) / f;
      xs = [Math.floor(cx / f - win), Math.ceil(cx / f + win)];
      ys = [Math.floor(cy / f - win), Math.ceil(cy / f + win)];
    } else {
      const step = f === 2 ? 0.005 : 0.002;
      const span = f === 2 ? 0.03 : 0.006;
      scales = [];
      for (let s = best.s - span; s <= best.s + span + 1e-9; s += step) scales.push(s);
      const rad = f === 2 ? 6 : 3;
      xs = [Math.floor(best.x / f - rad), Math.ceil(best.x / f + rad)];
      ys = [Math.floor(best.y / f - rad), Math.ceil(best.y / f + rad)];
    }
    let lvBest = null;
    for (const s of scales) {
      const tpl = scaledTemplate(b, r, s);
      for (let oy = ys[0]; oy <= ys[1]; oy++) for (let ox = xs[0]; ox <= xs[1]; ox++) {
        const sc = ncc(t, tpl, ox, oy);
        if (!lvBest || sc > lvBest.score) lvBest = { s, x: ox * f, y: oy * f, score: sc };
      }
    }
    best = lvBest;
  }
  return best;
}

/** Places `img` scaled by s with its pixel (0,0) at (tx, ty) of a W×H transparent canvas. */
export async function placeOnCanvas(img, s, tx, ty, W, H) {
  const rw = Math.max(1, Math.round(img.width * s)), rh = Math.max(1, Math.round(img.height * s));
  const resized = await sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.length), {
    raw: { width: img.width, height: img.height, channels: 4 },
  })
    .resize(rw, rh, { kernel: 'lanczos3' })
    .raw()
    .toBuffer();
  // Crop the part that falls on the canvas.
  let left = Math.round(tx), top = Math.round(ty);
  let cx = 0, cy = 0, cw = rw, ch = rh;
  if (left < 0) { cx = -left; cw -= cx; left = 0; }
  if (top < 0) { cy = -top; ch -= cy; top = 0; }
  if (left + cw > W) cw = W - left;
  if (top + ch > H) ch = H - top;
  const crop = await sharp(resized, { raw: { width: rw, height: rh, channels: 4 } })
    .extract({ left: cx, top: cy, width: cw, height: ch })
    .raw()
    .toBuffer();
  const canvas = await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: crop, raw: { width: cw, height: ch, channels: 4 }, left, top }])
    .raw()
    .toBuffer();
  return { data: new Uint8ClampedArray(canvas.buffer, canvas.byteOffset, canvas.length), width: W, height: H };
}
