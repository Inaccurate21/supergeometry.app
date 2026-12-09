// Linked components: inserted with the project they are from remembered; brought up to date in place, ids kept.
import { check, done } from "./kit";
import { breakLink, insertLinked, staleLinks, updateLinked } from "../src/doc/linkedComponent";
import { emptyDoc } from "../src/doc/types";
import type { ProjectDoc } from "../src/doc/types";

let n = 0;
const newId = (t: string) => `${t}-${++n}`;
const plane = (id: string, offset: number) => ({ id, name: id, type: "plane", kind: "offset", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, offset });
const theirs = { ...emptyDoc(), features: [plane("p1", 1), plane("p2", 2)] } as unknown as ProjectDoc;
const doc = { ...emptyDoc(), features: [plane("mine0", 0)] } as unknown as ProjectDoc;
const made = insertLinked(doc, theirs, "Bracket.super", "proj-1", 1000, newId);
// Something of this project built after it, on its second step.
doc.features.push({ ...plane("mine1", 5), onPlane: made.map.p2 } as never);
const folder = doc.folders!.find((f) => f.link)!;
check("inserted: a linked component folder, the project remembered", folder.link?.project === "proj-1" && folder.component === true && doc.features.length === 4);
check("stale when its project is saved later", staleLinks(doc, new Map([["proj-1", 2000]])).length === 1 && staleLinks(doc, new Map([["proj-1", 1000]])).length === 0);

// There: p1 changed, p2 gone, p3 new.
const later = { ...emptyDoc(), features: [plane("p1", 10), plane("p3", 3)] } as unknown as ProjectDoc;
const was1 = made.map.p1;
const r = updateLinked(doc, folder.id, later, 2000, newId);
const ids = doc.features.map((f) => f.id);
check("updated: p1 kept its id here, with its new value", (doc.features.find((f) => f.id === was1) as any)?.offset === 10);
check("…p2 said gone, p3 in", r?.gone.join() === made.map.p2 && doc.features.some((f) => f.name === "p3"));
check("…in the same place: before what was built after it", ids.indexOf(was1) === 1 && ids.indexOf("mine1") === ids.length - 1, ids);
const f2 = doc.folders!.find((f) => f.link)!;
check("…still one linked folder, its name kept, dated now", doc.folders!.filter((f) => f.link).length === 1 && f2.name === "Bracket" && f2.link!.modified === 2000 && staleLinks(doc, new Map([["proj-1", 2000]])).length === 0, doc.folders);
// Let go of the link: still a component, its steps kept, no longer linked or stale.
const steps = doc.features.length;
check("link let go: a plain component, steps kept", breakLink(doc, f2.id) && !doc.folders!.some((f) => f.link) && doc.folders!.find((f) => f.id === f2.id)?.component === true && doc.features.length === steps);
check("…not stale any more, and twice is nothing", staleLinks(doc, new Map([["proj-1", 9000]])).length === 0 && !breakLink(doc, f2.id));
done();
