// Time limits in tests are written for an idle machine. Run eight test files at once and the same work takes half
// as long again, so a "done in under 30 s" check fails though nothing got slower.
//
// Importing this file makes the clock the tests read (Date.now, performance.now) run slower by as much as the
// machine is slower just now: a fixed piece of work is timed every half second and compared with the fastest it has
// ever run on this machine. On an idle machine the clock is the real one. A real slowdown of the code under test
// does not slow the fixed piece of work, so it is still caught.
//
//   import "./clock";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const wall = performance.now.bind(performance);
const date = Date.now.bind(Date);

// The fixed piece of work: plain arithmetic, nothing of memory in it (a sum over memory ran cold after the kernel had
// used the processor's cache, and read the test's own work as the machine being slow).
function spin(): number {
  const t = wall();
  let s = 0.5;
  for (let i = 1; i < 600000; i++) s = Math.sqrt(s * i + 1) % 7.3;
  if (s < 0) throw new Error("never");
  return wall() - t;
}

// The fastest it has ever run here, kept beside the installed packages (not in the project's own files).
const store = join(dirname(fileURLToPath(import.meta.url)), "..", "node_modules", ".cache", "test-clock.json");
let best = Infinity;
try {
  best = Number(JSON.parse(readFileSync(store, "utf8")).best) || Infinity;
} catch {
  // Not measured yet.
}
function learn(ms: number): void {
  if (!(ms < best * 0.98)) return;
  best = ms;
  try {
    if (!existsSync(dirname(store))) mkdirSync(dirname(store), { recursive: true });
    writeFileSync(store, JSON.stringify({ best }));
  } catch {
    // Nowhere to keep it: this run only.
  }
}

/** How many times slower the machine is now than at its best (1 to 3). */
let factor = 1;
let measured = -Infinity;
let last = wall();
let told = wall();

function tick(): number {
  const now = wall();
  if (now - measured > 500) {
    spin();
    const ms = Math.min(spin(), spin());
    learn(ms);
    factor = Math.min(3, Math.max(1, ms / best));
    measured = wall();
    // (The measuring itself is not time the test spent.)
    told += (now - last) / factor;
    last = measured;
    return told;
  }
  told += (now - last) / factor;
  last = now;
  return told;
}

const date0 = date() - wall();
performance.now = () => tick();
Date.now = () => Math.round(date0 + tick());

/** How many times slower than its best the machine was at the last measurement (for a test's own report). */
export const slowdown = (): number => factor;
