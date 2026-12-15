// Run: npx tsx tests/stepgenblend.test.ts - a round or bevel made before the engine learned new ways is still
// built the way it was (see ENGINE_GEN); one made now gets the new way.
import opencascade from "replicad-opencascadejs";
import { setOC, measureVolume } from "replicad";
import { debugBodies, regenerate } from "../src/kernel/engine";
setOC(await (opencascade as unknown as () => Promise<any>)());

const XY = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };
const vol = (id: string) => {
  const b = debugBodies().get(id);
  return b ? Math.abs(measureVolume(b as any)) : NaN;
};
let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, info = "") => {
  if (ok) passed++;
  else failed++;
  console.log(ok ? "ok  " : "FAIL", name, ok ? "" : info);
};
const run = async (fs: any[]) => {
  const r: any = await regenerate(fs);
  return { msg: r.errors.map((e: any) => e.message).join(" | "), notes: (r.notes ?? []).map((e: any) => e.message).join(" | "), edges: [...r.errors, ...(r.notes ?? [])].flatMap((e: any) => e.edges ?? []).length };
};

// A block 8 wide, both its top edges rounded 5: more than there is room for.
const L = 40, W = 8, H = 10;
const block = [
  { id: "s", name: "s", type: "sketch", plane: XY, entities: [{ id: "r", kind: "rect", center: [0, 0], w: L, h: W, rotation: 0 }], constraints: [] },
  { id: "b", name: "b", type: "extrude", source: { kind: "profile", sketch: "s", regions: [{ c: [0, 0], a: L * W }] }, distance: H, mode: "new" },
];
const e = (y: number, z: number) => ({ body: "b", mid: [0, y, z], dir: [1, 0, 0], length: L });
const round = { id: "f", name: "f", type: "fillet", radius: 5, edges: [e(4, H), e(-4, H)] };
const whole = L * W * H;
const top = L * (W * H - (8 - 2 * Math.PI) * 4);

let r = await run([...block, { ...round, gen: 0 }]);
check("a round made earlier, too big for its wall: refused as it was, the block whole", /doesn't fit|too narrow/.test(r.msg) && Math.abs(vol("b") - whole) < 1e-6, `${r.msg} ${vol("b")}`);
r = await run([...block, { ...round, gen: 1 }]);
check("the same round made now: the top rounded right over, with a note", !r.msg && /as large as the wall allows \(4\)/.test(r.notes) && Math.abs(vol("b") - top) < 0.01, `${r.msg} ${r.notes} ${vol("b")}`);
r = await run([...block, round]);
check("and one with no generation said (a tool's preview): today's way", !r.msg && Math.abs(vol("b") - top) < 0.01, `${r.msg} ${vol("b")}`);
r = await run([...block, { ...round, gen: 0 }]);
check("the earlier one again, after the new one was built: still refused", /doesn't fit|too narrow/.test(r.msg) && Math.abs(vol("b") - whole) < 1e-6, `${r.msg} ${vol("b")}`);

// Three edges picked, two of them the top edges of a rib 2 wide: no room there for 1.5 each.
{
  const step = [
    ...block,
    { id: "s2", name: "s2", type: "sketch", plane: { origin: [0, 0, H], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: [{ id: "r", kind: "rect", center: [-19, 0], w: 2, h: W, rotation: 0 }], constraints: [] },
    { id: "c", name: "c", type: "extrude", source: { kind: "profile", sketch: "s2", regions: [{ c: [-19, 0], a: 2 * W }] }, distance: 6, mode: "join", targets: ["b"] },
  ];
  // The rib's two long top edges (2 apart: no room for 1.5 each) and the block's far end edge (room).
  const edges = [
    { body: "b", mid: [-20, 0, H + 6], dir: [0, 1, 0], length: W },
    { body: "b", mid: [-18, 0, H + 6], dir: [0, 1, 0], length: W },
    { body: "b", mid: [20, 0, H], dir: [0, 1, 0], length: W },
  ];
  const f = { id: "f", name: "f", type: "fillet", radius: 1.5, edges };
  const before = (await run(step), vol("b"));
  const old = await run([...step, { ...f, gen: 0 }]);
  check("a pick with edges that have no room, made earlier: refused whole as it was", !!old.msg && Math.abs(vol("b") - before) < 1e-6 && old.edges === 0, `${old.msg} ${vol("b")} ${before}`);
  const now = await run([...step, { ...f, gen: 1 }]);
  check("made now: built, and what was left out or made smaller is said", !now.msg && !!now.notes && vol("b") < before - 1e-3, `${now.msg} | ${now.notes} | ${vol("b")} ${before}`);
}

// A tool's preview has no generation (today's); the step put in at the tick has today's written in. It is the same
// step, taken as built - it was built all over again, as long as the preview had taken.
{
  const { ENGINE_GEN } = await import("../src/doc/types");
  const f = { id: "f", name: "f", type: "fillet", radius: 1, edges: [e(4, H), e(-4, H)] };
  await run([...block, f]);
  const shown = debugBodies().get("b");
  await run([...block, { ...f, gen: ENGINE_GEN }]);
  check("a new step put in at the tick is taken as its preview built it, not built again", debugBodies().get("b") === shown && !!shown);
  await run([...block, { ...f, gen: 0 }]);
  check("... one of an earlier generation is built for itself", debugBodies().get("b") !== shown);
}

console.log(failed ? `${failed} failed, ${passed} passed` : `all ${passed} passed`);
process.exit(failed ? 1 : 0);
