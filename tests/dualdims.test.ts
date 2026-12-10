// Dual dimensions on a drawing: each length also in a second unit, after it or under the line, tolerances too.
import { check, done } from "./kit";
import { dimLabel, drawingOptions } from "../src/bim/drawingSheet";
import { emptyDoc, type DrawingDim } from "../src/doc/types";

const doc = emptyDoc();
doc.drawing = { units: "mm", precision: 1 };
const d = { kind: "length" } as unknown as DrawingDim;
const plain = dimLabel(d, 25.4, drawingOptions(doc));
check("off: just millimetres", plain.main === "25.4" && !plain.alt);
doc.drawing.dual = "after";
const after = dimLabel(d, 25.4, drawingOptions(doc));
check("after: 25.4 [1″]", after.main === "25.4 [1″]", after.main);
doc.drawing.dual = "below";
const below = dimLabel(d, 50, drawingOptions(doc));
check("under: the inches as its own line", below.main === "50" && below.alt === "[1.969″]", JSON.stringify(below));
const tol = dimLabel({ kind: "length", tol: { kind: "sym", up: 0.1 } } as unknown as DrawingDim, 50, drawingOptions(doc));
check("a ± tolerance in inches too", tol.alt === "[1.969 ±0.004″]", tol.alt);
const dev = dimLabel({ kind: "length", tol: { kind: "dev", up: 0.2, down: 0.1 } } as unknown as DrawingDim, 50, drawingOptions(doc));
check("deviations: the limits in inches", dev.alt === "[1.965–1.976″]", dev.alt);
check("an angle is not doubled", !dimLabel({ kind: "angle" } as unknown as DrawingDim, 1, drawingOptions(doc)).alt);
doc.drawing = { units: "in", dual: "after" };
check("an inch drawing: millimetres second", dimLabel(d, 25.4, drawingOptions(doc)).main === "1 [25.4 mm]", dimLabel(d, 25.4, drawingOptions(doc)).main);
done();
