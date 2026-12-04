/**
 * Pure helpers for the repository guards (ARCHITECTURE §12, AGENTS.md §10–§11).
 * Every pattern is written so that it does not match its own source text.
 */
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';

/** E-mail domains that may appear in tracked files. */
export const ALLOWED_EMAIL_DOMAINS = [
  'users.noreply.github.com',
  'example.com',
  'example.org',
  'example.net',
];

/** Extensions of files that hold signing keys; such files must never be tracked. */
export const KEYSTORE_EXTENSIONS = ['.jks', '.keystore', '.p12', '.pfx'];

/** Extensions skipped by the text scan (binary content). */
export const BINARY_EXTENSIONS = [
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.jar',
  '.pdf',
  '.zip',
  '.gz',
  '.mp3',
  '.mp4',
];

/** Exact addresses allowed besides those domains: GitHub's own commits (web edits, pull request merges). */
export const ALLOWED_EMAILS = ['noreply@github.com'];

const domainOf = (address) => address.slice(address.lastIndexOf('@') + 1).toLowerCase();

const isAllowedEmail = (address) => {
  if (ALLOWED_EMAILS.includes(address.toLowerCase())) return true;
  const domain = domainOf(address);
  return ALLOWED_EMAIL_DOMAINS.some(
    (allowed) => domain === allowed || domain.endsWith(`.${allowed}`),
  );
};

/**
 * Built-in rules. Company names, internal hosts and tool names are not listed here (they must not
 * appear in the repository at all); put them in the untracked `.denylist.local` of the main
 * checkout, one regex per line (linked worktrees inherit it).
 */
export const DENYLIST_RULES = [
  { id: 'private-key', pattern: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/ },
  { id: 'github-token', pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})/ },
  { id: 'npm-token', pattern: /\bnpm_[A-Za-z0-9]{36}\b/ },
  { id: 'aws-access-key', pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { id: 'google-api-key', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { id: 'slack-token', pattern: /\bxox[abposr]-[A-Za-z0-9-]{10,}/ },
  { id: 'jwt', pattern: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  { id: 'npm-credential', pattern: /(?:_authToken|_auth|_password)\s*=/ },
  { id: 'npm-registry-override', pattern: /^\s*(?:@[\w.-]+:)?registry\s*=/ },
  { id: 'private-registry', pattern: /\/_packaging\/|\bartifactor[y]\b|\bjfro[g]\.io\b/i },
  {
    id: 'secret-assignment',
    pattern:
      /\b(?:password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token)\b["']?\s*[:=]\s*["'][^"'\s]{12,}["']/i,
  },
  { id: 'connection-string-key', pattern: /\b(?:AccountKey|SharedAccessKey)=[A-Za-z0-9+/=]{20,}/ },
  {
    id: 'windows-user-path',
    pattern: /\b[A-Za-z]:(?:\\\\?|\/)(?:Users|Documents and Settings)(?:\\\\?|\/)[^\\/\s"'`<>|]+/i,
  },
  {
    id: 'unix-home-path',
    pattern: /(?:^|[\s"'`(=:])(?:\/home\/[a-z_][a-z0-9_.-]*|\/Users\/[A-Za-z0-9_.-]+)\//,
  },
  {
    id: 'email',
    pattern: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/,
    allow: isAllowedEmail,
  },
];

/** Name of the untracked file with private patterns (company, accounts, hosts), one regex per line. */
export const LOCAL_DENYLIST_FILE = '.denylist.local';

/**
 * `.denylist.local` → rules (one regex per line, case-insensitive; blank lines and `#` comments
 * skipped). Rule ids are `<source>:<line>`.
 */
export function parseLocalRules(text, source = 'local') {
  const rules = [];
  const errors = [];
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) return;
    try {
      rules.push({ id: `${source}:${index + 1}`, pattern: new RegExp(line, 'i') });
    } catch {
      // The engine's message repeats the pattern, which is private: report the line only.
      errors.push(`${source}:${index + 1}: invalid regular expression in ${LOCAL_DENYLIST_FILE}`);
    }
  });
  return { rules, errors };
}

/** Stands in for matched text in the guard's output: secrets and private terms are never printed. */
export function mask(value) {
  return `*** (${[...value].length} chars)`;
}

const globalOf = (pattern) =>
  new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);

/** `text` with every disallowed match of `rules` replaced by `***` (for paths in the output). */
export function redact(text, rules) {
  return rules.reduce(
    (out, rule) =>
      out.replace(globalOf(rule.pattern), (match) =>
        match === '' || rule.allow?.(match) ? match : '***',
      ),
    text,
  );
}

/** Violations of `rules` in `text`, one per rule and line. */
export function scanText(path, text, rules) {
  const violations = [];
  text.split(/\r?\n/).forEach((line, index) => {
    for (const rule of rules) {
      for (const match of line.matchAll(globalOf(rule.pattern))) {
        if (rule.allow?.(match[0])) continue;
        violations.push({
          path,
          line: index + 1,
          column: (match.index ?? 0) + 1,
          rule: rule.id,
          sample: mask(match[0].trim()),
        });
        break;
      }
    }
  });
  return violations;
}

const extensionOf = (path) => {
  const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? '' : name.slice(dot);
};

export const isKeystorePath = (path) => KEYSTORE_EXTENSIONS.includes(extensionOf(path));
export const isBinaryPath = (path) => BINARY_EXTENSIONS.includes(extensionOf(path));
/** NUL byte in the first 8 KB means binary content. */
export const looksBinary = (bytes) => bytes.subarray(0, 8192).includes(0);

const globToRegExp = (glob) =>
  glob
    .split('**')
    .map((part) =>
      part
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '[^/]*')
        .replace(/\?/g, '[^/]'),
    )
    .join('.*');

/**
 * Matcher for the .gitignore subset this repository uses (`name`, `name/`, `a/b/`, `*.ext`, `!x`), for
 * trees without git metadata such as a `git archive` snapshot. Returns `(path, isDirectory) => ignored`.
 */
export function gitignoreMatcher(text) {
  const rules = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map((line) => {
      const negated = line.startsWith('!');
      let pattern = negated ? line.slice(1) : line;
      const directoryOnly = pattern.endsWith('/');
      if (directoryOnly) pattern = pattern.slice(0, -1);
      const anchored = pattern.includes('/');
      if (pattern.startsWith('/')) pattern = pattern.slice(1);
      const body = globToRegExp(pattern);
      return {
        negated,
        directoryOnly,
        regex: new RegExp(anchored ? `^${body}$` : `(?:^|/)${body}$`),
      };
    });
  return (path, isDirectory) => {
    let ignored = false;
    for (const rule of rules) {
      if (rule.directoryOnly && !isDirectory) continue;
      if (rule.regex.test(path)) ignored = !rule.negated;
    }
    return ignored;
  };
}

const REGISTRY_HINT =
  /registry|npmjs|\/_packaging\/|pkgs\.|artifactor|jfrog|nexus|\.tgz(?:$|[?#])/i;
const URL_LIKE = /^(?:https?|git(?:\+[a-z]+)?|ssh|file):/i;

/**
 * Lockfile problems: any `resolved` field, any registry URL, any URL outside `funding` metadata
 * (ADR-008: the lockfile must not contain registry hosts).
 */
export function checkLockfile(text) {
  let lock;
  try {
    lock = JSON.parse(text);
  } catch (error) {
    return [`not valid JSON (${error.message})`];
  }
  const problems = [];
  const walk = (value, path) => {
    if (typeof value === 'string') {
      if (!URL_LIKE.test(value)) return;
      const inFunding = path.some((key) => key === 'funding');
      if (!inFunding) problems.push(`${path.join('.')}: URL outside funding metadata`);
      else if (REGISTRY_HINT.test(value)) problems.push(`${path.join('.')}: registry URL`);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item, index) => walk(item, [...path, String(index)]));
      return;
    }
    if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        if (key === 'resolved') problems.push(`${[...path, key].join('.')}: "resolved" field`);
        else walk(child, [...path, key]);
      }
    }
  };
  walk(lock, []);
  return problems;
}

/** `.npmrc` must keep registry URLs out of the lockfile (ADR-008). */
export function checkNpmrc(text) {
  return /^\s*omit-lockfile-registry-resolved\s*=\s*true\s*$/m.test(text)
    ? []
    : ['.npmrc: missing "omit-lockfile-registry-resolved=true"'];
}

/** Image file types: budgeted per file and in total; every other file in the build counts as code. */
export const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.svg', '.ico'];
export const isImagePath = (path) => IMAGE_EXTENSIONS.includes(extensionOf(path));

/** Build size budgets: code (JS, CSS, HTML, fonts, other text) in gzip; images as stored. */
export const SIZE_BUDGETS = Object.freeze({ codeGzipKb: 150, imageKb: 350, imagesTotalMb: 6 });

/**
 * Sizes of the build output `files` ({ path, bytes }) split into code (raw and gzip) and images (raw:
 * they are already compressed), with totals. Images also include the committed `art` (images under
 * src/assets) that the build does not contain yet: art lands before the code that loads it, and the
 * budgets must hold from the start. The build copies image bytes unchanged, so an image counts once by
 * content; `built` tells whether it is in the build. Rows are sorted by path.
 */
export function sizeReport(files, art = []) {
  const byPath = (a, b) => a.path.localeCompare(b.path);
  const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
  const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
  const code = files
    .filter(({ path }) => !isImagePath(path))
    .map(({ path, bytes }) => ({
      path,
      raw: bytes.length,
      gzip: gzipSync(bytes, { level: 9 }).length,
    }))
    .sort(byPath);
  const built = files.filter(({ path }) => isImagePath(path));
  const seen = new Set(built.map(({ bytes }) => digest(bytes)));
  const notBuilt = [...art]
    .filter(({ path }) => isImagePath(path))
    .sort(byPath)
    .filter(({ bytes }) => {
      const hash = digest(bytes);
      if (seen.has(hash)) return false;
      seen.add(hash);
      return true;
    });
  const images = [
    ...built.map(({ path, bytes }) => ({ path, raw: bytes.length, built: true })),
    ...notBuilt.map(({ path, bytes }) => ({ path, raw: bytes.length, built: false })),
  ].sort(byPath);
  return {
    code: { rows: code, raw: sum(code, 'raw'), gzip: sum(code, 'gzip') },
    images: { rows: images, raw: sum(images, 'raw') },
  };
}

export const formatKb = (bytes) => `${(bytes / 1024).toFixed(2)} KB`;
export const formatMb = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

/** Budget violations of a size report (empty when everything fits). */
export function checkSizeBudgets(report, budgets = SIZE_BUDGETS) {
  const problems = [];
  if (report.code.gzip > budgets.codeGzipKb * 1024) {
    problems.push(`code: ${formatKb(report.code.gzip)} gzip > ${budgets.codeGzipKb} KB`);
  }
  for (const row of report.images.rows) {
    if (row.raw > budgets.imageKb * 1024) {
      problems.push(`${row.path}: ${formatKb(row.raw)} > ${budgets.imageKb} KB per image`);
    }
  }
  if (report.images.raw > budgets.imagesTotalMb * 1024 * 1024) {
    problems.push(`images: ${formatMb(report.images.raw)} > ${budgets.imagesTotalMb} MB in total`);
  }
  return problems;
}
