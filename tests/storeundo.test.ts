// Run: npx tsx tests/storeundo.test.ts
// The project's undo history:
// - After a reload, a new import's data took the number of an older one still in the history (numbers were how many
//   there were, and the history brought back only the ones it still used): the older import in the project became
//   the new one.
// - The warnings line (store.problems) stayed as it was on undo and redo: a warning whose cause was undone stayed, a
//   state with one came back without it.
import { check, done } from "./kit";
import type { Feature } from "../src/doc/types";

// A fake IndexedDB the page before a reload and the page after share.
(globalThis as any).window ??= globalThis;
const dbs = new Map<string, Map<string, string>>();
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
done();
