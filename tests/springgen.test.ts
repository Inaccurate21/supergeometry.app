// Run: npx tsx tests/springgen.test.ts
// Springs: rates by the textbook formulas, the pieces of the wire's path, and the parts from the engine -
// a ground compression spring standing flat between its ends, an extension spring with its loops, a torsion
// spring with its legs.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { springFault, springPlan, type SpringSpec } from "../src/kernel/spring";
import { bodyHealth, bodyProperties, regenerate } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";
import { check, done } from "./kit";

const comp: SpringSpec = { kind: "compression", D: 12, d: 1.5, turns: 6, pitch: 4, ends: "ground", leg: 0 };
const p = springPlan(comp);
check("compression rate G·d⁴/(8·D³·n) = 79300·1.5⁴/(8·12³·6)", Math.abs(p.rate - (79300 * 1.5 ** 4) / (8 * 1728 * 6)) < 1e-9, p.rate.toFixed(4));
check("…ground: free length 2·1.04d + n·p = 27.12, cut flat at 0 and there", Math.abs(p.free - 27.12) < 1e-9 && p.ground?.[0] === 0 && Math.abs(p.ground[1] - 27.12) < 1e-9);
check("…closed ends: three pieces (a turn at each end, the active ones between)", p.pieces.length === 3);
check("open ends: one helix, free length n·p + d", (() => { const o = springPlan({ ...comp, ends: "open" }); return o.pieces.length === 1 && Math.abs(o.free - 25.5) < 1e-9; })());
const tor = springPlan({ ...comp, kind: "torsion", turns: 4.25, leg: 20 });
check("torsion rate E·d⁴/(64·D·n) per degree", Math.abs(tor.rate - ((206000 * 1.5 ** 4) / (64 * 12 * 4.25)) * (Math.PI / 180)) < 1e-9);
check("…a leg each end, 20 long", tor.pieces.filter((q) => q.kind === "line").every((q) => q.kind === "line" && Math.abs(Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1], q.b[2] - q.a[2]) - 20) < 1e-9));
const ext = springPlan({ ...comp, kind: "extension", turns: 10 });
check("extension: free length coil + two loops (2·D) + wire", Math.abs(ext.free - (10 * 1.5 * 1.04 + 2 * 0.75 + 2 * 12 + 1.5)) < 1e-9, ext.free.toFixed(3));
check("a wire too thick for the coil: told", /too thick/.test(springFault({ ...comp, d: 9 }) ?? ""));
check("compression pitch less than the wire: told", /pitch/.test(springFault({ ...comp, pitch: 1.2 }) ?? ""));

setOC(await (opencascade as unknown as () => Promise<any>)());
const plane = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };
const spring = (extra: object): Feature[] => [{ id: "S", name: "S", type: "generator", kind: "spring", plane, spring: "compression", diameter: 12, wire: 1.5, turns: 6, pitch: 4, ends: "ground", leg: 20, ...extra } as Feature];
const box = (f: Feature[]) => {
  return regenerate(f).then((r) => {
    const b = r.bodies[0];
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    if (b) for (let i = 0; i < b.positions.length; i += 3) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], b.positions[i + k])), (hi[k] = Math.max(hi[k], b.positions[i + k]));
    return { errors: r.errors.map((e) => e.message).join(), lo, hi, n: r.bodies.length };
  });
};
const g = await box(spring({}));
check("ground compression spring: made, no error", !g.errors && g.n === 1, g.errors);
check("…stands flat from 0 to its free length 27.12", Math.abs(g.lo[2]) < 1e-3 && Math.abs(g.hi[2] - 27.12) < 1e-3, `${g.lo[2].toFixed(3)}..${g.hi[2].toFixed(3)}`);
check("…its outside Ø 13.5", Math.abs(g.hi[0] - g.lo[0] - 13.5) < 0.05, (g.hi[0] - g.lo[0]).toFixed(3));
const [pg] = await bodyProperties(spring({ ends: "open" }));
const wireLen = 6 * Math.hypot(Math.PI * 12, 4);
check("open: the wire's volume = its section × the coil's length", Math.abs(pg.volume - Math.PI * 0.75 ** 2 * wireLen) / (Math.PI * 0.75 ** 2 * wireLen) < 0.01, `${pg.volume.toFixed(1)} vs ${(Math.PI * 0.75 ** 2 * wireLen).toFixed(1)}`);
const e = await box(spring({ spring: "extension", turns: 10 }));
check("extension spring: made, loops and all", !e.errors && Math.abs(e.hi[2] - e.lo[2] - ext.free) < 0.1, `${e.errors} ${(e.hi[2] - e.lo[2]).toFixed(2)} vs ${ext.free.toFixed(2)}`);
// (A sound body to the engine's own check: valid, closed, one piece - each kind, two sizes.)
for (const [kind, extra] of [["compression", {}], ["extension", { turns: 6 }], ["extension", { turns: 10 }], ["extension", { diameter: 20, wire: 2, turns: 8 }], ["torsion", { turns: 4.25 }]] as const) {
  const [h] = await bodyHealth(spring({ spring: kind, ...extra }));
  check(`${kind} ${JSON.stringify(extra)}: a sound body (valid, closed, one solid)`, !!h && h.valid && h.openEdges === 0 && h.solids === 1, JSON.stringify(h && { valid: h.valid, open: h.openEdges, solids: h.solids }));
}
const t = await box(spring({ spring: "torsion", turns: 4.25 }));
check("torsion spring: made, its legs reaching out past the coil", !t.errors && Math.max(t.hi[0] - t.lo[0], t.hi[1] - t.lo[1]) > 13.5 + 10, `${t.errors} ${(t.hi[0] - t.lo[0]).toFixed(1)} ${(t.hi[1] - t.lo[1]).toFixed(1)}`);
done();
