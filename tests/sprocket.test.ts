// Run: npx tsx tests/sprocket.test.ts
// Sprockets for roller chain: sizes as the standard gives them, a tooth outline that seats the roller and stays
// within the tip circle, the chain's length in links, the rollers evenly round both; and the part from the engine.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { chainLinks, chainOf, chainPath, sprocketOutline, sprocketSizes } from "../src/kernel/sprocket";
import { bodyProperties, regenerate } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";
import { check, done } from "./kit";

const c = chainOf("08B");
const s = sprocketSizes(17, c);
check("08B, 17 teeth: pitch Ø = p / sin(180°/z) = 69.12", Math.abs(s.pitchD - 69.12) < 0.01, s.pitchD.toFixed(3));
check("…tip Ø between the standard's least and greatest", s.outsideD > s.pitchD + c.p * (1 - 1.6 / 17) - c.d1 - 1e-9 && s.outsideD < s.pitchD + 1.25 * c.p - c.d1 + 1e-9, s.outsideD.toFixed(2));
check("…the seat a little bigger than the roller", s.seat > c.d1 / 2 && s.seat < c.d1 / 2 + 0.3);
const o = sprocketOutline(17, c);
const r = o.map(([x, y]) => Math.hypot(x, y));
check("the outline: never past the tip circle, never below the root", Math.max(...r) <= s.outsideD / 2 + 1e-6 && Math.min(...r) >= s.rootD / 2 - 1e-6, `${Math.min(...r).toFixed(2)} ${Math.max(...r).toFixed(2)}`);
// A roller in each seat: nothing of the outline inside it.
const inside = o.some(([x, y]) => Math.hypot(x - s.pitchD / 2, y) < c.d1 / 2 - 1e-6);
check("…a roller sits in a seat clear of the teeth", !inside);
let turns = 0;
for (let i = 0; i < o.length; i++) {
  const [a, b] = [o[i], o[(i + 1) % o.length]];
  turns += Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);
}
check("…goes once round, the same way", Math.abs(turns - 2 * Math.PI) < 1e-6);
check("chain round 20 and 20 teeth, 10 pitches apart: 40 links", chainLinks(20, 20, 127, 12.7).links === 40);
check("…an odd length rounds up to the next even number", chainLinks(17, 30, 400, 12.7).links % 2 === 0 && chainLinks(17, 30, 400, 12.7).links >= chainLinks(17, 30, 400, 12.7).exact);
const path = chainPath(30, 20, 100, 50);
const gaps = path.map((p, i) => Math.hypot(path[(i + 1) % 50][0] - p[0], path[(i + 1) % 50][1] - p[1]));
check("the rollers evenly round both sprockets", Math.max(...gaps) - Math.min(...gaps) < 0.2 && path.every(([x, y]) => Math.hypot(x, y) >= 30 - 1e-6 || Math.hypot(x - 100, y) >= 20 - 1e-6), `${Math.min(...gaps).toFixed(3)}..${Math.max(...gaps).toFixed(3)}`);

setOC(await (opencascade as unknown as () => Promise<any>)());
const f: Feature[] = [{ id: "G", name: "G", type: "generator", kind: "sprocket", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, chain: "08B", teeth: 17, bore: 12, teeth2: 25, centres: 160, belt: true } as Feature];
const res = await regenerate(f);
check("the engine: the sprocket, the second one and the chain, no error", !res.errors.length && res.bodies.length === 3, `${res.errors.map((e) => e.message)} ${res.bodies.length}`);
const props = await bodyProperties(f);
const one = props.find((p) => p.id === "G")!;
const disc = (Math.PI * (s.outsideD / 2) ** 2 - Math.PI * 36) * s.width;
check("…the first sprocket: less than a plain disc its size, more than 70 % of it", one.volume < disc && one.volume > 0.7 * disc, `${one.volume.toFixed(0)} of ${disc.toFixed(0)}`);
done();
