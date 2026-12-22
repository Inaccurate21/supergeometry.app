// Run: npx tsx tests/boxrules.test.ts - what the variables' window offers, what Enter presses in a window, a value
// typed past its limits, the grid's locked size as it is typed.
import { enterPresses, lockedStep, variableChoices, withinLimits } from "../src/ui/choices";
import { setUnits } from "../src/units";
import { check, done, near } from "./kit";

const names = Array.from({ length: 12 }, (_, i) => `size${i + 1}`);
const c = variableChoices(names);
check("twelve variables: each is offered, and a new one", c.length === 13 && c[8].label === "size9" && c[11].id === "v:size12" && c[12].id === "new" && c.filter((x) => x.primary).length === 1, c.map((x) => x.label));

const button = (name: string) => ({ tagName: "BUTTON", name, click() {} });
const [cancel, ok, elsewhere, box] = [button("Cancel"), button("Delete"), button("other"), { tagName: "INPUT" }] as any[];
const row = { contains: (n: any) => n === cancel || n === ok } as any;
check("Enter with Cancel focused presses Cancel", enterPresses(row, ok, cancel) === cancel);
check("... with the main button, a box or a button elsewhere focused, or nothing: the main button", [ok, box, elsewhere, null].every((at) => enterPresses(row, ok, at) === ok));

setUnits("mm");
check("a value inside its limits: as it is, nothing said", withinLimits(40, { min: 0, max: 95 }, "Fade").said === undefined && withinLimits(40, { min: 0, max: 95 }, "Fade").n === 40);
const most = withinLimits(120, { min: 0, max: 95 }, "Fade");
const least = withinLimits(0.001, { min: 0.01, kind: "length" }, "Radius");
check("past them: the nearest, and it says which", most.n === 95 && /^Fade: 95 is the most/.test(most.said ?? "") && least.n === 0.01 && /^Radius: .*is the least/.test(least.said ?? ""), [most, least]);

for (const [text, mm] of [["2.5", 2.5], ["2,5", 2.5], ["1 cm", 10], ["10", 10]] as const) check(`locked size "${text}": ${mm} mm`, near(lockedStep(text) ?? NaN, mm), lockedStep(text));
check("locked size: words, nothing, 0 and a number without end are not sizes", ["wide", "", "0", "-3", "1e999"].every((t) => lockedStep(t) === null), ["wide", "", "0", "-3", "1e999"].map(lockedStep));
setUnits("in");
check("... in an inch project a plain number is still mm, as its label says", near(lockedStep("2.5") ?? NaN, 2.5), lockedStep("2.5"));
setUnits("mm");
done();
