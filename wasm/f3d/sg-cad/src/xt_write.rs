// SPDX-License-Identifier: MIT
//! Writes solids to XT (binary .x_b and text .x_t) from their faces, edges and vertices as the app hands them over
//! (JSON, metres): a body of one or more lumps, each a solid region bounded by its shells (the first its outside, the
//! rest its cavities), every face on a plane, cylinder, cone, sphere, torus or B-surface, every edge a line, circle,
//! ellipse or B-curve. The nodes are written with the readers' own writer ([`mitcad_xt::write`]), as the readers'
//! test files are: a face's fins are chained into loops here (a closed edge alone in its loop is a ring edge, without
//! vertices), each edge has its two fins - the one running its way positive.

use mitcad_xt::read::Value;
use mitcad_xt::schema::node;
use mitcad_xt::write::{Writer, base_node};
use serde_json::Value as J;
use std::collections::HashMap;

fn c(ch: u8) -> Value { Value::Int(i64::from(ch)) }
fn p(i: u32) -> Value { Value::Ptr(i) }
fn v(x: [f64; 3]) -> Value { Value::Vector(x) }

fn vec3(j: &J) -> Result<[f64; 3], String> {
    let a = j.as_array().filter(|a| a.len() == 3).ok_or("a point that is not three numbers")?;
    let mut out = [0.0; 3];
    for k in 0..3 { out[k] = a[k].as_f64().ok_or("a coordinate that is not a number")?; }
    Ok(out)
}
fn num(j: &J, k: &str) -> Result<f64, String> { j[k].as_f64().ok_or_else(|| format!("no number {k}")) }
fn nums(j: &J, k: &str) -> Result<Vec<f64>, String> {
    j[k].as_array().ok_or_else(|| format!("no list {k}"))?.iter().map(|x| x.as_f64().ok_or_else(|| format!("{k}: not a number"))).collect()
}
fn ints(j: &J, k: &str) -> Result<Vec<i64>, String> {
    j[k].as_array().ok_or_else(|| format!("no list {k}"))?.iter().map(|x| x.as_i64().ok_or_else(|| format!("{k}: not an integer"))).collect()
}

struct Ids(u32);
impl Ids { fn next(&mut self) -> u32 { self.0 += 1; self.0 } }

/// A B-spline's nodes: its NURBS node, control points, multiplicities and knots (the B_CURVE / B_SURFACE written by
/// the caller, pointing at the first).
fn nurbs_curve(w: &mut Writer, ids: &mut Ids, j: &J) -> Result<u32, String> {
    let degree = j["degree"].as_i64().ok_or("a B-curve without its degree")?;
    let poles: Vec<[f64; 3]> = j["poles"].as_array().ok_or("a B-curve without poles")?.iter().map(vec3).collect::<Result<_, _>>()?;
    let weights = j["weights"].as_array().map(|_| nums(j, "weights")).transpose()?;
    let (knots, mults) = (nums(j, "knots")?, ints(j, "mults")?);
    let rational = weights.is_some();
    let mut values = Vec::new();
    for (k, q) in poles.iter().enumerate() {
        match &weights { Some(ws) => { let wt = ws[k]; values.extend([q[0] * wt, q[1] * wt, q[2] * wt, wt]); } None => values.extend(q) }
    }
    let (n, verts, km, ks) = (ids.next(), ids.next(), ids.next(), ids.next());
    w.node(base_node(node::NURBS_CURVE, n, &[
        ("degree", Value::Int(degree)), ("n_vertices", Value::Int(poles.len() as i64)), ("vertex_dim", Value::Int(if rational { 4 } else { 3 })),
        ("n_knots", Value::Int(knots.len() as i64)), ("rational", Value::Int(i64::from(rational))),
        ("bspline_vertices", p(verts)), ("knot_mult", p(km)), ("knots", p(ks)),
        // (Closed - its ends one point - though not periodic: told, as a ring edge on it needs.)
        ("closed", Value::Int(i64::from(j["closed"].as_bool() == Some(true)))),
    ]));
    w.node(base_node(node::BSPLINE_VERTICES, verts, &[("vertices", Value::Reals(values))]));
    w.node(base_node(node::KNOT_MULT, km, &[("mult", Value::Ints(mults))]));
    w.node(base_node(node::KNOT_SET, ks, &[("knots", Value::Reals(knots))]));
    Ok(n)
}

fn nurbs_surface(w: &mut Writer, ids: &mut Ids, j: &J) -> Result<u32, String> {
    let deg = |k: &str| j[k].as_i64().ok_or_else(|| format!("a B-surface without {k}"));
    let (nu, nv) = (deg("nu")?, deg("nv")?);
    let poles: Vec<[f64; 3]> = j["poles"].as_array().ok_or("a B-surface without poles")?.iter().map(vec3).collect::<Result<_, _>>()?;
    if poles.len() as i64 != nu * nv { return Err("a B-surface whose poles are not nu × nv".into()); }
    let weights = j["weights"].as_array().map(|_| nums(j, "weights")).transpose()?;
    let rational = weights.is_some();
    let mut values = Vec::new();
    for (k, q) in poles.iter().enumerate() {
        match &weights { Some(ws) => { let wt = ws[k]; values.extend([q[0] * wt, q[1] * wt, q[2] * wt, wt]); } None => values.extend(q) }
    }
    let (uk, um, vk, vm) = (nums(j, "uk")?, ints(j, "um")?, nums(j, "vk")?, ints(j, "vm")?);
    let (n, verts, umi, vmi, uki, vki) = (ids.next(), ids.next(), ids.next(), ids.next(), ids.next(), ids.next());
    w.node(base_node(node::NURBS_SURF, n, &[
        ("u_degree", Value::Int(deg("ud")?)), ("v_degree", Value::Int(deg("vd")?)),
        ("n_u_vertices", Value::Int(nu)), ("n_v_vertices", Value::Int(nv)), ("vertex_dim", Value::Int(if rational { 4 } else { 3 })),
        ("rational", Value::Int(i64::from(rational))), ("n_u_knots", Value::Int(uk.len() as i64)), ("n_v_knots", Value::Int(vk.len() as i64)),
        ("bspline_vertices", p(verts)), ("u_knot_mult", p(umi)), ("v_knot_mult", p(vmi)), ("u_knots", p(uki)), ("v_knots", p(vki)),
        // (Closed round in u or v though not periodic - a surface of revolution made a B-surface: its face has no
        // seam, and a reader needs to know it wraps round.)
        ("u_closed", Value::Int(i64::from(j["uc"].as_bool() == Some(true)))), ("v_closed", Value::Int(i64::from(j["vc"].as_bool() == Some(true)))),
    ]));
    w.node(base_node(node::BSPLINE_VERTICES, verts, &[("vertices", Value::Reals(values))]));
    w.node(base_node(node::KNOT_MULT, umi, &[("mult", Value::Ints(um))]));
    w.node(base_node(node::KNOT_MULT, vmi, &[("mult", Value::Ints(vm))]));
    w.node(base_node(node::KNOT_SET, uki, &[("knots", Value::Reals(uk))]));
    w.node(base_node(node::KNOT_SET, vki, &[("knots", Value::Reals(vk))]));
    Ok(n)
}

fn curve(w: &mut Writer, ids: &mut Ids, j: &J, id: u32, owner: u32) -> Result<(), String> {
    let common = |extra: Vec<(&'static str, Value)>| {
        let mut f = vec![("owner", p(owner)), ("sense", c(b'+'))];
        f.extend(extra);
        f
    };
    match j["t"].as_str().unwrap_or("") {
        "line" => w.node(base_node(node::LINE, id, &common(vec![("pvec", v(vec3(&j["p"])?)), ("direction", v(vec3(&j["d"])?))]))),
        "circle" => w.node(base_node(node::CIRCLE, id, &common(vec![("centre", v(vec3(&j["c"])?)), ("normal", v(vec3(&j["n"])?)), ("x_axis", v(vec3(&j["x"])?)), ("radius", Value::Real(num(j, "r")?))]))),
        "ellipse" => w.node(base_node(node::ELLIPSE, id, &common(vec![("centre", v(vec3(&j["c"])?)), ("normal", v(vec3(&j["n"])?)), ("x_axis", v(vec3(&j["x"])?)), ("major_radius", Value::Real(num(j, "a")?)), ("minor_radius", Value::Real(num(j, "b")?))]))),
        "bspline" => { let n = nurbs_curve(w, ids, j)?; w.node(base_node(node::B_CURVE, id, &common(vec![("nurbs", p(n))]))) }
        other => return Err(format!("an edge on a curve of kind {other:?}")),
    }
    Ok(())
}

fn surface(w: &mut Writer, ids: &mut Ids, j: &J, id: u32, owner: u32) -> Result<(), String> {
    let common = |extra: Vec<(&'static str, Value)>| {
        let mut f = vec![("owner", p(owner)), ("sense", c(b'+'))];
        f.extend(extra);
        f
    };
    match j["t"].as_str().unwrap_or("") {
        "plane" => w.node(base_node(node::PLANE, id, &common(vec![("pvec", v(vec3(&j["p"])?)), ("normal", v(vec3(&j["n"])?)), ("x_axis", v(vec3(&j["x"])?))]))),
        "cylinder" => w.node(base_node(node::CYLINDER, id, &common(vec![("pvec", v(vec3(&j["p"])?)), ("axis", v(vec3(&j["a"])?)), ("radius", Value::Real(num(j, "r")?)), ("x_axis", v(vec3(&j["x"])?))]))),
        "cone" => w.node(base_node(node::CONE, id, &common(vec![("pvec", v(vec3(&j["p"])?)), ("axis", v(vec3(&j["a"])?)), ("radius", Value::Real(num(j, "r")?)), ("sin_half_angle", Value::Real(num(j, "sin")?)), ("cos_half_angle", Value::Real(num(j, "cos")?)), ("x_axis", v(vec3(&j["x"])?))]))),
        "sphere" => w.node(base_node(node::SPHERE, id, &common(vec![("centre", v(vec3(&j["c"])?)), ("radius", Value::Real(num(j, "r")?)), ("axis", v(vec3(&j["a"])?)), ("x_axis", v(vec3(&j["x"])?))]))),
        "torus" => w.node(base_node(node::TORUS, id, &common(vec![("centre", v(vec3(&j["c"])?)), ("axis", v(vec3(&j["a"])?)), ("major_radius", Value::Real(num(j, "R")?)), ("minor_radius", Value::Real(num(j, "r")?)), ("x_axis", v(vec3(&j["x"])?))]))),
        "bspline" => { let n = nurbs_surface(w, ids, j)?; w.node(base_node(node::B_SURFACE, id, &common(vec![("nurbs", p(n))]))) }
        other => return Err(format!("a face on a surface of kind {other:?}")),
    }
    Ok(())
}

/// A face's fins as loops: each a list of (edge, runs its way), chained end to start; an edge whose ends are one
/// vertex, or none, alone in its loop.
fn loops(face: usize, fins: &[(usize, bool)], ends: &[Option<[usize; 2]>]) -> Result<Vec<Vec<(usize, bool)>>, String> {
    let start = |f: &(usize, bool)| ends[f.0].map(|e| if f.1 { e[0] } else { e[1] });
    let end = |f: &(usize, bool)| ends[f.0].map(|e| if f.1 { e[1] } else { e[0] });
    let mut from: HashMap<usize, Vec<usize>> = HashMap::new();
    for (k, f) in fins.iter().enumerate() { if let Some(s) = start(f) { from.entry(s).or_default().push(k); } }
    let mut used = vec![false; fins.len()];
    let mut out = Vec::new();
    for k0 in 0..fins.len() {
        if used[k0] { continue; }
        used[k0] = true;
        let mut l = vec![fins[k0]];
        let Some(first) = start(&fins[k0]) else { out.push(l); continue };
        let mut at = end(&fins[k0]).unwrap_or(first);
        let mut guard = 0;
        while at != first {
            guard += 1;
            if guard > fins.len() { return Err(format!("face {face}: its edges do not close into loops")); }
            let Some(k) = from.get(&at).and_then(|ks| ks.iter().copied().find(|k| !used[*k])) else { return Err(format!("face {face}: its edges do not close into loops")); };
            used[k] = true;
            l.push(fins[k]);
            at = end(&fins[k]).unwrap_or(at);
        }
        out.push(l);
    }
    Ok(out)
}

/// The XT bytes (binary) of the solids described by `desc`.
pub fn write(desc: &J) -> Result<Vec<u8>, String> {
    let mut ids = Ids(0);
    let mut w = Writer::part(false);
    // (One body per body of the app's, each with its own colour; a description of one body alone taken as it is.)
    match desc["bodies"].as_array() {
        Some(list) if !list.is_empty() => for (k, b) in list.iter().enumerate() { body(&mut w, &mut ids, b).map_err(|e| format!("body {}: {e}", k + 1))?; },
        Some(_) => return Err("no bodies".into()),
        None => body(&mut w, &mut ids, desc)?,
    }
    Ok(w.finish())
}

fn body(w: &mut Writer, ids: &mut Ids, desc: &J) -> Result<(), String> {
    let vertices: Vec<[f64; 3]> = desc["vertices"].as_array().ok_or("no vertices")?.iter().map(vec3).collect::<Result<_, _>>()?;
    let edges = desc["edges"].as_array().ok_or("no edges")?;
    let faces = desc["faces"].as_array().ok_or("no faces")?;
    let lumps = desc["lumps"].as_array().filter(|l| !l.is_empty()).ok_or("no solids")?;
    // Each edge's vertices (start, end), None for a ring edge; one whose ends are one vertex used by nothing else
    // made a ring edge too.
    let mut ends: Vec<Option<[usize; 2]>> = Vec::new();
    for e in edges {
        ends.push(match e["v"].as_array() {
            Some(a) if a.len() == 2 => Some([a[0].as_u64().ok_or("a bad vertex")? as usize, a[1].as_u64().ok_or("a bad vertex")? as usize]),
            _ => None,
        });
    }
    for e in ends.iter().flatten() { if e[0] >= vertices.len() || e[1] >= vertices.len() { return Err("an edge's vertex out of range".into()); } }
    let mut uses = vec![0usize; vertices.len()];
    for e in ends.iter().flatten() { uses[e[0]] += 1; uses[e[1]] += 1; }
    for e in ends.iter_mut() { if let Some([a, b]) = *e && a == b && uses[a] == 2 { *e = None; } }
    // The faces' fins and loops.
    let mut face_fins: Vec<Vec<(usize, bool)>> = Vec::new();
    for f in faces {
        let list = f["fins"].as_array().ok_or("a face without fins")?;
        let mut fins = Vec::new();
        for x in list {
            let a = x.as_array().filter(|a| a.len() == 2).ok_or("a bad fin")?;
            let e = a[0].as_u64().ok_or("a bad fin")? as usize;
            if e >= edges.len() { return Err("a fin's edge out of range".into()); }
            fins.push((e, a[1].as_bool().ok_or("a bad fin")?));
        }
        face_fins.push(fins);
    }
    let face_loops: Vec<Vec<Vec<(usize, bool)>>> = face_fins.iter().enumerate().map(|(i, f)| loops(i, f, &ends)).collect::<Result<_, _>>()?;
    // Each edge's two fins (face, loop, index), the first running its way.
    let mut edge_fins: Vec<Vec<(usize, usize, usize, bool)>> = vec![Vec::new(); edges.len()];
    for (fi, ls) in face_loops.iter().enumerate() { for (li, l) in ls.iter().enumerate() { for (k, (e, fwd)) in l.iter().enumerate() { edge_fins[*e].push((fi, li, k, *fwd)); } } }
    for (e, fs) in edge_fins.iter_mut().enumerate() {
        if fs.is_empty() { continue; }
        if fs.len() != 2 { return Err(format!("edge {e} bounds {} faces (two make a closed solid)", fs.len())); }
        if fs[0].3 == fs[1].3 { return Err(format!("edge {e}: both its faces run it the same way (a face turned inside out)")); }
        if !fs[0].3 { fs.swap(0, 1); }
    }
    // Which lump and shell each face is in.
    let body = ids.next();
    let outer_void = ids.next();
    struct Shell { id: u32, region: u32, faces: Vec<usize>, front: u32 }
    let mut regions: Vec<(u32, u8)> = vec![(outer_void, b'V')];
    let mut solid_shells: Vec<Shell> = Vec::new();
    let mut void_shells: Vec<(u32, u32, Vec<usize>)> = Vec::new();
    let mut face_shell: Vec<Option<(u32, u32)>> = vec![None; faces.len()];
    for lump in lumps {
        let shells = lump["shells"].as_array().filter(|s| !s.is_empty()).ok_or("a solid without shells")?;
        let region = ids.next();
        regions.push((region, b'S'));
        let mut cavities = Vec::new();
        for (k, s) in shells.iter().enumerate() {
            let list: Vec<usize> = s.as_array().ok_or("a bad shell")?.iter().map(|x| x.as_u64().map(|u| u as usize).ok_or("a bad face")).collect::<Result<_, _>>()?;
            if list.iter().any(|f| *f >= faces.len()) { return Err("a shell's face out of range".into()); }
            let (void_region, void_shell) = if k == 0 { (outer_void, ids.next()) } else { let r = ids.next(); cavities.push((r, b'V')); (r, ids.next()) };
            let shell = ids.next();
            for f in &list {
                if face_shell[*f].is_some() { return Err(format!("face {f} in two shells")); }
                face_shell[*f] = Some((shell, void_shell));
            }
            void_shells.push((void_shell, void_region, list.clone()));
            solid_shells.push(Shell { id: shell, region, faces: list, front: void_shell });
        }
        regions.extend(cavities);
    }
    if face_shell.iter().any(|s| s.is_none()) { return Err("a face in no shell".into()); }
    // Node ids.
    let face_ids: Vec<u32> = (0..faces.len()).map(|_| ids.next()).collect();
    let surface_ids: Vec<u32> = (0..faces.len()).map(|_| ids.next()).collect();
    let loop_ids: Vec<Vec<u32>> = face_loops.iter().map(|ls| ls.iter().map(|_| ids.next()).collect()).collect();
    let fin_ids: Vec<Vec<Vec<u32>>> = face_loops.iter().map(|ls| ls.iter().map(|l| l.iter().map(|_| ids.next()).collect()).collect()).collect();
    let edge_ids: Vec<u32> = (0..edges.len()).map(|_| ids.next()).collect();
    let curve_ids: Vec<u32> = (0..edges.len()).map(|_| ids.next()).collect();
    let vertex_ids: Vec<u32> = (0..vertices.len()).map(|_| ids.next()).collect();
    let point_ids: Vec<u32> = (0..vertices.len()).map(|_| ids.next()).collect();
    // The faces' colours (an attribute each, of one definition), the body's own one too.
    let colour_def = ids.next();
    let colour_name = ids.next();
    let mut coloured = false;
    let attribute = |w: &mut Writer, ids: &mut Ids, owner: u32, rgb: &Vec<J>| -> u32 {
        let (att, vals) = (ids.next(), ids.next());
        w.node(base_node(node::ATTRIBUTE, att, &[("definition", p(colour_def)), ("owner", p(owner)), ("fields", Value::Ptrs(vec![vals]))]));
        w.node(base_node(node::REAL_VALUES, vals, &[("values", Value::Reals(rgb.iter().map(|x| x.as_f64().unwrap_or(0.5)).collect()))]));
        att
    };
    // The body, its regions and shells.
    let mut body_fields = vec![("body_type", Value::Int(1)), ("region", p(outer_void)), ("owner", p(0))];
    if let Some(rgb) = desc["colour"].as_array().filter(|a| a.len() == 3) {
        body_fields.push(("attributes_groups", p(attribute(w, ids, body, rgb))));
        coloured = true;
    }
    w.node(base_node(node::BODY, body, &body_fields));
    let region_shells = |r: u32| -> Vec<u32> {
        let mut s: Vec<u32> = void_shells.iter().filter(|x| x.1 == r).map(|x| x.0).collect();
        s.extend(solid_shells.iter().filter(|x| x.region == r).map(|x| x.id));
        s
    };
    for (k, (r, kind)) in regions.iter().enumerate() {
        let shells = region_shells(*r);
        w.node(base_node(node::REGION, *r, &[
            ("body", p(body)), ("next", p(regions.get(k + 1).map_or(0, |x| x.0))), ("previous", p(if k > 0 { regions[k - 1].0 } else { 0 })),
            ("shell", p(shells.first().copied().unwrap_or(0))), ("type", c(*kind)),
        ]));
        for (j, s) in shells.iter().enumerate() {
            let next = p(shells.get(j + 1).copied().unwrap_or(0));
            if let Some(vs) = void_shells.iter().find(|x| x.0 == *s) {
                w.node(base_node(node::SHELL, *s, &[("region", p(*r)), ("next", next), ("front_face", p(face_ids[vs.2[0]]))]));
            } else if let Some(ss) = solid_shells.iter().find(|x| x.id == *s) {
                w.node(base_node(node::SHELL, *s, &[("body", p(body)), ("region", p(*r)), ("next", next), ("face", p(face_ids[ss.faces[0]]))]));
            }
        }
    }
    // Faces, their surfaces, loops and fins.
    for (fi, f) in faces.iter().enumerate() {
        let (back, front) = face_shell[fi].unwrap();
        let ss = solid_shells.iter().find(|x| x.id == back).unwrap();
        let k = ss.faces.iter().position(|x| *x == fi).unwrap();
        let next = ss.faces.get(k + 1).map_or(0, |x| face_ids[*x]);
        let _ = ss.front;
        let vs = void_shells.iter().find(|x| x.0 == front).unwrap();
        let kf = vs.2.iter().position(|x| *x == fi).unwrap();
        let next_front = vs.2.get(kf + 1).map_or(0, |x| face_ids[*x]);
        let mut fields = vec![
            ("loop", p(loop_ids[fi].first().copied().unwrap_or(0))), ("shell", p(back)), ("front_shell", p(front)),
            ("surface", p(surface_ids[fi])), ("sense", c(if f["sense"].as_str() == Some("-") { b'-' } else { b'+' })),
            ("next", p(next)), ("next_front", p(next_front)), ("node_id", Value::Int(i64::from(face_ids[fi]))),
        ];
        if let Some(rgb) = f["colour"].as_array().filter(|a| a.len() == 3) {
            fields.push(("attributes_groups", p(attribute(w, ids, face_ids[fi], rgb))));
            coloured = true;
        }
        w.node(base_node(node::FACE, face_ids[fi], &fields));
        surface(w, ids, &f["surface"], surface_ids[fi], face_ids[fi]).map_err(|e| format!("face {fi}: {e}"))?;
        for (li, l) in face_loops[fi].iter().enumerate() {
            w.node(base_node(node::LOOP, loop_ids[fi][li], &[("fin", p(fin_ids[fi][li][0])), ("face", p(face_ids[fi])), ("next", p(loop_ids[fi].get(li + 1).copied().unwrap_or(0)))]));
            let n = l.len();
            for (k, (e, fwd)) in l.iter().enumerate() {
                let other = edge_fins[*e].iter().find(|x| !(x.0 == fi && x.1 == li && x.2 == k)).map(|x| fin_ids[x.0][x.1][x.2]).unwrap_or(0);
                let vertex = ends[*e].map_or(0, |ab| vertex_ids[if *fwd { ab[1] } else { ab[0] }]);
                w.node(base_node(node::FIN, fin_ids[fi][li][k], &[
                    ("loop", p(loop_ids[fi][li])), ("forward", p(fin_ids[fi][li][(k + 1) % n])), ("backward", p(fin_ids[fi][li][(k + n - 1) % n])),
                    ("vertex", p(vertex)), ("other", p(other)), ("edge", p(edge_ids[*e])), ("sense", c(if *fwd { b'+' } else { b'-' })),
                ]));
            }
        }
    }
    if coloured {
        w.node(base_node(node::ATTRIB_DEF, colour_def, &[("identifier", p(colour_name)), ("type_id", Value::Int(8001)), ("fields", Value::Ints(vec![2]))]));
        w.node(base_node(node::ATT_DEF_ID, colour_name, &[("string", Value::Text("SDL/TYSA_COLOUR".into()))]));
    }
    for (e, j) in edges.iter().enumerate() {
        let Some(positive) = edge_fins[e].first() else { continue };
        w.node(base_node(node::EDGE, edge_ids[e], &[("fin", p(fin_ids[positive.0][positive.1][positive.2])), ("curve", p(curve_ids[e])), ("owner", p(body)), ("node_id", Value::Int(i64::from(edge_ids[e])))]));
        curve(w, ids, &j["curve"], curve_ids[e], edge_ids[e]).map_err(|x| format!("edge {e}: {x}"))?;
    }
    for (k, q) in vertices.iter().enumerate() {
        if uses[k] == 0 || !ends.iter().flatten().any(|e| e[0] == k || e[1] == k) { continue; }
        w.node(base_node(node::VERTEX, vertex_ids[k], &[("point", p(point_ids[k])), ("owner", p(body))]));
        w.node(base_node(node::POINT, point_ids[k], &[("owner", p(vertex_ids[k])), ("pvec", v(*q))]));
    }
    Ok(())
}

/// XT text (.x_t) of XT binary data written by [`write`].
pub fn text_form(binary: &[u8]) -> Result<Vec<u8>, String> {
    use mitcad_xt::schema::FieldType;
    let x = mitcad_xt::XtFile::parse(binary).map_err(|e| format!("{e:?}"))?;
    let mut t = String::new();
    t += &format!("T{} {}{} {}0 ", x.header.modeller.len(), x.header.modeller, x.header.schema.len(), x.header.schema);
    let real = |t: &mut String, v: f64| if mitcad_xt::read::is_null(v) { t.push('?') } else { *t += &format!("{v:?} ") };
    for n in &x.nodes {
        let s = &x.schemas[&n.node_type];
        t += &format!("{} ", n.node_type);
        if s.variable() {
            let len = match n.values.last() {
                Some(Value::Ints(v)) => v.len(), Some(Value::Reals(v)) => v.len(), Some(Value::Ptrs(v)) => v.len(),
                Some(Value::Vectors(v)) => v.len(), Some(Value::Text(v)) => v.len(), _ => 0,
            };
            t += &format!("{len} ");
        }
        t += &format!("{} ", n.index);
        for (f, val) in s.fields.iter().zip(&n.values) {
            let one = |t: &mut String, i: i64| match f.ty {
                FieldType::Char => t.push(char::from(i as u8)),
                FieldType::Logical => t.push(if i != 0 { 'T' } else { 'F' }),
                _ => *t += &format!("{i} "),
            };
            match val {
                Value::Int(i) => one(&mut t, *i),
                Value::Ptr(q) => t += &format!("{q} "),
                Value::Real(r) => real(&mut t, *r),
                Value::Vector(w) => if mitcad_xt::read::is_null(w[0]) { t.push('?') } else { for c in w { real(&mut t, *c) } },
                Value::Reals(w) => for c in w { real(&mut t, *c) },
                Value::Ints(w) => for i in w { one(&mut t, *i) },
                Value::Ptrs(w) => for q in w { t += &format!("{q} ") },
                Value::Vectors(w) => for u in w { for c in u { real(&mut t, *c) } },
                Value::Text(s) => t += s,
                Value::Absent => {}
            }
        }
    }
    t += "1 0 ";
    let mut out = String::from("**ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz**************************\n**PARASOLID !\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~0123456789**************************\n**PART1;\nFORMAT=text;\nGUISE=transmit;\n**PART2;\nSCH=");
    out += &x.header.schema;
    out += ";\nUSFLD_SIZE=0;\n**PART3;\n**END_OF_HEADER*****************************************************************\n";
    let chars: Vec<char> = t.chars().collect();
    for line in chars.chunks(80) {
        out.extend(line);
        out.push('\n');
    }
    Ok(out.into_bytes())
}
