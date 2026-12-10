// Run: npx tsx tests/startsize.test.ts
// The size a tool starts with is a share of what it is used on, as a round number, and the sizes it falls back
// through when that one does not fit are round too. And a fillet of that start size is one the kernel makes, on a
// small block and on one a metre across.
import { smallerSize, startSize } from "../src/geom";
import { after, block, check, done, near, volume } from "./kit";
import type { Feature } from "../src/doc/types";

for (const [extent, share, want] of [[20, 0.1, 2], [10, 0.1, 1], [1000, 0.1, 100], [37, 0.1, 4], [5, 0.1, 0.5], [0.4, 0.1, 0.04], [2500, 0.1, 300], [20, 0.05, 1], [1414.2, 0.25, 400], [3, 0.1, 0.3]] as number[][])
  check(`${share} of ${extent}: ${want}`, startSize(extent, share, 1) === want, startSize(extent, share, 1));
check("nothing to go by: the fallback", startSize(0, 0.1, 1) === 1 && startSize(NaN, 0.1, 7) === 7 && startSize(-5, 0.1, 2) === 2);
{
  // In an inch project the start sizes are round in inches (a round on a 20 mm block started at 2 mm, 0.079 in).
  const { setUnits } = await import("../src/units");
  setUnits("in");
  const inch = [startSize(20, 0.1, 1), startSize(254, 0.1, 1), smallerSize(25.4), smallerSize(12.7)].map((v) => +(v / 25.4).toFixed(9));
  setUnits("mm");
  check("inch project: start sizes 0.08 and 1 in, then down through 0.5 and 0.2 in", inch.join() === "0.08,1,0.5,0.2", inch);
  // Nothing to go by (the first extrude of a new project, no bodies yet): the fallback round in inches too, 0.4 and
  // 0.04 in (it was 10 mm, 0.394 in). In mm it is the fallback as given.
  setUnits("in");
  const none = [startSize(0, 0.25, 10), startSize(0, 0.1, 1)].map((v) => +(v / 25.4).toFixed(9));
  setUnits("mm");
  check("inch project, nothing to go by: 0.4 and 0.04 in; mm: 10 and 1", none.join() === "0.4,0.04" && startSize(0, 0.25, 10) === 10 && startSize(0, 0.1, 1) === 1, none);
  // A pattern's first spacing and a sketch corner's first round, too (24 mm and 2 mm were 0.945 and 0.079 in).
  const { patternSpacing, roundSig } = await import("../src/geom");
  setUnits("in");
  const more = [patternSpacing(20), roundSig(2)].map((v) => +(v / 25.4).toFixed(9));
  setUnits("mm");
  check("inch project: a pattern's spacing and a round start round in inches (0.94, 0.079)", more.join() === "0.94,0.079" && patternSpacing(20) === 24 && roundSig(217.4) === 220, more);
}
{
  const run: number[] = [300];
  while (run.length < 9) run.push(smallerSize(run[run.length - 1]));
  check("from 300 down: 200, 100, 50, 20, 10, 5, 2, 1", JSON.stringify(run) === JSON.stringify([300, 200, 100, 50, 20, 10, 5, 2, 1]), run);
  const small: number[] = [0.3];
  while (small.length < 5) small.push(smallerSize(small[small.length - 1]));
  check("from 0.3 down: 0.2, 0.1, 0.05, 0.02", JSON.stringify(small) === JSON.stringify([0.3, 0.2, 0.1, 0.05, 0.02]), small);
  check("always smaller, never nothing", [1, 2, 5, 7, 10, 0.5, 40, 99, 1e-3, 1e4].every((v) => smallerSize(v) < v && smallerSize(v) > 0));
}
// A block and a fillet of the start size on one of its upright edges: made, and the right amount taken off.
for (const s of [20, 1000]) {
  const fs = block("b", s, s, s);
  const r = startSize(s, 0.1, 1);
  const fillet = { id: "f", name: "f", type: "fillet", edges: [{ body: "b", mid: [0, 0, s / 2], dir: [0, 0, 1], length: s }], radius: r } as unknown as Feature;
  const { body, err } = await after([...fs, fillet]);
  const want = s * s * s - (r * r - (Math.PI * r * r) / 4) * s;
  check(`a block ${s} across, one edge rounded by ${r}: made, the corner's worth gone`, !err && near(volume(body), want, want * 1e-6), `${volume(body)} against ${want} ${err ?? ""}`);
}
done();
