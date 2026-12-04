/**
 * check:denylist — scans the files git would commit (tracked plus untracked, not ignored) for
 * secrets, tokens, local paths, real e-mail addresses, private registries and keystores
 * (AGENTS.md §10), and the messages and author/committer identities of every commit reachable from
 * HEAD (so a branch name in a merge message is caught). It also applies the private patterns of the
 * untracked `.denylist.local` (one regex per line) of this checkout and of the main worktree, so
 * every linked worktree inherits the main checkout's list. Matched text is never printed: findings
 * show file or commit, line, column and rule, and private terms in file paths are redacted.
 * Outside a git checkout (a `git archive` snapshot) it walks the tree, applies .gitignore and skips
 * the history.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import {
  DENYLIST_RULES,
  LOCAL_DENYLIST_FILE,
  gitignoreMatcher,
  isBinaryPath,
  isKeystorePath,
  looksBinary,
  parseLocalRules,
  redact,
  scanText,
} from './lib/guards.mjs';

const git = (args) =>
  execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 256 * 1024 * 1024,
  }).trim();

function listFiles() {
  try {
    return git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'])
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

/** Absolute common git directory shared by all worktrees, or `null` without git metadata. */
function gitCommonDir() {
  try {
    return git(['rev-parse', '--path-format=absolute', '--git-common-dir']);
  } catch {
    try {
      return resolve(git(['rev-parse', '--git-common-dir'])); // git older than 2.31
    } catch {
      return null;
    }
  }
}

/** Private lists of this checkout and of the main worktree (parent of the common git dir), once each. */
function privateLists() {
  const commonDir = gitCommonDir();
  const candidates = [
    { source: 'local', label: 'this checkout', path: resolve(LOCAL_DENYLIST_FILE) },
  ];
  if (commonDir) {
    candidates.push({
      source: 'main',
      label: 'main worktree',
      path: join(dirname(commonDir), LOCAL_DENYLIST_FILE),
    });
  }
  const seen = new Set();
  const lists = [];
  for (const candidate of candidates) {
    if (!existsSync(candidate.path)) continue;
    const real = realpathSync.native(candidate.path);
    const key = process.platform === 'win32' ? real.toLowerCase() : real;
    if (seen.has(key)) continue;
    seen.add(key);
    const parsed = parseLocalRules(readFileSync(candidate.path, 'utf8'), candidate.source);
    lists.push({ ...candidate, ...parsed });
  }
  return lists;
}

/** Identity lines and message of every commit reachable from HEAD, or `null` without history. */
function listCommits() {
  try {
    return git(['log', '-z', '--format=%H%n%an <%ae>%n%cn <%ce>%n%B', 'HEAD'])
      .split('\0')
      .filter((record) => record.trim() !== '')
      .map((record) => {
        const [sha = '', author = '', committer = '', ...message] = record.split('\n');
        return {
          sha: sha.trim(),
          identity: `${author}\n${committer}`,
          message: message.join('\n'),
        };
      });
  } catch {
    return null;
  }
}

const files = listFiles();
const commits = listCommits();
const lists = privateLists();
const errors = lists.flatMap((list) => list.errors);
if (errors.length > 0) {
  for (const error of errors) console.error(`  ${error}`);
  console.error('check:denylist FAILED: fix the private patterns first.');
  process.exit(2);
}
const privateRules = lists.flatMap((list) => list.rules);
const rules = [...DENYLIST_RULES, ...privateRules];

const violations = [];
for (const path of files) {
  if (isKeystorePath(path)) {
    violations.push({ path, line: 0, column: 0, rule: 'keystore', sample: 'signing key file' });
    continue;
  }
  for (const rule of privateRules) {
    if (rule.pattern.test(path)) {
      violations.push({ path, line: 0, column: 0, rule: rule.id, sample: 'file path' });
    }
  }
  if (isBinaryPath(path)) continue;
  const bytes = readFileSync(path);
  if (looksBinary(bytes)) continue;
  violations.push(...scanText(path, bytes.toString('utf8'), rules));
}
for (const commit of commits ?? []) {
  const label = `commit ${commit.sha.slice(0, 12)}`;
  violations.push(...scanText(`${label} identity`, commit.identity, rules));
  violations.push(...scanText(`${label} message`, commit.message, rules));
}

const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;
const history = commits === null ? 'no git history' : plural(commits.length, 'commit');
const sources = lists.map((list) => `${list.label} ${list.rules.length}`).join(', ');
const summary =
  `${plural(files.length, 'file')}, ${history}, ${DENYLIST_RULES.length} built-in + ` +
  `${privateRules.length} private rules (${LOCAL_DENYLIST_FILE}: ${sources || 'none'})`;
if (violations.length > 0) {
  for (const v of violations) {
    console.error(`  ${redact(v.path, rules)}:${v.line}:${v.column}  ${v.rule}  ${v.sample}`);
  }
  console.error(`check:denylist FAILED: ${violations.length} finding(s) in ${summary}.`);
  process.exit(1);
}
console.log(`check:denylist OK: ${summary}.`);
