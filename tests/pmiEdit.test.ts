import { DIALOG_ACTION } from "../src/ui/dialogAction";
import { editPmi, fcfParts, fcfText } from "../src/tools/pmi";
import type { PinDef } from "../src/doc/types";

let ok = 0;
const fails: string[] = [];
const check = (name: string, c: boolean) => (c ? ok++ : fails.push(name));
const ui = (answer: Record<string, string> | null) => ({ ui: { dialog: async () => answer } }) as never;
const base: PinDef = { text: fcfText("⏥", "0.05", ["A"]), at: [0, 0, 0], pmi: "fcf" };

const p = fcfParts(base.text);
check("parts", p.sym === "⏥" && p.tol === "0.05" && p.datums[0] === "A");
const e1 = await editPmi(ui({ kind: "Position", tol: "⌀0.2", d: "A B", size: "150" }), base);
check("fcf kind changed", typeof e1 === "object" && !!e1 && e1.text === "⌖|⌀0.2|A|B" && e1.scale === 1.5);
const e2 = await editPmi(ui({ kind: "nonsense", tol: "0.1", d: "", size: "x" }), base);
check("unknown kind keeps symbol", typeof e2 === "object" && !!e2 && e2.text === "⏥|0.1" && e2.scale === undefined);
check("cancel", (await editPmi(ui(null), base)) === null);
check("delete", (await editPmi(ui({ kind: "", tol: "", d: "", size: "", [DIALOG_ACTION]: "1" }), base)) === "delete");
const d = await editPmi(ui({ t: "b", size: "1000" }), { text: "A", at: [0, 0, 0], pmi: "datum" });
check("datum upper, size capped", typeof d === "object" && !!d && d.text === "B" && d.scale === 4);
check("empty note deletes", (await editPmi(ui({ t: " ", size: "100" }), { text: "x", at: [0, 0, 0], pmi: "note" })) === "delete");
check("not pmi", (await editPmi(ui({ t: "x" }), { text: "x", at: [0, 0, 0] })) === null);
if (fails.length) {
  console.log("FAILED:", fails);
  process.exit(1);
}
console.log(`all ${ok} passed`);
