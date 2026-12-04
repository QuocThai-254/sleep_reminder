/// <reference types="node" />
/**
 * One-command performance run (owner: session 06; docs/qa/README.md §3.3). Checks that the machine is
 * quiet, runs E-MOT-04 (frame rate per scene, `--repeat` times) and E-MOT-06 (cold start) with one
 * worker, samples the CPU load meanwhile and prints one line per scene. The verdict uses the median
 * of the repeats, so one slow frame window does not decide it.
 *
 * Usage, from the root of the checkout or snapshot under test:
 *   node tests/e2e/perf-run.ts [--repeat 3] [--port 4186] [--force]
 * Exit code: 0 pass, 1 a scene or the cold start misses its bound, 2 the machine is busy before the run
 * (nothing measured; `--force` measures anyway), 3 the machine got busy during the run (inconclusive).
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';

const FPS_BOUND = 55;
/** Average load (all logical CPUs) above which fps measurements are not trusted. */
const QUIET_BEFORE = 25;
const QUIET_DURING = 40;

function option(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1]! : fallback;
}

const repeat = Math.max(1, Number.parseInt(option('repeat', '3'), 10) || 3);
const port = option('port', process.env.E2E_PORT ?? '4186');
const force = process.argv.includes('--force');
const cli = join(process.cwd(), 'node_modules', '@playwright', 'test', 'cli.js');
if (!existsSync(cli)) {
  console.error('perf-run: run it from the root of a checkout with node_modules (npm ci).');
  process.exit(2);
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function cpuTotals(): { idle: number; total: number } {
  let idle = 0;
  let total = 0;
  for (const { times } of cpus()) {
    idle += times.idle;
    total += times.user + times.nice + times.sys + times.idle + times.irq;
  }
  return { idle, total };
}

/** Average load of all logical CPUs over `ms`, in %. */
async function load(ms: number): Promise<number> {
  const before = cpuTotals();
  await sleep(ms);
  const after = cpuTotals();
  const total = after.total - before.total;
  return total > 0 ? 100 * (1 - (after.idle - before.idle) / total) : 0;
}

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
};
const describe = (values: readonly number[]): string =>
  values.length === 0
    ? 'no samples'
    : `median ${median(values).toFixed(0)} %, max ${Math.max(...values).toFixed(0)} %`;

interface Annotation {
  type: string;
  description?: string;
}
interface JsonResult {
  status: string;
  annotations?: Annotation[];
}
interface JsonTest {
  annotations?: Annotation[];
  results: JsonResult[];
}
interface JsonSuite {
  specs?: { title: string; tests: JsonTest[] }[];
  suites?: JsonSuite[];
}

/** Runs Playwright on `grep` with the perf group enabled; returns its exit code and JSON report. */
async function playwright(
  grep: string,
  extra: string[],
): Promise<{ code: number; suites: JsonSuite[] }> {
  const child = spawn(
    process.execPath,
    [cli, 'test', '-g', grep, '--workers=1', '--reporter=json', ...extra],
    {
      env: { ...process.env, QA_PERF: '1', E2E_PORT: port },
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  let output = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => (output += chunk));
  const code = await new Promise<number>((resolve) => child.on('close', (c) => resolve(c ?? 1)));
  const start = output.indexOf('{');
  try {
    return { code, suites: (JSON.parse(output.slice(start)) as { suites: JsonSuite[] }).suites };
  } catch {
    console.error(`perf-run: no JSON report from Playwright (exit ${code}).`);
    return { code: code || 1, suites: [] };
  }
}

/** Every annotation of `type` in the report, in run order. */
function annotations(suites: readonly JsonSuite[], type: string): string[] {
  const found: string[] = [];
  const walk = (suite: JsonSuite): void => {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) {
        for (const result of test.results) {
          const own = (result.annotations ?? []).filter((a) => a.type === type);
          const items =
            own.length > 0 ? own : (test.annotations ?? []).filter((a) => a.type === type);
          for (const item of items) if (item.description) found.push(item.description);
        }
      }
    }
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const suite of suites) walk(suite);
  return found;
}

const before: number[] = [];
for (let i = 0; i < 10; i++) before.push(await load(1000));
console.log(
  `Machine: ${cpus().length} logical CPUs; load before the run: ${describe(before)} ` +
    `(quiet below ${QUIET_BEFORE} %).`,
);
if (median(before) > QUIET_BEFORE && !force) {
  console.log('Busy: nothing measured. Wait for a quiet moment, or pass --force.');
  process.exit(2);
}

const during: number[] = [];
let sampling = true;
const sampler = (async () => {
  while (sampling) during.push(await load(2000));
})();

const fpsRun = await playwright('E-MOT-04', [`--repeat-each=${repeat}`]);
const coldRun = await playwright('E-MOT-06', []);
sampling = false;
await sampler;

const perScene = new Map<string, number[]>();
for (const entry of annotations(fpsRun.suites, 'fps')) {
  const [scene, value] = entry.split(': ');
  if (scene && value) perScene.set(scene, [...(perScene.get(scene) ?? []), Number(value)]);
}
let failed = perScene.size === 0;
console.log(
  `\nE-MOT-04 frame rate (4× CPU throttling, 390 × 844), ${repeat} run(s) per scene, bound ${FPS_BOUND} fps:`,
);
for (const [scene, values] of perScene) {
  const pass = median(values) >= FPS_BOUND;
  failed ||= !pass;
  console.log(
    `  ${scene.padEnd(12)} ${values.map((v) => v.toFixed(1).padStart(5)).join(' ')}   ` +
      `median ${median(values).toFixed(1)}, best ${Math.max(...values).toFixed(1)}  ${pass ? 'PASS' : 'FAIL'}`,
  );
}
console.log('\nE-MOT-06 cold start (median of 5 per scene, bound 2.5 s):');
const cold = annotations(coldRun.suites, 'cold start');
for (const line of cold) console.log(`  ${line}`);
failed ||= coldRun.code !== 0 || cold.length === 0;

console.log(`\nLoad during the runs: ${describe(during)} (trusted below ${QUIET_DURING} %).`);
if (median(during) > QUIET_DURING || median(before) > QUIET_BEFORE) {
  console.log('Verdict: INCONCLUSIVE (the machine was busy).');
  process.exit(3);
}
console.log(`Verdict: ${failed ? 'FAIL' : 'PASS'}`);
process.exit(failed ? 1 : 0);
