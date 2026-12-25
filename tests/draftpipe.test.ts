// Run: npx tsx tests/draftpipe.test.ts - Draft both ways from a parting plane, and Pipe with a square or three-sided
// section: volumes worked out by hand, bends and corners, what is refused.
import { after, block, check, done, line, sketch, volume, XY } from "./kit";
import type { Feature, SketchEntity } from "../src/doc/types";

const tan = (a: number) => Math.tan((a * Math.PI) / 180);
const run = async (fs: Feature[], id: string) => {
  const { body, errors } = await after(fs, id);
  return { v: volume(body), faces: body?.faces.length ?? 0, errors };
};

// ---- a block 40 x 30 x 20, its four sides leaned from a plane 8 up
const b = block("b", 40, 30, 20);
const id = b[b.length - 1].id;
const f = (center: number[], normal: number[], area: number) => ({ body: id, center, normal, area });
const all = [f([40, 15, 10], [1, 0, 0], 600), f([0, 15, 10], [-1, 0, 0], 600), f([20, 30, 10], [0, 1, 0], 800), f([20, 0, 10], [0, -1, 0], 800)];
const draft = (more: Record<string, unknown>) => ({ id: "d", name: "Draft", type: "draft", body: id, faces: all, plane: { origin: [0, 0, 8], normal: [0, 0, 1], xDir: [1, 0, 0] }, angle: 5, ...more }) as unknown as Feature;
/** A pyramid's stump from 40 x 30, h high, its sides leaning in by a. */
const stump = (h: number, a: number) => {
  const c = h * tan(a);
  const [A, B] = [40 * 30, (40 - 2 * c) * (30 - 2 * c)];
  const mid = (40 - c) * (30 - c);
  return (h * (A + 4 * mid + B)) / 6;
};
{
  const r = await run([...b, draft({ back: 3 })], id);
  check("four sides, 5° above the plane and 3° below: two stumps on one base", !r.errors.length && Math.abs(r.v - stump(12, 5) - stump(8, 3)) < 1e-3, [r.v, stump(12, 5) + stump(8, 3), r.errors]);
  check("…and the parting line stays: each side in two faces", r.faces === 10, r.faces);
  const one = await run([...b, draft({ back: 0 })], id);
  check("one side upright: only what is above leans", Math.abs(one.v - stump(12, 5) - 1200 * 8) < 1e-3, one);
  const flip = await run([...b, draft({ back: 3, flip: true })], id);
  check("flipped: the leans change places", Math.abs(flip.v - stump(12, 3) - stump(8, 5)) < 1e-3, [flip, stump(12, 3) + stump(8, 5)]);
  const off = await run([...b, draft({ back: 3, plane: { origin: [0, 0, 30], normal: [0, 0, 1], xDir: [1, 0, 0] } })], id);
  check("a plane past the part: refused, and said", off.errors.some((e) => /has to cross the part/.test(e)), off.errors);
}

// ---- pipes
const along = (es: SketchEntity[], more: Record<string, unknown>) => run([sketch("s", XY(), es), { id: "p", name: "Pipe", type: "pipe", path: { kind: "sketch", sketch: "s", entities: es.map((e) => e.id) }, diameter: 6, mode: "new", ...more } as unknown as Feature], "p");
const ell = [line("l0", [0, 0], [40, 0]), line("l1", [40, 0], [40, 30])];
const arc = [{ id: "a0", kind: "arc", a: [20, 0], m: [20 * Math.SQRT1_2, 20 * Math.SQRT1_2], b: [0, 20] } as SketchEntity];
{
  const corner = await along(ell, { section: "square" });
  check("a square one round a sharp corner: mitred, its area times the middle's length", !corner.errors.length && Math.abs(corner.v - 36 * 70) < 0.5, corner);
  const hollow = await along(ell, { section: "square", wall: 1 });
  check("…hollow", !hollow.errors.length && Math.abs(hollow.v - (36 - 16) * 70) < 0.5, hollow);
  const bend = await along(arc, { section: "square" });
  check("a square one round a bend: Pappus", Math.abs(bend.v / (36 * 10 * Math.PI) - 1) < 1e-3, [bend, 36 * 10 * Math.PI]);
  const S3 = Math.sqrt(3);
  const tri = await along([ell[0]], { section: "triangle", wall: 0.5 });
  const inner = 6 - 2 * S3 * 0.5;
  check("a three-sided one, its wall 0.5 all round", Math.abs(tri.v - ((S3 / 4) * (36 - inner ** 2)) * 40) < 1e-2, tri);
  const turned = await along([ell[0]], { section: "square", turn: 45 });
  check("turned 45°: as much, on its corner", Math.abs(turned.v - 36 * 40) < 1e-3, turned);
  const thick = await along([ell[0]], { section: "triangle", wall: 2 });
  check("a wall that would fill it: refused, and said", thick.errors.some((e) => /fill the pipe/.test(e)), thick.errors);
  const round = await along([ell[0]], {});
  check("a round one as before", Math.abs(round.v - Math.PI * 9 * 40) < 1e-3, round);
}
done();
