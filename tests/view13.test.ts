// Etap 13: the extra views' cameras, printer profiles, notes by hand thinned, the shared web page.
import { Vector3 } from "three";
import { paneCamera } from "../src/view/multiView";
import { matches, profileFrom, profileName, profileValues, STARTER_PROFILES, withProfile } from "../src/production/printProfiles";
import { thin } from "../src/tools/inkTool";
import { unrolled, viewerHtml } from "../src/io/viewerHtml";
import { check, done, near } from "./kit";

/** A check written condition first (as the checks here are). */
const ok = (cond: boolean, what: string) => check(what, cond);

// A pane camera looks along -normal at the target, its height as asked.
const top = paneCamera([0, 0, 1], [0, 1, 0], new Vector3(10, 20, 30), 100, 2, 1000);
const dir = new Vector3();
top.getWorldDirection(dir);
ok(near(dir.z, -1) && near(top.top - top.bottom, 100) && near(top.right - top.left, 200), `top camera dir ${dir.toArray()} h ${top.top - top.bottom}`);
const p = new Vector3(10, 20, 0).project(top);
ok(near(p.x, 0) && near(p.y, 0), `the target is in the middle of the top view: ${p.toArray()}`);
const front = paneCamera([0, -1, 0], [0, 0, 1], new Vector3(), 50, 1, 1000);
front.getWorldDirection(dir);
const up = new Vector3(0, 0, 10).project(front);
ok(near(dir.y, 1) && up.y > 0, `front looks along +Y, Z is up: ${dir.toArray()} ${up.y}`);

// Printer profiles.
const petg = STARTER_PROFILES.find((x) => x.filament === "PETG")!;
const v = profileValues(petg);
ok(v.printPlay === petg.play && v.printBed[0] === petg.bed[0] && matches(petg, v), "a profile's values, and still that profile");
ok(!matches(petg, { ...v, printPlay: 0.33 }), "a value changed by hand: not that profile any more");
ok(profileName("Moja drukarka", 0.6, "PETG") === "Moja drukarka 0.6 · PETG" && profileName("", 0.4, "") === "0.4 · PLA", "names");
const mine = profileFrom({ ...v, printPlay: 0.15 }, "Moja", 0.4, "petg");
ok(mine.nozzleTemp === petg.nozzleTemp && mine.play === 0.15 && mine.name === "Moja 0.4 · petg", `kept as a profile: ${JSON.stringify(mine)}`);
const list = withProfile(withProfile(STARTER_PROFILES, mine), { ...mine, play: 0.18 });
ok(list.filter((x) => x.name === mine.name).length === 1 && list.find((x) => x.name === mine.name)!.play === 0.18, "kept again under the same name: replaced");

// A stroke thinned: points closer than the step dropped, the ends kept.
const pts: number[] = [];
for (let i = 0; i <= 100; i++) pts.push(i * 0.1, 0, 0);
const t = thin(pts, 1);
ok(t.length / 3 === 11 && t[0] === 0 && near(t[t.length - 3], 10), `thinned to ${t.length / 3} points`);

// The web page: the bodies in it, a viewer of its own, nothing from the internet.
const box = { name: "Kostka <1>", positions: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], indices: [0, 1, 2, 0, 1, 3], color: "#ff0000" };
const u = unrolled(box);
ok(u.length === 18 && u[3] === 1 && u[17] === 1, "triangles unrolled");
const html = viewerHtml("Projekt & co", [box]);
ok(html.startsWith("<!DOCTYPE html>") && html.includes("<title>Projekt &amp; co</title>") && html.includes("Kostka \\u003c1>"), "title and body name, escaped");
ok(!/https?:\/\//.test(html), "no address of the internet in the page");
const json = JSON.parse(html.slice(html.indexOf('type="application/json">') + 24, html.indexOf("</script>")));
const back = new Float32Array(Uint8Array.from(atob(json[0].tris), (c) => c.charCodeAt(0)).buffer);
ok(back.length === 18 && back[17] === 1 && json[0].color === "#ff0000", "the model in the page reads back");

done();
