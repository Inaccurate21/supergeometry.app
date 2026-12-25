// SPDX-License-Identifier: MIT
//! (superGeometry) Walls and floors of an .rvt that keeps no geometry of them, built from their parameters as
//! MitCad's import does (core/import-rvt: plan.rs, footprint.rs), simplified: a wall is its location curve's band
//! between its faces (its reference faces where they span its type's width, else half its width to either side),
//! from its base up its height; a floor, pad or ceiling is its loops from its top down to its bottom (else its
//! type's width). A straight wall's ends joined to another straight wall are cut along the joint (butt, mitre, a wall
//! ending on another's side); other ends square. A line wall's openings - its doors' and windows' cut loops, its
//! opening elements - are cut through it, and a top attached to roofs or floors follows their lower surface; a
//! footprint roof is its footprint between its slopes' lower and upper planes. Feet in, mm out.
use i_overlay::core::fill_rule::FillRule;
use i_overlay::core::overlay_rule::OverlayRule;
use i_overlay::float::single::SingleFloatOverlay;
use mitcad_rvt::building::{self as bld, Building, Curve, Slab, Wall};
use mitcad_rvt::categories;
use mitcad_rvt::elements::{FOOT_MM, Model};
use std::collections::HashMap;

type P3 = [f64; 3];
pub type Mesh = (Vec<P3>, Vec<[u32; 3]>);

/// Points along a curve (feet): a line's two ends, an arc's every few degrees.
fn along(c: &Curve) -> Vec<P3> {
    let n = match c { Curve::Line { .. } => 1, Curve::Arc { start, end, .. } | Curve::Ellipse { start, end, .. } => (((end - start).abs() / (5f64).to_radians()).ceil() as usize).clamp(2, 128), _ => 32 };
    (0..=n).map(|i| c.at(i as f64 / n as f64)).collect()
}

/// A closed mesh facing out (its triangles turned over when it encloses a negative volume), feet to mm.
fn outward(m: Mesh) -> Mesh {
    let mut m = orient(m);
    for p in &mut m.0 { for c in p.iter_mut() { *c *= FOOT_MM; } }
    m
}

/// A closed mesh facing out (its triangles turned over when it encloses a negative volume).
fn orient(mut m: Mesh) -> Mesh {
    let mut v = 0.0;
    for t in &m.1 {
        let (a, b, c) = (m.0[t[0] as usize], m.0[t[1] as usize], m.0[t[2] as usize]);
        v += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    }
    if v < 0.0 { for t in &mut m.1 { t.swap(1, 2); } }
    m
}

fn dot(a: P3, b: P3) -> f64 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn sub(a: P3, b: P3) -> P3 { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn cross(a: P3, b: P3) -> P3 { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn unit(a: P3) -> Option<P3> { let l = dot(a, a).sqrt(); (l > 1e-12).then(|| [a[0] / l, a[1] / l, a[2] / l]) }

/// What of a closed mesh facing out lies on the plane's lower side (`n·p <= o`), the cut closed by a flat cap facing
/// along `n` (or left open, `cap` false: a cut another piece's matching cut closes).
pub fn clip(m: &Mesh, n: P3, o: f64, cap: bool) -> Mesh {
    const EPS: f64 = 1e-9;
    let d: Vec<f64> = m.0.iter().map(|p| dot(n, *p) - o).collect();
    if d.iter().all(|x| *x <= EPS) { return m.clone(); }
    if d.iter().all(|x| *x > EPS) { return (Vec::new(), Vec::new()); }
    let below = |i: u32| d[i as usize] <= EPS;
    let mut pts = m.0.clone();
    let mut on: Vec<bool> = d.iter().map(|x| x.abs() <= EPS).collect();
    let mut made: HashMap<(u32, u32), u32> = HashMap::new();
    // (Where an edge from a point below to one above crosses: made once, both triangles of the edge share it.)
    let mut cross_at = |a: u32, b: u32, pts: &mut Vec<P3>, on: &mut Vec<bool>| -> u32 {
        let (da, db) = (d[a as usize], d[b as usize]);
        let t = da / (da - db);
        if t.abs() < 1e-12 || da.abs() <= EPS { return a; }
        *made.entry((a.min(b), a.max(b))).or_insert_with(|| {
            let (p, q) = (pts[a as usize], pts[b as usize]);
            pts.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]);
            on.push(true);
            pts.len() as u32 - 1
        })
    };
    let mut tri = Vec::new();
    let mut segs: HashMap<(u32, u32), i32> = HashMap::new();
    for t in &m.1 {
        let mut poly: Vec<u32> = Vec::new();
        for k in 0..3 {
            let (p, q) = (t[k], t[(k + 1) % 3]);
            if below(p) { poly.push(p); }
            if below(p) != below(q) { let c = if below(p) { cross_at(p, q, &mut pts, &mut on) } else { cross_at(q, p, &mut pts, &mut on) }; poly.push(c); }
        }
        poly.dedup();
        while poly.len() > 1 && poly.first() == poly.last() { poly.pop(); }
        // (The polygon's edges in the plane: the cap's edges, the other way round. An edge both ways cancels.)
        // (A polygon of no area - a triangle above with an edge in the plane - has none: its edge is the neighbour's.)
        if poly.len() >= 3 {
            for k in 0..poly.len() {
                let (x, y) = (poly[k], poly[(k + 1) % poly.len()]);
                if x != y && on[x as usize] && on[y as usize] {
                    if let Some(c) = segs.get_mut(&(x, y)) { *c += 1; } else if let Some(c) = segs.get_mut(&(y, x)) { *c -= 1; } else { segs.insert((x, y), 1); }
                }
            }
        }
        if poly.len() >= 3 { for k in 1..poly.len() - 1 { tri.push([poly[0], poly[k], poly[k + 1]]); } }
    }
    if cap {
        // The cap's edges (reversed), chained into loops.
        let mut next: HashMap<u32, Vec<u32>> = HashMap::new();
        for ((x, y), c) in &segs {
            for _ in 0..c.abs() { if *c > 0 { next.entry(*y).or_default().push(*x); } else { next.entry(*x).or_default().push(*y); } }
        }
        let mut loops: Vec<Vec<u32>> = Vec::new();
        let starts: Vec<u32> = next.keys().copied().collect();
        for s0 in starts {
            while next.get(&s0).is_some_and(|v| !v.is_empty()) {
                let mut l = vec![s0];
                let mut at = s0;
                while let Some(nx) = next.get_mut(&at).and_then(|v| v.pop()) {
                    if nx == s0 { break; }
                    l.push(nx);
                    at = nx;
                    if l.len() > pts.len() { break; }
                }
                if l.len() >= 3 { loops.push(l); }
            }
        }
        // Which loops are outlines and which holes: by how many others hold them (in the plane's own axes).
        let u = unit(cross(n, if n[0].abs() < 0.9 { [1.0, 0.0, 0.0] } else { [0.0, 1.0, 0.0] })).unwrap_or([1.0, 0.0, 0.0]);
        let v = cross(n, u);
        let flat = |i: u32| { let p = pts[i as usize]; [dot(p, u), dot(p, v)] };
        let area = |l: &Vec<u32>| (0..l.len()).map(|k| { let (a, b) = (flat(l[k]), flat(l[(k + 1) % l.len()])); a[0] * b[1] - b[0] * a[1] }).sum::<f64>() / 2.0;
        let inside = |p: [f64; 2], l: &Vec<u32>| {
            let mut c = false;
            for k in 0..l.len() {
                let (a, b) = (flat(l[k]), flat(l[(k + 1) % l.len()]));
                if (a[1] > p[1]) != (b[1] > p[1]) && p[0] < a[0] + (p[1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0]) { c = !c; }
            }
            c
        };
        let depth: Vec<usize> = loops.iter().enumerate().map(|(i, l)| { let p = flat(l[0]); loops.iter().enumerate().filter(|(j, k)| *j != i && area(k).abs() > area(l).abs() && inside(p, k)).count() }).collect();
        for (i, l) in loops.iter().enumerate().filter(|(i, _)| depth[*i] % 2 == 0) {
            let holes: Vec<Vec<u32>> = loops.iter().enumerate().filter(|(j, h)| depth[*j] == depth[i] + 1 && inside(flat(h[0]), l)).map(|(_, h)| h.clone()).collect();
            for t in crate::rvt_mesh::triangulate_rings(&pts, l, &holes) {
                let (a, b, c) = (pts[t[0] as usize], pts[t[1] as usize], pts[t[2] as usize]);
                tri.push(if dot(cross(sub(b, a), sub(c, a)), n) >= 0.0 { t } else { [t[0], t[2], t[1]] });
            }
        }
    }
    (pts, tri)
}

/// Shapes (each an outline, then its holes) in a plane's axes `x`, `y` from `origin`, from `w0` to `w1` along `z`:
/// a closed prism facing out.
fn prism(shapes: &[Vec<Vec<[f64; 2]>>], origin: P3, x: P3, y: P3, z: P3, w0: f64, w1: f64) -> Mesh {
    let at = |p: [f64; 2], w: f64| [0, 1, 2].map(|k| origin[k] + x[k] * p[0] + y[k] * p[1] + z[k] * w);
    let mut all: Vec<P3> = Vec::new();
    let mut tri: Vec<[u32; 3]> = Vec::new();
    for shape in shapes {
        let rings: Vec<&Vec<[f64; 2]>> = shape.iter().filter(|r| r.len() >= 3).collect();
        if rings.is_empty() { continue; }
        let base = all.len() as u32;
        let mut pts: Vec<P3> = Vec::new();
        let mut idx: Vec<Vec<u32>> = Vec::new();
        for r in &rings { let s = pts.len() as u32; for p in r.iter() { pts.push(at(*p, w0)); } idx.push((s..pts.len() as u32).collect()); }
        let caps = crate::rvt_mesh::triangulate_rings(&pts, &idx[0], &idx[1..]);
        let n = pts.len() as u32;
        all.extend(pts.iter().copied());
        all.extend(rings.iter().flat_map(|r| r.iter().map(|p| at(*p, w1))));
        let mut edges: HashMap<(u32, u32), i32> = HashMap::new();
        for t in &caps {
            tri.push([t[0] + base, t[1] + base, t[2] + base]);
            tri.push([t[0] + n + base, t[2] + n + base, t[1] + n + base]);
            for k in 0..3 { *edges.entry((t[k], t[(k + 1) % 3])).or_default() += 1; }
        }
        for (a, b) in edges.keys().filter(|(a, b)| !edges.contains_key(&(*b, *a))) {
            let (a, b) = (a + base, b + base);
            tri.push([b, a, a + n]);
            tri.push([b, a + n, b + n]);
        }
    }
    orient((all, tri))
}

/// What an insert's void geometry (its type's bodies, placed by `t`) cuts from a wall, in its side view (`view`): the
/// bodies' outline seen square to the wall (`n`, at the insert) - so long as each is a prism along `n` (every face square
/// to it or along it) reaching through the wall (`across` it from the first to the second of `through`). Else why not.
fn void_cut(s: &bld::Symbol, t: &[f64; 12], view: &dyn Fn(P3) -> [f64; 2], n: P3, across: &dyn Fn(P3) -> f64, through: (f64, f64)) -> Result<Vec<Vec<[f64; 2]>>, String> {
    let mut caps: Vec<Vec<[f64; 2]>> = Vec::new();
    for solid in &s.cut_solids {
        let (pts, tris) = crate::rvt_mesh::solid_mesh(solid).map_err(|e| format!("did not read: {e}"))?;
        let pts: Vec<P3> = pts.iter().map(|p| bld::apply(t, *p)).collect();
        let (mut a0, mut a1) = (f64::INFINITY, f64::NEG_INFINITY);
        for p in &pts { let a = across(*p); a0 = a0.min(a); a1 = a1.max(a); }
        if a0 > through.0 + 1e-6 || a1 < through.1 - 1e-6 { return Err("does not reach through the wall".into()); }
        for tri in &tris {
            let [a, b, c] = tri.map(|i| pts[i as usize]);
            let Some(m) = unit(cross(sub(b, a), sub(c, a))) else { continue };
            let k = dot(m, n);
            if k.abs() < 1e-6 { continue; }
            if k.abs() < 1.0 - 1e-6 { return Err("is no prism square through the wall".into()); }
            if k > 0.0 { caps.push(vec![view(a), view(b), view(c)]); }
        }
    }
    let shapes: Vec<Vec<Vec<[f64; 2]>>> = caps.overlay(&Vec::<Vec<[f64; 2]>>::new(), OverlayRule::Subject, FillRule::NonZero);
    let mut out = Vec::new();
    for shape in shapes {
        if shape.len() > 1 { return Err("has a hole through it (the wall would stand inside its cut)".into()); }
        out.extend(shape.into_iter().filter(|r| r.len() >= 3));
    }
    if out.is_empty() { return Err("cuts nothing".into()); }
    Ok(out)
}

/// Shapes (each an outline, then its holes) in an unrolled side view, cut into strips at `cuts` along its first axis
/// and bent back by `place` (a view point and an offset across to the plan), from `w0` to `w1` across: a closed mesh.
/// (Strips a few degrees wide keep each triangle close to the curved wall; the strips' shared edges meet, so only
/// the shapes' own boundary gets sides.)
fn bent_prism(shapes: &[Vec<Vec<[f64; 2]>>], cuts: &[f64], place: &dyn Fn([f64; 2], f64) -> P3, w0: f64, w1: f64) -> Mesh {
    let mut flat: Vec<[f64; 2]> = Vec::new();
    let mut keys: HashMap<(i64, i64), u32> = HashMap::new();
    let tol = 1e-7;
    // (A point on a cut snapped onto it exactly; points the same within `tol` taken once.)
    let mut index = |p: [f64; 2]| -> u32 {
        let mut p = p;
        for c in cuts { if (p[0] - c).abs() < 1e-6 { p[0] = *c; } }
        let k = ((p[0] / tol).round() as i64, (p[1] / tol).round() as i64);
        for dk in [(0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)] {
            if let Some(i) = keys.get(&(k.0 + dk.0, k.1 + dk.1)) { return *i; }
        }
        flat.push(p);
        keys.insert(k, flat.len() as u32 - 1);
        flat.len() as u32 - 1
    };
    let mut caps: Vec<[u32; 3]> = Vec::new();
    let mut all_rings: Vec<Vec<Vec<u32>>> = Vec::new();
    let zs = shapes.iter().flatten().flatten().map(|p| p[1]);
    let (zlo, zhi) = zs.fold((f64::INFINITY, f64::NEG_INFINITY), |(a, b), z| (a.min(z), b.max(z)));
    let (zlo, zhi) = (zlo - 1.0, zhi + 1.0);
    for k in 0..cuts.len().saturating_sub(1) {
        let (u0, u1) = (cuts[k], cuts[k + 1]);
        // (Just past the shapes' own height: a strip reaching far beyond them made the overlay's grid coarse.)
        let strip = vec![[u0, zlo], [u1, zlo], [u1, zhi], [u0, zhi]];
        for shape in shapes {
            let pieces: Vec<Vec<Vec<[f64; 2]>>> = shape.overlay(&[strip.clone()], OverlayRule::Intersect, FillRule::NonZero);
            for piece in pieces {
                let rings: Vec<Vec<u32>> = piece.iter().filter(|r| r.len() >= 3).map(|r| {
                    let mut ids: Vec<u32> = r.iter().map(|p| index(*p)).collect();
                    ids.dedup();
                    while ids.len() > 1 && ids.first() == ids.last() { ids.pop(); }
                    ids
                }).filter(|r| r.len() >= 3).collect();
                if !rings.is_empty() { all_rings.push(rings); }
            }
        }
    }
    let pts: Vec<P3> = flat.iter().map(|p| [p[0], p[1], 0.0]).collect();
    for rings in &all_rings {
        for t in crate::rvt_mesh::triangulate_rings(&pts, &rings[0], &rings[1..]) {
            let (a, b, c) = (pts[t[0] as usize], pts[t[1] as usize], pts[t[2] as usize]);
            // (Turned the same way: counter-clockwise in the view.)
            caps.push(if (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) >= 0.0 { t } else { [t[0], t[2], t[1]] });
        }
    }
    let n = flat.len() as u32;
    let mut all: Vec<P3> = flat.iter().map(|p| place(*p, w0)).collect();
    all.extend(flat.iter().map(|p| place(*p, w1)));
    let mut tri: Vec<[u32; 3]> = Vec::new();
    let mut edges: HashMap<(u32, u32), i32> = HashMap::new();
    for t in &caps {
        tri.push([t[0], t[2], t[1]]);
        tri.push([t[0] + n, t[1] + n, t[2] + n]);
        for k in 0..3 { *edges.entry((t[k], t[(k + 1) % 3])).or_default() += 1; }
    }
    for (a, b) in edges.keys().filter(|(a, b)| !edges.contains_key(&(*b, *a))) {
        tri.push([*a, *b, b + n]);
        tri.push([*a, b + n, a + n]);
    }
    orient((all, tri))
}

/// A plane's height over a point of the plan.
fn height_at(n: P3, o: f64, x: f64, y: f64) -> f64 { (o - n[0] * x - n[1] * y) / n[2] }

/// A band between two polylines of the same length (`a` one side, `b` the other) from z0 to z1: a closed prism.
fn band(a: &[[f64; 2]], b: &[[f64; 2]], z0: f64, z1: f64) -> Mesh {
    let n = a.len();
    let mut pts = Vec::with_capacity(4 * n);
    for (s, z) in [(a, z0), (b, z0), (a, z1), (b, z1)] { for p in s { pts.push([p[0], p[1], z]); } }
    let (ab, bb, at, bt) = (0u32, n as u32, 2 * n as u32, 3 * n as u32);
    let mut tri = Vec::new();
    let mut quad = |p: u32, q: u32, r: u32, s: u32| { tri.push([p, q, r]); tri.push([p, r, s]); };
    for i in 0..n as u32 - 1 {
        quad(ab + i, ab + i + 1, at + i + 1, at + i); // side a
        quad(bb + i, bt + i, bt + i + 1, bb + i + 1); // side b
        quad(ab + i, bb + i, bb + i + 1, ab + i + 1); // bottom
        quad(at + i, at + i + 1, bt + i + 1, bt + i); // top
    }
    let l = n as u32 - 1;
    quad(ab, at, bt, bb); // start cap
    quad(ab + l, bb + l, bt + l, at + l); // end cap
    (pts, tri)
}

pub fn wall(model: &Model, b: &Building, w: &Wall, notes: &mut Vec<String>) -> Option<Mesh> {
    // A straight wall joined at its ends: lengthened to reach past the joint, then cut along it.
    let cuts = joint_cuts(b, w, notes);
    if cuts.iter().all(Option::is_none) { return wall_body(model, b, w, notes); }
    let Curve::Line { start, end } = &w.curve else { return wall_body(model, b, w, notes) };
    let d = unit(sub(*end, *start))?;
    let (e0, e1) = (cuts[0].map_or(0.0, |c| c.0), cuts[1].map_or(0.0, |c| c.0));
    let mut longer = w.clone();
    longer.curve = Curve::Line { start: [start[0] - d[0] * e0, start[1] - d[1] * e0, start[2]], end: [end[0] + d[0] * e1, end[1] + d[1] * e1, end[2]] };
    let mut m = wall_body(model, b, &longer, notes)?;
    for (n, o) in cuts.iter().flatten().map(|c| (c.1, c.2)) { m = clip(&m, n, o * FOOT_MM, true); }
    if m.1.is_empty() { return None; }
    Some(orient(m))
}

/// The two faces of a wall across its location line (offsets to its left, feet).
fn faces_of(b: &Building, w: &Wall) -> Option<(f64, f64)> {
    let h = w.type_id.and_then(|t| b.width(t))? / 2.0;
    let [lo, hi] = match w.faces { Some([lo, hi]) if ((hi - lo) - 2.0 * h).abs() < 1e-4 => [lo, hi], _ => [-h, h] };
    Some((lo.min(hi), lo.max(hi)))
}

/// Where each end of a straight wall is cut by its joint with another straight wall (as the file lists the walls at
/// that end): how far it is lengthened first, and the cut (a vertical plane, the wall kept on its side `n·p <= o`).
/// A butt joint: the wall listed first runs on to the other's far face, the other stops at its near face; a wall
/// ending on another's side stops at that side; a mitre: cut where the faces of the two meet, inside and outside;
/// "square off" and joints of three or more walls: square, as before. (Feet.)
fn joint_cuts(b: &Building, w: &Wall, notes: &mut Vec<String>) -> [Option<(f64, P3, f64)>; 2] {
    let mut out = [None, None];
    let Curve::Line { start, end } = &w.curve else { return out };
    let Some((lo, hi)) = faces_of(b, w) else { return out };
    let Some(d) = unit([end[0] - start[0], end[1] - start[1], 0.0]) else { return out };
    let n = [-d[1], d[0], 0.0];
    let length = (end[0] - start[0]).hypot(end[1] - start[1]);
    for k in 0..2 {
        let list = &w.joins[k];
        let others: Vec<_> = list.iter().filter(|j| j.element != w.id).collect();
        if others.is_empty() || w.no_join[k] { continue; }
        if others.len() > 1 { notes.push(format!("wall {}: a joint of {} walls at its end is left square", w.id, list.len())); continue; }
        let j = others[0];
        let Some(o) = b.walls.get(&j.element) else { continue };
        let Curve::Line { start: so, end: eo } = &o.curve else { continue };
        let (Some((olo, ohi)), Some(d_o)) = (faces_of(b, o), unit([eo[0] - so[0], eo[1] - so[1], 0.0])) else { continue };
        let n_o = [-d_o[1], d_o[0], 0.0];
        let p = if k == 0 { *start } else { *end };
        let far = if k == 0 { *end } else { *start };
        let out_dir = if k == 0 { [-d[0], -d[1], 0.0] } else { d };
        // (Where the joint is: the other wall's end, or on its side.)
        let side = j.end >= 2;
        let at_end = { let q = if j.end == 0 { so } else { eo }; (q[0] - p[0]).hypot(q[1] - p[1]) < 1e-3 };
        let lo_o = (eo[0] - so[0]).hypot(eo[1] - so[1]);
        let along_o = dot(sub(p, *so), d_o);
        let on_line = dot(sub(p, *so), n_o).abs() < 1e-3 + ohi.max(-olo) && along_o > -1e-3 && along_o < lo_o + 1e-3;
        if !(if side { on_line } else { at_end }) { notes.push(format!("wall {}: its joint with wall {} is not where both walls are - left square", w.id, o.id)); continue; }
        let dn = dot(n_o, d);
        if dn.abs() < 0.05 { continue; } // (in line, or nearly: nothing to cut)
        // Which face of the other wall faces this one, and which this one's faces the other.
        let s = if dot(n_o, sub(far, *so)) > 0.0 { 1.0 } else { -1.0 };
        let (near_o, far_o) = if s > 0.0 { (ohi, olo) } else { (olo, ohi) };
        // Where this wall's face at offset `wo` meets the other's face at offset `f`: how far along this wall.
        let meet = |wo: f64, f: f64| -> f64 { (f - dot(n_o, sub([start[0] + n[0] * wo, start[1] + n[1] * wo, 0.0], [so[0], so[1], 0.0]))) / dn };
        let beyond = |t: f64| if k == 0 { -t } else { t - length };
        let kind = w.join_types[k];
        let cut = if kind == 1 && !side {
            // A mitre: through where the inside faces meet and where the outside faces meet.
            let mid_o = if j.end == 0 { *eo } else { *so };
            let sw = if dot(n, sub(mid_o, *start)) > 0.0 { 1.0 } else { -1.0 };
            let (near_w, far_w) = if sw > 0.0 { (hi, lo) } else { (lo, hi) };
            let pt = |wo: f64, f: f64| { let t = meet(wo, f); [start[0] + d[0] * t + n[0] * wo, start[1] + d[1] * t + n[1] * wo, 0.0] };
            let (a, c) = (pt(near_w, near_o), pt(far_w, far_o));
            let Some(along) = unit(sub(c, a)) else { continue };
            let mut m = [-along[1], along[0], 0.0];
            if dot(m, far) > dot(m, a) { m = [-m[0], -m[1], 0.0]; }
            let ext = [a, c].iter().map(|q| dot(sub(*q, p), out_dir)).fold(0.0f64, f64::max);
            (ext, m, dot(m, a))
        } else if kind == 0 || side {
            // A butt joint (or one on the other's side): to the other's far face if this wall runs on, else its near one.
            let runs_on = !side && list.first().map(|x| x.element) == Some(w.id);
            let f = if runs_on { far_o } else { near_o };
            let ext = [lo, hi].iter().map(|wo| beyond(meet(*wo, f))).fold(0.0f64, f64::max);
            let m = [-s * n_o[0], -s * n_o[1], 0.0];
            (ext, m, -s * (dot(n_o, [so[0], so[1], 0.0]) + f))
        } else {
            continue;
        };
        out[k] = Some((cut.0 + 0.01, cut.1, cut.2));
    }
    out
}

fn wall_body(model: &Model, b: &Building, w: &Wall, notes: &mut Vec<String>) -> Option<Mesh> {
    if !w.profile.is_empty() { return None; }
    let base = w.base?;
    let height = w.height.filter(|h| *h > 0.0).or_else(|| w.top_level.and_then(|l| model.level(l)).map(|l| l.elevation - base)).filter(|h| *h > 0.0)?;
    // A base attached to floors: on their top (the wall's own top kept where it was).
    let (base, height) = match attached_base(b, w, notes) {
        Some(z) if base + height - z > 1e-6 => (z, base + height - z),
        Some(_) => { notes.push(format!("wall {}: its base attached above its own top keeps its own base", w.id)); (base, height) }
        None => (base, height),
    };
    let h = w.type_id.and_then(|t| b.width(t))? / 2.0;
    let [lo, hi] = match w.faces { Some([lo, hi]) if ((hi - lo) - 2.0 * h).abs() < 1e-4 => [lo, hi], _ => [-h, h] };
    let p = along(&w.curve);
    if p.len() < 2 { return None; }
    let left = |i: usize| {
        let (q, r) = (p[i.saturating_sub(1)], p[(i + 1).min(p.len() - 1)]);
        let (dx, dy) = (r[0] - q[0], r[1] - q[1]);
        let l = (dx * dx + dy * dy).sqrt();
        if l < 1e-12 { [0.0, 0.0] } else { [-dy / l, dx / l] }
    };
    let side = |o: f64| -> Vec<[f64; 2]> { (0..p.len()).map(|i| { let n = left(i); [p[i][0] + n[0] * o, p[i][1] + n[1] * o] }).collect() };
    let holes = openings(model, b, w, (lo.min(hi), lo.max(hi)), notes);
    let under = attached_top(model, b, w, notes);
    if let Curve::Arc { radius, start, end, .. } = &w.curve {
        if holes.is_empty() && under.is_empty() { return Some(outward(band(&side(lo), &side(hi), base, base + height))); }
        // Unrolled: along the arc (at its own radius) from its start, up; less its openings; bent back round in
        // strips of a few degrees, through its width; its top then cut under what it is attached to.
        let length = radius * (end - start);
        let mut top = base + height;
        if !under.is_empty() {
            top = f64::NEG_INFINITY;
            for (pl, o) in &under { for q in side(lo).iter().chain(side(hi).iter()) { top = top.max(height_at(*pl, *o, q[0], q[1])); } }
            top += 1.0;
        }
        let outline = vec![[0.0, base], [length, base], [length, top], [0.0, top]];
        let shapes: Vec<Vec<Vec<[f64; 2]>>> = if holes.is_empty() { vec![vec![outline]] } else { outline.overlay(&holes, OverlayRule::Difference, FillRule::NonZero) };
        let strips = (((end - start).abs() / (5f64).to_radians()).ceil() as usize).clamp(2, 128);
        let cuts: Vec<f64> = (0..=strips).map(|i| length * i as f64 / strips as f64).collect();
        let curve = w.curve.clone();
        let place = |q: [f64; 2], off: f64| -> P3 {
            let f = (q[0] / length).clamp(0.0, 1.0);
            let (a, e) = (curve.at((f - 1e-6).max(0.0)), curve.at((f + 1e-6).min(1.0)));
            let c = curve.at(f);
            let (dx, dy) = (e[0] - a[0], e[1] - a[1]);
            let l = dx.hypot(dy).max(1e-15);
            [c[0] - dy / l * off, c[1] + dx / l * off, q[1]]
        };
        let mut m = bent_prism(&shapes, &cuts, &place, lo, hi);
        for (pl, o) in &under { m = clip(&m, *pl, *o, true); }
        if m.1.is_empty() { return None; }
        return Some(outward(m));
    }
    let Curve::Line { start, end } = &w.curve else {
        if !holes.is_empty() { notes.push(format!("wall {}: openings in a wall that is no straight line or arc are not cut", w.id)); }
        if !under.is_empty() { notes.push(format!("wall {}: the top of a wall that is no straight line or arc keeps its own height", w.id)); }
        return Some(outward(band(&side(lo), &side(hi), base, base + height)));
    };
    if holes.is_empty() && under.is_empty() { return Some(outward(band(&side(lo), &side(hi), base, base + height))); }
    // The wall's face as seen from its side (along its line, up), less its openings, through its width; its top
    // then cut under what it is attached to.
    let d = unit([end[0] - start[0], end[1] - start[1], 0.0])?;
    let length = (end[0] - start[0]).hypot(end[1] - start[1]);
    let n = [-d[1], d[0], 0.0];
    let mut top = base + height;
    if !under.is_empty() {
        top = f64::NEG_INFINITY;
        for (pl, o) in &under {
            for t in [0.0, length] { for w in [lo, hi] { let q = [start[0] + d[0] * t + n[0] * w, start[1] + d[1] * t + n[1] * w]; top = top.max(height_at(*pl, *o, q[0], q[1])); } }
        }
        top += 1.0;
    }
    let outline = vec![[0.0, base], [length, base], [length, top], [0.0, top]];
    let shapes: Vec<Vec<Vec<[f64; 2]>>> = if holes.is_empty() { vec![vec![outline]] } else { outline.overlay(&holes, OverlayRule::Difference, FillRule::NonZero) };
    let origin = [start[0], start[1], 0.0];
    let mut m = prism(&shapes, origin, d, [0.0, 0.0, 1.0], n, lo, hi);
    for (pl, o) in &under { m = clip(&m, *pl, *o, true); }
    if m.1.is_empty() { return None; }
    Some(outward(m))
}

/// The openings a line wall's inserts and opening elements cut, in its side view (along its line from its start,
/// up from 0; feet). What is not cut, said in `notes`.
fn openings(model: &Model, b: &Building, w: &Wall, through: (f64, f64), notes: &mut Vec<String>) -> Vec<Vec<[f64; 2]>> {
    let mut out = Vec::new();
    // Its side view: along its line (an arc's: round it, at its own radius) from its start, up from 0; and which way
    // is square to it at a point of the plan.
    type View = Box<dyn Fn(P3) -> [f64; 2]>;
    type Square = Box<dyn Fn(P3) -> P3>;
    type Across = Box<dyn Fn(P3) -> f64>;
    let (view, square, across): (View, Square, Across) = match &w.curve {
        Curve::Line { start, end } => {
            let Some(d) = unit([end[0] - start[0], end[1] - start[1], 0.0]) else { return out };
            let s = *start;
            (
                Box::new(move |p: P3| [(p[0] - s[0]) * d[0] + (p[1] - s[1]) * d[1], p[2]]),
                Box::new(move |_| [-d[1], d[0], 0.0]),
                Box::new(move |p: P3| -(p[0] - s[0]) * d[1] + (p[1] - s[1]) * d[0]),
            )
        }
        Curve::Arc { center, x_axis, y_axis, radius, start, end } => {
            let (c, x, y, r, a0) = (*center, *x_axis, *y_axis, *radius, *start);
            let mid = (a0 + *end) / 2.0;
            (
                Box::new(move |p: P3| {
                    let q = sub(p, c);
                    let mut a = dot(q, y).atan2(dot(q, x));
                    // (The angle taken nearest the arc's middle.)
                    while a < mid - std::f64::consts::PI { a += 2.0 * std::f64::consts::PI; }
                    while a > mid + std::f64::consts::PI { a -= 2.0 * std::f64::consts::PI; }
                    [r * (a - a0), p[2]]
                }),
                Box::new(move |p: P3| unit([p[0] - c[0], p[1] - c[1], 0.0]).unwrap_or([1.0, 0.0, 0.0])),
                // (Across: from the arc along its left - square to the way it runs, from its start to its end.)
                Box::new(move |p: P3| {
                    let q = sub(p, c);
                    let a = dot(q, y).atan2(dot(q, x));
                    let tangent = [y[0] * a.cos() - x[0] * a.sin(), y[1] * a.cos() - x[1] * a.sin(), 0.0];
                    let left = [-tangent[1], tangent[0], 0.0];
                    let on = [c[0] + r * (x[0] * a.cos() + y[0] * a.sin()), c[1] + r * (x[1] * a.cos() + y[1] * a.sin()), 0.0];
                    dot([p[0] - on[0], p[1] - on[1], 0.0], left)
                }),
            )
        }
        _ => return out,
    };
    // (Its inserts: those it takes the cut of, and the doors, windows and cutting inserts it hosts.)
    let mut ids: Vec<i64> = w.cutouts.clone();
    for i in b.instances.values().filter(|i| i.host == Some(w.id)) {
        if ids.contains(&i.id) { continue; }
        let door_or_window = model.element(i.id).and_then(|e| e.category).is_some_and(|c| c == categories::OST_DOORS || c == categories::OST_WINDOWS);
        let cuts = [i.symbol, i.master].into_iter().flatten().filter_map(|s| b.symbols.get(&s)).any(|s| !s.cut_loops.is_empty() || !s.cut_solids.is_empty());
        if door_or_window || cuts { ids.push(i.id); }
    }
    ids.sort_unstable();
    for id in ids {
        if b.walls.contains_key(&id) { notes.push(format!("wall {}: the opening of the wall embedded in it is not cut", w.id)); continue; }
        let Some(inst) = b.instances.get(&id) else { continue };
        let Some(t) = inst.transform else { notes.push(format!("insert {id} in wall {}: it has no transform", w.id)); continue };
        let symbols: Vec<&bld::Symbol> = [inst.symbol, inst.master].into_iter().flatten().filter_map(|s| b.symbols.get(&s)).collect();
        let Some(sym) = symbols.iter().find(|s| !s.cut_loops.is_empty()) else {
            if let Some(s) = symbols.iter().find(|s| !s.cut_solids.is_empty()) {
                match void_cut(s, &t, &*view, square([t[9], t[10], t[11]]), &*across, through) {
                    Ok(rings) => { out.extend(rings); notes.push("opening cut".into()); }
                    Err(why) => notes.push(format!("insert {id} in wall {}: its type's void geometry {why}", w.id)),
                }
                continue;
            }
            let why = if symbols.is_empty() { "its type is not read" } else { "its type has neither cut loops nor void geometry" };
            notes.push(format!("insert {id} in wall {}: {why}", w.id));
            continue;
        };
        // (Cut square to the wall: its loops seen from the side.)
        let dir = sym.cut_dirs.first().map(|v| bld::turn(&t, *v)).and_then(unit);
        let n = square([t[9], t[10], t[11]]);
        if dir.is_none_or(|z| dot(z, n).abs() < 1.0 - 1e-6) { notes.push(format!("insert {id} in wall {}: a cut not square to its wall is not made", w.id)); continue; }
        for l in &sym.cut_loops {
            let mut ring: Vec<[f64; 2]> = Vec::new();
            for c in l { let c = c.transformed(&t); for q in along(&c) { let v = view(q); if ring.last().is_none_or(|r| (r[0] - v[0]).hypot(r[1] - v[1]) > 1e-9) { ring.push(v); } } }
            if ring.len() > 1 && (ring[0][0] - ring[ring.len() - 1][0]).hypot(ring[0][1] - ring[ring.len() - 1][1]) < 1e-9 { ring.pop(); }
            if ring.len() >= 3 { out.push(ring); }
        }
        notes.push("opening cut".into());
    }
    for o in b.openings.values().filter(|o| o.host == Some(w.id) && o.class != "ShaftOpening") {
        if let Some([p, q]) = o.corners {
            let (a, c) = (view(p), view(q));
            let (u0, u1, z0, z1) = (a[0].min(c[0]), a[0].max(c[0]), p[2].min(q[2]), p[2].max(q[2]));
            if u1 - u0 > 1e-6 && z1 - z0 > 1e-6 { out.push(vec![[u0, z0], [u1, z0], [u1, z1], [u0, z1]]); notes.push("opening cut".into()); }
            continue;
        }
        for l in &o.loops {
            let ring: Vec<[f64; 2]> = l.iter().flat_map(along).map(|q| view(q)).collect();
            if ring.len() >= 3 { out.push(ring); }
        }
        if o.loops.is_empty() { notes.push(format!("opening {} in wall {}: its boundary did not read", o.id, w.id)); } else { notes.push("opening cut".into()); }
    }
    out
}

/// The planes a wall's top is cut under (each `n·p <= o`, `n` up): the lower surface of the roofs and floors it is
/// attached to. What it cannot follow, said.
fn attached_top(model: &Model, b: &Building, w: &Wall, notes: &mut Vec<String>) -> Vec<(P3, f64)> {
    let _ = model;
    let mut out = Vec::new();
    for a in &w.attachments {
        if !a.top { continue; }
        for id in &a.elements {
            let Some(s) = b.slabs.get(id) else { notes.push(format!("wall {}: its top attached to element {id} (no roof or floor) keeps its own height", w.id)); continue };
            if s.class.contains("Roof") {
                match slopes(b, s) {
                    Ok(list) => out.extend(list.iter().map(|(n, _, bottom)| (*n, *bottom))),
                    Err(why) => notes.push(format!("wall {}: its top attached to roof {id} keeps its own height: {why}", w.id)),
                }
            } else {
                let width = s.type_id.and_then(|t| b.width(t));
                let top = s.top.or_else(|| s.loops.first()?.first().map(|c| c.start()[2]));
                match top.and_then(|t| s.bottom.filter(|x| *x < t).or_else(|| width.map(|w| t - w))) {
                    Some(z) => out.push(([0.0, 0.0, 1.0], z)),
                    None => notes.push(format!("wall {}: its top attached to element {id}, whose bottom is not known, keeps its own height", w.id)),
                }
            }
        }
    }
    out
}

/// Where a wall's base attached to floors, pads or ceilings goes: the highest of their tops. Attached to anything else
/// (a roof, a reference plane), said and left.
fn attached_base(b: &Building, w: &Wall, notes: &mut Vec<String>) -> Option<f64> {
    let mut z: Option<f64> = None;
    for a in w.attachments.iter().filter(|a| !a.top) {
        for id in &a.elements {
            match b.slabs.get(id) {
                Some(s) if !s.class.contains("Roof") => match s.top.or_else(|| s.loops.first()?.first().map(|c| c.start()[2])) {
                    Some(t) => z = Some(z.map_or(t, |z: f64| z.max(t))),
                    None => notes.push(format!("wall {}: its base attached to element {id}, whose top is not known, keeps its own base", w.id)),
                },
                Some(_) => notes.push(format!("wall {}: a base attached to roof {id} keeps its own base", w.id)),
                None => notes.push(format!("wall {}: its base attached to element {id} (no floor) keeps its own base", w.id)),
            }
        }
    }
    z
}

/// A roof's slopes: per normal (up) of its layer faces, its upper and lower plane's offset along it, as MitCad's
/// import takes them (its faces bound its layers, one more than them, else the outer layers beyond the faces, else
/// its thickness below the top face).
fn slopes(b: &Building, s: &Slab) -> Result<Vec<(P3, f64, f64)>, String> {
    let width = s.type_id.and_then(|t| b.width(t));
    let layers: Vec<f64> = s.type_id.and_then(|t| b.structures.get(&t)).map(|l| l.iter().map(|l| l.width).filter(|w| *w > 1e-9).collect()).unwrap_or_default();
    let mut groups: Vec<(P3, Vec<f64>)> = Vec::new();
    for p in &s.layer_faces {
        let Some(mut n) = unit(cross(p.x, p.y)) else { continue };
        if n[2] < 0.0 { n = [-n[0], -n[1], -n[2]]; }
        let o = dot(n, p.origin);
        match groups.iter_mut().find(|(m, _)| dot(*m, n) > 1.0 - 1e-6) { Some((_, l)) => l.push(o), None => groups.push((n, vec![o])) }
    }
    if groups.is_empty() { return Err("it has no slope faces".into()); }
    let mut out = Vec::new();
    for (n, list) in groups {
        if n[2] < 1e-3 { return Err("a slope that stands vertical".into()); }
        let top = list.iter().copied().fold(f64::NEG_INFINITY, f64::max);
        let bottom = list.iter().copied().fold(f64::INFINITY, f64::min);
        let (k, l) = (list.len(), layers.len());
        let (t, bo) = if l > 0 && k + 1 == l { (top + layers[0], bottom - layers[l - 1]) } else if k == l + 1 && top - bottom > 1e-6 { (top, bottom) } else if let Some(w) = width { (top, top - w) } else { return Err(format!("its {k} layer faces do not bound its {l} layers")); };
        if t - bo < 1e-6 { return Err("a slope of no thickness".into()); }
        out.push((n, t, bo));
    }
    Ok(out)
}

/// A footprint roof: its footprint between its slopes' lower and upper planes (the roof's lower surface is the
/// lowest of the lower planes, its upper the lowest of the upper ones). Made a piece per lower plane - the part of the
/// footprint where that plane is the lowest - the pieces meeting without faces between them.
pub fn roof(model: &Model, b: &Building, s: &Slab, notes: &mut Vec<String>) -> Option<Mesh> {
    if let Some(ext) = s.extrusion.filter(|_| s.class.contains("Roof")) {
        return match extrusion_roof(model, b, s, ext) { Ok(m) => Some(m), Err(why) => { notes.push(format!("roof {}: {why}", s.id)); None } };
    }
    if !(s.class == "ProfileRoof" || s.class == "Roof") { return None; }
    if s.shape_edited { notes.push(format!("roof {}: its shape is edited (points moved), which is not read", s.id)); return None; }
    let rings = rings_of(s);
    if rings.is_empty() { return None; }
    let loops_z = s.loops.first()?.first()?.start()[2];
    let list = match slopes(b, s) { Ok(l) => l, Err(why) => { notes.push(format!("roof {}: {why}", s.id)); return None; } };
    if list.len() == 1 && list[0].0[2] > 1.0 - 1e-9 { return Some(outward(plan_prism(&rings, list[0].1, list[0].2)?)); }
    let corners: Vec<[f64; 2]> = rings.iter().flatten().copied().collect();
    let (mut lo, mut hi) = (loops_z, loops_z);
    for (n, t, bo) in &list { for c in &corners { for o in [t, bo] { let z = height_at(*n, *o, c[0], c[1]); lo = lo.min(z); hi = hi.max(z); } } }
    let whole = plan_prism(&rings, hi + 1.0, lo - 1.0)?;
    let mut out: Mesh = (Vec::new(), Vec::new());
    for (j, (nj, _, oj)) in list.iter().enumerate() {
        let mut m = whole.clone();
        for (n, t, _) in &list { m = clip(&m, *n, *t, true); }
        m = clip(&m, [-nj[0], -nj[1], -nj[2]], -oj, true);
        // (Where this lower plane is below each other: a vertical plane.)
        for (k, (nk, _, ok)) in list.iter().enumerate() {
            if k == j { continue; }
            let (a, bb, c) = (-nj[0] / nj[2] + nk[0] / nk[2], -nj[1] / nj[2] + nk[1] / nk[2], oj / nj[2] - ok / nk[2]);
            let l = a.hypot(bb);
            if l < 1e-12 { if c > 0.0 { m = (Vec::new(), Vec::new()); } continue; }
            m = clip(&m, [a / l, bb / l, 0.0], -c / l, false);
        }
        let base = out.0.len() as u32;
        out.0.extend(m.0);
        out.1.extend(m.1.iter().map(|t| [t[0] + base, t[1] + base, t[2] + base]));
    }
    if list.len() > 1 { notes.push(format!("roof of {} slopes", list.len())); }
    if out.1.is_empty() { return None; }
    Some(outward(out))
}

/// An extrusion roof: its open profile (in an upright plane) thickened by its type's width under it - square to the
/// profile, the joins mitred, the ends square - and run between its extents along the plane's normal, to the side its
/// stored box lies on.
fn extrusion_roof(model: &Model, b: &Building, s: &Slab, ext: [f64; 2]) -> Result<Mesh, String> {
    let mut pts: Vec<P3> = Vec::new();
    for c in s.loops.iter().flatten() { for q in along(c) { if pts.last().is_none_or(|p| dot(sub(*p, q), sub(*p, q)).sqrt() > 1e-9) { pts.push(q); } } }
    if pts.len() < 2 { return Err("its profile did not read".into()); }
    let t = s.type_id.and_then(|t| b.width(t)).ok_or("its type's thickness is not known")?;
    let (p0, pn) = (pts[0], pts[pts.len() - 1]);
    let u = unit([pn[0] - p0[0], pn[1] - p0[1], 0.0]).ok_or("its profile runs straight up")?;
    let mut n = [-u[1], u[0], 0.0];
    if pts.iter().any(|p| dot(sub(*p, p0), n).abs() > 1e-6) { return Err("its profile is not in one upright plane".into()); }
    // (The side its extents run to: the side its box lies on.)
    if let Some(bx) = model.element(s.id).and_then(|e| e.bbox) {
        let c = [(bx[0] + bx[3]) / 2.0, (bx[1] + bx[4]) / 2.0, (bx[2] + bx[5]) / 2.0];
        let mid = (ext[0] + ext[1]) / 2.0;
        if dot(sub(c, p0), n) * mid < 0.0 { n = [-n[0], -n[1], 0.0]; }
    }
    let flat: Vec<[f64; 2]> = pts.iter().map(|p| [dot(sub(*p, p0), u), p[2] - p0[2]]).collect();
    // Each piece's normal down (square to it, below it); a piece straight up has none.
    let mut down: Vec<[f64; 2]> = Vec::new();
    for k in 0..flat.len() - 1 {
        let (a, c) = (flat[k], flat[k + 1]);
        let l = (c[0] - a[0]).hypot(c[1] - a[1]);
        if (c[0] - a[0]).abs() < 1e-9 { return Err("a piece of its profile runs straight up".into()); }
        let m = [-(c[1] - a[1]) / l, (c[0] - a[0]) / l];
        down.push(if m[1] < 0.0 { m } else { [-m[0], -m[1]] });
    }
    let mut under: Vec<[f64; 2]> = Vec::new();
    for k in 0..flat.len() {
        let m = if k == 0 { down[0] } else if k == flat.len() - 1 { down[k - 1] } else {
            // (Mitred: the two offset lines meet along the bisector, t / cos(half the turn) away.)
            let (a, c) = (down[k - 1], down[k]);
            let h = [a[0] + c[0], a[1] + c[1]];
            let cos = (h[0] * a[0] + h[1] * a[1]) / h[0].hypot(h[1]);
            if cos < 0.2 { return Err("its profile turns too sharply to thicken".into()); }
            [h[0] / h[0].hypot(h[1]) / cos, h[1] / h[0].hypot(h[1]) / cos]
        };
        under.push([flat[k][0] + m[0] * t, flat[k][1] + m[1] * t]);
    }
    let mut ring = flat.clone();
    ring.extend(under.iter().rev());
    let m = prism(&[vec![ring]], p0, u, [0.0, 0.0, 1.0], n, ext[0].min(ext[1]), ext[0].max(ext[1]));
    if m.1.is_empty() { return Err("its profile makes nothing".into()); }
    Ok(outward(m))
}

/// A slab's loops as rings of points (feet, plan), the outer (the largest) first.
fn rings_of(s: &Slab) -> Vec<Vec<[f64; 2]>> {
    let mut rings: Vec<Vec<[f64; 2]>> = s.loops.iter().map(|l| {
        let mut r: Vec<[f64; 2]> = Vec::new();
        for c in l { for q in along(c) { let q = [q[0], q[1]]; if r.last().is_none_or(|x| (x[0] - q[0]).hypot(x[1] - q[1]) > 1e-9) { r.push(q); } } }
        if r.len() > 1 && (r[0][0] - r[r.len() - 1][0]).hypot(r[0][1] - r[r.len() - 1][1]) < 1e-9 { r.pop(); }
        r
    }).filter(|r| r.len() >= 3).collect();
    let area = |r: &Vec<[f64; 2]>| (0..r.len()).map(|i| { let (a, b) = (r[i], r[(i + 1) % r.len()]); a[0] * b[1] - b[0] * a[1] }).sum::<f64>().abs() / 2.0;
    rings.sort_by(|x, y| area(y).total_cmp(&area(x)));
    rings
}

/// Plan rings from `bottom` up to `top` (feet), facing out.
fn plan_prism(rings: &[Vec<[f64; 2]>], top: f64, bottom: f64) -> Option<Mesh> {
    if rings.is_empty() || top - bottom < 1e-9 { return None; }
    let m = prism(&[rings.to_vec()], [0.0, 0.0, 0.0], [1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0], bottom, top);
    (!m.1.is_empty()).then_some(m)
}

pub fn slab(b: &Building, s: &Slab) -> Option<Mesh> {
    if s.loops.is_empty() || s.class.contains("Roof") { return None; }
    let width = s.type_id.and_then(|t| b.width(t));
    let top = s.top.or_else(|| s.loops.first()?.first().map(|c| c.start()[2]))?;
    let bottom = s.bottom.filter(|b| *b < top).or_else(|| width.map(|w| top - w))?;
    // Each loop as a ring of points (feet, plan).
    let rings: Vec<Vec<[f64; 2]>> = s.loops.iter().map(|l| {
        let mut r: Vec<[f64; 2]> = Vec::new();
        for c in l { for q in along(c) { let q = [q[0], q[1]]; if r.last().is_none_or(|x| (x[0] - q[0]).hypot(x[1] - q[1]) > 1e-9) { r.push(q); } } }
        if r.len() > 1 && (r[0][0] - r[r.len() - 1][0]).hypot(r[0][1] - r[r.len() - 1][1]) < 1e-9 { r.pop(); }
        r
    }).filter(|r| r.len() >= 3).collect();
    if rings.is_empty() { return None; }
    // The outer ring: the largest.
    let area = |r: &Vec<[f64; 2]>| (0..r.len()).map(|i| { let (a, b) = (r[i], r[(i + 1) % r.len()]); a[0] * b[1] - b[0] * a[1] }).sum::<f64>() / 2.0;
    let mut order: Vec<usize> = (0..rings.len()).collect();
    order.sort_by(|&x, &y| area(&rings[y]).abs().total_cmp(&area(&rings[x]).abs()));
    let mut pts: Vec<P3> = Vec::new();
    let mut idx: Vec<Vec<u32>> = Vec::new();
    let _ = &order;
    for &k in &order { let start = pts.len() as u32; for p in &rings[k] { pts.push([p[0], p[1], top]); } idx.push((start..pts.len() as u32).collect()); }
    let caps = crate::rvt_mesh::triangulate_rings(&pts, &idx[0], &idx[1..]);
    if caps.is_empty() { return None; }
    let n = pts.len() as u32;
    let mut all = pts.clone();
    all.extend(pts.iter().map(|p| [p[0], p[1], bottom]));
    let mut tri: Vec<[u32; 3]> = Vec::new();
    for t in &caps { tri.push(*t); tri.push([t[0] + n, t[2] + n, t[1] + n]); }
    // (Sides: on each edge of the top cap's boundary - an edge one cap triangle has - the other way round, so the
    // whole mesh runs one way.)
    let mut edges: std::collections::HashMap<(u32, u32), i32> = std::collections::HashMap::new();
    for t in &caps { for k in 0..3 { let (a, b) = (t[k], t[(k + 1) % 3]); *edges.entry((a, b)).or_default() += 1; } }
    let boundary: Vec<(u32, u32)> = edges.keys().filter(|(a, b)| !edges.contains_key(&(*b, *a))).copied().collect();
    for (a, b) in boundary { tri.push([b, a, a + n]); tri.push([b, a + n, b + n]); }
    Some(outward((all, tri)))
}

/// A straight stair run from its parameters (feet in, mm out), its steps between its start and end riser lines (in
/// plan; elevations from `base`, its level's). Its risers: the run's rise in equal steps; its treads: the depths the
/// file lists when they add up to the run's length, else equal. Each riser line is its riser's front. A monolithic run
/// type: the steps' outline down to an underside parallel to the treads' nosing line, the type's structural depth
/// below it (square to it), cut level with the run's bottom; else its type's treads (their nosing reaching over the
/// riser below) and risers (standing on the tread below, or reaching down behind it), as one outline. Spiral runs and
/// runs whose riser lines are not parallel lines: left out, said.
pub fn stair_run(b: &Building, r: &bld::StairRun, type_id: Option<i64>, base: f64, notes: &mut Vec<String>) -> Option<Mesh> {
    if r.spiral { return spiral_run(b, r, type_id, base, notes); }
    // (Riser lines that are not all parallel - a winder: built step by step from them.)
    if r.riser_lines.len() >= 2 && r.riser_lines.iter().all(|c| matches!(c, Curve::Line { .. })) {
        let dirs: Vec<P3> = r.riser_lines.iter().filter_map(|c| match c { Curve::Line { start, end } => unit(sub([end[0], end[1], 0.0], [start[0], start[1], 0.0])), _ => None }).collect();
        if dirs.len() == r.riser_lines.len() && dirs.iter().any(|d| dot(*d, dirs[0]).abs() < 1.0 - 1e-6) { return winder_run(b, r, type_id, base, notes); }
    }
    let (Some(Curve::Line { start: s0, end: s1 }), Some(Curve::Line { start: e0, end: e1 })) = (r.start.clone(), r.end.clone()) else {
        notes.push(format!("stair run {}: its riser lines are not straight - left out", r.id));
        return None;
    };
    let across = sub([s1[0], s1[1], 0.0], [s0[0], s0[1], 0.0]);
    let width = dot(across, across).sqrt();
    let a = unit(across)?;
    let mid = |p: P3, q: P3| [(p[0] + q[0]) / 2.0, (p[1] + q[1]) / 2.0, 0.0];
    let run = sub(mid(e0, e1), mid(s0, s1));
    let d = unit(run)?;
    let end_dir = unit(sub([e1[0], e1[1], 0.0], [e0[0], e0[1], 0.0]))?;
    if dot(a, d).abs() > 1e-6 || dot(a, end_dir).abs() < 1.0 - 1e-6 {
        notes.push(format!("stair run {}: its riser lines are not square to its run - left out", r.id));
        return None;
    }
    let length = dot(run, run).sqrt();
    let shapes = run_shapes(b, r, type_id, length, true, notes)?;
    // (The profile plane: x along the run from the start riser line, y up from the run's bottom; extruded across from
    // the start line's start.)
    let origin = [s0[0], s0[1], base + r.bottom];
    let m = prism(&shapes, origin, d, [0.0, 0.0, 1.0], a, 0.0, width);
    (!m.1.is_empty()).then(|| outward(m))
}

/// A run's side outline (feet): x along the run from its start riser line (`length` to its end riser line), y up from
/// its bottom - its steps as [`stair_run`] tells. The treads' depths from the file only when `file_treads` (and they
/// add up), else equal. Else why not.
fn run_shapes(b: &Building, r: &bld::StairRun, type_id: Option<i64>, length: f64, file_treads: bool, notes: &mut Vec<String>) -> Option<Vec<Vec<Vec<[f64; 2]>>>> {
    let n = r.risers as usize;
    let rise = r.top - r.bottom;
    if n < 2 || rise <= 1e-9 { notes.push(format!("stair run {}: no risers to build", r.id)); return None; }
    let h = rise / n as f64;
    let mut depths: Vec<f64> = if file_treads && r.treads.len() == n - 1 && (r.treads.iter().sum::<f64>() - length).abs() < 1e-6 { r.treads.clone() } else { vec![length / (n - 1) as f64; n - 1] };
    if depths.iter().any(|t| *t <= 1e-9) { depths = vec![length / (n - 1) as f64; n - 1]; }
    let mut s = vec![0.0];
    for t in &depths { s.push(s.last().unwrap() + t); }
    let parts = type_id.and_then(|t| b.stair_parts.get(&t)).copied().unwrap_or_default();
    let (monolithic, depth) = type_id.and_then(|t| b.run_types.get(&t)).copied().unwrap_or((parts.monolithic, 0.0));
    let mut shapes: Vec<Vec<Vec<[f64; 2]>>> = Vec::new();
    if monolithic {
        if depth <= 1e-9 { notes.push(format!("stair run {}: its type gives no structural depth - left out", r.id)); return None; }
        // (The nosing line: through each tread's front, (s_k, (k + 1)·h), from (0, h) to (length, rise).)
        let m = (rise - h) / length;
        let under = |x: f64| h + m * x - depth * (1.0 + m * m).sqrt();
        let mut p: Vec<[f64; 2]> = Vec::new();
        let x0 = (depth * (1.0 + m * m).sqrt() - h) / m;
        if x0 > 1e-9 { p.push([0.0, 0.0]); }
        else { p.push([0.0, under(0.0)]); }
        for k in 0..n - 1 { p.push([s[k], (k + 1) as f64 * h]); p.push([s[k + 1], (k + 1) as f64 * h]); }
        p.push([length, rise]);
        p.push([length, under(length).min(rise)]);
        if x0 > 1e-9 && x0 < length { p.push([x0, 0.0]); }
        p.dedup_by(|q, r| (q[0] - r[0]).hypot(q[1] - r[1]) < 1e-9);
        shapes.push(vec![p]);
    } else {
        let rect = |x0: f64, x1: f64, y0: f64, y1: f64| vec![vec![[x0, y0], [x1, y0], [x1, y1], [x0, y1]]];
        let tread = parts.tread;
        let tt = tread.unwrap_or(0.0);
        if tread.is_none() && parts.riser.is_none() { notes.push(format!("stair run {}: its type has neither treads nor risers - left out", r.id)); return None; }
        if let Some(tt) = tread {
            for k in 0..n - 1 {
                let back = s[k + 1] + if parts.tread_under_riser { parts.riser.unwrap_or(0.0) } else { 0.0 };
                shapes.push(rect(s[k] - parts.nosing, back, (k + 1) as f64 * h - tt, (k + 1) as f64 * h));
            }
        }
        if let Some(rt) = parts.riser {
            for k in 0..n {
                let top = if k == n - 1 { rise } else { (k + 1) as f64 * h - tt };
                let bottom = if k == 0 { 0.0 } else if parts.tread_under_riser { k as f64 * h } else { k as f64 * h - tt };
                if top - bottom > 1e-9 { shapes.push(rect(s[k], s[k] + rt, bottom, top)); }
            }
        }
    }
    // (Treads and risers touch along their edges: as one outline, one solid - boxes meeting only at edges make none.)
    if !monolithic && shapes.len() > 1 {
        let rects: Vec<Vec<[f64; 2]>> = shapes.iter().map(|x| x[0].clone()).collect();
        shapes = rects.overlay(&Vec::<Vec<[f64; 2]>>::new(), OverlayRule::Subject, FillRule::NonZero);
    }
    Some(shapes)
}

/// A spiral run from its parameters (feet in, mm out): its layout's centre, inner and outer radii and riser lines (in
/// plan; each riser at the angle of its line's middle). Its side outline as a straight run's (see [`stair_run`]),
/// measured along its middle line (halfway between its radii: x the angle turned × that radius), bent round its centre
/// - each point at its angle, between the radii, its height kept; the curved faces in pieces of at most 5°. Treads
/// equal (the file's depths are along the straight); the risers' angles from the file when there is one per riser,
/// else equal between the first and the last. Else why not.
fn spiral_run(b: &Building, r: &bld::StairRun, type_id: Option<i64>, base: f64, notes: &mut Vec<String>) -> Option<Mesh> {
    let Some(lay) = &r.layout else { notes.push(format!("stair run {}: a spiral run whose layout did not read - left out", r.id)); return None; };
    let n = r.risers as usize;
    if lay.risers.len() < 2 { notes.push(format!("stair run {}: a spiral run without its riser lines - left out", r.id)); return None; }
    let [cx, cy, _] = lay.center;
    let angle = |c: &Curve| { let m = c.at(0.5); (m[1] - cy).atan2(m[0] - cx) };
    let mut th: Vec<f64> = vec![angle(&lay.risers[0])];
    for c in &lay.risers[1..] {
        let mut d = angle(c) - th.last().unwrap();
        while d > std::f64::consts::PI { d -= std::f64::consts::TAU; }
        while d <= -std::f64::consts::PI { d += std::f64::consts::TAU; }
        th.push(th.last().unwrap() + d);
    }
    let turn = th.last().unwrap() - th[0];
    if turn.abs() < 1e-6 || th.windows(2).any(|w| (w[1] - w[0]) * turn <= 0.0) { notes.push(format!("stair run {}: a spiral run whose risers do not turn one way - left out", r.id)); return None; }
    if lay.risers.len() != n { notes.push(format!("stair run {}: {} riser lines for {} risers - spaced equally", r.id, lay.risers.len(), n)); }
    let (r_in, r_out) = (lay.radii[0].min(lay.radii[1]).max(1e-3), lay.radii[0].max(lay.radii[1]));
    if r_out - r_in <= 1e-9 { notes.push(format!("stair run {}: a spiral run of no width - left out", r.id)); return None; }
    let rw = (r_in + r_out) / 2.0;
    let sgn = turn.signum();
    let length = turn.abs() * rw;
    let shapes = run_shapes(b, r, type_id, length, false, notes)?;
    let (t0, z0) = (th[0], base + r.bottom);
    let at = |x: f64, v: f64, rad: f64| { let t = t0 + sgn * x / rw; [cx + rad * t.cos(), cy + rad * t.sin(), z0 + v] };
    let m = bend_outline(&shapes, &at, (5f64).to_radians() * rw, [r_in, r_out], |x| { let t = t0 + sgn * x / rw; ([t.cos(), t.sin(), 0.0], [-sgn * t.sin(), sgn * t.cos(), 0.0]) });
    let Some(m) = m else { notes.push(format!("stair run {}: its outline could not be bent round - left out", r.id)); return None; };
    let mut m = orient(m);
    for p in &mut m.0 { for c in p.iter_mut() { *c *= FOOT_MM; } }
    Some(m)
}

/// A winder run (its riser lines not all parallel) from its parameters (feet in, mm out): each tread the four-sided
/// plan between its riser line and the next, its top the run's rise in equal steps from the run's bottom (from `base`,
/// its level's). A monolithic run type: each step a block from its tread down to its structural depth under the tread
/// before (a stepped underside, not a smooth one); else its type's treads (their thickness under each tread) and risers
/// (a strip of their thickness behind each riser line, from the tread below - or the floor - up to its tread; the last
/// beyond the end line, up to the top), no nosing. Else why not.
fn winder_run(b: &Building, r: &bld::StairRun, type_id: Option<i64>, base: f64, notes: &mut Vec<String>) -> Option<Mesh> {
    let n = r.risers as usize;
    let rise = r.top - r.bottom;
    let lines: Vec<([f64; 2], [f64; 2])> = r.riser_lines.iter().filter_map(|c| match c { Curve::Line { start, end } => Some(([start[0], start[1]], [end[0], end[1]])), _ => None }).collect();
    if n < 2 || rise <= 1e-9 { notes.push(format!("stair run {}: no risers to build", r.id)); return None; }
    if lines.len() != n { notes.push(format!("stair run {}: a winder with {} riser lines for {} risers - left out", r.id, lines.len(), n)); return None; }
    let h = rise / n as f64;
    let z0 = base + r.bottom;
    let parts = type_id.and_then(|t| b.stair_parts.get(&t)).copied().unwrap_or_default();
    let (monolithic, depth) = type_id.and_then(|t| b.run_types.get(&t)).copied().unwrap_or((parts.monolithic, 0.0));
    // (A quad from two lines, counter-clockwise.)
    let quad = |a: ([f64; 2], [f64; 2]), c: ([f64; 2], [f64; 2])| -> Vec<[f64; 2]> {
        let mut q = vec![a.0, a.1, c.1, c.0];
        let area: f64 = (0..4).map(|i| { let (p, r) = (q[i], q[(i + 1) % 4]); p[0] * r[1] - r[0] * p[1] }).sum();
        if area < 0.0 { q.reverse(); }
        q
    };
    let mut cells: Vec<(Vec<[f64; 2]>, f64, f64)> = Vec::new();
    if monolithic {
        if depth <= 1e-9 { notes.push(format!("stair run {}: its type gives no structural depth - left out", r.id)); return None; }
        for k in 0..n - 1 {
            let top = (k + 1) as f64 * h;
            cells.push((quad(lines[k], lines[k + 1]), (top - h - depth).max(0.0), top));
        }
    } else {
        let tt = parts.tread.unwrap_or(0.0);
        if parts.tread.is_none() && parts.riser.is_none() { notes.push(format!("stair run {}: its type has neither treads nor risers - left out", r.id)); return None; }
        // (A line moved by d towards the side `toward` lies on.)
        let shifted = |l: ([f64; 2], [f64; 2]), toward: [f64; 2], d: f64| -> ([f64; 2], [f64; 2]) {
            let (dx, dy) = (l.1[0] - l.0[0], l.1[1] - l.0[1]);
            let len = dx.hypot(dy);
            let mut nx = [-dy / len, dx / len];
            let mid = [(l.0[0] + l.1[0]) / 2.0, (l.0[1] + l.1[1]) / 2.0];
            if (toward[0] - mid[0]) * nx[0] + (toward[1] - mid[1]) * nx[1] < 0.0 { nx = [-nx[0], -nx[1]]; }
            ([l.0[0] + nx[0] * d, l.0[1] + nx[1] * d], [l.1[0] + nx[0] * d, l.1[1] + nx[1] * d])
        };
        let mid = |l: ([f64; 2], [f64; 2])| [(l.0[0] + l.1[0]) / 2.0, (l.0[1] + l.1[1]) / 2.0];
        let rt = parts.riser.unwrap_or(0.0);
        for k in 0..n {
            let top = (k + 1) as f64 * h;
            let low = if k == 0 { 0.0 } else { k as f64 * h - tt };
            if k + 1 < n {
                // (Its riser's strip, then the rest of its tread.)
                let back = if rt > 1e-9 { shifted(lines[k], mid(lines[k + 1]), rt) } else { lines[k] };
                if rt > 1e-9 { cells.push((quad(lines[k], back), low, top)); }
                if parts.tread.is_some() { cells.push((quad(back, lines[k + 1]), top - tt, top)); }
            } else if rt > 1e-9 {
                let away = { let (p, q) = (mid(lines[k]), mid(lines[k - 1])); [2.0 * p[0] - q[0], 2.0 * p[1] - q[1]] };
                cells.push((quad(lines[k], shifted(lines[k], away, rt)), low, rise));
            }
        }
    }
    let cells: Vec<(Vec<[f64; 2]>, f64, f64)> = cells.into_iter().map(|(q, lo, hi)| (q, z0 + lo, z0 + hi)).collect();
    let Some(m) = cells_mesh(&cells) else { notes.push(format!("stair run {}: its steps could not be joined - left out", r.id)); return None; };
    Some(outward(m))
}

/// Plan cells (counter-clockwise polygons sharing whole edges, corners at the same points) each solid from its own
/// bottom to its own top, as one closed mesh: each cell's top and bottom, and on each edge the parts of a cell's height
/// its neighbour there does not have (the outline's edges: all of it). Every face meets the others at every height met
/// at its corners, so the mesh closes without cracks.
fn cells_mesh(cells: &[(Vec<[f64; 2]>, f64, f64)]) -> Option<Mesh> {
    let mut corners: Vec<[f64; 2]> = Vec::new();
    let mut at = |p: [f64; 2]| -> usize { if let Some(i) = corners.iter().position(|q| (q[0] - p[0]).hypot(q[1] - p[1]) < 1e-7) { i } else { corners.push(p); corners.len() - 1 } };
    let rings: Vec<Vec<usize>> = cells.iter().map(|(q, _, _)| q.iter().map(|p| at(*p)).collect()).collect();
    // Each directed edge's cell.
    let mut owner: std::collections::HashMap<(usize, usize), usize> = std::collections::HashMap::new();
    for (c, r) in rings.iter().enumerate() { for i in 0..r.len() { owner.insert((r[i], r[(i + 1) % r.len()]), c); } }
    // The faces on the edges: (from, to, low, high) - from → to with the cell on its left, so outward is to its right.
    let mut faces: Vec<(usize, usize, f64, f64)> = Vec::new();
    for (&(i, j), &c) in &owner {
        let (lo, hi) = (cells[c].1, cells[c].2);
        match owner.get(&(j, i)) {
            None => faces.push((i, j, lo, hi)),
            Some(&o) => {
                let (olo, ohi) = (cells[o].1, cells[o].2);
                if olo > lo + 1e-9 { faces.push((i, j, lo, olo.min(hi))); }
                if ohi < hi - 1e-9 { faces.push((i, j, ohi.max(lo), hi)); }
            }
        }
    }
    let mut heights: Vec<Vec<f64>> = vec![Vec::new(); corners.len()];
    for (c, r) in rings.iter().enumerate() { for &i in r { heights[i].extend([cells[c].1, cells[c].2]); } }
    for &(i, j, lo, hi) in &faces { heights[i].extend([lo, hi]); heights[j].extend([lo, hi]); }
    for hs in &mut heights { hs.sort_by(f64::total_cmp); hs.dedup_by(|a, b| (*a - *b).abs() < 1e-9); }
    let mut verts: Vec<P3> = Vec::new();
    let mut ids: std::collections::HashMap<(usize, usize), u32> = std::collections::HashMap::new();
    let mut id = |i: usize, z: f64, verts: &mut Vec<P3>| -> u32 {
        let k = heights[i].iter().position(|w| (w - z).abs() < 1e-9).unwrap();
        *ids.entry((i, k)).or_insert_with(|| { verts.push([corners[i][0], corners[i][1], z]); (verts.len() - 1) as u32 })
    };
    let mut tri: Vec<[u32; 3]> = Vec::new();
    let face = |t: [u32; 3], out: P3, verts: &Vec<P3>, tri: &mut Vec<[u32; 3]>| {
        let (a, b, c) = (verts[t[0] as usize], verts[t[1] as usize], verts[t[2] as usize]);
        let n = cross(sub(b, a), sub(c, a));
        if dot(n, n) < 1e-24 { return; }
        tri.push(if dot(n, out) >= 0.0 { t } else { [t[0], t[2], t[1]] });
    };
    for &(i, j, lo, hi) in &faces {
        if hi - lo <= 1e-9 { continue; }
        let (p, q) = (corners[i], corners[j]);
        let out = [q[1] - p[1], -(q[0] - p[0]), 0.0];
        let left: Vec<f64> = heights[i].iter().copied().filter(|z| *z >= lo - 1e-9 && *z <= hi + 1e-9).collect();
        let right: Vec<f64> = heights[j].iter().copied().filter(|z| *z >= lo - 1e-9 && *z <= hi + 1e-9).collect();
        let (mut a, mut c) = (0, 0);
        while a + 1 < left.len() || c + 1 < right.len() {
            let up_left = c + 1 >= right.len() || (a + 1 < left.len() && left[a + 1] <= right[c + 1]);
            let (u, v) = (id(i, left[a], &mut verts), id(j, right[c], &mut verts));
            let w = if up_left { a += 1; id(i, left[a], &mut verts) } else { c += 1; id(j, right[c], &mut verts) };
            face([u, v, w], out, &verts, &mut tri);
        }
    }
    for (c, r) in rings.iter().enumerate() {
        for (z, up) in [(cells[c].2, 1.0), (cells[c].1, -1.0)] {
            let pts: Vec<P3> = r.iter().map(|&i| [corners[i][0], corners[i][1], z]).collect();
            let idx: Vec<u32> = (0..pts.len() as u32).collect();
            let caps = crate::rvt_mesh::triangulate_rings(&pts, &idx, &[]);
            if caps.is_empty() { return None; }
            let vs: Vec<u32> = r.iter().map(|&i| id(i, z, &mut verts)).collect();
            for t in caps { face([vs[t[0] as usize], vs[t[1] as usize], vs[t[2] as usize]], [0.0, 0.0, up], &verts, &mut tri); }
        }
    }
    (!tri.is_empty()).then_some((verts, tri))
}

/// An outline in its plane (x along, v up) made solid between two "radii" through `at(x, v, radius)` - one closed mesh
/// however `at` bends it. The outline is cut into slabs at its corners' x and at most `step` apart; each slab's pieces
/// (trapezoids between the edges crossing it) faced at both radii and joined to their neighbours' through every point
/// either has on the line between them, so the mesh closes without cracks. `frame(x)` gives the outward of the outer
/// radius and the direction of growing x there (to face each triangle out).
fn bend_outline(shapes: &[Vec<Vec<[f64; 2]>>], at: &dyn Fn(f64, f64, f64) -> P3, step: f64, radii: [f64; 2], frame: impl Fn(f64) -> (P3, P3)) -> Option<Mesh> {
    let eps = 1e-9;
    let mut edges: Vec<([f64; 2], [f64; 2])> = Vec::new();
    let mut xs: Vec<f64> = Vec::new();
    for sh in shapes { for ring in sh { for i in 0..ring.len() {
        let (p, q) = (ring[i], ring[(i + 1) % ring.len()]);
        xs.push(p[0]);
        if (p[0] - q[0]).abs() > eps { edges.push(if p[0] < q[0] { (p, q) } else { (q, p) }); }
    } } }
    if edges.is_empty() { return None; }
    xs.sort_by(f64::total_cmp);
    let (lo, hi) = (xs[0], *xs.last().unwrap());
    let mut k = (lo / step).ceil();
    while k * step < hi { xs.push(k * step); k += 1.0; }
    xs.sort_by(f64::total_cmp);
    xs.dedup_by(|a, b| (*a - *b).abs() < 1e-7);
    let v_at = |e: &([f64; 2], [f64; 2]), x: f64| e.0[1] + (e.1[1] - e.0[1]) * (x - e.0[0]) / (e.1[0] - e.0[0]);
    // Each slab's trapezoids: [bottom left, bottom right, top left, top right].
    let mut traps: Vec<Vec<[f64; 4]>> = Vec::new();
    for w in xs.windows(2) {
        let (xa, xb) = (w[0], w[1]);
        let mid = (xa + xb) / 2.0;
        let mut cross: Vec<&([f64; 2], [f64; 2])> = edges.iter().filter(|e| e.0[0] <= xa + 1e-7 && e.1[0] >= xb - 1e-7).collect();
        if cross.len() % 2 == 1 { return None; }
        cross.sort_by(|a, b| v_at(a, mid).total_cmp(&v_at(b, mid)));
        traps.push(cross.chunks(2).map(|c| [v_at(c[0], xa), v_at(c[0], xb), v_at(c[1], xa), v_at(c[1], xb)]).collect());
    }
    let lines = xs.len();
    let mut pts: Vec<Vec<f64>> = vec![Vec::new(); lines];
    for (i, ts) in traps.iter().enumerate() { for t in ts { pts[i].extend([t[0], t[2]]); pts[i + 1].extend([t[1], t[3]]); } }
    for p in &mut pts { p.sort_by(f64::total_cmp); p.dedup_by(|a, b| (*a - *b).abs() < 1e-7); }
    let mut verts: Vec<P3> = Vec::new();
    let mut ids: std::collections::HashMap<(usize, usize, usize), u32> = std::collections::HashMap::new();
    let mut id = |i: usize, j: usize, s: usize, verts: &mut Vec<P3>| -> u32 {
        *ids.entry((i, j, s)).or_insert_with(|| { verts.push(at(xs[i], pts[i][j], radii[s])); (verts.len() - 1) as u32 })
    };
    let mut tri: Vec<[u32; 3]> = Vec::new();
    let face = |t: [u32; 3], out: P3, verts: &Vec<P3>, tri: &mut Vec<[u32; 3]>| {
        let (a, b, c) = (verts[t[0] as usize], verts[t[1] as usize], verts[t[2] as usize]);
        let n = cross(sub(b, a), sub(c, a));
        if dot(n, n) < 1e-24 { return; }
        tri.push(if dot(n, out) >= 0.0 { t } else { [t[0], t[2], t[1]] });
    };
    let wall = |n2: [f64; 2], x: f64| { let (_, t) = frame(x); [t[0] * n2[0], t[1] * n2[0], n2[1]] };
    for (i, ts) in traps.iter().enumerate() {
        let (xa, xb) = (xs[i], xs[i + 1]);
        for t in ts {
            let left: Vec<usize> = (0..pts[i].len()).filter(|&j| pts[i][j] >= t[0] - 1e-7 && pts[i][j] <= t[2] + 1e-7).collect();
            let right: Vec<usize> = (0..pts[i + 1].len()).filter(|&j| pts[i + 1][j] >= t[1] - 1e-7 && pts[i + 1][j] <= t[3] + 1e-7).collect();
            let (rad, _) = frame((xa + xb) / 2.0);
            for s in 0..2 {
                let out = if s == 1 { rad } else { [-rad[0], -rad[1], -rad[2]] };
                let (mut a, mut c) = (0, 0);
                while a + 1 < left.len() || c + 1 < right.len() {
                    let up_left = c + 1 >= right.len() || (a + 1 < left.len() && pts[i][left[a + 1]] <= pts[i + 1][right[c + 1]]);
                    let (p, q) = (id(i, left[a], s, &mut verts), id(i + 1, right[c], s, &mut verts));
                    let r3 = if up_left { a += 1; id(i, left[a], s, &mut verts) } else { c += 1; id(i + 1, right[c], s, &mut verts) };
                    face([p, q, r3], out, &verts, &mut tri);
                }
            }
            // (Its bottom and top, from one radius to the other: four triangles round the middle of the warped face - one
            // diagonal alone would sit a whole first order off it where the face climbs.)
            for (l, r, n2) in [(left[0], right[0], [t[1] - t[0], -(xb - xa)]), (*left.last().unwrap(), *right.last().unwrap(), [-(t[3] - t[2]), xb - xa])] {
                let q = [id(i, l, 0, &mut verts), id(i, l, 1, &mut verts), id(i + 1, r, 1, &mut verts), id(i + 1, r, 0, &mut verts)];
                let out = wall(n2, (xa + xb) / 2.0);
                verts.push(at((xa + xb) / 2.0, (pts[i][l] + pts[i + 1][r]) / 2.0, (radii[0] + radii[1]) / 2.0));
                let c = (verts.len() - 1) as u32;
                for k in 0..4 { face([q[k], q[(k + 1) % 4], c], out, &verts, &mut tri); }
            }
        }
    }
    // The upright walls on the lines between slabs: where only one side has a trapezoid.
    for i in 0..lines {
        for j in 0..pts[i].len().saturating_sub(1) {
            let (v0, v1) = (pts[i][j], pts[i][j + 1]);
            let covers = |ts: Option<&Vec<[f64; 4]>>, side: usize| ts.is_some_and(|ts| ts.iter().any(|t| t[side] <= v0 + 1e-7 && t[side + 2] >= v1 - 1e-7));
            let l = covers(if i > 0 { traps.get(i - 1) } else { None }, 1);
            let r = covers(traps.get(i), 0);
            if l == r { continue; }
            let q = [id(i, j, 0, &mut verts), id(i, j, 1, &mut verts), id(i, j + 1, 1, &mut verts), id(i, j + 1, 0, &mut verts)];
            let out = wall(if l { [1.0, 0.0] } else { [-1.0, 0.0] }, xs[i]);
            face([q[0], q[1], q[2]], out, &verts, &mut tri);
            face([q[0], q[2], q[3]], out, &verts, &mut tri);
        }
    }
    (!tri.is_empty()).then_some((verts, tri))
}

/// A stair landing from its parameters (feet in, mm out): its boundary from its top (from `base`, its level's) down its
/// type's thickness. Else why not.
pub fn landing(b: &Building, l: &bld::Landing, type_id: Option<i64>, base: f64, notes: &mut Vec<String>) -> Option<Mesh> {
    let thickness = type_id.and_then(|t| b.stair_parts.get(&t)).map(|p| p.thickness).unwrap_or(0.0);
    if thickness <= 1e-9 { notes.push(format!("landing {}: its type gives no thickness - left out", l.id)); return None; }
    let mut rings: Vec<Vec<[f64; 2]>> = l.boundary.iter().map(|lp| {
        let mut r: Vec<[f64; 2]> = Vec::new();
        for c in lp { for q in along(c) { let q = [q[0], q[1]]; if r.last().is_none_or(|x| (x[0] - q[0]).hypot(x[1] - q[1]) > 1e-9) { r.push(q); } } }
        if r.len() > 1 && (r[0][0] - r[r.len() - 1][0]).hypot(r[0][1] - r[r.len() - 1][1]) < 1e-9 { r.pop(); }
        r
    }).filter(|r| r.len() >= 3).collect();
    if rings.is_empty() { notes.push(format!("landing {}: its boundary did not read - left out", l.id)); return None; }
    let area = |r: &Vec<[f64; 2]>| (0..r.len()).map(|i| { let (a, b) = (r[i], r[(i + 1) % r.len()]); a[0] * b[1] - b[0] * a[1] }).sum::<f64>().abs();
    rings.sort_by(|x, y| area(y).total_cmp(&area(x)));
    let top = base + l.top;
    plan_prism(&rings, top, top - thickness).map(outward)
}

/// A rail (a top rail or handrail: `ContinuousRail`) from its parameters (feet in, mm out): its profile family type's
/// profile (its own, else its type's) swept along its 3D path - the profile's x across the path to its left (up × the
/// path's direction), its y square to both, its origin on the path; where the path bends, the profile mitred in the
/// plane halfway between its pieces; capped at the ends. A closed path's ends mitred to each other. Else why not.
pub fn rail(b: &Building, s: &bld::Sweep, notes: &mut Vec<String>) -> Option<Mesh> {
    let profile = s.profile.or_else(|| s.type_id.and_then(|t| b.profile_types.get(&t).copied()));
    let Some(loops) = profile.and_then(|p| b.symbols.get(&p)).map(|p| &p.profile_loops).filter(|l| !l.is_empty()) else {
        notes.push(format!("rail {}: its profile is not in the file - left out", s.id));
        return None;
    };
    let Some(path) = s.path3d.and_then(|p| b.paths3d.get(&p)).filter(|p| !p.is_empty()) else {
        notes.push(format!("rail {}: its path is not in the file - left out", s.id));
        return None;
    };
    if path.len() > 1 { notes.push(format!("rail {}: a path of {} pieces - the first built", s.id, path.len())); }
    let Some(rings) = profile_rings(loops, [0.0, 0.0], false, false) else { notes.push(format!("rail {}: its profile has no area - left out", s.id)); return None; };
    let up = s.up.and_then(unit).unwrap_or([0.0, 0.0, 1.0]);
    let m = sweep_rings(&rings, &path[0], up, &format!("rail {}", s.id), notes)?;
    Some(outward(m))
}

/// A wall sweep (a moulding or a reveal's body along a wall) or a slab edge (fascia, gutter) from its parameters
/// (feet in, mm out): its profile family's profile swept along each of its paths, as a rail is (mitred at bends,
/// capped at the ends). The profile's x across the path to the left of it (up × the path's direction), y up; moved
/// by the sweep's offsets (across, up). A wall sweep's path on side 1 mirrors x (to the right of its path), its
/// flip mirrors y (hanging down from its path); a slab edge's flip mirrors x. Returns at the ends, joins with other
/// sweeps and cuts by others are not built (said). Else why not.
pub fn profile_sweep(b: &Building, s: &bld::Sweep, notes: &mut Vec<String>) -> Option<Mesh> {
    let what = if s.class == "WallSweep" { "wall sweep" } else { "slab edge" };
    let profile = s.profile.or_else(|| s.type_id.and_then(|t| b.profile_types.get(&t).copied()));
    let Some(loops) = profile.and_then(|p| b.symbols.get(&p)).map(|p| &p.profile_loops).filter(|l| !l.is_empty()) else {
        notes.push(format!("{what} {}: its profile is not in the file - left out", s.id));
        return None;
    };
    if s.paths.is_empty() { notes.push(format!("{what} {}: its path is not in the file - left out", s.id)); return None; }
    if !s.joined.is_empty() { notes.push(format!("{what} {}: joined to other sweeps - its ends left square", s.id)); }
    if !s.cut_by.is_empty() { notes.push(format!("{what} {}: cut by other elements - not cut", s.id)); }
    let up = s.up.and_then(unit).unwrap_or([0.0, 0.0, 1.0]);
    let wall = s.class == "WallSweep";
    let (mut pts, mut tri): (Vec<P3>, Vec<[u32; 3]>) = (Vec::new(), Vec::new());
    for (k, path) in s.paths.iter().enumerate() {
        let (mx, my) = if wall { (s.sides.get(k) == Some(&1), s.flipped) } else { (s.flipped, false) };
        let Some(rings) = profile_rings(loops, s.offsets, mx, my) else { notes.push(format!("{what} {}: its profile has no area - left out", s.id)); return None; };
        // Its returns (a wall sweep's, at its free ends): the path turned at its end by the return's angle towards the
        // wall (the side away from the profile) and on for its length; one of no length closes the corner - the end cut
        // on the mitre such a turn would make.
        let mut path = path.clone();
        let mut ends: [Option<P3>; 2] = [None, None];
        let line: Vec<P3> = path.iter().flat_map(along).collect();
        for r in s.returns.iter().filter(|r| wall && r.path == k) {
            let (at, before) = if r.end == 0 { (line.first().copied(), line.iter().find(|q| dot(sub(**q, line[0]), sub(**q, line[0])) > 1e-18).copied()) } else { (line.last().copied(), line.iter().rev().find(|q| dot(sub(**q, line[line.len() - 1]), sub(**q, line[line.len() - 1])) > 1e-18).copied()) };
            let (Some(at), Some(before)) = (at, before) else { continue };
            // (Out of the path at this end, and the wall's side: away from the profile, which lies left of the path -
            // right when mirrored.)
            let Some(out) = unit(sub(at, before)) else { continue };
            let Some(left) = unit(cross(up, if r.end == 0 { [-out[0], -out[1], -out[2]] } else { out })) else { continue };
            let wall_side = if mx { left } else { [-left[0], -left[1], -left[2]] };
            let (c, sn) = (r.angle.cos(), r.angle.sin());
            let w = [0, 1, 2].map(|j| c * out[j] + sn * wall_side[j]);
            if r.length > 1e-9 {
                let far = [0, 1, 2].map(|j| at[j] + w[j] * r.length);
                if r.end == 0 { path.insert(0, Curve::Line { start: far, end: at }); } else { path.push(Curve::Line { start: at, end: far }); }
            } else if r.end == 0 {
                ends[0] = Some([-w[0], -w[1], -w[2]]);
            } else {
                ends[1] = Some(w);
            }
        }
        let Some(m) = sweep_rings_ends(&rings, &path, up, ends, &format!("{what} {}", s.id), notes) else { continue };
        let m = orient(m);
        let at = pts.len() as u32;
        pts.extend(m.0);
        tri.extend(m.1.iter().map(|t| t.map(|i| i + at)));
    }
    if tri.is_empty() { return None; }
    let mut m = (pts, tri);
    for p in &mut m.0 { for c in p.iter_mut() { *c *= FOOT_MM; } }
    Some(m)
}

/// A profile's loops as rings (feet): moved by `offset`, mirrored in x and/or y; the largest its outline
/// (counter-clockwise), the rest holes (clockwise). None when nothing has area.
fn profile_rings(loops: &[Vec<Curve>], offset: [f64; 2], mx: bool, my: bool) -> Option<Vec<Vec<[f64; 2]>>> {
    let mut rings: Vec<Vec<[f64; 2]>> = loops.iter().map(|l| {
        let mut r: Vec<[f64; 2]> = Vec::new();
        for c in l { for q in along(c) {
            let q = [(q[0] + offset[0]) * if mx { -1.0 } else { 1.0 }, (q[1] + offset[1]) * if my { -1.0 } else { 1.0 }];
            if r.last().is_none_or(|x| (x[0] - q[0]).hypot(x[1] - q[1]) > 1e-9) { r.push(q); }
        } }
        if r.len() > 1 && (r[0][0] - r[r.len() - 1][0]).hypot(r[0][1] - r[r.len() - 1][1]) < 1e-9 { r.pop(); }
        r
    }).filter(|r| r.len() >= 3).collect();
    let signed = |r: &Vec<[f64; 2]>| (0..r.len()).map(|i| { let (a, c) = (r[i], r[(i + 1) % r.len()]); a[0] * c[1] - c[0] * a[1] }).sum::<f64>() / 2.0;
    rings.sort_by(|x, y| signed(y).abs().total_cmp(&signed(x).abs()));
    for (k, r) in rings.iter_mut().enumerate() { if (signed(r) > 0.0) != (k == 0) { r.reverse(); } }
    (!rings.is_empty()).then_some(rings)
}

/// Rings (feet) swept along a path's curves: x across to the left of the path (up × its direction), y the rest of the
/// turn; mitred at bends (the section carried along the incoming piece onto the bisecting plane), capped at the ends
/// of an open path. Feet, not yet oriented.
fn sweep_rings(rings: &[Vec<[f64; 2]>], path: &[Curve], up: P3, what: &str, notes: &mut Vec<String>) -> Option<Mesh> {
    sweep_rings_ends(rings, path, up, [None, None], what, notes)
}

/// [`sweep_rings`], an open path's start and end cut on the mitre with a way the path would come from before its start
/// and go on in after its end (a return of no length), where given.
fn sweep_rings_ends(rings: &[Vec<[f64; 2]>], path: &[Curve], up: P3, ends: [Option<P3>; 2], what: &str, notes: &mut Vec<String>) -> Option<Mesh> {
    let mut pts: Vec<P3> = Vec::new();
    for c in path { for q in along(c) { if pts.last().is_none_or(|x| dot(sub(*x, q), sub(*x, q)).sqrt() > 1e-9) { pts.push(q); } } }
    let closed = pts.len() > 2 && dot(sub(pts[0], pts[pts.len() - 1]), sub(pts[0], pts[pts.len() - 1])).sqrt() < 1e-9;
    if closed { pts.pop(); }
    let n = pts.len();
    if n < 2 { notes.push(format!("{what}: its path has no length - left out")); return None; }
    let segs = if closed { n } else { n - 1 };
    let dir: Vec<P3> = (0..segs).map(|i| unit(sub(pts[(i + 1) % n], pts[i]))).collect::<Option<_>>()?;
    let frame = |t: P3| -> Option<(P3, P3)> { let x = unit(cross(up, t)).or_else(|| unit(cross([1.0, 0.0, 0.0], t)))?; Some((x, cross(t, x))) };
    let mut all: Vec<P3> = Vec::new();
    for i in 0..n {
        let (t_in, t_out) = match (closed, i) {
            (false, 0) => (dir[0], dir[0]),
            (false, k) if k == n - 1 => (dir[k - 1], dir[k - 1]),
            (_, k) => (dir[(k + segs - 1) % segs], dir[k % segs]),
        };
        // (An open end with a way before or after it: its mitre with that way, the profile still square to its own.)
        let other = match (closed, i) {
            (false, 0) => ends[0].and_then(unit),
            (false, k) if k == n - 1 => ends[1].and_then(unit),
            _ => None,
        };
        let (x, y) = frame(t_in)?;
        let m = match other {
            Some(o) => unit([t_in[0] + o[0], t_in[1] + o[1], t_in[2] + o[2]]).unwrap_or(t_in),
            None => unit([t_in[0] + t_out[0], t_in[1] + t_out[1], t_in[2] + t_out[2]]).unwrap_or(t_in),
        };
        let along_in = dot(m, t_in);
        if along_in < 0.1 { notes.push(format!("{what}: its path turns back on itself - left out")); return None; }
        for r in rings { for p in r {
            let off = [x[0] * p[0] + y[0] * p[1], x[1] * p[0] + y[1] * p[1], x[2] * p[0] + y[2] * p[1]];
            let k = -dot(m, off) / along_in;
            all.push([pts[i][0] + off[0] + t_in[0] * k, pts[i][1] + off[1] + t_in[1] * k, pts[i][2] + off[2] + t_in[2] * k]);
        } }
    }
    let per: usize = rings.iter().map(|r| r.len()).sum();
    let mut tri: Vec<[u32; 3]> = Vec::new();
    for i in 0..segs {
        let (s0, s1) = (i * per, ((i + 1) % n) * per);
        let mut start = 0;
        for r in rings {
            let l = r.len();
            for j in 0..l {
                let (a, c) = (start + j, start + (j + 1) % l);
                tri.push([(s0 + a) as u32, (s0 + c) as u32, (s1 + c) as u32]);
                tri.push([(s0 + a) as u32, (s1 + c) as u32, (s1 + a) as u32]);
            }
            start += l;
        }
    }
    if !closed {
        let mut idx: Vec<Vec<u32>> = Vec::new();
        let mut start = 0u32;
        for r in rings { idx.push((start..start + r.len() as u32).collect()); start += r.len() as u32; }
        let caps = crate::rvt_mesh::triangulate_rings(&all[..per], &idx[0], &idx[1..]);
        if caps.is_empty() { notes.push(format!("{what}: its profile could not be filled - left out")); return None; }
        // (The first cap facing back along the path, the last forward.)
        for (base, facing) in [(0usize, [-dir[0][0], -dir[0][1], -dir[0][2]]), ((n - 1) * per, dir[segs - 1])] {
            for t in &caps {
                let [a, c, d] = t.map(|k| k as usize + base);
                let nrm = cross(sub(all[c], all[a]), sub(all[d], all[a]));
                tri.push(if dot(nrm, facing) >= 0.0 { [a as u32, c as u32, d as u32] } else { [a as u32, d as u32, c as u32] });
            }
        }
    }
    Some((all, tri))
}

/// A curtain wall's mullion or panel (a family instance whose own symbol holds its path or cell) from its parameters
/// (feet in, mm out), placed by the instance. A mullion: its profile - a rectangle, its two widths across its path
/// (normal × path), its thickness along its normal about its offset - along its path (a line). A panel: its cell's
/// loops on its plane, its thickness about its offset along y × x of the plane (the other way when its cell is
/// flipped); an empty panel none. Else why not.
pub fn curtain_part(b: &Building, i: &bld::Instance, notes: &mut Vec<String>) -> Option<Mesh> {
    let s = i.symbol.and_then(|s| b.symbols.get(&s))?;
    let place = |m: Mesh| -> Mesh { let pts = m.0.iter().map(|p| i.transform.map_or(*p, |t| bld::apply(&t, *p))).collect(); (pts, m.1) };
    if let Some(m) = &s.mullion {
        let rect = m.profile.is_empty() || m.profile.contains("Rect");
        let Some(Curve::Line { start, end }) = m.path.clone() else { notes.push(format!("mullion {}: a path other than a line is left out", i.id)); return None; };
        let along = sub(end, start);
        let (Some(t), Some(n)) = (unit(along), unit(m.normal)) else { notes.push(format!("mullion {}: its path or normal has no length", i.id)); return None; };
        let a = cross(n, t);
        // Its profile: a profile family's type (its x across the path, its y along the normal, about the offset), else
        // the rectangle of its widths and thickness.
        let shape: Vec<Vec<[f64; 2]>> = if let Some(pid) = m.profile_id {
            let Some(loops) = b.symbols.get(&pid).map(|p| &p.profile_loops).filter(|l| !l.is_empty()) else { notes.push(format!("mullion {}: its profile is not in the file - left out", i.id)); return None; };
            profile_rings(loops, [0.0, m.offset], false, false)?
        } else if rect {
            let width = m.widths[0] + m.widths[1];
            if width <= 1e-9 || m.thickness <= 1e-9 { notes.push(format!("mullion {}: its type gives no width or thickness", i.id)); return None; }
            let (h0, h1) = (m.offset - m.thickness / 2.0, m.offset + m.thickness / 2.0);
            vec![vec![[-m.widths[0], h0], [m.widths[1], h0], [m.widths[1], h1], [-m.widths[0], h1]]]
        } else {
            notes.push(format!("mullion {}: a profile other than a rectangle or a profile family is left out", i.id));
            return None;
        };
        // Its ends trimmed to the neighbours there: one stopping at a neighbour's side ends on the side facing it (the
        // neighbour's width that way across its own path); a mitred end is left square.
        let (mut w0, mut w1) = (0.0, dot(along, along).sqrt());
        for tr in &m.trims {
            if tr.flags & 1 == 0 { if tr.flags & 2 != 0 { notes.push(format!("mullion {}: a mitred end left square", i.id)); } continue; }
            let Curve::Line { start: p0, end: p1 } = &tr.path else { notes.push(format!("mullion {}: trimmed to a curved neighbour - its end left as it is", i.id)); continue; };
            let nb = tr.neighbour.and_then(|id| b.symbols.get(&id)).and_then(|s| s.mullion.as_ref());
            let (Some(nb), Some(tn), Some(nn)) = (nb, unit(sub(*p1, *p0)), unit(tr.normal).or(Some(n))) else { notes.push(format!("mullion {}: its end's neighbour is not in the file - its end left as it is", i.id)); continue; };
            let an = cross(nn, tn);
            let (here, other) = if tr.end == 0 { (start, end) } else { (end, start) };
            let side = dot(sub(other, *p0), an);
            let reach = if side < 0.0 { -nb.widths[0] } else { nb.widths[1] };
            let k = dot(t, an);
            if k.abs() < 1e-6 { continue; }
            let at = dot(sub(here, start), t) + (reach - dot(sub(here, *p0), an)) / k;
            if tr.end == 0 { w0 = at; } else { w1 = at; }
        }
        if w1 - w0 <= 1e-9 { notes.push(format!("mullion {}: nothing left of it between its trimmed ends", i.id)); return None; }
        let mesh = prism(&[shape], start, a, n, t, w0, w1);
        return (!mesh.1.is_empty()).then(|| outward(place(mesh)));
    }
    if let Some(p) = &s.panel {
        if p.empty { return None; }
        let Some(pl) = &p.plane else { notes.push(format!("panel {}: its cell's plane did not read", i.id)); return None; };
        if p.thickness <= 1e-9 { notes.push(format!("panel {}: its type gives no thickness", i.id)); return None; }
        let (Some(x), Some(y)) = (unit(pl.x), unit(pl.y)) else { return None; };
        let mut n = cross(y, x);
        if p.flipped { n = [-n[0], -n[1], -n[2]]; }
        let rings: Vec<Vec<[f64; 2]>> = p.loops.iter().map(|l| {
            let mut r: Vec<[f64; 2]> = Vec::new();
            for c in l { for q in along(c) { let d = sub(q, pl.origin); let q = [dot(d, x), dot(d, y)]; if r.last().is_none_or(|z| (z[0] - q[0]).hypot(z[1] - q[1]) > 1e-9) { r.push(q); } } }
            if r.len() > 1 && (r[0][0] - r[r.len() - 1][0]).hypot(r[0][1] - r[r.len() - 1][1]) < 1e-9 { r.pop(); }
            r
        }).filter(|r| r.len() >= 3).collect();
        if rings.is_empty() { notes.push(format!("panel {}: its cell did not read", i.id)); return None; }
        let mut rings = rings;
        let area = |r: &Vec<[f64; 2]>| (0..r.len()).map(|k| { let (a, c) = (r[k], r[(k + 1) % r.len()]); a[0] * c[1] - c[0] * a[1] }).sum::<f64>().abs();
        rings.sort_by(|u, v| area(v).total_cmp(&area(u)));
        let mesh = prism(&[rings], pl.origin, x, y, n, p.offset - p.thickness / 2.0, p.offset + p.thickness / 2.0);
        return (!mesh.1.is_empty()).then(|| outward(place(mesh)));
    }
    None
}
