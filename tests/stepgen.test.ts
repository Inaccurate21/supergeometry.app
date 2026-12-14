// Run: npx tsx tests/stepgen.test.ts - every step keeps the engine generation it was made with, so a project
// saved earlier goes on building the shapes it built.
(globalThis as any).window ??= globalThis;
const { DocStore, migrate } = await import("../src/doc/store");
const { ENGINE_GEN, genOf, since } = await import("../src/doc/types");
import type { Feature } from "../src/doc/types";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => {
  if (ok) passed++;
  else failed++;
  console.log(ok ? "ok  " : "FAIL", name, ok ? "" : info);
};
const extrude = (id: string, distance = 5): Feature =>
  ({ id, name: id, type: "extrude", source: { kind: "profile", sketch: "s", regions: [] }, distance }) as unknown as Feature;
const gens = (s: InstanceType<typeof DocStore>) => s.features.map((f) => f.gen).join(",");

// A project saved before generations were kept: its steps build as the engine built then.
{
  const old = migrate({ format: "super", version: 2, name: "x", features: [extrude("a"), extrude("b")] });
  check("steps of an earlier project are generation 0", old.features.every((f) => f.gen === 0), JSON.stringify(old.features));
  check("a step that says its generation keeps it", migrate({ format: "super", version: 2, name: "x", features: [{ ...extrude("a"), gen: 1 }] }).features[0].gen === 1);
  for (const bad of [-1, NaN, "2", null, 1e999])
    check(`a generation that is not a count (${String(bad)}) is read as 0`, migrate({ format: "super", version: 2, name: "x", features: [{ ...extrude("a"), gen: bad }] }).features[0].gen === 0);
}

// Steps made now get today's generation; the ones there before keep theirs.
{
  const store = new DocStore();
  store.openDoc({ format: "super", version: 2, name: "x", features: [extrude("a")] } as any);
  check("opened: the old step is 0", gens(store) === "0", gens(store));
  store.add(extrude("b"));
  check("a new step gets today's generation", gens(store) === `0,${ENGINE_GEN}`, gens(store));
  // A tool that writes the step afresh when it is changed (no generation in what it writes).
  store.add(extrude("a", 9));
  check("an old step changed stays the generation it was", gens(store) === `0,${ENGINE_GEN}` && (store.features[0] as any).distance === 9, gens(store));
  store.update("a", { distance: 12 } as any);
  check("an old step updated stays the generation it was", gens(store) === `0,${ENGINE_GEN}`, gens(store));
  store.undo();
  store.undo();
  store.undo();
  check("undo back to the opened project", gens(store) === "0", gens(store));
  store.redo();
  store.redo();
  store.redo();
  check("redo brings the generations back", gens(store) === `0,${ENGINE_GEN}`, gens(store));
  // A live drag, then its commit.
  store.transient((d) => void d.features.push(extrude("c")));
  check("a step put in during a drag has today's generation", gens(store) === `0,${ENGINE_GEN},${ENGINE_GEN}`, gens(store));
  store.commit(() => {});
  check("and keeps it when the drag ends", gens(store) === `0,${ENGINE_GEN},${ENGINE_GEN}`, gens(store));
  // Saved and opened again.
  const again = migrate(JSON.parse(JSON.stringify(store.doc)));
  check("saved and opened again: every step as it was", again.features.map((f) => f.gen).join(",") === `0,${ENGINE_GEN},${ENGINE_GEN}`);
  // A step that names a generation of its own (a copy of an old step) keeps it.
  store.add({ ...extrude("d"), gen: 0 } as Feature);
  check("a copy of an old step stays old", store.features.at(-1)!.gen === 0);
}

// What the engine asks.
{
  check("a step not in a project yet (a preview) builds today's way", genOf({}) === ENGINE_GEN && genOf(null) === ENGINE_GEN);
  check("since: an old step is before generation 1", !since({ gen: 0 }, 1) && since({ gen: 1 }, 1) && since({}, ENGINE_GEN));
}

console.log(failed ? `${failed} failed, ${passed} passed` : `all ${passed} passed`);
process.exit(failed ? 1 : 0);
