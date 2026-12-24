// Run: npx tsx tests/f3dPaint.test.ts
// An .f3d file's faces painted apart: each found on the body where it stands by the file's point on it (moved with the
// body) and told apart as the app tells faces apart - a 10 mm box moved 100 mm along x, its top painted red: the
// top found (middle at the top's middle, normal up, area 100), not a side the point is also near.
import opencascade from "replicad-opencascadejs";
import { makeBaseBox, setOC } from "replicad";
import { paintedFaces } from "../src/kernel/f3dBuild";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());

// The box as the file has it (x and y -5..5, z 0..10), then placed 100 mm along x.
const box = makeBaseBox(10, 10, 10).translate([100, 0, 0]);
const m = [1, 0, 0, 100, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
// The point on the top, at its edge with the +x side (as the file's point can lie): the top by its normal.
const got = paintedFaces(box, { colour: "#808080", faces: [{ colour: "#ff0000", at: [5, 0, 10], n: [0, 0, 1] }] }, m);
const f = got[0];
check("one face painted: the top, where the box stands", got.length === 1 && Math.abs(f.center[0] - 100) < 1e-6 && Math.abs(f.center[2] - 10) < 1e-6 && f.normal[2] > 0.999 && Math.abs(f.area - 100) < 1e-6 && f.colour === "#ff0000", JSON.stringify(got));
// A point on no face of the body: nothing painted.
check("a point off the body: nothing painted", paintedFaces(box, { faces: [{ colour: "#ff0000", at: [50, 50, 50], n: [0, 0, 1] }] }, m).length === 0);
check("no faces painted: none", paintedFaces(box, { colour: "#808080" }, m).length === 0 && paintedFaces(box, null, m).length === 0);
done();
