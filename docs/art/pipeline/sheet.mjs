/* global process, console, Buffer */
// Debug sheet: sprite frames over a grid, optional anchors and zones from a metadata file.
// Usage: node sheet.mjs out.png name1 name2 ... [--meta path/to/sprites.json] [--scale 1] [--bg #fff]
import { readFileSync } from 'node:fs';
import sharp from 'sharp';

const ROOT = process.env.SR_ART_ROOT;
const args = process.argv.slice(2);
const out = args.shift();
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const metaPath = opt('meta', null);
const scale = Number(opt('scale', '1'));
const bg = opt('bg', '#fbf7fa');
const crop = opt('crop', null); // x,y,w,h in units
const names = args;
const meta = metaPath ? JSON.parse(readFileSync(metaPath, 'utf8')) : null;

const PX = 2;
const [cx, cy, cw, ch] = crop ? crop.split(',').map(Number) : [0, 0, 400, 600];
const cellW = Math.round(cw * PX * scale), cellH = Math.round(ch * PX * scale);
const u = (v) => v * PX * scale;

function overlay(name) {
  const lines = [];
  for (let x = Math.ceil(cx / 25) * 25; x <= cx + cw; x += 25) {
    const major = x % 100 === 0;
    lines.push(`<line x1="${u(x - cx)}" y1="0" x2="${u(x - cx)}" y2="${cellH}" stroke="${major ? '#c48' : '#dcd'}" stroke-width="${major ? 1.2 : 0.6}"/>`);
    if (major || x % 50 === 0) lines.push(`<text x="${u(x - cx) + 2}" y="12" font-size="11" fill="#a36">${x}</text>`);
  }
  for (let y = Math.ceil(cy / 25) * 25; y <= cy + ch; y += 25) {
    const major = y % 100 === 0;
    lines.push(`<line x1="0" y1="${u(y - cy)}" x2="${cellW}" y2="${u(y - cy)}" stroke="${major ? '#c48' : '#dcd'}" stroke-width="${major ? 1.2 : 0.6}"/>`);
    if (major || y % 50 === 0) lines.push(`<text x="2" y="${u(y - cy) - 2}" font-size="11" fill="#a36">${y}</text>`);
  }
  lines.push(`<line x1="0" y1="${u(590 - cy)}" x2="${cellW}" y2="${u(590 - cy)}" stroke="#0a0" stroke-width="1.5"/>`);
  lines.push(`<line x1="${u(200 - cx)}" y1="0" x2="${u(200 - cx)}" y2="${cellH}" stroke="#08f" stroke-width="1"/>`);
  const m = meta?.sprites?.find((s) => s.id === name);
  if (m) {
    const colors = { head: '#f80', face: '#e0f', body: '#08f', 'hand-left': '#0b0', 'hand-right': '#bb0', feet: '#f00' };
    for (const [zone, pts] of Object.entries(m.zones ?? {})) {
      const p = pts.map(([x, y]) => `${u(x - cx)},${u(y - cy)}`).join(' ');
      lines.push(`<polygon points="${p}" fill="${colors[zone]}" fill-opacity="0.18" stroke="${colors[zone]}" stroke-width="1.5"/>`);
    }
    for (const [k, v] of Object.entries(m.anchors ?? {})) {
      const pts = Array.isArray(v[0]) ? v : [v];
      for (const [x, y] of pts) {
        lines.push(`<circle cx="${u(x - cx)}" cy="${u(y - cy)}" r="4" fill="#f0f" stroke="#fff" stroke-width="1"/>`);
        lines.push(`<text x="${u(x - cx) + 5}" y="${u(y - cy) + 4}" font-size="10" fill="#606">${k}</text>`);
      }
    }
  }
  lines.push(`<text x="${cellW - 4}" y="${cellH - 6}" font-size="14" text-anchor="end" fill="#333" font-weight="bold">${name}</text>`);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cellW}" height="${cellH}">${lines.join('')}</svg>`);
}

const cells = [];
for (const item of names) {
  const [name, metaId = name] = item.split('=');
  const frame = sharp(`${ROOT}/out/frame/${name}.png`)
    .extract({
      left: Math.floor(cx * PX),
      top: Math.floor(cy * PX),
      width: Math.min(800 - Math.floor(cx * PX), Math.round(cw * PX)),
      height: Math.min(1200 - Math.floor(cy * PX), Math.round(ch * PX)),
    })
    .resize(cellW, cellH);
  const sprite = await frame.png().toBuffer();
  const cell = await sharp({ create: { width: cellW, height: cellH, channels: 4, background: bg } })
    .composite([{ input: sprite }, { input: overlay(metaId) }])
    .png()
    .toBuffer();
  cells.push(cell);
}
const cols = Math.min(cells.length, Number(process.env.COLS ?? 5));
const rows = Math.ceil(cells.length / cols);
await sharp({ create: { width: cols * cellW, height: rows * cellH, channels: 4, background: '#fff' } })
  .composite(cells.map((input, i) => ({ input, left: (i % cols) * cellW, top: Math.floor(i / cols) * cellH })))
  .png()
  .toFile(out);
console.log('wrote', out, cols * cellW, rows * cellH);


