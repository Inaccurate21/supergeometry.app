// Run: npx tsx tests/freeformcopyedit.test.ts
// A freeform made thick and symmetric, an Edit Freeform that turned both off, then the body copied: the copy as the
// app tracks it (and as it is made its own freeform, to edit it) still had the thickness and the symmetry - an edit's
// "turned off" was not read there, only by the engine - so it changed shape when it was edited.
import { check, done } from "./kit";
import { applyFreeformEdits } from "../src/doc/freeformEdits";
import { detachFreeformCopy, freeformBodies } from "../src/doc/freeformCopies";
import { emptyDoc, type Feature, type ProjectDoc } from "../src/doc/types";

const cage = { verts: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]] as [number, number, number][], faces: [[0, 1, 2, 3]] as [number, number, number, number][] };
const ff = { id: "ff", name: "Freeform 01", type: "freeform", cage, surface: true, thickness: 2, thickSide: "up", thickRound: true, symmetry: { origin: [0, 0, 0], normal: [1, 0, 0] } } as Feature;
const edit = { id: "ed", name: "Edit Freeform 01", type: "freeformEdit", target: "ff", patch: { cage, surface: true, thickness: undefined, symmetry: undefined, unset: ["thickness", "thickSide", "thickRound", "symmetry"] } } as unknown as Feature;
const copy = { id: "mv", name: "Move 01", type: "transform", bodies: ["ff"], copy: true, op: { kind: "move", translate: [10, 0, 0] } } as unknown as Feature;
// (As the project holds it: through JSON, so the values turned off are not there at all.)
const features: Feature[] = JSON.parse(JSON.stringify([ff, edit, copy]));

const built = applyFreeformEdits(features).find((f) => f.id === "ff") as { thickness?: number; symmetry?: unknown };
const tracked = freeformBodies(features).get("mv:ff:0")!.feature as { thickness?: number; symmetry?: unknown };
const doc: ProjectDoc = { ...emptyDoc(), features };
const own = detachFreeformCopy(doc, "mv:ff:0", "ff2")!.doc.features.find((f) => f.id === "ff2") as { thickness?: number; symmetry?: unknown };
check("the copy, as tracked and made its own freeform, is as the engine built it: no thickness, no symmetry", built.thickness === undefined && !built.symmetry && tracked.thickness === undefined && !tracked.symmetry && own.thickness === undefined && !own.symmetry, { built, tracked: [tracked.thickness, !!tracked.symmetry], own: [own.thickness, !!own.symmetry] });
done();
