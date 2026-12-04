/**
 * check:size — gzip size of every file in the build output, with the total checked against the
 * first-load budget (PROJECT §6, ARCHITECTURE §11: 400 KB gzipped).
 * Usage: node scripts/check-size.mjs [--dir dist] [--max-kb 400]
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { formatKb, sizeReport } from './lib/guards.mjs';

function option(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

const dir = option('dir', 'dist');
const maxKb = Number(option('max-kb', '400'));
if (!Number.isFinite(maxKb) || maxKb <= 0) {
  console.error('check:size: --max-kb must be a positive number.');
  process.exit(2);
}
if (!existsSync(dir)) {
  console.error(`check:size: "${dir}" not found; run "npm run build" first.`);
  process.exit(2);
}

const paths = readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name));
const report = sizeReport(
  paths.map((path) => ({
    path: relative(dir, path).split(sep).join('/'),
    bytes: readFileSync(path),
  })),
);

const width = Math.max(5, ...report.rows.map((row) => row.path.length));
const line = (name, raw, gzip) =>
  `  ${name.padEnd(width)}  ${raw.padStart(11)}  ${gzip.padStart(11)}`;
console.log(`check:size: ${dir} (budget ${maxKb} KB gzip)`);
console.log(line('file', 'raw', 'gzip'));
for (const row of report.rows) console.log(line(row.path, formatKb(row.raw), formatKb(row.gzip)));
console.log(line('total', formatKb(report.raw), formatKb(report.gzip)));

if (report.gzip > maxKb * 1024) {
  console.error(`check:size FAILED: ${formatKb(report.gzip)} gzip > ${maxKb} KB.`);
  process.exit(1);
}
console.log(`check:size OK: ${formatKb(report.gzip)} gzip <= ${maxKb} KB.`);
