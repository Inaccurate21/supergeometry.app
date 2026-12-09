// A coordinate system: its planes and axes made, square to each other; a sketch on its XY plane sits there.
import { after, check, done, near, rect, sketch, extrude, volume } from "./kit";
import { ucsFrame, ucsInUse } from "../src/doc/ucs";
import type { Feature, ProjectDoc } from "../src/doc/types";

const u = { id: "U", name: "UCS1", type: "ucs", origin: [10, 0, 5], xDir: [0, 1, 0.3], normal: [0, 0, 2] } as Feature;
const r = await after([u]);
const xy = r.r.planes.find((p) => p.id === "U:xy");
const ax = r.r.axes.find((a) => a.id === "U:x");
check("its three planes and three axes", r.r.planes.filter((p) => p.id.startsWith("U:")).length === 3 && r.r.axes.filter((a) => a.id.startsWith("U:")).length === 3);
check("…XY at its origin, square to its Z, X laid square to Z", !!xy && near(xy.plane.origin[2], 5, 1e-9) && near(xy.plane.normal[2], 1, 1e-9) && near(xy.plane.xDir[1], 1, 1e-9) && near(xy.plane.xDir[2], 0, 1e-9) && !!ax && near(ax.plane.normal[1], 1, 1e-9), { xy, ax });
// A 4×2 rectangle sketched on its XY plane at the origin, pulled 3: lies 4 along world Y, 2 along world -X.
const sk = { ...sketch("S", { origin: [10, 0, 5], xDir: [0, 1, 0], normal: [0, 0, 1] }, [rect("r", 0, 0, 4, 2)]), onPlane: "U:xy" } as Feature;
const e = await after([u, sk, extrude("E", sk as any, 3)], "E");
const bb = e.body?.boundingBox.bounds;
check("a sketch on its XY plane: there, along its X", !e.err && near(volume(e.body), 24, 1e-6) && !!bb && near(bb[0][1], 0, 1e-6) && near(bb[1][1], 4, 1e-6) && near(bb[0][2], 5, 1e-6) && near(bb[0][0], 8, 1e-6), { e: e.err, bb });
const fr = ucsFrame({ origin: [0, 0, 0], xDir: [1, 0, 0], normal: [1, 0, 0] });
check("an X along its Z: no frame", fr === null);
const doc = { features: [u], activeUcs: "U" } as unknown as ProjectDoc;
check("in use: found", ucsInUse(doc)?.name === "UCS1" && ucsInUse({ ...doc, activeUcs: "gone" } as ProjectDoc) === null);
done();
