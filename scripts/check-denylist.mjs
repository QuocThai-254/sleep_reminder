/**
 * check:denylist — scans the files git would commit (tracked plus untracked, not ignored) for
 * secrets, tokens, local paths, real e-mail addresses, private registries and keystores
 * (AGENTS.md §10). Also applies the untracked `.denylist.local` (one regex per line) when present.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import {
  DENYLIST_RULES,
  isBinaryPath,
  isKeystorePath,
  looksBinary,
  parseLocalRules,
  scanText,
} from './lib/guards.mjs';

const LOCAL_FILE = '.denylist.local';

const files = execFileSync(
  'git',
  ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
  {
    encoding: 'utf8',
  },
)
  .split('\0')
  .filter((path) => path !== '' && existsSync(path));

const local = existsSync(LOCAL_FILE)
  ? parseLocalRules(readFileSync(LOCAL_FILE, 'utf8'))
  : { rules: [], errors: [] };
if (local.errors.length > 0) {
  for (const error of local.errors) console.error(error);
  process.exit(2);
}
const rules = [...DENYLIST_RULES, ...local.rules];

const violations = [];
for (const path of files) {
  if (isKeystorePath(path)) {
    violations.push({ path, line: 0, column: 0, rule: 'keystore', sample: 'signing key file' });
    continue;
  }
  for (const rule of local.rules) {
    if (rule.pattern.test(path)) {
      violations.push({ path, line: 0, column: 0, rule: rule.id, sample: 'file path' });
    }
  }
  if (isBinaryPath(path)) continue;
  const bytes = readFileSync(path);
  if (looksBinary(bytes)) continue;
  violations.push(...scanText(path, bytes.toString('utf8'), rules));
}

const summary = `${files.length} files, ${DENYLIST_RULES.length} built-in + ${local.rules.length} local rules`;
if (violations.length > 0) {
  for (const v of violations) {
    console.error(`  ${v.path}:${v.line}:${v.column}  ${v.rule}  ${v.sample}`);
  }
  console.error(`check:denylist FAILED: ${violations.length} finding(s) in ${summary}.`);
  process.exit(1);
}
console.log(`check:denylist OK: ${summary}.`);
