// Insert menu: files (STEP/STL/OBJ/DXF/projects), images, variables.

import { importerExts, importerFor } from "./addons";
import { runImporter } from "./wasmImport";
import { newId, parseProject } from "../doc/store";
import { insertProjectInto, type Inserted } from "../doc/insertProject";
import type { MadeForms, RvtForm } from "./rvtForms";
import type { EdgeRef, FaceRef, Feature, ImageFeature, PlaneDef, ProjectDoc, SketchEntity, SketchFeature } from "../doc/types";
import { emptyDoc } from "../doc/types";
import { GROUND } from "../geom";
import { uid } from "../sketch/edit";
import type { AppContext } from "../tools/tool";
import { bareExpr, evaluate, fmtLen, loopOf, nameRefusal, RESERVED, setVariables, withUnitOf } from "../units";
import { namesIn } from "../doc/varAnchors";
import { nameProblem, renameIn, renameVariable } from "../doc/renameVariable";
import type { VariableRow } from "../ui/allVariablesWindow";
import { DIALOG_ACTION } from "../ui/dialogAction";
import { read3mf } from "./formats";
import { parseSVG } from "./svg";
import { stepColours } from "./stepColours";
import { withLooks } from "../doc/looks";
import { stlBadPoint } from "../kernel/meshRound";
import { makeF3dSketches, withF3dTexts, type F3dSketchJson, type MadeSketches } from "./f3dSketch";
import { makeF3dSteps, tryF3dSteps, type EdgesAt, type F3dStepJson, type FacesAt, type MadeSteps } from "./f3dSteps";

/**
 * What a file picker is told to offer. On an iPad or iPhone, nothing: told a list of endings (".stl,.step,.super"),
 * the Files window there greys out every file whose kind it has no name for - STL and STEP files and the app's own
 * projects could not be tapped (reported from an iPad, files in iCloud Drive). Every file can be picked there, and
 * one that is not of a kind the app reads is said so once picked. (A list of kinds alone, "image/*", is understood.)
 */
export function acceptFor(accept: string): string {
  const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return apple && accept.split(",").some((a) => a.trim().startsWith(".")) ? "" : accept;
}

export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = acceptFor(accept);
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}

/**
 * The most triangles a mesh may have to be brought in (the engine's own limit, kernel/engine.ts MESH_MAX), and the
 * largest file read at all. Both are looked at here, before the file is put into the project: a mesh of millions
 * of triangles was first made text, saved with the project, copied for undo and sent to the engine - where it
 * would have been refused - and the page ran out of memory on the way. Saved by then, it did so again at every start.
 */
export const MESH_MAX = 250000;
/** (A mesh as text is some 250 bytes a triangle; a STEP or 3MF file that large is far more than the engine reads.) */
const FILE_MAX: Record<string, number> = { shapr: 200, prt: 100, par: 100, psm: 100, jt: 100, rvt: 300, rfa: 100, rte: 100, rft: 100, x_b: 60, x_t: 60, xmt_bin: 60, xmt_txt: 60, sldprt: 60, sldasm: 60, ipt: 60, iam: 60, zip: 200, "3dm": 100, f3d: 60, f3z: 100, stl: 100, obj: 100, step: 40, stp: 40, "3mf": 40, brep: 40, brp: 40, fcstd: 60, glb: 100, gltf: 100, ifc: 60, dwg: 60 };

/** The CAD files read by the second reader module (kernel/f3dBuild.ts readCad), by extension. */
export const CAD_EXTS = ["x_b", "x_t", "xmt_bin", "xmt_txt", "sldprt", "sldasm", "ipt", "iam", "shapr", "prt", "par", "psm", "jt", "rvt", "rfa", "rte", "rft"];
/** The kinds of model file Insert file takes (and File › Open, as a project of its own). */
export const PICK = ".step,.stp,.stl,.obj,.3mf,.glb,.gltf,.brep,.brp,.fcstd,.f3d,.f3z,.ifc,.dxf,.svg,.dwg,.kicad_pcb,.3dm," + CAD_EXTS.map((e) => `.${e}`).join(",") + ",.zip";

/** How many triangles an STL has: said in a binary one, counted in a text one. */
export function stlTriangleCount(bytes: Uint8Array): number {
  if (bytes.length >= 84) {
    const n = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(80, true);
    if (84 + n * 50 === bytes.length) return n;
  }
  // Text: one "endfacet" a triangle (e, n, d, f, a, c, e, t).
  const want = [101, 110, 100, 102, 97, 99, 101, 116];
  let count = 0;
  for (let i = 0, n = bytes.length - 8; i <= n; i++) {
    if ((bytes[i] | 32) !== 101 || (bytes[i + 3] | 32) !== 102) continue;
    let k = 1;
    while (k < 8 && (bytes[i + k] | 32) === want[k]) k++;
    if (k === 8) (count++, (i += 7));
  }
  return count;
}

const many = (n: number) => n.toLocaleString("en-US");

/** Why a mesh / STEP file can't be what it says (null: it looks right). */
export function unreadable(bytes: Uint8Array, format: "step" | "stl"): string | null {
  if (format === "step") {
    const head = new TextDecoder().decode(bytes.subarray(0, 4096));
    if (!/ISO-10303-21/.test(head)) return "it isn't a STEP file";
    if (!new TextDecoder().decode(bytes).includes("DATA;")) return "the file is damaged (it has no shapes in it)";
    // A file cut off part way (a download that stopped) has not its last line: the kernel reads no such file, and it
    // went into History as a step that failed, the broken file kept in the project.
    if (!/END-ISO-10303-21\s*;/.test(new TextDecoder().decode(bytes.subarray(Math.max(0, bytes.length - 4096))))) return "the file is cut short (it does not end as a STEP file does)";
    return null;
  }
  // (A corner that is not a number: the engine would never have finished reading it.)
  const damaged = "the file is damaged (some of its corners are not numbers)";
  // Binary STL: 80 bytes, a triangle count, 50 bytes per triangle.
  if (bytes.length >= 84) {
    const n = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(80, true);
    if (n > 0 && 84 + n * 50 === bytes.length) return stlBadPoint(bytes) ? damaged : null;
    // (A file that says it has none, and has none: said so, not that it is no STL file.)
    if (n === 0 && bytes.length === 84) return "it has no triangles in it";
  }
  const text = new TextDecoder().decode(bytes);
  if (/^\s*solid\b[^\n]*\n\s*endsolid\b/i.test(text)) return "it has no triangles in it";
  if (/\bfacet\b/i.test(text) && /\bvertex\b/i.test(text)) {
    // A text file cut off part way (a download or copy that stopped): its last triangle not whole. It came in as the
    // triangles before the cut, an open skin, with no word.
    // (Read at its end only: a big file is not gone through again.)
    const tail = text.slice(-4096).toLowerCase();
    const end = tail.lastIndexOf("endfacet");
    if (end < 0 || /\b(facet|vertex|outer)\b/.test(tail.slice(end + 8).split("endsolid")[0])) return "the file is cut short (its last triangle is not whole)";
    return stlBadPoint(bytes) ? damaged : null;
  }
  return bytes.length ? "it isn't an STL file, or it is damaged" : "the file is empty";
}

/**
 * A mesh has come in (or was asked to be given faces): once it is built, how many of its round parts are true
 * round faces now, said once. (Looked for a few times a second until the body is there - it can take a while.)
 */
export function sayRounds(app: AppContext, id: string, name: string, before = -1): void {
  const began = Date.now();
  const look = () => {
    // (Not in a project being made apart from the open one - Import model, a file opened in a tab: no view of it.)
    if (!app.view || !app.store.doc.features.some((f) => f.id === id)) return;
    const body = app.view.body(id);
    const count = body ? body.faces.filter((f) => f.round).length : -1;
    // (Asked of a mesh already in the project: until its faces have changed.)
    if (body && (before < 0 || body.faces.length !== before)) {
      if (count > 0) app.ui.toast(`${name}: ${count} round ${count === 1 ? "part is a true round face" : "parts are true round faces"} now (holes, bosses, rounded corners).`);
      return;
    }
    if (Date.now() - began < 180_000) setTimeout(look, 400);
  };
  setTimeout(look, 400);
}

export async function insertFile(app: AppContext, chosen?: File): Promise<void> {
  // (Kinds read by installed add-on importers too.)
  const more = chosen ? "" : await importerExts();
  const file = chosen ?? await pickFile(`${PICK},.super,.tessel,.json` + (more ? `,${more}` : ""));
  if (!file) return;
  // (A project a phone saved as "….super.json" is a project.)
  const ext = /\.super\.json$/i.test(file.name) ? "super" : file.name.split(".").pop()!.toLowerCase();
  // A kind an add-on pack reads: its importer (a module in a worker) makes it a file the app reads, inserted as that.
  const addon = await importerFor(ext);
  if (addon) {
    app.ui.setStatus(`Reading ${file.name} (${addon.imp.name})…`);
    try {
      const out = await runImporter(addon.imp.wasm, new Uint8Array(await file.arrayBuffer()));
      app.ui.setStatus(null);
      return insertFile(app, new File([out as BlobPart], `${file.name.replace(/\.[^.]+$/, "")}.${addon.imp.gives}`));
    } catch (e) {
      app.ui.setStatus(null);
      return app.ui.toast(`Could not insert ${file.name}: ${(e as Error).message} (${addon.pack.name})`, "error");
    }
  }
  try {
    // (Before it is read: a file this big would not fit in the page with the project.)
    const most = FILE_MAX[ext];
    if (most && file.size > most * 1048576) return app.ui.toast(`Could not insert ${file.name}: it is ${Math.round(file.size / 1048576)} MB, more than can be brought in (up to ${most} MB for this kind of file)`, "error");
    if (ext === "dwg") {
      // A drawing: it goes to 2D design (read there by LibreDWG, fetched when first needed - see ./dwg.ts). The app
      // itself opens 2D design and reads it in; a document being filled for a tab of its own gets it as its drawing.
      if (app.openDrawing) return void (await app.openDrawing(file));
      const [{ readDrawing, mergeDrawing, readSummary }, { cleanDraft, entId }, { tr }] = await Promise.all([import("./dwg"), import("../draft2d/types"), import("../i18n")]);
      const r = await readDrawing(await file.arrayBuffer(), file.name, entId);
      if (!r.ents.length) throw new Error("nothing in this file could be read into the drawing");
      app.store.commit((d) => {
        const draft = structuredClone(cleanDraft(d.draft2d));
        mergeDrawing(draft, r);
        d.draft2d = draft;
      });
      app.ui.toast(`${file.name}: ${readSummary(r, tr)}`);
      return;
    }
    if (ext === "dxf") {
      const notes: DXFNotes = { blocks: 0, units: null };
      const entities = parseDXF(await file.text(), notes);
      // (Blocks are not read: said, with what to do, instead of curves missing with no word.)
      const left = notes.blocks ? `${notes.blocks} block${notes.blocks > 1 ? "s" : ""} in this file ${notes.blocks > 1 ? "were" : "was"} left out (explode them in the program that made the file)` : "";
      if (!entities.length) throw new Error(left || "No lines, arcs, circles, polylines or splines found");
      const sk: SketchFeature = { ...app.store.newIdentity("sketch", file.name.replace(/\.dxf$/i, "")), type: "sketch", plane: GROUND, entities };
      app.store.add(sk);
      app.ui.toast(`Inserted ${entities.length} curves as a sketch on the ground plane${notes.units ? ` (drawn in ${notes.units}, sized in mm)` : ""}${left ? `. ${left}` : ""}`);
      return;
    }
    // XT, .sldprt/.sldasm, .ipt/.iam, a .zip of an assembly with its parts, and .3dm: exact bodies by the second
    // reader module (a .3dm whose solids it can't make, or that has none: its meshes, as before).
    if (CAD_EXTS.includes(ext) || ext === "zip" || ext === "3dm") {
      const done = await insertCad(app, file, ext);
      if (done) return;
    }
    if (ext === "3dm") {
      app.ui.setStatus(`Reading ${file.name}…`);
      const [{ loadRhino, readRhino }, { stlOfTriangles }, wasm, { tr }] = await Promise.all([import("./rhino"), import("./moreFormats"), import("rhino3dm/rhino3dm.wasm?url"), import("../i18n")]);
      const r = readRhino(await loadRhino(wasm.default), new Uint8Array(await file.arrayBuffer()));
      app.ui.setStatus(null);
      const total = r.layers.reduce((n, l) => n + l.triangles.length, 0);
      if (!total) throw new Error(r.noMesh ? tr("its solids were saved without render meshes: save it again with them (or as STEP)") : tr("nothing in it to make a body of (only curves, points or text)"));
      if (total > MESH_MAX) return app.ui.toast(`Could not insert ${file.name}: it has ${many(total)} triangles, more than can be brought in (up to ${many(MESH_MAX)}).`, "error");
      const steps = r.layers.map((l) => ({ ...app.store.newIdentity("import", l.name), type: "import" as const, format: "stl" as const, fileName: l.name, data: toBase64(stlOfTriangles(l.triangles)), apart: true, round: true }));
      app.store.commit((d) => {
        d.features.push(...steps);
        d.colors = { ...d.colors };
        r.layers.forEach((l, i) => l.color && (d.colors![steps[i].id] = l.color));
      });
      const parts = [tr("{0} layers, {1} triangles").replace("{0}", String(r.layers.length)).replace("{1}", many(total))];
      if (r.blocks) parts.push(tr("block insertions put in place: {0}").replace("{0}", String(r.blocks)));
      if (r.noMesh) parts.push(tr("{0} solids saved without render meshes left out").replace("{0}", String(r.noMesh)));
      if (r.skipped) parts.push(tr("curves, points or texts left out: {0}").replace("{0}", String(r.skipped)));
      app.ui.toast(`${file.name}: ${parts.join(", ")}`);
      return;
    }
    if (ext === "kicad_pcb") {
      const steps = await kicadSteps(app, file.name.replace(/\.kicad_pcb$/i, ""), await file.text());
      app.store.commit((d) => d.features.push(...steps.features));
      app.ui.toast(steps.said);
      // (Only in the app, where a person can pick files: not while a file is read into a project of its own.)
      if (app.view && typeof document !== "undefined") await boardExtras(app, steps);
      return;
    }
    if (ext === "svg") {
      // Outlines (logos, laser/vinyl cut files…) as a sketch, centred on the origin.
      const { entities, size } = parseSVG(await file.text());
      const sk: SketchFeature = { ...app.store.newIdentity("sketch", file.name.replace(/\.svg$/i, "")), type: "sketch", plane: GROUND, entities };
      app.store.add(sk);
      app.ui.toast(`Inserted ${entities.length} curves (${fmtLen(size[0])} × ${fmtLen(size[1])}) as a sketch on the ground plane`);
      return;
    }
    if (ext === "super" || ext === "tessel") {
      // (Not a mesh in it far over what can be brought in: see MESH_MAX.)
      const theirs = parseProject(await file.text());
      const parts = theirs.features;
      const big = parts.filter((f) => f.type === "import" && f.format === "stl" && (f.data.length * 0.75) / 50 > MESH_MAX * 1.5);
      if (big.length) app.ui.toast(`Left out of ${file.name}: ${big.map((f) => (f.type === "import" && f.fileName) || f.name).join(", ")} has more triangles than can be brought in (up to ${many(MESH_MAX)})`, "error");
      insertProject(app, { ...theirs, features: parts.filter((f) => !big.includes(f)) }, file.name);
      return;
    }
    // A shape in the geometry kernel's own form, and a FreeCAD document's shapes (kept in it in that form): the
    // exact solids, each a body. (The readers of these, of glTF and of IFC are fetched when such a file is picked.)
    if (ext === "brep" || ext === "brp") {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!/CASCADE Topology/.test(new TextDecoder().decode(bytes.subarray(0, 400)))) return app.ui.toast(`Could not insert ${file.name}: it isn't a BRep file`, "error");
      app.store.add({ ...app.store.newIdentity("import"), type: "import" as const, format: "brep" as const, fileName: file.name, data: toBase64(bytes), apart: true });
      return;
    }
    if (ext === "fcstd" || ext === "f3d" || ext === "f3z") {
      app.ui.setStatus(`Reading ${file.name}…`);
      const f3d = ext === "f3d" || ext === "f3z" ? await f3dShapes(app, file) : null;
      const shapes = f3d ? f3d.shapes : await (await import("./moreFormats")).readFcstd(new Uint8Array(await file.arrayBuffer()));
      app.ui.setStatus(null);
      const title = file.name.replace(/\.(fcstd|f3d|f3z)$/i, "");
      // An .f3d file's sketches: ours, on their planes, before its bodies (as its timeline has them).
      const rebuilt = f3d?.rebuilt;
      const sketches: Feature[] = rebuilt ? [] : (f3d?.made.sketches ?? []).map((k) => ({ ...app.store.newIdentity("sketch"), name: k.name, type: "sketch" as const, plane: k.plane, entities: k.entities, ...(k.constraints.length ? { constraints: k.constraints } : {}), ...(k.texts?.length ? { texts: k.texts } : {}), ...(k.repeats?.length ? { repeats: k.repeats } : {}) }) as Feature);
      const hiddenSketches = rebuilt ? rebuilt.hidden : sketches.filter((_, i) => !f3d!.made.sketches[i].on).map((k) => k.id);
      // (Its steps, where they build its bodies as it has them: those, and not the exact bodies.)
      const shapeSteps = rebuilt ? [] : shapes.map((s) => ({ ...app.store.newIdentity("import"), name: s.name, type: "import" as const, format: "brep" as const, fileName: `${s.name} (${file.name})`, data: toBase64(s.brep), apart: true }));
      const steps = rebuilt ? rebuilt.steps : [...sketches, ...shapeSteps];
      // (Its hidden bodies: their steps hidden.)
      const hiddenShapes = shapeSteps.filter((_, i) => (shapes[i] as { hidden?: boolean }).hidden).map((s) => s.id);
      // Its parameters: variables, where this project has none of that name (one it has with another formula: its own kept).
      const clashes: string[] = [];
      // One object: a step. Several: together, as one group in History and one folder in Items, named after the file.
      const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      app.store.commit((d) => {
        d.features.push(...steps);
        for (const s of steps) d.names = { ...d.names, [s.id]: s.name };
        // (Its bodies built by its steps: named after the file, as its exact bodies are.)
        const made = rebuilt ? steps.filter((s) => (s.type === "extrude" || s.type === "revolve" || s.type === "loft" || s.type === "sweep" || s.type === "pipe") && s.mode === "new") : [];
        made.forEach((s, i) => (d.names = { ...d.names, [s.id]: made.length > 1 ? `${title} ${i + 1}` : title }));
        for (const v of (rebuilt ?? f3d?.made)?.variables ?? []) {
          const mine = d.variables.find((x) => x.name === v.name);
          if (!mine) d.variables = [...d.variables, v];
          else if (mine.expr.trim() !== v.expr.trim()) clashes.push(v.name);
        }
        // (Its bodies' colours as the file shows them, and their faces painted apart: of its exact bodies, or of
        // those its steps build.)
        const painted: [string, F3dPaint][] = rebuilt ? Object.entries(f3d?.paint ?? {}) : shapeSteps.map((st, i) => [st.id, shapes[i] as F3dPaint]);
        painted.forEach(([id, sh]) => {
          const st = { id };
          if (sh.colour) d.colors = { ...d.colors, [st.id]: sh.colour };
          for (const f of sh.faceColours ?? []) {
            const face = { body: st.id, center: f.center, normal: f.normal, area: f.area };
            d.faceLooks = withLooks(d.faceLooks, [face], () => ({ face, color: f.colour }));
          }
        });
        if (hiddenSketches.length || hiddenShapes.length) d.hidden = [...new Set([...d.hidden, ...hiddenSketches, ...hiddenShapes])];
        if (steps.length < 2) return;
        const ids = steps.map((s) => s.id);
        d.historyGroups = [...(d.historyGroups ?? []), { id: `hgroup-${stamp}`, name: title, steps: ids }];
        d.folders = [...(d.folders ?? []), { id: `folder-${stamp}`, name: title, items: [...ids], fresh: ids }];
      });
      if (!f3d) {
        app.ui.toast(`Inserted ${steps.length} ${steps.length === 1 ? "shape" : "shapes"} from ${file.name}: the exact solids, as FreeCAD last built them (without their history)`);
        return;
      }
      if (rebuilt) app.ui.toast(`${file.name}: brought in as its steps, each body built as the file has it: ${steps.length} steps, parameters as variables: ${rebuilt.variables.length}`);
      if (rebuilt?.later) app.ui.toast(`${file.name}: steps after the timeline's marker left out (they are not in its bodies): ${rebuilt.later}`);
      if (!rebuilt && f3d.why) app.ui.toast(`${file.name}: its bodies come in exact, without their steps - ${f3d.why}`);
      if (sketches.length) app.ui.toast(`${file.name}: sketches brought in: ${sketches.length}, parameters as variables: ${f3d.made.variables.length}`);
      const { curves, constraints, dimensions } = f3d.made.left;
      if (curves + constraints + dimensions) app.ui.toast(`${file.name}: left out of its sketches (nothing here is the same): curves ${curves}, constraints ${constraints}, dimensions ${dimensions}`);
      if (clashes.length) app.ui.toast(`${file.name}: this project already has variables named ${clashes.join(", ")} with other values - its own are used`);
      return;
    }
    // (Any file can be picked on an iPad: see acceptFor.)
    if (!["step", "stp", "stl", "obj", "3mf", "glb", "gltf", "ifc"].includes(ext))
      return app.ui.toast(`Could not insert ${file.name}: it is not a kind of file the app reads (STEP, STL, OBJ, 3MF, glTF, BRep, FreeCAD, IFC, DXF, DWG, SVG, 3DM, XT, SLDPRT/SLDASM, IPT/IAM, KiCad board or a project)`, "error");
    let bytes: Uint8Array = new Uint8Array(await file.arrayBuffer());
    let format: "step" | "stl" = ext === "stl" ? "stl" : "step";
    if (ext === "obj") {
      bytes = objToStl(new TextDecoder().decode(bytes));
      format = "stl";
    }
    // IFC: a mesh for each element of the building. glTF: its meshes, as one mesh in millimetres.
    if (ext === "ifc") {
      app.ui.setStatus(`Reading ${file.name}…`);
      const { elements, levels, triangles } = await (await import("./ifc")).ifcElements(bytes, MESH_MAX);
      app.ui.setStatus(null);
      if (triangles > MESH_MAX)
        return app.ui.toast(`Could not insert ${file.name}: it has ${many(triangles)} triangles, more than can be brought in (up to ${many(MESH_MAX)}).`, "error");
      await placeCad(app, file, ext, { bodies: [], meshes: elements, notes: [], counts: { levels } });
      return;
    }
    if (ext === "glb" || ext === "gltf") {
      app.ui.setStatus(`Reading ${file.name}…`);
      const more = await import("./moreFormats");
      const tris = more.gltfTriangles(bytes, MESH_MAX);
      app.ui.setStatus(null);
      if (tris.length > MESH_MAX)
        return app.ui.toast(`Could not insert ${file.name}: it has ${many(tris.length)} triangles, more than can be brought in (up to ${many(MESH_MAX)}).`, "error");
      bytes = more.stlOfTriangles(tris);
      format = "stl";
    }
    // 3MF: the exact model packed in it (ours), else its meshes.
    if (ext === "3mf") ({ format, bytes } = await read3mf(bytes));
    // A damaged or wrong file stops here, not as a failed step in History
    // (that kept the broken file in the project).
    const why = unreadable(bytes, format);
    if (why) return app.ui.toast(`Could not insert ${file.name}: ${why}`, "error");
    // A mesh too big stops here too, before it is in the project.
    const triangles = format === "stl" ? stlTriangleCount(bytes) : 0;
    if (triangles > MESH_MAX)
      return app.ui.toast(`Could not insert ${file.name}: it has ${many(triangles)} triangles, more than can be brought in (up to ${many(MESH_MAX)}). Thin it out in a mesh program first.`, "error");
    app.ui.setStatus(`Importing ${file.name}…`);
    // (A mesh: its flat faces made whole and its round parts round - see kernel/meshRound.ts.)
    const step = { ...app.store.newIdentity("import"), type: "import" as const, format, fileName: file.name, data: toBase64(bytes), apart: true, ...(format === "stl" ? { round: true } : {}) };
    // A STEP file's own colours go to the bodies it makes (the first has the step's id, the others "<id>:1", "<id>:2"…).
    const colours = format === "step" ? stepColours(new TextDecoder().decode(bytes)) : [];
    if (colours.some((c) => c)) {
      app.store.commit((d) => {
        d.features.push(step);
        d.colors = { ...d.colors };
        colours.forEach((c, i) => c && (d.colors![i ? `${step.id}:${i}` : step.id] = c));
      });
    } else app.store.add(step);
    if (format === "stl") sayRounds(app, step.id, file.name);
    app.ui.setStatus(null);
  } catch (err) {
    app.ui.setStatus(null);
    app.ui.toast(`Could not insert ${file.name}: ${(err as Error).message}`, "error");
  }
}

/**
 * Another project's steps, after this one's (under new ids): one group in History and one folder in Items, both
 * named after the file - see doc/insertProject.ts.
 */
export function insertProject(app: AppContext, theirs: ProjectDoc, name: string): void {
  if (!theirs.features.length) return app.ui.toast(`${name} has no steps to insert`);
  let done: Inserted | null = null;
  app.store.commit((d) => (done = insertProjectInto(d, theirs, name, newId)));
  const made = done as Inserted | null;
  if (!made) return;
  const title = name.replace(/\.(super|tessel)$/i, "");
  app.ui.toast(
    `Inserted ${made.steps.length} step${made.steps.length === 1 ? "" : "s"} from ${name}: one group in History and one folder in Items, both named ${title}` +
      (made.clashes.length ? `. This project's own value is used for ${made.clashes.join(", ")}` : "") +
      // (Its parts stood where its joints had put them, held by nothing, and nothing said so.)
      (made.left.length ? `. Not brought in: its ${made.left.join(", its ")}` : ""),
  );
}

export async function insertImage(app: AppContext, plane: PlaneDef = GROUND): Promise<ImageFeature | null> {
  const file = await pickFile("image/*");
  if (!file) return null;
  let src = await new Promise<string>((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.readAsDataURL(file);
  });
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
  } catch {
    app.ui.toast(`${file.name} can't be shown here - save it as JPG or PNG first (an iPhone's HEIC photos too)`, "error");
    return null;
  }
  // A phone photo (4000 px, 12 MB) kept whole went into the project and was
  // saved again on every change, and wider than a phone can draw (4096 px):
  // 2048 px across is plenty to trace over.
  const MAX = 2048;
  const k = Math.min(1, MAX / Math.max(img.width, img.height));
  if (k < 1 || file.size > 2e6) {
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    // PNG keeps see-through parts (a logo); a photo is smaller as JPEG.
    src = file.type === "image/png" ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.85);
  }
  const width = 100;
  const f: ImageFeature = { ...app.store.newIdentity("image"), type: "image", plane, src, width, height: (width * img.height) / img.width, opacity: 0.8 };
  app.store.add(f);
  app.ui.toast("Image placed on the floor, 100 mm wide: stand it up, place and size it here");
  return f;
}

/**
 * Create a named variable (optionally from a field's current value); returns
 * its name. "Add Another" at the top makes it and opens a fresh one (a window
 * needs twenty: the dialog had to be reopened from the card each time) - the
 * name returned is still the first one's, the one made from the field's value.
 */
export async function createVariable(app: AppContext, value = ""): Promise<string | null> {
  let first: string | null = null;
  let name = "";
  for (;;) {
    const r = await createOne(app, name, value);
    first ??= r.made;
    // A bad name or value: the next window has what was typed, to put right (after OK too: the window closed, and
    // what was typed was gone).
    const again = !r.made && !!(r.typed.name.trim() || r.typed.expr.trim());
    if (!r.another && !again) return first;
    [name, value] = r.made ? ["", ""] : [r.typed.name, r.typed.expr];
  }
}

async function createOne(app: AppContext, name: string, value: string): Promise<{ made: string | null; another: boolean; typed: { name: string; expr: string } }> {
  const list = app.store.doc.variables;
  const note = list.length ? `Existing: ${list.map((v) => `${v.name} = ${v.expr}`).join(", ")}` : "Use variables in any field, e.g. width*2 or wall + 1mm.";
  const v = await app.ui.dialog("Create Variable", [
    { key: "name", label: "Name", value: name, placeholder: "width" },
    { key: "expr", label: "Value", value, placeholder: "40 or 1.5in or depth/2" },
  ], note, { label: "Add Another", icon: "variableNew" });
  if (!v) return { made: null, another: false, typed: { name: "", expr: "" } };
  return { made: makeVariable(app, list, v), another: !!v[DIALOG_ACTION], typed: { name: v.name, expr: v.expr } };
}

function makeVariable(app: AppContext, list: AppContext["store"]["doc"]["variables"], v: Record<string, string>): string | null {
  const name = v.name.trim();
  // (A variable called sin or pi hid the function: sin(30) stopped working.)
  const refused = nameRefusal(name);
  if (refused) {
    app.ui.toast(refused, "error");
    return null;
  }
  // (od and Od would be two variables, and one typed for the other is a wrong size with nothing said.)
  const twin = list.find((x) => x.name !== name && x.name.toLowerCase() === name.toLowerCase());
  if (twin) {
    app.ui.toast(`There is a variable ${twin.name} already: ${name} differs only in its capitals`, "error");
    return null;
  }
  const was = list.find((x) => x.name === name);
  const next = [...list.filter((x) => x.name !== name), { name, expr: v.expr.trim() || "0" }];
  setVariables(next);
  // (An angle - "30 deg" - is a value too: it was refused here, and taken in the list of them all.)
  if (evaluate(v.expr || "0") === null && evaluate(v.expr || "0", "angle") === null) {
    setVariables(list);
    const unknown = namesIn(v.expr).filter((x) => x !== name && !next.some((y) => y.name === x) && !RESERVED.test(x));
    app.ui.toast(
      new RegExp(`(^|[^A-Za-z0-9_])${name}($|[^A-Za-z0-9_])`).test(v.expr)
        ? `${name} can't use itself`
        : unknown.length
          ? `${unknown.join(", ")}: no variable has that name`
          : `"${v.expr}" isn't a valid value`,
      "error",
    );
    return null;
  }
  app.store.commit((d) => (d.variables = next));
  // (One there already by that name is changed, and said so.)
  app.ui.toast(was && was.expr !== v.expr.trim() ? `${name} changed: ${was.expr} → ${v.expr.trim()}` : `${name} = ${v.expr}`);
  return name;
}

/**
 * The Variables window: every variable at once - its name, its value, a bin to delete it - and New Variable at its top.
 * Making one puts in what was typed, then comes back here with the new one in the list.
 */
export async function editVariables(app: AppContext): Promise<void> {
  const { variablesWindow } = await import("../ui/allVariablesWindow");
  for (;;) {
    const list = app.store.doc.variables;
    const next = await variablesWindow(
      list.map((x) => ({ name: x.name, value: bareExpr(x.expr) })),
      list.length
        ? "Change a name or a value: everything that uses it follows. What used a deleted one keeps its size."
        : "No variables yet. Make one, then use it in any field, e.g. width*2 or wall + 1mm.",
      (rows) => changeVariables(app, rows),
    );
    if (!next) return;
    await createVariable(app);
  }
}

/** A name as it stands in a formula, and nothing longer. (Capitals count: W is not w.) */
const usesName = (expr: string, name: string) => new RegExp(`(^|[^A-Za-z0-9_])${name}($|[^A-Za-z0-9_])`).test(expr);

/**
 * The variables as the window leaves them, put in all together or not at all: what is wrong, if they cannot be. New
 * names go everywhere they are used, and nothing changes size by that. A deleted one's value stands in the other
 * variables that used it (b = a * 2 is b = 5 * 2 then), and the steps that used it keep the sizes they have.
 */
export function changeVariables(app: AppContext, rows: VariableRow[]): string | null {
  const doc = app.store.doc;
  const list = doc.variables;
  // (An emptied value deletes too, as it always did.)
  const kept = rows.filter((r) => !r.gone && r.value);
  const gone = list.filter((x) => !kept.some((r) => r.was === x.name));
  const trial = structuredClone({ ...doc }) as ProjectDoc;
  // The deleted ones first, their values put in where other variables used them; from the last to the first, as one
  // deleted may use another.
  const plain = (e: string) => (/^\s*\d*\.?\d+\s*$/.test(e) ? e.trim() : `(${e.trim()})`);
  for (const g of gone) {
    const value = trial.variables.find((x) => x.name === g.name)!.expr;
    trial.variables = trial.variables.filter((x) => x.name !== g.name).map((x) => (usesName(x.expr, g.name) ? { ...x, expr: x.expr.replace(new RegExp(`(^|[^A-Za-z0-9_])${g.name}(?![A-Za-z0-9_])`, "g"), (_, b: string) => `${b}${plain(value)}`) } : x));
  }
  // New names: all by way of a spare one, so two can change places.
  const moved = kept.filter((r) => r.name !== r.was);
  const spare = (i: number) => `__renaming_${i}__`;
  const said = (text: string) => { let t = text; moved.forEach((r, i) => (t = renameIn(t, r.was, spare(i)))); moved.forEach((r, i) => (t = renameIn(t, spare(i), r.name))); return t; };
  moved.forEach((r, i) => renameVariable(trial, r.was, spare(i)));
  for (const [i, r] of moved.entries()) {
    const problem = nameProblem(trial, spare(i), r.name);
    if (problem) return `${r.was} → ${r.name || "no name"}: ${problem}`;
    renameVariable(trial, spare(i), r.name);
  }
  // Their values. Shown without the unit in use ("220"): a plain number keeps the unit it had. (One left as shown is
  // kept as it was: "10mm" came back "10 mm", and OK with nothing changed was a step to undo and the model made again.)
  trial.variables = trial.variables.map((x) => {
    const r = kept.find((k) => k.name === x.name)!;
    const old = list.find((o) => o.name === r.was)!;
    return r.value === bareExpr(old.expr) ? x : { ...x, expr: withUnitOf(said(r.value), old.expr) };
  });
  const next = trial.variables;
  setVariables(next);
  // (An angle - "30 deg" - is a value too: it was refused as a length.)
  const bad = next.find((x) => evaluate(x.expr) === null && evaluate(x.expr, "angle") === null);
  setVariables(list);
  if (bad) {
    // (A variable that uses itself through others: which ones, round the loop. The loop itself, even where the first
    // value that cannot be read only uses one of its variables.)
    const loop = next.map((x) => loopOf(x.name, next)).find((l) => l) ?? null;
    if (loop) return `${loop[0]} uses itself: ${loop.join(" uses ")}. ${loop.length === 2 ? "Change its formula" : `Change one of ${loop.length > 3 ? "them" : "the two"}`} so it no longer goes round`;
    return `"${bad.expr}" isn't a valid value for ${bad.name}`;
  }
  if (next.length === list.length && next.every((x, i) => x.name === list[i].name && x.expr === list[i].expr)) return null;
  // Deleted while steps still use it: they keep the sizes they have now, as plain numbers (else every rebuild said
  // "can't be evaluated").
  const uses = (expr: string) => gone.some((g) => usesName(expr, g.name));
  let sizes = 0;
  app.store.commit((d) => {
    d.variables = next;
    d.features = trial.features;
    if (!gone.length) return;
    for (const f of d.features) {
      for (const [path, expr] of Object.entries(f.exprs ?? {})) if (uses(expr)) (delete f.exprs![path], sizes++);
      // (A freeform's move that followed it: its line in History too. Left, the move still showed the name
      // when typed again, and would not open by itself, "it follows a variable".)
      if (f.type === "freeform" || f.type === "freeformEdit") for (const l of f.log ?? []) if (l.expr && uses(l.expr)) delete l.expr;
      // (A sketch pattern that followed it: its copies stay as they are, plain curves from now on.)
      if (f.type === "sketch" && f.repeats?.some((r) => uses(r.countExpr))) {
        sizes += f.repeats.filter((r) => uses(r.countExpr)).length;
        f.repeats = f.repeats.filter((r) => !uses(r.countExpr));
        if (!f.repeats.length) delete f.repeats;
      }
      if (f.type === "sketch")
        for (const c of f.constraints ?? []) {
          if (c.expr && uses(c.expr)) (delete c.expr, sizes++);
          // (A point placed by it too: left, every rebuild said it can't be evaluated.)
          if (c.atExpr?.some((e) => e && uses(e))) {
            c.atExpr = c.atExpr.map((e) => (e && uses(e) ? null : e));
            if (!c.atExpr.some((e) => e)) delete c.atExpr;
            sizes++;
          }
        }
    }
  });
  const names = gone.map((g) => g.name).join(", ");
  if (sizes) app.ui.toast(`${names} deleted - the ${sizes === 1 ? "size" : `${sizes} sizes`} that used ${gone.length > 1 ? "them" : "it"} ${sizes === 1 ? "keeps its value" : "keep their values"}`);
  else if (gone.length) app.ui.toast(`${names} deleted`);
  else if (moved.length) app.ui.toast(moved.length === 1 ? `${moved[0].was} is ${moved[0].name} now, everywhere it is used` : `${moved.length} variables renamed, everywhere they are used`);
  return null;
}

// -------------------------------------------------------------------- DXF

/**
 * The drawing units a DXF file gives in its header ($INSUNITS), in mm: 1 inches, 2 feet, 4 mm, 5 cm, 6 m. Any other
 * value, or none, is read as the drawing's numbers are (mm, as before).
 */
const DXF_UNITS: Record<number, { mm: number; name: string }> = { 1: { mm: 25.4, name: "inches" }, 2: { mm: 304.8, name: "feet" }, 4: { mm: 1, name: "mm" }, 5: { mm: 10, name: "cm" }, 6: { mm: 1000, name: "m" } };

/** What reading a DXF file left to say: the blocks placed in it that were not read, and the units it was drawn in. */
export interface DXFNotes {
  blocks: number;
  units: string | null;
}

/** Minimal ASCII DXF reader: LINE, CIRCLE, ARC, LWPOLYLINE, POLYLINE, SPLINE, ELLIPSE. */
export function parseDXF(text: string, notes?: DXFNotes): SketchEntity[] {
  const lines = text.split(/\r?\n/);
  const pairs: [number, string][] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([parseInt(lines[i].trim(), 10), lines[i + 1].trim()]);
  // A drawing in inches came in with its numbers as mm: 25.4 times too small.
  const unitsAt = pairs.findIndex((p) => p[0] === 9 && p[1] === "$INSUNITS");
  const units = unitsAt >= 0 && pairs[unitsAt + 1]?.[0] === 70 ? DXF_UNITS[Number(pairs[unitsAt + 1][1])] : undefined;
  const start = pairs.findIndex((p, i) => p[0] === 2 && p[1] === "ENTITIES" && pairs[i - 1]?.[1] === "SECTION");
  if (start < 0) return [];
  let blocks = 0;
  const out: SketchEntity[] = [];
  let i = start + 1;
  const num = (codes: [number, string][], c: number, d = 0) => Number(codes.find((x) => x[0] === c)?.[1] ?? d);
  while (i < pairs.length && !(pairs[i][0] === 0 && pairs[i][1] === "ENDSEC")) {
    if (pairs[i][0] !== 0) {
      i++;
      continue;
    }
    const type = pairs[i][1];
    const codes: [number, string][] = [];
    i++;
    while (i < pairs.length && pairs[i][0] !== 0) codes.push(pairs[i++]);
    // A block placed in the drawing: its curves are not read (they are in the file's BLOCKS), only counted, to say so.
    if (type === "INSERT") blocks++;
    // Circles, arcs and polylines are written in their own plane: seen from below (extrusion 0, 0, -1 - what
    // AutoCAD writes for one mirrored), their x runs the other way.
    const from = out.length;
    const below = ["CIRCLE", "ARC", "LWPOLYLINE", "POLYLINE"].includes(type) && num(codes, 230, 1) < 0;
    if (type === "LINE") out.push({ id: uid(), kind: "line", a: [num(codes, 10), num(codes, 20)], b: [num(codes, 11), num(codes, 21)] });
    else if (type === "CIRCLE") out.push({ id: uid(), kind: "circle", center: [num(codes, 10), num(codes, 20)], radius: num(codes, 40) });
    else if (type === "ARC") {
      const c: [number, number] = [num(codes, 10), num(codes, 20)];
      const r = num(codes, 40);
      const a0 = (num(codes, 50) * Math.PI) / 180;
      // Anticlockwise from the start angle to the end, by less than a whole turn however the angles are written
      // (10 to 400 is 30 degrees: it came in as the other 330); a whole turn (0 to 360, or the same angle twice) is a
      // circle (it came in as an arc whose ends met, nothing that could be built).
      let sweep = ((((num(codes, 51) - num(codes, 50)) % 360) + 360) % 360) * (Math.PI / 180);
      if (sweep < 1e-9) sweep = Math.PI * 2;
      const a1 = a0 + sweep;
      const at = (t: number): [number, number] => [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)];
      if (sweep >= Math.PI * 2 - 1e-9) out.push({ id: uid(), kind: "circle", center: c, radius: r });
      else out.push({ id: uid(), kind: "arc", a: at(a0), m: at((a0 + a1) / 2), b: at(a1) });
    } else if (type === "ELLIPSE") {
      const mx = num(codes, 11);
      const my = num(codes, 21);
      const rx = Math.hypot(mx, my);
      // A part of one: from its start to its end (on the ellipse, 0 at the end of its long axis, anticlockwise -
      // clockwise seen from below).
      const [s0, s1] = [num(codes, 41, 0), num(codes, 42, 2 * Math.PI)];
      let sweep = s1 - s0;
      // (Whole turns added in one go: with a damaged file's start of 1e17 they were added one at a time, and -1e17
      // plus 2 pi is -1e17 still, so it never ended.)
      if (sweep <= 0 && Number.isFinite(sweep)) sweep = (sweep % (2 * Math.PI)) + 2 * Math.PI;
      // Its ends a whole turn apart, or at the same place, as far as the file's figures go: the whole ellipse. A
      // figure is good to half a unit of its last decimal (6.283185 and 6.283185e+00 to 5e-7, 10.2832 to 5e-5); one
      // with no decimals (0, 4) is exact; a 0 is as good as the other figure (Java and Python write 0.0 beside
      // 6.248278722139388). Many programs write 6 decimals (0.000000 to 6.283185), some 4 or fewer, and a whole one
      // came in as a part that only nearly closed (a side of the solid approximated) or did not close at all
      // (nothing to build).
      const good = (c: number) => {
        const m = /^[+-]?\d*\.(\d*)(?:[eE]([+-]?\d+))?$/.exec(codes.find((x) => x[0] === c)?.[1] ?? "");
        return m ? 0.5 * 10 ** (Number(m[2] ?? 0) - m[1].length) : 0;
      };
      const [g0, g1] = [good(41), good(42)];
      const near = (s0 === 0 ? g1 : g0) + (s1 === 0 ? g0 : g1) + 1e-9;
      const whole = !(sweep > near && sweep < 2 * Math.PI - near);
      const part = whole ? {} : { a0: num(codes, 230, 1) < 0 ? -s1 : s0, sweep };
      out.push({ id: uid(), kind: "ellipse", center: [num(codes, 10), num(codes, 20)], rx, ry: rx * num(codes, 40, 1), rotation: Math.atan2(my, mx), ...part });
    } else if (type === "LWPOLYLINE") {
      // (Each vertex: its 10 and 20, and the bulge of the side from it to the next.)
      const pts: [number, number][] = [];
      const bulges: number[] = [];
      for (const [k, v] of codes) {
        if (k === 10) pts.push([Number(v), 0]), bulges.push(0);
        else if (k === 20 && pts.length) pts[pts.length - 1][1] = Number(v);
        else if (k === 42 && pts.length) bulges[bulges.length - 1] = Number(v);
      }
      out.push(...polylineOf(pts, bulges, (num(codes, 70) & 1) === 1));
    } else if (type === "SPLINE") {
      const fx = codes.filter((c) => c[0] === 11).map((c) => Number(c[1]));
      const fy = codes.filter((c) => c[0] === 21).map((c) => Number(c[1]));
      const cx = codes.filter((c) => c[0] === 10).map((c) => Number(c[1]));
      const cy = codes.filter((c) => c[0] === 20).map((c) => Number(c[1]));
      const closed = (num(codes, 70) & 1) === 1;
      if (fx.length >= 2) out.push({ id: uid(), kind: "spline", points: fx.map((x, k) => [x, fy[k]]), closed, mode: "fit" });
      else if (cx.length >= 2) {
        // Control points: the curve their degree, knots and weights make, as points on it (taken as a sketch's own
        // spline of control points, a quarter circle of 10 came in 0.8 off).
        const deg = num(codes, 71, 3);
        const knots = codes.filter((c) => c[0] === 40).map((c) => Number(c[1]));
        const weights = codes.filter((c) => c[0] === 41).map((c) => Number(c[1]));
        const on = splineCurve(cx.map((x, k) => [x, cy[k]]), deg, knots, weights);
        const size = on && Math.max(...on.map((q) => Math.max(Math.abs(q[0]), Math.abs(q[1]))), 1);
        const shut = on && Math.hypot(on[0][0] - on[on.length - 1][0], on[0][1] - on[on.length - 1][1]) <= 1e-9 * size!;
        if (on && (!closed || shut)) out.push({ id: uid(), kind: "spline", points: closed ? on.slice(0, -1) : on, closed, mode: "fit" });
        else out.push({ id: uid(), kind: "spline", points: cx.map((x, k) => [x, cy[k]]), closed, mode: "control" });
      }
    } else if (type === "POLYLINE") {
      const closed = (num(codes, 70) & 1) === 1;
      const pts: [number, number][] = [];
      const bulges: number[] = [];
      while (i < pairs.length && pairs[i][1] === "VERTEX") {
        i++;
        const v: [number, string][] = [];
        while (i < pairs.length && pairs[i][0] !== 0) v.push(pairs[i++]);
        pts.push([num(v, 10), num(v, 20)]);
        bulges.push(num(v, 42));
      }
      out.push(...polylineOf(pts, bulges, closed));
    }
    if (below) for (let k = from; k < out.length; k++) out[k] = mirrorX(out[k]);
    // (On the layer export puts construction curves on: construction again.)
    if (codes.some((c) => c[0] === 8 && c[1].toUpperCase() === "CONSTRUCTION")) for (let k = from; k < out.length; k++) out[k] = { ...out[k], construction: true };
  }
  if (notes) Object.assign(notes, { blocks, units: units && units.mm !== 1 ? units.name : null });
  if (units && units.mm !== 1) for (let k = 0; k < out.length; k++) out[k] = scaled(out[k], units.mm);
  // Only curves that make sense: real numbers, some size (a damaged file
  // mustn't put NaN or a dot into the sketch).
  const kept = out.filter(usableCurve);
  // Every one on a layer called Construction (another program's drawing, all on a layer it named so): plain curves
  // after all - a sketch of nothing but construction builds nothing. Beside plain ones (this app's own export read
  // back), construction they stay.
  if (kept.every((e) => e.construction)) for (const e of kept) delete e.construction;
  return kept;
}

/** A curve read from a DXF file, its sizes times k (the file's units to mm). */
function scaled(e: SketchEntity, k: number): SketchEntity {
  const p = (q: [number, number]): [number, number] => [q[0] * k, q[1] * k];
  if (e.kind === "line") return { ...e, a: p(e.a), b: p(e.b) };
  if (e.kind === "arc") return { ...e, a: p(e.a), m: p(e.m), b: p(e.b) };
  if (e.kind === "circle") return { ...e, center: p(e.center), radius: e.radius * k };
  if (e.kind === "ellipse") return { ...e, center: p(e.center), rx: e.rx * k, ry: e.ry * k };
  if (e.kind === "spline") return { ...e, points: e.points.map(p), ...(e.ends ? { ends: [e.ends[0] && p(e.ends[0]), e.ends[1] && p(e.ends[1])] } : {}) };
  if (e.kind === "polyline") return { ...e, points: e.points.map(p) };
  return e;
}

/**
 * A polyline as drawn: one polyline where every side is straight; where sides bulge (a rounded corner, a slot's
 * end - the bulge is the tangent of a quarter of the arc's angle, + anticlockwise), its lines and arcs.
 */
function polylineOf(pts: [number, number][], bulges: number[], closed: boolean): SketchEntity[] {
  if (pts.length < 2) return [];
  if (!bulges.some((b) => Number.isFinite(b) && Math.abs(b) > 1e-9)) return [{ id: uid(), kind: "polyline", points: pts, closed }];
  const out: SketchEntity[] = [];
  const sides = closed ? pts.length : pts.length - 1;
  for (let k = 0; k < sides; k++) {
    const a = pts[k];
    const b = pts[(k + 1) % pts.length];
    const g = bulges[k] ?? 0;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    if (!(Math.abs(g) > 1e-9) || !Number.isFinite(g)) {
      out.push({ id: uid(), kind: "line", a, b });
      continue;
    }
    // The arc's middle: off the side's middle by its sagitta, to the right going round anticlockwise.
    const s = g / 2;
    out.push({ id: uid(), kind: "arc", a, m: [(a[0] + b[0]) / 2 + s * dy, (a[1] + b[1]) / 2 - s * dx], b });
  }
  return out;
}

/**
 * Points along a spline given by control points, its degree, knots and weights (a NURBS, as DXF writes it), sixteen
 * to each stretch between knots, ends included. Null where the figures do not make one.
 */
function splineCurve(pts: [number, number][], deg: number, knots: number[], weights: number[]): [number, number][] | null {
  const n = pts.length;
  const p = deg;
  if (!Number.isInteger(p) || p < 1 || p >= n || knots.length !== n + p + 1 || !knots.every(Number.isFinite)) return null;
  for (let k = 1; k < knots.length; k++) if (knots[k] < knots[k - 1]) return null;
  const w = weights.length === n ? weights : pts.map(() => 1);
  if (!w.every((x) => Number.isFinite(x) && x > 0)) return null;
  const spans: number[] = [];
  for (let s = p; s < n; s++) if (knots[s + 1] > knots[s]) spans.push(s);
  if (!spans.length) return null;
  // De Boor, in homogeneous coordinates (weight times point, and the weight).
  const at = (s: number, t: number): [number, number] => {
    const d = Array.from({ length: p + 1 }, (_, j) => {
      const q = pts[j + s - p];
      const v = w[j + s - p];
      return [q[0] * v, q[1] * v, v];
    });
    for (let r = 1; r <= p; r++)
      for (let j = p; j >= r; j--) {
        const a = (t - knots[j + s - p]) / (knots[j + 1 + s - r] - knots[j + s - p]);
        d[j] = [0, 1, 2].map((c) => (1 - a) * d[j - 1][c] + a * d[j][c]);
      }
    return [d[p][0] / d[p][2], d[p][1] / d[p][2]];
  };
  const out: [number, number][] = [];
  for (const s of spans) for (let k = 0; k < 16; k++) out.push(at(s, knots[s] + ((knots[s + 1] - knots[s]) * k) / 16));
  const last = spans[spans.length - 1];
  out.push(at(last, knots[last + 1]));
  return out.every((q) => Number.isFinite(q[0]) && Number.isFinite(q[1])) ? out : null;
}

/** A curve with its x the other way (seen from below). */
function mirrorX(e: SketchEntity): SketchEntity {
  const X = (p: [number, number]): [number, number] => [-p[0], p[1]];
  switch (e.kind) {
    case "line":
      return { ...e, a: X(e.a), b: X(e.b) };
    case "arc":
      return { ...e, a: X(e.a), m: X(e.m), b: X(e.b) };
    case "circle":
      return { ...e, center: X(e.center) };
    case "polyline":
      return { ...e, points: e.points.map(X) };
    default:
      return e;
  }
}

function usableCurve(e: SketchEntity): boolean {
  let finite = true;
  JSON.stringify(e, (_k, v) => {
    if (typeof v === "number" && !Number.isFinite(v)) finite = false;
    return v;
  });
  if (!finite) return false;
  switch (e.kind) {
    case "line":
      return Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) > 1e-9;
    case "circle":
      return e.radius > 1e-9;
    case "arc":
      return Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) > 1e-9 || Math.hypot(e.m[0] - e.a[0], e.m[1] - e.a[1]) > 1e-9;
    case "ellipse":
      return e.rx > 1e-9 && e.ry > 1e-9;
    case "spline":
    case "polyline":
      return e.points.length >= 2;
    default:
      return true;
  }
}

// -------------------------------------------------------------------- OBJ

/** OBJ (triangles/polygons) → binary STL, so the kernel can import it. */
export function objToStl(text: string): Uint8Array {
  const v: number[][] = [];
  const tris: number[][] = [];
  let skipped = 0;
  // (Past the most a mesh may have, triangles are only counted: a file of millions was made into a list and an STL
  // first, some 600 MB for three million, before it was refused for its size.)
  let over = 0;
  // (A line ended by a backslash goes on on the next, as the format allows: a face so written lost its last points.)
  for (const line of text.replace(/\\[ \t]*\r?\n/g, " ").split(/\r?\n/)) {
    const p = line.trim().split(/\s+/);
    if (p[0] === "v") v.push([Number(p[1]), Number(p[2]), Number(p[3])]);
    else if (p[0] === "f") {
      // Points by number (from 1), or counted back from the last one (-1).
      const idx = p.slice(1).map((s) => {
        const n = parseInt(s.split("/")[0], 10);
        return n < 0 ? v.length + n : n - 1;
      });
      // A face pointing at points that aren't there (or with broken numbers): skipped.
      const ok = (k: number) => Number.isInteger(k) && k >= 0 && k < v.length && v[k].every(Number.isFinite);
      if (idx.length < 3 || !idx.every(ok)) {
        skipped++;
        continue;
      }
      for (let k = 1; k + 1 < idx.length; k++) (tris.length < MESH_MAX ? tris.push([idx[0], idx[k], idx[k + 1]]) : over++);
    }
  }
  if (over) throw new Error(`it has ${many(tris.length + over)} triangles, more than can be brought in (up to ${many(MESH_MAX)}). Thin it out in a mesh program first.`);
  if (!tris.length) throw new Error(skipped ? "The OBJ file's faces use points that are missing or broken (a damaged file?)" : "No faces in the OBJ file");
  const buf = new ArrayBuffer(84 + tris.length * 50);
  const dv = new DataView(buf);
  dv.setUint32(80, tris.length, true);
  let o = 84;
  for (const t of tris) {
    o += 12; // normal left as zero; readers recompute it
    for (const k of t) {
      for (let c = 0; c < 3; c++) dv.setFloat32(o + c * 4, v[k][c], true);
      o += 12;
    }
    o += 2;
  }
  return new Uint8Array(buf);
}

/**
 * Another CAD file (XT, .sldprt/.sldasm, .ipt/.iam, .3dm, a .zip of an assembly and its parts): its bodies exact,
 * each an import step where its assembly or block puts it, in its colour, named by its components; meshes as mesh
 * steps. One group in History and one folder, named after the file. False: nothing came in that way (a .3dm then
 * goes on to its meshes; a .zip of other files is refused in words).
 */
async function insertCad(app: AppContext, file: File, ext: string): Promise<boolean> {
  app.ui.setStatus(`Reading ${file.name}…`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  let got: CadGot & { refused?: string };
  try {
    got = await app.kernel.query<CadGot & { refused?: string }>([], "cad", { bytes, name: file.name });
  } finally {
    app.ui.setStatus(null);
  }
  if (got.refused) throw new Error(got.refused);
  return placeCad(app, file, ext, got);
}

/** What a CAD or building file gave: exact bodies and meshes, each with its name and colour. */
interface CadGot {
  bodies: { brep: string; solid: boolean; path?: string; colour?: string }[];
  /** `form`: the shape of a family's form of that id; `whole`: a family type's whole shape. */
  meshes: { name: string; colour?: string; triangles: Float32Array; form?: number; whole?: boolean }[];
  notes: string[];
  counts: Record<string, number>;
  forms?: RvtForm[];
  /** The file opened (of a .zip: the one of them). */
  main?: string | null;
}

/** The bodies and meshes read from a file put in the project, and what came in said (see insertCad). */
async function placeCad(app: AppContext, file: File, ext: string, got: CadGot): Promise<boolean> {
  const [{ tr }, { stlOfTriangles }] = await Promise.all([import("../i18n"), import("./moreFormats")]);
  const title = file.name.replace(/\.[^.]+$/, "");
  // (What the reader says in detail - its own words, in English - goes to the console; the page says it in short.)
  if (got.notes.length) console.info(`${file.name}:`, got.notes);
  // (A .3dm with no solid to make exact - meshes only, or nothing it can read: read as before, mesh by mesh, with its
  // layers.)
  if (ext === "3dm" && !got.bodies.length) return false;
  // A family's forms (.rfa) as steps of ours; the shapes the file keeps of them only where they can't be.
  let forms: MadeForms | undefined;
  if (got.forms?.length) {
    app.ui.setStatus(`Building the steps of ${file.name}…`);
    try {
      const { makeRvtForms } = await import("./rvtForms");
      forms = await makeRvtForms(got.forms, (t) => app.store.newIdentity(t as Feature["type"]).id, async (steps) => (await app.kernel.health(steps)).map((b) => ({ id: b.id, volume: b.volume, box: b.box.flat() })), tr);
    } finally {
      app.ui.setStatus(null);
    }
    if (forms.left.length) console.info(`${file.name}:`, forms.left.map((l) => `${l.form.kind} ${l.form.id}: ${l.why}`));
    const lost = forms.left.filter((l) => !l.void);
    const kept = got.meshes.filter((m) => m.form !== undefined && lost.some((l) => l.form.id === m.form));
    const whole = got.meshes.find((m) => m.whole);
    // (A solid neither made nor kept by itself: the type's whole shape instead of a family with a part missing.)
    if (whole && lost.some((l) => !kept.some((m) => m.form === l.form.id))) {
      forms = { ...forms, steps: [], bodies: new Map(), hidden: [], left: [], cut: 0, unsaid: 0 };
      got = { ...got, meshes: [...got.meshes.filter((m) => m.form === undefined && !m.whole), whole] };
    } else {
      got = { ...got, meshes: [...got.meshes.filter((m) => m.form === undefined && !m.whole), ...kept] };
      forms.left = forms.left.filter((l) => l.void || !kept.some((m) => m.form === l.form.id));
    }
  } else if (got.meshes.some((m) => m.whole)) {
    // (No forms: a type's whole shape, the first one's - the others are the family at other sizes.)
    const first = got.meshes.find((m) => m.whole);
    got = { ...got, meshes: got.meshes.filter((m) => !m.whole || m === first) };
  }
  if (!got.bodies.length && !got.meshes.length && !forms?.steps.length) {
    app.ui.toast(`Could not insert ${file.name}: ${tr(got.forms?.length ? "its forms couldn't be built again from their sketches, and it keeps no shape of them" : cadRefusal(got.notes))}`, "error");
    return true;
  }
  const tris = got.meshes.reduce((n, m) => n + m.triangles.length / 9, 0);
  const inner = ext === "zip" ? (got.main?.split(".").pop() ?? "").toLowerCase() : ext;
  const building = ["rvt", "rfa", "rte", "rft", "ifc"].includes(inner);
  if (tris > MESH_MAX) {
    app.ui.toast(`Could not insert ${file.name}: it has ${many(tris)} triangles, more than can be brought in (up to ${many(MESH_MAX)}).`, "error");
    return true;
  }
  const count = new Map<string, number>();
  const baseOf = (b: { path?: string }) => b.path || title;
  for (const b of got.bodies) count.set(baseOf(b), (count.get(baseOf(b)) ?? 0) + 1);
  const seen = new Map<string, number>();
  const named = (base: string) => {
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return (count.get(base) ?? 1) > 1 ? `${base} ${n}` : base;
  };
  const steps: Feature[] = got.bodies.map((b): Feature => {
    const name = named(baseOf(b));
    return { ...app.store.newIdentity("import", name), name, type: "import" as const, format: "brep" as const, fileName: `${name} (${file.name})`, data: toBase64(new TextEncoder().encode(b.brep)), apart: true } as Feature;
  });
  const colours: Record<string, string> = {};
  got.bodies.forEach((b, i) => b.colour && (colours[steps[i].id] = b.colour));
  for (const m of got.meshes) {
    const flat = Array.from({ length: m.triangles.length / 9 }, (_, t) => [0, 1, 2].map((v) => [m.triangles[t * 9 + v * 3], m.triangles[t * 9 + v * 3 + 1], m.triangles[t * 9 + v * 3 + 2]] as [number, number, number]) as [[number, number, number], [number, number, number], [number, number, number]]);
    // (Its flat faces made whole and its round parts round. An element of a building stays one body, whatever pieces it
    // has: read as a mesh only, one of two pieces - a fascia round a slab's two edges - was a body of no volume.)
    const step = { ...app.store.newIdentity("import", m.name), name: m.name, type: "import" as const, format: "stl" as const, fileName: m.name, data: toBase64(stlOfTriangles(flat)), ...(building && inner !== "ifc" ? {} : { apart: true }), round: true } as Feature;
    steps.push(step);
    if (m.colour) colours[step.id] = m.colour;
  }
  if (forms) {
    steps.push(...forms.steps);
    for (const f of got.forms ?? []) for (const id of forms.bodies.get(f.id) ?? []) if (f.colour) colours[id] = f.colour;
  }
  const made = new Set(forms?.steps.map((s) => s.id));
  const bodies = new Set([...(forms?.bodies.values() ?? [])].flat().map((id) => id.split(":")[0]));
  const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  app.store.commit((d) => {
    d.features.push(...steps);
    for (const s of steps) if (!made.has(s.id) || bodies.has(s.id)) d.names = { ...d.names, [s.id]: s.name };
    if (forms?.hidden.length) d.hidden = [...new Set([...d.hidden, ...forms.hidden])];
    if (Object.keys(colours).length) d.colors = { ...d.colors, ...colours };
    if (steps.length < 2) return;
    const ids = steps.map((s) => s.id);
    d.historyGroups = [...(d.historyGroups ?? []), { id: `hgroup-${stamp}`, name: title, steps: ids }];
    // (Of a family's steps, those that are bodies.)
    const shown = (s: Feature) => !made.has(s.id) || bodies.has(s.id);
    // (A building's elements: a folder per level, `title: level`; else one folder.)
    const level = (s: Feature) => (building ? (/^(.+?) \/ /.exec(s.name)?.[1] ?? "") : "");
    const levels = [...new Set(steps.map(level))];
    if (levels.length > 1 || (levels.length === 1 && levels[0])) {
      d.folders = [...(d.folders ?? []), ...levels.map((l, k) => { const items = steps.filter((s) => shown(s) && level(s) === l).map((s) => s.id); return { id: `folder-${stamp}-${k}`, name: l ? `${title}: ${l}` : title, items: [...items], fresh: items }; })];
    } else {
      const items = steps.filter(shown).map((s) => s.id);
      d.folders = [...(d.folders ?? []), { id: `folder-${stamp}`, name: title, items: [...items], fresh: items }];
    }
  });
  const c = got.counts;
  const parts = building ? [...(forms?.bodies.size ? [tr("family forms built as steps: {0}").replace("{0}", String(forms.bodies.size))] : []), ...(got.meshes.length || !forms?.bodies.size ? [tr("building elements: {0}").replace("{0}", String(got.meshes.length))] : [])] : [tr("bodies exact: {0}").replace("{0}", String(got.bodies.length))];
  if (got.meshes.length && !building) parts.push(tr("meshes: {0}").replace("{0}", String(got.meshes.length)));
  if (forms?.cut) parts.push(tr("voids cut: {0}").replace("{0}", String(forms.cut)));
  if (forms?.left.length) parts.push(tr("forms that could not be built, left out: {0}").replace("{0}", String(forms.left.length)));
  if (building && c.levels) parts.push(tr("levels: {0}").replace("{0}", String(c.levels)));
  if (c["built from their parameters"]) parts.push(tr("elements built from their dimensions: {0}").replace("{0}", String(c["built from their parameters"])));
  // (Doors', windows' and openings' cuts in walls built from their dimensions; why one is not cut is in the console.)
  if (c["repeated up the storeys"]) parts.push(tr("repeated on other storeys: {0}").replace("{0}", String(c["repeated up the storeys"])));
  if (c["linked files placed"]) parts.push(tr("linked files put in place: {0}").replace("{0}", String(c["linked files placed"])));
  if (c["openings cut"]) parts.push(tr("openings cut in walls: {0}").replace("{0}", String(c["openings cut"])));
  const uncut = got.notes.filter((n) => /^(?:.+\.rvt: )?(insert|opening) \d+ in wall \d+: /i.test(n)).length;
  if (uncut) parts.push(tr("openings that could not be cut: {0}").replace("{0}", String(uncut)));
  if (c["only a box known (left out)"]) parts.push(tr("known only by a box, left out: {0}").replace("{0}", String(c["only a box known (left out)"])));
  if (c["view-specific (annotations)"]) parts.push(tr("annotations of views, left out: {0}").replace("{0}", String(c["view-specific (annotations)"])));
  if (c.placed) parts.push(tr("components placed: {0}").replace("{0}", String(c.placed)));
  if (c["block instances"]) parts.push(tr("block insertions put in place: {0}").replace("{0}", String(c["block instances"])));
  if (c.hidden) parts.push(tr("hidden, left out: {0}").replace("{0}", String(c.hidden)));
  if (c.suppressed) parts.push(tr("suppressed, left out: {0}").replace("{0}", String(c.suppressed)));
  if (c.curves) parts.push(tr("curves, points or texts left out: {0}").replace("{0}", String(c.curves)));
  const linked = got.notes.filter((n) => n.startsWith("links to other .rvt files: ")).map((n) => n.slice(27));
  if (linked.length) parts.push(tr("it links other .rvt files, left out: {0} - put them in a .zip with it and insert that").replace("{0}", linked.join(", ")));
  app.ui.toast(`${file.name}: ${parts.join(", ")}`);
  if (forms?.unsaid && forms.bodies.size) app.ui.toast(`${file.name}: ${tr("the file doesn't say of every form whether it is a solid or a void - those came in as solids: {0}").replace("{0}", String(forms.unsaid))}`);
  const open = got.bodies.filter((b) => !b.solid).length;
  if (open) app.ui.toast(`${file.name}: bodies not closed: ${open} - they come in as surfaces`);
  const missing = got.notes.filter((n) => n.startsWith("not in the .zip: ")).map((n) => n.slice(17));
  if (missing.length) app.ui.toast(`${file.name}: ${tr("parts not in the .zip, left out: {0}").replace("{0}", missing.join(", "))}`);
  if (got.notes.some((n) => n.startsWith("an assembly's parts are files of their own"))) app.ui.toast(tr("an assembly's parts are files of their own: put the assembly and its parts in a .zip and insert that"));
  if (got.notes.some((n) => / faces could not be made exact - its render mesh comes in$| its faces could not be made$/.test(n))) app.ui.toast(`${file.name}: ${tr("some surfaces could not be made exact: their render meshes came in instead")}`);
  const stretched = got.notes.find((n) => n.startsWith("placed stretched more one way than another, left out: "));
  if (stretched) app.ui.toast(`${file.name}: ${tr("bodies placed stretched more one way than another, left out: {0}").replace("{0}", stretched.split(": ").pop()!)}`);
  if (got.notes.some((n) => /nest too deep/.test(n))) app.ui.toast(`${file.name}: ${tr("nested too deep: the deepest levels are left out")}`);
  return true;
}

/** Why another CAD file gave nothing, in short (from the reader's first words). */
export function cadRefusal(notes: string[]): string {
  const n = notes.find((x) => !x.startsWith("not in the .zip: ")) ?? notes[0] ?? "";
  if (n.startsWith("not XT data that can be read")) return /neither the base schema nor embedded/.test(n) ? "it is XT data from before version 13 (about 2000), which this reader doesn't know" : "it isn't XT data that can be read - it may be damaged";
  if (n.startsWith("not a .zip that can be read")) return "it isn't a .zip that can be read";
  if (n.startsWith("no file in the .zip this reader takes")) return "there is no XT, .sldprt/.sldasm, .ipt/.iam, .3dm or .rvt file in the .zip";
  if (n.startsWith("not an assembly that can be read") || n.startsWith("its components could not be read") || n.startsWith("the assembly lists no components")) return "its assembly couldn't be read - it may be damaged, or of a newer kind than this reader knows";
  if (n.startsWith("an assembly's parts are files of their own")) return "an assembly's parts are files of their own: put the assembly and its parts in a .zip and insert that";
  if (n.startsWith("not a .3dm file that can be read")) return "it isn't a .3dm file that can be read";
  if (n.startsWith("not an .rvt/.rfa file that can be read")) return "it isn't an .rvt/.rfa file that can be read - it may be damaged, or of a newer kind than this reader knows";
  if (n.startsWith("no element with a shape")) return "it has no building element whose shape the file keeps or that can be built from its parameters";
  if (n.startsWith("not in the .zip: ")) return "its parts are not in the .zip";
  if (n.startsWith("no Parasolid data found inside it")) return "no Parasolid data found inside it (it may keep its bodies packed in a way this reader doesn't know)";
  return notes.length ? "its contents couldn't be read - it may be damaged, or of a newer kind than this reader knows" : "nothing in it to make a body of";
}

/**
 * An .f3d file's bodies (the exact solids, made by the engine from the file's B-rep), each as BRep text - named
 * after the file, numbered. What could not be made exactly, and bodies left out as hidden, are told.
 */
export type F3dPaint = { colour?: string; faceColours?: { center: [number, number, number]; normal: [number, number, number]; area: number; colour: string }[] };
async function f3dShapes(app: AppContext, file: File): Promise<{ shapes: ({ name: string; brep: Uint8Array; hidden?: boolean } & F3dPaint)[]; made: MadeSketches; rebuilt?: MadeSteps; why?: string; paint?: Record<string, F3dPaint> }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const got = await app.kernel.query<{ bodies: ({ brep: string; solid: boolean; design?: string; path?: string; volume: number; box: number[]; hidden?: boolean } & F3dPaint)[]; notes: string[]; hidden: number; hiddenIn?: number; missing: number; refused?: string; sketches?: F3dSketchJson[]; parameters?: Parameters<typeof makeF3dSketches>[1]; steps?: F3dStepJson[]; atHome?: boolean }>([], "f3d", { bytes });
  if (got.refused) throw new Error(got.refused);
  // (Hidden in the file: brought in hidden, where they stand - the eye in Items shows them.)
  if (got.hiddenIn) app.ui.toast(`${file.name}: bodies hidden in the file came in hidden: ${got.hiddenIn} (the eye in the browser shows them)`);
  if (got.missing) app.ui.toast(`${file.name}: components from other designs, not in the file, left out: ${got.missing}`);
  const title = file.name.replace(/\.f3[dz]$/i, "");
  const open = got.bodies.filter((b) => !b.solid).length;
  if (open) app.ui.toast(`${file.name}: bodies not closed: ${open} - they come in as surfaces`);
  if (got.notes.some((n) => /filled across|no approximation/.test(n))) app.ui.toast(`${file.name}: some faces could not be read exactly - they are filled across their edges`);
  // (Named after the file - in a package after its design - numbered when there are more.)
  const count = new Map<string, number>();
  // (A body of a component: by its components' names and its own.)
  const baseOf = (b: { design?: string; path?: string }) => b.path || b.design || title;
  for (const b of got.bodies) count.set(baseOf(b), (count.get(baseOf(b)) ?? 0) + 1);
  const seen = new Map<string, number>();
  const shapes = got.bodies.map((b) => {
    const base = baseOf(b);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { name: (count.get(base) ?? 1) > 1 ? `${base} ${n}` : base, brep: new TextEncoder().encode(b.brep), hidden: !!b.hidden, colour: b.colour, faceColours: b.faceColours };
  });
  const made = makeF3dSketches(got.sketches ?? [], got.parameters);
  await withF3dTexts(made);
  // Its timeline as our steps - one design, its components (if any) each once and where they were made: if we have
  // each step the same, and they build its bodies as it has them.
  let rebuilt: MadeSteps | undefined;
  let why: string | undefined;
  let paint: Record<string, F3dPaint> | undefined;
  const single = !got.missing && got.bodies.every((b) => !b.design) && (got.atHome ?? got.bodies.every((b) => !b.path && (got.sketches ?? []).every((k) => !k.path)));
  if (single && got.steps?.length && got.bodies.every((b) => b.solid)) {
    const facesAt: FacesAt = (features, spots) => app.kernel.query<(FaceRef | null)[]>(features, "facesAt", { spots });
    const edgesAt: EdgesAt = (features, spots) => app.kernel.query<EdgeRef[][]>(features, "edgesAt", { spots });
    const r = await tryF3dSteps(
      (guess) => makeF3dSteps(made.sketches, got.steps!, got.parameters, (t) => app.store.newIdentity(t as Feature["type"]).id, facesAt, { edgesAt, guess }),
      async (steps) => {
        app.ui.setStatus(`Building the steps of ${file.name}…`);
        return (await app.kernel.health(steps).catch(() => [])).map((b) => ({ id: b.id, volume: b.volume, box: b.box.flat() }));
      },
      got.bodies,
    );
    if ("made" in r) {
      rebuilt = r.made;
      // (Its bodies' colours as the file shows them: each body built here given that of the file's body it is.)
      paint = rebuiltPaint(r.built, got.bodies);
    } else why = r.refused ? `a step we have nothing the same of: ${r.refused}` : "built by our steps, its bodies did not come out as the file has them";
  }
  return { shapes, made, rebuilt, why, paint };
}

/**
 * The file's bodies' paint for bodies built by its steps: each built body given that of the file's body whose box
 * is nearest its own (they are the same bodies - see sameBodies), its painted faces then on the built body.
 */
export function rebuiltPaint(built: { id: string; box: number[] }[], file: ({ box: number[] } & F3dPaint)[]): Record<string, F3dPaint> {
  const out: Record<string, F3dPaint> = {};
  const taken = new Set<number>();
  for (const b of built) {
    let best = -1, d = Infinity;
    file.forEach((f, i) => {
      if (taken.has(i)) return;
      const e = f.box.reduce((s, v, k) => s + Math.abs(v - b.box[k]), 0);
      if (e < d) (d = e), (best = i);
    });
    if (best < 0) continue;
    taken.add(best);
    const f = file[best];
    if (f.colour || f.faceColours?.length) out[b.id] = { ...(f.colour ? { colour: f.colour } : {}), ...(f.faceColours?.length ? { faceColours: f.faceColours } : {}) };
  }
  return out;
}

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}


/**
 * A model brought into the project list (File → Open → Import model) as a project of its own, the one open left as
 * it is: the file read into a new, empty document (as Insert file reads it into this one). Null: nothing came in.
 * After the Inpw Pro fork's (1npw/supergeometry.app) import into the project library.
 */
export async function importAsProject(app: AppContext, chosen?: File): Promise<ProjectDoc | null> {
  const file = chosen ?? (await pickFile(`${PICK},.super,.tessel,.json`));
  if (!file) return null;
  const name = file.name.replace(/\.super\.json$/i, "").replace(/\.[^.]+$/, "");
  const ext = /\.super\.json$/i.test(file.name) ? "super" : file.name.split(".").pop()?.toLowerCase();
  if (ext === "super" || ext === "tessel") return { ...parseProject(await file.text()), name };
  const doc = emptyDoc();
  doc.name = name;
  // (A store of its own, the open project's untouched: what Insert file needs of one.)
  const store = {
    doc,
    get features() {
      return doc.features;
    },
    newIdentity: (type: Feature["type"], label?: string) => ({ id: newId(type), name: label || name }),
    add: (f: Feature) => void doc.features.push(f),
    commit: (fn: (d: ProjectDoc) => void) => fn(doc),
  };
  let failed = false;
  // (The app's own UI, its toasts of what was inserted into the open project left out - errors still said.)
  const ui = Object.create(app.ui) as AppContext["ui"];
  ui.toast = ((t: string, kind?: "error") => ((failed ||= kind === "error"), kind === "error" ? app.ui.toast(t, kind) : undefined)) as AppContext["ui"]["toast"];
  // (The engine too: an .f3d file's bodies are made by it.)
  await insertFile({ store, ui, kernel: app.kernel } as unknown as AppContext, file);
  // (A drawing file leaves no steps: its drawing is what came in.)
  return !failed && (doc.features.length || doc.draft2d?.ents.length) ? doc : null;
}

/**
 * A KiCad board (io/kicad.ts) as steps: its outline and holes drawn on the ground and pushed up the board's
 * thickness, and each footprint's courtyard a block on its side of the board (a body each, to hide or take away).
 */
export async function kicadSteps(app: Pick<AppContext, "store">, name: string, text: string): Promise<{ features: Feature[]; said: string; board: import("./kicad").Board; boardStep: string; blocks: { sketch: string; extrude: string; entity: string; part: import("./kicad").Board["parts"][number] }[] }> {
  const [{ readKicad, boardEntities }, { arrangement, materialRegions, regionRef }, { tr }] = await Promise.all([import("./kicad"), import("../sketch/regions"), import("../i18n")]);
  const b = readKicad(text);
  const entities = boardEntities(b);
  const regions = materialRegions(arrangement(entities)).map(regionRef);
  if (!regions.length) throw new Error("the board outline does not close");
  const sk = app.store.newIdentity("sketch", name);
  const ex = app.store.newIdentity("extrude", tr("Board"));
  const features: Feature[] = [
    { ...sk, type: "sketch", plane: GROUND, entities } as Feature,
    { ...ex, type: "extrude", source: { kind: "profile", sketch: sk.id, regions }, distance: b.thickness, mode: "new" } as Feature,
  ];
  const blocks: { sketch: string; extrude: string; entity: string; part: import("./kicad").Board["parts"][number] }[] = [];
  for (const side of ["top", "bottom"] as const) {
    const parts = b.parts.filter((p) => p.side === side);
    if (!parts.length) continue;
    const z = side === "top" ? b.thickness : 0;
    const psk = app.store.newIdentity("sketch", tr(side === "top" ? "Parts on top" : "Parts underneath"));
    const pents: SketchEntity[] = parts.map((p, i) => ({ id: `${psk.id}-p${i}`, kind: "rect", center: [(p.lo[0] + p.hi[0]) / 2, (p.lo[1] + p.hi[1]) / 2], w: p.hi[0] - p.lo[0], h: p.hi[1] - p.lo[1], rotation: 0 }));
    const pex = app.store.newIdentity("extrude", tr(side === "top" ? "Parts on top" : "Parts underneath"));
    parts.forEach((part, i) => blocks.push({ sketch: psk.id, extrude: pex.id, entity: pents[i].id, part }));
    features.push(
      { ...psk, type: "sketch", plane: { ...GROUND, origin: [0, 0, z] }, entities: pents } as Feature,
      { ...pex, type: "extrude", source: { kind: "profile", sketch: psk.id, regions: materialRegions(arrangement(pents)).map(regionRef) }, distance: side === "top" ? 2 : -2, mode: "new", separate: true } as Feature,
    );
  }
  const said = tr("Board {0} mm thick, {1} holes, {2} parts as blocks").replace("{0}", String(b.thickness)).replace("{1}", String(b.holes.length)).replace("{2}", String(b.parts.length)) + (b.notes.length ? ` (${b.notes.map((n) => tr(n)).join("; ")})` : "");
  return { features, said, board: b, boardStep: ex.id, blocks };
}

/** Several files picked at once (none: an empty list). */
export function pickFiles(accept: string): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = acceptFor(accept);
    input.onchange = () => resolve([...(input.files ?? [])]);
    input.click();
  });
}

/** Until the engine has built what was just put in (or a while has gone by). */
async function built(app: AppContext, most = 30000): Promise<void> {
  const k = app.kernel as unknown as { pending?: Map<number, unknown>; regenRunning?: boolean };
  const t0 = performance.now();
  let quiet = 0;
  while (performance.now() - t0 < most && quiet < 3) {
    await new Promise((r) => setTimeout(r, 60));
    quiet = k.pending?.size || k.regenRunning ? 0 : quiet + 1;
  }
}

/**
 * After a KiCad board is in: its parts' 3D models from KiCad's library (.wrl or .step files picked, matched to the
 * footprints by file name) in place of their blocks, and its Gerber layers (copper and silkscreen) painted on its
 * top and underside as decals. Asked until the person is done.
 */
async function boardExtras(app: AppContext, k: Awaited<ReturnType<typeof kicadSteps>>): Promise<void> {
  const { tr } = await import("../i18n");
  let modelsDone = false;
  let gerberDone = false;
  for (;;) {
    const wanting = k.blocks.filter((x) => x.part.model).length;
    const options = [
      ...(wanting && !modelsDone ? [{ id: "models", label: tr("3D models of the parts ({0})…").replace("{0}", String(wanting)) }] : []),
      ...(!gerberDone ? [{ id: "gerber", label: tr("Gerber layers (copper, silkscreen)…") }] : []),
      { id: "done", label: tr("Done") },
    ];
    if (options.length === 1) return;
    const pick = await app.ui.ask(tr("Board inserted"), tr("Bring in more of it? The parts' 3D models are in KiCad's library (.wrl or .step files); the Gerber files are what was sent to make the board."), options);
    if (pick === "models") {
      const files = await pickFiles(".wrl,.step,.stp");
      if (files.length) {
        const n = await boardModels(app, k, files);
        modelsDone = n > 0;
      }
    } else if (pick === "gerber") {
      const files = await pickFiles(".gbr,.gtl,.gbl,.gto,.gbo,.gts,.gbs,.gtp,.gbp,.gm1,.gko,.pho,.ger,.art");
      if (files.length) gerberDone = await boardGerbers(app, k, files);
    } else return;
  }
}

/** The models picked put on their footprints; their blocks taken away. How many were put in. */
async function boardModels(app: AppContext, k: Awaited<ReturnType<typeof kicadSteps>>, files: File[]): Promise<number> {
  const [{ modelKey, modelMatrix, axisAngle }, { readVrml }, { stlOfTriangles }, { tr }] = await Promise.all([import("./kicad"), import("./vrml"), import("./moreFormats"), import("../i18n")]);
  const byKey = new Map<string, File>();
  // (A .step beats a .wrl of the same name: it is the exact one.)
  for (const f of files) {
    const key = modelKey(f.name);
    if (!byKey.has(key) || /\.(step|stp)$/i.test(f.name)) byKey.set(key, f);
  }
  const steps: Feature[] = [];
  const done: typeof k.blocks = [];
  const missing = new Set<string>();
  for (const bl of k.blocks) {
    const m = bl.part.model;
    if (!m) continue;
    const file = byKey.get(modelKey(m.path));
    if (!file) {
      missing.add(m.path.split(/[\\/]/).pop()!);
      continue;
    }
    const M = modelMatrix(m, k.board.thickness);
    if (/\.wrl$/i.test(file.name)) {
      // KiCad's VRML models are drawn in tenths of an inch.
      const shapes = readVrml(await file.text());
      const tris: number[][][] = [];
      for (const sh of shapes)
        for (let i = 0; i + 8 < sh.triangles.length; i += 9) {
          const t: number[][] = [];
          for (let c = 0; c < 3; c++) {
            const [x, y, z] = [sh.triangles[i + c * 3] * 2.54, sh.triangles[i + c * 3 + 1] * 2.54, sh.triangles[i + c * 3 + 2] * 2.54];
            t.push([M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]);
          }
          tris.push(t);
        }
      if (!tris.length) continue;
      steps.push({ ...app.store.newIdentity("import", bl.part.name), type: "import", format: "stl", fileName: `${bl.part.name} (${file.name})`, data: toBase64(stlOfTriangles(tris)) } as Feature);
    } else {
      // A STEP model: brought in as it is, then turned and moved onto its footprint (one Move step).
      const imp = app.store.newIdentity("import", bl.part.name);
      steps.push({ ...imp, type: "import", format: "step", fileName: `${bl.part.name} (${file.name})`, data: toBase64(new Uint8Array(await file.arrayBuffer())) } as Feature);
      const { axis, angle } = axisAngle(M);
      steps.push({ ...app.store.newIdentity("transform", bl.part.name), type: "transform", bodies: [imp.id], copy: false, op: { kind: "move", translate: [M[12], M[13], M[14]], ...(angle > 1e-9 ? { rotate: { origin: [0, 0, 0], axis, angle } } : {}) } } as unknown as Feature);
    }
    done.push(bl);
  }
  if (!done.length) {
    app.ui.toast(tr("None of the picked files is a model these parts name ({0})").replace("{0}", [...missing].slice(0, 6).join(", ")), "error");
    return 0;
  }
  const gone = new Set(done.map((d) => d.entity));
  app.store.commit((d) => {
    // The blocks of the parts that have their model now: out of their sketches (a sketch left empty goes, with its push).
    const emptied = new Set<string>();
    d.features = d.features.map((f) => {
      if (f.type !== "sketch" || !k.blocks.some((b) => b.sketch === f.id)) return f;
      const entities = f.entities.filter((e) => !gone.has(e.id));
      if (!entities.length) emptied.add(f.id);
      return { ...f, entities };
    });
    const pushes = new Set(k.blocks.filter((b) => emptied.has(b.sketch)).map((b) => b.extrude));
    d.features = d.features.filter((f) => !emptied.has(f.id) && !pushes.has(f.id));
    d.features.push(...steps);
  });
  // (The pushes of the sketches that kept some blocks: their regions are those left.)
  const { arrangement, materialRegions, regionRef } = await import("../sketch/regions");
  app.store.commit((d) => {
    d.features = d.features.map((f) => {
      if (f.type !== "extrude" || !k.blocks.some((b) => b.extrude === f.id) || f.source.kind !== "profile") return f;
      const sk = d.features.find((x) => x.id === (f.source as { sketch: string }).sketch);
      return sk && sk.type === "sketch" ? ({ ...f, source: { ...f.source, regions: materialRegions(arrangement(sk.entities)).map(regionRef) } } as Feature) : f;
    });
  });
  app.ui.toast(tr("3D models put on {0} parts").replace("{0}", String(done.length)) + (missing.size ? `; ${tr("not among the files: {0}").replace("{0}", [...missing].slice(0, 6).join(", "))}` : ""));
  return done.length;
}

/** The Gerber files picked painted on the board's top and underside (one image a side). Whether any was. */
async function boardGerbers(app: AppContext, k: Awaited<ReturnType<typeof kicadSteps>>, files: File[]): Promise<boolean> {
  const [{ readGerber, layerKind, paintGerber }, { tr }] = await Promise.all([import("./gerber"), import("../i18n")]);
  const layers = [] as (ReturnType<typeof readGerber> & { name: string })[];
  for (const f of files) {
    try {
      const l = readGerber(await f.text());
      const byName = layerKind(f.name);
      layers.push({ ...l, kind: l.kind ?? byName.kind, side: l.side ?? byName.side, name: f.name });
    } catch {
      // (Not a Gerber file: said below.)
    }
  }
  const usable = layers.filter((l) => l.items.length && (l.kind === "copper" || l.kind === "silk") && l.side);
  if (!usable.length) {
    app.ui.toast(tr("No copper or silkscreen layer of the top or underside among the picked files"), "error");
    return false;
  }
  await built(app);
  const body = app.view.body(k.boardStep) ? k.boardStep : (app.result?.bodies.find((b) => b.id.split(":")[0] === k.boardStep)?.id ?? "");
  const mesh = app.view.body(body);
  if (!mesh) {
    app.ui.toast(tr("The board's body is not built: the layers could not be laid on it"), "error");
    return false;
  }
  // The board's extent from its outline (mm, Y up), with a hair's margin.
  const pts = k.board.outline.flatMap((e) => (e.kind === "line" ? [e.a, e.b] : e.kind === "arc" ? [e.a, e.m, e.b] : e.kind === "circle" ? [[e.center[0] - e.radius, e.center[1] - e.radius], [e.center[0] + e.radius, e.center[1] + e.radius]] : e.kind === "polyline" ? e.points : []) as [number, number][]);
  const lo = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))];
  const hi = [Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
  const W = hi[0] - lo[0], H = hi[1] - lo[1];
  const kpx = Math.min(20, 4096 / Math.max(W, H));
  const COLORS = { copper: "#d4a94f", silk: "#f4f4f4" } as const;
  const refs: { face: import("../doc/types").FaceRef; decal: import("../doc/types").Decal }[] = [];
  let painted = 0;
  for (const side of ["top", "bottom"] as const) {
    const mine = usable.filter((l) => l.side === side).sort((a, b) => (a.kind === "copper" ? 0 : 1) - (b.kind === "copper" ? 0 : 1));
    if (!mine.length) continue;
    // Its face: flat, facing up (or down), the farthest that way.
    const want = side === "top" ? 1 : -1;
    let fi = -1;
    mesh.faces.forEach((f, i) => {
      if (f.normal[2] * want > 0.999 && (fi < 0 || f.center[2] * want > mesh.faces[fi].center[2] * want || (Math.abs(f.center[2] - mesh.faces[fi].center[2]) < 1e-6 && f.area > mesh.faces[fi].area))) fi = i;
    });
    if (fi < 0) continue;
    const face = mesh.faces[fi];
    const cv = document.createElement("canvas");
    cv.width = Math.max(2, Math.round(W * kpx));
    cv.height = Math.max(2, Math.round(H * kpx));
    const c = cv.getContext("2d")!;
    // The solder mask's green under all, then each layer on its own sheet (its clear parts cut only it).
    c.fillStyle = "#1e6b3c";
    c.fillRect(0, 0, cv.width, cv.height);
    // (Underneath, seen from below: the image turned over so that it lies the right way on that face.)
    const px = (p: [number, number]): [number, number] => [(p[0] - lo[0]) * kpx, side === "top" ? (hi[1] - p[1]) * kpx : (p[1] - lo[1]) * kpx];
    for (const l of mine) {
      const sheet = document.createElement("canvas");
      sheet.width = cv.width;
      sheet.height = cv.height;
      paintGerber(sheet.getContext("2d")! as unknown as import("./gerber").Painter, l, COLORS[l.kind as "copper" | "silk"], px, kpx);
      c.drawImage(sheet, 0, 0);
      painted++;
    }
    // Laid on the face: as wide and high as the board, its middle on the board's middle, its width along +X.
    const n = face.normal;
    let x: number[] = face.plane?.xDir ? [...face.plane.xDir] : [-n[1], n[0], 0];
    if (Math.hypot(x[0], x[1], x[2]) < 1e-6) x = [1, 0, 0];
    const xl = Math.hypot(x[0], x[1], x[2]);
    x = x.map((v) => v / xl);
    const y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
    const mid = [(lo[0] + hi[0]) / 2 - face.center[0], (lo[1] + hi[1]) / 2 - face.center[1], 0];
    const angle = (Math.atan2(y[0], x[0]) * 180) / Math.PI;
    refs.push({
      face: { body, center: face.center, normal: face.normal, area: face.area, ...(face.step ? { step: face.step } : {}), ...(face.curve ? { curve: face.curve } : {}) },
      decal: { src: cv.toDataURL("image/png"), width: W, height: H, ...(Math.abs(angle) > 1e-6 ? { angle } : {}), offset: [mid[0] * x[0] + mid[1] * x[1], mid[0] * y[0] + mid[1] * y[1]] },
    });
  }
  if (!refs.length) {
    app.ui.toast(tr("The board's top or underside could not be found to lay the layers on"), "error");
    return false;
  }
  app.store.commit((d) => {
    for (const r of refs) d.faceLooks = withLooks(d.faceLooks, [r.face], (was) => ({ face: r.face, ...(was?.color ? { color: was.color } : {}), decal: r.decal }));
  });
  const skipped = layers.length - usable.length;
  app.ui.toast(tr("Gerber layers laid on the board: {0}").replace("{0}", String(painted)) + (skipped ? `; ${tr("left out (not copper or silkscreen, or not a Gerber file): {0}").replace("{0}", String(skipped))}` : ""));
  return true;
}
