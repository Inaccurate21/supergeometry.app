// Many bodies renamed at once: a pattern with the name now and a number, a find-and-replace first.
import { check, done } from "./kit";
import { newNames } from "../src/doc/batchRename";

const old = ["Body 1", "Body 2", "Body 7"];
check("numbered from 1", newNames(old, { pattern: "Bolt {n}" }).join("|") === "Bolt 1|Bolt 2|Bolt 3");
check("from 10, by 10, three digits", newNames(old, { pattern: "P-{n}", start: 10, step: 10, digits: 3 }).join("|") === "P-010|P-020|P-030");
check("the name kept, something added", newNames(old, { pattern: "{name} L" }).join("|") === "Body 1 L|Body 2 L|Body 7 L");
check("found and replaced", newNames(old, { find: "Body", replace: "Plate" }).join("|") === "Plate 1|Plate 2|Plate 7");
check("a plain name for many: numbered so none are the same", newNames(old, { pattern: "Leg" }).join("|") === "Leg 1|Leg 2|Leg 3");
check("a plain name for one: as typed", newNames(["Body 1"], { pattern: "Base" }).join() === "Base");
check("an empty result keeps the old name", newNames(["Body 1"], { pattern: "{name}", find: "Body 1", replace: "" }).join() === "Body 1");
done();
