// The comb on a body's round edge: the engine samples it; the comb's curvature is 1/r.
import { query } from "../src/kernel/engine";
import { combsOf } from "../src/tools/combTool";
import type { Vec3 } from "../src/doc/types";
import { after, check, cylinder, done, near } from "./kit";
import { edgeRefs } from "./grid";

const fs = cylinder("c", 10, 20, 0, 0, 0);
await after(fs, "c");
const rims = edgeRefs("c", (_m, _d, e) => e.geomType === "CIRCLE");
check("a cylinder has round rims", rims.length >= 2, `${rims.length}`);
const pts = (await query(fs, "edgePoints", { edges: [rims[0]], n: 100 })) as Vec3[][];
check("101 points along the rim", pts[0].length === 101, `${pts[0].length}`);
const { max, segs } = combsOf(pts, 1);
check("curvature 1/r = 0.1", near(max, 0.1, 0.002), `${max}`);
check("teeth drawn", segs.length > 0);
done();
