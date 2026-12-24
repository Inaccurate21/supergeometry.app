//! .f3d bodies for the browser: the file's bytes in, each body's flat B-rep out (one buffer, read by TypeScript).
use mitcad_asm::{convert, flat::FlatBody, read_blob};
use mitcad_f3d_file::F3dFile;
use mitcad_f3d_file::ogs;
use serde_json::Value;
use std::collections::HashMap;

/// Little-endian writer of the output buffer.
struct Out(Vec<u8>);
impl Out {
    fn u32(&mut self, v: u32) { self.0.extend_from_slice(&v.to_le_bytes()); }
    fn i32s(&mut self, v: &[i32]) { self.u32(v.len() as u32); for x in v { self.0.extend_from_slice(&x.to_le_bytes()); } }
    fn f64s(&mut self, v: &[f64]) { self.u32(v.len() as u32); for x in v { self.0.extend_from_slice(&x.to_le_bytes()); } }
    fn u32s(&mut self, v: &[u32]) { self.u32(v.len() as u32); for x in v { self.u32(*x); } }
    fn str(&mut self, s: &str) { self.u32(s.len() as u32); self.0.extend_from_slice(s.as_bytes()); }
}

/// The whole file read: "F3DB", a list of messages, then the bodies (each: its blob's name, then the flat arrays),
/// the display meshes' boxes, and where each body stands - one row per occurrence it is seen in (body index, a name,
/// a row-major 4 x 4 in mm), read from the design (components, occurrences, light bulbs) where it can be.
pub fn read_f3d(bytes: Vec<u8>) -> Vec<u8> {
    let mut o = Out(b"F3DB".to_vec());
    let mut notes: Vec<String> = Vec::new();
    let mut bodies: Vec<(String, FlatBody)> = Vec::new();
    // The display meshes saved with the file (the bodies on show): each one's box and volume, in millimetres.
    let mut shown: Vec<([f64; 6], f64)> = Vec::new();
    let mut placed = Placed::default();
    let mut design_read = false;
    let mut read: Vec<Doc> = Vec::new();
    // Each body's paint (see paint_of; null: none), by its index.
    let mut paints: Vec<Value> = Vec::new();
    match F3dFile::from_bytes(bytes) {
        Err(e) => notes.push(format!("not an .f3d file: {e}")),
        Ok(doc) => {
            // An .f3z package: the designs in it, the root one first, each read as an .f3d (named after it).
            let names = doc.documents();
            let mut docs: Vec<(String, F3dFile)> = Vec::new();
            if names.is_empty() {
                docs.push((String::new(), doc));
            } else {
                let root = doc.root_document();
                let mut names = names;
                names.sort_by_key(|d| Some(d) != root.as_ref());
                notes.push(format!("package: {} designs", names.len()));
                for d in &names {
                    match doc.open_document(d) {
                        Ok(inner) => docs.push((format!("{d}/"), inner)),
                        Err(e) => notes.push(format!("{d}: {e}")),
                    }
                }
            }
            read = docs.iter().map(|(prefix, d)| read_doc(d, prefix, &mut bodies, &mut notes, &mut shown, &mut paints)).collect();
            design_read = read.iter().any(|d| d.design.is_some());
            // Each design placed: the root one (or each one, of a package with no root) and those it brings in
            // through its occurrences; a design of the package that none brings in, on its own.
            let mut used = vec![false; read.len()];
            for i in 0..read.len() {
                if used[i] { continue; }
                used[i] = true;
                place(&read, i, &IDENTITY, "", 0, &mut used, &mut placed, None);
            }
        }
    }
    o.u32(notes.len() as u32);
    for n in &notes { o.str(n); }
    o.u32(bodies.len() as u32);
    for (name, f) in &bodies {
        o.str(name);
        o.i32s(&f.ints);
        o.f64s(&f.reals);
        let geo = |o: &mut Out, g: &[mitcad_asm::flat::FlatGeometry]| { o.u32(g.len() as u32); for x in g { o.0.extend_from_slice(&x.kind.to_le_bytes()); o.u32(x.int_offset); o.u32(x.int_count); o.u32(x.real_offset); o.u32(x.real_count); } };
        geo(&mut o, &f.curves);
        geo(&mut o, &f.surfaces);
        o.f64s(&f.vertices);
        o.u32(f.edges.len() as u32);
        for e in &f.edges { o.u32(e.curve); o.u32(e.v0); o.u32(e.v1); o.0.extend_from_slice(&e.t0.to_le_bytes()); o.0.extend_from_slice(&e.t1.to_le_bytes()); o.0.extend_from_slice(&e.tolerance.to_le_bytes()); }
        o.u32(f.faces.len() as u32);
        for x in &f.faces { o.u32(x.surface); o.u32(x.reversed as u32); o.u32(x.double_sided as u32); o.u32(x.first_loop); o.u32(x.loop_count); o.u32(x.first_point_loop); o.u32(x.point_loop_count); }
        o.u32(f.loops.len() as u32);
        for l in &f.loops { o.u32(l.first_coedge); o.u32(l.coedge_count); }
        o.u32(f.coedges.len() as u32);
        for c in &f.coedges { o.u32(c.edge); o.u32(c.forward as u32); }
        o.u32(f.shells.len() as u32);
        for s in &f.shells { o.u32(s.lump); o.u32(s.first_face); o.u32(s.face_count); o.u32(s.closed as u32); }
        o.u32s(&f.shell_faces);
        o.u32s(&f.point_loops);
        o.u32(f.lump_count);
        o.f64s(&f.transform);
    }
    o.u32(shown.len() as u32);
    for (bb, v) in &shown {
        for x in bb { o.0.extend_from_slice(&x.to_le_bytes()); }
        o.0.extend_from_slice(&v.to_le_bytes());
    }
    o.u32(design_read as u32);
    o.u32(placed.bodies.len() as u32);
    for (i, name, m) in &placed.bodies {
        o.u32(*i);
        o.str(name);
        for x in m { o.0.extend_from_slice(&x.to_le_bytes()); }
    }
    // The sketches placed and the root design's parameters, as JSON (cm and radians, as the file has them; "at" in mm).
    let sketches: Vec<Value> = placed.sketches.iter().map(|(i, k, path, at)| {
        let mut v = read[*i].design.as_ref().map(|d| d.sketches[*k].clone()).unwrap_or(Value::Null);
        v["path"] = Value::from(path.as_str());
        v["at"] = Value::from(at.to_vec());
        v
    }).collect();
    let parameters = read.first().and_then(|d| d.design.as_ref()).map(|d| d.parameters.clone()).unwrap_or(Value::Null);
    // The root design's other timeline steps (a single design only: in a package, which design a step is of is not said).
    let steps: Vec<Value> = if read.len() == 1 { read[0].design.as_ref().map(|d| d.steps.clone()).unwrap_or_default() } else { Vec::new() };
    // The hidden bodies, where they would stand (each: body index, path, row-major 4 x 4 in mm).
    let hidden: Vec<Value> = placed.hidden.iter().zip(&placed.hidden_over).map(|((i, name, m), c)| serde_json::json!({ "body": i, "path": name, "matrix": m.to_vec(), "over": c })).collect();
    o.str(&serde_json::json!({ "sketches": sketches, "parameters": parameters, "steps": steps, "hidden": hidden, "paint": paints, "over": placed.bodies_over }).to_string());
    o.0
}

// ---- the WebAssembly side: memory handed back and forth by pointer and length.
static mut LAST: Vec<u8> = Vec::new();

#[unsafe(no_mangle)]
pub extern "C" fn sg_alloc(n: usize) -> *mut u8 {
    let mut v = Vec::<u8>::with_capacity(n);
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

/// Reads the `n` bytes at `p` (from sg_alloc, taken back here); the result is at sg_out_ptr, sg_out_len long.
#[unsafe(no_mangle)]
pub extern "C" fn sg_read(p: *mut u8, n: usize) -> usize {
    let bytes = unsafe { Vec::from_raw_parts(p, n, n) };
    let out = read_f3d(bytes);
    unsafe {
        LAST = out;
        #[allow(static_mut_refs)]
        LAST.len()
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn sg_out_ptr() -> *const u8 {
    #[allow(static_mut_refs)]
    unsafe { LAST.as_ptr() }
}

const IDENTITY: [f64; 16] = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0];

fn mul(a: &[f64; 16], b: &[f64; 16]) -> [f64; 16] {
    let mut m = [0.0; 16];
    for r in 0..4 { for c in 0..4 { m[r * 4 + c] = (0..4).map(|k| a[r * 4 + k] * b[k * 4 + c]).sum(); } }
    m
}

/// A design's matrix (rows, centimetres) as ours (row-major 16, millimetres).
fn mat_mm(v: &Value) -> Option<[f64; 16]> {
    let rows = v.as_array()?;
    let mut m = [0.0; 16];
    for r in 0..4 {
        let row = rows.get(r)?.as_array()?;
        for c in 0..4 { m[r * 4 + c] = row.get(c)?.as_f64()?; }
    }
    for r in 0..3 { m[r * 4 + 3] *= 10.0; }
    Some(m)
}

/// One occurrence of the design: its component (object id), its placement in its parent, whether it is on show,
/// the other design it brings in (by its documents' GUIDs), and its own occurrences.
struct Occ {
    /// The occurrence object (what an appearance override names).
    id: Option<u64>,
    component: Option<u64>,
    name: String,
    at: [f64; 16],
    /// Where the file shows it, in its design's root component (after the joints and captured positions that
    /// moved it): the last of the timeline's placements of it, if it has them.
    shown_at: Option<[f64; 16]>,
    on: bool,
    external: Option<Vec<String>>,
    children: Vec<Occ>,
}

struct Design {
    root: Option<u64>,
    occurrences: Vec<Occ>,
    /// Its sketches (as the design's dump gives them, with "component": the object id of the component they are in).
    sketches: Vec<Value>,
    /// Its parameters: {"user": [...], "model": [...]}.
    parameters: Value,
    /// Its timeline's other steps, as the dump gives them (each with its "index" in the timeline).
    steps: Vec<Value>,
    /// Per body (blob, record): its colour as the file shows it, and its faces painted apart (see `paint_of`).
    paint: HashMap<(String, usize), Value>,
    /// Per occurrence object: the colour of the look it is given over its bodies' own.
    occ_paint: HashMap<u64, String>,
    /// Per component: the colour of the look the component itself is given (every occurrence of it).
    comp_paint: HashMap<u64, String>,
}

/// What was placed: each body (index, path, where), and each sketch of a placed component once, where its first
/// occurrence puts it (the design's index, the sketch's, the path, where).
#[derive(Default)]
struct Placed {
    bodies: Vec<(u32, String, [f64; 16])>,
    /// The bodies the file hides (their own light bulb, or an occurrence's they are in), where they would stand.
    hidden: Vec<(u32, String, [f64; 16])>,
    sketches: Vec<(usize, usize, String, [f64; 16])>,
    seen: Vec<(usize, u64)>,
    /// Per row of `bodies` / `hidden`: the colour an occurrence it is in gives it, over its own (the nearest one's).
    bodies_over: Vec<Option<String>>,
    hidden_over: Vec<Option<String>>,
}

impl Placed {
    fn put(&mut self, row: (u32, String, [f64; 16]), on: bool, over: Option<&String>) {
        if on { self.bodies.push(row); self.bodies_over.push(over.cloned()); } else { self.hidden.push(row); self.hidden_over.push(over.cloned()); }
    }
    /// The sketches of a design's component (None: its root component's, and those of components no occurrence
    /// places), the first time it is placed.
    fn sketches_of(&mut self, docs: &[Doc], i: usize, comp: Option<u64>, placed: &[u64], path: &str, at: &[f64; 16]) {
        let Some(design) = &docs[i].design else { return };
        let key = (i, comp.unwrap_or(u64::MAX));
        if self.seen.contains(&key) { return; }
        self.seen.push(key);
        for (k, sk) in design.sketches.iter().enumerate() {
            let c = sk["component"].as_u64();
            let mine = match comp {
                Some(comp) => c == Some(comp),
                None => c.is_none() || c == design.root || !c.is_some_and(|c| placed.contains(&c)),
            };
            if mine { self.sketches.push((i, k, path.to_string(), *at)); }
        }
    }
}

/// A design read: its bodies (index into the file's list, component, name) and, where its design segment could be
/// read, its components and occurrences.
struct Doc {
    /// (index, component, name, on show: its own light bulb)
    bodies: Vec<(u32, Option<u64>, String, bool)>,
    guids: Vec<String>,
    design: Option<Design>,
}

/// Where each body stands: the design's own (root component's) bodies at `at`, each occurrence's component's
/// bodies where the occurrence puts them, an occurrence of another design of the package by that design's.
fn place(docs: &[Doc], i: usize, at: &[f64; 16], path: &str, depth: usize, used: &mut [bool], out: &mut Placed, over: Option<&String>) {
    let d = &docs[i];
    let Some(design) = &d.design else {
        for (b, _, name, on) in &d.bodies {
            out.put((*b, format!("{path}{name}"), *at), *on, over);
        }
        return;
    };
    // The design's own bodies where it is: those of its root component, and those whose component is not known or
    // is placed by no occurrence.
    fn placed_components(list: &[Occ], into: &mut Vec<u64>) {
        for o in list {
            if o.external.is_none() && let Some(c) = o.component { into.push(c); }
            placed_components(&o.children, into);
        }
    }
    let mut by_occurrence = Vec::new();
    placed_components(&design.occurrences, &mut by_occurrence);
    // (The whole design given a look: over everything in it that is given none nearer.)
    let root_over = design.root.and_then(|r| design.comp_paint.get(&r));
    let over = over.or(root_over);
    for (b, comp, name, on) in &d.bodies {
        let own = match comp { None => true, Some(c) => Some(*c) == design.root || !by_occurrence.contains(c) };
        if !own { continue; }
        out.put((*b, format!("{path}{name}"), *at), *on, over);
    }
    out.sketches_of(docs, i, None, &by_occurrence, path, at);
    // (`off`: inside an occurrence the file hides - its bodies come in hidden.)
    fn walk(docs: &[Doc], i: usize, list: &[Occ], root: &[f64; 16], at: &[f64; 16], path: &str, depth: usize, off: bool, used: &mut [bool], out: &mut Placed, over: Option<&String>) {
        if depth > 32 { return; }
        let occ_paint = docs[i].design.as_ref().map(|d| &d.occ_paint);
        for o in list.iter() {
            let off = off || !o.on;
            // (An occurrence given a look of its own: its bodies, and those of the occurrences in it, in that colour.)
            let comp_paint = docs[i].design.as_ref().map(|d| &d.comp_paint);
            let over = o.id.and_then(|id| occ_paint.and_then(|m| m.get(&id))).or_else(|| o.component.and_then(|c| comp_paint.and_then(|m| m.get(&c)))).or(over);
            let w = match &o.shown_at { Some(m) => mul(root, m), None => mul(at, &o.at) };
            if let Some(guids) = &o.external {
                // (Another design hidden here: left out, as before.)
                if off { continue; }
                // Another design of the package: the one (not this) whose documents' GUIDs it names.
                if let Some(j) = (0..docs.len()).find(|&j| j != i && docs[j].guids.iter().any(|g| guids.contains(g))) {
                    used[j] = true;
                    place(docs, j, &w, path, depth + 1, used, out, over);
                } else {
                    // (Its design is not in the file: told by a row with no body.)
                    out.put((u32::MAX, format!("{path}{}", o.name), w), true, None);
                }
                continue;
            }
            let here = format!("{path}{}/", o.name);
            for (b, comp, name, on) in &docs[i].bodies {
                if comp.is_some() && *comp == o.component {
                    out.put((*b, format!("{here}{name}"), w), *on && !off, over);
                }
            }
            if o.component.is_some() && !off { out.sketches_of(docs, i, o.component, &[], &here, &w); }
            walk(docs, i, &o.children, root, &w, &here, depth + 1, off, used, out, over);
        }
    }
    walk(docs, i, &design.occurrences, at, at, path, depth, false, used, out, over);
}

fn occurrences(list: &Value, names: &HashMap<u64, String>, ext: &HashMap<String, Vec<String>>, top: bool) -> Vec<Occ> {
    list.as_array().map(|v| v.iter().filter(|o| o.get("_truncated").is_none()).map(|o| {
        let f = &o["_f3d"];
        let component = f["component_object"].as_u64();
        let at = if top { mat_mm(&o["transform"]) } else { mat_mm(&f["local_transform"]) }.unwrap_or(IDENTITY);
        let external = (o["isReferencedComponent"].as_bool() == Some(true)).then(|| {
            let mut g: Vec<String> = f["guids"].as_array().map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect()).unwrap_or_default();
            if let Some(more) = f["external_key"].as_str().and_then(|k| ext.get(k)) { g.extend(more.iter().cloned()); }
            g
        });
        Occ {
            id: f["object_id"].as_u64(),
            component,
            name: o["component"].as_str().map(String::from).or_else(|| component.and_then(|c| names.get(&c).cloned())).unwrap_or_default(),
            at,
            shown_at: f["placements"].as_array().and_then(|p| p.last()).and_then(|p| mat_mm(&p["transform"])),
            on: o["isLightBulbOn"].as_bool() != Some(false) && o["isVisible"].as_bool() != Some(false),
            external,
            children: occurrences(&o["children"], names, ext, false),
        }
    }).collect()).unwrap_or_default()
}

/// An appearance's colour, "#rrggbb": the colour its kind of look is drawn in (a plain look's diffuse colour, an opaque
/// one's albedo, a metal's reflectance, ...); a material's: its appearance's (one of its aspects). None: none found.
fn asset_colour(id: &str, assets: &HashMap<String, &Value>, depth: u32) -> Option<String> {
    let a = assets.get(id)?;
    let p = &a["properties"];
    let rgb = |k: &str| -> Option<[f64; 3]> {
        let c = p[k].as_array()?;
        if c.len() < 3 { return None; }
        Some([c[0].as_f64()?, c[1].as_f64()?, c[2].as_f64()?])
    };
    let schema = a["schema"].as_str().unwrap_or("");
    let keys: &[&str] = match schema {
        "GenericSchema" => &["generic_diffuse"],
        "PrismOpaqueSchema" => &["opaque_albedo"],
        "PrismMetalSchema" => &["metal_f0"],
        "PrismLayeredSchema" => &["layered_diffuse", "layered_f0"],
        "PrismTransparentSchema" => &["transparent_color"],
        "PrismGlazingSchema" => &["glazing_transmission_color"],
        "PrismMetallicPaintSchema" => &["metallicpaint_base_color"],
        "PrismWoodSchema" => &["wood_early_color", "surface_albedo"],
        _ => &[],
    };
    if let Some(c) = keys.iter().find_map(|k| rgb(k)) {
        let h = |x: f64| (x.clamp(0.0, 1.0) * 255.0).round() as u8;
        return Some(format!("#{:02x}{:02x}{:02x}", h(c[0]), h(c[1]), h(c[2])));
    }
    // A material: the colour of the look among its aspects.
    if depth < 2 {
        for x in a["connections"]["physmat_aspects"].as_array().into_iter().flatten() {
            if let Some(c) = x.as_str().and_then(|x| asset_colour(x, assets, depth + 1)) { return Some(c); }
        }
    }
    None
}

/// A body's paint, as the file shows it: {"colour": "#rrggbb" - its appearance's, else its material's; "faces":
/// [{"colour", "at": a point on the face, "n": its normal there}] - faces given a look of their own (in the body's
/// component's coordinates, mm)}. None: no colour and no face painted.
fn paint_of(b: &Value, assets: &HashMap<String, &Value>) -> Option<Value> {
    let colour = b["appearance"]["asset"].as_str().and_then(|a| asset_colour(a, assets, 0))
        .or_else(|| b["material"]["asset"].as_str().and_then(|a| asset_colour(a, assets, 0)));
    let mut faces = Vec::new();
    for f in b["faces"].as_array().into_iter().flatten() {
        let c = f["color"].as_array().filter(|c| c.len() >= 3).and_then(|c| Some([c[0].as_f64()?, c[1].as_f64()?, c[2].as_f64()?]))
            .map(|c| { let h = |x: f64| (x.clamp(0.0, 1.0) * 255.0).round() as u8; format!("#{:02x}{:02x}{:02x}", h(c[0]), h(c[1]), h(c[2])) })
            .or_else(|| f["appearance"]["asset"].as_str().and_then(|a| asset_colour(a, assets, 0)));
        let Some(c) = c else { continue };
        for at in f["faces"].as_array().into_iter().flatten() {
            let v3 = |k: &str| -> Option<Vec<f64>> { let a = at[k].as_array()?; (a.len() == 3).then(|| a.iter().filter_map(|x| x.as_f64()).collect::<Vec<_>>()).filter(|v| v.len() == 3) };
            if let (Some(p), Some(n)) = (v3("point_on_face"), v3("normal_at_point")) {
                faces.push(serde_json::json!({ "colour": c, "at": p.iter().map(|x| x * 10.0).collect::<Vec<_>>(), "n": n }));
            }
        }
    }
    if colour.is_none() && faces.is_empty() { return None; }
    Some(serde_json::json!({ "colour": colour, "faces": faces }))
}

/// The design segment read: components, occurrences, and per body (blob, record): its component, name and light
/// bulb. `None` where the file has none, or it could not be read. `history`: whether the file's current bodies are
/// in history blobs (.smbh); without them (some files keep only .smb blobs) the .smb blobs' bodies are the current
/// ones, and they are found the same way.
fn read_design(doc: &F3dFile, history: bool) -> Option<(Design, HashMap<(String, usize), (Option<u64>, String, Option<bool>)>, bool)> {
    let streams = mitcad_f3d_design::find_design_streams(doc).ok()??;
    let dir = streams.segment_dir.clone();
    let d = mitcad_f3d_design::Design::from_streams(streams).ok()?;
    let seg = &d.segment;
    // Each history blob's component: its body map record names its component's body holder, which names it.
    let mut blob_comp: HashMap<String, u64> = HashMap::new();
    for o in seg.objects_of(BODY_MAP) {
        let data = seg.data(o);
        // (Its name, at its end, is UTF-16.)
        let tail: Vec<u8> = data[data.len().saturating_sub(240)..].iter().copied().filter(|&b| b != 0).collect();
        let text = String::from_utf8_lossy(&tail).to_string();
        let Some(at) = text.find("BREP.") else { continue };
        let blob: String = text[at..].chars().take_while(|c| c.is_ascii_alphanumeric() || *c == '.' || *c == '-').collect();
        let holder = seg.refs_in(data, 0, data.len()).into_iter().map(|(_, r)| r.id).find(|&id| seg.guid_of(id) == Some(BLOB_HOLDER));
        let comp = holder.and_then(|h| { let hd = seg.data_of(h); seg.refs_in(hd, 0, hd.len()).into_iter().map(|(_, r)| r.id).find(|&id| seg.guid_of(id) == Some(COMPONENT)) });
        if let Some(c) = comp { blob_comp.entry(blob).or_insert(c); }
    }
    let mut dump = d.dump("", &dir);
    // (What the steps work on - the edges a fillet rounds, the faces it starts from - found in the bodies' history.)
    mitcad_f3d_design::inputs::resolve_on(&mut dump, doc, 1);
    let mut look = mitcad_f3d_design::appearance::decode(seg, doc);
    mitcad_f3d_design::appearance::resolve(&mut look, doc, 1);
    let v = serde_json::to_value(&dump).ok()?;
    let lv = serde_json::to_value(&look).ok()?;
    let mut names = HashMap::new();
    let mut root = None;
    let mut folder_off = Vec::new();
    for c in v["components"].as_array().into_iter().flatten() {
        let Some(id) = c["_f3d"]["object_id"].as_u64() else { continue };
        if c["is_root"].as_bool() == Some(true) { root = Some(id); }
        if c["isBodiesFolderLightBulbOn"].as_bool() == Some(false) { folder_off.push(id); }
        names.insert(id, c["name"].as_str().unwrap_or("").to_string());
    }
    let mut ext = HashMap::new();
    for e in v["_f3d"]["external_documents"].as_array().into_iter().flatten() {
        let mut g: Vec<String> = e["guids"].as_array().map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect()).unwrap_or_default();
        if let Some(dg) = e["document_guid"].as_str() { g.push(dg.to_string()); }
        if let Some(k) = e["key"].as_str() { ext.insert(k.to_string(), g); }
    }
    let occ = occurrences(&v["occurrences"], &names, &ext, true);
    // (The blobs' components the design's list of them gives - every blob's, where the body map records do not
    // name it: a file with no history blobs.)
    for b in v["_f3d"]["brep_blobs"].as_array().into_iter().flatten() {
        if let (Some(file), Some(c)) = (b["file"].as_str(), b["component"].as_u64()) { blob_comp.entry(file.to_string()).or_insert(c); }
    }
    // Per body: (blob, record) -> component, name, on show (its light bulb, and its component's Bodies folder's).
    let mut looks = HashMap::new();
    let mut paint = HashMap::new();
    let assets: HashMap<String, &Value> = lv["assets"].as_array().into_iter().flatten().filter_map(|a| Some((a["id"].as_str()?.to_string(), a))).collect();
    let mut every_shown_found = true;
    for b in lv["bodies"].as_array().into_iter().flatten() {
        let bulb = b["light_bulb"].as_bool();
        match (b["blob"].as_str(), b["record"].as_u64()) {
            (Some(blob), Some(rec)) if blob.ends_with(".smbh") || (!history && blob.ends_with(".smb")) => {
                let comp = blob_comp.get(blob).copied();
                let bulb = if comp.is_some_and(|c| folder_off.contains(&c)) { Some(false) } else { bulb };
                looks.insert((blob.to_string(), rec as usize), (comp, b["name"].as_str().unwrap_or("").to_string(), bulb));
                if let Some(p) = paint_of(b, &assets) { paint.insert((blob.to_string(), rec as usize), p); }
            }
            (Some(blob), _) if history && blob.ends_with(".smb") => {}
            _ => { if bulb != Some(false) { every_shown_found = false; } }
        }
    }
    // (With no body found by its record, the records say nothing about what is hidden.)
    if looks.is_empty() { every_shown_found = false; }
    // (The history blobs' components the bodies' records did not give: from the blob's map alone.)
    for (blob, c) in &blob_comp {
        if blob.ends_with(".smbh") || (!history && blob.ends_with(".smb")) { looks.entry((blob.clone(), 0)).or_insert((Some(*c), String::new(), None)); }
    }
    // Its sketches, in timeline order: what the design's dump says of each (the sketch's curves, points, constraints
    // and dimensions, in the sketch's own frame), its name, light bulb and component.
    let mut sketches = Vec::new();
    let mut steps = Vec::new();
    for it in v["timeline"]["items"].as_array().into_iter().flatten() {
        if it["objectType"].as_str() != Some("Sketch") { steps.push(it.clone()); continue; }
        let mut s = it["detail"].clone();
        if !s.is_object() { continue; }
        s["name"] = it["name"].clone();
        s["on"] = Value::from(it["props"]["isLightBulbOn"].as_bool() != Some(false));
        s["component"] = it["_f3d"]["component"].clone();
        s["index"] = it["index"].clone();
        if let Some(m) = s.as_object_mut() { m.remove("referencePlane"); }
        sketches.push(s);
    }
        // Looks given over bodies' own: an occurrence's (by the occurrence), a component's own (by the component - the
    // root's: the whole design's).
    let mut occ_paint: HashMap<u64, String> = HashMap::new();
    let mut comp_paint: HashMap<u64, String> = HashMap::new();
    for o in lv["occurrences"].as_array().into_iter().flatten() {
        let Some(c) = o["appearance"]["asset"].as_str().and_then(|a| asset_colour(a, &assets, 0)) else { continue };
        match (o["object_id"].as_u64().filter(|&x| x != 0), o["component"].as_u64()) {
            (Some(id), _) => { occ_paint.insert(id, c); }
            (None, Some(comp)) => { comp_paint.insert(comp, c); }
            _ => {}
        }
    }
    Some((Design { root, occurrences: occ, sketches, parameters: v["parameters"].clone(), steps, paint, occ_paint, comp_paint }, looks, every_shown_found))
}

/// One design's current bodies (and its display meshes' boxes), its blob names after `prefix`.
fn read_doc(doc: &F3dFile, prefix: &str, bodies: &mut Vec<(String, FlatBody)>, notes: &mut Vec<String>, shown: &mut Vec<([f64; 6], f64)>, paints: &mut Vec<Value>) -> Doc {
    let options = convert::Options::default();
    // The design's current bodies are the top-level bodies of its history blobs (.smbh); the other blobs
    // (.smb) keep sketch profiles and earlier states. A file with no history blob: its blobs' bodies.
    // Only the open design's own asset (not a flat pattern's, nor another asset kept beside it), when it has one.
    let all = doc.body_blobs();
    let active = |b: &mitcad_f3d_file::container::BodyBlob| b.asset == "FusionAssetName[Active]";
    let all: Vec<_> = if all.iter().any(active) { all.into_iter().filter(active).collect() } else { all };
    let any_history = all.iter().any(|b| b.history);
    let design = read_design(doc, any_history);
    if let Ok(Some(scene)) = ogs::display_scene(doc) {
        for d in &scene.bodies {
            let st = d.stats();
            shown.push((st.bbox_mm, st.volume_mm3));
        }
    }
    let mut mine = Vec::new();
    for b in all.into_iter().filter(|b| b.history || !any_history) {
        let data = match doc.read_large(&b.entry) { Ok(d) => d, Err(e) => { notes.push(format!("{}: {e}", b.entry)); continue; } };
        let file = b.entry.rsplit('/').next().unwrap_or(&b.entry).to_string();
        match read_blob(&b.entry, &data, &options) {
            Err(e) => notes.push(format!("{}: {e}", b.entry)),
            Ok(bb) => {
                if let Some(t) = &bb.truncated { notes.push(format!("{}: {t}", b.entry)); }
                for cb in bb.bodies.iter().filter(|c| c.top_level) {
                    let (mut comp, mut name, mut bulb) = (None, String::new(), None);
                    if let Some((_, looks, every_shown_found)) = &design {
                        match looks.get(&(file.clone(), cb.record)) {
                            Some((c, n, l)) => { comp = *c; name = n.clone(); bulb = *l; }
                            None => {
                                comp = looks.get(&(file.clone(), 0)).and_then(|x| x.0);
                                // (Every body on show is found by its record: one that is not is hidden.)
                                if *every_shown_found { bulb = Some(false); }
                            }
                        }
                    }
                    // (A hidden body comes in too - hidden, where it stands - so the whole design is there to show.)
                    for i in &cb.issues { notes.push(format!("{}: {i}", b.entry)); }
                    mine.push((bodies.len() as u32, comp, name, bulb != Some(false)));
                    bodies.push((format!("{prefix}{}", b.entry), FlatBody::from_body(&cb.body)));
                    paints.push(design.as_ref().and_then(|d| d.0.paint.get(&(file.clone(), cb.record)).cloned()).unwrap_or(Value::Null));
                }
            }
        }
    }
    Doc { bodies: mine, guids: mitcad_f3d_design::manifest_guids(doc), design: design.map(|d| d.0) }
}

/// A component's body map record (it names its history blob) and body holder, and the component itself.
const BODY_MAP: &str = "74CA4562-59F8-4C97-8AD1-F8297C21F9AA";
const BLOB_HOLDER: &str = "CD57BC48-50EC-47DC-975A-FB6DEA72F4DA";
const COMPONENT: &str = "E03784ED-5E19-4E14-B9F2-3B07017018CD";

#[cfg(test)]
mod paint_tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn colour_of_a_look_a_material_and_a_painted_face() {
        let assets_v = vec![
            json!({ "id": "G", "schema": "GenericSchema", "properties": { "generic_diffuse": [1.0, 0.0, 0.0, 1.0] } }),
            json!({ "id": "O", "schema": "PrismOpaqueSchema", "properties": { "opaque_albedo": [0.2, 0.4, 0.6, 1.0] } }),
            json!({ "id": "M", "schema": "PrismMetalSchema", "properties": { "metal_f0": [0.5, 0.5, 0.5, 1.0] } }),
            json!({ "id": "P", "schema": "PhysMatSchema", "properties": {}, "connections": { "physmat_aspects": ["X", "M"] } }),
        ];
        let assets: HashMap<String, &Value> = assets_v.iter().map(|a| (a["id"].as_str().unwrap().to_string(), a)).collect();
        assert_eq!(asset_colour("G", &assets, 0).as_deref(), Some("#ff0000"));
        assert_eq!(asset_colour("O", &assets, 0).as_deref(), Some("#336699"));
        // A material: its look's colour.
        assert_eq!(asset_colour("P", &assets, 0).as_deref(), Some("#808080"));
        assert_eq!(asset_colour("none", &assets, 0), None);
        // A body: its look first, its material only without one; a face painted apart, its point in mm.
        let b = json!({ "appearance": { "asset": "O" }, "material": { "asset": "P" },
            "faces": [{ "color": [0.0, 1.0, 0.0, 1.0], "faces": [{ "point_on_face": [1.0, 2.0, 3.0], "normal_at_point": [0.0, 0.0, 1.0] }] }] });
        let p = paint_of(&b, &assets).unwrap();
        assert_eq!(p["colour"], "#336699");
        assert_eq!(p["faces"][0]["colour"], "#00ff00");
        assert_eq!(p["faces"][0]["at"], json!([10.0, 20.0, 30.0]));
        assert_eq!(paint_of(&json!({ "material": { "asset": "P" } }), &assets).unwrap()["colour"], "#808080");
        assert!(paint_of(&json!({}), &assets).is_none());
    }
}

#[cfg(test)]
mod over_tests {
    use super::*;

    fn occ(id: u64, comp: u64, children: Vec<Occ>) -> Occ {
        Occ { id: Some(id), component: Some(comp), name: format!("C{comp}"), at: IDENTITY, shown_at: None, on: true, external: None, children }
    }

    fn colours(root_paint: Option<&str>) -> Vec<(u32, Option<String>)> {
        let mut occ_paint = HashMap::new();
        occ_paint.insert(10, "#ff0000".to_string());
        let mut comp_paint = HashMap::new();
        comp_paint.insert(3, "#00ff00".to_string());
        if let Some(c) = root_paint { comp_paint.insert(1, c.to_string()); }
        let design = Design { root: Some(1), occurrences: vec![occ(10, 2, vec![occ(11, 3, vec![]), occ(12, 4, vec![])])], sketches: vec![], parameters: Value::Null, steps: vec![], paint: HashMap::new(), occ_paint, comp_paint };
        let docs = vec![Doc { bodies: vec![(0, Some(2), "a".into(), true), (1, Some(3), "b".into(), true), (2, Some(4), "c".into(), true), (3, Some(1), "d".into(), true)], guids: vec![], design: Some(design) }];
        let mut placed = Placed::default();
        place(&docs, 0, &IDENTITY, "", 0, &mut [false], &mut placed, None);
        placed.bodies.iter().map(|b| b.0).zip(placed.bodies_over.iter().cloned()).collect()
    }

    #[test]
    fn an_occurrence_s_look_over_its_bodies_the_nearest_one_wins() {
        let mut got = colours(None);
        got.sort();
        // The occurrence's own red; in it, a component given green its own; another in it, the red of the one it is in;
        // the design's own body: none.
        assert_eq!(got, vec![(0, Some("#ff0000".into())), (1, Some("#00ff00".into())), (2, Some("#ff0000".into())), (3, None)]);
        // The whole design given blue: its own body blue, the rest as before (nearer looks win).
        let mut got = colours(Some("#0000ff"));
        got.sort();
        assert_eq!(got, vec![(0, Some("#ff0000".into())), (1, Some("#00ff00".into())), (2, Some("#ff0000".into())), (3, Some("#0000ff".into()))]);
    }
}
