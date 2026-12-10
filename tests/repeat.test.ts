// Repeat the last command: the tools remember themselves as they run - the model's and a sketch's apart - and the
// ones that are not commands (Exit, Cancel, the pointer) are not remembered.
import { check, done } from "./kit";
import { forgetLast, lastCommand, remembering, repeatLast } from "../src/ui/repeat";
import type { ToolItem } from "../src/ui/ui";

forgetLast();
let ran: string[] = [];
const item = (id: string, extra: Partial<ToolItem> = {}): ToolItem => ({ id, label: id[0].toUpperCase() + id.slice(1), icon: "line", run: () => ran.push(id), ...extra });
const needs = Object.assign(() => ran.push("fillet"), { needsPick: true });
const model = remembering([item("extrude"), { id: "modify", label: "Modify", icon: "fillet", children: [{ id: "fillet", label: "Fillet", icon: "fillet", run: needs }] }, item("cancel")], "model");
const sketch = remembering([item("exit"), item("select"), item("line"), item("circle")], "sketch");

check("nothing run yet: nothing to repeat", repeatLast("model") === null && lastCommand("sketch") === null);
model[0].run!();
check("Extrude run: it is the model's last", lastCommand("model")?.label === "Extrude");
ran = [];
check("repeat runs it again", repeatLast("model") === "Extrude" && ran.join() === "extrude");
model[1].children![0].run!();
check("a tool inside a group is remembered", lastCommand("model")?.id === "fillet");
check("what its run carries stays on it", (model[1].children![0].run as unknown as { needsPick?: boolean }).needsPick === true);
model[2].run!();
check("Cancel is not a command to repeat", lastCommand("model")?.id === "fillet");
sketch[2].run!();
sketch[0].run!();
sketch[1].run!();
check("a sketch's last apart from the model's", lastCommand("sketch")?.id === "line" && lastCommand("model")?.id === "fillet");
ran = [];
check("repeat in a sketch draws a line again", repeatLast("sketch") === "Line" && ran.join() === "line");
done();
