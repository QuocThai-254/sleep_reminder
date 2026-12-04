/**
 * check:lockfile — fails when package-lock.json contains a `resolved` field or a registry URL, or when
 * .npmrc no longer keeps registry URLs out of the lockfile (ADR-008, AGENTS.md §11).
 * Usage: node scripts/check-lockfile.mjs [lockfile] [npmrc]
 */
import { existsSync, readFileSync } from 'node:fs';
import { checkLockfile, checkNpmrc } from './lib/guards.mjs';

const [lockPath = 'package-lock.json', npmrcPath = '.npmrc'] = process.argv.slice(2);

const problems = [];
if (existsSync(lockPath)) problems.push(...checkLockfile(readFileSync(lockPath, 'utf8')));
else problems.push(`${lockPath}: not found`);
if (existsSync(npmrcPath)) problems.push(...checkNpmrc(readFileSync(npmrcPath, 'utf8')));
else problems.push(`${npmrcPath}: not found`);

if (problems.length > 0) {
  for (const problem of problems.slice(0, 20)) console.error(`  ${problem}`);
  if (problems.length > 20) console.error(`  … and ${problems.length - 20} more`);
  console.error(`check:lockfile FAILED: ${problems.length} problem(s) in ${lockPath}.`);
  process.exit(1);
}
const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
const packages = Object.keys(lock.packages ?? {}).filter((key) => key !== '').length;
console.log(`check:lockfile OK: ${packages} packages, no "resolved" fields, no registry URLs.`);
