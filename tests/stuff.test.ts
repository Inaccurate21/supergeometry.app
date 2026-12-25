// Run: npx tsx tests/stuff.test.ts - what a part can be made of in Strength and Stress Analysis (strength/stuff.ts):
// steels, other metals, woods and the rest of the library with the numbers the sums need, and what is said of each.
import { check, done, near } from "./kit";
import { allStuff, PRINTED, stuffGroups } from "../src/strength/stuff";
import { strengthWords } from "../src/strength/words";
import { MATERIALS } from "../src/bim/materials";

const doc = { customMaterials: [{ id: "mine", name: "Moja stal", category: "Metal", color: "#888888", density: 7850, youngs: 210, yield: 900 }] } as any;
const all = allStuff(doc, true);
const of = (id: string) => all.find((s) => s.id === id)!;
check("the kinds: printed first, steel, wood, own", (() => { const g = stuffGroups(all); return g[0] === PRINTED && g.includes("Steel & iron") && g.includes("Wood") && g.includes("Own materials") && g.length >= 9; })(), stuffGroups(all));
check("twenty steels and irons, ten woods at the least", all.filter((s) => s.group === "Steel & iron").length >= 20 && all.filter((s) => s.group === "Wood").length >= 10, stuffGroups(all).map((g) => [g, all.filter((s) => s.group === g).length]));
check("every one can be worked with", all.every((s) => s.young > 0 && s.nu > 0 && s.nu < 0.5 && s.along > 0 && s.stays > 0 && s.stays <= 1), all.filter((s) => !(s.along > 0)));
check("ids all different", new Set(all.map((s) => s.id)).size === all.length);
check("S235: 210 GPa, 235 MPa, no less for a load that stays", of("steel-s235").young === 210000 && of("steel-s235").along === 235 && of("steel-s235").stays === 1);
check("wood: the least of pulled, bent and pressed; along its grain; less for a load that stays", of("pine").along === 45 && !!of("pine").wood && of("pine").stays === 0.6, of("pine"));
check("glass breaks with no warning", !!of(MATERIALS.find((m) => m.category === "Glass & stone" && m.youngs)!.id).brittle);
check("the project's own ones too", of("mine").group === "Own materials" && of("mine").along === 900);
check("Stress Analysis: no printed ones", !allStuff(doc, false).some((s) => s.printed));

const most = (stress: number, layers: number) => ({ most: { moved: 1, stress, layers, at: [0, 0, 0] as any, layersAt: [0, 0, 0] as any } });
const mm = (x: number) => `${x} mm`;
const steel = strengthWords(most(47, 47), of("steel-s235"), false, mm);
check("steel at a fifth, and no word of printing or layers", near(steel.used, 0.2) && steel.level === "low" && !/print|layer/i.test(steel.lines.join(" ")), steel);
const wood = strengthWords(most(20, 0), of("pine"), true, mm);
check("wood under a load that stays: against 0.6 of it, and its grain said", near(wood.used, 20 / 27) && /grain/.test(wood.lines.join(" ")), wood);
done();
