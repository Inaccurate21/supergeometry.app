// Run: npx tsx tests/kernelfree.test.ts - what the engine leaves of the kernel's objects for JS to delete later.
//
// Each kernel object JS has not deleted waits for JS's garbage collection, which only runs between steps: whatever
// a step leaves inside a loop piles up in the engine's memory until the step ends (a cookie cutter's two rims rounded
// at once took the engine from 100 to 358 MB in one rebuild, and broke it down in a long run). Each check here asks
// a body for something the engine asks thousands of times a rebuild, and counts what was left waiting.
import { makeBox, makeCylinder, type Shape3D } from "replicad";
import { check, done, near } from "./kit";

/** What `work` returns, and how many of the kernel's objects it left for JS to delete. */
function waiting<T>(work: () => T): [T, number] {
  const proto = FinalizationRegistry.prototype as unknown as { register: (...a: unknown[]) => void; unregister: (t: object) => boolean };
  const [reg, unreg] = [proto.register, proto.unregister];
  const mine = new Map<object, number>();
  let left = 0;
  proto.register = function (this: unknown, ...a: unknown[]) {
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
  try {
    return [work(), left];
  } finally {
    proto.register = reg;
    proto.unregister = unreg;
  }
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

done();
