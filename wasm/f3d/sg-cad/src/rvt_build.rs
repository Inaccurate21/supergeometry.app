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
use std::collections::BTreeMap;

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
    let mut made: BTreeMap<(u32, u32), u32> = BTreeMap::new();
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
    let mut segs: BTreeMap<(u32, u32), i32> = BTreeMap::new();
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
        let mut next: BTreeMap<u32, Vec<u32>> = BTreeMap::new();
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
        let mut edges: BTreeMap<(u32, u32), i32> = BTreeMap::new();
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
    let mut keys: BTreeMap<(i64, i64), u32> = BTreeMap::new();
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
    let mut edges: BTreeMap<(u32, u32), i32> = BTreeMap::new();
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
    if matches!(w.curve, Curve::Arc { .. }) {
        let ends = [curved_end(model, b, w, 0, notes), curved_end(model, b, w, 1, notes)];
        return wall_body(model, b, w, [0.0; 2], ends, notes);
    }
    let cuts = joint_cuts(model, b, w, notes);
    if cuts.iter().all(Option::is_none) { return wall_body(model, b, w, [0.0; 2], [None; 2], notes); }
    let Curve::Line { start, end } = &w.curve else { return wall_body(model, b, w, [0.0; 2], [None; 2], notes) };
    let d = unit(sub(*end, *start))?;
    let (e0, e1) = (cuts[0].as_ref().map_or(0.0, |c| c.0), cuts[1].as_ref().map_or(0.0, |c| c.0));
    let mut longer = w.clone();
    longer.curve = Curve::Line { start: [start[0] - d[0] * e0, start[1] - d[1] * e0, start[2]], end: [end[0] + d[0] * e1, end[1] + d[1] * e1, end[2]] };
    let mut m = wall_body(model, b, &longer, [e0, e1], [None; 2], notes)?;
    for (n, o) in cuts.iter().flatten().flat_map(|c| c.1.iter().copied()) { m = clip(&m, n, o * FOOT_MM, true); }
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
/// "square off": square, said. Three or more walls: [`many_cuts`]. (Feet.)
fn joint_cuts(model: &Model, b: &Building, w: &Wall, notes: &mut Vec<String>) -> [Option<Cut>; 2] {
    let mut out = [None, None];
    let Curve::Line { start, end } = &w.curve else { return out };
    let Some((lo, hi)) = faces_of(b, w) else { return out };
    let Some(d) = unit([end[0] - start[0], end[1] - start[1], 0.0]) else { return out };
    let n = [-d[1], d[0], 0.0];
    let length = (end[0] - start[0]).hypot(end[1] - start[1]);
    for k in 0..2 {
        let list = &counting(model, b, w, k);
        let others: Vec<_> = list.iter().filter(|j| j.element != w.id).collect();
        if others.is_empty() || w.no_join[k] { continue; }
        if w.join_types[k] >= 2 { notes.push(format!("wall {}: a joint squared off is left as the wall's own end", w.id)); continue; }
        if others.len() > 1 {
            match many_cuts(b, w, k, list) {
                Ok(c) => out[k] = c,
                Err(why) => notes.push(format!("wall {}: a joint of {} walls at its end {why} - left square", w.id, others.len() + 1)),
            }
            continue;
        }
        let j = others[0];
        let Some(o) = b.walls.get(&j.element) else { continue };
        if !matches!(o.curve, Curve::Line { .. }) {
            // (A round wall: cut from where one face ends to where the other does.)
            let Some([a, c]) = curved_end(model, b, w, k, notes) else { continue };
            let at = |s: f64, off: f64| [start[0] + d[0] * s + n[0] * off, start[1] + d[1] * s + n[1] * off, 0.0];
            let (pa, pc) = (at(a, lo), at(c, hi));
            let Some(way) = unit(sub(pc, pa)) else { continue };
            let mut m = [-way[1], way[0], 0.0];
            if (dot(m, d) > 0.0) == (k == 0) { m = [-m[0], -m[1], 0.0]; }
            let ext = if k == 0 { -a.min(c) } else { a.max(c) - length };
            out[k] = Some((ext.max(0.0) + 0.01, vec![(m, dot(m, pa))]));
            continue;
        }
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
        let cut: (f64, P3, f64) = if kind == 1 && !side {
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
        } else {
            // A butt joint (or one on the other's side): to the other's far face if this wall runs on, else its near one.
            let runs_on = !side && list.first().map(|x| x.element) == Some(w.id);
            let f = if runs_on { far_o } else { near_o };
            let ext = [lo, hi].iter().map(|wo| beyond(meet(*wo, f))).fold(0.0f64, f64::max);
            let m = [-s * n_o[0], -s * n_o[1], 0.0];
            (ext, m, -s * (dot(n_o, [so[0], so[1], 0.0]) + f))
        };
        out[k] = Some((cut.0 + 0.01, vec![(cut.1, cut.2)]));
    }
    out
}

/// A wall's line in plan, moved to one of its faces: a straight line (a point of it and its direction) or a circle.
enum Way { Line(P3, P3), Round(P3, f64) }

/// A wall's location line in plan as a straight line or an arc: which side of it a point is on, its faces.
struct Plan { from: P3, to: P3, d0: P3, d1: P3, length: f64, round: Option<(P3, f64, bool)> }

fn plan_of(c: &Curve) -> Option<Plan> {
    let flat = |p: P3| [p[0], p[1], 0.0];
    let (from, to) = (flat(c.at(0.0)), flat(c.at(1.0)));
    match c {
        Curve::Line { .. } => { let d = unit(sub(to, from))?; Some(Plan { from, to, d0: d, d1: d, length: dot(sub(to, from), d), round: None }) }
        Curve::Arc { center, x_axis, y_axis, radius, start, end } => {
            let left = cross(*x_axis, *y_axis)[2] > 0.0; // (turning left: its centre on its left)
            let o = flat(*center);
            let dir = |p: P3| { let r = sub(p, o); unit(if left { [-r[1], r[0], 0.0] } else { [r[1], -r[0], 0.0] }) };
            Some(Plan { from, to, d0: dir(from)?, d1: dir(to)?, length: radius * (end - start), round: Some((o, *radius, left)) })
        }
        _ => None,
    }
}

impl Plan {
    /// How far to its left a point is.
    fn left_of(&self, p: P3) -> f64 {
        match self.round {
            None => dot(sub(p, self.from), [-self.d0[1], self.d0[0], 0.0]),
            Some((c, r, left)) => { let q = sub(p, c); let far = q[0].hypot(q[1]); if left { r - far } else { far - r } }
        }
    }
    fn face(&self, off: f64) -> Way {
        match self.round {
            None => Way::Line([self.from[0] - self.d0[1] * off, self.from[1] + self.d0[0] * off, 0.0], self.d0),
            Some((c, r, left)) => Way::Round(c, if left { r - off } else { r + off }),
        }
    }
    /// How far along it (from its start, at its own radius) a point is; near the end `k` of it.
    fn along(&self, p: P3, k: usize) -> f64 {
        match self.round {
            None => dot(sub(p, self.from), self.d0),
            Some((c, r, left)) => {
                let (a, b) = (sub(if k == 0 { self.from } else { self.to }, c), sub(p, c));
                let t = (a[0] * b[1] - a[1] * b[0]).atan2(dot(a, b)) * if left { 1.0 } else { -1.0 };
                (if k == 0 { 0.0 } else { self.length }) + t * r
            }
        }
    }
    fn point(&self, s: f64) -> P3 {
        match self.round {
            None => [self.from[0] + self.d0[0] * s, self.from[1] + self.d0[1] * s, 0.0],
            Some((c, r, left)) => { let a = sub(self.from, c); let t = s / r * if left { 1.0 } else { -1.0 }; [c[0] + a[0] * t.cos() - a[1] * t.sin(), c[1] + a[0] * t.sin() + a[1] * t.cos(), 0.0] }
        }
    }
}

/// Where two ways meet, the place nearest `p`.
fn meeting(a: &Way, b: &Way, p: P3) -> Option<P3> {
    let near = |v: Vec<P3>| v.into_iter().min_by(|x, y| { let d = |q: &P3| (q[0] - p[0]).hypot(q[1] - p[1]); d(x).total_cmp(&d(y)) });
    match (a, b) {
        (Way::Line(o, d), Way::Line(q, e)) => { let c = d[0] * e[1] - d[1] * e[0]; if c.abs() < 1e-9 { return None; } let r = sub(*q, *o); let t = (r[0] * e[1] - r[1] * e[0]) / c; Some([o[0] + d[0] * t, o[1] + d[1] * t, 0.0]) }
        (Way::Line(o, d), Way::Round(c, r)) | (Way::Round(c, r), Way::Line(o, d)) => {
            let m = dot(sub(*c, *o), *d);
            let foot = [o[0] + d[0] * m, o[1] + d[1] * m, 0.0];
            let h = r * r - dot(sub(foot, *c), sub(foot, *c));
            if h < 0.0 { return None; }
            near([-h.sqrt(), h.sqrt()].iter().map(|t| [foot[0] + d[0] * t, foot[1] + d[1] * t, 0.0]).collect())
        }
        (Way::Round(c, r), Way::Round(e, q)) => {
            let v = sub(*e, *c);
            let l = v[0].hypot(v[1]);
            if l < 1e-9 { return None; }
            let x = (l * l + r * r - q * q) / (2.0 * l);
            let h = r * r - x * x;
            if h < 0.0 { return None; }
            let (u, n) = ([v[0] / l, v[1] / l], [-v[1] / l, v[0] / l]);
            near([-h.sqrt(), h.sqrt()].iter().map(|t| [c[0] + u[0] * x + n[0] * t, c[1] + u[1] * x + n[1] * t, 0.0]).collect())
        }
    }
}

/// Where a wall ends at a joint with one other wall, either of them round (an arc): the places along it (from its
/// start) its two faces - `lo` and `hi` - end at. By the straight walls' rules: a butt joint, the wall listed first on
/// to the other's far face, the other to its near one; one ending on another's side to that side; a mitre from where
/// the inner faces meet to where the outer ones do. (No real one seen: the rules are the straight walls'.) None: its
/// own end, said when it is a joint that is not followed.
fn curved_end(model: &Model, b: &Building, w: &Wall, k: usize, notes: &mut Vec<String>) -> Option<[f64; 2]> {
    let list = counting(model, b, w, k);
    let others: Vec<_> = list.iter().filter(|j| j.element != w.id).collect();
    if others.is_empty() || w.no_join[k] { return None; }
    if w.join_types[k] >= 2 { notes.push(format!("wall {}: a joint squared off is left as the wall's own end", w.id)); return None; }
    if others.len() > 1 { notes.push(format!("wall {}: a joint of {} walls, a curved one among them - left square", w.id, others.len() + 1)); return None; }
    let j = others[0];
    let o = b.walls.get(&j.element)?;
    let ((lo, hi), (olo, ohi)) = (faces_of(b, w)?, faces_of(b, o)?);
    let (Some(own), Some(their)) = (plan_of(&w.curve), plan_of(&o.curve)) else { notes.push(format!("wall {}: its joint with wall {}, along a curve that is no arc, is left square", w.id, o.id)); return None };
    let p = if k == 0 { own.from } else { own.to };
    let side = j.end >= 2;
    let there = if side { their.left_of(p).abs() < 1e-3 + ohi.max(-olo) } else { let q = if j.end == 0 { their.from } else { their.to }; (q[0] - p[0]).hypot(q[1] - p[1]) < 1e-3 };
    if !there { notes.push(format!("wall {}: its joint with wall {} is not where both walls are - left square", w.id, o.id)); return None; }
    // (In line, or nearly: nothing to cut.)
    let dir = if k == 0 { own.d0 } else { own.d1 };
    let theirs = if side { let s = their.along(p, 0); let (a, c) = (their.point(s - 1e-4), their.point(s + 1e-4)); unit(sub(c, a))? } else if j.end == 0 { their.d0 } else { their.d1 };
    if (dir[0] * theirs[1] - dir[1] * theirs[0]).abs() < 0.05 { return None; }
    // Which side of the other wall this one comes from, and this one's side the other goes off to: a little way along.
    let step = (hi - lo).max(ohi - olo).min(own.length / 2.0);
    let from = their.left_of(own.point(if k == 0 { step } else { own.length - step }));
    let (near_o, far_o) = if from > 0.0 { (ohi, olo) } else { (olo, ohi) };
    let ends = |wo: f64, f: f64| -> Option<f64> { meeting(&own.face(wo), &their.face(f), p).map(|q| own.along(q, k)) };
    let cut = if w.join_types[k] == 1 && !side {
        let step = (hi - lo).max(ohi - olo).min(their.length / 2.0);
        let goes = own.left_of(their.point(if j.end == 0 { step } else { their.length - step }));
        if goes > 0.0 { [ends(lo, far_o), ends(hi, near_o)] } else { [ends(lo, near_o), ends(hi, far_o)] }
    } else {
        let f = if !side && list.first().map(|x| x.element) == Some(w.id) { far_o } else { near_o };
        [ends(lo, f), ends(hi, f)]
    };
    let [Some(a), Some(c)] = cut else { notes.push(format!("wall {}: its faces do not meet wall {}'s - left square", w.id, o.id)); return None };
    // (Reaching far past the joint, or most of the wall away: not a joint this makes sense of.)
    let e = if k == 0 { 0.0 } else { own.length };
    if (a - e).abs().max((c - e).abs()) > (own.length / 2.0).min(8.0 * (hi - lo).max(ohi - olo)) { notes.push(format!("wall {}: its joint with wall {} is too slanted - left square", w.id, o.id)); return None; }
    Some([a, c])
}

/// How far a wall's end is lengthened, and the planes it is then cut by (each `n·p <= o` kept).
type Cut = (f64, Vec<(P3, f64)>);

/// The walls of the joint at a wall's end `k` that shape it, in the file's order: layered walls that stand at some height
/// this one does too. (As the reader's authors found on a real project's 360 walls: a corner's list names the walls of
/// the storeys above and below it and room separation lines as well, which cut nothing.)
fn counting(model: &Model, b: &Building, w: &Wall, k: usize) -> Vec<bld::JoinedEnd> {
    let upright = |w: &Wall| -> Option<(f64, f64)> {
        let base = w.base?;
        Some((base, w.height.filter(|h| *h > 0.0).map(|h| base + h).or_else(|| w.top_level.and_then(|l| model.level(l)).map(|l| l.elevation))?))
    };
    let own = upright(w);
    w.joins[k].iter().filter(|j| j.element == w.id || b.walls.get(&j.element).is_some_and(|o| {
        faces_of(b, o).is_some() && match (own, upright(o)) { (Some(p), Some(q)) => p.0 < q.1 - 1e-6 && q.0 < p.1 - 1e-6, _ => true }
    })).cloned().collect()
}

/// The cut of a straight wall's end `k` where three or more walls meet. A butt joint, as the reader's authors found it
/// on a real project: the wall listed first runs on to the far face of the second (in line with it: it stays at the
/// joint), the others stop at the first one's near face (in line with it: where it ends); an end on another's side
/// stops at that side. A mitre (ours, no real one seen): cut on both sides, from the joint's point to where its face
/// meets the facing one of the next wall round.
fn many_cuts(b: &Building, w: &Wall, k: usize, list: &[bld::JoinedEnd]) -> Result<Option<Cut>, String> {
    let Curve::Line { start, end } = &w.curve else { return Ok(None) };
    let (Some((lo, hi)), Some(d)) = (faces_of(b, w), unit([end[0] - start[0], end[1] - start[1], 0.0])) else { return Ok(None) };
    let p = if k == 0 { [start[0], start[1], 0.0] } else { [end[0], end[1], 0.0] };
    let n = [-d[1], d[0], 0.0];
    // (Away from the joint, along the wall.)
    let u = if k == 0 { d } else { [-d[0], -d[1], 0.0] };
    let first = list.first().is_some_and(|j| j.element == w.id);
    struct Other { side: bool, u: P3, n: P3, at: P3, lo: f64, hi: f64, right: f64 }
    let mut others: Vec<Other> = Vec::new();
    for j in list.iter().filter(|j| j.element != w.id) {
        let o = b.walls.get(&j.element).ok_or_else(|| format!("has wall {}, which did not read", j.element))?;
        let Curve::Line { start: so, end: eo } = &o.curve else { return Err(format!("has wall {}, which is not straight", o.id)) };
        let (Some((olo, ohi)), Some(d_o)) = (faces_of(b, o), unit([eo[0] - so[0], eo[1] - so[1], 0.0])) else { return Err(format!("has wall {} of no known width", o.id)) };
        let n_o = [-d_o[1], d_o[0], 0.0];
        let side = j.end >= 2;
        let (q, uo) = if j.end == 1 { (eo, [-d_o[0], -d_o[1], 0.0]) } else { (so, d_o) };
        let at = [q[0], q[1], 0.0];
        let there = if side { dot(sub(p, at), n_o).abs() < 1e-3 + ohi.max(-olo) } else { dot(sub(p, at), sub(p, at)).sqrt() < 1e-3 };
        if !there { return Err(format!("is not where wall {} is", o.id)); }
        others.push(Other { side, u: uo, n: n_o, at, lo: olo, hi: ohi, right: if j.end == 1 { ohi } else { olo } });
    }
    let across = |o: &Other| dot(o.n, u).abs() >= 0.05;
    let mut cuts: Vec<(P3, f64)> = Vec::new();
    let mut ext = 0.0f64;
    if w.join_types[k] == 1 {
        if others.iter().any(|o| o.side) { return Err("is a mitre with a wall that runs past it".into()); }
        let turn = |o: &Other| { let a = (u[0] * o.u[1] - u[1] * o.u[0]).atan2(dot(u, o.u)); if a < 0.0 { a + 2.0 * std::f64::consts::PI } else { a } };
        if others.iter().any(|o| !(0.05..=2.0 * std::f64::consts::PI - 0.05).contains(&turn(o))) { return Err("has walls one over another".into()); }
        let left = others.iter().min_by(|a, c| turn(a).total_cmp(&turn(c)));
        let right = others.iter().max_by(|a, c| turn(a).total_cmp(&turn(c)));
        // (This wall's faces to the left and the right of the way it runs from the joint, as offsets along `n`.)
        let (own_left, own_right) = if k == 0 { (hi, lo) } else { (lo, hi) };
        for (o, own, theirs) in [(left, own_left, None), (right, own_right, Some(()))].into_iter().filter_map(|(o, f, r)| o.map(|o| (o, f, r))) {
            let theirs = if theirs.is_none() { o.right } else { o.lo + o.hi - o.right };
            let line = if across(o) {
                let from = [p[0] + n[0] * own, p[1] + n[1] * own, 0.0];
                let t = (theirs - dot(o.n, sub(from, o.at))) / dot(o.n, u);
                [from[0] + u[0] * t - p[0], from[1] + u[1] * t - p[1], 0.0]
            } else { n };
            let Some(l) = unit(line) else { continue };
            ext = ext.max(-dot(line, u));
            let mut m = [-l[1], l[0], 0.0];
            if dot(m, u) > 0.0 { m = [-m[0], -m[1], 0.0]; }
            cuts.push((m, dot(m, p)));
        }
    } else {
        // The plane of a wall's face near this one or far from it, and how far past the joint this wall reaches to it.
        let mut to = |o: &Other, near: bool| {
            let s = if dot(o.n, u) > 0.0 { 1.0 } else { -1.0 };
            let f = if (s > 0.0) == near { o.hi } else { o.lo };
            for wo in [lo, hi] {
                let from = [p[0] + n[0] * wo, p[1] + n[1] * wo, 0.0];
                ext = ext.max(-(f - dot(o.n, sub(from, o.at))) / dot(o.n, u));
            }
            cuts.push(([-s * o.n[0], -s * o.n[1], 0.0], -s * (dot(o.n, o.at) + f)));
        };
        let sides: Vec<&Other> = others.iter().filter(|o| o.side && across(o)).collect();
        if !sides.is_empty() {
            for o in sides { to(o, true); }
        } else if first {
            if across(&others[0]) { to(&others[0], false); }
        } else if across(&others[0]) {
            to(&others[0], true);
        } else if let Some(second) = others.get(1).filter(|o| list.get(1).is_some_and(|j| j.element != w.id) && across(o)) {
            // (In line with the first, which runs on to the second's far face: from there.)
            to(second, true);
        }
    }
    Ok((!cuts.is_empty()).then_some((ext + 0.01, cuts)))
}

/// A straight wall's edited profile in its side view (along it from its start, up from 0; feet) as shapes: each an
/// outline, then its holes; `ext`: how far the wall was lengthened at each end for its joints - where the profile
/// reaches the wall's own end, it goes on to the new one. None, said why, where it is not the wall's.
fn profile_shapes(w: &Wall, start: P3, d: P3, length: f64, ext: [f64; 2], notes: &mut Vec<String>) -> Option<Vec<Vec<Vec<[f64; 2]>>>> {
    let n = [-d[1], d[0], 0.0];
    let mut rings: Vec<Vec<[f64; 2]>> = Vec::new();
    let (mut aside, mut lo, mut hi) = (Vec::new(), f64::INFINITY, f64::NEG_INFINITY);
    for l in &w.profile {
        let mut ring: Vec<[f64; 2]> = Vec::new();
        // (Its curves end to end: each turned round where it runs the other way.)
        for (i, c) in l.iter().enumerate() {
            let mut q: Vec<P3> = along(c);
            let far = |a: P3, c: P3| dot(sub(a, c), sub(a, c));
            let turned = match (i, l.get(i + 1)) {
                (0, Some(next)) => { let e = along(next); let (a, z) = (e[0], e[e.len() - 1]); far(q[0], a).min(far(q[0], z)) < far(q[q.len() - 1], a).min(far(q[q.len() - 1], z)) }
                _ => ring.last().is_some_and(|r| { let v = |p: P3| { let s = sub(p, start); (dot(s, d) - r[0]).hypot(p[2] - r[1]) }; v(q[q.len() - 1]) < v(q[0]) }),
            };
            if turned { q.reverse(); }
            for p in q {
                let s = sub(p, start);
                aside.push(dot(s, n));
                let v = [dot([s[0], s[1], 0.0], d), p[2]];
                (lo, hi) = (lo.min(v[0]), hi.max(v[0]));
                if ring.last().is_none_or(|r| (r[0] - v[0]).hypot(r[1] - v[1]) > 1e-6) { ring.push(v); }
            }
        }
        if ring.len() > 1 && (ring[0][0] - ring[ring.len() - 1][0]).hypot(ring[0][1] - ring[ring.len() - 1][1]) < 1e-6 { ring.pop(); }
        if ring.len() >= 3 { rings.push(ring); }
    }
    let one = aside.iter().all(|a| (a - aside[0]).abs() < 1e-3) && aside.first().is_some_and(|a| a.abs() < 10.0);
    if rings.is_empty() || !one || hi < ext[0] - 1e-3 || lo > length - ext[1] + 1e-3 {
        notes.push(format!("wall {}: its edited profile did not read where the wall is - built without it", w.id));
        return None;
    }
    // On from the wall's own ends to the lengthened ones.
    let mut more: Vec<Vec<[f64; 2]>> = Vec::new();
    for (at, to) in [(ext[0], 0.0), (length - ext[1], length)] {
        if (to - at).abs() < 1e-9 { continue; }
        for r in &rings { for i in 0..r.len() {
            let (a, c) = (r[i], r[(i + 1) % r.len()]);
            if (a[0] - at).abs() < 1e-4 && (c[0] - at).abs() < 1e-4 && (a[1] - c[1]).abs() > 1e-6 {
                let (z0, z1) = (a[1].min(c[1]), a[1].max(c[1]));
                let (x0, x1) = (at.min(to), at.max(to));
                more.push(vec![[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
            }
        } }
    }
    let whole = rings.overlay(&Vec::<Vec<[f64; 2]>>::new(), OverlayRule::Subject, FillRule::EvenOdd);
    Some(if more.is_empty() { whole } else { whole.overlay(&more, OverlayRule::Union, FillRule::NonZero) })
}

fn wall_body(model: &Model, b: &Building, w: &Wall, ext: [f64; 2], ends: [Option<[f64; 2]>; 2], notes: &mut Vec<String>) -> Option<Mesh> {
    // An edited profile: a straight wall's (another's said, and built without it).
    let profile = match &w.curve {
        _ if w.profile.is_empty() => None,
        Curve::Line { start, end } => {
            let d = unit([end[0] - start[0], end[1] - start[1], 0.0])?;
            profile_shapes(w, *start, d, (end[0] - start[0]).hypot(end[1] - start[1]), ext, notes)
        }
        _ => { notes.push(format!("wall {}: the edited profile of a wall that is not straight is not followed", w.id)); None }
    };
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
        if holes.is_empty() && under.is_empty() && ends.iter().all(Option::is_none) { return Some(outward(band(&side(lo), &side(hi), base, base + height))); }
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
        let mut cuts: Vec<f64> = (0..=strips).map(|i| length * i as f64 / strips as f64).collect();
        // (An end at a joint: its first or last strip drawn out or back to where each face ends.)
        let step = length / strips as f64;
        let inner = [ends[0].map_or(0.0, |e| e[0].max(e[1])), ends[1].map_or(length, |e| e[0].min(e[1]))];
        let last = cuts.len() - 1;
        let mut i = 0;
        cuts.retain(|c| { let keep = i == 0 || i == last || (*c > inner[0] + 0.25 * step && *c < inner[1] - 0.25 * step); i += 1; keep });
        if cuts.len() < 3 { cuts = vec![0.0, (inner[0] + inner[1]) / 2.0, length]; }
        let (c0, c1) = (cuts[1], cuts[cuts.len() - 2]);
        let curve = w.curve.clone();
        let place = |q: [f64; 2], off: f64| -> P3 {
            let at = |e: [f64; 2]| e[0] + (e[1] - e[0]) * (off - lo) / (hi - lo);
            let mut s = q[0];
            if let (Some(e), true) = (ends[0], s < c0) { s = at(e) + (c0 - at(e)) * s / c0; }
            if let (Some(e), true) = (ends[1], s > c1) { s = c1 + (at(e) - c1) * (s - c1) / (length - c1); }
            let f = s / length;
            let (a, e) = (curve.at(f - 1e-6), curve.at(f + 1e-6));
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
    if holes.is_empty() && under.is_empty() && profile.is_none() { return Some(outward(band(&side(lo), &side(hi), base, base + height))); }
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
    // (An edited profile: its own outline, above a base attached to floors.)
    let whole: Vec<Vec<Vec<[f64; 2]>>> = match profile {
        Some(p) if w.attachments.iter().any(|a| !a.top) => p.overlay(&[vec![[-1.0, base], [length + 1.0, base], [length + 1.0, base + 1e4], [-1.0, base + 1e4]]], OverlayRule::Intersect, FillRule::NonZero),
        Some(p) => p,
        None => vec![vec![outline]],
    };
    let shapes: Vec<Vec<Vec<[f64; 2]>>> = if holes.is_empty() { whole } else { whole.overlay(&holes, OverlayRule::Difference, FillRule::NonZero) };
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
    let mut edges: std::collections::BTreeMap<(u32, u32), i32> = std::collections::BTreeMap::new();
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
pub fn stair_run(model: &Model, b: &Building, r: &bld::StairRun, type_id: Option<i64>, base: f64, notes: &mut Vec<String>) -> Option<Mesh> {
    if r.spiral { return spiral_run(model, b, r, type_id, base, notes); }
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
    if let Some(m) = side_nosed_run(b, r, type_id, length, [s0[0], s0[1], base + r.bottom], d, a, width) { return Some(outward(m)); }
    let shapes = run_shapes(model, b, r, type_id, length, true, notes)?;
    // (The profile plane: x along the run from the start riser line, y up from the run's bottom; extruded across from
    // the start line's start.)
    let origin = [s0[0], s0[1], base + r.bottom];
    let m = prism(&shapes, origin, d, [0.0, 0.0, 1.0], a, 0.0, width);
    (!m.1.is_empty()).then(|| outward(m))
}

/// A straight run of treads alone, their nosing profile along their fronts and both sides: out past the run's width by
/// the profile's reach, the corners mitred, square at the back. Each tread's section is its profile and the slab behind
/// it as one outline; at each of its corners the tread is, in plan, a rectangle as far in from its edges as that corner
/// is from the front. None: the run is not such a one.
fn side_nosed_run(b: &Building, r: &bld::StairRun, type_id: Option<i64>, length: f64, origin: P3, d: P3, a: P3, width: f64) -> Option<Mesh> {
    let parts = type_id.and_then(|t| b.stair_parts.get(&t))?;
    let tt = parts.tread?;
    let n = r.risers as usize;
    if parts.monolithic || parts.riser.is_some() || parts.nosing_placement != 3 || n < 2 || r.top - r.bottom <= 1e-9 { return None; }
    let rings = parts.nosing_profile.and_then(|p| b.symbols.get(&p)).and_then(|p| profile_rings(&p.profile_loops, [0.0, 0.0], false, false))?;
    let far = rings[0].iter().fold(0.0f64, |m, p| m.max(p[0]));
    let h = (r.top - r.bottom) / n as f64;
    let whole = r.treads.len() >= n - 1 && r.treads.iter().all(|t| *t > 1e-9) && (r.treads[..n - 1].iter().sum::<f64>() - length).abs() < 1e-6;
    let depths: Vec<f64> = if whole && r.treads.len() <= n { r.treads.clone() } else { vec![length / (n - 1) as f64; n - 1] };
    if far <= 1e-9 || depths.iter().any(|x| *x <= far) { return None; }
    let (mut all, mut tri): Mesh = (Vec::new(), Vec::new());
    let mut from = 0.0;
    for (k, depth) in depths.iter().enumerate() {
        let back = depth + if k + 1 == n { 0.0 } else { parts.nosing.max(0.0) };
        let slab = vec![vec![[far, -tt], [back, -tt], [back, 0.0], [far, 0.0]]];
        let made = vec![rings[0].clone()].overlay(&slab, OverlayRule::Union, FillRule::NonZero);
        let [shape] = &made[..] else { return None };
        let [ring] = &shape[..] else { return None };
        // (The outline from the back's one corner round the front to the other: in from the edge, and up.)
        let m = ring.len();
        let at_back = |i: usize| (ring[i % m][0] - back).abs() < 1e-7;
        let i0 = (0..m).find(|i| at_back(*i) && !at_back(i + 1))?;
        let i1 = (i0 + 1..i0 + m).find(|i| at_back(*i))?;
        if i1 - i0 < 3 || (i1 + 1..i0 + m).any(|i| !at_back(i)) { return None; }
        let chain: Vec<[f64; 2]> = (i0 + 1..i1).map(|i| ring[i % m]).collect();
        let last = chain.len() - 1;
        let top = (k + 1) as f64 * h;
        let base = all.len() as u32;
        // Per corner: the back left, front left, front right, back right of its rectangle.
        for q in &chain {
            let inn = q[0].min(far);
            for (x, y) in [(back, inn - far), (q[0], inn - far), (q[0], width + far - inn), (back, width + far - inn)] {
                all.push([0, 1, 2].map(|c| origin[c] + d[c] * (from + x) + a[c] * y + if c == 2 { top + q[1] } else { 0.0 }));
            }
        }
        let v = |i: usize, j: u32| base + 4 * i as u32 + j;
        // The front, the two sides and the back between each corner and the next; the top and the bottom.
        for i in 0..last {
            for j in 0..4 { let j1 = (j + 1) % 4; tri.push([v(i, j), v(i, j1), v(i + 1, j1)]); tri.push([v(i, j), v(i + 1, j1), v(i + 1, j)]); }
        }
        tri.push([v(0, 0), v(0, 2), v(0, 1)]);
        tri.push([v(0, 0), v(0, 3), v(0, 2)]);
        tri.push([v(last, 0), v(last, 1), v(last, 2)]);
        tri.push([v(last, 0), v(last, 2), v(last, 3)]);
        from += depth;
    }
    Some((all, tri))
}

/// Whether a landing the run leaves (its start on it) is the run type's own tread (its type's treads and risers taken
/// from the run's).
fn leaves_its_tread(model: &Model, b: &Building, run: i64) -> bool {
    b.landings.values().any(|l| l.joins.contains(&(run, 1)) && model.element(l.id).and_then(|e| e.type_id).and_then(|t| b.stair_parts.get(&t)).is_some_and(|p| p.same_as_run))
}

/// A run's side outline (feet): x along the run from its start riser line (`length` to its end riser line), y up from
/// its bottom. The treads' depths, nosing to nosing, from the file only when `file_treads` (and they add up), else
/// equal. As the reader's authors checked them on a real project (crates/rvt/README.md): a tread's front on its riser
/// line, its riser the nosing length behind that; a riser from its base up to the underside of the tread above, the last
/// one too; leaning risers from their base up to that front. A monolithic run: its steps, down to a line the structural
/// depth (square to it) below the one through the risers' bases. Else why not.
fn run_shapes(model: &Model, b: &Building, r: &bld::StairRun, type_id: Option<i64>, length: f64, file_treads: bool, notes: &mut Vec<String>) -> Option<Vec<Vec<Vec<[f64; 2]>>>> {
    let n = r.risers as usize;
    let rise = r.top - r.bottom;
    if n < 2 || rise <= 1e-9 { notes.push(format!("stair run {}: no risers to build", r.id)); return None; }
    let h = rise / n as f64;
    // (As many treads as risers: the last one a tread at the top, past the end riser line.)
    let whole = r.treads.len() >= n - 1 && r.treads.iter().all(|t| *t > 1e-9) && (r.treads[..n - 1].iter().sum::<f64>() - length).abs() < 1e-6;
    let depths: Vec<f64> = if file_treads && whole && r.treads.len() <= n { r.treads.clone() } else { vec![length / (n - 1) as f64; n - 1] };
    let mut s = vec![0.0];
    for t in &depths { s.push(s.last().unwrap() + t); }
    let parts = type_id.and_then(|t| b.stair_parts.get(&t)).copied().unwrap_or_default();
    let (monolithic, depth) = type_id.and_then(|t| b.run_types.get(&t)).copied().unwrap_or((parts.monolithic, 0.0));
    let nose = parts.nosing.max(0.0);
    if monolithic {
        if depth <= 1e-9 { notes.push(format!("stair run {}: its type gives no structural depth - left out", r.id)); return None; }
        // (Its underside: from the floor up to the back of the last tread.)
        let m = (rise - h) / length;
        let down = depth * (1.0 + m * m).sqrt();
        let end = s[n - 1] + nose;
        let under = |x: f64| m * (x - nose) - down;
        let x0 = nose + down / m;
        let mut p: Vec<[f64; 2]> = vec![[nose, 0.0]];
        for k in 0..n - 1 { p.push([s[k], (k + 1) as f64 * h]); p.push([s[k + 1] + nose, (k + 1) as f64 * h]); }
        if x0 < end - 1e-9 { p.push([end, under(end)]); p.push([x0, 0.0]); } else { p.push([end, 0.0]); }
        return Some(vec![vec![p]]);
    }
    if parts.tread.is_none() && parts.riser.is_none() { notes.push(format!("stair run {}: its type has neither treads nor risers - left out", r.id)); return None; }
    let tt = parts.tread.unwrap_or(0.0);
    // A riser's front at a height over its base; its thickness square to it, so more along the run where it leans.
    let lean = if parts.slanted { nose / h } else { 0.0 };
    let front = |k: usize, over: f64| s[k] + nose - lean * over;
    let thick = parts.riser.map(|t| t * (1.0 + lean * lean).sqrt());
    let mut rects: Vec<Vec<[f64; 2]>> = Vec::new();
    if parts.tread.is_some() {
        // (The run type's nosing profile: its x into the tread from the front, its y up from the top; the strip it spans
        // cut to it.)
        let nosing = parts.nosing_profile.and_then(|p| b.symbols.get(&p)).and_then(|p| profile_rings(&p.profile_loops, [0.0, 0.0], false, false)).filter(|_| {
            if parts.slanted { notes.push(format!("stair run {}: a nosing profile on leaning risers is left out", r.id)); }
            !parts.slanted
        });
        if nosing.is_some() && parts.nosing_placement != 0 { notes.push(format!("stair run {}: its nosing profile runs along the treads' fronts only", r.id)); }
        for k in 0..depths.len() {
            let top = (k + 1) as f64 * h;
            let (x0, x1) = (s[k], s[k] + lean * tt);
            // (On to the next riser - under it to its back, or to its front down behind the tread; a top tread its depth.)
            let (y0, y1) = if k + 1 == n { (s[k + 1], s[k + 1]) } else if parts.tread_under_riser { let t = thick.unwrap_or(0.0); (front(k + 1, 0.0) + t, front(k + 1, -tt) + t) } else { (front(k + 1, 0.0), front(k + 1, -tt)) };
            let mut start = [x0, x1];
            if let Some(rings) = &nosing {
                let far = rings[0].iter().fold(0.0f64, |a, p| a.max(p[0]));
                if far > 1e-9 && far < depths[k] {
                    rects.push(rings[0].iter().map(|p| [x0 + p[0], top + p[1]]).collect());
                    start = [x0 + far, x0 + far];
                }
            }
            rects.push(vec![[start[1], top - tt], [y1, top - tt], [y0, top], [start[0], top]]);
        }
    }
    if let Some(t) = thick {
        let behind = leaves_its_tread(model, b, r.id);
        for k in 0..n {
            let (base, high) = (k as f64 * h, h - tt);
            // (Standing on the tread below, or reaching down behind it - the first behind the landing the run leaves.)
            let low = if parts.tread_under_riser || (k == 0 && !behind) { 0.0 } else { -tt };
            if high - low > 1e-9 { rects.push(vec![[front(k, low), base + low], [front(k, low) + t, base + low], [front(k, high) + t, base + high], [front(k, high), base + high]]); }
        }
    }
    // (Treads and risers touch along their edges: as one outline, one solid - boxes meeting only at edges make none.)
    let one = |r: &mut Vec<[f64; 2]>| { let a: f64 = (0..r.len()).map(|i| { let (p, q) = (r[i], r[(i + 1) % r.len()]); p[0] * q[1] - q[0] * p[1] }).sum(); if a < 0.0 { r.reverse(); } };
    for r in &mut rects { one(r); }
    Some(rects.overlay(&Vec::<Vec<[f64; 2]>>::new(), OverlayRule::Subject, FillRule::NonZero))
}

/// A spiral run from its parameters (feet in, mm out): its layout's centre, inner and outer radii and riser lines (in
/// plan; each riser at the angle of its line's middle). Its side outline as a straight run's (see [`stair_run`]),
/// measured along its middle line (halfway between its radii: x the angle turned × that radius), bent round its centre
/// - each point at its angle, between the radii, its height kept; the curved faces in pieces of at most 5°. Treads
/// equal (the file's depths are along the straight); the risers' angles from the file when there is one per riser,
/// else equal between the first and the last. Else why not.
fn spiral_run(model: &Model, b: &Building, r: &bld::StairRun, type_id: Option<i64>, base: f64, notes: &mut Vec<String>) -> Option<Mesh> {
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
    let shapes = run_shapes(model, b, r, type_id, length, false, notes)?;
    let (t0, z0) = (th[0], base + r.bottom);
    // (A riser line moved on by the nosing length keeps parallel, so it turns more near the centre: up to there past each
    // riser line, the rest of the tread evenly.)
    let nose = type_id.and_then(|t| b.stair_parts.get(&t)).map_or(0.0, |p| p.nosing.max(0.0));
    let deep = length / (n - 1) as f64;
    let nose = if nose / r_in < 0.9 * deep / rw && nose < 0.9 * deep { nose } else { 0.0 };
    let at = |x: f64, v: f64, rad: f64| {
        let j = ((x + 1e-9) / deep).floor();
        let u = (x - j * deep).max(0.0);
        let past = if nose <= 1e-9 { u / rw } else { let by = (nose / rad).asin(); if u <= nose { by * u / nose } else { by + (deep / rw - by) * (u - nose) / (deep - nose) } };
        let t = t0 + sgn * (j * deep / rw + past);
        [cx + rad * t.cos(), cy + rad * t.sin(), z0 + v]
    };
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
/// beyond the end line, up to where a tread there would have its underside), no nosing. Else why not.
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
        if parts.nosing > 1e-9 { notes.push(format!("stair run {}: a winder's nosings are left out", r.id)); }
        for k in 0..n - 1 {
            let top = (k + 1) as f64 * h;
            cells.push((quad(lines[k], lines[k + 1]), (top - h - depth).max(0.0), top));
        }
    } else {
        let tt = parts.tread.unwrap_or(0.0);
        if parts.tread.is_none() && parts.riser.is_none() { notes.push(format!("stair run {}: its type has neither treads nor risers - left out", r.id)); return None; }
        if parts.nosing > 1e-9 { notes.push(format!("stair run {}: a winder's nosings are left out", r.id)); }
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
                cells.push((quad(lines[k], shifted(lines[k], away, rt)), low, rise - tt));
            }
        }
    }
    let cells: Vec<(Vec<[f64; 2]>, f64, f64)> = cells.into_iter().map(|(q, lo, hi)| (q, z0 + lo, z0 + hi)).collect();
    let Some(m) = cells_mesh(&cells) else { notes.push(format!("stair run {}: its steps could not be joined - left out", r.id)); return None; };
    Some(outward(m))
}

/// A solid between outlines at two heights (feet): each ring's points in pairs, at the top and at the
/// bottom (points may repeat); the first ring the outside (counter-clockwise), the rest holes (clockwise).
fn loft_rings(rings: &[Vec<([f64; 2], [f64; 2])>], top: f64, bottom: f64) -> Option<Mesh> {
    let mut verts: Vec<P3> = Vec::new();
    let mut id = |p: P3| -> u32 {
        let near = |q: &P3| (0..3).all(|k| (q[k] - p[k]).abs() < 1e-7);
        verts.iter().position(near).unwrap_or_else(|| { verts.push(p); verts.len() - 1 }) as u32
    };
    let ids: Vec<Vec<[u32; 2]>> = rings.iter().map(|r| r.iter().map(|(a, c)| [id([a[0], a[1], top]), id([c[0], c[1], bottom])]).collect()).collect();
    let mut tri: Vec<[u32; 3]> = Vec::new();
    let mut put = |t: [u32; 3]| if t[0] != t[1] && t[1] != t[2] && t[2] != t[0] { tri.push(t); };
    for r in &ids { for i in 0..r.len() {
        let (p, q) = (r[i], r[(i + 1) % r.len()]);
        put([p[1], q[1], q[0]]);
        put([p[1], q[0], p[0]]);
    } }
    for side in 0..2 {
        let mut loops: Vec<Vec<u32>> = ids.iter().map(|r| r.iter().map(|p| p[side]).collect::<Vec<u32>>()).collect();
        for l in &mut loops { l.dedup(); while l.len() > 1 && l[0] == l[l.len() - 1] { l.pop(); } }
        let caps = crate::rvt_mesh::triangulate_rings(&verts, &loops[0], &loops[1..]);
        if caps.is_empty() { return None; }
        for t in caps {
            let [a, b, c] = t.map(|i| verts[i as usize]);
            let up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0.0;
            put(if up == (side == 0) { t } else { [t[0], t[2], t[1]] });
        }
    }
    Some((verts, tri))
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
    let mut owner: std::collections::BTreeMap<(usize, usize), usize> = std::collections::BTreeMap::new();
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
    let mut ids: std::collections::BTreeMap<(usize, usize), u32> = std::collections::BTreeMap::new();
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
    // (A cut right beside a corner would only make slivers.)
    let corners = xs.clone();
    while k * step < hi { if !corners.iter().any(|x| (x - k * step).abs() < step / 20.0) { xs.push(k * step); } k += 1.0; }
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
    let mut ids: std::collections::BTreeMap<(usize, usize, usize), u32> = std::collections::BTreeMap::new();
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
pub fn landing(model: &Model, b: &Building, l: &bld::Landing, type_id: Option<i64>, base: f64, notes: &mut Vec<String>) -> Option<Mesh> {
    let own = type_id.and_then(|t| b.stair_parts.get(&t)).copied().unwrap_or_default();
    // Its treads as its runs' type has them: the landing is that type's tread, and where a run leaves it, it reaches on
    // past the start riser line to the first riser - under it to its back, where risers stand on the treads.
    let run_parts = |run: i64| model.element(run).and_then(|e| e.type_id).and_then(|t| b.stair_parts.get(&t)).copied();
    let of_run = if own.same_as_run { l.joins.iter().find_map(|(run, _)| run_parts(*run)) } else { None };
    let thickness = match &of_run { Some(p) => p.tread.unwrap_or(0.0), None if own.monolithic || own.tread.is_none() => own.thickness, None => own.tread.unwrap_or(0.0) };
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
    let Some(p) = of_run.filter(|_| !l.joins.is_empty()) else { return plan_prism(&rings, top, top - thickness).map(outward) };
    if p.nosing_profile.is_some() && l.joins.iter().any(|j| j.1 == 2) { notes.push(format!("landing {}: its nosing profile is left out, its edge plain", l.id)); }
    // Its outline at its top and at its underside, a point of one for each of the other's. Along a run's riser line the
    // edge moved out: where a run leaves it, to its first riser's back (or front) and on along it down; where one
    // arrives, along its last riser's front, which meets the top at the riser line.
    let anticlockwise = |r: &Vec<[f64; 2]>| (0..r.len()).map(|i| { let (a, b) = (r[i], r[(i + 1) % r.len()]); a[0] * b[1] - b[0] * a[1] }).sum::<f64>() > 0.0;
    for (k, r) in rings.iter_mut().enumerate() { if anticlockwise(r) != (k == 0) { r.reverse(); } }
    let mut both: Vec<Vec<([f64; 2], [f64; 2])>> = rings.iter().map(|r| r.iter().map(|p| (*p, *p)).collect()).collect();
    for (run, end) in &l.joins {
        let (Some(p), Some(r)) = (run_parts(*run), b.stair_runs.get(run)) else { continue };
        let lean = if p.slanted && r.risers > 0 && r.top - r.bottom > 1e-9 { p.nosing.max(0.0) * r.risers as f64 / (r.top - r.bottom) } else { 0.0 };
        let (line, out) = match end {
            1 => (&r.start, p.nosing.max(0.0) + if p.tread_under_riser { p.riser.unwrap_or(0.0) * (1.0 + lean * lean).sqrt() } else { 0.0 }),
            2 => (&r.end, 0.0),
            _ => continue,
        };
        let low = if *end == 1 { out + lean * thickness } else { -lean * thickness };
        if out.abs() <= 1e-9 && low.abs() <= 1e-9 { continue; }
        let Some(Curve::Line { start, end: stop }) = line else { notes.push(format!("landing {}: its edge at run {run} is not straight - left as drawn", l.id)); continue };
        // (The edge it lies on, whole or in part; along it, out to its right.)
        let ends = [[start[0], start[1]], [stop[0], stop[1]]];
        let ring = &mut both[0];
        let found = (0..ring.len()).find_map(|i| {
            let (a, c) = (ring[i].0, ring[(i + 1) % ring.len()].0);
            let len = (c[0] - a[0]).hypot(c[1] - a[1]);
            if len <= 1e-9 { return None; }
            let d = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
            let on = ends.map(|q| ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1], ((q[0] - a[0]) * d[1] - (q[1] - a[1]) * d[0]).abs()));
            let (lo, hi) = (on[0].0.min(on[1].0).max(0.0), on[0].0.max(on[1].0).min(len));
            (on.iter().all(|o| o.1 < 1e-4) && hi - lo > 1e-6).then_some((i, a, d, lo, hi))
        });
        let Some((i, a, d, lo, hi)) = found else { notes.push(format!("landing {}: run {run} does not start or end on its edge - left as drawn", l.id)); continue };
        let at = |x: f64, by: f64| [a[0] + d[0] * x + d[1] * by, a[1] + d[1] * x - d[0] * by];
        let mut add = vec![(at(lo, out), at(lo, low)), (at(hi, out), at(hi, low))];
        // (An edge moved in at a corner takes the corner with it, along the edge next to it.)
        let n = ring.len();
        let len = (ring[(i + 1) % n].0[0] - a[0]).hypot(ring[(i + 1) % n].0[1] - a[1]);
        let slid = |ring: &Vec<([f64; 2], [f64; 2])>, corner: usize, step: usize| -> Option<[f64; 2]> {
            let c = ring[corner].0;
            let next = (1..n).map(|k| ring[(corner + k * step) % n].0).find(|q| (q[0] - c[0]).hypot(q[1] - c[1]) > 1e-6)?;
            let into = -((next[0] - c[0]) * d[1] - (next[1] - c[1]) * d[0]);
            let t = -low / into;
            (into > 1e-9 && t < 1.0).then(|| [c[0] + (next[0] - c[0]) * t, c[1] + (next[1] - c[1]) * t])
        };
        let first = (low < 0.0 && lo < 1e-6).then(|| slid(ring, i, n - 1)).flatten();
        let last = (low < 0.0 && hi > len - 1e-6).then(|| slid(ring, (i + 1) % n, 1)).flatten();
        match last { Some(q) => { ring[(i + 1) % n].1 = q; add.pop(); } None => add.push((at(hi, 0.0), at(hi, 0.0))) }
        match first { Some(q) => { ring[i].1 = q; add.remove(0); } None => add.insert(0, (at(lo, 0.0), at(lo, 0.0))) }
        ring.splice(i + 1..i + 1, add);
    }
    loft_rings(&both, top, top - thickness).map(outward)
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
    let Some(rings) = profile_rings(loops, [0.0, 0.0], false, false) else { notes.push(format!("rail {}: its profile has no area - left out", s.id)); return None; };
    let up = s.up.and_then(unit).unwrap_or([0.0, 0.0, 1.0]);
    let radius = s.type_id.and_then(|t| b.rail_joins.get(&t)).filter(|t| t.kind == 1).map_or(0.0, |t| t.fillet_radius);
    let mut all: Mesh = (Vec::new(), Vec::new());
    for way in path {
        let way = if radius > 1e-6 { rounded(way, radius, up) } else { way.clone() };
        // (A free end on a sloped line or a helix is cut plumb: square to it in plan.)
        let plumb = |c: Option<&Curve>, f: f64| -> Option<P3> {
            let t = match c? { Curve::Line { start, end } => unit(sub(*end, *start))?, c @ Curve::Helix { .. } => unit(sub(c.at((f + 1e-5).min(1.0)), c.at((f - 1e-5).max(0.0))))?, _ => return None };
            let h = unit([t[0], t[1], 0.0])?;
            let k = 2.0 * dot(t, h);
            Some([k * h[0] - t[0], k * h[1] - t[1], k * h[2] - t[2]])
        };
        let ends = [plumb(way.first(), 0.0), plumb(way.last(), 1.0)];
        let Some(m) = sweep_rings_ends(&rings, &way, up, ends, &format!("rail {}", s.id), notes) else { continue };
        let first = all.0.len() as u32;
        let m = orient(m);
        all.0.extend(m.0);
        all.1.extend(m.1.iter().map(|t| t.map(|i| i + first)));
    }
    (!all.1.is_empty()).then(|| outward(all))
}

/// A rail's path with the corners of its lines rounded by `radius`, where the arcs fit on the lines (the rest stay
/// corners): an arc touching both; a corner that turns neither about `up` nor in one upright plane, round in plan and
/// rising at one slope. (As the reader's authors found the rails real projects keep.)
fn rounded(way: &[Curve], radius: f64, up: P3) -> Vec<Curve> {
    let line = |c: &Curve| match c { Curve::Line { start, end } => unit(sub(*end, *start)).map(|d| (*start, *end, d, { let l = sub(*end, *start); dot(l, l).sqrt() })), _ => None };
    let gap = |a: P3, b: P3| dot(sub(a, b), sub(a, b)).sqrt();
    let n = way.len();
    let closed = n > 2 && gap(way[0].at(0.0), way[n - 1].at(1.0)) < 1e-6;
    // Per corner (after piece i): how much of both lines it takes (measured along them), and what goes in its place.
    let flat = |v: P3| { let k = dot(v, up); sub(v, [up[0] * k, up[1] * k, up[2] * k]) };
    let mut corners: Vec<Option<([f64; 2], Vec<Curve>)>> = vec![None; n];
    for i in 0..if closed { n } else { n.saturating_sub(1) } {
        let (Some((_, p, d1, _)), Some((q, _, d2, _))) = (line(&way[i]), line(&way[(i + 1) % n])) else { continue };
        if gap(p, q) > 1e-6 { continue; }
        let axis = cross(d1, d2);
        let sin = dot(axis, axis).sqrt();
        if sin < 1e-6 { continue; }
        let k = axis.map(|v| v / sin);
        let arc = |d1: P3, d2: P3, at: P3| -> Option<(f64, Curve, f64)> {
            // (Touching both lines `t` from the corner; its centre off the first line's side the way it turns.)
            let ax = unit(cross(d1, d2))?;
            let turn = dot(d1, d2).clamp(-1.0, 1.0).acos();
            let t = radius * (turn / 2.0).tan();
            let side = cross(ax, d1);
            let c = [0, 1, 2].map(|j| at[j] - d1[j] * t + side[j] * radius);
            Some((t, Curve::Arc { center: c, x_axis: side.map(|v| -v), y_axis: d1, radius, start: 0.0, end: turn }, turn))
        };
        let upright = dot(k, up).abs();
        if upright > 1.0 - 1e-6 || upright < 1e-6 {
            if let Some((t, c, _)) = arc(d1, d2, p) { corners[i] = Some(([t, t], vec![c])); }
        } else if let (Some(h1), Some(h2)) = (unit(flat(d1)), unit(flat(d2))) {
            let Some((t, c, turn)) = arc(h1, h2, p) else { continue };
            let (t1, t2) = (t / dot(d1, h1), t / dot(d2, h2));
            let (z0, z1) = (-t1 * dot(d1, up), t2 * dot(d2, up));
            let Curve::Arc { center, x_axis, y_axis, radius, start, end } = c else { continue };
            corners[i] = Some(([t1, t2], vec![Curve::Helix { center: [0, 1, 2].map(|j| center[j] + up[j] * z0), x_axis, y_axis, z_axis: up, radius, rise: (z1 - z0) / turn, start, end }]));
        }
    }
    // (A line too short for the arcs at both its ends keeps both corners.)
    for i in 0..n {
        let before = if i > 0 { i - 1 } else if closed { n - 1 } else { usize::MAX };
        let Some((.., l)) = line(&way[i]) else { continue };
        let takes = corners.get(before).and_then(|c| c.as_ref()).map_or(0.0, |c| c.0[1]) + corners[i].as_ref().map_or(0.0, |c| c.0[0]);
        if takes > l + 1e-9 {
            if before != usize::MAX { corners[before] = None; }
            corners[i] = None;
        }
    }
    let mut out = Vec::new();
    for i in 0..n {
        let before = if i > 0 { i - 1 } else if closed { n - 1 } else { usize::MAX };
        match line(&way[i]) {
            Some((p, q, d, l)) => {
                let t0 = corners.get(before).and_then(|c| c.as_ref()).map_or(0.0, |c| c.0[1]);
                let t1 = corners[i].as_ref().map_or(0.0, |c| c.0[0]);
                if l - t0 - t1 > 1e-9 { out.push(Curve::Line { start: [0, 1, 2].map(|j| p[j] + d[j] * t0), end: [0, 1, 2].map(|j| q[j] - d[j] * t1) }); }
            }
            None => out.push(way[i].clone()),
        }
        if let Some((_, c)) = &corners[i] { out.extend(c.iter().cloned()); }
    }
    out
}

/// A wall sweep (a moulding or a reveal's body along a wall) or a slab edge (fascia, gutter) from its parameters
/// (feet in, mm out): its profile family's profile swept along each of its paths, as a rail is (mitred at bends,
/// capped at the ends). The profile's x across the path to the left of it (up × the path's direction), y up; moved
/// by the sweep's offsets (across, up). A wall sweep's path on side 1 mirrors x (to the right of its path), its
/// flip mirrors y (hanging down from its path); a slab edge's flip mirrors x. Returns at the ends, joins with other
/// sweeps and cuts by others are not built (said). Else why not.
pub fn profile_sweep(b: &Building, s: &bld::Sweep, bbox: Option<[f64; 6]>, notes: &mut Vec<String>) -> Option<Mesh> {
    // (A slab edge's profile lies on the side of its path where the element's box is; the box can reach past it, so only
    // when the side its flip names does not fit in the box and the other one does.)
    let Some(bbox) = bbox.filter(|_| s.class != "WallSweep") else { return profile_sweep_on(b, s, s.flipped, notes) };
    let fits = |m: &Mesh| m.0.iter().all(|p| (0..3).all(|k| p[k] / FOOT_MM > bbox[k] - 0.02 && p[k] / FOOT_MM < bbox[k + 3] + 0.02));
    let made = profile_sweep_on(b, s, s.flipped, notes)?;
    if fits(&made) { return Some(made); }
    let other = profile_sweep_on(b, s, !s.flipped, &mut Vec::new()).filter(fits);
    Some(other.unwrap_or(made))
}

fn profile_sweep_on(b: &Building, s: &bld::Sweep, flipped: bool, notes: &mut Vec<String>) -> Option<Mesh> {
    let what = if s.class == "WallSweep" { "wall sweep" } else { "slab edge" };
    let profile = s.profile.or_else(|| s.type_id.and_then(|t| b.profile_types.get(&t).copied()));
    let Some(loops) = profile.and_then(|p| b.symbols.get(&p)).map(|p| &p.profile_loops).filter(|l| !l.is_empty()) else {
        notes.push(format!("{what} {}: its profile is not in the file - left out", s.id));
        return None;
    };
    if s.paths.is_empty() { notes.push(format!("{what} {}: its path is not in the file - left out", s.id)); return None; }
    if s.cut_by.iter().any(|c| !s.joined.iter().any(|j| j.2 == *c)) { notes.push(format!("{what} {}: cut by other elements - not cut", s.id)); }
    let up = s.up.and_then(unit).unwrap_or([0.0, 0.0, 1.0]);
    let wall = s.class == "WallSweep";
    let (mut pts, mut tri): (Vec<P3>, Vec<[u32; 3]>) = (Vec::new(), Vec::new());
    for (k, path) in s.paths.iter().enumerate() {
        let (mx, my) = if wall { (s.sides.get(k) == Some(&1), s.flipped) } else { (flipped, false) };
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
        // Where it meets another sweep (or its own other path): both cut on the plane halfway between their ways there.
        for (_, end, other) in s.joined.iter().filter(|j| j.0 == k) {
            let Some(at) = (if *end == 0 { line.first() } else { line.last() }).copied() else { continue };
            let near = |q: &P3| dot(sub(*q, at), sub(*q, at)) < 1e-6;
            let away = b.sweeps.get(other).into_iter().flat_map(|o| o.paths.iter().enumerate()).filter(|(i, _)| *other != s.id || *i != k).find_map(|(_, p)| {
                let q: Vec<P3> = p.iter().flat_map(along).collect();
                if near(q.first()?) { q.iter().find(|x| !near(x)).and_then(|x| unit(sub(*x, q[0]))) }
                else if near(q.last()?) { q.iter().rev().find(|x| !near(x)).and_then(|x| unit(sub(*x, q[q.len() - 1]))) }
                else { None }
            });
            match away {
                Some(_) if s.returns.iter().any(|r| r.path == k && r.end == *end && r.length > 1e-9) => { notes.push(format!("{what} {}: both a return and a joint at one end - the joint left square", s.id)); }
                Some(w) => ends[*end as usize] = Some(if *end == 0 { [-w[0], -w[1], -w[2]] } else { w }),
                None => notes.push(format!("{what} {}: the sweep {other} it is joined to does not meet it - its end left square", s.id)),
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
    // Its points, and the way it runs into and out of each: along the curve itself. (Taken from the chords between the
    // points, a bend's ends came out turned by half a step.)
    let mut pts: Vec<P3> = Vec::new();
    let mut ways: Vec<(P3, P3)> = Vec::new();
    for c in path {
        let q = along(c);
        let last = q.len() - 1;
        for (i, p) in q.iter().enumerate() {
            let f = i as f64 / last as f64;
            let t = match c {
                Curve::Line { start, end } => unit(sub(*end, *start)),
                _ => unit(sub(c.at((f + 1e-5).min(1.0)), c.at((f - 1e-5).max(0.0)))),
            };
            let Some(t) = t else { continue };
            if pts.last().is_none_or(|x| dot(sub(*x, *p), sub(*x, *p)).sqrt() > 1e-9) { pts.push(*p); ways.push((t, t)); } else if let Some(w) = ways.last_mut() { w.1 = t; }
        }
    }
    let closed = pts.len() > 2 && dot(sub(pts[0], pts[pts.len() - 1]), sub(pts[0], pts[pts.len() - 1])).sqrt() < 1e-9;
    if closed { pts.pop(); if let Some(w) = ways.pop() { ways[0].0 = w.0; } }
    let n = pts.len();
    if n < 2 { notes.push(format!("{what}: its path has no length - left out")); return None; }
    let segs = if closed { n } else { n - 1 };
    let dir: Vec<P3> = (0..segs).map(|i| unit(sub(pts[(i + 1) % n], pts[i]))).collect::<Option<_>>()?;
    let frame = |t: P3| -> Option<(P3, P3)> { let x = unit(cross(up, t)).or_else(|| unit(cross([1.0, 0.0, 0.0], t)))?; Some((x, cross(t, x))) };
    let mut all: Vec<P3> = Vec::new();
    for i in 0..n {
        let (t_in, t_out) = match (closed, i) {
            (false, 0) => (ways[0].1, ways[0].1),
            (false, k) if k == n - 1 => (ways[k].0, ways[k].0),
            (_, k) => ways[k],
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
                // (Split one way and the other by turns: along a rising bend the strips are twisted, and all split one
                // way they cut into the body or stood out of it the same way each - 1 % of its volume.)
                if i % 2 == 0 {
                    tri.push([(s0 + a) as u32, (s0 + c) as u32, (s1 + c) as u32]);
                    tri.push([(s0 + a) as u32, (s1 + c) as u32, (s1 + a) as u32]);
                } else {
                    tri.push([(s0 + a) as u32, (s0 + c) as u32, (s1 + a) as u32]);
                    tri.push([(s0 + c) as u32, (s1 + c) as u32, (s1 + a) as u32]);
                }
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

/// A mullion's strip in its curtain wall's plane, across its path (towards normal × path): what its neighbours are
/// trimmed to. A border one's: from its path to its whole width; a corner's: half its depth or its leg either side; a
/// profile family's: its profile's width; any other's: its second width either side.
fn strip(b: &Building, m: &bld::MullionSym) -> [f64; 2] {
    if let Some(l) = m.profile_id.and_then(|p| b.symbols.get(&p)).map(|p| &p.profile_loops).filter(|l| !l.is_empty()) {
        let x = l.iter().flatten().flat_map(along).map(|p| p[0]);
        return x.fold([f64::INFINITY, f64::NEG_INFINITY], |[a, c], v| [a.min(v), c.max(v)]);
    }
    let w = if m.profile.contains("Quad") { m.depths[0] / 2.0 } else if m.profile.contains("SysVMullion") { m.legs[0] } else if m.flags & 4 != 0 { return [0.0, m.widths[0] + m.widths[1]]; } else { m.widths[1] };
    [-w, w]
}

/// The planes a mullion's end at `here` is cut by (each `n·p <= o` kept), `u` the way it runs from there, `n` its
/// normal and `a` across it (`own`: its strip along it): a butt stops along the side of the neighbour facing it, a
/// mitre runs between the two strips' corners farthest out and in. (The rules the reader's authors checked on 127 of
/// 130 trimmed ends of real projects: crates/rvt/README.md.)
#[allow(clippy::too_many_arguments)]
fn mullion_end(m: &bld::MullionSym, own: [f64; 2], nb: &bld::MullionSym, theirs: [f64; 2], tr: &bld::MullionTrim, here: P3, u: P3, n: P3, a: P3) -> Result<Vec<(P3, f64)>, String> {
    let mut pieces: Vec<(P3, bool)> = Vec::new();
    for c in std::iter::once(&tr.path).chain(&tr.more) {
        let Curve::Line { start: p0, end: p1 } = c else { return Err("it is trimmed to a curved neighbour".into()) };
        let far = |q: P3| dot(sub(q, here), sub(q, here)).sqrt();
        let (near, other) = if far(*p0) <= far(*p1) { (*p0, *p1) } else { (*p1, *p0) };
        let v = unit(sub(other, near)).ok_or("its neighbour's path has no length")?;
        // (Its end at the joint, or - a neighbour running on past it - the joint on it.)
        let past = far(near) > 1e-3;
        if past && { let s = sub(here, near); let l = dot(s, v); l < 0.0 || (dot(s, s) - l * l).max(0.0).sqrt() > 1e-3 } { return Err("its neighbour does not reach it".into()); }
        pieces.push((v, past));
    }
    // Each piece's near side: across it towards this mullion, how far.
    let border = tr.flags & 1 != 0;
    let full = nb.widths[0] + nb.widths[1];
    let mut sides: Vec<(P3, f64, P3)> = Vec::new();
    for (v, past) in &pieces {
        let Some(q) = unit(sub(u, [v[0] * dot(u, *v), v[1] * dot(u, *v), v[2] * dot(u, *v)])).filter(|_| dot(u, *v).abs() < 1.0 - 1e-6) else { continue };
        // (A border neighbour's whole width lies on the corner's inside: for a border mullion the side its own lies on.)
        let inside = !(m.flags & 4 != 0 && !past && dot(a, *v) < 0.0);
        let reach = if border { if inside { full } else { 0.0 } } else { 
            let an = unit(cross(n, *v)).ok_or("its neighbour runs along its normal")?;
            // (Its strip is across its own path, which may run the other way: the same either side but a profile family's.)
            let same = match &tr.path { Curve::Line { start, end } => dot(sub(*end, *start), *v) > 0.0, _ => true };
            let [lo, hi] = if same { theirs } else { [-theirs[1], -theirs[0]] };
            if dot(an, q) > 0.0 { hi } else { -lo }
        };
        sides.push((q, reach, *v));
    }
    // (In line with it: nothing to cut.)
    if sides.is_empty() { return Ok(Vec::new()); }
    if tr.flags & 2 != 0 && sides.len() == 1 {
        let (q, reach, v) = sides[0];
        // The neighbour's strip along `q`; the two strips' corners, the farthest out and in along both.
        let there = if border { if reach > 0.0 { [0.0, full] } else { [-full, 0.0] } } else { [-(theirs[1] - theirs[0] - reach), reach] };
        let k = dot(u, q);
        let mut corners: Vec<P3> = Vec::new();
        for o in own { for f in there {
            let s = (f - o * dot(a, q)) / k;
            corners.push([0, 1, 2].map(|i| here[i] + a[i] * o + u[i] * s));
        } }
        let out = [u[0] + v[0], u[1] + v[1], u[2] + v[2]];
        let by = |x: &&P3, y: &&P3| dot(**x, out).total_cmp(&dot(**y, out));
        let (Some(least), Some(most)) = (corners.iter().min_by(by), corners.iter().max_by(by)) else { return Ok(Vec::new()) };
        let mut c = unit(cross(sub(*most, *least), n)).ok_or("its mitre has no direction")?;
        if dot(c, u) > 0.0 { c = [-c[0], -c[1], -c[2]]; }
        if dot(c, u) > -0.05 { return Err("its mitre is too sharp to cut".into()); }
        return Ok(vec![(c, dot(c, *least))]);
    }
    if sides.len() == 2 {
        // (Two pieces of a neighbour bending there: both sides cut it where they open towards it.)
        let (v1, v2) = (sides[0].2, sides[1].2);
        if dot(u, v1).clamp(-1.0, 1.0).acos() + dot(u, v2).clamp(-1.0, 1.0).acos() > std::f64::consts::PI + 1e-6 { return Err("its neighbour bends away from it".into()); }
    }
    Ok(sides.iter().map(|(q, reach, _)| ([-q[0], -q[1], -q[2]], -(dot(*q, here) + reach))).collect())
}

/// A straight mullion of a round profile, placed (`path`: its two ends): the type's radius is not among the sizes the
/// reader knows, but the box the file stores says it. A round bar of length L along t with radius r is `|t_i| L + 2 r
/// sqrt(1 - t_i^2)` across axis i: three equations of two unknowns, taken only where they agree and the bar's middle is
/// where the path has it. Its ends square.
fn round_mullion(path: Vec<P3>, offset: f64, bbox: Option<[f64; 6]>) -> Result<Mesh, &'static str> {
    let bb = bbox.ok_or("a round one whose box is not in the file is left out")?;
    let far = sub(path[1], path[0]);
    let t = unit(far).ok_or("its path has no length")?;
    let e = [bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]];
    let c: Vec<[f64; 2]> = t.iter().map(|x| [x.abs(), 2.0 * (1.0 - x * x).max(0.0).sqrt()]).collect();
    let sum = |f: &dyn Fn(usize) -> f64| (0..3).map(f).sum::<f64>();
    let (aa, ab, bb2) = (sum(&|k| c[k][0] * c[k][0]), sum(&|k| c[k][0] * c[k][1]), sum(&|k| c[k][1] * c[k][1]));
    let (ea, eb) = (sum(&|k| c[k][0] * e[k]), sum(&|k| c[k][1] * e[k]));
    let det = aa * bb2 - ab * ab;
    // (Leaning alike on all three axes, a longer bar and a thicker one have the same box.)
    if det.abs() < 1e-3 { return Err("a round one leaning so that its box does not say its radius is left out"); }
    let (len, r) = ((ea * bb2 - eb * ab) / det, (aa * eb - ab * ea) / det);
    let length = dot(far, far).sqrt();
    if r < 1e-3 || len < 1e-3 || len > length + 2.0 * r + 1e-3 || (0..3).any(|k| (c[k][0] * len + c[k][1] * r - e[k]).abs() > 1e-3) { return Err("a round one whose box does not fit a round bar along its path is left out"); }
    let mid = [(bb[0] + bb[3]) / 2.0, (bb[1] + bb[4]) / 2.0, (bb[2] + bb[5]) / 2.0];
    let from = sub(mid, path[0]);
    let at = dot(from, t);
    let aside = sub(from, [t[0] * at, t[1] * at, t[2] * at]);
    if dot(aside, aside).sqrt() > offset.abs() + r + 1e-3 || at < 0.0 || at > length { return Err("a round one whose box is not at its path is left out"); }
    let x = unit(cross(t, if t[2].abs() < 0.9 { [0.0, 0.0, 1.0] } else { [1.0, 0.0, 0.0] })).ok_or("its path has no length")?;
    let ring: Vec<[f64; 2]> = (0..72).map(|k| { let a = std::f64::consts::TAU * k as f64 / 72.0; [r * a.cos(), r * a.sin()] }).collect();
    Ok(outward(prism(&[vec![ring]], mid, x, cross(t, x), t, -len / 2.0, len / 2.0)))
}

/// A mullion bent out of its wall's plane - a round curtain wall's rail: an arc whose own plane holds the normal its
/// thickness runs along, which turns with it. Swept so, and taken only where the box the file stores bears it out.
fn bent_out(shape: &[Vec<[f64; 2]>], path: &Curve, normal: P3, place: &dyn Fn(Mesh) -> Mesh, bbox: Option<[f64; 6]>) -> Result<Mesh, &'static str> {
    let Curve::Arc { center, x_axis, y_axis, radius, .. } = path else { return Err("a path bent out of its wall's plane that is no arc is left out") };
    let z = unit(cross(*x_axis, *y_axis)).ok_or("its path's plane did not read")?;
    let n = unit(normal).ok_or("its normal has no length")?;
    let bb = bbox.ok_or("one bent out of its wall's plane whose box is not in the file is left out")?;
    // (Towards the arc's middle or away from it: as at the end of it the stored normal is nearest to being square to.)
    let out = [0.0, 0.5, 1.0].iter().map(|f| dot(sub(path.at(*f), *center), n) / radius).max_by(|a, b| a.abs().total_cmp(&b.abs())).unwrap_or(0.0);
    if dot(z, n).abs() > 1e-6 || out.abs() < 0.5 { return Err("a path bent out of its wall's plane any other way than round it is left out"); }
    let (p0, p1) = (path.at(0.499), path.at(0.501));
    let rho = sub(path.at(0.5), *center);
    let (s, c) = (out.signum(), dot(cross(z, rho), sub(p1, p0)).signum());
    // (Its section: across is s c z, the thickness s ρ; the sweep's own axes are z × t = -c ρ and z.)
    let turned: Vec<Vec<[f64; 2]>> = shape.iter().map(|r| r.iter().map(|q| [-c * s * q[1], s * c * q[0]]).collect()).collect();
    let mesh = place(sweep_rings(&turned, &[path.clone()], z, "", &mut Vec::new()).ok_or("its sweep failed")?);
    let off = 2e-3 * radius + 2e-3;
    let fits = (0..3).all(|k| {
        let lo = mesh.0.iter().fold(f64::INFINITY, |a, p| a.min(p[k]));
        let hi = mesh.0.iter().fold(f64::NEG_INFINITY, |a, p| a.max(p[k]));
        (lo - bb[k]).abs() < off && (hi - bb[k + 3]).abs() < off
    });
    if !fits { return Err("one bent out of its wall's plane comes out otherwise than its box in the file - left out"); }
    Ok(mesh)
}

/// A curtain wall's mullion or panel (a family instance whose own symbol holds its path or cell) from its parameters
/// (feet in, mm out), placed by the instance. A mullion: its profile along its path, its
/// ends trimmed to its neighbours ([`mullion_end`]). A panel: its cell's
/// loops on its plane, its thickness about its offset along y × x of the plane (the other way when its cell is
/// flipped); an empty panel none. Else why not.
pub fn curtain_part(b: &Building, i: &bld::Instance, bbox: Option<[f64; 6]>, notes: &mut Vec<String>) -> Option<Mesh> {
    let s = i.symbol.and_then(|s| b.symbols.get(&s))?;
    let place = |m: Mesh| -> Mesh { let pts = m.0.iter().map(|p| i.transform.map_or(*p, |t| bld::apply(&t, *p))).collect(); (pts, m.1) };
    if let Some(m) = &s.mullion {
        let rect = m.profile.is_empty() || m.profile.contains("Rect");
        let Some(path) = m.path.clone() else { notes.push(format!("mullion {}: its path did not read - left out", i.id)); return None; };
        // Its profile, across (normal × path) and along the normal: a profile family's type about the offset; a rectangle,
        // its first width the way of normal × path, the second the other way (at a border both that way), its thickness
        // about the offset; a corner's rectangle of its two depths about the path; a corner's two legs. (As the
        // reader's authors checked against real projects' stored bodies: crates/rvt/README.md.)
        if m.profile_id.is_none() && ["Circ", "Round"].iter().any(|k| m.profile.contains(k)) {
            let made = match &path { Curve::Line { start, end } => round_mullion(place((vec![*start, *end], Vec::new())).0, m.offset, bbox), _ => Err("a bent one of a round profile is left out") };
            return made.map_err(|why| notes.push(format!("mullion {}: {why}", i.id))).ok();
        }
        let shape: Vec<Vec<[f64; 2]>> = if let Some(pid) = m.profile_id {
            let Some(loops) = b.symbols.get(&pid).map(|p| &p.profile_loops).filter(|l| !l.is_empty()) else { notes.push(format!("mullion {}: its profile is not in the file - left out", i.id)); return None; };
            profile_rings(loops, [0.0, m.offset], false, false)?
        } else if m.profile.contains("SysVMullion") {
            let [d1, d2] = m.corner_angles.map(|a| [a.cos(), a.sin()]);
            let (h, [l1, l2]) = (m.thickness, m.legs);
            if h <= 1e-9 || l1 <= 1e-9 || l2 <= 1e-9 || (d1[0] * d2[0] + d1[1] * d2[1]).abs() > 1e-3 { notes.push(format!("mullion {}: a corner one whose two legs are not square to each other is left out", i.id)); return None; }
            // (The legs' middle lines meet a thickness back from the path along both.)
            let at = |x: f64, y: f64| [d1[0] * (x - h) + d2[0] * (y - h), d1[1] * (x - h) + d2[1] * (y - h)];
            vec![vec![at(-h / 2.0, -h / 2.0), at(l1, -h / 2.0), at(l1, h / 2.0), at(h / 2.0, h / 2.0), at(h / 2.0, l2), at(-h / 2.0, l2)]]
        } else {
            let quad = m.profile.contains("Quad");
            let ([x0, x1], [y0, y1]) = if quad {
                ([-m.depths[0] / 2.0, m.depths[0] / 2.0], [-m.depths[1] / 2.0, m.depths[1] / 2.0])
            } else if rect {
                (if m.flags & 4 != 0 { [0.0, m.widths[0] + m.widths[1]] } else { [-m.widths[1], m.widths[0]] }, [m.offset - m.thickness / 2.0, m.offset + m.thickness / 2.0])
            } else {
                notes.push(format!("mullion {}: a profile of the kind {} is left out", i.id, m.profile));
                return None;
            };
            if x1 - x0 <= 1e-9 || y1 - y0 <= 1e-9 { notes.push(format!("mullion {}: its type gives no width or thickness", i.id)); return None; }
            vec![vec![[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]
        };
        let Curve::Line { start, end } = path else {
            // Bent in the curtain wall's own plane: its profile swept along it, its thickness along the normal all the way.
            let p = along(&path);
            let flat = unit(m.normal).filter(|n| p.iter().all(|q| dot(sub(*q, p[0]), *n).abs() < 1e-6));
            let Some(n) = flat else {
                return match bent_out(&shape, &path, m.normal, &place, bbox) {
                    Ok(mesh) => {
                        if !m.trims.is_empty() { notes.push(format!("mullion {}: a bent one's ends are left square", i.id)); }
                        Some(outward(mesh))
                    }
                    Err(why) => { notes.push(format!("mullion {}: {why}", i.id)); None }
                };
            };
            if !m.trims.is_empty() { notes.push(format!("mullion {}: a bent one's ends are left square", i.id)); }
            // (Across: normal × path, as a straight one's, the shape's first axis; its second along the normal.)
            return sweep_rings(&shape, &[path], n, &format!("mullion {}", i.id), notes).map(|m| outward(place(m)));
        };
        let along = sub(end, start);
        let (Some(t), Some(n)) = (unit(along), unit(m.normal)) else { notes.push(format!("mullion {}: its path or normal has no length", i.id)); return None; };
        let a = cross(n, t);
        // Its ends trimmed to the neighbours there.
        let length = dot(along, along).sqrt();
        let mut cuts: [Vec<(P3, f64)>; 2] = [Vec::new(), Vec::new()];
        for tr in &m.trims {
            let nb = tr.neighbour.and_then(|id| b.symbols.get(&id)).and_then(|s| s.mullion.as_ref().map(|m| (m, strip(b, m))));
            let Some((nb, across_nb)) = nb else { notes.push(format!("mullion {}: its end's neighbour is not in the file - its end left as it is", i.id)); continue; };
            let (here, u) = if tr.end == 0 { (start, t) } else { (end, [-t[0], -t[1], -t[2]]) };
            match mullion_end(m, strip(b, m), nb, across_nb, tr, here, u, n, a) {
                Ok(c) => cuts[usize::from(tr.end != 0)].extend(c),
                Err(why) => notes.push(format!("mullion {}: {why} - its end left as it is", i.id)),
            }
        }
        // (Where each cut comes to along it, at the shape's corners: how far to go past its ends first, and whether one
        // reaches past the other end - both are then left square.)
        let at = |c: &(P3, f64), q: &[f64; 2]| (c.1 - dot(c.0, start) - q[0] * dot(c.0, a) - q[1] * dot(c.0, n)) / dot(c.0, t);
        let reach = |k: usize| -> Vec<f64> { cuts[k].iter().flat_map(|c| shape.iter().flatten().map(|q| at(c, q)).collect::<Vec<_>>()).collect() };
        let (r0, r1) = (reach(0), reach(1));
        if r0.iter().any(|x| *x > length - 1e-9) || r1.iter().any(|x| *x < 1e-9) {
            notes.push(format!("mullion {}: a cut at one end would reach past the other - left square", i.id));
            cuts = [Vec::new(), Vec::new()];
        }
        let w0 = if cuts[0].is_empty() { 0.0 } else { r0.iter().fold(0.0f64, |x, y| x.min(*y)) - 0.01 };
        let w1 = if cuts[1].is_empty() { length } else { r1.iter().fold(length, |x, y| x.max(*y)) + 0.01 };
        let mut mesh = prism(&[shape], start, a, n, t, w0, w1);
        for (m, o) in cuts.iter().flatten() { mesh = clip(&mesh, *m, *o, true); }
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
