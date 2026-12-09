// Faces' own looks: kept per face, changed and taken off; a decal's image laid where it was put.
import { check, done, near } from "./kit";
import { decalUVs } from "../src/view/faceLooks";
import type { FaceRef } from "../src/doc/types";

const { lookOf, withLooks } = await import("../src/doc/looks");
const top: FaceRef = { body: "B", center: [5, 5, 10], normal: [0, 0, 1], area: 100 };
const side: FaceRef = { body: "B", center: [10, 5, 5], normal: [1, 0, 0], area: 100 };
let looks = withLooks(undefined, [top], (was, face) => ({ face, color: "#ff0000" }));
check("a face given a colour", lookOf(looks, top)?.color === "#ff0000" && !lookOf(looks, side));
looks = withLooks(looks, [side], (was, face) => ({ face, decal: { src: "data:image/png;base64,x", width: 4, height: 2 } }));
looks = withLooks(looks, [top], (was, face) => ({ face, ...(was?.color ? { color: was.color } : {}), decal: { src: "data:image/png;base64,y", width: 1, height: 1 } }));
check("…a decal added keeps its colour; the other face its own", lookOf(looks, top)?.color === "#ff0000" && lookOf(looks, top)?.decal?.src.endsWith("y") && lookOf(looks, side)?.decal?.width === 4 && looks!.length === 2);
looks = withLooks(looks, [top, side], () => null);
check("…taken off: nothing kept", looks === undefined);

// The side face (normal +x): its corners at the decal's middle, edges, and past it.
const corners = new Float32Array([10, 5, 5, 10, 7, 5, 10, 5, 6, 10, 9, 5]);
const uv = decalUVs(corners, [10, 5, 5], [1, 0, 0], undefined, { src: "", width: 4, height: 2 });
check("decal: the face's middle is the image's", near(uv[0], 0.5, 1e-9) && near(uv[1], 0.5, 1e-9), [...uv]);
// Across a face facing +x (level): along +y; up: +z.
check("…2 across is its right edge, 1 up its top", near(uv[2], 1, 1e-9) && near(uv[3], 0.5, 1e-9) && near(uv[4], 0.5, 1e-9) && near(uv[5], 1, 1e-9), [...uv]);
check("…4 across is past it", uv[6] > 1, uv[6]);
const turned = decalUVs(corners, [10, 5, 5], [1, 0, 0], undefined, { src: "", width: 4, height: 2, angle: 90, offset: [0, 1] });
check("turned 90° and moved up 1: the corner 1 up is its middle", near(turned[4], 0.5, 1e-9) && near(turned[5], 0.5, 1e-9), [...turned]);
done();
