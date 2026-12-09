// 3D annotations: a tolerance frame's text and how each kind of label is drawn.
import { fcfText, GDT, pmiHTML } from "../src/tools/pmi";
import { check, done } from "./kit";

const t = fcfText("⌖", " ⌀0.1 ", ["A", "", " B"]);
check("frame cells: symbol, tolerance, datums (blanks dropped)", t === "⌖|⌀0.1|A|B", t);
check("frame drawn as boxed cells", (pmiHTML("fcf", t).match(/<span>/g) ?? []).length === 4);
check("datum letter boxed on its triangle", /pmi-datum.*>A<.*▲/.test(pmiHTML("datum", "A")));
check("finish on its tick", /√<sub>Ra 1.6<\/sub>/.test(pmiHTML("surface", "Ra 1.6")));
check("a note's text made safe", pmiHTML("note", "<b>") === "&lt;b&gt;");
check("14 characteristics or so, each with a symbol", GDT.length >= 12 && GDT.every((g) => g.sym.length >= 1));
done();
