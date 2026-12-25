// SPDX-License-Identifier: MIT
//! (superGeometry) A family's forms: the solids and voids a family is
//! modelled of (`ExtrusionElem`, `BlendElem`, `SweepElem`,
//! `RevolutionElem`, and whatever derives from them), each with the curves
//! it is sketched with and its box, so that the importer can build them
//! again as steps.
//!
//! What is read here is what the reader already reads of every element: the
//! header's box, a curve element's curve (`m_pCurveDriver` → `m_pCrv`), the
//! loops a record holds (`CurveLoop.m_curves`), the ids a record names and
//! the element table's owners. How a form's own fields are named is not
//! known from a public source: which sketches are its own is found by who
//! names whom, and its yes/no fields, its numbers and the fields its
//! sketches are named by are handed on by name for the importer to go by.
//! The importer checks each form it builds against the form's box.

use std::collections::{BTreeMap, BTreeSet, HashMap};

use crate::building::{self, Curve};
use crate::elements::{Declared, Header};
use crate::partition::Partition;
use crate::schema::Schema;
use crate::walk::{self, Record, Value};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Extrusion,
    Blend,
    Sweep,
    SweptBlend,
    Revolution,
}

/// Curves of one sketch of a form (or, `sketch` none, of its own record).
#[derive(Debug, Clone)]
pub struct Sketch {
    pub id: Option<i64>,
    /// The form's field that names it, when one does.
    pub field: Option<String>,
    pub curves: Vec<Curve>,
}

#[derive(Debug, Clone)]
pub struct Form {
    pub id: i64,
    pub kind: Kind,
    /// Min x, y, z, max x, y, z in feet.
    pub bbox: Option<[f64; 6]>,
    pub sketches: Vec<Sketch>,
    /// Its yes/no fields and its numbers, by name (its own classes' first,
    /// then the objects behind its pointers).
    pub flags: Vec<(String, bool)>,
    pub numbers: Vec<(String, f64)>,
    /// Curves of its sketches that could not be read.
    pub unread: usize,
}

/// The kind of form a class is, by its name or a base's.
pub fn kind_of(schema: &Schema, class: u16) -> Option<Kind> {
    if schema.class_name(class).contains("SweptBlend") || schema.is_a(class, "SweptBlendElem") {
        return Some(Kind::SweptBlend);
    }
    [
        ("ExtrusionElem", Kind::Extrusion),
        ("RevolutionElem", Kind::Revolution),
        ("SweepElem", Kind::Sweep),
        ("BlendElem", Kind::Blend),
    ]
    .into_iter()
    .find(|(name, _)| schema.is_a(class, name))
    .map(|(_, k)| k)
}

/// Ids a value names, each with the field of the record it was under.
fn ids(value: &Value, under: &str, out: &mut Vec<(String, i64)>) {
    if out.len() >= 4096 {
        return;
    }
    match value {
        Value::Id(id) if *id > 0 => out.push((under.to_string(), *id)),
        Value::Object(o) => o.fields.iter().for_each(|(_, _, v)| ids(v, under, out)),
        Value::List(items) => items.iter().for_each(|v| ids(v, under, out)),
        _ => {}
    }
}

fn field_name(schema: &Schema, class: u16, index: u16) -> String {
    schema
        .class(class)
        .and_then(|c| c.fields.get(usize::from(index)))
        .map_or_else(String::new, |f| f.name.clone())
}

/// What is kept of an element while the forms are put together.
struct Seen {
    kind: Option<Kind>,
    sketch: bool,
    /// A sketch's or form's loops, a curve element's curve.
    curves: Vec<Curve>,
    unread: usize,
    names: Vec<(String, i64)>,
    flags: Vec<(String, bool)>,
    numbers: Vec<(String, f64)>,
}

fn see(schema: &Schema, record: &Record) -> Option<Seen> {
    let class = record.root.class;
    let kind = kind_of(schema, class);
    let curve = schema.is_a(class, "CurveElem");
    let sketch = kind.is_none() && !curve && schema.lineage(class).iter().any(|c| schema.class_name(*c).contains("Sketch"));
    if kind.is_none() && !curve && !sketch {
        return None;
    }
    let element = schema.tag("Element");
    let own = record.root.get(schema, "m_id").and_then(Value::as_id);
    let mut seen = Seen { kind, sketch, curves: Vec::new(), unread: 0, names: Vec::new(), flags: Vec::new(), numbers: Vec::new() };
    for (c, i, v) in record.root.fields.iter().filter(|(c, _, _)| Some(*c) != element).chain(record.pointees.iter().flat_map(|o| o.fields.iter())) {
        let name = field_name(schema, *c, *i);
        ids(v, &name, &mut seen.names);
        if kind.is_some() {
            match v {
                Value::Bool(b) if seen.flags.len() < 256 => seen.flags.push((name, *b)),
                Value::Float(f) if f.is_finite() && seen.numbers.len() < 256 => seen.numbers.push((name, *f)),
                _ => {}
            }
        }
    }
    seen.names.retain(|(_, id)| Some(*id) != own);
    if curve {
        seen.curves = building::curve_elem(schema, record);
        seen.unread = usize::from(seen.curves.is_empty());
    } else {
        let (curves, unread) = building::curve_loops(schema, record);
        seen.curves = curves;
        seen.unread = unread;
    }
    Some(seen)
}

/// The forms of a document (a family file's own), in the order of their ids.
pub fn read(schema: &Schema, declared: &[Declared], partitions: &[Partition]) -> Vec<Form> {
    let mut seen: HashMap<i64, Seen> = HashMap::new();
    let mut boxes: HashMap<i64, [f64; 6]> = HashMap::new();
    // (The element as last saved: the highest partition's.)
    let mut latest: BTreeMap<i64, (usize, usize)> = BTreeMap::new();
    for (p, partition) in partitions.iter().enumerate() {
        for (i, slot) in partition.objects.iter().enumerate() {
            latest.insert(slot.id, (p, i));
        }
        for slot in &partition.headers {
            if let Ok(record) = walk::walk(schema, partition.bytes(slot)) {
                let h = Header::read(schema, &record);
                match h.bbox {
                    Some(b) => boxes.insert(slot.id, b),
                    None => boxes.remove(&slot.id),
                };
            }
        }
    }
    for (id, (p, i)) in latest {
        let slot = &partitions[p].objects[i];
        if let (Some(record), _, _) = walk::walk_partial(schema, partitions[p].bytes(slot))
            && let Some(s) = see(schema, &record)
        {
            seen.insert(id, s);
        }
    }
    let forms: BTreeSet<i64> = seen.iter().filter(|(_, s)| s.kind.is_some()).map(|(id, _)| *id).collect();
    // What belongs to what: a curve to the sketch (else the form) that owns
    // it, that it names or that names it; a sketch to a form the same way.
    let owner: HashMap<i64, i64> = declared.iter().filter(|d| d.owner > 0).map(|d| (d.id, d.owner)).collect();
    let is_sketch = |id: &i64| seen.get(id).is_some_and(|s| s.sketch);
    let mut named_by: HashMap<i64, Vec<i64>> = HashMap::new();
    for (id, s) in &seen {
        for (_, n) in &s.names {
            named_by.entry(*n).or_default().push(*id);
        }
    }
    let above = |id: i64, ok: &dyn Fn(&i64) -> bool| -> Option<i64> {
        owner
            .get(&id)
            .filter(|o| ok(o))
            .copied()
            .or_else(|| seen[&id].names.iter().map(|(_, n)| *n).find(|n| ok(n)))
            .or_else(|| named_by.get(&id)?.iter().filter(|n| ok(n)).min().copied())
    };
    let mut in_form: BTreeMap<i64, Vec<i64>> = BTreeMap::new();
    for id in seen.iter().filter(|(_, s)| s.sketch).map(|(id, _)| *id) {
        if let Some(f) = above(id, &|n| forms.contains(n)) {
            in_form.entry(f).or_default().push(id);
        }
    }
    let mut curves_of: BTreeMap<i64, Vec<i64>> = BTreeMap::new();
    for id in seen.iter().filter(|(_, s)| s.kind.is_none() && !s.sketch).map(|(id, _)| *id) {
        if let Some(o) = above(id, &|n| is_sketch(n)).or_else(|| above(id, &|n| forms.contains(n))) {
            curves_of.entry(o).or_default().push(id);
        }
    }
    let gather = |id: i64| -> (Vec<Curve>, usize) {
        let mut list = curves_of.get(&id).cloned().unwrap_or_default();
        list.sort_unstable();
        let from: Vec<Curve> = list.iter().flat_map(|c| seen[c].curves.iter().cloned()).collect();
        let unread: usize = list.iter().map(|c| seen[c].unread).sum();
        // (No curve elements of its own: the loops its record holds.)
        if from.is_empty() { (seen[&id].curves.clone(), seen[&id].unread + unread) } else { (from, unread) }
    };
    forms
        .into_iter()
        .map(|id| {
            let s = &seen[&id];
            let mut unread = 0;
            let mut sketches = Vec::new();
            let mut own = in_form.get(&id).cloned().unwrap_or_default();
            // (In the order the form names them, then by id.)
            own.sort_by_key(|k| (s.names.iter().position(|(_, n)| n == k).unwrap_or(usize::MAX), *k));
            for k in own {
                let (curves, u) = gather(k);
                unread += u;
                if !curves.is_empty() {
                    sketches.push(Sketch { id: Some(k), field: s.names.iter().find(|(_, n)| *n == k).map(|(f, _)| f.clone()), curves });
                }
            }
            if sketches.is_empty() {
                let (curves, u) = gather(id);
                unread += u;
                if !curves.is_empty() {
                    sketches.push(Sketch { id: None, field: None, curves });
                }
            }
            Form { id, kind: s.kind.unwrap_or(Kind::Extrusion), bbox: boxes.get(&id).copied(), sketches, flags: s.flags.clone(), numbers: s.numbers.clone(), unread }
        })
        .collect()
}
