// SPDX-License-Identifier: MIT
//! (superGeometry) A copy of MitCad's `core/import-rvt/src/geometry.rs` (MIT, the same commit as ../../crates): an
//! .rvt element as a triangle mesh of the geometry the file keeps; with the few helpers it took from MitCad's IFC
//! crates (`triangulate`, `mesh_closed`, `mesh_measures`) copied into `helpers` below. Its tests are left out.
#![allow(dead_code)]
//! Elements as triangle meshes of the geometry the file keeps
//! (mitcad#333, [`mitcad_rvt::brep`]): an element's own bodies and the
//! types it places (a family instance's type at its transform, nested
//! types at theirs), in model millimetres.
//!
//! Each face is triangulated within its loops: a plane's (and a face of a
//! surface not read: its points from the neighbouring faces) in the
//! face's plane; a curved face's in its (u, v), each triangle halved until
//! its sides lie within [`CHORD`] of the surface. The triangles keep the
//! loops' direction; a body whose closed mesh encloses a negative volume
//! is turned over, as is a type placed by a mirroring transform.

use std::collections::{HashMap, HashSet};
use std::rc::Rc;

use helpers::triangulate;
use helpers::math;
use mitcad_rvt::brep::{GRep, P3, Solid, Surface, Uv};
use mitcad_rvt::elements::{FOOT_MM, Model};
use mitcad_vec3::distance as dist;

use helpers::{mesh_closed, mesh_measures};

/// How far (feet) a curved face's triangles may lie from the surface.
pub const CHORD: f64 = 0.01;

/// How many times a curved face's triangle is halved at most.
const MAX_SPLITS: usize = 10;

/// Types placed in types are followed this deep.
const DEPTH: usize = 6;

/// Types placed per element at most, nested ones counted (mitcad#924):
/// each type follows its placed types six levels deep, so a crafted file
/// of a few types each placing the next a thousand times would place
/// 10^18. Real elements place one type (a family instance) or a few
/// hundred (a family's nested arrays); railings, curtain walls and
/// stairs place theirs as elements of their own.
const MAX_PLACED: usize = 100_000;

/// Triangles per element at most before no more types are placed: what
/// the placements copy (a type's mesh is triangulated once, then copied
/// per placement). Real elements' meshes stay below a million.
const MAX_TRIANGLES: usize = 10_000_000;

/// An element's mesh (mm).
#[derive(Debug, Clone, Default)]
pub struct ElementMesh {
    pub points: Vec<P3>,
    pub triangles: Vec<[u32; 3]>,
    /// Bodies and faces meshed, faces left out (and why, the first few).
    pub bodies: usize,
    pub faces: usize,
    pub faces_left_out: usize,
    pub notes: Vec<String>,
    /// Whether every edge joins two triangles, and the volume (mm³) then.
    pub closed: bool,
    pub volume: Option<f64>,
    /// Types placed (nested ones counted, [`MAX_PLACED`]), and whether
    /// the limits left placements out.
    pub placed: usize,
    pub placed_capped: bool,
}

impl ElementMesh {
    /// The box of its points (mm).
    pub fn bounds(&self) -> Option<([f64; 3], [f64; 3])> {
        let first = self.points.first()?;
        let (mut lo, mut hi) = (*first, *first);
        for p in &self.points {
            for k in 0..3 {
                lo[k] = lo[k].min(p[k]);
                hi[k] = hi[k].max(p[k]);
            }
        }
        Some((lo, hi))
    }
}

type Trf = [f64; 12];

const IDENTITY: Trf = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0];

fn apply(t: &Trf, p: P3) -> P3 {
    std::array::from_fn(|r| t[3 * r] * p[0] + t[3 * r + 1] * p[1] + t[3 * r + 2] * p[2] + t[9 + r])
}

/// `outer` after `inner`.
fn compose(outer: &Trf, inner: &Trf) -> Trf {
    let mut m = [0.0; 12];
    for r in 0..3 {
        for c in 0..3 {
            m[3 * r + c] = (0..3).map(|k| outer[3 * r + k] * inner[3 * k + c]).sum();
        }
    }
    let o = apply(outer, [inner[9], inner[10], inner[11]]);
    m[9..].copy_from_slice(&o);
    m
}

fn determinant(t: &Trf) -> f64 {
    t[0] * (t[4] * t[8] - t[5] * t[7]) - t[1] * (t[3] * t[8] - t[5] * t[6])
        + t[2] * (t[3] * t[7] - t[4] * t[6])
}

/// An element's mesh, None without geometry of its own; the types and
/// elements in `skip` are left out where it places them (a railing's
/// balusters and rails, elements of their own).
pub fn element_mesh(
    model: &Model,
    id: i64,
    cache: &mut Cache,
    skip: &HashSet<i64>,
) -> Option<Result<ElementMesh, String>> {
    let g = model.geometry.get(&id)?;
    let mut out = ElementMesh::default();
    let mut seen = HashSet::new();
    add_grep(model, g, &IDENTITY, 0, skip, &mut seen, cache, &mut out);
    if out.triangles.is_empty() {
        let why = out
            .notes
            .first()
            .cloned()
            .unwrap_or_else(|| "its geometry has no faces".to_string());
        return Some(Err(why));
    }
    out.closed = mesh_closed(&out.points, &out.triangles);
    if out.closed {
        let (mut v, _) = mesh_measures(&out.points, &out.triangles);
        if v < 0.0 {
            for t in &mut out.triangles {
                t.swap(1, 2);
            }
            v = -v;
        }
        out.volume = Some(v);
    }
    Some(Ok(out))
}

/// A body's triangles (feet, its own coordinates), facing out (mitcad#345:
/// a family type's void geometry, cut from its host); an error when a face
/// is left out or the triangles do not close.
pub fn solid_mesh(s: &Solid) -> Result<(Vec<P3>, Vec<[u32; 3]>), String> {
    let g = GRep {
        solids: vec![s.clone()],
        ..GRep::default()
    };
    let tess = tessellate(&g);
    if tess.left_out > 0 {
        return Err(tess
            .notes
            .first()
            .cloned()
            .unwrap_or_else(|| "a face is left out".to_string()));
    }
    let (points, triangles) = tess.bodies.into_iter().next().ok_or("it has no faces")?;
    if !mesh_closed(&points, &triangles) {
        return Err("its faces do not close".into());
    }
    Ok((points, triangles))
}

/// A closed body of planes as its faces (feet, its own coordinates): each
/// face its outer loop and then its holes, facing out; None when a face
/// is not a plane (its triangles then, [`solid_mesh`]).
pub fn solid_faces(s: &Solid) -> Result<Option<Vec<Vec<Vec<P3>>>>, String> {
    if s.faces
        .iter()
        .any(|f| !matches!(f.surface, Surface::Plane { .. }))
    {
        return Ok(None);
    }
    // (Closed, every face read.)
    solid_mesh(s)?;
    let mut faces = Vec::new();
    for f in 0..s.faces.len() {
        if s.faces[f].loops.is_empty() {
            continue;
        }
        let loops: Vec<Vec<P3>> = (0..s.faces[f].loops.len())
            .map(|l| loop_points(s, f, l))
            .collect::<Result<_, _>>()?;
        faces.extend(nested(&loops));
    }
    let volume: f64 = faces
        .iter()
        .flatten()
        .map(|l| {
            (1..l.len().saturating_sub(1))
                .map(|k| math::dot(l[0], math::cross(l[k], l[k + 1])))
                .sum::<f64>()
        })
        .sum();
    if volume < 0.0 {
        for l in faces.iter_mut().flatten() {
            l.reverse();
        }
    }
    Ok(Some(faces))
}

/// A geometry's own bodies triangulated (feet, its own coordinates), each
/// body's triangles facing out where it is closed.
#[derive(Debug, Default)]
pub struct Tess {
    pub bodies: Vec<(Vec<P3>, Vec<[u32; 3]>)>,
    pub faces: usize,
    pub left_out: usize,
    pub notes: Vec<String>,
}

/// Triangulated geometries by their address in the model (a type placed
/// many times is triangulated once).
pub type Cache = HashMap<usize, Rc<Tess>>;

fn tessellate(g: &GRep) -> Tess {
    let mut out = Tess::default();
    for s in &g.solids {
        // A single plane bounds no volume: a sheet (a wall's layer
        // boundaries up to its unconnected height, a symbol's face), not a
        // body a 3D view shows.
        if s.faces.len() == 1 && matches!(s.faces[0].surface, Surface::Plane { .. }) {
            continue;
        }
        let mut points: Vec<P3> = Vec::new();
        let mut triangles: Vec<[u32; 3]> = Vec::new();
        for f in 0..s.faces.len() {
            // A plane without loops bounds nothing: a face left over in the
            // body, its edges all on other faces (seen in doors' and
            // windows' void geometry).
            if s.faces[f].loops.is_empty() && matches!(s.faces[f].surface, Surface::Plane { .. }) {
                continue;
            }
            match face_mesh(s, f, &mut points, &mut triangles) {
                Ok(()) => out.faces += 1,
                Err(why) => {
                    out.left_out += 1;
                    if out.notes.len() < 5 {
                        out.notes.push(format!(
                            "a face ({}) is left out: {why}",
                            s.faces[f].surface.class()
                        ));
                    }
                }
            }
        }
        if triangles.is_empty() {
            continue;
        }
        // A closed body turned inside out: turned over.
        if mesh_closed(&points, &triangles) && mesh_measures(&points, &triangles).0 < 0.0 {
            for t in &mut triangles {
                t.swap(1, 2);
            }
        }
        out.bodies.push((points, triangles));
    }
    out
}

fn add_grep(
    model: &Model,
    g: &GRep,
    t: &Trf,
    depth: usize,
    skip: &HashSet<i64>,
    seen: &mut HashSet<i64>,
    cache: &mut Cache,
    out: &mut ElementMesh,
) {
    let mirrored = determinant(t) < 0.0;
    let tess = cache
        .entry(g as *const GRep as usize)
        .or_insert_with(|| Rc::new(tessellate(g)))
        .clone();
    out.faces += tess.faces;
    out.faces_left_out += tess.left_out;
    for n in &tess.notes {
        if out.notes.len() < 5 {
            out.notes.push(n.clone());
        }
    }
    for (points, triangles) in &tess.bodies {
        let first = out.points.len() as u32;
        out.points
            .extend(points.iter().map(|p| apply(t, *p).map(|v| v * FOOT_MM)));
        out.triangles.extend(triangles.iter().map(|tr| {
            let mut tr = tr.map(|i| i + first);
            if mirrored {
                tr.swap(1, 2);
            }
            tr
        }));
        out.bodies += 1;
    }
    if depth >= DEPTH {
        const DEEP: &str = "types placed deeper than six levels are left out";
        // (Once: a crafted file can reach this level many times.)
        if !g.instances.is_empty() && !out.notes.iter().any(|n| n == DEEP) {
            out.notes.push(DEEP.into());
        }
        return;
    }
    for p in &g.instances {
        if out.placed >= MAX_PLACED || out.triangles.len() >= MAX_TRIANGLES {
            if !out.placed_capped {
                out.placed_capped = true;
                out.notes.push(format!(
                    "more than {MAX_PLACED} placed types or {MAX_TRIANGLES} triangles: the rest are left out"
                ));
            }
            return;
        }
        out.placed += 1;
        let placed = compose(t, &p.transform);
        if let Some(e) = &p.embedded {
            add_grep(model, e, &placed, depth + 1, skip, seen, cache, out);
        }
        if let Some(sym) = p.symbol {
            match model.geometry.get(&sym) {
                // (A type placing itself would not end.)
                Some(sg) if !skip.contains(&sym) && seen.insert(sym) => {
                    add_grep(model, sg, &placed, depth + 1, skip, seen, cache, out);
                    seen.remove(&sym);
                }
                Some(_) => {}
                None if p.embedded.is_none() && out.notes.len() < 5 => {
                    out.notes
                        .push(format!("the type {sym} it places keeps no geometry"));
                }
                None => {}
            }
        }
    }
}

/// A loop's model points (feet): each edge's points on this face's
/// surface, or on the other face's where this one's is not read, chained
/// in the loop's direction.
fn loop_points(s: &Solid, face: usize, l: usize) -> Result<Vec<P3>, String> {
    let surface = &s.faces[face].surface;
    let mut runs: Vec<Vec<P3>> = Vec::new();
    for (e, side) in &s.faces[face].loops[l] {
        let edge = &s.edges[*e];
        let own: Option<Vec<P3>> = edge.points[*side]
            .iter()
            .map(|uv| surface.at(*uv))
            .collect();
        let run = match own {
            Some(r) => r,
            None => {
                let other = 1 - side;
                let f = edge.faces[other].ok_or("an open edge on a surface not read")?;
                edge.points[other]
                    .iter()
                    .map(|uv| s.faces[f].surface.at(*uv))
                    .collect::<Option<Vec<P3>>>()
                    .ok_or("an edge between two surfaces not read")?
            }
        };
        runs.push(run);
    }
    let mut out: Vec<P3> = Vec::new();
    let n = runs.len();
    for k in 0..n {
        let run = &runs[k];
        let (Some(first), Some(last)) = (run.first().copied(), run.last().copied()) else {
            continue;
        };
        let forward = match out.last() {
            Some(end) => dist(first, *end) <= dist(last, *end),
            None if n > 1 => {
                let next = &runs[(k + 1) % n];
                let near = |p: P3| {
                    let a = next.first().map_or(f64::INFINITY, |q| dist(p, *q));
                    let b = next.last().map_or(f64::INFINITY, |q| dist(p, *q));
                    a.min(b)
                };
                near(last) <= near(first)
            }
            None => true,
        };
        let mut pts = run.clone();
        if !forward {
            pts.reverse();
        }
        for p in pts {
            if out.last().is_none_or(|q| dist(*q, p) > 1e-9) {
                out.push(p);
            }
        }
    }
    if out.len() > 1 && dist(out[0], out[out.len() - 1]) <= 1e-9 {
        out.pop();
    }
    Ok(out)
}

/// The loop with the largest area first (the outer one), by Newell's
/// normal's length.
fn outer_first<T: Clone>(loops: &[Vec<T>], to3: impl Fn(&T) -> P3) -> Vec<Vec<T>> {
    let area = |l: &Vec<T>| {
        let mut n = [0.0; 3];
        for k in 0..l.len() {
            let (a, b) = (to3(&l[k]), to3(&l[(k + 1) % l.len()]));
            n[0] += (a[1] - b[1]) * (a[2] + b[2]);
            n[1] += (a[2] - b[2]) * (a[0] + b[0]);
            n[2] += (a[0] - b[0]) * (a[1] + b[1]);
        }
        math::length(n)
    };
    let mut v: Vec<Vec<T>> = loops.to_vec();
    v.sort_by(|a, b| area(b).total_cmp(&area(a)));
    v
}

/// A plane's loops (model points) grouped as areas, each outer loop first
/// and then the holes in it: a loop within an odd number of others is a
/// hole of the smallest that holds it (a face may have several outer
/// loops, *seen* on in-place masses); loops of no area are left out.
fn nested(loops: &[Vec<P3>]) -> Vec<Vec<Vec<P3>>> {
    let newell = |l: &Vec<P3>| {
        let mut n = [0.0; 3];
        for k in 0..l.len() {
            let (a, b) = (l[k], l[(k + 1) % l.len()]);
            n[0] += (a[1] - b[1]) * (a[2] + b[2]);
            n[1] += (a[2] - b[2]) * (a[0] + b[0]);
            n[2] += (a[0] - b[0]) * (a[1] + b[1]);
        }
        n
    };
    let loops: Vec<&Vec<P3>> = loops
        .iter()
        .filter(|l| l.len() >= 3 && math::length(newell(l)) > 1e-9)
        .collect();
    let Some(largest) = loops
        .iter()
        .max_by(|a, b| math::length(newell(a)).total_cmp(&math::length(newell(b))))
    else {
        return Vec::new();
    };
    // In the plane's coordinates: the two axes off its normal's largest.
    let n = newell(largest);
    let k = (0..3)
        .max_by(|a, b| n[*a].abs().total_cmp(&n[*b].abs()))
        .unwrap_or(2);
    let (u, v) = ((k + 1) % 3, (k + 2) % 3);
    let inside = |p: P3, l: &Vec<P3>| {
        let mut c = false;
        for i in 0..l.len() {
            let (a, b) = (l[i], l[(i + 1) % l.len()]);
            if (a[v] > p[v]) != (b[v] > p[v]) {
                let x = a[u] + (p[v] - a[v]) / (b[v] - a[v]) * (b[u] - a[u]);
                if p[u] < x {
                    c = !c;
                }
            }
        }
        c
    };
    let area = |l: &Vec<P3>| math::length(newell(l));
    // Each loop's holders (by a point of it not on the other's boundary:
    // its first).
    let holders: Vec<Vec<usize>> = (0..loops.len())
        .map(|i| {
            (0..loops.len())
                .filter(|j| {
                    *j != i && area(loops[*j]) > area(loops[i]) && inside(loops[i][0], loops[*j])
                })
                .collect()
        })
        .collect();
    let mut out: Vec<(usize, Vec<Vec<P3>>)> = Vec::new();
    for i in 0..loops.len() {
        if holders[i].len().is_multiple_of(2) {
            out.push((i, vec![loops[i].clone()]));
        }
    }
    for i in 0..loops.len() {
        if !holders[i].len().is_multiple_of(2) {
            // The smallest outer loop holding it.
            let owner = holders[i]
                .iter()
                .filter(|j| holders[**j].len().is_multiple_of(2))
                .min_by(|a, b| area(loops[**a]).total_cmp(&area(loops[**b])));
            if let Some(o) = owner
                && let Some(g) = out.iter_mut().find(|g| g.0 == *o)
            {
                g.1.push(loops[i].clone());
            }
        }
    }
    out.into_iter().map(|(_, g)| g).collect()
}

/// Triangles of a polygon with holes (the first loop the outer one),
/// appended with their points.
fn polygon(loops: &[Vec<P3>], points: &mut Vec<P3>, out: &mut Vec<[u32; 3]>) -> usize {
    let mut local: Vec<P3> = Vec::new();
    let mut rings: Vec<Vec<u32>> = Vec::new();
    for l in loops {
        let first = local.len() as u32;
        local.extend_from_slice(l);
        rings.push((first..first + l.len() as u32).collect());
    }
    let tris = triangulate(&local, &rings[0], &rings[1..]);
    let base = points.len() as u32;
    points.extend_from_slice(&local);
    let n = tris.len();
    out.extend(tris.into_iter().map(|t| t.map(|i| i + base)));
    n
}

fn face_mesh(
    s: &Solid,
    face: usize,
    points: &mut Vec<P3>,
    triangles: &mut Vec<[u32; 3]>,
) -> Result<(), String> {
    let f = &s.faces[face];
    if f.loops.is_empty() {
        return Err("it has no loops".into());
    }
    match &f.surface {
        Surface::Plane { .. } | Surface::Other(_) => {
            let loops: Vec<Vec<P3>> = (0..f.loops.len())
                .map(|l| loop_points(s, face, l))
                .collect::<Result<_, _>>()?;
            let groups = nested(&loops);
            if groups.is_empty() {
                return Err("its loops have no area".into());
            }
            for group in groups {
                if polygon(&group, points, triangles) == 0 {
                    return Err("its loops did not triangulate".into());
                }
            }
            Ok(())
        }
        surface => {
            let loops: Vec<Vec<Uv>> = (0..f.loops.len()).map(|l| s.loop_uv(face, l)).collect();
            let loops: Vec<Vec<Uv>> = outer_first(&loops, |p| [p[0], p[1], 0.0])
                .into_iter()
                .filter(|l| l.len() >= 3)
                .collect();
            if loops.is_empty() {
                return band(s, face, surface, points, triangles);
            }
            let flat: Vec<Vec<P3>> = loops
                .iter()
                .map(|l| l.iter().map(|p| [p[0], p[1], 0.0]).collect())
                .collect();
            let mut uv_points = Vec::new();
            let mut uv_tris = Vec::new();
            if polygon(&flat, &mut uv_points, &mut uv_tris) == 0 {
                return band(s, face, surface, points, triangles);
            }
            for t in uv_tris {
                let tri = t.map(|i| {
                    let p = uv_points[i as usize];
                    [p[0], p[1]]
                });
                curved_triangle(surface, tri, 0, points, triangles)?;
            }
            Ok(())
        }
    }
}

/// A curved face's triangle in (u, v): on the surface, halved across the
/// side whose middle lies furthest off its chord while that is more than
/// [`CHORD`].
fn curved_triangle(
    surface: &Surface,
    t: [Uv; 3],
    depth: usize,
    points: &mut Vec<P3>,
    triangles: &mut Vec<[u32; 3]>,
) -> Result<(), String> {
    let at = |uv: Uv| surface.at(uv).ok_or("a surface not read");
    let p = [at(t[0])?, at(t[1])?, at(t[2])?];
    let mid = |a: Uv, b: Uv| [(a[0] + b[0]) / 2.0, (a[1] + b[1]) / 2.0];
    let mut worst = (0.0, 0);
    for k in 0..3 {
        let q = at(mid(t[k], t[(k + 1) % 3]))?;
        let c = math::scale(math::add(p[k], p[(k + 1) % 3]), 0.5);
        let d = dist(q, c);
        if d > worst.0 {
            worst = (d, k);
        }
    }
    if worst.0 > CHORD && depth < MAX_SPLITS {
        let k = worst.1;
        let (a, b, c) = (t[k], t[(k + 1) % 3], t[(k + 2) % 3]);
        let m = mid(a, b);
        curved_triangle(surface, [a, m, c], depth + 1, points, triangles)?;
        curved_triangle(surface, [m, b, c], depth + 1, points, triangles)?;
        return Ok(());
    }
    let base = points.len() as u32;
    points.extend_from_slice(&p);
    triangles.push([base, base + 1, base + 2]);
    Ok(())
}

/// A band round a surface of revolution between two loops that each go
/// once round (in (u, v) each a line across the period): the strip
/// between them, in the loops' directions.
fn band(
    s: &Solid,
    face: usize,
    surface: &Surface,
    points: &mut Vec<P3>,
    triangles: &mut Vec<[u32; 3]>,
) -> Result<(), String> {
    let f = &s.faces[face];
    if f.loops.len() != 2 {
        return Err(format!(
            "its {} loops have no area in its parameters",
            f.loops.len()
        ));
    }
    let a = s.loop_uv(face, 0);
    let b = s.loop_uv(face, 1);
    if a.len() < 2 || b.len() < 2 {
        return Err("its loops have too few points".into());
    }
    // Both runs along increasing u: a as its loop runs, b against it.
    let rising = |l: &Vec<Uv>| l[l.len() - 1][0] >= l[0][0];
    let (mut a, mut b) = (a, b);
    let a_forward = rising(&a);
    if !a_forward {
        a.reverse();
    }
    let b_reversed = rising(&b);
    if b_reversed {
        b.reverse();
    }
    // (b now rising too: in its loop's direction it falls.)
    b.reverse();
    let at = |uv: Uv| surface.at(uv).ok_or("a surface not read".to_string());
    let base = points.len() as u32;
    for p in a.iter().chain(&b) {
        points.push(at(*p)?);
    }
    let (n, m) = (a.len(), b.len());
    let (mut i, mut j) = (0, 0);
    let mut tris = Vec::new();
    while i + 1 < n || j + 1 < m {
        let take_a = j + 1 >= m || (i + 1 < n && a[i + 1][0] <= b[j + 1][0]);
        if take_a {
            tris.push([base + i as u32, base + i as u32 + 1, base + (n + j) as u32]);
            i += 1;
        } else {
            tris.push([
                base + (n + j) as u32 + 1,
                base + (n + j) as u32,
                base + i as u32,
            ]);
            j += 1;
        }
    }
    // The loops' own directions: a's as built when it rose.
    let keep = a_forward;
    triangles.extend(tris.into_iter().map(|mut t| {
        if !keep {
            t.swap(1, 2);
        }
        t
    }));
    Ok(())
}


/// (superGeometry) The triangulation of a polygon with holes, for rvt_build.
pub fn triangulate_rings(points: &[[f64; 3]], outer: &[u32], holes: &[Vec<u32>]) -> Vec<[u32; 3]> {
    helpers::triangulate(points, outer, holes)
}

mod helpers {
    use std::collections::HashMap;
    pub mod math {
        pub use mitcad_vec3::{add, cross, dot, norm as length, scale, sub, unit as normalize};
        pub type Matrix = [[f64; 4]; 3];
pub fn frame(origin: [f64; 3], z: Option<[f64; 3]>, x: Option<[f64; 3]>) -> Matrix {
    let z = z.and_then(normalize).unwrap_or([0.0, 0.0, 1.0]);
    let along = |v: [f64; 3]| normalize(sub(v, scale(z, dot(v, z))));
    let x = x
        .and_then(along)
        .or_else(|| along([1.0, 0.0, 0.0]))
        .or_else(|| along([0.0, 1.0, 0.0]))
        .unwrap_or([1.0, 0.0, 0.0]);
    let y = cross(z, x);
    from_axes(origin, x, y, z)
}

/// The matrix whose columns are the axes, placed at `origin`.
pub fn from_axes(origin: [f64; 3], x: [f64; 3], y: [f64; 3], z: [f64; 3]) -> Matrix {
    [
        [x[0], y[0], z[0], origin[0]],
        [x[1], y[1], z[1], origin[1]],
        [x[2], y[2], z[2], origin[2]],
    ]
}

pub fn mul(a: &Matrix, b: &Matrix) -> Matrix {
    let mut out = [[0.0; 4]; 3];
    for (r, row) in out.iter_mut().enumerate() {
        for c in 0..4 {
            let mut v = (0..3).map(|k| a[r][k] * b[k][c]).sum::<f64>();
            if c == 3 {
                v += a[r][3];
            }
            row[c] = v;
        }
    }
    out
}

pub fn apply(m: &Matrix, p: [f64; 3]) -> [f64; 3] {
    std::array::from_fn(|r| m[r][0] * p[0] + m[r][1] * p[1] + m[r][2] * p[2] + m[r][3])
}

/// The linear part applied to a direction (not normalized).
pub fn apply_vector(m: &Matrix, v: [f64; 3]) -> [f64; 3] {
    std::array::from_fn(|r| m[r][0] * v[0] + m[r][1] * v[1] + m[r][2] * v[2])
}

pub fn column(m: &Matrix, c: usize) -> [f64; 3] {
    [m[0][c], m[1][c], m[2][c]]
}

pub fn origin(m: &Matrix) -> [f64; 3] {
    column(m, 3)
}

fn determinant3(m: &Matrix) -> f64 {
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
        - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
        + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
}

pub fn determinant(m: &Matrix) -> f64 {
    determinant3(m)
}

/// The inverse of an affine transform, or None when it is singular.
pub fn inverse(m: &Matrix) -> Option<Matrix> {
    let d = determinant3(m);
    if d.abs() < 1e-300 || !d.is_finite() {
        return None;
    }
    let mut inv = [[0.0; 4]; 3];
    let a = |r: usize, c: usize| m[r][c];
    inv[0][0] = (a(1, 1) * a(2, 2) - a(1, 2) * a(2, 1)) / d;
    inv[0][1] = (a(0, 2) * a(2, 1) - a(0, 1) * a(2, 2)) / d;
    inv[0][2] = (a(0, 1) * a(1, 2) - a(0, 2) * a(1, 1)) / d;
    inv[1][0] = (a(1, 2) * a(2, 0) - a(1, 0) * a(2, 2)) / d;
    inv[1][1] = (a(0, 0) * a(2, 2) - a(0, 2) * a(2, 0)) / d;
    inv[1][2] = (a(0, 2) * a(1, 0) - a(0, 0) * a(1, 2)) / d;
    inv[2][0] = (a(1, 0) * a(2, 1) - a(1, 1) * a(2, 0)) / d;
    inv[2][1] = (a(0, 1) * a(2, 0) - a(0, 0) * a(2, 1)) / d;
    inv[2][2] = (a(0, 0) * a(1, 1) - a(0, 1) * a(1, 0)) / d;
    let t = origin(m);
    for row in &mut inv {
        row[3] = -(row[0] * t[0] + row[1] * t[1] + row[2] * t[2]);
    }
    Some(inv)
}
    }
pub fn triangulate(points: &[[f64; 3]], outer: &[u32], holes: &[Vec<u32>]) -> Vec<[u32; 3]> {
    if outer.len() < 3 {
        return Vec::new();
    }
    if outer.len() == 3 && holes.is_empty() {
        return vec![[outer[0], outer[1], outer[2]]];
    }
    let p = |i: u32| points[i as usize];
    // The polygon's normal (Newell's method).
    let mut normal = [0.0; 3];
    for k in 0..outer.len() {
        let (a, b) = (p(outer[k]), p(outer[(k + 1) % outer.len()]));
        normal[0] += (a[1] - b[1]) * (a[2] + b[2]);
        normal[1] += (a[2] - b[2]) * (a[0] + b[0]);
        normal[2] += (a[0] - b[0]) * (a[1] + b[1]);
    }
    let Some(normal) = math::normalize(normal) else {
        return Vec::new();
    };
    let frame = math::frame(p(outer[0]), Some(normal), None);
    let inverse = math::inverse(&frame).expect("a frame inverts");
    let flat = |i: u32| {
        let l = math::apply(&inverse, p(i));
        [l[0], l[1]]
    };
    let area = |ring: &[u32]| -> f64 {
        (0..ring.len())
            .map(|k| {
                let (a, b) = (flat(ring[k]), flat(ring[(k + 1) % ring.len()]));
                a[0] * b[1] - b[0] * a[1]
            })
            .sum::<f64>()
            / 2.0
    };
    // The outer loop counter-clockwise in the frame (it is by Newell), the
    // holes clockwise; each hole joined at its rightmost point to the
    // nearest visible outer vertex.
    let mut ring: Vec<u32> = outer.to_vec();
    let mut sorted: Vec<Vec<u32>> = holes.iter().filter(|h| h.len() >= 3).cloned().collect();
    for h in &mut sorted {
        if area(h) > 0.0 {
            h.reverse();
        }
    }
    sorted.sort_by(|a, b| {
        let ma = a
            .iter()
            .map(|&i| flat(i)[0])
            .fold(f64::NEG_INFINITY, f64::max);
        let mb = b
            .iter()
            .map(|&i| flat(i)[0])
            .fold(f64::NEG_INFINITY, f64::max);
        mb.total_cmp(&ma)
    });
    for hole in sorted {
        let (hk, hp) = hole
            .iter()
            .enumerate()
            .map(|(k, &i)| (k, flat(i)))
            .max_by(|a, b| a.1[0].total_cmp(&b.1[0]))
            .expect("not empty");
        // The ring vertex nearest to the hole's point whose join crosses
        // no edge of the ring.
        let crosses = |a: [f64; 2], b: [f64; 2], ring: &[u32]| {
            (0..ring.len()).any(|k| {
                let (c, d) = (flat(ring[k]), flat(ring[(k + 1) % ring.len()]));
                segments_cross(a, b, c, d)
            })
        };
        let mut best: Option<(usize, f64)> = None;
        for (k, &i) in ring.iter().enumerate() {
            let q = flat(i);
            let d = (q[0] - hp[0]).hypot(q[1] - hp[1]);
            if best.is_some_and(|(_, bd)| bd <= d) {
                continue;
            }
            if !crosses(hp, q, &ring) {
                best = Some((k, d));
            }
        }
        let Some((rk, _)) = best else {
            continue;
        };
        let mut joined = Vec::with_capacity(ring.len() + hole.len() + 2);
        joined.extend_from_slice(&ring[..=rk]);
        for j in 0..=hole.len() {
            joined.push(hole[(hk + j) % hole.len()]);
        }
        joined.extend_from_slice(&ring[rk..]);
        ring = joined;
    }
    // Ear clipping.
    let mut out = Vec::new();
    let mut guard = 0;
    while ring.len() > 3 && guard < 4 * points.len().max(ring.len()) * ring.len() {
        guard += 1;
        let m = ring.len();
        let mut clipped = false;
        for k in 0..m {
            let (ia, ib, ic) = (ring[(k + m - 1) % m], ring[k], ring[(k + 1) % m]);
            let (a, b, c) = (flat(ia), flat(ib), flat(ic));
            let cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
            if cross <= 1e-12 * ((b[0] - a[0]).abs() + (c[1] - a[1]).abs()).powi(2) {
                continue;
            }
            let inside = ring.iter().any(|&i| {
                if i == ia || i == ib || i == ic {
                    return false;
                }
                let q = flat(i);
                if q == a || q == b || q == c {
                    return false;
                }
                in_triangle(q, a, b, c)
            });
            if inside {
                continue;
            }
            out.push([ia, ib, ic]);
            ring.remove(k);
            clipped = true;
            break;
        }
        if !clipped {
            // Nothing convex is left (collinear or tangled points): a fan.
            for k in 1..ring.len() - 1 {
                out.push([ring[0], ring[k], ring[k + 1]]);
            }
            return out;
        }
    }
    if ring.len() == 3 {
        out.push([ring[0], ring[1], ring[2]]);
    }
    out
}

fn in_triangle(p: [f64; 2], a: [f64; 2], b: [f64; 2], c: [f64; 2]) -> bool {
    let s = |p: [f64; 2], q: [f64; 2], r: [f64; 2]| {
        (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    };
    s(a, b, p) >= 0.0 && s(b, c, p) >= 0.0 && s(c, a, p) >= 0.0
}

fn segments_cross(a: [f64; 2], b: [f64; 2], c: [f64; 2], d: [f64; 2]) -> bool {
    let s = |p: [f64; 2], q: [f64; 2], r: [f64; 2]| {
        (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    };
    let (d1, d2) = (s(a, b, c), s(a, b, d));
    let (d3, d4) = (s(c, d, a), s(c, d, b));
    // Proper crossings only: shared end points do not count.
    d1 * d2 < 0.0 && d3 * d4 < 0.0
}
const MERGE: f64 = 1e-6;
fn key(p: [f64; 3]) -> [i64; 3] {
    p.map(|c| (c / MERGE).round() as i64)
}
pub fn mesh_closed(points: &[[f64; 3]], triangles: &[[u32; 3]]) -> bool {
    mesh_edges(points, triangles, false)
}

fn mesh_edges(points: &[[f64; 3]], triangles: &[[u32; 3]], touching: bool) -> bool {
    let mut first: HashMap<[i64; 3], u32> = HashMap::new();
    let welded: Vec<u32> = points
        .iter()
        .enumerate()
        .map(|(i, p)| *first.entry(key(*p)).or_insert(i as u32))
        .collect();
    let triangles: Vec<[u32; 3]> = triangles
        .iter()
        .map(|t| t.map(|i| welded.get(i as usize).copied().unwrap_or(i)))
        .filter(|t| t[0] != t[1] && t[1] != t[2] && t[2] != t[0])
        .collect();
    let triangles = triangles.as_slice();
    let mut uses: HashMap<(u32, u32), i32> = HashMap::new();
    for t in triangles {
        for k in 0..3 {
            let (a, b) = (t[k], t[(k + 1) % 3]);
            *uses.entry((a.min(b), a.max(b))).or_insert(0) += if a < b { 1 } else { -1 };
        }
    }
    let mut count: HashMap<(u32, u32), u32> = HashMap::new();
    for t in triangles {
        for k in 0..3 {
            let (a, b) = (t[k], t[(k + 1) % 3]);
            *count.entry((a.min(b), a.max(b))).or_insert(0) += 1;
        }
    }
    !triangles.is_empty()
        && count
            .values()
            .all(|n| *n == 2 || (touching && n % 2 == 0 && *n > 0))
        && uses.values().all(|balance| *balance == 0)
}

/// The volume and area of triangles (counter-clockwise from outside).
pub fn mesh_measures(points: &[[f64; 3]], triangles: &[[u32; 3]]) -> (f64, f64) {
    let mut volume = 0.0;
    let mut area = 0.0;
    for t in triangles {
        let (a, b, c) = (
            points[t[0] as usize],
            points[t[1] as usize],
            points[t[2] as usize],
        );
        volume += math::dot(a, math::cross(b, c)) / 6.0;
        area += math::length(math::cross(math::sub(b, a), math::sub(c, a))) / 2.0;
    }
    (volume, area)
}

}
