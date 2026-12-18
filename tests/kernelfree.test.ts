// Run: npx tsx tests/kernelfree.test.ts - what the engine leaves of the kernel's objects for JS to delete later.
//
// Each kernel object JS has not deleted waits for JS's garbage collection, which only runs between steps: whatever
// a step leaves inside a loop piles up in the engine's memory until the step ends (a cookie cutter's two rims rounded
// at once took the engine from 100 to 358 MB in one rebuild, and broke it down in a long run). Each check here asks
// a body for something the engine asks thousands of times a rebuild, and counts what was left waiting.
import { makeBox, makeCylinder, measureArea, measureVolume, type Shape3D } from "replicad";
import { hairThin } from "../src/kernel/health";
import { plainArea, plainVolume } from "../src/kernel/ocFree";
import { after, block, check, cylinder, done, near } from "./kit";
import type { Feature } from "../src/doc/types";

/** What `work` returns, and how many of the kernel's objects it left for JS to delete (of these kinds, if given). */
function waiting<T>(work: () => T, kinds?: string[]): [T, number] {
  const [count, end] = counting(kinds);
  try {
    return [work(), count()];
  } finally {
    end();
  }
}

/** The same, for work that takes its time (a rebuild). */
async function waitingFor<T>(work: () => Promise<T>, kinds?: string[]): Promise<[T, number]> {
  const [count, end] = counting(kinds);
  try {
    return [await work(), count()];
  } finally {
    end();
  }
}

/** From now on, the count of the kernel's objects left for JS to delete (of these kinds, if given); and its end. */
function counting(kinds?: string[]): [() => number, () => void] {
  const proto = FinalizationRegistry.prototype as unknown as { register: (...a: unknown[]) => void; unregister: (t: object) => boolean };
  const [reg, unreg] = [proto.register, proto.unregister];
  const mine = new Map<object, number>();
  let left = 0;
  proto.register = function (this: unknown, ...a: unknown[]) {
    const held = a[1] as { constructor?: { name?: string } } | undefined;
    const kind = held?.constructor?.name === "Object" ? (a[0] as { constructor?: { name?: string } }).constructor?.name : held?.constructor?.name;
    if (kinds && !kinds.includes(kind ?? "")) return reg.apply(this, a);
    left++;
    const token = a[2] as object | undefined;
    if (token) mine.set(token, (mine.get(token) ?? 0) + 1);
    return reg.apply(this, a);
  };
  proto.unregister = function (this: unknown, token: object) {
    const gone = unreg.call(this, token);
    if (gone) left -= mine.get(token) ?? 0;
    mine.delete(token);
    return gone;
  };
  return [
    () => left,
    () => {
      proto.register = reg;
      proto.unregister = unreg;
    },
  ];
}

// (The engine puts its own ways in place as it starts a rebuild.)
await (await import("../src/kernel/engine")).regenerate([]);

// ---------------------------------------------------------------- an edge's kind, closed or not, its period
{
  const can = makeCylinder(5, 10) as Shape3D;
  const rim = can.edges.find((e) => e.geomType === "CIRCLE")!;
  const side = can.edges.find((e) => e.geomType === "LINE")!;
  const [got, left] = waiting(() => [rim.geomType, side.geomType, rim.isClosed, side.isClosed, rim.isPeriodic, rim.period] as const);
  check("an edge's kind, whether it is closed and periodic, its period: as the kernel has them", got[0] === "CIRCLE" && got[1] === "LINE" && got[2] && !got[3] && got[4] && near(got[5], 2 * Math.PI, 1e-12), got);
  check("... and nothing of the kernel's left waiting for JS to delete it", left === 0, left);
}

// ---------------------------------------------------------------- areas and volumes, as replicad measured them
{
  const can = makeCylinder(5, 10) as Shape3D;
  const faces = can.faces;
  const [areas, left] = waiting(() => [plainArea(can), plainVolume(can), ...faces.map((f) => plainArea(f))]);
  const theirs = [measureArea(can), measureVolume(can), ...faces.map((f) => measureArea(f))];
  check("a body's area and volume, and each face's area: the very numbers replicad's measure gives", areas.length === theirs.length && areas.every((a, i) => a === theirs[i]), [areas, theirs]);
  check("... and nothing of the kernel's left waiting for JS to delete it", left === 0, left);
  // (Each face of a body measured, to find slivers.)
  const block = makeBox([0, 0, 0], [3, 4, 5]) as Shape3D;
  const [thin, leftThin] = waiting(() => hairThin(block), ["GProp_GProps"]);
  check("a body's slivers counted: none on a block, and nothing of the kernel's left waiting", thin === 0 && leftThin === 0, [thin, leftThin]);
}

// ---------------------------------------------------------------- how far apart two bodies are
// (A cut with a clearance holds what is left to its gap, measured between the bodies.)
{
  const [{ errors }, left] = await waitingFor(() => after([...block("plate", 40, 30, 10), ...cylinder("peg", 5, 20, 20, 15, -5), { id: "cut", name: "Subtract", type: "boolean", op: "subtract", target: "plate", tools: ["peg"], clearance: 0.2, keepTools: true, gen: 5 } as Feature]), ["BRepExtrema_DistShapeShape"]);
  check("a peg cut from a plate with a clearance of 0.2: built, and no measure between bodies left waiting", errors.length === 0 && left === 0, [errors, left]);
}

done();
