// Section box: faces moved never pass each other; the model's box has a margin round it.
import { modelBox, movedBox } from "../src/tools/sectionBox";
import type { Vec3 } from "../src/doc/types";
import { check, done } from "./kit";

const b: [Vec3, Vec3] = [[0, 0, 0], [10, 20, 30]];
const m = movedBox(b, 1, 0, 5);
check("low Y face moved", m[0][1] === 5 && m[1][1] === 20);
check("the original is untouched", b[0][1] === 0);
check("low face stops short of the high one", movedBox(b, 2, 0, 50)[0][2] < 30);
check("high face stops short of the low one", movedBox(b, 0, 1, -5)[1][0] > 0);
const app = { view: { bodyList: [{ positions: new Float32Array([0, 0, 0, 100, 50, 10]) }] } } as never;
const mb = modelBox(app)!;
check("model box covers the bodies with room", mb[0][0] < 0 && mb[1][0] > 100 && mb[1][2] > 10, JSON.stringify(mb));
check("no bodies: no box", modelBox({ view: { bodyList: [] } } as never) === null);
done();
