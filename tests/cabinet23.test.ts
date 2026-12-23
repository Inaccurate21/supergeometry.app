// Run: npx tsx tests/cabinet23.test.ts
//
// Cabinet (etap 23): upright partitions (the room across shared into even bays, the shelves in every bay), cup
// hinges (a Ø35 × 12.5 cup bored in each door 22.5 from its hinge edge, 100 from its top and bottom, more for a tall
// door; the mounting plate's two Ø5 holes in the side at the same heights) and the hardware list (hinges, slides).
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyInterference, bodyProperties, query, regenerate } from "../src/kernel/engine";
import { cabinetBoards, cabinetCutList, cabinetFault, cabinetHardware, cabinetSpec, hingesFor } from "../src/kernel/woodGen";
import type { Feature } from "../src/doc/types";
import { check, done, near } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
{
  const spec = cabinetSpec({ partitions: 2, shelves: 1 });
  const b = cabinetBoards(spec);
  const parts = b.filter((x) => /^Partition/.test(x.name));
  const shelves = b.filter((x) => /^Shelf/.test(x.name));
  check("two partitions, three bays, a shelf in each", parts.length === 2 && shelves.length === 3 && shelves.map((x) => x.name).join() === "Shelf 1, bay 1,Shelf 1, bay 2,Shelf 1, bay 3", b.map((x) => x.name));
  // (600 less two sides and two partitions of 18: 528, three bays of 176.)
  check("…the bays alike, 176 across", shelves.every((x) => near(x.hi[0] - x.lo[0], 176)), shelves.map((x) => x.hi[0] - x.lo[0]));
  check("…a partition from the bottom to the top, 18 thick", parts.every((x) => near(x.hi[0] - x.lo[0], 18) && near(x.lo[2], 118) && near(x.hi[2], 702)), parts);
  const list = cabinetCutList(b);
  check("…the cut list: the three shelves alike, 176 × 557 × 18", list.some((c) => c.count === 3 && c.size.join() === "557,176,18"), list);
  check("partitions with drawers: told", /Partitions or drawers/.test(cabinetFault({ ...cabinetSpec({ drawers: 3, doors: 0, shelves: 0 }), partitions: 1 }) ?? ""));
  check("too many partitions for the width: told", /narrower than 50/.test(cabinetFault({ ...spec, partitions: 10 }) ?? ""));
}
{
  // Two doors 616 tall: 2 hinges each; the left door's cups 22.5 from its left edge.
  const spec = cabinetSpec({ hinges: true });
  const b = cabinetBoards(spec);
  const left = b.find((x) => x.name === "Left door")!;
  const right = b.find((x) => x.name === "Right door")!;
  check("hinges: two cups in each door (616 tall)", hingesFor(616) === 2 && left.holes?.length === 2 && right.holes?.length === 2);
  check("…the left door's 22.5 from its left edge, the right's from its right", left.holes!.every((h) => near(h.at[0] - left.lo[0], 22.5)) && right.holes!.every((h) => near(right.hi[0] - h.at[0], 22.5)));
  check("…100 from its top and bottom", near(left.holes![0].at[2] - left.lo[2], 100) && near(left.hi[2] - left.holes![1].at[2], 100), left.holes!.map((h) => h.at[2]));
  const ls = b.find((x) => x.name === "Left side")!;
  check("…the plate's two holes for each in the side's inside face, 37 and 69 from the front", ls.holes?.length === 4 && ls.holes.every((h) => near(h.at[0], -300 + 18) && [37, 69].includes(h.at[1])), ls.holes);
  const hw = cabinetHardware(spec, b);
  check("…the hardware: 4 hinges", hw.hinges === 4 && hw.slides === 0, hw);
  check("a tall door (1996): 4 hinges", cabinetBoards(cabinetSpec({ hinges: true, height: 2100, doors: 1 })).find((x) => x.name === "Door")!.holes!.length === 4);
  const dr = cabinetSpec({ drawers: 3, doors: 0, shelves: 0 });
  const hd = cabinetHardware(dr, cabinetBoards(dr));
  check("drawers: 3 pairs of slides, as long as the boxes (500)", hd.slides === 3 && hd.slideLength === 500, hd);

  const f: Feature[] = [{ id: "C", name: "Cabinet", type: "generator", kind: "cabinet", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, width: 600, height: 720, deep: 560, thick: 18, back: 3, plinth: 100, toe: 50, shelves: 1, doors: 2, gap: 2, hinges: true, partitions: 1 } as Feature];
  const r = await regenerate(f);
  check("built with a partition and hinges", !r.errors.length, r.errors.map((e) => e.message));
  const props = await bodyProperties(f);
  const idOf = (name: string) => r.bodies.find((x: any) => x.name === `Cabinet · ${name}`)?.id;
  const vol = (name: string) => props.find((p) => p.id === idOf(name))?.volume ?? NaN;
  const doorW = (600 - 3 * 2) / 2;
  check("…each door less two cups", near(vol("Left door"), doorW * 616 * 18 - 2 * Math.PI * 17.5 ** 2 * 12.5, 0.5), vol("Left door"));
  check("…the side less four plate holes", near(vol("Left side"), 720 * 560 * 18 - 4 * Math.PI * 2.5 ** 2 * 12, 0.5), vol("Left side"));
  check("…the note lists the hinges", JSON.stringify(r.notes).includes("4 cup hinges Ø35"), JSON.stringify(r.notes).slice(0, 300));
  const clash = await bodyInterference(f, r.bodies.map((b: any) => b.id));
  check("…no board in another", clash.reduce((s, c) => s + c.volume, 0) < 1e-3, clash);
  // For the cut layout: each board's outline by its biggest face - the door's outside, so the blind cups are not
  // cut through - and how thick it is (the back 3, the rest 18).
  const flats = (await query(f, "faceLoops", { bodies: r.bodies.map((b: any) => b.id) })) as { id: string; loops: [number, number][][]; thickness: number }[];
  const door = flats.find((x) => x.id === idOf("Left door"))!;
  check("cut layout: the door's outline one loop (the cups bored blind, not cut out)", door.loops.length === 1, door.loops.length);
  const th = flats.map((x) => Math.round(x.thickness * 100) / 100);
  check("…the boards 18 thick and the back 3", th.filter((t) => t === 18).length === flats.length - 1 && th.filter((t) => t === 3).length === 1, th);
}
done();
