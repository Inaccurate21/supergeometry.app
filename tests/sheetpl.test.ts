// Run: npx tsx tests/sheetpl.test.ts
// A sheet made with the app in Polish: its own words (the title block, the parts list, the revisions, the hole table's
// and the views' names) are Polish in the file itself, not only where the page translates what it shows - a saved SVG
// or DXF had them in English. What the person typed is left as typed.
Object.defineProperty(globalThis, "localStorage", { value: { getItem: (k: string) => (k === "supergeometry.lang" ? "pl" : null), setItem() {}, removeItem() {} }, configurable: true });
const { drawingSVG } = await import("../src/bim/drawingSheet");
const { emptyDoc } = await import("../src/doc/types");
const { lang } = await import("../src/i18n");
const { check, done } = await import("./kit");

check("the app is in Polish", lang === "pl");
const view = (id: string) => ({ id, box: [[0, 0], [100, 40]], bodies: [{ id: "A", visible: "M0 0L100 0L100 40L0 40Z", hidden: "", anchor: [50, 20] }] });
const views = new Map(["front", "top", "left", "iso"].map((id) => [id, view(id)])) as any;
const parts = [{ item: 1, id: "A", name: "Title", material: "Steel", volume: 1, area: 0, mass: 3.14, center: [0, 0, 0], size: [100, 40, 20] }] as any;
for (const titleBlock of ["table", "block", "horizontal", "vertical"]) {
  const doc = emptyDoc();
  doc.name = "Owner";
  doc.info = { author: "By" } as any;
  doc.drawing = { titleBlock, revisions: [{ rev: "A", note: "Date", date: "", by: "" }] } as any;
  const { svg } = drawingSVG({ doc, views, parts, date: new Date(2026, 10, 10) });
  const words = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
  const n = (w: string) => words.filter((x) => x === w).length;
  const en = ["Created by", "Date of issue", "Units", "Scale", "Projection", "Size", "Drawing number", "Rev.", "Sheet", "Item", "Qty", "Name", "Material", "Mass", "Description", "Isometric view"].filter((w) => n(w));
  check(`${titleBlock}: no word of the sheet's own in English`, !en.length, en.join(", "));
  check(`${titleBlock}: its scale is "Skala", not the tool's "Skaluj"; its number "Numer rysunku"`, n("Skala") === 1 && !n("Skaluj") && n("Numer rysunku") === 1, words.join(" | "));
  check(`${titleBlock}: what was typed is as typed`, n("Owner") === 1 && n("By") === 1 && n("Date") === (titleBlock === "table" || titleBlock === "horizontal" ? 0 : 1), words.join(" | "));
  if (titleBlock === "table") check("the parts list's heads whole", n("Pozycja") === 1 && n("Ilość") === 1 && n("Materiał") === 1 && n("Title") === 1, words.join(" | "));
}
done();
