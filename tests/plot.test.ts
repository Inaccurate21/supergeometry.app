// The print window's arithmetic: papers and orientation, the area to print, fit or a set scale, centred or put by an
// offset, clipped to the paper, colours turned black or grey, the printed SVG (lineweights, stamp, upside down).
import { paperSize, placePlot, plotArea, plotDefaults, plotSVG, recolor, type PlotSource } from "../src/ui/plotLayout";
import { drawingBody, extents } from "../src/draft2d/render";
import { emptyDraft, type Draft2D } from "../src/draft2d/types";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => {
  ok ? passed++ : failed++;
  console.log(ok ? "ok  " : "FAIL", name, typeof info === "string" ? info : JSON.stringify(info));
};
const near = (a: number, b: number, t = 1e-6) => Math.abs(a - b) <= t;

check("A4 portrait", JSON.stringify(paperSize({ paper: "ISO A4", landscape: false })) === "[210,297]");
check("A3 landscape", JSON.stringify(paperSize({ paper: "ISO A3", landscape: true })) === "[420,297]");
check("an unknown paper: A4", JSON.stringify(paperSize({ paper: "??", landscape: false })) === "[210,297]");

const src = {
  extents: () => [[0, 0], [100, 50]] as [[number, number], [number, number]],
  display: () => [[-20, -10], [120, 60]] as [[number, number], [number, number]],
  limits: () => null,
};
check("extents area", JSON.stringify(plotArea(src, { area: "extents" })) === "[[0,0],[100,50]]");
check("a window picked the other way round: ordered", JSON.stringify(plotArea(src, { area: "window", window: [[30, 40], [10, 5]] })) === "[[10,5],[30,40]]");
check("display area", JSON.stringify(plotArea(src, { area: "display" })) === "[[-20,-10],[120,60]]");
check("no limits: the extents", JSON.stringify(plotArea(src, { area: "limits" })) === "[[0,0],[100,50]]");
check("a window not picked: nothing", plotArea(src, { area: "window" }) === null);

// Fit: A4 landscape (297 x 210), margins 5: 287 x 200 printable; 100 x 50 fits by width (2.87).
{
  const s = plotDefaults({ paper: "ISO A4", landscape: true, margins: 5, fit: true, center: true });
  const pl = placePlot([[0, 0], [100, 50]], s, "mm", true);
  check("fitted by the width", near(pl.k, 2.87), pl.k);
  check("centred across", near(pl.box[0], 5) && near(pl.box[2], 287), pl.box);
  check("centred up and down", near(pl.box[1], 5 + (200 - 143.5) / 2), pl.box);
  check("fitted scale shown", pl.label === "2.87:1", pl.label);
  check("y up: the drawing's top at the box's top", pl.transform.includes(" -2.87 ") && pl.transform.endsWith(`${Math.round((pl.box[1] + 50 * 2.87) * 1e4) / 1e4})`), pl.transform);
  check("not clipped", !pl.clipped);
}
// A set scale 1:2 of a drawing in mm, from the lower left plus an offset.
{
  const s = plotDefaults({ paper: "ISO A4", landscape: true, margins: 10, fit: false, scale: 0.5, center: false, offset: [3, 4] });
  const pl = placePlot([[0, 0], [100, 50]], s, "mm", true);
  check("1:2 is half size", near(pl.k, 0.5) && pl.label === "1:2", [pl.k, pl.label]);
  check("left by the offset", near(pl.box[0], 13), pl.box);
  check("bottom by the offset", near(pl.box[1] + pl.box[3], 210 - 10 - 4), pl.box);
}
// Units: a drawing in metres at 1:100 - 1 m is 10 mm on the paper.
{
  const s = plotDefaults({ fit: false, scale: 0.01 });
  const pl = placePlot([[0, 0], [10, 5]], s, "m", true);
  check("metres at 1:100: 10 mm per metre", near(pl.k, 10) && pl.label === "1:100", [pl.k, pl.label]);
}
// Too big at 1:1: clipped (said so).
{
  const s = plotDefaults({ fit: false, scale: 1 });
  const pl = placePlot([[0, 0], [1000, 500]], s, "mm", true);
  check("too big for the paper: clipped", pl.clipped);
}
// y down (a drawing sheet in mm on its own paper)
{
  const s = plotDefaults({ paper: "ISO A3", landscape: true, margins: 0, fit: true });
  const pl = placePlot([[0, 0], [420, 297]], s, "mm", false);
  check("a sheet onto its own size: 1:1, no flip", near(pl.k, 1) && pl.transform === "matrix(1 0 0 1 0 0)", pl.transform);
}

check("mono: colours black", recolor('<path stroke="#ff0000" fill="#00ff00"/>', "mono") === '<path stroke="#000" fill="#000"/>');
check("mono: white stays (paper)", recolor('<rect fill="#fff"/>', "mono") === '<rect fill="#fff"/>');
check("gray: a red as grey", /stroke="#4c4c4c"/.test(recolor('<path stroke="#ff0000"/>', "gray")), recolor('<path stroke="#ff0000"/>', "gray"));
check("colour: as it is", recolor('<path stroke="#ff0000"/>', "color") === '<path stroke="#ff0000"/>');
check("style colours too", recolor('<path style="stroke: #123456"/>', "mono") === '<path style="stroke: #000"/>');

// The printed SVG of a 2D drawing.
{
  const d: Draft2D = emptyDraft();
  d.ents.push({ id: "a", layer: "Outlines", t: "line", a: [0, 0], b: [100, 0] });
  d.ents.push({ id: "b", layer: "Construction", t: "line", a: [0, 0], b: [0, 50] });
  d.ents.push({ id: "c", layer: "Hidden", t: "circle", c: [50, 25], r: 20, color: "#ff0000" });
  const source: PlotSource = {
    title: "Plate & <test>",
    yUp: true,
    units: "mm",
    extents: () => extents(d, true),
    display: () => null,
    limits: () => null,
    body: (lk) => drawingBody(d, { paper: true, style: lk.style, lineweights: lk.lineweights, lwScale: lk.lwScale, plotOnly: lk.plotOnly }),
    settings: {},
    save: () => {},
  };
  const out = plotSVG(source, plotDefaults({ stamp: true }), new Date("2026-12-10T12:00:00Z"))!;
  check("a sheet the paper's size", /width="297mm" height="210mm"/.test(out.svg));
  check("the non-printing layer left out", !out.svg.includes('data-id="b"'), "");
  check("the printing ones in", out.svg.includes('data-id="a"') && out.svg.includes('data-id="c"'));
  check("monochrome: no red", !/#ff0000/i.test(out.svg));
  check("the stamp, its text escaped", out.svg.includes("Plate &amp; &lt;test&gt; · 2026-12-10 12:00"), "");
  check("clipped to the area", /<clipPath id="pc[a-z0-9]+"><rect/.test(out.svg));
  // Lineweights: 0.5 mm on the paper whatever the scale (the outline layer is 0.5).
  const k = out.place.k;
  const sw = /data-id="a"[^>]*>\s*<[^>]*stroke-width="([\d.]+)"/.exec(out.svg) ?? /stroke-width="([\d.]+)"[^>]*\/>\s*<\/g>/.exec(out.svg);
  check("lineweight in paper mm", !!sw && near(Number(sw[1]) * k, 0.5, 0.02), [sw?.[1], k]);
  const all = plotSVG(source, plotDefaults({ hideNoPlot: false }))!;
  check("non-printing layers printed when asked", all.svg.includes('data-id="b"'));
  const col = plotSVG(source, plotDefaults({ style: "color" }))!;
  check("colour kept when asked", /#ff0000/i.test(col.svg));
  const flip = plotSVG(source, plotDefaults({ upsideDown: true }))!;
  check("upside down: turned half round", flip.svg.includes("rotate(180 148.5 105)"));
  const none = plotSVG({ ...source, extents: () => null }, plotDefaults({}));
  check("nothing drawn: nothing to print", none === null);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
