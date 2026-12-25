// Run: npx tsx tests/fitwords.test.ts
//
// Print / Share's lines on how the parts stand to one another (src/ui/printWords.ts) come out Polish (26.12: the tool
// test tools-08 found "Body 1 and czworoscian.stl run into each other (167 mm³ in both)." in English on the screen).
import { check, done } from "./kit";
import { tr } from "../src/i18n";
import { fitLines } from "../src/ui/printWords";

// As the Print / Share window words them (app.ts): the line's words translated whole, the names and numbers put in.
const say = (t: string, ...args: string[]) => tr(t).replace(/\{(\d)\}/g, (_, i: string) => tr(args[Number(i)] ?? ""));
import type { BodyFits } from "../src/kernel/protocol";

const name = (id: string) => (id === "a" ? "Body 1" : "czworoscian.stl");
const box = (z: number) => ({ box: [[0, 0, z], [10, 10, z + 10]] as [[number, number, number], [number, number, number]] });
const over: BodyFits = { pairs: [{ a: "a", b: "b", shared: 167, fits: [] }], boxes: [{ id: "a", ...box(0) }, { id: "b", ...box(0) }], left: 0 } as unknown as BodyFits;
const [l] = fitLines(over, name, say);
const pl = tr(l.text);
check(`overlap (the line from tools-08): "${l.text}" → "${pl}"`, pl.startsWith("Bryła 1 i czworoscian.stl nachodzą na siebie") && !/run into|in both/.test(pl));
const fit: BodyFits = { pairs: [{ a: "a", b: "b", shared: null, fits: [{ kind: "round", size: 8, clearance: 0.6 }] }], boxes: [{ id: "a", ...box(0) }, { id: "b", ...box(0) }], left: 0 } as unknown as BodyFits;
const lines = fitLines(fit, name, say).map((x) => [x.text, tr(x.text)]);
check(`a loose round fit: ${JSON.stringify(lines)}`, lines.every(([, p]) => !/printer|room|slides|rule of thumb/.test(p)) && lines[0][1].startsWith("Bryła 1 i czworoscian.stl (⌀8 mm, 0.6 mm luzu): przesuwa się na każdej drukarce"));
const tight: BodyFits = { pairs: [{ a: "a", b: "b", shared: null, fits: [{ kind: "flat", size: 8, clearance: 0 }] }], boxes: [{ id: "a", ...box(0) }, { id: "b", ...box(0) }], left: 3 } as unknown as BodyFits;
const t2 = fitLines(tight, name, say).map((x) => [x.text, tr(x.text)]);
check(`no room, more pairs left: ${JSON.stringify(t2)}`, t2.every(([, p]) => !/too many|room at all|printer|needs force|To slide/.test(p)));
done();
