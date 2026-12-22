// Run: npx tsx tests/roundcuts.test.ts - joins and cuts with balls, cones and cylinders at any angle hold what they
// must. The volumes to hold them to were worked out without the engine the app builds with. A step made before
// version 11 is built as it was.
import { after, bodies, check, circle, done, health, near, poly, profile, rect, sketch, extrude } from "./kit";
import type { Shape3D } from "replicad";
import type { Feature } from "../src/doc/types";
import { linesOver, offBy, runsIn } from "../src/kernel/rayCheck";

type V = [number, number, number];
type Part = { mode: "cut" | "join"; what: "box" | "cyl" | "cone" | "ball"; size: number[]; about: V; by: number; at: V };

/** A 40 x 30 x 20 block with the parts put on it or cut from it, one step each. */
function steps(parts: Part[], gen?: number): Feature[] {
  const s0 = sketch("s0", { origin: [0, 0, -10], xDir: [1, 0, 0], normal: [0, 0, 1] } as never, [rect("r", -20, -15, 20, 15)]);
  const out: unknown[] = [s0, extrude("b0", s0, 20)];
  parts.forEach(({ mode, what, size: n, about, by, at }, i) => {
    const k = i + 1;
    const l = Math.hypot(...about);
    const K = about.map((x) => x / l);
    const a = (by * Math.PI) / 180;
    const rot = (q: V): V => {
      const d = K[0] * q[0] + K[1] * q[1] + K[2] * q[2];
      const x = [K[1] * q[2] - K[2] * q[1], K[2] * q[0] - K[0] * q[2], K[0] * q[1] - K[1] * q[0]];
      return q.map((c, j) => c * Math.cos(a) + x[j] * Math.sin(a) + K[j] * d * (1 - Math.cos(a))) as V;
    };
    const put = (q: V) => rot(q).map((x, j) => x + at[j]) as V;
    const [X, Y, Z] = [rot([1, 0, 0]), rot([0, 1, 0]), rot([0, 0, 1])];
    if (what === "box" || what === "cyl") {
      const es = what === "box" ? [rect("r", 0, 0, n[0], n[1])] : [circle("c", 0, 0, n[0])];
      const h = what === "box" ? n[2] : n[1];
      const s = sketch("s" + k, { origin: put([0, 0, what === "box" ? 0 : -h / 2]), xDir: X, normal: Z } as never, es);
      out.push(s, extrude("b" + k, s, h, mode as never, { target: "b0" } as never));
      return;
    }
    const r = n[0];
    const es: unknown[] =
      what === "cone"
        ? [poly("p", [[0, -n[2] / 2], [r, -n[2] / 2], [n[1], n[2] / 2], [0, n[2] / 2]] as never)]
        : [{ id: "a", kind: "arc", a: [0, -r], m: [r, 0], b: [0, r] }, { id: "l", kind: "line", a: [0, r], b: [0, -r] }];
    out.push(sketch("s" + k, { origin: at, xDir: X, normal: Y.map((x) => -x) } as never, es as never));
    out.push({ id: "b" + k, name: "r", type: "revolve", source: profile("s" + k, es as never), axis: { origin: at, dir: Z }, angle: 360, mode, target: "b0" });
  });
  return out.map((f) => ({ ...(f as object), ...(gen === undefined ? {} : { gen }) })) as Feature[];
}
const total = () => [...bodies().values()].reduce((v, s) => v + Math.abs(health(s as Shape3D).volume), 0);
const sound = () => [...bodies().values()].every((s) => health(s as Shape3D).healthy);
const said = (r: { notes?: { message: string }[] }) => (r.notes ?? []).map((x) => x.message);

const six: Part[] = [
  { mode: "join", what: "cone", size: [3.3299421393312514, 5.961656492203474, 24.862475216388702], about: [0.3406690410338342, -0.8546446147374809, -0.2929989225231111], by: 254.4061337504536, at: [-9.733524899929762, -1.8325718818232417, 6.136574959382415] },
  { mode: "cut", what: "ball", size: [7.692458070348948], about: [0, 0, 1], by: 45, at: [10.856600133702159, -0.8734246180392802, 6.398153603076935] },
  { mode: "cut", what: "cone", size: [7.11477249674499, 4.850114623084664, 12.969228012487292], about: [0, 1, 0], by: 90, at: [-7.959988443180919, 11.921236608177423, 1.019589602947235] },
  { mode: "cut", what: "cyl", size: [6.255531989037991, 48.59810651931912], about: [0, 1, 0], by: 22.5, at: [-7.589095588773489, -1.7062018113210797, -8.15610489808023] },
  { mode: "join", what: "ball", size: [7.959478163626045], about: [0.49619331071153283, 0.16931332787498832, -0.024834096431732178], by: 110.74955326505005, at: [5.375604415312409, -11.15051984321326, 4.940120941027999] },
  { mode: "cut", what: "ball", size: [3.5571212084032595], about: [1, 0, 0], by: 90, at: [-14.437592197209597, -0.6583289452828467, -9.754073224030435] },
];
{
  const { errors, r } = await after(steps(six));
  check("a ball cut from a part full of round faces: all of it gone", !errors.length && near(total(), 19412.2097, 1e-3) && sound(), [errors, total(), said(r)]);
  check("nothing had to be repaired", !said(r).some((x) => /Repaired|got this/.test(x)), said(r));
  const old = await after(steps(six, 10));
  check("a part made before is built as it was", !old.errors.length && Math.abs(total() - 19418.861) < 0.05, [old.errors, total()]);
}
{
  // One no way gets right yet: said for what it is, not as a cut that misses.
  const two: Part[] = [
    { mode: "join", what: "ball", size: [5.639318263158202], about: [0, 1, 0], by: 90, at: [1.767332199960947, -5.050484568346292, -7.767323800362647] },
    { mode: "cut", what: "box", size: [17.962261766195297, 4.413393787806854, 8.729205601383], about: [0, 1, 0], by: 60, at: [-17.573890881612897, -7.480281447060406, -5.551833845674992] },
  ];
  const { errors, r } = await after(steps(two));
  const right = near(total(), 23869.244, 1e-2);
  check("a cut the engine can't make is made right, or said", !errors.length && (right || said(r).some((x) => /got this cut wrong/.test(x))) && !said(r).some((x) => /doesn't reach/.test(x)), [errors, total(), said(r)]);
}
{
  // A cut that really misses still says that, and an ordinary round cut says nothing.
  const miss: Part = { mode: "cut", what: "ball", size: [4], about: [0, 0, 1], by: 10, at: [40, 0, 0] };
  const a = await after(steps([miss]));
  check("a ball beside the block: it doesn't reach", near(total(), 24000, 1e-9) && said(a.r).some((x) => /doesn't reach/.test(x)) && !said(a.r).some((x) => /got this/.test(x)), said(a.r));
  const b = await after(steps([{ ...miss, at: [0, 0, 10] }]));
  check("half a ball cut from the top", near(total(), 24000 - (2 / 3) * Math.PI * 64, 1e-3) && !said(b.r).length, [total(), said(b.r)]);
}
{
  // The lines themselves, on boxes counted by hand: a 10 box, and a 4 box standing half out of its top.
  const cube = (x: number, y: number, z: number, s: number) => {
    const v: number[] = [];
    for (let i = 0; i < 8; i++) v.push(x + (i & 1) * s, y + ((i >> 1) & 1) * s, z + (i >> 2) * s);
    return { vertices: v, triangles: [0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3, 0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5] };
  };
  const L = linesOver([3, 3, 8], [7, 7, 12], 64);
  const [body, tool, none] = [cube(0, 0, 0, 10), cube(3, 3, 8, 4), { vertices: [], triangles: [] }].map((m) => runsIn(m, L));
  const missed = offBy("cut", body, tool, body, L, 1e-6);
  check("a cut that did nothing: 4 x 4 x 2 too much", near(missed.volume, 32, 0.03) && missed.lines > 100, missed);
  check("the tool as the lines see it: 64", near(missed.tool, 64, 0.03), missed);
  const lost = offBy("fuse", body, tool, body, L, 1e-6);
  check("a join that did nothing: 32 missing", near(lost.volume, -32, 0.03), lost);
  check("nothing there runs nowhere", none.every((x) => x && !x.length));
}
done();
