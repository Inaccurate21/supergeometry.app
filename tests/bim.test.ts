// Run: npx tsx tests/bim.test.ts
// BIM: a body's volume, area and centre of mass are measured on the solid,
// and its mass is that volume times its material's density.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyProperties } from "../src/kernel/engine";
import { arrangement, regionRef } from "../src/sketch/regions";
import { assignMaterial, massOf, materialOf, MATERIALS } from "../src/bim/materials";
import { emptyDoc, type Feature } from "../src/doc/types";

setOC(await (opencascade as unknown as () => Promise<any>)());
let failed = 0;
const check = (name: string, ok: boolean, info = "") => {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, info);
};
const es = [{ id: "p", kind: "polyline", points: [[0, 0], [10, 0], [10, 20], [0, 20]], closed: true }];
const features: Feature[] = [
  { id: "s", name: "s", type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: es } as Feature,
  { id: "A", name: "A", type: "extrude", source: { kind: "profile", sketch: "s", regions: arrangement(es as any).regions.map(regionRef) }, distance: 30, mode: "new" } as Feature,
];
const [p] = await bodyProperties(features);
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b));
check("a 10 x 20 x 30 block: 6000 mm³", near(p.volume, 6000), String(p.volume));
check("its surface: 2200 mm²", near(p.area, 2200), String(p.area));
check("its centre of mass in its middle", near(p.center[0], 5) && near(p.center[1], 10) && near(p.center[2], 15), p.center.join());
check("its box", p.box[0].every((v) => near(v, 0)) && near(p.box[1][0], 10) && near(p.box[1][1], 20) && near(p.box[1][2], 30));

const doc = emptyDoc();
const steel = MATERIALS.find((m) => m.id === "steel-s235")!;
assignMaterial(doc, ["A"], steel);
check("given steel, it is steel, and shows steel's colour", materialOf(doc, "A")?.id === "steel-s235" && doc.colors?.A === steel.color);
check("6000 mm³ of steel weighs 47.1 g", near(massOf(steel, p.volume), 0.0471), String(massOf(steel, p.volume)));
assignMaterial(doc, ["A"], MATERIALS.find((m) => m.id === "glass")!);
check("glass is see-through", doc.opacity?.A === 0.3);
assignMaterial(doc, ["A"], steel);
check("steel again: solid", doc.opacity?.A === undefined);
assignMaterial(doc, ["A"], null);
check("taken off: no material", !materialOf(doc, "A"));
check("every material has a density and a colour", MATERIALS.every((m) => m.density > 0 && /^#[0-9a-f]{6}$/i.test(m.color)));
check("material ids are all different", new Set(MATERIALS.map((m) => m.id)).size === MATERIALS.length);
{
  // The parts list as a spreadsheet: a small part keeps its figures (a 2 mm PLA cube's mass, 0.0000099 kg, said 0).
  const { csvNumber } = await import("../src/bim/materials");
  const pla = MATERIALS.find((m) => m.id === "pla")!;
  check("spreadsheet: a 2 mm PLA cube's mass in kg", csvNumber(massOf(pla, 8)) === "0.00000992", csvNumber(massOf(pla, 8)));
  check("spreadsheet: a 2 mm cube in cubic inches", csvNumber(8 / 25.4 ** 3) === "0.0004882", csvNumber(8 / 25.4 ** 3));
  check("spreadsheet: big values keep four decimals", csvNumber(1234.56789) === "1234.5679" && csvNumber(0) === "0" && csvNumber(2) === "2");
  // A spreadsheet program showed a name like "Träger" as odd letters: the file had no UTF-8 mark.
  const { csvText } = await import("../src/bim/materials");
  const bytes = new Uint8Array(await new Blob([csvText(["Item,Name", '1,"Träger"'])]).arrayBuffer());
  check("spreadsheet: the file starts with the UTF-8 mark", bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf && new TextDecoder().decode(bytes) === 'Item,Name\r\n1,"Träger"');
}
process.exit(failed ? 1 : 0);
