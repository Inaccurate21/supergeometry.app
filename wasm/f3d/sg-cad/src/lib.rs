//! Other CAD files for the browser: XT (Parasolid neutral binary), .sldprt/.sldasm, .ipt/.iam and .3dm read by the
//! MIT-licensed readers in ../crates, each body handed back as the .f3d module hands its bodies back (the same
//! buffer layout: "F3DB", notes, bodies, display boxes, placements, then JSON), so the page builds them the same way.
//!
//! An assembly's parts are other files: they come in a .zip with it (found by name, any folder, any case).
use mitcad_asm::flat::FlatBody;
use mitcad_asm::brep::Body;
use serde_json::{Value, json};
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

const IDENTITY: [f64; 16] = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0];
/// Sub-assemblies deeper than this are left out (a file that names itself).
const MAX_DEPTH: usize = 16;
/// Copies of blocks / occurrences, at most (a file made to blow up).
const MAX_PLACED: usize = 100_000;

fn mul(a: &[f64; 16], b: &[f64; 16]) -> [f64; 16] {
    let mut m = [0.0; 16];
    for r in 0..4 {
        for c in 0..4 {
            m[r * 4 + c] = (0..4).map(|k| a[r * 4 + k] * b[k * 4 + c]).sum();
        }
    }
    m
}

/// What a file gave: bodies (each once), where each stands (one row per placement), colours, meshes, notes.
#[derive(Default)]
struct Got {
    notes: Vec<String>,
    bodies: Vec<(String, FlatBody)>,
    colours: Vec<Option<[f64; 3]>>,
    placed: Vec<(u32, String, [f64; 16])>,
    /// Bodies that came as triangles only (a .3dm mesh, a B-rep that did not convert but has a render mesh):
    /// name, positions (mm, 9 per triangle), colour, then its placements.
    meshes: Vec<(String, Vec<f32>, Option<[f64; 3]>, Vec<[f64; 16]>)>,
    counts: HashMap<&'static str, usize>,
    unit: Option<String>,
    /// A family's forms (an .rfa's): what the page builds them again of (see rvt_forms).
    forms: Vec<Value>,
    /// Meshes that are a form's own shape as the file keeps it (mesh, the form's id), and those that are a family
    /// type's whole shape: taken only where the forms themselves can't be built.
    of_form: HashMap<usize, i64>,
    whole: std::collections::HashSet<usize>,
}
impl Got {
    fn note(&mut self, n: impl Into<String>) {
        let n = n.into();
        if !self.notes.contains(&n) { self.notes.push(n); }
    }
    fn count(&mut self, what: &'static str) { *self.counts.entry(what).or_default() += 1; }
    fn count_by(&mut self, what: &'static str, n: usize) { if n > 0 { *self.counts.entry(what).or_default() += n; } }
    fn body(&mut self, name: String, body: &Body, colour: Option<[f64; 3]>) -> u32 {
        self.bodies.push((name, FlatBody::from_body(body)));
        self.colours.push(colour);
        (self.bodies.len() - 1) as u32
    }
    fn place(&mut self, body: u32, path: &str, m: &[f64; 16]) {
        if self.placed.len() >= MAX_PLACED {
            self.note("too many copies: the rest are left out");
            return;
        }
        self.placed.push((body, path.to_owned(), *m));
    }
}

/// The files given: the one picked, and (from a .zip) the others by their lower-case name.
struct Files {
    main_name: String,
    /// The main file's name as written (main_name is lower case, for finding files by).
    title: String,
    main: Vec<u8>,
    others: HashMap<String, Vec<u8>>,
}
impl Files {
    fn get(&self, saved: &str) -> Option<&Vec<u8>> {
        let name = saved.rsplit(['\\', '/']).next().unwrap_or(saved).to_lowercase();
        self.others.get(&name)
    }
}

fn ext_of(name: &str) -> String { name.rsplit('.').next().unwrap_or("").to_lowercase() }

/// The kinds by extension.
fn kind_of(ext: &str) -> Option<&'static str> {
    Some(match ext {
        "x_b" | "xmt_bin" | "x_t" | "xmt_txt" | "xt" => "xt",
        "sldprt" | "sldasm" => "sw",
        "ipt" | "iam" => "inv",
        "3dm" => "3dm",
        // (Files that carry Parasolid inside them, written by other programs: their XT found and read.)
        "shapr" | "prt" | "par" | "psm" | "jt" => "inside",
        "rvt" | "rfa" | "rte" | "rft" => "rvt",
        _ => return None,
    })
}

/// A .zip's files; the one to open: an assembly no other assembly in it names, else the first part.
fn unzip(bytes: Vec<u8>, got: &mut Got) -> Option<Files> {
    let zip = match mitcad_zip::Archive::new(bytes) { Ok(z) => z, Err(e) => { got.note(format!("not a .zip that can be read: {e}")); return None; } };
    let mut others: HashMap<String, Vec<u8>> = HashMap::new();
    let mut order: Vec<String> = Vec::new();
    let mut written: HashMap<String, String> = HashMap::new();
    for e in zip.entries() {
        if e.is_dir() || e.is_special() { continue; }
        let name = e.name.rsplit('/').next().unwrap_or(&e.name).to_lowercase();
        if kind_of(&ext_of(&name)).is_none() || name.starts_with("._") { continue; }
        match zip.read_with_limit(e, 1 << 30) {
            Ok(d) => { written.insert(name.clone(), e.name.rsplit('/').next().unwrap_or(&e.name).to_owned()); order.push(name.clone()); others.insert(name, d); }
            Err(err) => got.note(format!("{}: {err}", e.name)),
        }
    }
    let assemblies: Vec<&String> = order.iter().filter(|n| matches!(ext_of(n).as_str(), "sldasm" | "iam")).collect();
    // (An assembly that another one in the zip names is a sub-assembly: the top one names it, so its name is
    // in the top one's bytes - the saved paths are kept as text, UTF-16 or 8-bit.)
    let named_in = |a: &str, b: &[u8]| {
        let stem = a.to_lowercase();
        let wide: Vec<u8> = stem.bytes().flat_map(|c| [c, 0]).collect();
        let low: Vec<u8> = b.iter().map(|c| c.to_ascii_lowercase()).collect();
        low.windows(stem.len()).any(|w| w == stem.as_bytes()) || low.windows(wide.len()).any(|w| w == wide.as_slice())
    };
    let top = assemblies.iter().find(|a| !assemblies.iter().any(|b| b != *a && named_in(a, &others[*b]))).copied().or(assemblies.first().copied())
        .or_else(|| order.iter().find(|n| matches!(ext_of(n).as_str(), "sldprt" | "ipt")))
        .or_else(|| {
            // (Building projects: the one no other in the zip links.)
            let projects: Vec<&String> = order.iter().filter(|n| matches!(ext_of(n).as_str(), "rvt" | "rte")).collect();
            if projects.len() < 2 { return projects.first().copied(); }
            let links: Vec<Vec<String>> = projects.iter().map(|n| links_of(&others[*n])).collect();
            projects.iter().enumerate().find(|(i, n)| !links.iter().enumerate().any(|(k, l)| k != *i && l.contains(n))).map(|(_, n)| *n).or(projects.first().copied())
        })
        .or_else(|| order.first())?.clone();
    let main = others.get(&top).cloned()?;
    let title = written.get(&top).cloned().unwrap_or_else(|| top.clone());
    Some(Files { main_name: top, title, main, others })
}

// ---- XT
fn read_xt(f: &Files, got: &mut Got) {
    let file = match mitcad_xt::XtFile::parse(&f.main) {
        Ok(x) => x,
        Err(e) => { got.note(format!("not XT data that can be read: {e}")); return; }
    };
    let bodies = mitcad_xt::bodies(&file, &mitcad_xt::Options::default());
    let stem = f.title.rsplit_once('.').map(|x| x.0).unwrap_or(&f.title).to_owned();
    for (i, b) in bodies.iter().enumerate() {
        if b.kind == mitcad_xt::BodyKind::Wire { got.count("wire bodies"); continue; }
        let name = format!("{stem} {}", i + 1);
        let at = got.body(name.clone(), &b.body, b.colour);
        got.place(at, &name, &IDENTITY);
    }
}

// ---- XT inside other files
/// Most places a file's packed streams are tried at (a stream of zlib data starts with two bytes that say so - most
/// such pairs in a file are not one).
const MOST_TRIES: usize = 20_000;

/// The XT transmits in data: neutral binary ones and text ones as they stand, and those inside a .zip's entries,
/// a compound file's streams and zlib-packed streams (one level of each, nested up to 3).
fn transmits(data: &[u8], depth: u32, out: &mut Vec<mitcad_xt::XtFile>, tries: &mut usize) {
    if depth > 3 || out.len() > 10_000 { return; }
    if data.starts_with(b"PK\x03\x04") {
        if let Ok(zip) = mitcad_zip::Archive::new(data.to_vec()) {
            for e in zip.entries() {
                if e.is_dir() { continue; }
                if let Ok(d) = zip.read_with_limit(e, 1 << 30) { transmits(&d, depth + 1, out, tries); }
            }
            return;
        }
    }
    if data.starts_with(&[0xD0, 0xCF, 0x11, 0xE0]) {
        if let Ok(cfb) = mitcad_cfb::CompoundFile::parse(data.to_vec()) {
            let streams: Vec<_> = cfb.entries().filter(|(_, e)| e.kind == mitcad_cfb::EntryKind::Stream).map(|(_, e)| e.clone()).collect();
            for e in streams {
                if let Ok(d) = cfb.read(&e) { transmits(&d, depth + 1, out, tries); }
            }
            return;
        }
    }
    let mut i = 0;
    while i + 4 <= data.len() {
        let rest = &data[i..];
        let binary = rest.starts_with(b"PS\0\0");
        let text = rest.starts_with(b"**ABCDEFGHIJKLMNOPQRSTUVWXYZ");
        if binary || text {
            if let Ok(x) = mitcad_xt::XtFile::parse(rest) {
                let step = if binary { x.length.max(4) } else { 28 };
                // (The same transmit kept twice - a file's versions, a preview: once.)
                let same = out.iter().any(|y| y.length == x.length && y.nodes.len() == x.nodes.len() && y.nodes == x.nodes);
                if !same { out.push(x); }
                i += step;
                continue;
            }
        }
        // (zlib: 0x78 then a byte that makes the pair a multiple of 31.)
        if rest[0] == 0x78 && matches!(rest[1], 0x01 | 0x5E | 0x9C | 0xDA) && *tries < MOST_TRIES {
            *tries += 1;
            if let Ok(d) = miniz_oxide::inflate::decompress_to_vec_zlib_with_limit(rest, 1 << 28) {
                if d.windows(4).any(|w| w == b"PS\0\0") || d.windows(9).any(|w| w == b"PARASOLID") || d.starts_with(b"PK\x03\x04") || d.starts_with(&[0xD0, 0xCF, 0x11, 0xE0]) {
                    transmits(&d, depth + 1, out, tries);
                }
            }
        }
        i += 1;
    }
}

fn read_inside(f: &Files, got: &mut Got) {
    let mut found = Vec::new();
    let mut tries = 0;
    transmits(&f.main, 0, &mut found, &mut tries);
    if found.is_empty() {
        got.note("no Parasolid data found inside it (it may keep its bodies packed in a way this reader doesn't know)");
        return;
    }
    let stem = f.title.rsplit_once('.').map(|x| x.0).unwrap_or(&f.title).to_owned();
    let mut n = 0;
    for x in &found {
        for b in mitcad_xt::bodies(x, &mitcad_xt::Options::default()).iter() {
            if b.kind == mitcad_xt::BodyKind::Wire { got.count("wire bodies"); continue; }
            n += 1;
            let name = format!("{stem} {n}");
            let at = got.body(name.clone(), &b.body, b.colour);
            got.place(at, &name, &IDENTITY);
        }
    }
    got.count_by("Parasolid parts found inside", found.len());
}

// ---- .rvt / .rfa
mod rvt_mesh;
mod rvt_build;
pub mod xt_write;

/// The names (lower case) of the files a building project links.
fn links_of(bytes: &[u8]) -> Vec<String> {
    let Ok(file) = mitcad_rvt::RvtFile::parse(bytes.to_vec()) else { return Vec::new() };
    let Ok(schema) = file.schema() else { return Vec::new() };
    let Ok(model) = mitcad_rvt::elements::Model::read(&file, &schema) else { return Vec::new() };
    model.building.links.iter().filter_map(|l| l.file.as_deref()).map(bare).collect()
}
fn bare(name: &str) -> String { name.rsplit(['\\', '/']).next().unwrap_or(name).to_lowercase() }

/// Most linked files put in place (a project made to blow up).
const MAX_LINKS: usize = 500;

/// A project and the projects it links, where it places them: those in the .zip with it (their elements named
/// `file / Family:Type:id`); others said. One that links itself, or goes too deep, is left out.
fn read_rvt(f: &Files, got: &mut Got) {
    let mut read: HashMap<String, Got> = HashMap::new();
    read_project(f, &f.main, &mut vec![f.main_name.clone()], &mut read, got);
}

fn read_links(f: &Files, links: &[mitcad_rvt::building::Link], chain: &mut Vec<String>, read: &mut HashMap<String, Got>, got: &mut Got) {
    for l in links {
        let Some(name) = l.file.as_deref() else { got.note(format!("link {}: its file's name did not read", l.id)); continue };
        let key = bare(name);
        if chain.contains(&key) { got.note(format!("{name} links itself: left out there")); continue; }
        if chain.len() > MAX_DEPTH { got.note("linked files nest too deep: the deepest are left out"); continue; }
        let Some(bytes) = f.get(name) else {
            if f.others.is_empty() { got.note(format!("links to other .rvt files: {name}")); } else { got.note(format!("not in the .zip: {}", name.rsplit(['\\', '/']).next().unwrap_or(name))); }
            continue;
        };
        let Some(t) = l.transform else { got.note(format!("link {}: where it stands did not read - left out", l.id)); continue };
        if got.counts.get("linked files placed").copied().unwrap_or(0) >= MAX_LINKS { got.note("too many linked files: the rest are left out"); return; }
        if !read.contains_key(&key) {
            let mut sub = Got::default();
            chain.push(key.clone());
            read_project(f, bytes, chain, read, &mut sub);
            chain.pop();
            for n in &sub.notes { got.note(if n.starts_with("not in the .zip: ") { n.clone() } else { format!("{name}: {n}") }); }
            read.insert(key.clone(), sub);
        }
        let Some(sub) = read.get(&key) else { continue };
        let mm = mitcad_rvt::elements::FOOT_MM;
        let at = [t[0], t[1], t[2], t[9] * mm, t[3], t[4], t[5], t[10] * mm, t[6], t[7], t[8], t[11] * mm, 0.0, 0.0, 0.0, 1.0];
        let stem = name.rsplit(['\\', '/']).next().unwrap_or(name).rsplit_once('.').map(|x| x.0).unwrap_or(name);
        let total: usize = got.meshes.iter().chain(&sub.meshes).map(|m| m.1.len() / 9 * m.3.len()).sum();
        if total > 20_000_000 { got.note("too many triangles: the rest are left out"); return; }
        for (n, tri, colour, places) in &sub.meshes {
            let own = n.rsplit(" / ").next().unwrap_or(n);
            got.meshes.push((format!("{stem} / {own}"), tri.clone(), *colour, places.iter().map(|p| mul(&at, p)).collect()));
        }
        for (k, n) in &sub.counts { if *k != "levels" { got.count_by(k, *n); } }
        got.count("linked files placed");
    }
}

/// A project's (or family's) elements, each a mesh of the geometry the file keeps of it (else the mesh its record
/// saves), named `level / Family:Type:id`; what is left out counted by reason. Materials: an element's colour where
/// its type names a material with one.
fn read_project(f: &Files, bytes: &[u8], chain: &mut Vec<String>, read: &mut HashMap<String, Got>, got: &mut Got) {
    use mitcad_rvt::{categories, elements::{FOOT_MM, Model}};
    let file = match mitcad_rvt::RvtFile::parse(bytes.to_vec()) { Ok(x) => x, Err(e) => { got.note(format!("not an .rvt/.rfa file that can be read: {e}")); return; } };
    let schema = match file.schema() { Ok(s) => s, Err(e) => { got.note(format!("not an .rvt/.rfa file that can be read: {e}")); return; } };
    let model = match Model::read(&file, &schema) { Ok(m) => m, Err(e) => { got.note(format!("not an .rvt/.rfa file that can be read: {e}")); return; } };
    let level_name = |e: &mitcad_rvt::elements::Element| -> String {
        if let Some(l) = e.level.and_then(|l| model.level(l)) { return l.name.clone(); }
        let base = e.bbox.map(|b| b[2]);
        let below = base.and_then(|z| model.levels.iter().filter(|l| l.elevation <= z + 1e-6).max_by(|a, b| a.elevation.total_cmp(&b.elevation)));
        below.or(model.levels.first()).map(|l| l.name.clone()).unwrap_or_default()
    };
    let colours: HashMap<i64, [f64; 3]> = model.materials.iter().filter_map(|m| m.color.map(|c| (m.id, [c[0] as f64 / 255.0, c[1] as f64 / 255.0, c[2] as f64 / 255.0]))).collect();
    // (An element's material: a parameter of it or of its type that names a material with a colour.)
    let material_of = |e: &mitcad_rvt::elements::Element| -> Option<[f64; 3]> {
        // (A wall's, floor's or roof's type: its thickest layer with a coloured material.)
        if let Some(layers) = e.type_id.and_then(|t| model.building.structures.get(&t)) {
            let mut ls: Vec<_> = layers.iter().filter(|l| l.material.is_some_and(|m| colours.contains_key(&m))).collect();
            ls.sort_by(|a, b| b.width.total_cmp(&a.width));
            if let Some(l) = ls.first() { return l.material.and_then(|m| colours.get(&m).copied()); }
        }
        let ids = e.params.iter().chain(e.type_id.and_then(|t| model.element(t)).map(|t| t.params.iter()).into_iter().flatten());
        for (_, v) in ids {
            if let mitcad_rvt::elements::ParamValue::Element(id) = v { if let Some(c) = colours.get(id) { return Some(*c); } }
        }
        None
    };
    let mut cache = rvt_mesh::Cache::default();
    // Why an element is not brought in by itself, None for one that is.
    let left_out = |e: &mitcad_rvt::elements::Element| -> Option<&'static str> {
        if e.partition.is_none() { Some("no records") }
            else if e.is_type { Some("types") }
            else if e.owner_view.is_some() { Some("view-specific (annotations)") }
            else if e.class.as_deref() == Some("ElementGroup") { Some("groups") }
            else if e.unplaced_owner.is_some() { Some("in a group's definition") }
            else if !e.category.is_some_and(categories::is_model) { Some("not a building element") }
            else { None }
    };
    // (What another element's geometry places that is an element of its own - a stair's runs, a railing's balusters, a
    // rail's supports: brought in once, by itself.)
    let skip: std::collections::HashSet<i64> = model.elements.iter().filter(|e| left_out(e).is_none()).map(|e| e.id).collect();
    // A stair repeated up the storeys: how far up each copy of what belongs to it is, and on which level.
    let copies = |id: i64| -> Vec<(f64, String)> {
        let b = &model.building;
        let mut at = id;
        for _ in 0..6 {
            if let Some(m) = b.multistory.get(&at) {
                let Some(base) = model.level(m.base_level).map(|l| l.elevation) else { return Vec::new() };
                return m.levels.iter().filter_map(|l| model.level(*l)).map(|l| (l.elevation - base, l.name.clone())).filter(|(up, _)| up.abs() > 1e-6).collect();
            }
            match b.owners.get(&at) { Some(o) if *o != at => at = *o, _ => return Vec::new() }
        }
        Vec::new()
    };
    let mut tris_total = 0usize;
    // (A family: its forms, whatever their category, handed over to be built as steps.)
    let family = file.kind == mitcad_rvt::Kind::Family;
    let mut forms = std::collections::HashSet::new();
    if family {
        if let (Ok(declared), Ok(parts)) = (mitcad_rvt::elements::element_table(&file, &schema), file.partitions(&schema)) {
            for f in mitcad_rvt::forms::read(&schema, &declared, &parts) {
                forms.insert(f.id);
                let colour = model.element(f.id).and_then(&material_of);
                got.forms.push(form_json(&f, colour));
            }
        }
        got.count_by("forms", forms.len());
    }
    let mesh_of = |id: i64, cache: &mut rvt_mesh::Cache| -> Vec<f32> {
        match rvt_mesh::element_mesh(&model, id, cache, &skip) {
            Some(Ok(m)) => m.triangles.iter().flatten().flat_map(|&i| m.points[i as usize].map(|c| c as f32)).collect(),
            _ => Vec::new(),
        }
    };
    let here = vec![[1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0]];
    for e in &model.elements {
        if forms.contains(&e.id) {
            let tri = mesh_of(e.id, &mut cache);
            if !tri.is_empty() {
                got.of_form.insert(got.meshes.len(), e.id);
                got.meshes.push((e.display_name(), tri, material_of(e), here.clone()));
            }
            continue;
        }
        // (A family's type: its whole shape, where the file keeps it.)
        if family && e.is_type && e.class.as_deref() == Some("FamilySymbol") {
            let tri = mesh_of(e.id, &mut cache);
            if !tri.is_empty() {
                got.whole.insert(got.meshes.len());
                got.meshes.push((e.type_name.clone().or(e.name.clone()).unwrap_or_else(|| e.display_name()), tri, material_of(e), here.clone()));
            }
        }
        if let Some(w) = left_out(e) { got.count(w); continue; }
        // (A rail's support the rail does not list: an earlier layout's, that nothing places.)
        if model.building.owners.get(&e.id).and_then(|o| model.building.sweeps.get(o)).is_some_and(|r| r.path3d.is_some() && !r.supports.contains(&e.id)) { got.count("supports of an earlier layout"); continue; }
        let mut stored = false;
        let mut tri: Vec<f32> = Vec::new();
        match rvt_mesh::element_mesh(&model, e.id, &mut cache, &skip) {
            Some(Ok(m)) => {
                for t in &m.triangles { for &i in t { let p = m.points[i as usize]; tri.extend(p.iter().map(|&c| c as f32)); } }
            }
            _ => {
                if let Some(ms) = model.meshes.get(&e.id) {
                    for m in ms { for t in &m.triangles { for &i in t { if let Some(p) = m.points.get(i as usize) { tri.extend(p.iter().map(|&c| (c * FOOT_MM) as f32)); } } } }
                }
            }
        }
        stored |= !tri.is_empty();
        if tri.is_empty() {
            // (No geometry kept: a wall or floor from its parameters.)
            let b = &model.building;
            let mut said = Vec::new();
            let base = e.level.and_then(|l| model.level(l)).map(|l| l.elevation).unwrap_or(0.0);
            let made = b.walls.get(&e.id).and_then(|w| rvt_build::wall(&model, b, w, &mut said)).or_else(|| b.slabs.get(&e.id).and_then(|s| rvt_build::slab(b, s).or_else(|| rvt_build::roof(&model, b, s, &mut said))))
                .or_else(|| b.stair_runs.get(&e.id).and_then(|r| rvt_build::stair_run(&model, b, r, e.type_id, base, &mut said)))
                .or_else(|| b.landings.get(&e.id).and_then(|l| rvt_build::landing(&model, b, l, e.type_id, base, &mut said)))
                .or_else(|| b.sweeps.get(&e.id).filter(|s| s.path3d.is_some()).and_then(|s| rvt_build::rail(b, s, &mut said)))
                .or_else(|| b.sweeps.get(&e.id).filter(|s| s.path3d.is_none() && !s.paths.is_empty()).and_then(|s| rvt_build::profile_sweep(b, s, e.bbox, &mut said)))
                .or_else(|| b.instances.get(&e.id).and_then(|i| rvt_build::curtain_part(b, i, e.bbox, &mut said)));
            // (A stair itself: its runs and landings are elements of their own.)
            if made.is_none() && e.class.as_deref() == Some("StairsElement") { got.count("stairs (built as their runs and landings)"); continue; }
            for n in said { if n == "opening cut" { got.count("openings cut"); } else if n.starts_with("roof of ") { got.count("roofs of several slopes"); } else { got.note(n); } }
            if let Some((p, t)) = made {
                for t in &t { for &i in t { tri.extend(p[i as usize].iter().map(|&c| c as f32)); } }
                got.count("built from their parameters");
            }
        }
        if tri.is_empty() { got.count("only a box known (left out)"); continue; }
        tris_total += tri.len() / 9;
        if tris_total > 20_000_000 { got.note("too many triangles: the rest are left out"); break; }
        let level = level_name(e);
        let name = if level.is_empty() { e.display_name() } else { format!("{level} / {}", e.display_name()) };
        got.count("elements");
        // (A rail's and a railing's own geometry holds its copies up the storeys already.)
        let again = if stored && (model.building.sweeps.get(&e.id).is_some_and(|r| r.path3d.is_some()) || e.class.as_deref().is_some_and(|c| c.contains("Railing"))) { Vec::new() } else { copies(e.id) };
        for (up, on) in again {
            tris_total += tri.len() / 9;
            let up = (up * FOOT_MM) as f32;
            let moved: Vec<f32> = tri.iter().enumerate().map(|(i, v)| if i % 3 == 2 { v + up } else { *v }).collect();
            got.count("repeated up the storeys");
            got.meshes.push((format!("{on} / {}", e.display_name()), moved, material_of(e), here.clone()));
        }
        got.meshes.push((name, tri, material_of(e), here.clone()));
    }
    got.count_by("levels", model.levels.len());
    read_links(f, &model.building.links, chain, read, got);
    if got.meshes.is_empty() && got.forms.is_empty() { got.note("no element with a shape: none the file keeps geometry of, nor walls or floors to build"); }
}

/// A family's form as the page takes it, in mm: its kind, box, sketches' curves, yes/no fields and numbers.
fn form_json(f: &mitcad_rvt::forms::Form, colour: Option<[f64; 3]>) -> Value {
    use mitcad_rvt::{building::Curve, elements::FOOT_MM as MM, forms::Kind};
    let at = |p: &[f64; 3]| json!([p[0] * MM, p[1] * MM, p[2] * MM]);
    let curve = |c: &Curve| match c {
        Curve::Line { start, end } => json!({ "k": "line", "a": at(start), "b": at(end) }),
        Curve::Arc { center, x_axis, y_axis, radius, start, end } => json!({ "k": "arc", "c": at(center), "x": x_axis, "y": y_axis, "rx": radius * MM, "ry": radius * MM, "t0": start, "t1": end }),
        Curve::Ellipse { center, x_axis, y_axis, rx, ry, start, end } => json!({ "k": "arc", "c": at(center), "x": x_axis, "y": y_axis, "rx": rx * MM, "ry": ry * MM, "t0": start, "t1": end }),
        Curve::Helix { .. } => json!({ "k": "other" }),
    };
    json!({
        "id": f.id,
        "kind": match f.kind { Kind::Extrusion => "extrusion", Kind::Blend => "blend", Kind::Sweep => "sweep", Kind::SweptBlend => "sweptblend", Kind::Revolution => "revolution" },
        "box": f.bbox.map(|b| b.map(|v| v * MM)),
        "sketches": f.sketches.iter().map(|s| json!({ "field": s.field, "curves": s.curves.iter().map(curve).collect::<Vec<_>>() })).collect::<Vec<_>>(),
        "flags": f.flags, "numbers": f.numbers, "unread": f.unread, "colour": colour,
    })
}

// ---- .sldprt / .sldasm
/// A part's bodies (each pushed once): their indices and names.
fn sw_part(bytes: &[u8], name: &str, configuration: &str, got: &mut Got) -> Vec<(u32, String)> {
    let part = match mitcad_sldprt::PartFile::parse(bytes.to_vec()) {
        Ok(p) => p,
        Err(e) => { got.note(format!("{name}: {e}")); return Vec::new(); }
    };
    let several = part.configurations.len() > 1;
    let config = (!configuration.is_empty()).then(|| part.configuration(configuration)).flatten().or_else(|| part.active()).map(|c| c.id).unwrap_or(0);
    let bodies = part.bodies(config, &mitcad_xt::Options::default());
    for w in bodies.warnings(several) { got.note(format!("{name}: {w}")); }
    let stem = name.rsplit_once('.').map(|x| x.0).unwrap_or(name).to_owned();
    let n = bodies.bodies.iter().filter(|b| b.kind != mitcad_xt::BodyKind::Wire).count();
    bodies.bodies.iter().filter(|b| b.kind != mitcad_xt::BodyKind::Wire).enumerate().map(|(i, b)| {
        let label = if n > 1 { format!("{stem} {}", i + 1) } else { stem.clone() };
        (got.body(label.clone(), &b.body, b.colour), label)
    }).collect()
}

/// A placement (16 numbers, rows on row vectors, metres) as a row-major 4 x 4 on column vectors in mm.
fn sw_matrix(r: &mitcad_sldprt::Reference) -> [f64; 16] {
    let (m, t) = r.placement();
    [m[0][0], m[0][1], m[0][2], t[0] * 1000.0, m[1][0], m[1][1], m[1][2], t[1] * 1000.0, m[2][0], m[2][1], m[2][2], t[2] * 1000.0, 0.0, 0.0, 0.0, 1.0]
}

fn sw_place(f: &Files, tree: &mitcad_sldprt::InstanceTree, model: usize, at: &[f64; 16], path: &str, depth: usize, cache: &mut HashMap<(String, String), Vec<(u32, String)>>, got: &mut Got) {
    if depth > MAX_DEPTH { got.note("sub-assemblies nest too deep: the deepest are left out"); return; }
    for r in &tree.models[model].references {
        if r.suppressed { got.count("suppressed"); continue; }
        if r.hidden { got.count("hidden"); continue; }
        if r.is_virtual { got.count("virtual"); got.note("a component kept inside the assembly (not in a file of its own) is left out"); continue; }
        let Some(sub) = r.model else { got.count("unknown"); continue };
        let Some(file) = tree.models[sub].file.and_then(|i| tree.files.get(i)) else { got.count("unknown"); continue };
        let m = mul(at, &sw_matrix(r));
        let here = format!("{path}{}/", r.instance_name());
        // A sub-assembly whose references the tree holds: placed from them.
        if !tree.models[sub].references.is_empty() {
            sw_place(f, tree, sub, &m, &here, depth + 1, cache, got);
            continue;
        }
        let Some(bytes) = f.get(&file.path) else {
            got.count("missing");
            got.note(format!("not in the .zip: {}", file.file_name()));
            continue;
        };
        if file.kind == mitcad_sldprt::DocKind::Assembly {
            match mitcad_sldprt::AssemblyFile::parse(bytes.clone()) {
                Ok(a) => if let Some(root) = a.tree.root { sw_place(f, &a.tree, root, &m, &here, depth + 1, cache, got) },
                Err(e) => got.note(format!("{}: {e}", file.file_name())),
            }
            continue;
        }
        let key = (file.file_name().to_lowercase(), tree.models[sub].configuration.clone());
        if !cache.contains_key(&key) {
            let made = sw_part(bytes, file.file_name(), &tree.models[sub].configuration, got);
            cache.insert(key.clone(), made);
        }
        for (b, label) in cache[&key].clone() {
            got.place(b, &format!("{here}{label}"), &m);
        }
        got.count("placed");
    }
}

fn read_sw(f: &Files, got: &mut Got) {
    if ext_of(&f.main_name) == "sldasm" {
        let a = match mitcad_sldprt::AssemblyFile::parse(f.main.clone()) { Ok(a) => a, Err(e) => { got.note(format!("not an assembly that can be read: {e}")); return; } };
        let Some(root) = a.tree.root else { got.note("the assembly lists no components"); return };
        let mut cache = HashMap::new();
        sw_place(f, &a.tree, root, &IDENTITY, "", 0, &mut cache, got);
        if f.others.len() <= 1 && got.counts.get("missing").copied().unwrap_or(0) > 0 {
            got.note("an assembly's parts are files of their own: put the assembly and its parts in a .zip and insert that");
        }
        return;
    }
    let made = sw_part(&f.main, &f.main_name, "", got);
    for (b, label) in made { got.place(b, &label, &IDENTITY); }
}

// ---- .ipt / .iam
fn inv_part(bytes: &[u8], name: &str, got: &mut Got) -> Vec<(u32, String)> {
    let ipt = match mitcad_ipt::IptFile::parse(bytes.to_vec()) { Ok(p) => p, Err(e) => { got.note(format!("{name}: {e}")); return Vec::new(); } };
    let records = match ipt.brep_records() { Ok(r) => r, Err(e) => { got.note(format!("{name}: {e}")); return Vec::new(); } };
    let stem = name.rsplit_once('.').map(|x| x.0).unwrap_or(name).to_owned();
    // Every top-level body with faces, of every B-rep record (a body of wires only is no body of the part).
    let blobs: Vec<_> = mitcad_ipt::read_bodies(&records).into_iter().filter_map(|b| match b { Ok(b) => Some(b), Err(e) => { got.note(format!("{name}: {e}")); None } }).collect();
    for b in &blobs { if let Some(t) = &b.truncated { got.note(format!("{name}: the B-rep data ends early ({t})")); } }
    let list: Vec<&mitcad_asm::convert::ConvertedBody> = blobs.iter().flat_map(|b| b.bodies.iter()).filter(|b| b.top_level && !b.body.faces.is_empty()).collect();
    let several = list.len() > 1;
    list.into_iter().enumerate().map(|(i, b)| {
        let label = if several { format!("{stem} {}", i + 1) } else { stem.clone() };
        (got.body(label.clone(), &b.body, None), label)
    }).collect()
}

fn inv_matrix(t: &[[f64; 4]; 4]) -> [f64; 16] {
    let mut m = [0.0; 16];
    for r in 0..4 { for c in 0..4 { m[r * 4 + c] = t[r][c]; } }
    // (cm to mm: the translation.)
    for r in 0..3 { m[r * 4 + 3] *= 10.0; }
    m
}

fn inv_place(f: &Files, bytes: &[u8], at: &[f64; 16], path: &str, depth: usize, cache: &mut HashMap<String, Vec<(u32, String)>>, got: &mut Got) {
    if depth > MAX_DEPTH { got.note("sub-assemblies nest too deep: the deepest are left out"); return; }
    let file = match mitcad_ipt::IptFile::parse(bytes.to_vec()) { Ok(p) => p, Err(e) => { got.note(format!("not an assembly that can be read: {e}")); return; } };
    let asm = match mitcad_ipt::assembly::read(&file) { Ok(a) => a, Err(e) => { got.note(format!("its components could not be read: {e}")); return; } };
    for w in &asm.warnings { got.note(w.clone()); }
    for o in &asm.occurrences {
        if o.suppressed() { got.count("suppressed"); continue; }
        if o.hidden() { got.count("hidden"); continue; }
        let Some(r) = o.reference.and_then(|id| asm.reference(id)) else { got.count("unknown"); continue };
        let m = mul(at, &inv_matrix(&o.transform.unwrap_or([[1.0, 0.0, 0.0, 0.0], [0.0, 1.0, 0.0, 0.0], [0.0, 0.0, 1.0, 0.0], [0.0, 0.0, 0.0, 1.0]])));
        let here = format!("{path}{}/", o.name(Some(r)));
        let Some(sub) = f.get(&r.path) else {
            got.count("missing");
            got.note(format!("not in the .zip: {}", r.file_name()));
            continue;
        };
        if r.is_assembly() {
            let sub = sub.clone();
            inv_place(f, &sub, &m, &here, depth + 1, cache, got);
            continue;
        }
        let key = r.file_name().to_lowercase();
        if !cache.contains_key(&key) {
            let made = inv_part(sub, r.file_name(), got);
            cache.insert(key.clone(), made);
        }
        for (b, label) in cache[&key].clone() { got.place(b, &format!("{here}{label}"), &m); }
        got.count("placed");
    }
}

fn read_inv(f: &Files, got: &mut Got) {
    if ext_of(&f.main_name) == "iam" {
        let mut cache = HashMap::new();
        inv_place(f, &f.main, &IDENTITY, "", 0, &mut cache, got);
        if f.others.len() <= 1 && got.counts.get("missing").copied().unwrap_or(0) > 0 {
            got.note("an assembly's parts are files of their own: put the assembly and its parts in a .zip and insert that");
        }
        return;
    }
    let made = inv_part(&f.main, &f.main_name, got);
    for (b, label) in made { got.place(b, &label, &IDENTITY); }
}

// ---- .3dm
fn rgb(c: u32) -> Option<[f64; 3]> {
    let (r, g, b) = (c & 0xFF, (c >> 8) & 0xFF, (c >> 16) & 0xFF);
    (r | g | b != 0).then(|| [r, g, b].map(|v| f64::from(v) / 255.0))
}

struct Rhino<'a> {
    file: &'a mitcad_3dm::File3dm,
    mm: f64,
    by_id: HashMap<mitcad_3dm::Uuid, usize>,
    /// Each object made once: its body (or mesh index, as `usize::MAX - i`) and name; None: nothing to make.
    made: HashMap<usize, Option<(bool, usize, String)>>,
}

fn rhino_triangles(m: &mitcad_3dm::geom::Mesh, mm: f64) -> Vec<f32> {
    let mut out = Vec::new();
    for t in m.triangles() {
        for i in t { for a in 0..3 { out.push((m.vertices[i as usize][a] * mm) as f32); } }
    }
    out
}

impl Rhino<'_> {
    fn object(&mut self, i: usize, at: &[f64; 16], parent: Option<u32>, path: &str, depth: usize, got: &mut Got) {
        if depth > MAX_DEPTH { got.note("blocks nest too deep (or hold themselves): the deepest are left out"); return; }
        let o = &self.file.objects[i];
        if !(o.attributes.visible && self.file.layer_visible(o.attributes.layer)) { got.count("hidden"); return; }
        use mitcad_3dm::geom::Geometry as G;
        if let G::Instance(r) = &o.geometry {
            let Some(d) = self.file.definitions.iter().find(|d| d.id == r.definition) else { got.count("unknown"); return };
            let mut x = [0.0; 16];
            for a in 0..4 { for b in 0..4 { x[a * 4 + b] = r.xform[a][b]; } }
            for a in 0..3 { x[a * 4 + 3] *= self.mm; }
            let m = mul(at, &x);
            let colour = self.file.object_color(&o.attributes, parent);
            let here = format!("{path}{}/", if d.name.is_empty() { "Block".to_owned() } else { d.name.clone() });
            let ids = d.objects.clone();
            for id in ids {
                if let Some(&j) = self.by_id.get(&id) { self.object(j, &m, colour, &here, depth + 1, got); }
            }
            got.count("block instances");
            return;
        }
        if !self.made.contains_key(&i) {
            let colour = self.file.object_color(&o.attributes, parent).and_then(rgb);
            let layer = self.file.layer_path(o.attributes.layer);
            let name = if !o.attributes.name.is_empty() { o.attributes.name.clone() } else if !layer.is_empty() { layer } else { "Layer".into() };
            let s = self.mm;
            let converted = match &o.geometry {
                G::Brep(b) => Some(Ok(mitcad_3dm::convert::brep_body(b, s))).map(|r: Result<_, String>| r.map(|c| (c, mitcad_3dm::convert::render_mesh(b)))),
                G::Extrusion(e) => Some(mitcad_3dm::convert::extrusion_body(e, s).map(|c| (c, None))),
                G::Surface(srf) => Some(mitcad_3dm::convert::surface_body(srf, s).map(|c| (c, None))),
                G::Mesh(m) => {
                    got.meshes.push((name.clone(), rhino_triangles(m, s), colour, Vec::new()));
                    self.made.insert(i, Some((false, got.meshes.len() - 1, name.clone())));
                    None
                }
                G::Curve(_) => { got.count("curves"); self.made.insert(i, None); None }
                G::SubD(_) => { got.count("SubD"); self.made.insert(i, None); None }
                G::Other(k) => { let _ = k; got.count("other objects"); self.made.insert(i, None); None }
                G::Instance(_) => None,
            };
            if let Some(c) = converted {
                match c {
                    Ok((c, mesh)) if !c.body.faces.is_empty() && c.skipped_faces == 0 => {
                        for issue in c.issues.iter().take(3) { got.note(format!("{name}: {issue}")); }
                        let b = got.body(name.clone(), &c.body, colour);
                        let _ = mesh;
                        self.made.insert(i, Some((true, b as usize, name.clone())));
                    }
                    Ok((c, Some(mesh))) => {
                        got.note(format!("{name}: {} faces could not be made exact - its render mesh comes in", c.skipped_faces.max(1)));
                        got.meshes.push((name.clone(), rhino_triangles(&mesh, s), colour, Vec::new()));
                        self.made.insert(i, Some((false, got.meshes.len() - 1, name.clone())));
                    }
                    Ok(_) => { got.note(format!("{name}: its faces could not be made")); self.made.insert(i, None); }
                    Err(e) => { got.note(format!("{name}: {e}")); self.made.insert(i, None); }
                }
            }
        }
        match self.made.get(&i).cloned().flatten() {
            Some((true, b, name)) => got.place(b as u32, &format!("{path}{name}"), at),
            Some((false, k, _)) => got.meshes[k].3.push(*at),
            None => {}
        }
    }
}

fn read_3dm(f: &Files, got: &mut Got) {
    let file = match mitcad_3dm::File3dm::read(&f.main) { Ok(x) => x, Err(e) => { got.note(format!("not a .3dm file that can be read: {}", e.0)); return; } };
    for w in &file.warnings { got.note(w.0.clone()); }
    if !file.failed.is_empty() { got.note(format!("{} objects could not be read", file.failed.len())); }
    got.unit = file.units.symbol().map(str::to_owned);
    let by_id = file.objects.iter().enumerate().map(|(i, o)| (o.attributes.id, i)).collect();
    let mut r = Rhino { file: &file, mm: if file.units.mm > 0.0 { file.units.mm } else { 1.0 }, by_id, made: HashMap::new() };
    for i in 0..file.objects.len() {
        if file.objects[i].attributes.mode == 3 { continue; }
        r.object(i, &IDENTITY, None, "", 0, got);
    }
}

/// Reads the file: `ext` its extension (a .zip's own is "zip").
pub fn read_cad(ext: &str, name: &str, bytes: Vec<u8>) -> Vec<u8> {
    let mut got = Got::default();
    let files = if ext == "zip" {
        unzip(bytes, &mut got)
    } else {
        Some(Files { main_name: name.to_lowercase(), title: name.to_owned(), main: bytes, others: HashMap::new() })
    };
    if let Some(f) = &files {
        match kind_of(&ext_of(&f.main_name)) {
            Some("xt") => read_xt(f, &mut got),
            Some("sw") => read_sw(f, &mut got),
            Some("inv") => read_inv(f, &mut got),
            Some("3dm") => read_3dm(f, &mut got),
            Some("inside") => read_inside(f, &mut got),
            Some("rvt") => read_rvt(f, &mut got),
            _ => got.note("no file in it this reader takes"),
        }
    } else if got.notes.is_empty() {
        got.note("no file in the .zip this reader takes");
    }
    let mut o = Out(b"F3DB".to_vec());
    o.u32(got.notes.len() as u32);
    for n in &got.notes { o.str(n); }
    o.u32(got.bodies.len() as u32);
    for (name, f) in &got.bodies {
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
    // (No display meshes to tell bodies on show apart: every body here is placed.)
    o.u32(0);
    o.u32(1);
    o.u32(got.placed.len() as u32);
    for (i, name, m) in &got.placed {
        o.u32(*i);
        o.str(name);
        for x in m { o.0.extend_from_slice(&x.to_le_bytes()); }
    }
    let meshes: Vec<Value> = got.meshes.iter().enumerate().filter(|(_, m)| !m.3.is_empty()).map(|(i, (name, tris, colour, at))| json!({ "name": name, "colour": colour, "at": at.iter().map(|m| m.to_vec()).collect::<Vec<_>>(), "count": tris.len() / 9, "form": got.of_form.get(&i), "whole": got.whole.contains(&i) })).collect();
    let counts: serde_json::Map<String, Value> = got.counts.iter().map(|(k, v)| ((*k).to_owned(), Value::from(*v))).collect();
    o.str(&json!({ "colours": got.colours, "meshes": meshes, "counts": counts, "unit": got.unit, "forms": got.forms, "main": files.as_ref().map(|f| f.title.clone()) }).to_string());
    // The meshes' triangles after the JSON, each a count then float32s, in the JSON's order.
    for (_, tris, _, at) in got.meshes.iter().filter(|m| !m.3.is_empty()) {
        let _ = at;
        o.u32(tris.len() as u32);
        for v in tris { o.0.extend_from_slice(&v.to_le_bytes()); }
    }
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

/// Reads the `n` bytes at `p` (from sg_alloc, taken back here), named by the `m` bytes at `q` (its file name, UTF-8,
/// also from sg_alloc); the result is at sg_out_ptr, sg_out_len long.
#[unsafe(no_mangle)]
pub extern "C" fn sg_read_cad(p: *mut u8, n: usize, q: *mut u8, m: usize) -> usize {
    let bytes = unsafe { Vec::from_raw_parts(p, n, n) };
    let name = String::from_utf8_lossy(&unsafe { Vec::from_raw_parts(q, m, m) }).into_owned();
    let ext = ext_of(&name);
    let out = read_cad(&ext, &name, bytes);
    unsafe {
        LAST = out;
        #[allow(static_mut_refs)]
        LAST.len()
    }
}

/// Writes XT from the JSON (UTF-8) at `p`, `n` long (from sg_alloc, taken back here): binary when `text` is 0, else
/// text. The result is at sg_out_ptr: a byte 1 then the file, or a byte 0 then why not (UTF-8).
#[unsafe(no_mangle)]
pub extern "C" fn sg_write_xt(p: *mut u8, n: usize, text: u32) -> usize {
    let bytes = unsafe { Vec::from_raw_parts(p, n, n) };
    let made = serde_json::from_slice::<serde_json::Value>(&bytes).map_err(|e| e.to_string()).and_then(|j| xt_write::write(&j)).and_then(|b| if text != 0 { xt_write::text_form(&b) } else { Ok(b) });
    let out = match made { Ok(b) => { let mut o = vec![1u8]; o.extend(b); o } Err(e) => { let mut o = vec![0u8]; o.extend(e.into_bytes()); o } };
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
