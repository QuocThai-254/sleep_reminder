// @vitest-environment node
// End-to-end check of scripts/check-denylist.mjs in a throwaway repository with a linked worktree.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SCRIPT = resolve('scripts/check-denylist.mjs');
// A private term that exists only in the throwaway repository's .denylist.local.
const TERM = ['Zebra', 'Corp'].join('');
const TERM_PATTERN = 'zebra[ -]?corp';

let root = '';
let main = '';
let linked = '';

const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'init.defaultBranch=main', '-c', 'commit.gpgsign=false', ...args], {
    cwd,
    stdio: 'pipe',
  });

function runCheck(cwd) {
  const result = spawnSync(process.execPath, [SCRIPT], { cwd, encoding: 'utf8' });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'sr-denylist-'));
  main = join(root, 'main');
  linked = join(root, 'linked');
  mkdirSync(main);
  git(main, 'init', '-q');
  writeFileSync(join(main, 'README.md'), 'A clean file.\n');
  writeFileSync(join(main, '.gitignore'), '.denylist.local\n');
  git(main, 'add', 'README.md', '.gitignore');
  git(
    main,
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.com',
    'commit',
    '-q',
    '-m',
    'init',
  );
  git(main, 'worktree', 'add', '-q', '--detach', linked);
  writeFileSync(join(main, '.denylist.local'), `# private terms\n${TERM_PATTERN}\n`);
});

afterAll(() => {
  if (root) rmSync(root, { recursive: true, force: true });
});

describe('check:denylist private lists', () => {
  it('passes a clean tree and reports where the private rules come from', () => {
    const mainRun = runCheck(main);
    expect(mainRun.status).toBe(0);
    expect(mainRun.output).toContain('2 files, 1 commit, ');
    const linkedRun = runCheck(linked);
    expect(linkedRun.status).toBe(0);
    expect(linkedRun.output).toContain('(.denylist.local: main worktree 1)');
  });

  it("applies the main worktree's .denylist.local inside a linked worktree", () => {
    const file = join(linked, `notes-${TERM.toLowerCase()}.txt`);
    writeFileSync(file, `Built at ${TERM}.\n`);
    try {
      const { status, output } = runCheck(linked);
      expect(status).toBe(1);
      expect(output).toContain('notes-***.txt:0:0  main:2  file path');
      expect(output).toContain('notes-***.txt:1:10  main:2  *** (9 chars)');
      expect(output.toLowerCase()).not.toContain('zebra');
    } finally {
      rmSync(file);
    }
  });

  it("applies the main checkout's own .denylist.local", () => {
    const file = join(main, 'notes.txt');
    writeFileSync(file, `Built at ${TERM}.\n`);
    try {
      const { status, output } = runCheck(main);
      expect(status).toBe(1);
      expect(output).toContain('notes.txt:1:10  local:2  *** (9 chars)');
      expect(output.toLowerCase()).not.toContain('zebra');
    } finally {
      rmSync(file);
    }
  });

  // Last: the commit stays in the linked worktree's history (the main checkout's HEAD is untouched).
  it('checks the messages and identities of the commits reachable from HEAD', () => {
    const address = ['someone', 'mail.test'].join('@');
    writeFileSync(join(linked, 'clean.txt'), 'A clean file.\n');
    git(linked, 'add', 'clean.txt');
    git(
      linked,
      '-c',
      'user.name=Test',
      '-c',
      `user.email=${address}`,
      'commit',
      '-q',
      '-m',
      `Merge branch 'team-${TERM}'`,
    );
    const { status, output } = runCheck(linked);
    expect(status).toBe(1);
    expect(output).toMatch(/commit [0-9a-f]{12} message:1:20 {2}main:2 {2}\*\*\* \(9 chars\)/);
    expect(output).toMatch(/commit [0-9a-f]{12} identity:1:7 {2}email {2}\*\*\* \(17 chars\)/);
    expect(output).toContain('3 files, 2 commits, ');
    expect(output.toLowerCase()).not.toContain('zebra');
    expect(output).not.toContain(address);
  });
});
