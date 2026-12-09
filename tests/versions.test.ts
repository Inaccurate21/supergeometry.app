// Named versions: what changed between two states of a project.
import { versionChanges } from "../src/doc/versions";
import { emptyDoc, type Feature, type ProjectDoc } from "../src/doc/types";
import { block, check, done } from "./kit";

const a: ProjectDoc = { ...emptyDoc(), features: block("b", 10, 10, 10), variables: [{ name: "w", expr: "10" }] };
const same = versionChanges(a, structuredClone(a));
check("nothing changed", !same.added.length && !same.removed.length && !same.changed.length && !same.variables.length, same);
const b: ProjectDoc = structuredClone(a);
const ext = b.features.find((f) => f.type === "extrude") as Feature & { distance: number };
ext.distance = 25;
b.features.push({ id: "f", name: "Fillet 01", type: "fillet", body: "b", edges: [], radius: 1 } as unknown as Feature);
b.variables = [{ name: "w", expr: "12" }, { name: "h", expr: "3" }];
const c = versionChanges(a, b);
check("a step added", c.added.join() === "Fillet 01", c.added);
check("a step changed", c.changed.length === 1 && c.changed[0] === ext.name, c.changed);
check("variables", c.variables.includes("w: 10 → 12") && c.variables.includes("h: — → 3"), c.variables);
const back = versionChanges(b, a);
check("a step taken out", back.removed.join() === "Fillet 01" && back.variables.includes("h: 3 → —"), back);
// A rename alone is not a change of shape.
const r: ProjectDoc = structuredClone(a);
r.features[0].name = "Renamed";
check("a rename alone: not changed", !versionChanges(a, r).changed.length);
done();
