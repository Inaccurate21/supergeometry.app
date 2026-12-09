// Section box: faces moved never pass each other; the model's box has a margin round it.
import { centredBox, halfBox, modelBox, movedBox, scaledBox } from "../src/tools/sectionBox";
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
const two = { view: { bodyList: [{ id: "a", positions: new Float32Array([0, 0, 0, 10, 10, 10]) }, { id: "b", positions: new Float32Array([50, 50, 50, 60, 60, 60]) }] } } as never;
const onlyB = modelBox(two, new Set(["b"]))!;
check("round the picked body only", onlyB[0][0] > 40 && onlyB[1][0] < 70, JSON.stringify(onlyB));
const r: [Vec3, Vec3] = [[0, 0, 0], [100, 100, 100]];
const small: [Vec3, Vec3] = [[10, 10, 10], [30, 30, 30]];
const moved = centredBox(small, r, 0, 50);
check("whole box moved, size kept", moved[0][0] === 40 && moved[1][0] === 60 && moved[0][1] === 10);
check("whole box stops at the model's edge", centredBox(small, r, 0, 99)[1][0] === 100 && centredBox(small, r, 0, 99)[0][0] === 80);
const big = scaledBox(small, r, 2);
check("bigger about its middle", big[0][0] === 0 && big[1][0] === 40);
check("never past the model", scaledBox(small, r, 100)[1][2] === 100 && scaledBox(small, r, 100)[0][2] === 0);
const hz = halfBox(r, 2, 1);
check("the upper half kept", hz[0][2] === 50 && hz[1][2] === 100 && hz[0][0] === 0 && hz[1][0] === 100);
check("no bodies: no box", modelBox({ view: { bodyList: [] } } as never) === null);
done();
