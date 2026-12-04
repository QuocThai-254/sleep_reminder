/**
 * check:denylist — scans the files git would commit (tracked plus untracked, not ignored) for
 * secrets, tokens, local paths, real e-mail addresses, private registries and keystores
 * (AGENTS.md §10). Also applies the untracked `.denylist.local` (one regex per line) when present.
 * Outside a git checkout (a `git archive` snapshot) it walks the tree and applies .gitignore.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import {
  DENYLIST_RULES,
  gitignoreMatcher,
  isBinaryPath,
  isKeystorePath,
  looksBinary,
  parseLocalRules,
  scanText,
} from './lib/guards.mjs';

const LOCAL_FILE = '.denylist.local';

function listFiles() {
  try {
    return execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .split('\0')
      .filter((path) => path !== '' && existsSync(path));
  } catch {
    const gitignore = existsSync('.gitignore') ? readFileSync('.gitignore', 'utf8') : '';
    const ignored = gitignoreMatcher(gitignore);
    const files = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir || '.', { withFileTypes: true })) {
        const path = dir ? `${dir}/${entry.name}` : entry.name;
        if (entry.name === '.git' || ignored(path, entry.isDirectory())) continue;
        if (entry.isDirectory()) walk(path);
        else if (entry.isFile()) files.push(path);
      }
    };
    walk('');
    return files;
  }
}

const files = listFiles();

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
