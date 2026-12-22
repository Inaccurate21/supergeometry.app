// Run: npx tsx tests/cabinet.test.ts
// Cabinet: a carcass of boards, each its own body, named by what it is; nothing in another; the cut list.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyInterference, bodyProperties, regenerate } from "../src/kernel/engine";
import { cabinetBoards, cabinetCutList, cabinetFault, cabinetSpec } from "../src/kernel/woodGen";
import type { Feature } from "../src/doc/types";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
const spec = cabinetSpec({});
const boards = cabinetBoards(spec);
check("a base unit: 2 sides, bottom, top, 1 shelf, back, plinth, 2 doors", boards.length === 9 && boards.map((b) => b.name).join() === "Left side,Right side,Bottom panel,Top panel,Shelf 1,Back panel,Plinth,Left door,Right door", boards.map((b) => b.name));
const shelf = boards.find((b) => b.name === "Shelf 1")!;
check("the shelf halfway between bottom and top", Math.abs(shelf.lo[2] - (118 + 702 - 18) / 2) < 1e-9, shelf.lo);
const list = cabinetCutList(boards);
const sides = list.find((c) => c.names.includes("Left side"))!;
check("cut list: the sides together, 720 × 560 × 18", sides.count === 2 && sides.size.join() === "720,560,18", list);
check("…bottom, top and shelf alike: 3 of 564 × 557 × 18", list.some((c) => c.count === 3 && c.size.join() === "564,557,18"), list);
check("boards thicker than half the width: told", /too thick/.test(cabinetFault({ ...spec, thick: 300 }) ?? ""));
check("too many shelves: told", /don't fit/.test(cabinetFault({ ...spec, shelves: 40 }) ?? ""));

const f: Feature[] = [{ id: "C", name: "Cabinet", type: "generator", kind: "cabinet", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, width: 600, height: 720, deep: 560, thick: 18, back: 3, plinth: 100, toe: 50, shelves: 1, doors: 2, gap: 2 } as Feature];
const r = await regenerate(f);
check("built without an error", !r.errors.length, r.errors.map((e) => e.message));
check("…nine bodies, named by board", r.bodies.length === 9 && r.bodies.some((b: any) => b.name === "Cabinet · Right door"), r.bodies.map((b: any) => b.name));
const props = await bodyProperties(f);
const side = props.find((p) => p.id === "C")!;
check("…the left side 720 × 560 × 18", Math.abs(side.volume - 720 * 560 * 18) < 0.5, side.volume);
const clash = await bodyInterference(f, r.bodies.map((b: any) => b.id));
check("…no board in another", clash.reduce((s, c) => s + c.volume, 0) < 1e-3, clash);
done();
