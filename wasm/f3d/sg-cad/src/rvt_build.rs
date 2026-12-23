// SPDX-License-Identifier: MIT
//! (superGeometry) Walls and floors of an .rvt that keeps no geometry of them, built from their parameters as
//! MitCad's import does (core/import-rvt: plan.rs, footprint.rs), simplified: a wall is its location curve's band
//! between its faces (its reference faces where they span its type's width, else half its width to either side),
//! from its base up its height; a floor, pad or ceiling is its loops from its top down to its bottom (else its
//! type's width). Ends are cut square (no joins), openings not cut, tops not attached to roofs. Feet in, mm out.
use mitcad_rvt::building::{Building, Curve, Slab, Wall};
use mitcad_rvt::elements::{FOOT_MM, Model};

type P3 = [f64; 3];
pub type Mesh = (Vec<P3>, Vec<[u32; 3]>);

/// Points along a curve (feet): a line's two ends, an arc's every few degrees.
fn along(c: &Curve) -> Vec<P3> {
    let n = match c { Curve::Line { .. } => 1, Curve::Arc { start, end, .. } | Curve::Ellipse { start, end, .. } => (((end - start).abs() / (5f64).to_radians()).ceil() as usize).clamp(2, 128), _ => 32 };
    (0..=n).map(|i| c.at(i as f64 / n as f64)).collect()
}

/// A closed mesh facing out (its triangles turned over when it encloses a negative volume).
fn outward(mut m: Mesh) -> Mesh {
    let mut v = 0.0;
    for t in &m.1 {
        let (a, b, c) = (m.0[t[0] as usize], m.0[t[1] as usize], m.0[t[2] as usize]);
        v += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    }
    if v < 0.0 { for t in &mut m.1 { t.swap(1, 2); } }
    for p in &mut m.0 { for c in p.iter_mut() { *c *= FOOT_MM; } }
    m
}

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

pub fn wall(model: &Model, b: &Building, w: &Wall) -> Option<Mesh> {
    if !w.profile.is_empty() { return None; }
    let base = w.base?;
    let height = w.height.filter(|h| *h > 0.0).or_else(|| w.top_level.and_then(|l| model.level(l)).map(|l| l.elevation - base)).filter(|h| *h > 0.0)?;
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
    Some(outward(band(&side(lo), &side(hi), base, base + height)))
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
