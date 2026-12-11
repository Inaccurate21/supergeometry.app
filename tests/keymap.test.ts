// Run: npx tsx tests/keymap.test.ts
// Shortcuts set by hand: how a press is written, which are refused, which clash, and what a press runs.
import { appKey, clash, customKeys, keyOf, KeyRunner, named, ownKeyScopes, refused, sharesDefault, shownKey, startsDefault, startsNote, stopsIn, strokeOf, takenFrom, type KeyCommand, type Scope } from "../src/ui/keymap";
import { check, done } from "./kit";

const ran: string[] = [];
let can = true;
const cmd = (id: string, label: string, def?: string): KeyCommand => ({ id, label, group: "x", def, run: () => (can ? (ran.push(id), true) : false) });
const cmds = [cmd("app:undo", "Undo", "Ctrl+Z"), cmd("tool:Create › Extrude", "Extrude", "E"), cmd("tool:Modify › Offset Face", "Offset Face", "E"), cmd("tool:Modify › Fillet", "Fillet", "F"), { ...cmd("sketch:Line", "Line", "L"), anywhere: true }, cmd("sketch:Extend", "Extend", "E"), cmd("tool:Modify › Shell", "Shell", "H")];
let scope: Scope = "model";
const runner = () => new KeyRunner(() => cmds, () => scope);
const reset = () => (customKeys.replace({}), (ran.length = 0), (can = true), (scope = "model"));

check("a letter is written in capitals", strokeOf({ key: "k" }) === "K");
check("with Ctrl, Alt and Shift, in that order", strokeOf({ key: "k", ctrlKey: true, altKey: true, shiftKey: true }) === "Ctrl+Alt+Shift+K");
check("the Mac's command key is Ctrl", strokeOf({ key: "z", metaKey: true }) === "Ctrl+Z");
check("a sign typed with Shift is the sign", strokeOf({ key: "?", shiftKey: true }) === "?");
check("a modifier on its own is no press", strokeOf({ key: "Shift", shiftKey: true }) === null && strokeOf({ key: "Control", ctrlKey: true }) === null);
check("Space and the named keys by name", strokeOf({ key: " ", ctrlKey: true }) === "Ctrl+Space" && strokeOf({ key: "F2" }) === "F2" && strokeOf({ key: "ArrowUp", shiftKey: true }) === "Shift+ArrowUp");

check("Escape, Enter, digits and Space are refused; a letter, Ctrl+digit and two letters are not", !!refused("Escape") && !!refused("Enter") && !!refused("5") && !!refused("Space") && !refused("Q") && !refused("Ctrl+5") && !refused("G L"));

reset();
{
  const r = runner();
  check("nothing set by hand: every key means what it did", r.press("E") === null && r.press("Q") === null && !ran.length);
  customKeys.set("tool:Create › Extrude", "Q");
  check("Extrude given Q: Q runs it", r.press("Q") === "run" && ran.join() === "tool:Create › Extrude");
  check("...and E still means what it did (Offset Face has it yet)", r.press("E") === null);
  customKeys.set("tool:Modify › Offset Face", "");
  check("...Offset Face given none as well: E runs nothing in the model", r.press("E") === "off");
  scope = "sketch";
  check("...but in a sketch E is still Extend's", r.press("E") === null);
  check("...and Q, a model tool's, is no one's there", r.press("Q") === null);
  check("the shortcut shown: Q for Extrude, none for Offset Face, the app's own for Fillet", keyOf(cmds[1]) === "Q" && keyOf(cmds[2]) === undefined && keyOf(cmds[3]) === "F");
  check("...and beside the names on the buttons", shownKey("Extrude", "E", false) === "Q" && shownKey("Offset Face", "E", false) === undefined && shownKey("Fillet", "F", false) === "F" && shownKey("Extend", "E", true) === "E");
}
reset();
{
  const r = runner();
  customKeys.set("tool:Modify › Fillet", "G L");
  ran.length = 0;
  check("two presses in a row: the first waits", r.press("G", 1000) === "wait" && !ran.length);
  check("...the second runs it", r.press("L", 1400) === "run" && ran.join() === "tool:Modify › Fillet");
  ran.length = 0;
  check("...too long between them: nothing", r.press("G", 5000) === "wait" && r.press("L", 9000) === null && !ran.length);
  check("...another key between them: nothing", r.press("G", 10000) === "wait" && r.press("X", 10100) === null && r.press("L", 10200) === null && !ran.length);
  customKeys.set("tool:Modify › Shell", "Ctrl+K Ctrl+J Ctrl+L");
  check("three presses with Ctrl held", r.press("Ctrl+K", 20000) === "wait" && r.press("Ctrl+J", 20100) === "wait" && r.press("Ctrl+L", 20200) === "run" && ran.join() === "tool:Modify › Shell");
}
reset();
{
  customKeys.set("tool:Modify › Fillet", "G L");
  check("the same keys for another model tool: a clash", clash("G L", "tool:Modify › Shell", cmds)?.how === "same");
  check("keys that begin another's: a clash", clash("G", "tool:Modify › Shell", cmds)?.how === "start" && clash("G L M", "tool:Modify › Shell", cmds)?.how === "start");
  check("the same keys for a sketch's tool: no clash (they are never on together)", clash("G L", "sketch:Extend", cmds) === null);
  // (Line also starts from the model - L there begins a sketch with it: in the model they are on together.)
  check("...but for one that also starts from the model: a clash", clash("G L", "sketch:Line", cmds)?.how === "same");
  check("L for Shell: Line, which starts from the model by L, has it", sharesDefault("L", "tool:Modify › Shell", cmds).map((c) => c.label).join() === "Line");
  // (E X for Shell: E would wait for the X - Extrude's and Offset Face's own E would run no more, with no word.)
  check("E X for Shell: it begins with Extrude's and Offset Face's own E", startsDefault("E X", "tool:Modify › Shell", cmds).map((c) => c.label).join() === "Extrude,Offset Face" && !startsDefault("Q X", "tool:Modify › Shell", cmds).length);
  check("...for Undo, which works everywhere: a clash", clash("G L", "app:undo", cmds)?.how === "same");
  check("its own keys again: no clash", clash("G L", "tool:Modify › Fillet", cmds) === null);
  check("E for Shell: Extrude and Offset Face have it by default (Extend, a sketch's, does not count)", sharesDefault("E", "tool:Modify › Shell", cmds).map((c) => c.label).join() === "Extrude,Offset Face");
}
reset();
{
  // Where another's own key really stops, as app.ts has them: Fit's F only in the model (a tool open has the plain
  // keys), Circle's C in the model (a sketch begun with it) and in a sketch, Construction only in a sketch.
  const wide = [...cmds, cmd("app:fit", "Fit the view", "F"), cmd("tool:Modify › Chamfer", "Chamfer"), { ...cmd("sketch:Circle", "Circle", "C"), anywhere: true }, cmd("sketch:Construction", "Construction"), cmd("tool:Modify › Move/Rotate", "Move/Rotate", "M"), cmd("sketch:Move/Rotate", "Move/Rotate", "M"), cmd("tool:Sketch", "Sketch", "S"), cmd("tool:Transform › Scale", "Scale", "S"), cmd("sketch:Scale", "Scale", "S")];
  const at = (s: Scope) => new KeyRunner(() => wide, () => s);
  const circle = wide.find((c) => c.id === "sketch:Circle")!;
  const fit = wide.find((c) => c.id === "app:fit")!;
  check("own keys run: Fit's F in the model only, Undo's Ctrl+Z everywhere, Circle's C in the model and a sketch", ownKeyScopes(fit).join() === "model" && ownKeyScopes(cmds[0]).join() === "model,sketch,other" && ownKeyScopes(circle).join() === "model,sketch");
  // (Chamfer given C H: in the model C waits for the H, in a sketch C still draws a circle.)
  check("C H for Chamfer: Circle's C stops in the model only", stopsIn(circle, "tool:Modify › Chamfer", wide).join() === "model" && startsNote("C H", "tool:Modify › Chamfer", wide) === "Circle's own C begins the same way: it runs no more in the model");
  customKeys.set("tool:Modify › Chamfer", "C H");
  check("...as the keys do: C waits in the model, and is the sketch's own in a sketch", at("model").press("C", 1000) === "wait" && at("sketch").press("C", 1000) === null);
  reset();
  check("C X for Construction: Circle's C stops in a sketch only", startsNote("C X", "sketch:Construction", wide) === "Circle's own C begins the same way: it runs no more in a sketch");
  // (Construction given F X: F still fits in the model, and in a sketch it never did anything - nothing to say.)
  check("F X for Construction: nothing stops (Fit's F was the model's, Fillet's a model tool's)", !stopsIn(fit, "sketch:Construction", wide).length && !startsDefault("F X", "sketch:Construction", wide).length && startsNote("F X", "sketch:Construction", wide) === null);
  customKeys.set("sketch:Construction", "F X");
  check("...as the keys do: F in the model means what it did", at("model").press("F", 1000) === null);
  reset();
  check("E X for Shell: everywhere Extrude's and Offset Face's E ran, so no place is named", startsNote("E X", "tool:Modify › Shell", wide) === "Extrude's own E and Offset Face's own E begins the same way: it runs no more");
  check("M X for Undo: Move/Rotate's M of the model and of a sketch is said once, with no place", startsNote("M X", "app:undo", wide) === "Move/Rotate's own M begins the same way: it runs no more");
  check("Ctrl+Z X for Line: Undo's Ctrl+Z stops in the model and in a sketch, not with another tool open", startsNote("Ctrl+Z X", "sketch:Line", wide) === "Undo's own Ctrl+Z begins the same way: it runs no more in the model and in a sketch");
  customKeys.set("sketch:Line", "Ctrl+Z X");
  check("...as the keys do", at("model").press("Ctrl+Z", 1000) === "wait" && at("sketch").press("Ctrl+Z", 1000) === "wait" && at("other").press("Ctrl+Z", 1000) === null);
  reset();
  // (A name of the model and of a sketch: where its key stops, against where any of its rows ran it - the row whose
  // key does not stop counts too.)
  check("M X for Chamfer: Move/Rotate's M stops in the model only", startsNote("M X", "tool:Modify › Chamfer", wide) === "Move/Rotate's own M begins the same way: it runs no more in the model");
  customKeys.set("tool:Modify › Chamfer", "M X");
  check("...as the keys do: M waits in the model, and still moves in a sketch", at("model").press("M", 1000) === "wait" && at("sketch").press("M", 1000) === null);
  reset();
  check("M X for Construction: Move/Rotate's M stops in a sketch only", startsNote("M X", "sketch:Construction", wide) === "Move/Rotate's own M begins the same way: it runs no more in a sketch");
  customKeys.set("sketch:Construction", "M X");
  check("...as the keys do: M is the model's Move/Rotate's yet, and waits in a sketch", at("model").press("M", 1000) === null && at("sketch").press("M", 1000) === "wait");
  reset();
  check("S X for Chamfer: the Sketch tool's S stops everywhere it ran, Scale's in the model only", startsNote("S X", "tool:Modify › Chamfer", wide) === "Sketch's own S begins the same way: it runs no more; Scale's own S begins the same way: it runs no more in the model");
}
reset();
{
  // The model's Offset Edge and a sketch's (which also starts from the model): one action in two places. As app.ts
  // runs them: the tool whenever no other tool is open (with nothing picked it waits for an edge), the sketch's in a
  // sketch, or from the model with nothing picked.
  let picked = false;
  const oe: KeyCommand[] = [
    cmd("app:undo", "Undo", "Ctrl+Z"),
    cmd("tool:Modify › Fillet", "Fillet", "F"),
    { id: "tool:Modify › Offset Edge", label: "Offset Edge", group: "x", def: "O", run: () => scope === "model" && (ran.push("tool"), true) },
    { ...cmd("sketch:Line", "Line", "L"), anywhere: true },
    { id: "sketch:Offset Edge", label: "Offset Edge", group: "x", def: "O", anywhere: true, run: () => (scope === "sketch" || (scope === "model" && !picked)) && (ran.push(scope === "sketch" ? "sketch" : "sketch from the model"), true) },
    cmd("sketch:Fillet", "Fillet"),
  ];
  const r = new KeyRunner(() => oe, () => scope);
  customKeys.set("tool:Modify › Offset Edge", "Shift+O");
  check("Offset Edge's tool and its sketch row: the same keys are no clash, either way round", clash("Shift+O", "sketch:Offset Edge", oe) === null);
  customKeys.replace({ "sketch:Offset Edge": "Shift+O" });
  check("...set the other way first", clash("Shift+O", "tool:Modify › Offset Edge", oe) === null);
  customKeys.replace({ "tool:Modify › Offset Edge": "Shift+O", "sketch:Offset Edge": "Shift+O" });
  picked = true;
  ran.length = 0;
  check("both Shift+O: in the model with an edge picked, the tool runs", r.press("Shift+O", 1000) === "run" && ran.join() === "tool");
  picked = false;
  ran.length = 0;
  check("...with nothing picked, the tool too (it waits for an edge), as before", r.press("Shift+O", 5000) === "run" && ran.join() === "tool");
  scope = "sketch";
  ran.length = 0;
  check("...and in a sketch, the sketch's", r.press("Shift+O", 9000) === "run" && ran.join() === "sketch");
  scope = "model";
  check("...and O, both rows' own, runs nothing now", r.press("O", 13000) === "off");
  // (Only the one action: another sketch row that starts from the model, or another model tool, still clashes.)
  check("a sketch row of another name still clashes with the tool's keys", clash("Shift+O", "sketch:Line", oe)?.how === "same" && clash("Shift+O", "tool:Modify › Fillet", oe)?.how === "same");
  customKeys.replace({ "tool:Modify › Offset Edge": "Shift+O" });
  check("...and keys that begin the other's still clash (the longer could never be reached in the model)", clash("Shift+O X", "sketch:Offset Edge", oe)?.how === "start");
  check("...and the twin takes nothing from the tool", !takenFrom("Shift+O", "sketch:Offset Edge", oe).length);
  // (Both rows on the same keys, then a third command given them: it takes them from each row it is on with, as the
  // window does. From one only, the other would keep keys that never run it.)
  const give = (id: string, combo: string) => (takenFrom(combo, id, oe).forEach((x) => customKeys.set(x.id, null)), customKeys.set(id, combo));
  const both = { "tool:Modify › Offset Edge": "Shift+O", "sketch:Offset Edge": "Shift+O" };
  customKeys.replace({ ...both });
  const fromBoth = takenFrom("Shift+O", "sketch:Line", oe);
  check("both rows on Shift+O, then Line given it: taken from both", fromBoth.map((c) => c.id).join() === "tool:Modify › Offset Edge,sketch:Offset Edge" && named(fromBoth, oe) === "Offset Edge and the sketch's Offset Edge");
  give("sketch:Line", "Shift+O");
  scope = "sketch";
  ran.length = 0;
  check("...in a sketch Shift+O runs Line, and O is the sketch's Offset Edge's again", JSON.stringify(customKeys.all) === '{"sketch:Line":"Shift+O"}' && r.press("Shift+O", 20000) === "run" && ran.join() === "sketch:Line" && r.press("O", 25000) === null);
  scope = "model";
  customKeys.replace({ ...both });
  give("app:undo", "Shift+O");
  picked = true;
  ran.length = 0;
  check("...Undo given it: taken from both, and Shift+O undoes", JSON.stringify(customKeys.all) === '{"app:undo":"Shift+O"}' && r.press("Shift+O", 30000) === "run" && ran.join() === "app:undo");
  customKeys.replace({ ...both });
  check("...a model tool given it: taken from both (the sketch's starts from the model too)", takenFrom("Shift+O", "tool:Modify › Fillet", oe).length === 2);
  // (A sketch's tool that never starts from the model is not on with the model's Offset Edge: the tool keeps its keys.)
  check("...a sketch's Fillet given it: taken from the sketch's Offset Edge only, and said so", named(takenFrom("Shift+O", "sketch:Fillet", oe), oe) === "the sketch's Offset Edge");
  give("sketch:Fillet", "Shift+O");
  ran.length = 0;
  const toolRuns = r.press("Shift+O", 35000) === "run" && ran.join() === "tool";
  scope = "sketch";
  ran.length = 0;
  check("...the tool still runs with an edge picked, and the sketch's Fillet in a sketch", toolRuns && r.press("Shift+O", 40000) === "run" && ran.join() === "sketch:Fillet");
}
reset();
{
  const r = runner();
  customKeys.set("app:undo", "Alt+U");
  scope = "other";
  check("with another tool open, the app's commands still run", r.press("Alt+U") === "run" && ran.join() === "app:undo");
  check("...and Ctrl+Z, Undo's own, is off now", r.press("Ctrl+Z") === "off");
  can = false;
  ran.length = 0;
  check("a command that cannot be run just now: the key means what it did", r.press("Alt+U") === null && !ran.length);
}
reset();
{
  // The keys a menu shows beside the app's own commands (Zoom to Fit, Select Through).
  check("nothing set by hand: the app's own key, where it runs the command", appKey("app:fit", "F") === "F" && appKey("app:through", "Ctrl+Shift+S") === "Ctrl+Shift+S");
  check("...and none where the app's own does not run it (F with a pick is Fillet's)", appKey("app:fit", undefined) === undefined);
  customKeys.set("app:fit", "Q");
  customKeys.set("app:through", "");
  check("Fit given Q: Q shown, with a pick too (a key set by hand runs it anywhere)", appKey("app:fit", "F") === "Q" && appKey("app:fit", undefined) === "Q");
  check("Select Through given none: none shown, not its old Ctrl+Shift+S", appKey("app:through", "Ctrl+Shift+S") === undefined);
}
reset();
// ---- Shortcuts kept on the device that can't be given (a damaged store): left out when read, the others kept. (Escape
// given to Fillet ran Fillet in every tool, and closed nothing; a digit ran its command instead of being typed.)
{
  const kept: Record<string, string> = { "sg.keys": JSON.stringify({ "tool:Modify › Fillet": "Escape", "tool:Modify › Shell": "5", "tool:Create › Extrude": "G", "sketch:Line": "" }) };
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => (kept[k] = v), removeItem: (k: string) => delete kept[k] };
  const fresh = await import("../src/ui/keymap.ts?damaged");
  const all = fresh.customKeys.all;
  check("kept shortcuts read: Escape and a digit left out, a letter and 'none' kept", JSON.stringify(all) === JSON.stringify({ "tool:Create › Extrude": "G", "sketch:Line": "" }), all);
  const ranHere: string[] = [];
  const r = new fresh.KeyRunner(() => cmds.map((c) => ({ ...c, run: () => (ranHere.push(c.id), true) })), () => "model");
  check("Escape and 5 pressed: no command runs", r.press("Escape") === null && r.press("5") === null && !ranHere.length, ranHere);
}
done();
