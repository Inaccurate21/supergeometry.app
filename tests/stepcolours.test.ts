// Run: npx tsx tests/stepcolours.test.ts
// A body's colour goes into a STEP file with it, and a STEP file's colours come in with its bodies.
import type { Feature } from "../src/doc/types";
import { stepColours } from "../src/io/stepColours";
import { exportBodies } from "../src/kernel/engine";
import { after, block, bodies, check, done, volume } from "./kit";

// Three blocks of three sizes: an orange one, a blue one, and one with no colour.
const fs = [...block("a", 10, 10, 10), ...block("b", 20, 10, 10, [30, 0, 0]), ...block("c", 30, 10, 10, [70, 0, 0])];
const colours = { a: "#ff8800", b: "#2060c0" };
const file = await exportBodies(fs, "step", undefined, colours);
const text = await file.text();
check("the STEP file written holds the two colours", /COLOUR_RGB/.test(text) && (text.match(/COLOUR_RGB/g) ?? []).length >= 2, `${(text.match(/COLOUR_RGB/g) ?? []).length} colour records`);

const read = stepColours(text);
// (Colours pass through the writer's own arithmetic: within a step or two of 255.)
const close = (c: string | null, to: string) => !!c && [1, 3, 5].every((i) => Math.abs(parseInt(c.slice(i, i + 2), 16) - parseInt(to.slice(i, i + 2), 16)) <= 3);
check("read back from its text: the orange and the blue as they were, none for the third (written in the app's grey)", read.length === 3 && close(read[0], "#ff8800") && close(read[1], "#2060c0") && read[2] === null, JSON.stringify(read));

// Brought in again: the solids come in the order the file lists them, so each colour is on its own block.
const b64 = Buffer.from(text).toString("base64");
const imp = { id: "imp", name: "three.step", type: "import", format: "step", fileName: "three.step", data: b64, apart: true } as unknown as Feature;
const { errors } = await after([imp]);
const got = [...bodies().entries()].map(([id, s]) => ({ id, vol: Math.round(volume(s)) }));
const matched = [1000, 2000, 3000].every((vol, i) => got.find((g) => g.id === (i ? `imp:${i}` : "imp"))?.vol === vol);
check("…and the i-th colour is the i-th body's: orange on the 10 block, blue on the 20, none on the 30", !errors.length && got.length === 3 && matched, `${JSON.stringify(got)} ${JSON.stringify(read)} ${errors.join("; ")}`);

// A file with no colours, and text that is not STEP at all.
const plain = await (await exportBodies(fs, "step")).text();
check("a STEP file of bodies with no colours: none read for any solid, and none marked red in the file", stepColours(plain).length === 3 && stepColours(plain).every((c) => c === null) && !/DRAUGHTING_PRE_DEFINED_COLOUR\(\s*'red'/.test(plain), JSON.stringify(stepColours(plain)));
check("text with no solids in it: nothing", stepColours("hello").length === 0);

// A colour set on the shape that holds the solids (as some programs write it) is each solid's.
const hand = `
#10=MANIFOLD_SOLID_BREP('one',#11);
#20=MANIFOLD_SOLID_BREP('two',#21);
#30=ADVANCED_BREP_SHAPE_REPRESENTATION('',(#10,#20),#99);
#40=COLOUR_RGB('',0.,1.,0.);
#41=FILL_AREA_STYLE_COLOUR('',#40);
#42=FILL_AREA_STYLE('',(#41));
#43=SURFACE_STYLE_FILL_AREA(#42);
#44=SURFACE_SIDE_STYLE('',(#43));
#45=SURFACE_STYLE_USAGE(.BOTH.,#44);
#46=PRESENTATION_STYLE_ASSIGNMENT((#45));
#47=STYLED_ITEM('',(#46),#30);
#50=COLOUR_RGB('',1.,0.,0.);
#51=FILL_AREA_STYLE_COLOUR('',#50);
#52=FILL_AREA_STYLE('',(#51));
#53=SURFACE_STYLE_FILL_AREA(#52);
#54=SURFACE_SIDE_STYLE('',(#53));
#55=SURFACE_STYLE_USAGE(.BOTH.,#54);
#56=PRESENTATION_STYLE_ASSIGNMENT((#55));
#57=STYLED_ITEM('',(#56),#20);
`;
check("a colour on the shape that holds two solids, and one solid's own: its own wins, the other takes the shape's", JSON.stringify(stepColours(hand)) === JSON.stringify(["#00ff00", "#ff0000"]), JSON.stringify(stepColours(hand)));
// Reals as Open CASCADE, FreeCAD and KiCad write them: "1.E+000", "2.5E-01".
const realsAs = (r: string, g: string, b: string) => `#10=MANIFOLD_SOLID_BREP('',#11);
#20=STYLED_ITEM('color',(#21),#10);
#21=PRESENTATION_STYLE_ASSIGNMENT((#22));
#22=SURFACE_STYLE_USAGE(.BOTH.,#23);
#23=SURFACE_SIDE_STYLE('',(#24));
#24=SURFACE_STYLE_FILL_AREA(#25);
#25=FILL_AREA_STYLE('',(#26));
#26=FILL_AREA_STYLE_COLOUR('',#27);
#27=COLOUR_RGB('',${r},${g},${b});
`;
const ex = [stepColours(realsAs("0.E+000", "0.E+000", "1.E+000"))[0], stepColours(realsAs("2.5E-01", "5.E-01", "1.E+000"))[0]];
check("colours written with exponents (1.E+000)", ex[0] === "#0000ff" && ex[1] === "#4080ff", ex.join(" "));
{
  // The names given to bodies in Items go into the STEP file with them (each was Body 1, Body 2... there); a body
  // with none, or a blank one, keeps the app's own.
  const named = await (await exportBodies(fs, "step", undefined, undefined, { a: "Hinge leaf", b: "  " })).text();
  const parts = [...named.matchAll(/PRODUCT\('([^']*)'/g)].map((m) => m[1]);
  check("a body's name from Items is the part's name in the STEP file; the others keep theirs", parts.join() === "Hinge leaf,Body 2,Body 3", parts.join(" | "));
  // Letters beyond plain ASCII in the file's own code (\X2\...\X0\), as the standard asks: they were written as they
  // were, and other programs showed odd letters.
  const intl = await (await exportBodies(fs, "step", undefined, colours, { a: "Träger", b: "日本 😀", c: "A\\B" })).text();
  const got = [...intl.matchAll(/PRODUCT\('((?:[^']|'')*)'/g)].map((m) => m[1]);
  check(
    "names with other letters written in the file's own code, the file plain ASCII",
    got.join(" | ") === "Tr\\X2\\00E4\\X0\\ger | \\X2\\65E5672C\\X0\\ \\X4\\0001F600\\X0\\ | A\\\\B" && /^[\x00-\x7f]*$/.test(intl),
    got.join(" | "),
  );
  const again = { ...imp, id: "imp2", data: Buffer.from(intl).toString("base64") } as unknown as Feature;
  const back = await after([again]);
  check("...and the app reads that file back: three bodies, the colours on them", !back.errors.length && bodies().size === 3 && stepColours(intl).filter(Boolean).length === 2, back.errors.join("; "));
}
{
  // Dark colours come back exactly (#010203 came back black, #202020 as #222222: the light was rounded to 255 steps).
  const want = ["#010203", "#0a0b0c", "#101820", "#202020", "#2c3e50", "#123456", "#808080", "#fefefe"];
  const many = want.flatMap((_, i) => block("k" + i, 5, 5, 5, [i * 10, 0, 0]));
  const of = Object.fromEntries(want.map((c, i) => ["k" + i, c]));
  for (const time of ["first", "second"]) {
    const got = stepColours(await (await exportBodies(many, "step", undefined, of)).text());
    check(`dark colours written and read back exactly (${time} file)`, got.join() === want.join(), got.join(" "));
  }
}
{
  // An assembly as other programs write one: a red 10 mm brick and a blue 5 mm one, each a part of its own, placed
  // by the assembly (the red one twice). Each body takes its own part's colour, whatever order the parts are listed
  // in. (The colours went by the order the solids are listed: the second red brick came in blue, and parts placed in
  // another order swapped colours.)
  const assembly = (places: [number, number][]) => {
    const recs: string[] = [];
    const add = (s: string) => (recs.push(s), `#${recs.length}`);
    const pt = (p: number[]) => add(`CARTESIAN_POINT('',(${p.map((x) => x.toFixed(1)).join(",")}))`);
    const dir = (p: number[]) => add(`DIRECTION('',(${p.map((x) => x.toFixed(1)).join(",")}))`);
    const ax = (o: number[], z = [0, 0, 1], x = [1, 0, 0]) => add(`AXIS2_PLACEMENT_3D('',${pt(o)},${dir(z)},${dir(x)})`);
    const ac = add("APPLICATION_CONTEXT('automotive_design')");
    const mm = add("( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) )");
    const rad = add("( NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.) )");
    const sr = add("( NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT() )");
    const unc = add(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-07),${mm},'distance_accuracy_value','')`);
    const ctx = add(`( GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${unc})) GLOBAL_UNIT_ASSIGNED_CONTEXT((${mm},${rad},${sr})) REPRESENTATION_CONTEXT('','') )`);
    const product = (name: string) => {
      const pc = add(`PRODUCT_CONTEXT('',${ac},'mechanical')`);
      const p = add(`PRODUCT('${name}','${name}','',(${pc}))`);
      const pd = add(`PRODUCT_DEFINITION('design','',${add(`PRODUCT_DEFINITION_FORMATION('','',${p})`)},${add(`PRODUCT_DEFINITION_CONTEXT('part definition',${ac},'design')`)})`);
      return { pd, pds: add(`PRODUCT_DEFINITION_SHAPE('','',${pd})`) };
    };
    const top = product("Assembly");
    const parts = ([[10, [1, 0, 0]], [5, [0, 0, 1]]] as [number, number[]][]).map(([s, rgb], k) => {
      const P = [0, 1].flatMap((z) => [0, 1].flatMap((y) => [0, 1].map((x) => [x * s, y * s, z * s])));
      const vs = P.map((p) => add(`VERTEX_POINT('',${pt(p)})`));
      const edges = new Map<string, string>();
      const edge = (a: number, b: number) => {
        const [i, j] = [Math.min(a, b), Math.max(a, b)];
        if (!edges.has(`${i},${j}`)) {
          const d = P[j].map((x, c) => (x - P[i][c]) / s);
          edges.set(`${i},${j}`, add(`EDGE_CURVE('',${vs[i]},${vs[j]},${add(`LINE('',${pt(P[i])},${add(`VECTOR('',${dir(d)},${s.toFixed(1)})`)})`)},.T.)`));
        }
        return add(`ORIENTED_EDGE('',*,*,${edges.get(`${i},${j}`)},${a < b ? ".T." : ".F."})`);
      };
      const sides: [number[], number[], number[]][] = [[[0, 2, 3, 1], [0, 0, -1], [1, 0, 0]], [[4, 5, 7, 6], [0, 0, 1], [1, 0, 0]], [[0, 1, 5, 4], [0, -1, 0], [1, 0, 0]], [[2, 6, 7, 3], [0, 1, 0], [1, 0, 0]], [[0, 4, 6, 2], [-1, 0, 0], [0, 1, 0]], [[1, 3, 7, 5], [1, 0, 0], [0, 1, 0]]];
      const faces = sides.map(([loop, n, x]) => {
        const el = add(`EDGE_LOOP('',(${loop.map((v, i) => edge(v, loop[(i + 1) % 4])).join(",")}))`);
        return add(`ADVANCED_FACE('',(${add(`FACE_OUTER_BOUND('',${el},.T.)`)}),${add(`PLANE('',${ax(P[loop[0]], n, x)})`)},.T.)`);
      });
      const solid = add(`MANIFOLD_SOLID_BREP('',${add(`CLOSED_SHELL('',(${faces.join(",")}))`)})`);
      const { pd, pds } = product(`P${k}`);
      const o = ax([0, 0, 0]);
      const rep = add(`ADVANCED_BREP_SHAPE_REPRESENTATION('',(${o},${solid}),${ctx})`);
      add(`SHAPE_DEFINITION_REPRESENTATION(${pds},${rep})`);
      const style = add(`PRESENTATION_STYLE_ASSIGNMENT((${add(`SURFACE_STYLE_USAGE(.BOTH.,${add(`SURFACE_SIDE_STYLE('',(${add(`SURFACE_STYLE_FILL_AREA(${add(`FILL_AREA_STYLE('',(${add(`FILL_AREA_STYLE_COLOUR('',${add(`COLOUR_RGB('',${rgb.map((c) => c.toFixed(1)).join(",")})`)})`)}))`)})`)}))`)})`)}))`);
      add(`MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',(${add(`STYLED_ITEM('',(${style}),${solid})`)}),${ctx})`);
      return { pd, rep, o };
    });
    const axes = places.map(([, x]) => ax([x, 0, 0]));
    const topRep = add(`SHAPE_REPRESENTATION('',(${ax([0, 0, 0])},${axes.join(",")}),${ctx})`);
    add(`SHAPE_DEFINITION_REPRESENTATION(${top.pds},${topRep})`);
    places.forEach(([k], i) => {
      const use = add(`NEXT_ASSEMBLY_USAGE_OCCURRENCE('${i}','','',${top.pd},${parts[k].pd},$)`);
      const rr = add(`( REPRESENTATION_RELATIONSHIP('','',${parts[k].rep},${topRep}) REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION(${add(`ITEM_DEFINED_TRANSFORMATION('','',${parts[k].o},${axes[i]})`)}) SHAPE_REPRESENTATION_RELATIONSHIP() )`);
      add(`CONTEXT_DEPENDENT_SHAPE_REPRESENTATION(${rr},${add(`PRODUCT_DEFINITION_SHAPE('','',${use})`)})`);
    });
    return `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((''),'2;1');\nFILE_NAME('a.stp','',(''),(''),'','','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n${recs.map((r, i) => `#${i + 1}=${r};`).join("\n")}\nENDSEC;\nEND-ISO-10303-21;\n`;
  };
  for (const places of [[[0, 0], [0, 50], [1, 100]], [[1, 100], [0, 0]]] as [number, number][][]) {
    const text = assembly(places);
    const read = stepColours(text);
    const step = { id: "asm", name: "a.stp", type: "import", format: "step", fileName: "a.stp", data: Buffer.from(text).toString("base64"), apart: true } as unknown as Feature;
    const { errors } = await after([step]);
    // Each body's colour (by the order of the colours read) against its size: 1000 mm³ red, 125 mm³ blue.
    const got = [...bodies().entries()].map(([id, s]) => {
      const i = id === "asm" ? 0 : Number(id.split(":")[1]);
      return `${Math.round(volume(s))} ${read[i]}`;
    });
    const want = places.map(([k]) => (k ? "125 #0000ff" : "1000 #ff0000"));
    check(`an assembly of a red and a blue part placed ${places.map(([k]) => (k ? "blue" : "red")).join(", ")}: each body its part's colour`, !errors.length && got.sort().join() === want.sort().join(), `${got.join(" | ")} ${errors.join("; ")}`);
  }
  // A part used twice in a part used twice, forty levels deep (a damaged file): read at once, in the file's order.
  const deep = Array.from({ length: 41 }, (_, i) => `#${i + 1}=PRODUCT_DEFINITION('design','',#900,#901);`).join("\n") + "\n" + Array.from({ length: 40 }, (_, i) => `#${100 + 2 * i}=NEXT_ASSEMBLY_USAGE_OCCURRENCE('a','','',#${i + 1},#${i + 2},$);\n#${101 + 2 * i}=NEXT_ASSEMBLY_USAGE_OCCURRENCE('b','','',#${i + 1},#${i + 2},$);`).join("\n") + "\n" + realsAs("1.", "0.", "0.").replace(/#10\b/g, "#500");
  const t0 = performance.now();
  const one = stepColours(deep);
  check("a part used twice at each of forty levels: its colours read at once", performance.now() - t0 < 2000 && one.length === 1 && one[0] === "#ff0000", `${Math.round(performance.now() - t0)} ms, ${one.length}`);
}
done();
