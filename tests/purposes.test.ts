// The search by purpose: "otwór" finds every tool that makes a hole.
import { check, done } from "./kit";
import { fold, purposesFor, purposeTools, PURPOSES } from "../src/ui/purposes";

check("fold: Polish letters plain", fold("Otwór Łożysko Śruba") === "otwor lozysko sruba");
const hole = purposeTools("otwór");
check("otwór: Hole first", [...hole.keys()][0] === "hole");
for (const t of ["extrude", "subtract", "press pull", "thread", "mill 2.5d"]) check(`otwór: ${t}`, hole.has(t));
check("inflected: otworów", purposeTools("otworów").has("hole"));
check("English: hole", purposeTools("hole").has("hole"));
check("dziura", purposeTools("dziura").has("hole"));
check("otwórz (open) is not a hole", !purposesFor("otwórz").some((p) => p.name === "Make a hole"));
check("gwint → Thread, Bolt & Nut", purposeTools("gwint").has("thread") && purposeTools("gwint").has("bolt & nut"));
check("śruba → Standard Part", purposeTools("śruba").has("standard part"));
check("kolor is not gears", !purposesFor("kolor").some((p) => p.name === "Gears and belts"));
check("pasowanie is fits, not belts", purposesFor("pasowanie").some((p) => p.name === "Lids and fits") && !purposesFor("pasowanie").some((p) => p.name === "Gears and belts"));
check("druk 3d → Print Supports", purposeTools("druk 3d").has("print supports"));
check("two letters: nothing", purposesFor("ot").length === 0);
check("zaokrąglenie → Fillet", purposeTools("zaokrąglenie").has("fillet"));
check("notes: Extrude has how", hole.get("extrude")!.how.length > 0);
check("stems folded", PURPOSES.every((p) => p.words.every((w) => w === fold(w))));
check("every purpose has tools", PURPOSES.every((p) => p.tools.length > 0));
done();
