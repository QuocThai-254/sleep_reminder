/**
 * check:size — sizes of every file in the build output against the budgets: code (JS, CSS, HTML,
 * fonts and other text) at most 150 KB gzip in total; each image at most 350 KB; all images at most
 * 6 MB. Prints one table for code and one for images.
 * Usage: node scripts/check-size.mjs [--dir dist] [--max-code-kb 150] [--max-image-kb 350]
 *        [--max-images-mb 6]
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { SIZE_BUDGETS, checkSizeBudgets, formatKb, formatMb, sizeReport } from './lib/guards.mjs';

function option(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : String(fallback);
}

function positive(name, fallback) {
  const value = Number(option(name, fallback));
  if (!Number.isFinite(value) || value <= 0) {
    console.error(`check:size: --${name} must be a positive number.`);
    process.exit(2);
  }
  return value;
}

const dir = option('dir', 'dist');
const budgets = {
  codeGzipKb: positive('max-code-kb', SIZE_BUDGETS.codeGzipKb),
  imageKb: positive('max-image-kb', SIZE_BUDGETS.imageKb),
  imagesTotalMb: positive('max-images-mb', SIZE_BUDGETS.imagesTotalMb),
};
if (!existsSync(dir)) {
  console.error(`check:size: "${dir}" not found; run "npm run build" first.`);
  process.exit(2);
}

const files = readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name))
  .map((path) => ({ path: relative(dir, path).split(sep).join('/'), bytes: readFileSync(path) }));
const report = sizeReport(files);

const names = [...report.code.rows, ...report.images.rows].map((row) => row.path);
const width = Math.max(5, ...names.map((name) => name.length));
const line = (...cells) =>
  `  ${cells[0].padEnd(width)}${cells
    .slice(1)
    .map((cell) => `  ${cell.padStart(11)}`)
    .join('')}`;

console.log(`check:size: ${dir}`);
console.log(
  `Code: JS, CSS, HTML, fonts and other text (budget ${budgets.codeGzipKb} KB gzip in total)`,
);
console.log(line('file', 'raw', 'gzip'));
for (const row of report.code.rows)
  console.log(line(row.path, formatKb(row.raw), formatKb(row.gzip)));
console.log(line('total', formatKb(report.code.raw), formatKb(report.code.gzip)));
console.log(`Images (budget ${budgets.imageKb} KB each, ${budgets.imagesTotalMb} MB in total)`);
console.log(line('file', 'size'));
if (report.images.rows.length === 0) console.log(line('(none)', ''));
for (const row of report.images.rows) console.log(line(row.path, formatKb(row.raw)));
console.log(line('total', formatMb(report.images.raw)));

const problems = checkSizeBudgets(report, budgets);
if (problems.length > 0) {
  for (const problem of problems) console.error(`  ${problem}`);
  console.error(`check:size FAILED: ${problems.length} budget(s) exceeded.`);
  process.exit(1);
}
const largest = Math.max(0, ...report.images.rows.map((row) => row.raw));
console.log(
  `check:size OK: code ${formatKb(report.code.gzip)} gzip <= ${budgets.codeGzipKb} KB; ` +
    `images ${report.images.rows.length}, ${formatMb(report.images.raw)} <= ${budgets.imagesTotalMb} MB, ` +
    `largest ${formatKb(largest)} <= ${budgets.imageKb} KB.`,
);
