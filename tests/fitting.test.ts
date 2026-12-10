// Run: npx tsx tests/fitting.test.ts
// Pipe fittings: where the ends are (centre to end), the faults, and the solids - an elbow's wall volume against a
// torus section and straights, a tee, a reducer turned round its axis, sockets a pipe fits in.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { fittingEnds, fittingFault, type FittingSpec } from "../src/kernel/fitting";
import { bodyInterference, bodyProperties, regenerate } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";
import { arrangement, regionRef } from "../src/sketch/regions";
import { check, done } from "./kit";

const base: FittingSpec = { kind: "elbow", D: 32, D2: 25, wall: 2.4, angle: 90, bend: 48, length: 25, sockets: false, depth: 22, play: 0.2 };
const el = fittingEnds(base);
check("elbow 90°: centre to end = straight + bend", Math.abs(el.centreToEnd[0] - 73) < 1e-9, String(el.centreToEnd[0]));
check("…its far end at (bend + straight, bend + straight) and looking along x", Math.abs(el.ends[1].at[0] - 73) < 1e-9 && Math.abs(el.ends[1].at[2] - 73) < 1e-9 && Math.abs(el.ends[1].out[0] - 1) < 1e-9);
check("elbow 45°: straight + bend·tan 22.5°", Math.abs(fittingEnds({ ...base, angle: 45 }).centreToEnd[0] - (25 + 48 * Math.tan(Math.PI / 8))) < 1e-9);
check("a bend tighter than the pipe: told", /bend/.test(fittingFault({ ...base, bend: 10 }) ?? ""));
check("a tee's branch bigger than its run: told", /branch/.test(fittingFault({ ...base, kind: "tee", D2: 40 }) ?? ""));
check("a reducer that grows: told", /small end/.test(fittingFault({ ...base, kind: "reducer", D2: 40 }) ?? ""));
check("sockets deeper than an elbow's straights: told", /sockets' depth/.test(fittingFault({ ...base, sockets: true, depth: 30 }) ?? ""));

setOC(await (opencascade as unknown as () => Promise<any>)());
const plane = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };
const fit = (extra: object): Feature[] => [{ id: "F", name: "F", type: "generator", kind: "fitting", plane, fitting: "elbow", diameter: 32, diameter2: 25, thick: 2.4, angle: 90, bend: 48, length: 25, sockets: false, depth: 22, clearance: 0.2, ...extra } as Feature];
const ring = Math.PI * (16 ** 2 - 13.6 ** 2);
const [e] = await bodyProperties(fit({}));
const want = ring * (2 * 25 + 48 * (Math.PI / 2));
check("elbow: the wall's volume = ring × axis length", Math.abs(e.volume - want) / want < 0.005, `${e.volume.toFixed(0)} vs ${want.toFixed(0)}`);
const bbox = async (f: Feature[]) => {
  const r = await regenerate(f);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const b of r.bodies) for (let i = 0; i < b.positions.length; i += 3) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], b.positions[i + k])), (hi[k] = Math.max(hi[k], b.positions[i + k]));
  return { lo, hi, errors: r.errors.map((x) => x.message).join(), notes: r.notes ?? [] };
};
const eb = await bbox(fit({}));
check("…standing on the plane, reaching 73 + 16 up and 73 across", !eb.errors && Math.abs(eb.lo[2]) < 1e-3 && Math.abs(eb.hi[2] - 89) < 0.05 && Math.abs(eb.hi[0] - 73) < 0.05, `${eb.errors} ${eb.hi.map((v) => v.toFixed(2))}`);
const [t] = await bodyProperties(fit({ fitting: "tee", length: 40 }));
const teeWant = ring * 80 + Math.PI * (12.5 ** 2 - 10.1 ** 2) * 40 - /* the branch's wall inside the run */ 0;
check("tee: made, its wall about the run's and the branch's (less where they cross)", t.volume > ring * 80 && t.volume < teeWant, `${t.volume.toFixed(0)} in ${(ring * 80).toFixed(0)}..${teeWant.toFixed(0)}`);
const [r] = await bodyProperties(fit({ fitting: "reducer", length: 20 }));
const cone = (R1: number, R2: number, h: number) => (Math.PI * h * (R1 * R1 + R1 * R2 + R2 * R2)) / 3;
const redWant = ring * 16 + Math.PI * (12.5 ** 2 - 10.1 ** 2) * 12.5 + cone(16, 12.5, 20) - cone(13.6, 10.1, 20);
check("reducer: the wall turned round the axis, its volume to the formula", Math.abs(r.volume - redWant) / redWant < 1e-3, `${r.volume.toFixed(1)} vs ${redWant.toFixed(1)}`);
// Sockets: a pipe of the size given slides in without touching.
const sock = fit({ sockets: true });
const disc = [{ id: "c", kind: "circle", center: [0, 0], radius: 16 }];
const pipeSketch = { id: "ps", name: "ps", type: "sketch", plane: { origin: [0, 0, -10], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: disc } as unknown as Feature;
const pipeOf = (h: number) => [pipeSketch, { id: "P", name: "P", type: "extrude", source: { kind: "profile", sketch: "ps", regions: arrangement(disc as any).regions.map(regionRef) }, distance: h, mode: "new" } as unknown as Feature];
const sb = await bbox(sock);
check("elbow with sockets: made, outside Ø 32 + 2·(0.2 + 2.4)", !sb.errors && Math.abs(sb.hi[1] - sb.lo[1] - 37.2) < 0.05, `${sb.errors} ${(sb.hi[1] - sb.lo[1]).toFixed(2)}`);
const hit = await bodyInterference([...sock, ...pipeOf(31.9)]);
check("…a Ø 32 pipe 22 deep in its socket touches nothing", hit.every((h) => h.volume < 1e-6), JSON.stringify(hit.map((h) => +h.volume.toFixed(3))));
const hit2 = await bodyInterference([...sock, ...pipeOf(34)]);
check("…pushed past the socket's depth, it meets the shoulder", hit2.some((h) => h.volume > 1), JSON.stringify(hit2.map((h) => +h.volume.toFixed(1))));
const rs = await bbox(fit({ fitting: "reducer", sockets: true, length: 20 }));
check("reducer with sockets: made", !rs.errors, rs.errors);
const ts = await bbox(fit({ fitting: "tee", sockets: true, length: 45 }));
check("tee with sockets: made", !ts.errors, ts.errors);
done();
