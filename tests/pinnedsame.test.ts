(globalThis as any).document ??= { createElement: () => ({ style: {}, classList: { add() {}, toggle() {}, remove() {} }, append() {}, addEventListener() {} }), getElementById: () => null, body: { append() {} }, addEventListener() {}, documentElement: { style: {} } };
(globalThis as any).window ??= { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
(globalThis as any).localStorage ??= { getItem: () => null, setItem() {} };
// Run: npx tsx tests/pinnedsame.test.ts - a pinned measurement stays on the face or edge it was pinned on, and says so
// when that is gone. A hole deleted, its pin showed another hole's size; a boss deleted, its height was the plate's.
const { after, bodies, check, done, rect, circle, sketch, XY, profile } = await import("./kit");
const M = await import("../src/tools/measure");
void bodies;
const plate = [rect("p", 0, 0, 60, 30)];
const P: any[] = [sketch("s", XY(), plate), { id: "b", name: "b", type: "extrude", source: profile("s", plate), distance: 5, mode: "new" }];
const hole = (id: string, x: number, r: number): any[] => {
  const e = [circle(`c${id}`, x, 15, r)];
  return [sketch(`s${id}`, XY(5), e), { id, name: id, type: "extrude", source: profile(`s${id}`, e), distance: -5, mode: "cut", target: "b" }];
};
const boss = (h: number): any[] => {
  const e = [rect("r", 20, 10, 40, 20)];
  return [sketch("sbo", XY(5), e), { id: "bo", name: "bo", type: "extrude", source: profile("sbo", e), distance: h, mode: "join", target: "b" }];
};
const view = async (fs: any[]) => {
  const { r } = await after(fs);
  return { body: (id: string) => r.bodies.find((b: any) => b.id === id), vertexOf: () => null } as any;
};
const pinned = (v: any, its: any[], name: RegExp): any => {
  const row = M.measureRows(v, its, false).find((r: any) => name.test(r.name))! as any;
  return { name: row.name.split(" · ")[0], text: row.value, at: row.at, of: its.map((i) => M.marked(v, i)) };
};
const now = (v: any, pin: any) => (M.remeasured(v, pin) ?? M.gonePin(pin)).text;
const flat = (v: any, z: number, n: number) => ({ kind: "face", body: "b", face: v.body("b").faces.findIndex((q: any) => Math.abs(q.center[2] - z) < 1e-6 && Math.abs(q.normal[2] - n) < 1e-6) });
{
  const v = await view([...P, ...hole("h1", 15, 3), ...hole("h2", 45, 5)]);
  const f = v.body("b").faces.findIndex((q: any) => q.type === "CYLINDRE" && q.center[0] < 30);
  const pin = pinned(v, [{ kind: "face", body: "b", face: f }], /Diameter/);
  check("a hole pinned: its diameter", /6 mm/.test(pin.text), pin.text);
  check("the hole deleted, another there: gone, not the other's", now(await view([...P, ...hole("h2", 45, 5)]), pin) === `Gone (was ${pin.text})`, now(await view([...P, ...hole("h2", 45, 5)]), pin));
  check("moved past the other and made bigger: followed", /8 mm/.test(now(await view([...P, ...hole("h1", 52, 4), ...hole("h2", 30, 5)]), pin)), now(await view([...P, ...hole("h1", 52, 4), ...hole("h2", 30, 5)]), pin));
  const e = v.body("b").edges.findIndex((q: any) => q.type === "CIRCLE" && q.mid[0] < 30 && Math.abs(q.mid[2] - 5) < 1e-6);
  const rim = pinned(v, [{ kind: "edge", body: "b", edge: e }], /Diameter|Radius|Length/);
  check("a rim pinned, its hole deleted: gone", /^Gone/.test(now(await view([...P, ...hole("h2", 45, 5)]), rim)), [rim.name, now(await view([...P, ...hole("h2", 45, 5)]), rim)]);
}
{
  const v = await view([...P, ...boss(15)]);
  const pin = pinned(v, [flat(v, 20, 1), flat(v, 0, -1)], /^(Minimum distance|Distance)/);
  check("a boss's height pinned", /^20 /.test(pin.text), pin.text);
  check("the boss made taller: followed", /^30 /.test(now(await view([...P, ...boss(25)]), pin)), now(await view([...P, ...boss(25)]), pin));
  check("the boss deleted: gone, not the plate's 5", now(await view(P), pin) === `Gone (was ${pin.text})`, now(await view(P), pin));
  // Its top moved up by a step of its own, which makes the face anew.
  const top = v.body("b").faces[flat(v, 20, 1).face];
  const up = await view([...P, ...boss(15), { id: "mv", name: "mv", type: "moveFace", faces: [{ body: "b", center: top.center, normal: top.normal, area: top.area, step: top.step, curve: top.curve }], translate: [0, 0, 4] }]);
  check("its top moved up by another step: followed", /^24 /.test(now(up, pin)), now(up, pin));
  // Pinned before the step was kept with it.
  const { step: _s, known: _k, curve: _c, ...old } = pin.of[0];
  check("a pin of before this: as it was", /^30 /.test(now(await view([...P, ...boss(25)]), { ...pin, of: [old, pin.of[1]] })), old);
  const gone = M.gonePin(pin);
  check("shown as gone, and kept so when another is pinned: said once", M.gonePin(gone).text === gone.text && M.asPinned(gone).text === pin.text, M.gonePin(gone).text);
}
done();
