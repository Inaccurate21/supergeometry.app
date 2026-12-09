// Configurations: saved from the project as it is, put back on it - variables' values and steps on or off.
import { check, done } from "./kit";
import { applyConfig, isAsConfig, saveConfig } from "../src/doc/configurations";
import { migrate } from "../src/doc/store";
import type { ProjectDoc } from "../src/doc/types";

const doc = { features: [{ id: "a", name: "a", type: "plane" }, { id: "b", name: "b", type: "plane", suppressed: true }], variables: [{ name: "W", expr: "40 mm" }, { name: "D", expr: "M" }] } as unknown as ProjectDoc;
saveConfig(doc, "Big");
doc.variables[0].expr = "20 mm";
delete doc.features[1].suppressed;
doc.features[0].suppressed = true;
check("changed after: no longer as Big", !isAsConfig(doc, doc.configurations![0]));
saveConfig(doc, "Small");
check("two saved, Small the one on", doc.configurations?.length === 2 && doc.activeConfig === "Small");
// A step made after both: left as it is whichever is put on.
doc.features.push({ id: "c", name: "c", type: "plane", suppressed: true } as never);
applyConfig(doc, doc.configurations!.find((c) => c.name === "Big")!);
check("Big put back: W 40, a on, b off, c as it was", doc.variables[0].expr === "40 mm" && !doc.features[0].suppressed && doc.features[1].suppressed === true && doc.features[2].suppressed === true && doc.activeConfig === "Big");
check("…and it is as Big", isAsConfig(doc, doc.configurations![0]));
saveConfig(doc, "Big");
check("saved again under the same name: still two", doc.configurations?.length === 2);
const loaded = migrate(JSON.parse(JSON.stringify({ ...doc, format: "super", version: 2, configurations: [...doc.configurations!, { name: 3, values: {} }, { name: "Bad", values: { W: 5 }, steps: [1, "a"], off: "x" }] })));
check("from a file: the broken ones dropped or cleaned", loaded.configurations?.length === 3 && loaded.configurations[2].name === "Bad" && Object.keys(loaded.configurations[2].values).length === 0 && loaded.configurations[2].steps.join() === "a" && loaded.configurations[2].off.length === 0, loaded.configurations);
done();
