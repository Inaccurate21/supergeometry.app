// Run: npx tsx tests/freeformcopyedit.test.ts
// A freeform made thick and symmetric, an Edit Freeform that turned both off, then the body copied: the copy as the
// app tracks it (and as it is made its own freeform, to edit it) still had the thickness and the symmetry - an edit's
// "turned off" was not read there, only by the engine - so it changed shape when it was edited.
import { check, done } from "./kit";
import { applyFreeformEdits, cageKey } from "../src/doc/freeformEdits";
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

// A copy with a hinge to its original, standing still, on a drawing and with a measurement pinned to it: made its
// own freeform (as editing it does), all of these name it by its new id.
const held = {
  ...doc,
  joints: [{ id: "j", name: "Hinge 01", type: "hinge", a: "ff", b: "mv:ff:0", origin: [0, 0, 0], axis: [0, 0, 1], refB: { body: "mv:ff:0", center: [0, 0, 0], normal: [0, 0, 1], area: 1 } }],
  ground: "mv:ff:0",
  drawings: [{ id: "d1", bodies: ["ff", "mv:ff:0"] }],
  pins: [{ text: "10 mm", at: [0, 0, 0], of: [{ kind: "body", body: "mv:ff:0" }] }],
} as unknown as ProjectDoc;
const moved = detachFreeformCopy(held, "mv:ff:0", "ff2")!.doc;
check(
  "a copy made its own freeform keeps its joint, its place as the body standing still, its drawing and its pinned measurement",
  moved.joints?.[0].b === "ff2" && moved.joints?.[0].refB?.body === "ff2" && moved.joints?.[0].a === "ff" && moved.ground === "ff2" && JSON.stringify(moved.drawings?.[0].bodies) === '["ff","ff2"]' && moved.pins[0].of?.[0].body === "ff2",
  { joints: moved.joints, ground: moved.ground, drawings: moved.drawings, pins: moved.pins },
);
// What it follows and what it is mirrored across goes the copy's way: a sheet of four patches, its middle point raised by
// a variable, copied turned, mirrored, twice as big. Made its own freeform, the variable moves it as it moved the copy.
{
  const verts = [0, 1, 2].flatMap((j) => [0, 1, 2].map((i) => [i * 20, j * 20, 0] as [number, number, number]));
  const faces = [0, 1].flatMap((j) => [0, 1].map((i) => [j * 3 + i, j * 3 + i + 1, j * 3 + i + 4, j * 3 + i + 3] as [number, number, number, number]));
  const sheet = { verts, faces };
  const at = (op: object, w: number, own: boolean) => {
    const f = { id: "ff", name: "F", type: "freeform", cage: sheet, surface: true, thickness: 2, symmetry: { origin: [20, 0, 0], normal: [1, 0, 0] }, follow: [{ moves: [[4, 0, 0, 1]], distance: 0, at: 0, key: cageKey(sheet), id: "m" }], exprs: { "follow.0.distance": "w" } };
    const all = [f, { id: "c", name: "C", type: "transform", bodies: ["ff"], copy: true, op }] as unknown as Feature[];
    if (!own) {
      (all[0] as any).follow[0].distance = w;
      const c = freeformBodies(all).get("c:ff:0")!;
      return { mid: [0, 1, 2].map((r) => [...(applyFreeformEdits([c.feature])[0] as any).cage.verts[4], 1].reduce((s, x, i) => s + c.m[r * 4 + i] * x, 0)), ff: null as any };
    }
    const ff = detachFreeformCopy({ ...emptyDoc(), features: all }, "c:ff:0", "n")!.doc.features.find((x) => x.id === "n") as any;
    ff.follow[0].distance = w;
    return { mid: (applyFreeformEdits([ff])[0] as any).cage.verts[4], ff };
  };
  const ops: [string, object, number[], number][] = [
    ["turned a quarter round", { kind: "move", translate: [0, 0, 0], rotate: { origin: [0, 0, 0], axis: [0, 1, 0], angle: 90 } }, [0, 0, 1], 2],
    ["mirrored", { kind: "mirror", plane: { origin: [100, 0, 0], normal: [1, 0, 0], xDir: [0, 1, 0] } }, [1, 0, 0], 2],
    ["twice as big", { kind: "scale", center: [0, 0, 0], factor: 2 }, [1, 0, 0], 4],
  ];
  for (const [name, op, normal, thick] of ops) {
    const [want, got] = [at(op, 10, false), at(op, 10, true)];
    const n = got.ff.symmetry?.normal ?? [0, 0, 0];
    const side = got.ff.cage.verts.map((v: number[]) => v.reduce((s, x, i) => s + (x - got.ff.symmetry.origin[i]) * n[i], 0));
    check(`a copy ${name}, its own freeform: its variable moves it as before, mirrored across its own middle`, Math.hypot(...want.mid.map((x: number, i: number) => x - got.mid[i])) < 1e-9 && Math.abs(Math.abs(n.reduce((s: number, x: number, i: number) => s + x * normal[i], 0)) - 1) < 1e-9 && Math.abs(Math.max(...side) + Math.min(...side)) < 1e-9 && Math.abs(got.ff.thickness - thick) < 1e-9, { want: want.mid, got: got.mid, sym: got.ff.symmetry, thick: got.ff.thickness });
  }
}

done();
