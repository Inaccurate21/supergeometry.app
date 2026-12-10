// Run: npx tsx tests/storeundo.test.ts
// The project's undo history:
// - After a reload, a new import's data took the number of an older one still in the history (numbers were how many
//   there were, and the history brought back only the ones it still used): the older import in the project became
//   the new one.
// - The warnings line (store.problems) stayed as it was on undo and redo: a warning whose cause was undone stayed, a
//   state with one came back without it.
// - Undo while a live edit was under way (a colour being picked): the edit's start was the state before the undo, so
//   its commit put the undone step back.
import { check, done } from "./kit";
import type { Feature } from "../src/doc/types";

// A fake IndexedDB the page before a reload and the page after share.
(globalThis as any).window ??= globalThis;
const dbs = new Map<string, Map<string, string>>();
let full = false;
/** Full for anything bigger than a small list (a project's text refused, the list of projects still written). */
let bigFull = false;
const later = (fn: () => void) => setTimeout(fn, 0);
(globalThis as any).indexedDB = {
  open(name: string) {
    const req: any = {};
    later(() => {
      if (!dbs.has(name)) dbs.set(name, new Map());
      const kv = dbs.get(name)!;
      req.result = {
        createObjectStore() {},
        transaction() {
          const t: any = {};
          const store = {
            get(k: string) {
              const r: any = {};
              later(() => ((r.result = kv.get(k)), r.onsuccess?.()));
              return r;
            },
            put(v: string, k: string) {
              // (The device's storage full: the write is refused, as the browser does.)
              if (full || (bigFull && v.length > 1000)) return later(() => ((t.error = new Error("QuotaExceededError")), t.onabort?.()));
              kv.set(k, v);
              later(() => t.oncomplete?.());
            },
            delete(k: string) {
              kv.delete(k);
              later(() => t.oncomplete?.());
            },
          };
          t.objectStore = () => store;
          return t;
        },
      };
      req.onsuccess?.();
    });
    return req;
  },
};
(globalThis as any).localStorage = { getItem: () => null, setItem() {} };

const ext = (id: string, d: number, expr?: string): Feature =>
  ({ id, name: id, type: "extrude", source: { kind: "profile", sketch: "s", regions: [] }, distance: d, mode: "new", ...(expr ? { exprs: { distance: expr } } : {}) }) as Feature;
const imp = (id: string, ch: string): Feature => ({ id, name: id, type: "import", format: "stl", fileName: id + ".stl", data: ch.repeat(60_000) }) as Feature;
const imports = (s: { doc: { features: Feature[] } }) => s.doc.features.filter((f) => f.type === "import").map((f) => `${f.id}=${(f as { data: string }).data[0]}`).join(",");

{
  // The page before: an import taken back, another made, a step after it.
  const { DocStore } = await import("../src/doc/store.ts?page=1");
  const s = new DocStore();
  await s.load();
  s.add(imp("A", "a"));
  s.undo();
  s.add(imp("B", "b"));
  s.add(ext("e", 1));
  await s.flush();
}
{
  // After the reload: another import, a step after it.
  const { DocStore } = await import("../src/doc/store.ts?page=2");
  const s = new DocStore();
  await s.load();
  s.add(imp("C", "c"));
  s.add(ext("e2", 2));
  const now = imports(s);
  s.undo();
  s.undo();
  s.undo();
  check("after a reload, a new import leaves the older one as it was (in the project and in its undo steps)", now === "B=b,C=c" && imports(s) === "B=b", { now, undone: imports(s) });
}
const { DocStore } = await import("../src/doc/store.ts?page=3");
{
  // A step deleted from History: what was said of the bodies it made goes with them (it stayed in the file for good);
  // what is said of the other bodies stays, and undo brings it all back as it was.
  const s = new DocStore();
  s.add(ext("e1", 10));
  s.add(ext("e2", 10));
  s.commit((d) => {
    d.names = { e1: "Base", e2: "Lid", "e2:1": "Lid piece", "pat:e2:0": "Lid copy" };
    d.colors = { e1: "#ff0000", e2: "#00ff00", "pat:e2:0": "#0000ff" };
    d.opacity = { e2: 0.5 };
    d.materials = { e2: "pla", e1: "abs" };
    d.hidden = ["e2:1", "e1"];
    d.folders = [{ id: "f", name: "Parts", items: ["e1", "e2", "pat:e2:0"] }];
  });
  const kept = JSON.stringify(s.doc);
  s.remove("e2");
  const d = s.doc;
  check(
    "a step deleted: its bodies' names, colours, see-through, materials, hidden and folder places go too, the other body's stay",
    JSON.stringify(d.names) === '{"e1":"Base"}' && JSON.stringify(d.colors) === '{"e1":"#ff0000"}' && JSON.stringify(d.opacity) === "{}" && JSON.stringify(d.materials) === '{"e1":"abs"}' && d.hidden.join() === "e1" && d.folders?.[0].items.join() === "e1",
    { names: d.names, colors: d.colors, opacity: d.opacity, materials: d.materials, hidden: d.hidden, folders: d.folders },
  );
  s.undo();
  check("...and undo brings them all back as they were", JSON.stringify(s.doc) === kept);
}
{
  const s = new DocStore();
  s.commit((d) => (d.variables = [{ name: "w", expr: "10" }]));
  s.add(ext("e1", 0, "w*2"));
  s.commit((d) => (d.variables = [{ name: "w", expr: "w2" }]));
  const broken = s.problems.length;
  s.undo();
  const undone = s.problems.length;
  s.redo();
  check("the warnings follow undo and redo: gone with their cause undone, back with it redone", broken > 0 && undone === 0 && s.problems.length === broken, { broken, undone, redone: s.problems });
}
{
  const s = new DocStore();
  s.add(ext("e1", 10));
  s.update("e1", { distance: 20 } as Partial<Feature>);
  s.commit((d) => (d.colors = { e1: "#ff0000" }));
  s.transient((d) => (d.colors = { e1: "#00ff00" }));
  s.undo();
  s.commit((d) => (d.colors = { e1: "#0000ff" }));
  s.undo();
  const after = { colors: s.doc.colors, distance: (s.doc.features[0] as { distance: number }).distance };
  check("undo during a live edit, then the edit done: undoing it goes back to the undone state, not the step undone", !after.colors?.e1 && after.distance === 20, after);
}
{
  // The device's storage full (a very big project): a save that is refused leaves the project marked not saved. It
  // was marked saved, and the newest work was lost at the next start without a word.
  const s = new DocStore();
  await s.load();
  full = true;
  s.add(ext("big", 10));
  await new Promise((r) => setTimeout(r, 600));
  const afterAuto = s.saved;
  await s.flush().catch(() => undefined);
  const afterFlush = s.saved;
  full = false;
  await s.flush();
  check("storage full: the change stays marked not saved (autosave and save now), saved once it can be written", !afterAuto && !afterFlush && s.saved, { afterAuto, afterFlush, now: s.saved });
}
// The autosave is one slot for every project. A second tab (or a page that died just after another project was
// opened) left project X's work in it while the library said Y was open: at the next start X was opened as Y, and
// written over Y's library copy.
const { startPlan } = await import("../src/doc/store.ts?page=3");
const docText = (name: string, ...fs: Feature[]) => JSON.stringify({ format: "super", version: 2, name, features: fs });
const kv = () => dbs.get("supergeometry")!;
const index = (list: { id: string; modified: number }[]) => JSON.stringify(list.map((e) => ({ ...e, name: e.id, size: 1 })));
{
  // Two tabs: B opened Y, then A went on with X.
  kv().clear();
  kv().set("library-current", "Y");
  kv().set("project:Y", docText("Y", ext("y", 5)));
  kv().set("project:X", docText("X", ext("x", 1)));
  kv().set("library", index([{ id: "Y", modified: 1000 }, { id: "X", modified: 500 }]));
  const a = new DocStore();
  await a.load();
  a.projectId = "X";
  a.add(ext("x2", 2));
  await a.flush();
  // The next start.
  const s = new DocStore();
  await s.load();
  const y = JSON.parse(kv().get("project:Y")!), x = JSON.parse(kv().get("project:X")!);
  check("an autosave of another project: the open project opens as its own, and the autosave goes to its own project", s.doc.name === "Y" && s.projectId === "Y" && y.name === "Y" && x.features.length === 2, { open: s.doc.name, id: s.projectId, y: y.name, x: x.features.length });
  // Now its autosave is Y's: the next start opens it from there.
  s.add(ext("y2", 3));
  await s.flush();
  const t = new DocStore();
  await t.load();
  check("the open project's own autosave opens, undo steps with it", t.doc.features.length === 2 && t.projectId === "Y" && t.canUndo, { n: t.doc.features.length, id: t.projectId });
}
{
  const saved = docText("X");
  kv().clear();
  const s = new DocStore();
  await s.load();
  s.projectId = "X";
  s.doc = JSON.parse(saved);
  await s.flush();
  // (The fingerprint as the app writes it with the autosave.)
  const text = kv().get("autosave")!;
  const h = JSON.parse(kv().get("autosave-of")!).head as string;
  const of = (id: string, at: number) => JSON.stringify({ id, head: h, at });
  const plans = {
    older: startPlan({ saved: text, of: null, current: "Y", entries: [] }),
    stale: startPlan({ saved: text, of: JSON.stringify({ id: "X", head: "0:0", at: 5 }), current: "Y", entries: [{ id: "Y", modified: 1 }] }),
    own: startPlan({ saved: text, of: of("Y", 5), current: "Y", entries: [] }),
    other: startPlan({ saved: text, of: of("X", 5), current: "Y", entries: [{ id: "Y", modified: 1 }, { id: "X", modified: 4 }] }),
    keptAfter: startPlan({ saved: text, of: of("X", 5), current: "Y", entries: [{ id: "X", modified: 6 }] }),
    noCurrent: startPlan({ saved: text, of: of("X", 5), current: null, entries: [] }),
    none: startPlan({ saved: null, of: null, current: "Y", entries: [{ id: "Y", modified: 1 }] }),
  };
  const want = {
    older: { from: "autosave", id: "Y", keep: null },
    stale: { from: "autosave", id: "Y", keep: null },
    own: { from: "autosave", id: "Y", keep: null },
    other: { from: "library", id: "Y", keep: "X" },
    keptAfter: { from: "none", id: "Y", keep: null },
    noCurrent: { from: "autosave", id: "X", keep: null },
    none: { from: "library", id: "Y", keep: null },
  };
  check("what opens at the start, for each autosave: an older app's, the open project's, another project's (newer or not than its copy)", JSON.stringify(plans) === JSON.stringify(want), plans);
}
// An autosave that cannot be read (a newer app's, or damaged) opened as an empty project with no word, and that empty
// project was then saved over the library copy and over the autosave.
{
  kv().clear();
  const newer = JSON.stringify({ format: "super", version: 3, name: "X", features: [] });
  const older = docText("X", ext("x", 1));
  kv().set("autosave", newer);
  kv().set("library-current", "X");
  kv().set("project:X", older);
  kv().set("library", index([{ id: "X", modified: 1 }]));
  const s = new DocStore();
  await s.load();
  s.add(ext("e", 1));
  await s.flush();
  const list = JSON.parse(kv().get("library")!) as { id: string }[];
  const aside = list.find((e) => e.id !== "X");
  check("a newer app's autosave: said so, kept as it was in the library, the older copy untouched, a new project under its own id", s.unreadable?.newer === true && s.projectId !== "X" && kv().get("project:X") === older && !!aside && kv().get(`project:${aside.id}`) === newer && s.projectId !== aside.id, { unreadable: s.unreadable, id: s.projectId, list });
}
{
  // Damaged, and its library copy the same: nothing more to keep; the copy is left as it was.
  kv().clear();
  const damaged = docText("X", ext("x", 1)).slice(0, 40);
  kv().set("autosave", damaged);
  kv().set("library-current", "X");
  kv().set("project:X", damaged);
  kv().set("library", index([{ id: "X", modified: 1 }]));
  const s = new DocStore();
  await s.load();
  s.add(ext("e", 1));
  await s.flush();
  const list = JSON.parse(kv().get("library")!) as { id: string }[];
  check("a damaged project: said so (not as a newer app's), its library copy left as it was, not kept twice", s.unreadable?.newer === false && s.projectId !== "X" && kv().get("project:X") === damaged && list.length === 1, { unreadable: s.unreadable, list });
}
// Storage too full for a project's text, the small list of projects still written: the list said the copy was new.
// Its newest work, still in the autosave, was then taken as kept already, and written over by the next project's.
{
  kv().clear();
  const was = docText("X", ext("x", 1));
  kv().set("project:X", was);
  kv().set("library", index([{ id: "X", modified: 1 }]));
  const { keepProject } = await import("../src/doc/library.ts?page=4");
  bigFull = true;
  const ok = await keepProject("X", "X", docText("X", ext("x", 1), ext("y", 2)) + " ".repeat(2000));
  bigFull = false;
  const list = JSON.parse(kv().get("library")!) as { id: string; modified: number }[];
  check("a project's copy that could not be written: not marked as kept now (its autosave is kept at the next start)", ok === false && kv().get("project:X") === was && list[0].modified === 1, { ok, list });
}
{
  // The same two tabs, and the device full at the next start: X's work cannot go into its library copy, so X is the
  // project that opens, its work still in the autosave. Y opened, and its first save went over X's work.
  // (Saves still on their way from the stores above land first.)
  await new Promise((r) => setTimeout(r, 800));
  kv().clear();
  kv().set("library-current", "Y");
  kv().set("project:Y", docText("Y", ext("y", 5)));
  kv().set("project:X", docText("X", ext("x", 1)));
  kv().set("library", index([{ id: "Y", modified: 1000 }, { id: "X", modified: 500 }]));
  const a = new DocStore();
  await a.load();
  a.projectId = "X";
  a.add(ext("x2", 2));
  await a.flush();
  full = true;
  const s = new DocStore();
  await s.load();
  full = false;
  const auto = JSON.parse(kv().get("autosave")!);
  check("another project's autosave that cannot be kept (device full): that project opens, its work not lost", s.projectId === "X" && s.doc.features.length === 2 && auto.features.length === 2, { id: s.projectId, n: s.doc.features.map((f) => f.id), a: a.doc.features.map((f) => f.id), of: kv().get("autosave-of"), auto: auto.features.map((f: Feature) => f.id) });
}
{
  // Undo steps brought back after a reload get the upgrade an opened project gets (an undo to one brought back the
  // project as an older app saved it: here a short colour code, and a step twice).
  full = false;
  bigFull = false;
  // (The stores above save their undo steps a moment after their last change: let those writes land first, or one
  // goes over this store's.)
  await new Promise((r) => setTimeout(r, 2000));
  kv().clear();
  const s = new DocStore();
  await s.load();
  s.commit((d) => ((d.colors = { x: "#F80" }), d.features.push(ext("twice", 1), ext("twice", 1))));
  s.add(ext("e9", 1));
  await s.flush();
  const t = new DocStore();
  await t.load();
  t.undo();
  const ids = t.doc.features.map((f) => f.id).join();
  check("after a reload, an undo step comes back upgraded as an opened project is", t.doc.colors?.x?.toLowerCase() === "#ff8800" && ids === "twice", { colors: t.doc.colors, ids });
}
done();
