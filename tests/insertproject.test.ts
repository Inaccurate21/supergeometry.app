// Run: npx tsx tests/insertproject.test.ts
// More → Insert → Project: the other project's steps become one History group and one Items folder, both named
// after the file; its folders, names, colours, hidden items and variables come along (doc/insertProject.ts).
import type { Feature, ProjectDoc } from "../src/doc/types";
import { fileFreshBodies, insertProjectInto } from "../src/doc/insertProject";
import { after, bodies, block, check, done, extrude, sketch, XY, circle } from "./kit";

const empty = (name: string): ProjectDoc => ({ format: "super", version: 2, name, features: [], variables: [], views: [], units: "mm", hidden: [], pins: [], names: {} }) as ProjectDoc;
let n = 0;
const newId = (type: string) => `${type}-new${++n}`;

// The project being worked on: a block, in a folder of its own, with a variable.
const mine = empty("mine");
mine.features = block("base", 40, 30, 10);
mine.variables = [{ name: "wall", expr: "2" }];
mine.folders = [{ id: "f-mine", name: "Mine", items: ["base"] }];
mine.historyGroups = [{ id: "g-mine", name: "Base", steps: mine.features.map((f) => f.id) }];

// The one inserted: a block and a pin on it (two bodies), its sketches hidden, one body named and coloured, a
// folder of its own, two variables (one this project has too, with another value).
const s2 = sketch("pin-s", XY(20), [circle("c", 10, 10, 3)]);
const theirs = empty("bracket");
theirs.features = [...block("base", 20, 20, 20), s2, extrude("pin", s2, 15, "new"), { id: "chamf", name: "Chamfer 01", type: "chamfer", edges: [{ body: "pin", mid: [10, 10, 35], dir: [1, 0, 0], length: 18.85 }], radius: 1 } as unknown as Feature];
theirs.variables = [{ name: "wall", expr: "3" }, { name: "pinSize", expr: "6" }];
theirs.hidden = ["base-s", "pin-s"];
theirs.names = { pin: "Locating pin", "base:2": "Second piece" };
theirs.colors = { pin: "#ff8800" };
theirs.folders = [{ id: "f1", name: "Pins", items: ["pin", "pin-s"] }, { id: "f2", name: "Inner", items: [], parent: "f1" }];

const before = { steps: mine.features.length, ids: mine.features.map((f) => f.id) };
const out = insertProjectInto(mine, theirs, "bracket.super", newId);
const added = mine.features.slice(before.steps);

check("its steps come after this project's own, each under a new id", mine.features.length === before.steps + theirs.features.length && added.every((f) => f.id.includes("-new")) && mine.features.slice(0, before.steps).every((f, i) => f.id === before.ids[i]), added.map((f) => f.id).join(" "));
// (Their names are left as they were - in this test they read like the ids.)
const text = JSON.stringify(added.map((f) => ({ ...f, name: "" })));
check("the steps keep their names", added.map((f) => f.name).join() === theirs.features.map((f) => f.name).join());
check("nothing in them still names an old id (the sketch an extrude uses, the body a chamfer is on)", !/"(base|base-s|pin|pin-s|chamf)"/.test(text) && !/"base-r"/.test("") && text.includes(out.steps[2]), text.match(/"(base|base-s|pin|pin-s|chamf)"/g)?.join(" ") ?? "");

const group = mine.historyGroups!.find((g) => g.name === "bracket");
check("History: one group named after the file, holding exactly those steps; this project's group untouched", !!group && group.steps.join() === out.steps.join() && mine.historyGroups!.length === 2 && mine.historyGroups![0].steps.length === before.steps);

const folder = mine.folders!.find((f) => f.id === out.folder)!;
const pins = mine.folders!.find((f) => f.name === "Pins")!;
const inner = mine.folders!.find((f) => f.name === "Inner")!;
const pinId = added.find((f) => f.name === "pin")!.id;
check("Items: one folder named after the file, at the top", folder?.name === "bracket" && !folder.parent);
check("its own folders are inside it, a subfolder still inside its folder", pins.parent === folder.id && inner.parent === pins.id && pins.items.includes(pinId));
check("what it had in no folder is in the new folder; what it had in a folder is only there", folder.items.includes(added[1].id) && !folder.items.includes(pinId) && mine.folders![0].items.join() === "base");

check("its sketches stay hidden, its body's name and colour stay with the body", mine.hidden.includes(added[0].id) && mine.hidden.includes(added[2].id) && mine.names[pinId] === "Locating pin" && mine.colors?.[pinId] === "#ff8800");
check("a name given to a step's second body follows it too", mine.names[`${added[1].id}:2`] === "Second piece", JSON.stringify(mine.names));
check("its variables come along; one this project already has keeps this project's value, and that is said", mine.variables.length === 2 + 0 + 0 && mine.variables.find((v) => v.name === "wall")!.expr === "2" && mine.variables.some((v) => v.name === "pinSize") && out.clashes.join() === "wall", JSON.stringify(mine.variables));

// Built: sound, three bodies, and the ones the folder was waiting for are filed.
const { errors } = await after(mine.features);
const built = [...bodies().keys()];
check("the merged project builds: this project's block, and the inserted block and pin", !errors.length && built.length === 3, `${built.join(" ")} ${errors.join("; ")}`);
const changed = fileFreshBodies(mine, [...built, `${added[1].id}:2`]);
check("a body built later for one of its steps joins the folder; the folder then stops waiting", changed && folder.items.includes(`${added[1].id}:2`) && !folder.fresh && !fileFreshBodies(mine, built));
check("this project's own body is in no inserted folder", !mine.folders!.slice(1).some((f) => f.items.includes("base")));
// From a project in another unit: its sizes stay (an inch project's w = 2 was read as 2 mm).
{
  const { resolveDoc } = await import("../src/doc/params");
  const inch = { ...empty("inch"), units: "in" } as ProjectDoc;
  inch.variables = [{ name: "w", expr: "2" }];
  inch.features = [{ id: "e1", name: "Extrude 01", type: "extrude", distance: 50.8, exprs: { distance: "w" } } as unknown as Feature];
  const into = empty("into");
  insertProjectInto(into, inch, "inch.super", newId);
  resolveDoc(into);
  const d = (into.features[0] as unknown as { distance: number }).distance;
  check("a project in inches put into one in mm keeps its sizes (2 in = 50.8 mm)", Math.abs(d - 50.8) < 1e-9 && inch.variables[0].expr === "2", { d, w: into.variables[0]?.expr });
}
{
  // A project with History groups of its own: they come in as groups (all its steps went into one group).
  const into = empty("into");
  into.features = block("a", 10, 10, 10);
  into.historyGroups = [{ id: "g1", name: "Mine", steps: into.features.map((f) => f.id) }];
  const src = empty("grouped");
  src.features = [...block("p", 10, 10, 10), ...block("q", 5, 5, 5), ...block("r", 5, 5, 5)];
  // (p and its sketch in no group, q's two steps a group with the same id as this project's, r's another.)
  src.historyGroups = [{ id: "g1", name: "Q part", steps: ["q-s", "q"] }, { id: "g2", name: "R part", steps: ["r-s", "r", "gone"] }];
  const o = insertProjectInto(into, src, "grouped.super", newId);
  const show = into.historyGroups!.map((g) => `${g.name}:${g.steps.map((id) => o.steps.indexOf(id)).join("")}`).join(" ");
  const ids = new Set(into.historyGroups!.map((g) => g.id));
  check("its own groups come in as groups, its other steps in one named after the file, every group id its own", show === "Mine:-1-1 grouped:01 Q part:23 R part:45" && ids.size === 4 && into.historyGroups![0].id === "g1", show);
}
// A project whose body is made of a material of its own: the material comes in with it (one of that id already
// here stays as it is).
{
  const into = empty("host");
  into.customMaterials = [{ id: "mine", name: "Mine", category: "Plastic", color: "#112233", density: 1000 }] as ProjectDoc["customMaterials"];
  const other = empty("cast");
  other.features = block("slab", 10, 10, 10);
  other.materials = { slab: "resin-x" };
  other.customMaterials = [{ id: "resin-x", name: "Resin X", category: "Plastic", color: "#445566", density: 1500 }, { id: "mine", name: "Theirs", category: "Plastic", color: "#000000", density: 9 }] as ProjectDoc["customMaterials"];
  insertProjectInto(into, other, "cast.super", newId);
  const slab = Object.keys(into.materials ?? {})[0];
  check("an inserted body made of the other project's own material keeps it (and its density)", !!slab && into.customMaterials?.find((m) => m.id === into.materials![slab])?.density === 1500 && into.customMaterials?.find((m) => m.id === "mine")?.name === "Mine" && into.customMaterials.length === 2, into.customMaterials);
}
// The app's own ids, made one after another in the same millisecond (a big project inserted gives each of its steps one
// at once): never the same id twice. Two steps with one id lost one of them.
{
  const { newId: appId } = await import("../src/doc/store");
  const now = Date.now;
  Date.now = () => 1766300000000;
  const ids = Array.from({ length: 20000 }, () => appId("extrude"));
  Date.now = now;
  check("ids made in the same millisecond are all different", new Set(ids).size === ids.length, ids.length - new Set(ids).size);
}
// An inserted project's steps work on its own bodies: the part lands where it was drawn, on top of what is here, and
// its hole, drawn with no body named, went through this project's block too.
{
  const { volume } = await import("./kit");
  const host = empty("host");
  host.features = block("slab", 40, 20, 10);
  const part = empty("bracket");
  const hole = sketch("hole-s", XY(10), [circle("c", 10, 10, 3)]);
  const through = sketch("thru-s", XY(10), [circle("c", 30, 10, 2)]);
  // (A plate where the block is, a hole 6 across cut down through whatever is there, another Through all.)
  part.features = [...block("plate", 40, 20, 10), hole, extrude("hole", hole, -10, "cut"), through, extrude("thru", through, -1, "cut", { extent: "through" })];
  const alone = await after(part.features);
  const plateAlone = volume(bodies().get("plate"));
  const o = insertProjectInto(host, part, "bracket.super", newId);
  let r = await after(host.features);
  const plate = o.steps[1];
  const holes = Math.PI * 9 * 10 + Math.PI * 4 * 10;
  check("an inserted part's cuts go through its own body", !alone.errors.length && !r.errors.length && Math.abs(plateAlone - (8000 - holes)) < 0.5 && Math.abs(volume(bodies().get(plate)) - plateAlone) < 1e-6, { plateAlone, in: volume(bodies().get(plate)), errors: r.errors });
  check("...and leave this project's body, which is in the same place, whole", Math.abs(volume(bodies().get("slab")) - 8000) < 1e-6, volume(bodies().get("slab")));
  check("the bodies keep their order: this project's first", [...bodies().keys()].join() === `slab,${plate}`, [...bodies().keys()].join());
  // The same project a second time: each copy cuts itself only.
  const o2 = insertProjectInto(host, part, "bracket.super", newId);
  r = await after(host.features);
  check("the same project inserted twice: each copy is as it is alone, this project's body whole", !r.errors.length && [o.steps[1], o2.steps[1]].every((id) => Math.abs(volume(bodies().get(id)) - plateAlone) < 1e-6) && Math.abs(volume(bodies().get("slab")) - 8000) < 1e-6 && o.steps.every((id, i) => (host.features.find((f) => f.id === id) as Feature).inserted !== (host.features.find((f) => f.id === o2.steps[i]) as Feature).inserted), r.errors.join("; "));
  // A step added afterwards has no mark: it works on everything, the inserted bodies too.
  const later = sketch("later-s", XY(10), [circle("c", 20, 10, 1)]);
  r = await after([...host.features, later, extrude("later", later, -10, "cut")]);
  const drilled = Math.PI * 10;
  check("a cut made after the insert goes through every body in its way", !r.errors.length && Math.abs(volume(bodies().get("slab")) - (8000 - drilled)) < 0.2 && Math.abs(volume(bodies().get(plate)) - (plateAlone - drilled)) < 0.2, { slab: volume(bodies().get("slab")), plate: volume(bodies().get(plate)) });
  // An inserted step given one of this project's bodies to work on: it works on that body.
  const named = host.features.map((f) => (f.id === o.steps[3] ? ({ ...f, target: "slab" } as Feature) : f));
  r = await after(named);
  check("an inserted cut told to cut this project's body cuts it", !r.errors.length && Math.abs(volume(bodies().get("slab")) - (8000 - Math.PI * 90)) < 0.5, { slab: volume(bodies().get("slab")), errors: r.errors });
  // A change to this project's body: the inserted steps, which do not go by it, are not built again; one to the
  // inserted plate builds its cuts again.
  const { rebuildStats } = await import("../src/kernel/engine");
  await after(host.features);
  const taller = host.features.map((f) => (f.id === "slab" ? ({ ...f, distance: 12 } as Feature) : f));
  r = await after(taller);
  check("this project's body made taller: the inserted parts are as they were, the body is the new size", !r.errors.length && Math.abs(volume(bodies().get("slab")) - 9600) < 1e-6 && Math.abs(volume(bodies().get(plate)) - plateAlone) < 1e-6, { ran: rebuildStats?.ran, slab: volume(bodies().get("slab")) });
}
// A project that had another project inserted in it, inserted in turn: its own steps still work on that part's bodies,
// as they did when it was built alone (its hole went through the inner part's block).
{
  const { volume } = await import("./kit");
  const inner = empty("inner");
  inner.features = block("ib", 40, 20, 10);
  const outer = empty("outer");
  insertProjectInto(outer, inner, "inner.super", newId);
  const s = sketch("oh-s", XY(10), [circle("c", 10, 10, 3)]);
  outer.features.push(s, extrude("oh", s, -10, "cut"));
  await after(outer.features);
  const alone = volume(bodies().get(outer.features[1].id));
  const host = empty("host");
  const o = insertProjectInto(host, outer, "outer.super", newId);
  const r = await after(host.features);
  check("a project with a project inserted in it, inserted again: its hole still goes through that part", !r.errors.length && Math.abs(alone - (8000 - Math.PI * 90)) < 0.5 && Math.abs(volume(bodies().get(o.steps[1])) - alone) < 1e-6, { alone, now: volume(bodies().get(o.steps[1])) });
}
// This project's linked copies and freeform bodies, out of an inserted step's sight while it runs: still linked, still
// freeform after it (a cut in the block made later went into its linked copies; a freeform's point is moved by its cage).
{
  const { volume } = await import("./kit");
  const { primitiveCage } = await import("../src/freeform/cage");
  const host = empty("host");
  host.features = [...block("hb", 10, 10, 10), { id: "lp", name: "Pattern", type: "transform", bodies: ["hb"], copy: true, link: true, op: { kind: "linear", dir: [1, 0, 0], spacing: 20, count: 3 } } as Feature, { id: "ff", name: "Freeform", type: "freeform", cage: primitiveCage("sphere") } as Feature];
  const part = empty("part");
  part.features = block("pb", 10, 10, 10, [0, 80, 0]);
  insertProjectInto(host, part, "part.super", newId);
  const s = sketch("hc-s", XY(10), [circle("c", 5, 5, 2)]);
  host.features.push(s, extrude("hc", s, -10, "cut", { target: "hb" }));
  let r = await after(host.features);
  check("after an insert, a cut in a block of this project goes into its linked copies too", !r.errors.length && ["hb", "lp:hb:0", "lp:hb:1"].every((id) => Math.abs(volume(bodies().get(id)) - (1000 - Math.PI * 40)) < 0.2), ["hb", "lp:hb:0", "lp:hb:1"].map((id) => volume(bodies().get(id))));
  r = await after([...host.features, { id: "mv", name: "Move point", type: "moveFace", vertex: { body: "ff", at: [0, 0, 20] }, translate: [0, 0, 2] } as unknown as Feature]);
  check("...and a freeform body of this project is still one (its points move by its cage)", r.errors.some((e) => /comes from its cage/.test(e)), r.errors.join("; "));
}
{
  // What does not come along is said. (Joined parts came in held by nothing, without a word.)
  const host = empty("host");
  const part = empty("part");
  part.features = block("pb", 10, 10, 10, [0, 80, 0]);
  (part as any).joints = [{ id: "j1" }, { id: "j2" }];
  (part as any).pins = [{ text: "10 mm", at: [0, 0, 0] }];
  const got = insertProjectInto(host, part, "part.super", newId);
  check("a project with two joints and a pinned measurement: said that they stay behind", got.left.join() === "2 joints,1 pinned measurement", got.left);
  part.features = block("pc", 10, 10, 10, [0, 80, 0]);
  (part as any).joints = (part as any).pins = undefined;
  check("...one with none: nothing said", !insertProjectInto(host, part, "part.super", newId).left.length);
}
done();
