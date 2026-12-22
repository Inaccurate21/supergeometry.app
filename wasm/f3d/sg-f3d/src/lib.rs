//! .f3d bodies for the browser: the file's bytes in, each body's flat B-rep out (one buffer, read by TypeScript).
use mitcad_asm::{convert, flat::FlatBody, read_blob};
use mitcad_f3d_file::F3dFile;
use mitcad_f3d_file::ogs;

/// Little-endian writer of the output buffer.
struct Out(Vec<u8>);
impl Out {
    fn u32(&mut self, v: u32) { self.0.extend_from_slice(&v.to_le_bytes()); }
    fn i32s(&mut self, v: &[i32]) { self.u32(v.len() as u32); for x in v { self.0.extend_from_slice(&x.to_le_bytes()); } }
    fn f64s(&mut self, v: &[f64]) { self.u32(v.len() as u32); for x in v { self.0.extend_from_slice(&x.to_le_bytes()); } }
    fn u32s(&mut self, v: &[u32]) { self.u32(v.len() as u32); for x in v { self.u32(*x); } }
    fn str(&mut self, s: &str) { self.u32(s.len() as u32); self.0.extend_from_slice(s.as_bytes()); }
}

/// The whole file read: "F3DB", a list of messages, then the bodies. Each body: its blob's name, then the flat arrays.
pub fn read_f3d(bytes: Vec<u8>) -> Vec<u8> {
    let mut o = Out(b"F3DB".to_vec());
    let mut notes: Vec<String> = Vec::new();
    let mut bodies: Vec<(String, FlatBody)> = Vec::new();
    // The display meshes saved with the file (the bodies on show): each one's box and volume, in millimetres.
    let mut shown: Vec<([f64; 6], f64)> = Vec::new();
    match F3dFile::from_bytes(bytes) {
        Err(e) => notes.push(format!("not an .f3d file: {e}")),
        Ok(doc) => {
            // An .f3z package: the designs in it, the root one first, each read as an .f3d (named after it).
            let docs = doc.documents();
            if docs.is_empty() {
                read_doc(&doc, "", &mut bodies, &mut notes, &mut shown);
            } else {
                let root = doc.root_document();
                let mut docs = docs;
                docs.sort_by_key(|d| Some(d) != root.as_ref());
                notes.push(format!("package: {} designs", docs.len()));
                for d in &docs {
                    match doc.read_large(d).map_err(|e| e.to_string()).and_then(|b| F3dFile::from_bytes(b).map_err(|e| e.to_string())) {
                        Ok(inner) => read_doc(&inner, &format!("{d}/"), &mut bodies, &mut notes, &mut shown),
                        Err(e) => notes.push(format!("{d}: {e}")),
                    }
                }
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

/// One design's current bodies (and its display meshes' boxes), its blob names after `prefix`.
fn read_doc(doc: &F3dFile, prefix: &str, bodies: &mut Vec<(String, FlatBody)>, notes: &mut Vec<String>, shown: &mut Vec<([f64; 6], f64)>) {
    let options = convert::Options::default();
    // The design's current bodies are the top-level bodies of its history blobs (.smbh); the other blobs
    // (.smb) keep sketch profiles and earlier states. A file with no history blob: its blobs' bodies.
    // Only the open design's own asset (not a flat pattern's, nor another asset kept beside it), when it has one.
    let all = doc.body_blobs();
    let active = |b: &mitcad_f3d_file::container::BodyBlob| b.asset == "FusionAssetName[Active]";
    let all: Vec<_> = if all.iter().any(active) { all.into_iter().filter(active).collect() } else { all };
    let any_history = all.iter().any(|b| b.history);
    if let Ok(Some(scene)) = ogs::display_scene(doc) {
        for d in &scene.bodies {
            let st = d.stats();
            shown.push((st.bbox_mm, st.volume_mm3));
        }
    }
    for b in all.into_iter().filter(|b| b.history || !any_history) {
        let data = match doc.read_large(&b.entry) { Ok(d) => d, Err(e) => { notes.push(format!("{}: {e}", b.entry)); continue; } };
        match read_blob(&b.entry, &data, &options) {
            Err(e) => notes.push(format!("{}: {e}", b.entry)),
            Ok(bb) => {
                if let Some(t) = &bb.truncated { notes.push(format!("{}: {t}", b.entry)); }
                for cb in bb.bodies.iter().filter(|c| c.top_level) {
                    for i in &cb.issues { notes.push(format!("{}: {i}", b.entry)); }
                    bodies.push((format!("{prefix}{}", b.entry), FlatBody::from_body(&cb.body)));
                }
            }
        }
    }
}
