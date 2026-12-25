// SPDX-License-Identifier: MIT
//! Small project and family files made by the writers, for tests: a
//! version 4 compound file with the metadata streams, a schema of the
//! classes the reader uses (named as the files name them, with tags of
//! their own), an element table and two partitions of element records.
//!
//! The project holds two levels, a family with a type, a column placed
//! from it (with an older record of it in the lower partition), a wall
//! type and a wall, a material, an element declared without records and a
//! record of an undeclared one.

use crate::categories::{OST_COLUMNS, OST_LEVELS, OST_TOPOGRAPHY, OST_WALLS};
use crate::gzip::{add_pages, gzip};
use crate::partition::write_partition;
use crate::schema::types::*;
use crate::schema::{SchemaWriter, Type};

pub const LEVEL_GROUND: i64 = 10;
pub const LEVEL_UPPER: i64 = 11;
pub const FAMILY: i64 = 20;
pub const SYMBOL: i64 = 21;
pub const WALL_TYPE: i64 = 22;
pub const MATERIAL: i64 = 23;
pub const COLUMN: i64 = 30;
pub const WALL: i64 = 31;
pub const NO_RECORD: i64 = 40;
pub const SURFACE: i64 = 32;
/// The element table's ids, in its order.
pub const DECLARED: [i64; 11] = [
    0,
    LEVEL_GROUND,
    LEVEL_UPPER,
    FAMILY,
    SYMBOL,
    WALL_TYPE,
    MATERIAL,
    COLUMN,
    WALL,
    NO_RECORD,
    SURFACE,
];
/// A record whose id the table does not declare.
pub const UNDECLARED: i64 = 99;

pub const PART_ATOM: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<entry xmlns="http://www.w3.org/2005/Atom" xmlns:A="urn:schemas-test">
<title>Test Family &amp; Co</title>
<id>0001</id>
<updated>2020-01-01T00:00:00Z</updated>
<A:taxonomy><term>test:family</term></A:taxonomy>
<category><term>Furniture</term><scheme>std:oc1</scheme></category>
</entry>"#;

fn utf16(s: &str) -> Vec<u8> {
    s.encode_utf16().flat_map(u16::to_le_bytes).collect()
}

fn counted(s: &str) -> Vec<u8> {
    let mut out = (s.encode_utf16().count() as u32).to_le_bytes().to_vec();
    out.extend(utf16(s));
    out
}

/// A `BasicFileInfo` of layout 14.
pub fn basic_file_info(release: u32, build: &str) -> Vec<u8> {
    let mut out = 14u32.to_le_bytes().to_vec();
    out.extend([0u8; 10]);
    out.extend(counted(&release.to_string()));
    out.extend(counted(build));
    out.extend(counted("C:\\Projects\\test file"));
    out.push(0);
    out.extend(utf16(&format!(
        "Worksharing: Not enabled\r\nUsername: someone\r\nCentral Model Path: \r\nFormat: {release}\r\n\
         Build: {build}\r\nLast Save Path: C:\\Projects\\test file\r\nLocale when saved: ENU\r\n"
    )));
    out
}

/// `TransmissionData` naming one linked model.
pub fn transmission_data() -> Vec<u8> {
    let xml = "<?xml version=\"1.0\"?>\r\n<TransmissionData><ExternalFileReference>\
               <ElementId>1234</ElementId><ExternalFileReferenceType>Link</ExternalFileReferenceType>\
               <DesiredPath>C:\\Models\\linked.rvt</DesiredPath><DesiredLoadState>Loaded</DesiredLoadState>\
               </ExternalFileReference></TransmissionData>";
    let mut out = (xml.encode_utf16().count() as u32).to_le_bytes().to_vec();
    out.extend(utf16(xml));
    out
}

/// A preview stream: the wrapper, some bytes, a 2×1 PNG and bytes after it.
pub fn preview() -> Vec<u8> {
    let mut out = crate::WRAPPER_MAGIC.to_vec();
    out.extend([0u8; 40]);
    out.extend(crate::info::PNG_SIGNATURE);
    let chunk = |out: &mut Vec<u8>, kind: &[u8], data: &[u8]| {
        out.extend((data.len() as u32).to_be_bytes());
        out.extend(kind);
        out.extend(data);
        let mut crc_input = kind.to_vec();
        crc_input.extend(data);
        out.extend(crate::gzip::crc32(&crc_input).to_be_bytes());
    };
    let mut ihdr = 2u32.to_be_bytes().to_vec();
    ihdr.extend(1u32.to_be_bytes());
    ihdr.extend([8, 2, 0, 0, 0]);
    chunk(&mut out, b"IHDR", &ihdr);
    chunk(
        &mut out,
        b"IDAT",
        &miniz_oxide::deflate::compress_to_vec_zlib(&[0, 255, 0, 0, 0, 0, 255], 6),
    );
    chunk(&mut out, b"IEND", &[]);
    out.extend([0u8; 8]);
    out
}

/// Record bytes, written field by field.
#[derive(Default)]
struct Bytes {
    out: Vec<u8>,
    id_width: usize,
}

impl Bytes {
    fn new(id_width: usize, tag: u16) -> Bytes {
        let mut b = Bytes {
            out: Vec::new(),
            id_width,
        };
        b.u16(tag);
        b
    }
    fn u16(&mut self, v: u16) -> &mut Self {
        self.out.extend(v.to_le_bytes());
        self
    }
    fn u32(&mut self, v: u32) -> &mut Self {
        self.out.extend(v.to_le_bytes());
        self
    }
    fn f64s(&mut self, values: &[f64]) -> &mut Self {
        for v in values {
            self.out.extend(v.to_le_bytes());
        }
        self
    }
    fn id(&mut self, v: i64) -> &mut Self {
        if self.id_width == 8 {
            self.out.extend(v.to_le_bytes());
        } else {
            self.out.extend((v as i32).to_le_bytes());
        }
        self
    }
    fn text(&mut self, s: &str) -> &mut Self {
        self.out.extend(counted(s));
        self
    }
    /// An owned pointer to an object of class `tag` (written later).
    fn pointer(&mut self, tag: u16) -> &mut Self {
        self.u32(u32::MAX).u16(tag)
    }
    fn null(&mut self) -> &mut Self {
        self.u32(0)
    }
    fn flag(&mut self, v: bool) -> &mut Self {
        self.out.push(u8::from(v));
        self
    }
}

/// The classes' tags in a written schema.
struct Tags {
    outline: u16,
    parents: u16,
    header: u16,
    symbol_info: u16,
    family_symbol: u16,
    family: u16,
    instance_info: u16,
    family_instance: u16,
    plane: u16,
    level: u16,
    wall_type: u16,
    wall: u16,
    material: u16,
    material_elem: u16,
    elem_table: u16,
    surface: u16,
    poly_mesh: u16,
    topology: u16,
    element: u16,
    element_id: u16,
}

fn schema(id_width: usize) -> (Vec<u8>, Tags) {
    let (w, tags) = schema_parts(id_width);
    (w.finish(), tags)
}

fn schema_parts(id_width: usize) -> (SchemaWriter, Tags) {
    let mut w = SchemaWriter::new();
    let identifier = w.class(
        "Identifier",
        None,
        &[(
            if id_width == 8 { "m_id64" } else { "m_id" },
            word(if id_width == 8 { U64 } else { U32 }),
        )],
    );
    let id = w.class("ElementId", None, &[("m_id", object(identifier))]);
    let eid = || object(id);
    let outline = w.class("Outline", None, &[("m_minmax", matrix(2, 3))]);
    let class_ref = w.class("ClassDefinitionRef", None, &[("m_ref", word(CLASS_TAG))]);
    let view_rules = w.class(
        "RejectedViewRules",
        None,
        &[("m_nVisibleViewFlags", word(U32))],
    );
    let parents = w.class(
        "ElementParents",
        None,
        &[
            ("m_deletion", container_of(id)),
            ("m_hasNonDetermRegenChildren", word(BOOL)),
        ],
    );
    let header = w.class(
        "ElementHeader",
        None,
        &[
            ("m_categroryId", eid()),
            ("m_familyId", eid()),
            ("m_ownerViewId", eid()),
            ("m_designOptionId", eid()),
            ("m_unplacedOwnerId", eid()),
            ("m_viewRules", object(view_rules)),
            ("m_abFlags4Bytes", word(U32)),
            ("m_classDef", object(class_ref)),
            ("m_pBBox", word(OWNED)),
            ("m_parents", word(OWNED)),
        ],
    );
    let element = w.class(
        "Element",
        None,
        &[
            ("m_pParamValueSetDouble", word(OWNED)),
            ("m_docAccess", word(DOC)),
            ("m_id", eid()),
            ("m_assocLevelId", eid()),
            ("m_designOptionId", eid()),
            ("m_locked", word(BOOL)),
        ],
    );
    let symbol_info = w.class("SymbolInfo", None, &[("m_name", word(TEXT))]);
    let symbol = w.class("Symbol", Some(element), &[("m_symbolInfo", word(OWNED))]);
    let family_symbol = w.class(
        "FamilySymbol",
        Some(symbol),
        &[("m_familyId", eid()), ("m_outline", object(outline))],
    );
    let family_base = w.class("FamilyBase", Some(element), &[("m_name", word(TEXT))]);
    let family = w.class("Family", Some(family_base), &[]);
    let trf = w.class(
        "Trf",
        None,
        &[("m_3x3", matrix(3, 3)), ("m_or", array(F64, 3))],
    );
    let inst_info_base = w.class(
        "InstInfoBase",
        None,
        &[("m_Trf", object(trf)), ("m_symbolId", eid())],
    );
    let instance_info = w.class("InstanceInfo", Some(inst_info_base), &[]);
    let instance = w.class(
        "Instance",
        Some(element),
        &[("m_pInstanceInfo", word(OWNED))],
    );
    let family_instance = w.class(
        "FamilyInstance",
        Some(instance),
        &[
            ("m_masterSymbolId", eid()),
            ("m_hostId", eid()),
            ("m_flippedX", word(BOOL)),
        ],
    );
    let plane = w.class("Plane", None, &[("m_origin", array(F64, 3))]);
    let datum = w.class(
        "DatumPlane",
        Some(element),
        &[("m_text", word(TEXT)), ("m_pSurface", word(OWNED))],
    );
    let level = w.class("Level", Some(datum), &[("m_isBuildingStory", word(BOOL))]);
    let wall_type = w.class("BasicWallType", Some(symbol), &[]);
    let vwall = w.class(
        "VWall",
        Some(element),
        &[("m_WallAttributesId", eid()), ("m_upToLevelId", eid())],
    );
    let wall = w.class("SWall", Some(vwall), &[]);
    let material = w.class(
        "Material",
        None,
        &[
            ("m_name", word(TEXT)),
            ("m_transparency", word(U32)),
            ("m_color", word(U32)),
        ],
    );
    let material_elem = w.class(
        "MaterialElem",
        Some(element),
        &[("m_pMaterial", word(OWNED))],
    );
    let elem_rec = w.class(
        "ElemRec",
        None,
        &[("m_id", eid()), ("m_OwningElementId", eid())],
    );
    let elem_table = w.class(
        "ElemTable",
        None,
        &[
            ("m_elemArr", container_of(elem_rec)),
            ("m_bExpandAllOnLoad", word(BOOL)),
        ],
    );
    let topology = w.class(
        "FacetedTopology0",
        None,
        &[
            (
                "m_pointsArr",
                Type {
                    word: 0x500d,
                    count: None,
                    inner: Some(Box::new(array(0x06, 3))),
                    class: None,
                },
            ),
            (
                "m_facetsArr",
                Type {
                    word: 0x500d,
                    count: None,
                    inner: Some(Box::new(array(0x03, 3))),
                    class: None,
                },
            ),
        ],
    );
    let poly_mesh = w.class("GPolyMesh", None, &[("m_pFacetedTopology", word(OWNED))]);
    let surface = w.class("SiteSurface", Some(element), &[("m_pMesh", word(OWNED))]);
    // A field the 2027 schema marks as not stored: skipped by the walker.
    w.class(
        "Unused",
        None,
        &[(
            "m_cache",
            Type {
                word: 0x0002_0001,
                count: None,
                inner: None,
                class: None,
            },
        )],
    );
    let tags = Tags {
        outline,
        parents,
        header,
        symbol_info,
        family_symbol,
        family,
        instance_info,
        family_instance,
        plane,
        level,
        wall_type,
        wall,
        material,
        material_elem,
        elem_table,
        surface,
        poly_mesh,
        topology,
        element,
        element_id: id,
    };
    (w, tags)
}

/// An element header record: category, class, box.
fn header(t: &Tags, w: usize, category: i64, class: u16, bbox: Option<[f64; 6]>) -> Vec<u8> {
    let mut b = Bytes::new(w, t.header);
    b.id(category).id(-1).id(-1).id(-1).id(-1);
    b.u32(0xffff_ef7f).u32(0).u16(class);
    match bbox {
        Some(_) => b.pointer(t.outline),
        None => b.null(),
    };
    b.pointer(t.parents);
    if let Some(bbox) = bbox {
        b.f64s(&bbox);
    }
    b.u32(0).flag(false);
    b.out
}

/// `Element`'s fields.
fn element(b: &mut Bytes, id: i64, level: i64) {
    b.null().u32(1).id(id).id(level).id(-1).flag(false);
}

fn named_type(
    t: &Tags,
    w: usize,
    class: u16,
    id: i64,
    name: &str,
    family: Option<(i64, [f64; 6])>,
) -> Vec<u8> {
    let mut b = Bytes::new(w, class);
    element(&mut b, id, -1);
    b.pointer(t.symbol_info);
    if let Some((family, outline)) = family {
        b.id(family).f64s(&outline);
    }
    b.text(name);
    b.out
}

fn column(t: &Tags, w: usize, level: i64, origin: [f64; 3]) -> Vec<u8> {
    let mut b = Bytes::new(w, t.family_instance);
    element(&mut b, COLUMN, level);
    b.pointer(t.instance_info);
    b.id(SYMBOL).id(-1).flag(false);
    b.f64s(&[1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0])
        .f64s(&origin)
        .id(SYMBOL);
    b.out
}

fn level(t: &Tags, w: usize, id: i64, name: &str, elevation: f64) -> Vec<u8> {
    let mut b = Bytes::new(w, t.level);
    element(&mut b, id, -1);
    b.text(name).pointer(t.plane).flag(true);
    b.f64s(&[0.0, 0.0, elevation]);
    b.out
}

/// A surface whose record holds a saved mesh: a pyramid of 4 triangles.
fn surface(t: &Tags, w: usize) -> Vec<u8> {
    let mut b = Bytes::new(w, t.surface);
    element(&mut b, SURFACE, LEVEL_GROUND);
    b.pointer(t.poly_mesh);
    b.pointer(t.topology);
    let points: [[f32; 3]; 5] = [
        [0.0, 0.0, 0.0],
        [4.0, 0.0, 0.0],
        [4.0, 4.0, 0.0],
        [0.0, 4.0, 0.0],
        [2.0, 2.0, 1.0],
    ];
    b.u32(points.len() as u32);
    for p in points {
        for v in p {
            b.out.extend(v.to_le_bytes());
        }
    }
    let faces: [[u16; 3]; 4] = [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]];
    b.u32(faces.len() as u32);
    for f in faces {
        for v in f {
            b.u16(v);
        }
    }
    b.out
}

fn compound(streams: &[(&str, Vec<u8>)]) -> Vec<u8> {
    let mut w = mitcad_cfb::Writer::new();
    w.version(4);
    for (path, data) in streams {
        w.stream(path, data);
    }
    w.finish()
}

fn global(prefix: u64, inflated: &[u8]) -> Vec<u8> {
    let mut out = prefix.to_le_bytes().to_vec();
    out.extend(gzip(inflated));
    add_pages(&out)
}

fn elem_table(t: &Tags, w: usize, ids: &[i64]) -> Vec<u8> {
    let mut b = Bytes::new(w, t.elem_table);
    b.u32(ids.len() as u32);
    for id in ids {
        b.id(*id).id(-1);
    }
    b.flag(false);
    // The table's trailing word, not read.
    b.u32(0);
    b.out
}

/// The test project (release 2024, ids of 8 bytes).
pub fn project() -> Vec<u8> {
    let w = 8;
    let (schema, t) = schema(w);
    let column_box = [19.0, 29.0, 10.0, 21.0, 31.0, 19.0];
    let wall_box = [0.0, 0.0, 0.0, 10.0, 0.5, 10.0];
    let mut material = Bytes::new(w, t.material_elem);
    element(&mut material, MATERIAL, -1);
    material
        .pointer(t.material)
        .text("Concrete")
        .u32(0)
        .u32(0x0020_4080);
    let mut wall = Bytes::new(w, t.wall);
    element(&mut wall, WALL, LEVEL_GROUND);
    wall.id(WALL_TYPE).id(LEVEL_UPPER);
    let current = vec![
        (
            LEVEL_GROUND,
            header(&t, w, OST_LEVELS, t.level, None),
            level(&t, w, LEVEL_GROUND, "Ground", 0.0),
        ),
        (
            LEVEL_UPPER,
            header(&t, w, OST_LEVELS, t.level, None),
            level(&t, w, LEVEL_UPPER, "Upper", 10.0),
        ),
        (FAMILY, header(&t, w, OST_COLUMNS, t.family, None), {
            let mut b = Bytes::new(w, t.family);
            element(&mut b, FAMILY, -1);
            b.text("Square Column");
            b.out
        }),
        (
            SYMBOL,
            header(
                &t,
                w,
                OST_COLUMNS,
                t.family_symbol,
                Some([-1.0, -1.0, 0.0, 1.0, 1.0, 9.0]),
            ),
            named_type(
                &t,
                w,
                t.family_symbol,
                SYMBOL,
                "24 x 24",
                Some((FAMILY, [-1.0, -1.0, 0.0, 1.0, 1.0, 9.0])),
            ),
        ),
        (
            WALL_TYPE,
            header(&t, w, OST_WALLS, t.wall_type, None),
            named_type(&t, w, t.wall_type, WALL_TYPE, "Generic 8", None),
        ),
        (
            MATERIAL,
            header(&t, w, -2_000_700, t.material_elem, None),
            material.out,
        ),
        (
            COLUMN,
            header(&t, w, OST_COLUMNS, t.family_instance, Some(column_box)),
            column(&t, w, LEVEL_UPPER, [20.0, 30.0, 10.0]),
        ),
        (
            WALL,
            header(&t, w, OST_WALLS, t.wall, Some(wall_box)),
            wall.out,
        ),
        (
            SURFACE,
            header(
                &t,
                w,
                OST_TOPOGRAPHY,
                t.surface,
                Some([0.0, 0.0, 0.0, 4.0, 4.0, 1.0]),
            ),
            surface(&t, w),
        ),
    ];
    let older = vec![
        (
            COLUMN,
            header(&t, w, OST_COLUMNS, t.family_instance, Some([0.0; 6])),
            column(&t, w, LEVEL_GROUND, [0.0, 0.0, 0.0]),
        ),
        (UNDECLARED, header(&t, w, OST_WALLS, t.wall, None), {
            let mut b = Bytes::new(w, t.wall);
            element(&mut b, UNDECLARED, -1);
            b.id(-1).id(-1);
            b.out
        }),
    ];
    let mut ids = DECLARED.to_vec();
    ids.sort_unstable();
    compound(&[
        ("BasicFileInfo", basic_file_info(2024, "20230509_0315(x64)")),
        ("Formats/Latest", add_pages(&gzip(&schema))),
        ("Global/ElemTable", global(0, &elem_table(&t, w, &DECLARED))),
        ("Partitions/5", add_pages(&write_partition(9, w, &older))),
        ("Partitions/7", add_pages(&write_partition(9, w, &current))),
        (crate::PREVIEW_STREAM, preview()),
        ("TransmissionData", transmission_data()),
    ])
}

/// The test family (release 2020, ids of 4 bytes): its family element and
/// one type.
pub fn family() -> Vec<u8> {
    let w = 4;
    let (schema, t) = schema(w);
    let records = vec![
        (FAMILY, header(&t, w, OST_COLUMNS, t.family, None), {
            let mut b = Bytes::new(w, t.family);
            element(&mut b, FAMILY, -1);
            b.text("Test Family");
            b.out
        }),
        (
            SYMBOL,
            header(
                &t,
                w,
                OST_COLUMNS,
                t.family_symbol,
                Some([-1.0, -1.0, 0.0, 1.0, 1.0, 9.0]),
            ),
            named_type(
                &t,
                w,
                t.family_symbol,
                SYMBOL,
                "Type 1",
                Some((FAMILY, [-1.0, -1.0, 0.0, 1.0, 1.0, 9.0])),
            ),
        ),
    ];
    let mut info = basic_file_info(2020, "20190207_1515(x64)");
    info[0] = 13;
    compound(&[
        ("BasicFileInfo", info),
        ("Formats/Latest", add_pages(&gzip(&schema))),
        (
            "Global/ElemTable",
            global(0, &elem_table(&t, w, &[0, FAMILY, SYMBOL])),
        ),
        ("Partitions/63", add_pages(&write_partition(9, w, &records))),
        (crate::PREVIEW_STREAM, preview()),
        ("PartAtom", PART_ATOM.as_bytes().to_vec()),
        ("TransmissionData", transmission_data()),
    ])
}

/// (superGeometry) A family of forms with their sketches and boxes, none of
/// them with geometry kept: written to test [`crate::forms`]. The records'
/// fields it goes by (a curve element's curve, the header's box, the
/// table's owners) are the files' own; the forms' own fields
/// (`m_sketchId`, `m_isVoid`, `m_startAngle`, `m_endAngle`, ...) are named
/// here as such fields could be, not as they are known to be. Feet:
/// - 100: an extrusion, 4 × 2 with a hole of radius 0.5 round (2, 1), z 0 to 1;
/// - 110: a void, 1 × 1 over 100's corner at the origin, z −1 to 2;
/// - 120: a ring, a square x 11 to 12, z 0 to 1 all the way round x = 10;
/// - 130: a blend, a square of 2 at z 0 (x 20) to one of 1 at z 3 over its middle;
/// - 140: a sweep, a square of 0.4 along (30, 0) → (33, 0) → (33, 3), its
///   profile drawn at the first line's middle;
/// - 150: a swept blend, a square of 1 at x = 40 to one of 0.5 at x = 44;
/// - 160: half a turn, a square x 51 to 52, z 0 to 1 round x = 50, from +x over +y to −x;
/// - 170: an extrusion leaning 30° (its normal (0, sin 30°, cos 30°)), 2 × 1, 3 long;
/// - 180: an extrusion whose sketch's curves can't be read;
/// - 190: an extrusion with curves that don't fit its box.
pub fn forms_family() -> Vec<u8> {
    let w = 8;
    let (mut sw, t) = schema_parts(w);
    let eid = || object(t.element_id);
    let ends = || ("m_endParams", array(F64, 2));
    let line = sw.class("GLine", None, &[("m_origin", array(F64, 3)), ("m_dirVec", array(F64, 3)), ends()]);
    let arc = sw.class("GArc", None, &[("m_center", array(F64, 3)), ("m_radius", word(F64)), ("m_xVec", array(F64, 3)), ("m_yVec", array(F64, 3)), ends()]);
    let spline = sw.class("GNurbSpline", None, &[("m_degree", word(U32))]);
    let driver = sw.class("CurveDriver", None, &[("m_pCrv", word(OWNED))]);
    let curve_base = sw.class("CurveElem", Some(t.element), &[("m_pCurveDriver", word(OWNED)), ("m_sketchId", eid())]);
    let curve = sw.class("ModelCurve", Some(curve_base), &[]);
    let sketch = sw.class("SketchBase", Some(t.element), &[("m_planeId", eid())]);
    let sketch = sw.class("Sketch", Some(sketch), &[]);
    let base = sw.class("GenSweep", Some(t.element), &[("m_isVoid", word(BOOL))]);
    let extrusion = sw.class("ExtrusionElem", Some(base), &[("m_sketchId", eid())]);
    let blend = sw.class("BlendElem", Some(base), &[("m_bottomSketchId", eid()), ("m_topSketchId", eid())]);
    let sweep = sw.class("SweepElem", Some(base), &[("m_pathSketchId", eid()), ("m_profileSketchId", eid())]);
    let swept = sw.class("SweptBlendElem", Some(base), &[("m_pathSketchId", eid()), ("m_profileSketchId1", eid()), ("m_profileSketchId2", eid())]);
    let revolution = sw.class("RevolutionElem", Some(base), &[("m_sketchId", eid()), ("m_startAngle", word(F64)), ("m_endAngle", word(F64))]);
    let schema = sw.finish();

    type V = [f64; 3];
    let sub = |a: V, b: V| [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    let mut records: Vec<(i64, Vec<u8>, Vec<u8>)> = Vec::new();
    let mut owners: Vec<(i64, i64)> = vec![(0, -1)];
    let mut next = 1000;
    // (Every other sketch's curves name it themselves, the others' owners are in the table.)
    let mut put_curve = |records: &mut Vec<(i64, Vec<u8>, Vec<u8>)>, owners: &mut Vec<(i64, i64)>, in_sketch: i64, body: &dyn Fn(&mut Bytes)| {
        next += 1;
        let named = in_sketch % 2 == 0;
        let mut b = Bytes::new(w, curve);
        element(&mut b, next, -1);
        b.pointer(driver).id(if named { in_sketch } else { -1 });
        body(&mut b);
        records.push((next, header(&t, w, -2_000_051, curve, None), b.out));
        owners.push((next, if named { -1 } else { in_sketch }));
    };
    let mut lines = |records: &mut _, owners: &mut _, s: i64, pts: &[V], close: bool| {
        let n = pts.len();
        for i in 0..if close { n } else { n - 1 } {
            let (a, d) = (pts[i], sub(pts[(i + 1) % n], pts[i]));
            let l = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt();
            put_curve(records, owners, s, &|b| {
                b.pointer(line).f64s(&a).f64s(&[d[0] / l, d[1] / l, d[2] / l]).f64s(&[0.0, l]);
            });
        }
    };
    let mut r = Vec::new();
    let mut o = owners.clone();
    lines(&mut r, &mut o, 101, &[[0.0, 0.0, 0.0], [4.0, 0.0, 0.0], [4.0, 2.0, 0.0], [0.0, 2.0, 0.0]], true);
    lines(&mut r, &mut o, 112, &[[-0.5, -0.5, 0.0], [0.5, -0.5, 0.0], [0.5, 0.5, 0.0], [-0.5, 0.5, 0.0]], true);
    lines(&mut r, &mut o, 121, &[[11.0, 0.0, 0.0], [12.0, 0.0, 0.0], [12.0, 0.0, 1.0], [11.0, 0.0, 1.0]], true);
    lines(&mut r, &mut o, 121, &[[10.0, 0.0, -1.0], [10.0, 0.0, 2.0]], false);
    lines(&mut r, &mut o, 131, &[[20.0, 0.0, 0.0], [22.0, 0.0, 0.0], [22.0, 2.0, 0.0], [20.0, 2.0, 0.0]], true);
    lines(&mut r, &mut o, 132, &[[20.5, 0.5, 3.0], [21.5, 0.5, 3.0], [21.5, 1.5, 3.0], [20.5, 1.5, 3.0]], true);
    lines(&mut r, &mut o, 141, &[[30.0, 0.0, 0.0], [33.0, 0.0, 0.0], [33.0, 3.0, 0.0]], false);
    lines(&mut r, &mut o, 142, &[[31.5, -0.2, -0.2], [31.5, 0.2, -0.2], [31.5, 0.2, 0.2], [31.5, -0.2, 0.2]], true);
    lines(&mut r, &mut o, 151, &[[40.0, 0.0, 0.0], [44.0, 0.0, 0.0]], false);
    lines(&mut r, &mut o, 152, &[[40.0, -0.5, -0.5], [40.0, 0.5, -0.5], [40.0, 0.5, 0.5], [40.0, -0.5, 0.5]], true);
    lines(&mut r, &mut o, 153, &[[44.0, -0.25, -0.25], [44.0, 0.25, -0.25], [44.0, 0.25, 0.25], [44.0, -0.25, 0.25]], true);
    lines(&mut r, &mut o, 161, &[[51.0, 0.0, 0.0], [52.0, 0.0, 0.0], [52.0, 0.0, 1.0], [51.0, 0.0, 1.0]], true);
    lines(&mut r, &mut o, 161, &[[50.0, 0.0, 0.0], [50.0, 0.0, 1.0]], false);
    let (c30, s30) = (0.75f64.sqrt(), 0.5);
    lines(&mut r, &mut o, 171, &[[60.0, 0.0, 0.0], [62.0, 0.0, 0.0], [62.0, c30, -s30], [60.0, c30, -s30]], true);
    lines(&mut r, &mut o, 191, &[[80.0, 0.0, 0.0], [81.0, 0.0, 0.0], [81.0, 1.0, 0.0], [80.0, 1.0, 0.0]], true);
    // (The hole: two half circles, its owner in the table; the curve that can't be read.)
    for (k, at) in [(5001, [0.0, std::f64::consts::PI]), (5002, [std::f64::consts::PI, std::f64::consts::TAU])] {
        let mut b = Bytes::new(w, curve);
        element(&mut b, k, -1);
        b.pointer(driver).id(-1).pointer(arc).f64s(&[2.0, 1.0, 0.0]).f64s(&[0.5]).f64s(&[1.0, 0.0, 0.0]).f64s(&[0.0, 1.0, 0.0]).f64s(&at);
        r.push((k, header(&t, w, -2_000_051, curve, None), b.out));
        o.push((k, 101));
    }
    let mut b = Bytes::new(w, curve);
    element(&mut b, 5003, -1);
    b.pointer(driver).id(-1).pointer(spline).u32(3);
    r.push((5003, header(&t, w, -2_000_051, curve, None), b.out));
    o.push((5003, 181));
    records.append(&mut r);
    owners = o;
    for s in [101, 112, 121, 131, 132, 141, 142, 151, 152, 153, 161, 171, 181, 191] {
        let mut b = Bytes::new(w, sketch);
        element(&mut b, s, -1);
        b.id(-1);
        records.push((s, header(&t, w, -1, sketch, None), b.out));
        owners.push((s, -1));
    }
    let mut form = |id: i64, class: u16, void: bool, sketches: &[i64], angles: &[f64], bbox: [f64; 6]| {
        let mut b = Bytes::new(w, class);
        element(&mut b, id, -1);
        b.flag(void);
        for s in sketches {
            b.id(*s);
        }
        b.f64s(angles);
        records.push((id, header(&t, w, -1, class, Some(bbox)), b.out));
        owners.push((id, -1));
    };
    let pi = std::f64::consts::PI;
    form(100, extrusion, false, &[101], &[], [0.0, 0.0, 0.0, 4.0, 2.0, 1.0]);
    form(110, extrusion, true, &[112], &[], [-0.5, -0.5, -1.0, 0.5, 0.5, 2.0]);
    form(120, revolution, false, &[121], &[0.0, 2.0 * pi], [8.0, -2.0, 0.0, 12.0, 2.0, 1.0]);
    form(130, blend, false, &[131, 132], &[], [20.0, 0.0, 0.0, 22.0, 2.0, 3.0]);
    form(140, sweep, false, &[141, 142], &[], [30.0, -0.2, -0.2, 33.2, 3.0, 0.2]);
    form(150, swept, false, &[151, 152, 153], &[], [40.0, -0.5, -0.5, 44.0, 0.5, 0.5]);
    form(160, revolution, false, &[161], &[0.0, pi], [48.0, 0.0, 0.0, 52.0, 2.0, 1.0]);
    form(170, extrusion, false, &[171], &[], [60.0, 0.0, -s30, 62.0, c30 + 3.0 * s30, 3.0 * c30]);
    form(180, extrusion, false, &[181], &[], [70.0, 0.0, 0.0, 71.0, 1.0, 1.0]);
    form(190, extrusion, false, &[191], &[], [80.0, 0.0, 0.0, 82.0, 1.0, 1.0]);
    let mut table = Bytes::new(w, t.elem_table);
    table.u32(owners.len() as u32);
    for (id, owner) in &owners {
        table.id(*id).id(*owner);
    }
    table.flag(false).u32(0);
    let mut info = basic_file_info(2024, "20230308_1635(x64)");
    info[0] = 14;
    compound(&[
        ("BasicFileInfo", info),
        ("Formats/Latest", add_pages(&gzip(&schema))),
        ("Global/ElemTable", global(0, &table.out)),
        ("Partitions/63", add_pages(&write_partition(9, w, &records))),
        ("PartAtom", PART_ATOM.as_bytes().to_vec()),
    ])
}

/// A building project for the phase-2 readers and the import's features
/// (mitcad#275): two levels, a wall type of one layer with a material, two
/// walls meeting at a corner (the first listed at the joint runs on), a
/// floor of a rectangle with a hole, a grid, a link to `linked.rvt` and a
/// chair (a family instance known by its box only, mitcad#333).
///
/// [`house`] is the same project with a gable roof over a third wall whose
/// top is attached to it (mitcad#348), a door in that wall and a window
/// whose type cannot cut its wall (mitcad#345).
pub mod building {
    use super::*;

    pub const LEVEL_GROUND: i64 = 10;
    pub const LEVEL_UPPER: i64 = 11;
    pub const WALL_TYPE: i64 = 20;
    pub const FLOOR_TYPE: i64 = 21;
    pub const MATERIAL: i64 = 22;
    pub const WALL_A: i64 = 30;
    pub const WALL_B: i64 = 31;
    pub const FLOOR: i64 = 32;
    pub const GRID: i64 = 33;
    pub const LINK_TYPE: i64 = 40;
    pub const LINK: i64 = 41;
    /// A chair: a family instance (furniture) without geometry, its box
    /// its only shape.
    pub const CHAIR: i64 = 42;
    /// The element table's ids.
    pub const DECLARED: [i64; 13] = [
        0,
        LEVEL_GROUND,
        LEVEL_UPPER,
        WALL_TYPE,
        FLOOR_TYPE,
        MATERIAL,
        WALL_A,
        WALL_B,
        FLOOR,
        GRID,
        LINK_TYPE,
        LINK,
        CHAIR,
    ];
    /// The walls' type width and height (feet).
    pub const WIDTH: f64 = 0.5;
    pub const HEIGHT: f64 = 10.0;
    /// The linked file's name.
    pub const LINKED: &str = "linked.rvt";
    /// The house's gable roof (a footprint roof of two slopes) and its type
    /// (mitcad#348).
    pub const ROOF_TYPE: i64 = 43;
    pub const ROOF: i64 = 44;
    /// The house's gable wall along x = 20 from y = 0 to 12, its top
    /// attached to the roof: under the roof's lower surface, from the eaves
    /// ([`HEIGHT`]) to the ridge (`HEIGHT + 6 ROOF_PITCH`).
    pub const WALL_C: i64 = 45;
    /// The roof's slopes' rise per foot and its thickness (feet, square to
    /// a slope).
    pub const ROOF_PITCH: f64 = 0.5;
    pub const ROOF_THICKNESS: f64 = 0.5;
    /// The house's door (mitcad#345): a door type whose cut loop is a
    /// [`DOOR_WIDTH`] × [`DOOR_HEIGHT`] rectangle, its instance in the gable
    /// wall at y = 3 (from y = 1.5 to 4.5).
    pub const DOOR_TYPE: i64 = 46;
    pub const DOOR: i64 = 47;
    pub const DOOR_WIDTH: f64 = 3.0;
    pub const DOOR_HEIGHT: f64 = 7.0;
    /// A window type without cut loops or void geometry, its instance in
    /// wall B: it cannot cut its wall, and says why.
    pub const WINDOW_TYPE: i64 = 48;
    pub const WINDOW: i64 = 49;
    /// (superGeometry) [`curved`]'s arc wall and the door in it.
    pub const WALL_D: i64 = 50;
    pub const DOOR_D: i64 = 51;
    pub const ARC_RADIUS: f64 = 10.0;
    /// (superGeometry) [`curved`]'s platform (a floor, its top at
    /// [`PLATFORM`]) and the wall standing on it, its base attached to it.
    pub const FLOOR_E: i64 = 52;
    pub const WALL_E: i64 = 53;
    pub const PLATFORM: f64 = 2.0;
    /// (superGeometry) [`curved`]'s straight wall with a window whose type
    /// cuts by its void geometry (a box) only.
    pub const WALL_F: i64 = 54;
    pub const VOID_TYPE: i64 = 55;
    pub const WINDOW_F: i64 = 56;
    pub const NICHE_TYPE: i64 = 57;
    pub const NICHE_G: i64 = 58;
    /// (superGeometry) [`curved`]'s extrusion roof: a gable profile in the
    /// plane y = 0 from x 50 to 60 (eaves 10 ft up, ridge 12.5), run 8 ft
    /// along y.
    pub const ROOF_X: i64 = 59;
    /// (superGeometry) [`curved`]'s joints: walls G and H meet at (70, 0) in a
    /// mitre (G along x to 80, H at 60° from it, both 10 ft), and wall I
    /// runs from G's side at (75, 0) down to (75, -6), a butt on its side.
    pub const WALL_G: i64 = 60;
    pub const WALL_H: i64 = 61;
    pub const WALL_I: i64 = 62;
    /// (superGeometry) [`curved`]'s stairs (no geometry kept, built from
    /// their parameters). A monolithic U: run 67 from the riser line x = 90
    /// (y 0 to 4) 8 risers up to 5 ft, its treads 1 ft deep, to x = 97;
    /// landing 68 x 97 to 101, y 0 to 8, its top 5 ft, 1 ft thick; run 69
    /// back from x = 97 (y 4 to 8) to x = 90, 5 to 10 ft. Its run type's
    /// structural depth: 1 ft. And stair 72 of treads and risers: run 73
    /// from x = 110 (y 0 to 3), 5 risers up to 3 ft, treads 0.9 ft deep,
    /// 0.15 thick reaching 0.1 over the riser below, risers 0.08 thick
    /// reaching down behind the tread below.
    pub const STAIR_TYPE: i64 = 63;
    pub const RUN_TYPE: i64 = 64;
    pub const LANDING_TYPE: i64 = 65;
    pub const STAIR: i64 = 66;
    pub const RUN_1: i64 = 67;
    pub const LANDING_1: i64 = 68;
    pub const RUN_2: i64 = 69;
    pub const STAIR_B_TYPE: i64 = 70;
    pub const RUN_B_TYPE: i64 = 71;
    pub const STAIR_B: i64 = 72;
    pub const RUN_B: i64 = 73;
    /// (superGeometry) [`curved`]'s rail beside the U stair: its path
    /// (74) from (90, -0.5, 3.625) up to (97, -0.5, 8), on to (101.5, -0.5,
    /// 8) and round to (101.5, 8, 8); its type (76) names its profile
    /// family's type (75): a 0.2 × 0.15 ft rectangle about its origin less
    /// a 0.1 × 0.05 one.
    pub const PATH_R: i64 = 74;
    pub const PROFILE_R: i64 = 75;
    pub const RAIL_TYPE: i64 = 76;
    pub const RAIL: i64 = 77;
    /// (superGeometry) [`curved`]'s curtain wall parts, each a family
    /// instance of its own symbol: a panel (78, symbol 79) - its cell a 4 ×
    /// 6 ft rectangle on its symbol's xz plane, 0.1 ft thick - placed at
    /// (120, 0, 0); a mullion (80, symbol 81) - its path 6 ft up its
    /// symbol's z, its normal y, 0.1 ft wide each side, 0.4 thick about 0.1
    /// along y - at (124, 0, 0); and a mullion (82, symbol 83) - its path 4
    /// ft up its symbol's z, the same sizes - turned to run along x from
    /// (120, 0, 6).
    pub const PANEL: i64 = 78;
    pub const PANEL_SYM: i64 = 79;
    pub const MULLION_V: i64 = 80;
    pub const MULLION_V_SYM: i64 = 81;
    pub const MULLION_H: i64 = 82;
    pub const MULLION_H_SYM: i64 = 83;
    /// (superGeometry) [`curved`]'s mullion of a custom profile (94, symbol
    /// 95): the rail's tube profile family type (75, its x across the path,
    /// its y along the normal), 6 ft up at (127, 0, 0), normal y, offset 0;
    /// and a mullion (96, symbol 97) along x from (120, 0, 3), 4 ft, the
    /// rectangle 0.1 + 0.1 × 0.4 about 0.1, its end trimmed to the side of
    /// the vertical mullion's type (81) at x = 124 (the trim's flags 1).
    pub const MULLION_C: i64 = 94;
    pub const MULLION_C_SYM: i64 = 95;
    pub const MULLION_T: i64 = 96;
    pub const MULLION_T_SYM: i64 = 97;
    /// (superGeometry) [`curved`]'s wall sweep (84) along a wall's face at
    /// 3 ft: from (130, 0) to (136, 0) and on to (136, 4); its profile
    /// family's type (85) a 0.3 × 0.2 ft rectangle from its origin; on
    /// side 1 (mirrored to the right of its path) and flipped (hanging
    /// down from it). Its wall (86) is named only.
    pub const SWEEP_W: i64 = 84;
    /// (superGeometry) [`curved`]'s wall sweep with returns (98): the
    /// cornice profile (85) on side 0 along (130, 10, 3) → (134, 10, 3),
    /// its start's return turning by 90° with no length (the corner
    /// closed), its end's 90° and 0.5 ft long (into the wall, on its
    /// right).
    pub const SWEEP_RET: i64 = 98;
    pub const PROFILE_W: i64 = 85;
    pub const SWEEP_HOST: i64 = 86;
    /// (superGeometry) [`curved`]'s slab edge (87) of its type (88), whose
    /// profile family's type (89) is a 0.5 × 1 ft rectangle from its
    /// origin, moved 0.2 ft across and 1 ft down by the edge's offsets;
    /// along two loops at 1 ft: a line from (140, 0) to (146, 0) and a 4 ft
    /// square from (150, 0) counter-clockwise.
    pub const EDGE: i64 = 87;
    pub const EDGE_TYPE: i64 = 88;
    pub const PROFILE_E: i64 = 89;
    /// (superGeometry) [`curved`]'s spiral stair (90) of the monolithic
    /// stair type, its one run (91): about (170, 0), radii 1 and 4 ft, 7
    /// risers from 0 to 4.2 ft, turning counter-clockwise from 0° to 180°
    /// in 30° treads.
    pub const STAIR_S: i64 = 90;
    pub const RUN_S: i64 = 91;
    /// (superGeometry) [`curved`]'s winder stair (92) of the monolithic
    /// stair type, its one run (93): 5 risers from 0 to 3 ft, their lines
    /// x = 180 and 181 (y 0 to 3), then fanning: (182, 0)–(181.5, 3),
    /// (183, 0)–(182, 3), (184, 0)–(182.5, 3).
    pub const STAIR_W: i64 = 92;
    pub const RUN_W: i64 = 93;
    /// The house's element table's ids: the project's and its own.
    pub const HOUSE: [i64; 7] = [
        ROOF_TYPE,
        ROOF,
        WALL_C,
        DOOR_TYPE,
        DOOR,
        WINDOW_TYPE,
        WINDOW,
    ];

    /// The classes' tags.
    struct Tags {
        outline: u16,
        parents: u16,
        header: u16,
        level: u16,
        plane: u16,
        param_set: u16,
        symbol_info: u16,
        wall_type: u16,
        floor_type: u16,
        structure: u16,
        material: u16,
        material_elem: u16,
        line: u16,
        arc: u16,
        driver: u16,
        wall: u16,
        curve_loop: u16,
        helper: u16,
        cells: u16,
        floor: u16,
        grid: u16,
        instance_info: u16,
        link: u16,
        link_type: u16,
        instance: u16,
        elem_table: u16,
        step_list: u16,
        join_to_roof: u16,
        roof_type: u16,
        profile_roof: u16,
        face: u16,
        family_symbol: u16,
        edge_pnt: u16,
        edge: u16,
        edge_loop: u16,
        geometry: u16,
        extrusion_roof: u16,
        roof_helper: u16,
        stairs_type: u16,
        multistory_cell: u16,
        level_index: u16,
        logic_join: u16,
        railing: u16,
        run_type: u16,
        landing_type: u16,
        stairs: u16,
        run: u16,
        tread_info: u16,
        landing: u16,
        profile_symbol: u16,
        rail_type: u16,
        path_provider: u16,
        rail: u16,
        path3d: u16,
        mullion_symbol: u16,
        rect_profile: u16,
        mullion_ref: u16,
        panel_symbol: u16,
        cell_ref: u16,
        /// (superGeometry) [`walls`]: 0 in the other files.
        wall_profiled: u16,
        wall_helper: u16,
        v_profile: u16,
        quad_profile: u16,
        round_profile: u16,
        sweep_steps: u16,
        sweep_step: u16,
        wall_sweep: u16,
        edge_type: u16,
        slab_edge: u16,
        host_loop: u16,
        spiral_cell: u16,
        run_info: u16,
        riser_info: u16,
        custom_profile: u16,
        trim_nbr: u16,
    }

    /// A container of owned pointers.
    const POINTERS: u32 = 0x510e;
    /// A reference to a numbered object, and a container of them.
    const REFERENCE: u32 = 0x030e;
    const REFERENCES: u32 = 0x530e;

    fn schema(walls: bool, stairs_file: bool) -> (Vec<u8>, Tags) {
        let mut w = SchemaWriter::new();
        let identifier = w.class("Identifier", None, &[("m_id64", word(U64))]);
        let id = w.class("ElementId", None, &[("m_id", object(identifier))]);
        let eid = || object(id);
        let outline = w.class("Outline", None, &[("m_minmax", matrix(2, 3))]);
        let class_ref = w.class("ClassDefinitionRef", None, &[("m_ref", word(CLASS_TAG))]);
        let view_rules = w.class(
            "RejectedViewRules",
            None,
            &[("m_nVisibleViewFlags", word(U32))],
        );
        let parents = w.class("ElementParents", None, &[("m_deletion", container_of(id))]);
        let header = w.class(
            "ElementHeader",
            None,
            &[
                ("m_categroryId", eid()),
                ("m_familyId", eid()),
                ("m_ownerViewId", eid()),
                ("m_designOptionId", eid()),
                ("m_unplacedOwnerId", eid()),
                ("m_viewRules", object(view_rules)),
                ("m_abFlags4Bytes", word(U32)),
                ("m_classDef", object(class_ref)),
                ("m_pBBox", word(OWNED)),
                ("m_parents", word(OWNED)),
            ],
        );
        let param = w.class(
            "ParamValueDouble",
            None,
            &[("m_paramId", eid()), ("m_value", word(F64))],
        );
        let param_set = w.class(
            "ParamValueSetDouble",
            None,
            &[("m_paramSet", container_of(param))],
        );
        let element = w.class(
            "Element",
            None,
            &[
                ("m_pParamValueSetDouble", word(OWNED)),
                ("m_id", eid()),
                ("m_assocLevelId", eid()),
            ],
        );
        let envelope = w.class("Envelope", None, &[("m_corners", matrix(2, 2))]);
        let plane = w.class(
            "Plane",
            None,
            &[
                ("m_origin", array(F64, 3)),
                ("m_xVec", array(F64, 3)),
                ("m_yVec", array(F64, 3)),
                ("m_Envelope", object(envelope)),
            ],
        );
        let datum = w.class(
            "DatumPlane",
            Some(element),
            &[("m_text", word(TEXT)), ("m_pSurface", word(OWNED))],
        );
        let level = w.class("Level", Some(datum), &[("m_isBuildingStory", word(BOOL))]);
        let symbol_info = w.class("SymbolInfo", None, &[("m_name", word(TEXT))]);
        let symbol = w.class("Symbol", Some(element), &[("m_symbolInfo", word(OWNED))]);
        let layer = w.class(
            "CompoundStructureLayer",
            None,
            &[
                ("m_layerWidth", word(F64)),
                ("m_materialId", eid()),
                ("m_layerFunction", word(U32)),
            ],
        );
        let structure = w.class(
            "CompoundStructure",
            None,
            &[("m_layers", container_of(layer))],
        );
        let wall_type = w.class(
            "BasicWallType",
            Some(symbol),
            &[("m_pCompoundStructure", word(OWNED))],
        );
        let floor_type = w.class(
            "FloorAttributes",
            Some(symbol),
            &[("m_pCompoundStructure", word(OWNED))],
        );
        let material = w.class(
            "Material",
            None,
            &[
                ("m_name", word(TEXT)),
                ("m_transparency", word(U32)),
                ("m_color", word(U32)),
            ],
        );
        let material_elem = w.class(
            "MaterialElem",
            Some(element),
            &[("m_pMaterial", word(OWNED))],
        );
        let line = w.class(
            "GLine",
            None,
            &[
                ("m_origin", array(F64, 3)),
                ("m_dirVec", array(F64, 3)),
                ("m_endParams", array(F64, 2)),
            ],
        );
        let end_info = w.class(
            "EndInfo",
            None,
            &[("m_elemId", eid()), ("m_joinedEnd", word(U32))],
        );
        let join_info = w.class(
            "CDJoinInfo",
            None,
            &[
                ("m_info", container_of(end_info)),
                ("m_wallJoinType", word(U32)),
            ],
        );
        let pair = w.class(
            "IndexJoinPair",
            None,
            &[("m_JoinInfo", object(join_info)), ("m_index", word(U32))],
        );
        let driver = w.class(
            "VWallDriver",
            None,
            &[
                ("m_controlJoinsSet", container_of(pair)),
                ("m_pCrv", word(OWNED)),
            ],
        );
        let vwall = w.class(
            "VWall",
            Some(element),
            &[
                ("m_WallAttributesId", eid()),
                ("m_upToLevelId", eid()),
                ("m_pCurveDriver", word(OWNED)),
                ("m_geomSteps", word(OWNED)),
            ],
        );
        let wall = w.class("SWall", Some(vwall), &[]);
        let step_list = w.class(
            "GeomStepList",
            None,
            &[("m_bRepAdjustGList", word(POINTERS))],
        );
        let join_to_roof = w.class(
            "JoinToRoofGStep",
            None,
            &[("m_ids", container_of(id)), ("m_baseOrTop", word(U32))],
        );
        let roof_type = w.class(
            "RoofAttributes",
            Some(symbol),
            &[("m_pCompoundStructure", word(OWNED))],
        );
        let roof_base = w.class(
            "RoofBase",
            Some(element),
            &[
                ("m_roofAttributesId", eid()),
                ("m_pRefLayerFaces", word(POINTERS)),
            ],
        );
        let profile_roof = w.class(
            "ProfileRoof",
            Some(roof_base),
            &[("m_curveLoops", word(POINTERS))],
        );
        // (superGeometry) An extrusion roof: its open profile in its helper
        // cell's loop, its extents along the profile plane's normal.
        let extrusion_roof = w.class(
            "ExtrusionRoof",
            Some(roof_base),
            &[("m_cellList", word(OWNED)), ("m_extrusionDepth", array(F64, 2))],
        );
        let roof_helper = w.class(
            "RoofExtrusionHelper",
            None,
            &[("m_pCurveLoops", word(POINTERS))],
        );
        // (superGeometry: and its first loop, for a body's faces.)
        let face = w.class(
            "Face",
            None,
            &[("m_pSurf", word(OWNED)), ("m_pFirstLoop", word(OWNED))],
        );
        // (superGeometry) A B-rep body's pieces (mitcad#345, as the reader's
        // own tests write them): an edge's end points in its two faces'
        // (u, v), the edge, a face's loop and the body.
        let edge_pnt = w.class("EdgePnt", None, &[("uv", matrix(2, 2))]);
        let edge = w.class(
            "Edge",
            None,
            &[
                ("m_pFace", word(REFERENCES)),
                ("m_next", word(REFERENCES)),
                ("m_prev", word(REFERENCES)),
                ("m_firstAndLastEdgePnts", word(POINTERS)),
            ],
        );
        let edge_loop = w.class(
            "EdgeLoop",
            None,
            &[
                ("m_next", word(REFERENCE)),
                ("m_prev", word(REFERENCE)),
                ("m_nextLoop", word(OWNED)),
            ],
        );
        let geometry = w.class(
            "Geometry",
            None,
            &[("m_pFaces", word(POINTERS)), ("m_pEdges", word(POINTERS))],
        );
        let curve_loop = w.class("CurveLoop", None, &[("m_curves", word(POINTERS))]);
        let helper = w.class(
            "FloorExtrusionHelper",
            None,
            &[("m_pCurveLoops", word(POINTERS))],
        );
        let cells = w.class("CellList", None, &[("m_cells", word(POINTERS))]);
        let floor = w.class(
            "Floor",
            Some(element),
            &[
                ("m_floorAttributesId", eid()),
                ("m_top", word(F64)),
                ("m_bottom", word(F64)),
                ("m_cellList", word(OWNED)),
            ],
        );
        let grid = w.class(
            "Grid",
            Some(element),
            &[("m_text", word(TEXT)), ("m_pSurface", word(OWNED))],
        );
        let trf = w.class(
            "Trf",
            None,
            &[("m_3x3", matrix(3, 3)), ("m_or", array(F64, 3))],
        );
        let instance_info = w.class(
            "InstanceInfo",
            None,
            &[("m_Trf", object(trf)), ("m_symbolId", eid())],
        );
        let link = w.class(
            "RvtLinkInstance",
            Some(element),
            &[("m_name", word(TEXT)), ("m_pInstanceInfo", word(OWNED))],
        );
        let link_type = w.class("RvtLinkSymbol", Some(symbol), &[]);
        let mut instance_fields = vec![
            ("m_pInstanceInfo", word(OWNED)),
            ("m_masterSymbolId", eid()),
            ("m_hostId", eid()),
        ];
        // (superGeometry) [`stairs`]' own fields: the other files stay as they were.
        if stairs_file {
            instance_fields.push(("m_ownerElemId", eid()));
        }
        let instance = w.class("FamilyInstance", Some(element), &instance_fields);
        // An insert type: its cut loops and their direction (mitcad#345).
        let family_symbol = w.class(
            "FamilySymbol",
            Some(symbol),
            &[
                ("m_pCutLoops", word(POINTERS)),
                (
                    "m_cutDirs",
                    Type {
                        word: 0x500d,
                        count: None,
                        inner: Some(Box::new(array(F64, 3))),
                        class: None,
                    },
                ),
                // (superGeometry) Its void geometry.
                ("m_complexCutGeoms", word(POINTERS)),
            ],
        );
        let elem_rec = w.class(
            "ElemRec",
            None,
            &[("m_id", eid()), ("m_OwningElementId", eid())],
        );
        let elem_table = w.class(
            "ElemTable",
            None,
            &[
                ("m_elemArr", container_of(elem_rec)),
                ("m_bExpandAllOnLoad", word(BOOL)),
            ],
        );
        // (superGeometry) An arc, for the curved wall of `curved`.
        let arc = w.class(
            "GArc",
            None,
            &[
                ("m_center", array(F64, 3)),
                ("m_radius", word(F64)),
                ("m_xVec", array(F64, 3)),
                ("m_yVec", array(F64, 3)),
                ("m_endParams", array(F64, 2)),
            ],
        );
        // (superGeometry) Stairs (mitcad#333's fields): a stair and its type
        // naming its run and landing types, runs and landings.
        let stairs_type = w.class(
            "StairsType",
            Some(symbol),
            &[("m_runTypeId", eid()), ("m_landingTypeId", eid())],
        );
        let mut run_type_fields = vec![
                ("m_hasMonolithicSupport", word(BOOL)),
                ("m_structuralDepth", word(F64)),
                ("m_hasTread", word(BOOL)),
                ("m_treadThickness", word(F64)),
                ("m_hasRiser", word(BOOL)),
                ("m_riserThickness", word(F64)),
                ("m_nosingLength", word(F64)),
                ("m_riserTreadConnection", word(U32)),
        ];
        let mut landing_type_fields = vec![("m_hasMonolithicSupport", word(BOOL)), ("m_thickness", word(F64))];
        let mut stairs_fields = vec![("m_typeId", eid())];
        if stairs_file {
            run_type_fields.extend([("m_riserIsSlanted", word(BOOL)), ("m_nosingProfileTypeId", eid()), ("m_nosingPlacement", word(U32))]);
            landing_type_fields.push(("m_useSameTriserAsRun", word(BOOL)));
            stairs_fields.extend([("m_cellList", word(OWNED)), ("m_baseLevelId", eid())]);
        }
        let run_type = w.class("StairsRunType", Some(symbol), &run_type_fields);
        let landing_type = w.class("StairsLandingType", Some(symbol), &landing_type_fields);
        let stairs = w.class("StairsElement", Some(element), &stairs_fields);
        let tread_info = w.class("StairsTreadInfo", None, &[("m_actDepth", word(F64))]);
        // (A spiral run's cell, its layout - centre and radii - and its riser lines, mitcad#340/#385.)
        let spiral_cell = w.class("StairsSpiralRunCell", None, &[]);
        let run_info = w.class("StairsRunInfo", None, &[("m_origin", array(F64, 3)), ("m_bndBox", object(envelope))]);
        let riser_info = w.class("StairsRiserCurveInfo", None, &[("m_pRiserCurve", word(OWNED))]);
        let crv_info = w.class("StairsCompatibleCurveInfo", None, &[("m_orderedRisers", word(POINTERS))]);
        let run = w.class(
            "StairsRun",
            Some(element),
            &[
                ("m_stairsId", eid()),
                ("m_bottomElevation", word(F64)),
                ("m_topElevation", word(F64)),
                ("m_baseRiserIndex", word(U32)),
                ("m_topRiserIndex", word(U32)),
                ("m_stairsTreadInfoArr", word(POINTERS)),
                ("m_oStartRiser", word(OWNED)),
                ("m_oEndRiser", word(OWNED)),
                ("m_pSpiralCell", word(OWNED)),
                ("m_stairsRunInfoArr", word(POINTERS)),
                ("m_compatibleCrvInfo", object(crv_info)),
            ],
        );
        let mut landing_fields = vec![
            ("m_stairsId", eid()),
            ("m_baseElevation", word(F64)),
            ("m_oBoundary", word(OWNED)),
        ];
        let (mut multistory_cell, mut level_index, mut logic_join, mut railing) = (0, 0, 0, 0);
        if stairs_file {
            level_index = w.class("ElementIdPlusIndex", None, &[("m_elementId", eid()), ("m_index", word(U32))]);
            let level_set = w.class("LevelIdIndexPairSet", None, &[("m_data", word(POINTERS))]);
            multistory_cell = w.class("MultistoryStairsDataCell", None, &[("m_levelIdIndexPairSet", object(level_set))]);
            logic_join = w.class("StairsLogicJoin", None, &[("m_peerElementId", eid()), ("m_peerJoinEndType", word(U32))]);
            let join_info = w.class("StairsLogicJoinInfo", None, &[("m_logiciJoins", word(POINTERS))]);
            landing_fields.push(("m_logicJoinInfo", object(join_info)));
            railing = w.class("BaseRailing", Some(element), &[("m_stairsId", eid())]);
        }
        let landing = w.class("StairsLanding", Some(element), &landing_fields);
        // (superGeometry) Rails: a profile family's type with its profile, a
        // rail type naming it, a 3D path and the rail along it.
        let profile_symbol = w.class(
            "ProfileFamilySymbol",
            Some(family_symbol),
            &[("m_arrProfileLoops", word(POINTERS))],
        );
        let rail_type = w.class(
            "ContinuousRailType",
            Some(symbol),
            &[
                ("m_profileId", eid()),
                ("m_defaultContinuousRailJoinType", word(U32)),
                ("m_filletRadius", word(F64)),
            ],
        );
        let path_provider = w.class("RailPathProvider", None, &[("m_path3dId", eid())]);
        let mut rail_fields = vec![("m_typeId", eid()), ("m_oPathProvider", word(OWNED))];
        if stairs_file {
            rail_fields.extend([("m_railSystemId", eid()), ("m_supportIds", container_of(id))]);
        }
        let rail = w.class("ContinuousRail", Some(element), &rail_fields);
        let path3d = w.class("Path3d", Some(element), &[("m_curveLoops", word(POINTERS))]);
        // (superGeometry) Curtain parts' own symbols (mitcad#333's fields).
        let mullion_symbol = w.class(
            "SysMullionFamSym",
            Some(family_symbol),
            &[("m_sysProfile", word(OWNED)), ("m_pFamRef", word(OWNED)), ("m_profileId", eid())],
        );
        let rect_profile = w.class("SysRectMullionProfile", None, &[]);
        let custom_profile = w.class("SysCustomMullionProfile", None, &[]);
        let trim_nbr = w.class(
            "MullionTrimNeighbor",
            None,
            &[("m_trimPath", word(OWNED)), ("m_flags", word(U32)), ("m_nbrSymbolId", eid()), ("m_trimPathNorm", array(F64, 3))],
        );
        let mut mullion_fields = vec![
            ("m_pathNorm", array(F64, 3)),
            ("m_pCurve", word(OWNED)),
            ("m_flags", word(U32)),
            ("m_trimEnd0", word(OWNED)),
            ("m_trimEnd1", word(OWNED)),
        ];
        if walls {
            mullion_fields.push(("m_cornerAngles", array(F64, 2)));
        }
        let mullion_ref = w.class("MullionSymFamRef", None, &mullion_fields);
        let panel_symbol = w.class(
            "SysPanelFamSym",
            Some(family_symbol),
            &[
                ("m_thickness", word(F64)),
                ("m_offset", word(F64)),
                ("m_empty", word(BOOL)),
                ("m_pFamRef", word(OWNED)),
            ],
        );
        let cell_ref = w.class(
            "CurtainCellSymFamRef",
            None,
            &[("m_pCurveLoops", word(POINTERS)), ("m_pSurf", word(OWNED)), ("m_flipped", word(BOOL))],
        );
        // (superGeometry) Wall sweeps and slab edges (mitcad#333/#340's fields).
        let sweep_steps = w.class("GeomStepList", None, &[("m_nonBRepGList", word(POINTERS))]);
        let return_info = w.class("ReturnInfo", None, &[("m_angle", word(F64)), ("m_length", word(F64))]);
        let pull_back = w.class("PullBack", None, &[("m_end", word(U32)), ("m_returns", container_of(return_info))]);
        let pull_pair = w.class("PullBackPair", None, &[("first", word(U32)), ("second", object(pull_back))]);
        let mut sweep_step_fields = vec![
            ("m_hostId", eid()),
            ("m_curves", word(POINTERS)),
            ("m_side", word(U32)),
            ("m_pullBackParam0", container_of(pull_pair)),
            ("m_pullBackParam1", container_of(pull_pair)),
        ];
        if stairs_file {
            let tag_end = w.class("TagEnd", None, &[("m_end", word(U32))]);
            let end_info = w.class("EndInfo", None, &[("m_elemId", eid())]);
            let joined = w.class("JoinedSweepPair", None, &[("first", object(tag_end)), ("second", object(end_info))]);
            sweep_step_fields.push(("m_joinedSweeps", container_of(joined)));
        }
        let sweep_step = w.class("WallSweepCurveGStep", None, &sweep_step_fields);
        let sweep_info = w.class("WallSweepInfo", None, &[("m_profileId", eid()), ("m_flipped", word(BOOL))]);
        let wall_sweep = w.class(
            "WallSweep",
            Some(element),
            &[("m_geomSteps", word(OWNED)), ("m_wallSweepInfo", object(sweep_info))],
        );
        let edge_type = w.class("EdgeSlabAttr", Some(symbol), &[("m_profileId", eid())]);
        let sweep_host = w.class(
            "SweepHost",
            Some(element),
            &[("m_typeId", eid()), ("m_flipped", word(BOOL)), ("m_loops", word(POINTERS))],
        );
        let slab_edge = w.class("SlabEdge", Some(sweep_host), &[]);
        let host_loop = w.class(
            "SweepHostLoopData",
            None,
            &[("m_pathLoop", word(OWNED)), ("m_driveVec", array(F64, 3))],
        );
        // (superGeometry) A wall with an extrusion helper cell (an edited
        // profile): in [`walls`] only, the other files stay as they were.
        let (wall_profiled, wall_helper, v_profile, quad_profile, round_profile) = if walls {
            (
                w.class("SWallProfiled", Some(vwall), &[("m_cellList", word(OWNED))]),
                w.class("VWallExtrusionHelper", None, &[("m_pCurveLoops", word(POINTERS))]),
                w.class("SysVMullionProfile", None, &[]),
                w.class("SysQuadMullionProfile", None, &[]),
                w.class("SysCircularMullionProfile", None, &[]),
            )
        } else {
            (0, 0, 0, 0, 0)
        };
        let tags = Tags {
            multistory_cell,
            level_index,
            logic_join,
            railing,
            wall_profiled,
            wall_helper,
            v_profile,
            quad_profile,
            round_profile,
            sweep_steps,
            sweep_step,
            wall_sweep,
            edge_type,
            slab_edge,
            host_loop,
            spiral_cell,
            run_info,
            riser_info,
            custom_profile,
            trim_nbr,
            mullion_symbol,
            rect_profile,
            mullion_ref,
            panel_symbol,
            cell_ref,
            profile_symbol,
            rail_type,
            path_provider,
            rail,
            path3d,
            stairs_type,
            run_type,
            landing_type,
            stairs,
            run,
            tread_info,
            landing,
            outline,
            parents,
            header,
            level,
            plane,
            param_set,
            symbol_info,
            wall_type,
            floor_type,
            structure,
            material,
            material_elem,
            line,
            arc,
            driver,
            wall,
            curve_loop,
            helper,
            cells,
            floor,
            grid,
            instance_info,
            link,
            link_type,
            instance,
            elem_table,
            step_list,
            join_to_roof,
            roof_type,
            profile_roof,
            face,
            family_symbol,
            edge_pnt,
            edge,
            edge_loop,
            geometry,
            extrusion_roof,
            roof_helper,
        };
        (w.finish(), tags)
    }

    fn header(t: &Tags, category: i64, class: u16, bbox: Option<[f64; 6]>) -> Vec<u8> {
        let mut b = Bytes::new(8, t.header);
        b.id(category).id(-1).id(-1).id(-1).id(-1);
        b.u32(0xffff_ef7f).u32(0).u16(class);
        match bbox {
            Some(_) => b.pointer(t.outline),
            None => b.null(),
        };
        b.pointer(t.parents);
        if let Some(bbox) = bbox {
            b.f64s(&bbox);
        }
        b.u32(0);
        b.out
    }

    /// `Element`'s fields: a parameter set (written first after the
    /// record's fields) or none.
    fn element(b: &mut Bytes, t: &Tags, params: bool, id: i64, level: i64) {
        if params {
            b.pointer(t.param_set);
        } else {
            b.null();
        }
        b.id(id).id(level);
    }

    /// A type with a compound structure of one layer.
    fn layered_type(t: &Tags, class: u16, id: i64, name: &str, width: f64) -> Vec<u8> {
        let mut b = Bytes::new(8, class);
        element(&mut b, t, false, id, -1);
        b.pointer(t.symbol_info).pointer(t.structure);
        b.text(name);
        b.u32(1).f64s(&[width]).id(MATERIAL).u32(1);
        b.out
    }

    /// A wall from `start` to `end` (feet, at height 0), joined at its
    /// start with `corner` (elements and their ends, in order), its top
    /// attached to `roof` (mitcad#348: a `JoinToRoofGStep`).
    fn wall(
        t: &Tags,
        id: i64,
        start: [f64; 3],
        end: [f64; 3],
        corner: &[(i64, u32)],
        roof: Option<i64>,
    ) -> Vec<u8> {
        wall_attached(t, id, start, end, corner, roof.map(|r| (r, 1)))
    }

    /// (superGeometry) A wall as [`wall`], its start's joint of the kind
    /// given (`m_wallJoinType`: 0 butt, 1 mitre, 2 square off).
    fn wall_joined(t: &Tags, id: i64, start: [f64; 3], end: [f64; 3], corner: &[(i64, u32)], kind: u32) -> Vec<u8> {
        wall_full(t, id, start, end, corner, None, kind)
    }

    /// A wall as [`wall`], its top (`1`) or (superGeometry) its base (`0`)
    /// attached to an element.
    fn wall_attached(
        t: &Tags,
        id: i64,
        start: [f64; 3],
        end: [f64; 3],
        corner: &[(i64, u32)],
        attach: Option<(i64, u32)>,
    ) -> Vec<u8> {
        wall_full(t, id, start, end, corner, attach, 0)
    }

    fn wall_full(
        t: &Tags,
        id: i64,
        start: [f64; 3],
        end: [f64; 3],
        corner: &[(i64, u32)],
        attach: Option<(i64, u32)>,
        kind: u32,
    ) -> Vec<u8> {
        let roof = attach.map(|a| a.0);
        let mut b = Bytes::new(8, t.wall);
        element(&mut b, t, true, id, LEVEL_GROUND);
        b.id(WALL_TYPE).id(LEVEL_UPPER).pointer(t.driver);
        match roof {
            Some(_) => b.pointer(t.step_list),
            None => b.null(),
        };
        // The parameter set: the height.
        b.u32(1).id(-1_001_101).f64s(&[HEIGHT]);
        // The driver: its join at the start, then its curve.
        if corner.is_empty() {
            b.u32(0);
        } else {
            b.u32(1).u32(corner.len() as u32);
            for (e, joined) in corner {
                b.id(*e).u32(*joined);
            }
            b.u32(kind).u32(0);
        }
        b.pointer(t.line);
        // Its geometry steps: the attachment (written after the curve's).
        if roof.is_some() {
            b.u32(1).pointer(t.join_to_roof);
        }
        let d = [end[0] - start[0], end[1] - start[1], end[2] - start[2]];
        let l = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt();
        b.f64s(&start)
            .f64s(&[d[0] / l, d[1] / l, d[2] / l])
            .f64s(&[0.0, l]);
        if let Some((roof, top)) = attach {
            // `m_ids`, then `m_baseOrTop` (1: its top, 0: its base).
            b.u32(1).id(roof).u32(top);
        }
        b.out
    }

    /// (superGeometry) A stair type naming its run and landing types.
    fn stairs_type(t: &Tags, id: i64, name: &str, run: i64, landing: i64) -> Vec<u8> {
        let mut b = Bytes::new(8, t.stairs_type);
        element(&mut b, t, false, id, -1);
        b.pointer(t.symbol_info).id(run).id(landing);
        b.text(name);
        b.out
    }

    /// (superGeometry) A run type: monolithic with its structural depth, or
    /// its treads (thickness, nosing) and risers (thickness), the risers
    /// standing on the treads below (`on_tread`) or reaching down behind.
    fn run_type(t: &Tags, id: i64, name: &str, monolithic: Option<f64>, tread: Option<(f64, f64)>, riser: Option<f64>, on_tread: bool) -> Vec<u8> {
        let mut b = Bytes::new(8, t.run_type);
        element(&mut b, t, false, id, -1);
        b.pointer(t.symbol_info);
        b.flag(monolithic.is_some()).f64s(&[monolithic.unwrap_or(0.0)]);
        b.flag(tread.is_some()).f64s(&[tread.map_or(0.0, |x| x.0)]);
        b.flag(riser.is_some()).f64s(&[riser.unwrap_or(0.0)]);
        b.f64s(&[tread.map_or(0.0, |x| x.1)]).u32(u32::from(on_tread));
        b.text(name);
        b.out
    }

    /// (superGeometry) A landing type of a thickness.
    fn landing_type(t: &Tags, id: i64, name: &str, thickness: f64) -> Vec<u8> {
        let mut b = Bytes::new(8, t.landing_type);
        element(&mut b, t, false, id, -1);
        b.pointer(t.symbol_info).flag(true).f64s(&[thickness]);
        b.text(name);
        b.out
    }

    /// (superGeometry) A stair of a type, on the ground level.
    fn stairs(t: &Tags, id: i64, type_id: i64) -> Vec<u8> {
        let mut b = Bytes::new(8, t.stairs);
        element(&mut b, t, false, id, LEVEL_GROUND);
        b.id(type_id);
        b.out
    }

    /// (superGeometry) A stair run of a stair: from `bottom` to `top` in
    /// `risers`, its treads' depths, its start and end riser lines (plan).
    fn run(t: &Tags, id: i64, stair: i64, bottom: f64, top: f64, risers: u32, treads: &[f64], start: [[f64; 2]; 2], end: [[f64; 2]; 2]) -> Vec<u8> {
        let mut b = Bytes::new(8, t.run);
        element(&mut b, t, false, id, LEVEL_GROUND);
        b.id(stair).f64s(&[bottom, top]).u32(0).u32(risers);
        b.u32(treads.len() as u32);
        for _ in treads {
            b.pointer(t.tread_info);
        }
        b.pointer(t.line).pointer(t.line).null().u32(0).u32(0);
        for d in treads {
            b.f64s(&[*d]);
        }
        line_at(&mut b, start[0], start[1], bottom);
        line_at(&mut b, end[0], end[1], bottom);
        b.out
    }

    /// (superGeometry) A run of a stair given by its riser lines alone (a
    /// winder: not all parallel), each at its bottom.
    fn winder_run(t: &Tags, id: i64, stair: i64, bottom: f64, top: f64, lines: &[([f64; 2], [f64; 2])]) -> Vec<u8> {
        let mut b = Bytes::new(8, t.run);
        element(&mut b, t, false, id, LEVEL_GROUND);
        b.id(stair).f64s(&[bottom, top]).u32(0).u32(lines.len() as u32);
        b.u32(0);
        b.pointer(t.line).pointer(t.line).null().u32(0);
        b.u32(lines.len() as u32);
        for _ in lines {
            b.pointer(t.riser_info);
        }
        let (s, e) = (lines[0], lines[lines.len() - 1]);
        line_at(&mut b, s.0, s.1, bottom);
        line_at(&mut b, e.0, e.1, bottom);
        for _ in lines {
            b.pointer(t.line);
        }
        for l in lines {
            line_at(&mut b, l.0, l.1, bottom);
        }
        b.out
    }

    /// (superGeometry) A spiral run of a stair: its centre, inner and
    /// outer radii and its risers' angles (degrees; one line each, from
    /// the inner radius to the outer, at its bottom).
    fn spiral_run(t: &Tags, id: i64, stair: i64, bottom: f64, top: f64, center: [f64; 2], radii: [f64; 2], angles: &[f64]) -> Vec<u8> {
        let ray = |a: f64| {
            let (s, c) = a.to_radians().sin_cos();
            ([center[0] + radii[0] * c, center[1] + radii[0] * s], [center[0] + radii[1] * c, center[1] + radii[1] * s])
        };
        let mut b = Bytes::new(8, t.run);
        element(&mut b, t, false, id, LEVEL_GROUND);
        b.id(stair).f64s(&[bottom, top]).u32(0).u32(angles.len() as u32);
        b.u32(0);
        b.pointer(t.line).pointer(t.line).pointer(t.spiral_cell).u32(1).pointer(t.run_info);
        b.u32(angles.len() as u32);
        for _ in angles {
            b.pointer(t.riser_info);
        }
        let (s0, s1) = ray(angles[0]);
        let (e0, e1) = ray(*angles.last().unwrap());
        line_at(&mut b, s0, s1, bottom);
        line_at(&mut b, e0, e1, bottom);
        b.f64s(&[center[0], center[1], bottom]).f64s(&[radii[0], 0.0, radii[1], 0.0]);
        for _ in angles {
            b.pointer(t.line);
        }
        for a in angles {
            let (p, q) = ray(*a);
            line_at(&mut b, p, q, bottom);
        }
        b.out
    }

    /// (superGeometry) A landing of a stair: its boundary (plan) at its top.
    fn landing(t: &Tags, id: i64, stair: i64, top: f64, boundary: &[[f64; 2]]) -> Vec<u8> {
        let mut b = Bytes::new(8, t.landing);
        element(&mut b, t, false, id, LEVEL_GROUND);
        b.id(stair).f64s(&[top]).pointer(t.curve_loop);
        b.u32(boundary.len() as u32);
        for _ in boundary {
            b.pointer(t.line);
        }
        for i in 0..boundary.len() {
            line_at(&mut b, boundary[i], boundary[(i + 1) % boundary.len()], top);
        }
        b.out
    }

    /// (superGeometry) A profile family's type: its loops (each a polygon
    /// in its xy plane).
    fn profile_type(t: &Tags, id: i64, name: &str, loops: &[Vec<[f64; 2]>]) -> Vec<u8> {
        let mut b = Bytes::new(8, t.profile_symbol);
        element(&mut b, t, false, id, -1);
        b.pointer(t.symbol_info).u32(0).u32(0).u32(0);
        b.u32(loops.len() as u32);
        for _ in loops {
            b.pointer(t.curve_loop);
        }
        b.text(name);
        for l in loops {
            b.u32(l.len() as u32);
            for _ in l {
                b.pointer(t.line);
            }
        }
        for l in loops {
            for i in 0..l.len() {
                line(&mut b, l[i], l[(i + 1) % l.len()]);
            }
        }
        b.out
    }

    /// (superGeometry) A rail type naming its profile (mitred joins).
    fn rail_type(t: &Tags, id: i64, name: &str, profile: i64) -> Vec<u8> {
        rail_type_round(t, id, name, profile, 0.0)
    }

    /// (superGeometry) A rail type naming its profile, its corners rounded
    /// by a radius (0: mitred).
    fn rail_type_round(t: &Tags, id: i64, name: &str, profile: i64, radius: f64) -> Vec<u8> {
        let mut b = Bytes::new(8, t.rail_type);
        element(&mut b, t, false, id, -1);
        b.pointer(t.symbol_info).id(profile).u32(u32::from(radius > 0.0)).f64s(&[radius]);
        b.text(name);
        b.out
    }

    /// (superGeometry) A 3D path: one loop of lines through `points`.
    fn path3d(t: &Tags, id: i64, points: &[[f64; 3]]) -> Vec<u8> {
        let mut b = Bytes::new(8, t.path3d);
        element(&mut b, t, false, id, LEVEL_GROUND);
        b.u32(1).pointer(t.curve_loop);
        b.u32(points.len() as u32 - 1);
        for _ in 1..points.len() {
            b.pointer(t.line);
        }
        for i in 1..points.len() {
            line3(&mut b, points[i - 1], points[i]);
        }
        b.out
    }

    /// (superGeometry) A rail of a type along a 3D path.
    fn rail(t: &Tags, id: i64, type_id: i64, path: i64) -> Vec<u8> {
        let mut b = Bytes::new(8, t.rail);
        element(&mut b, t, false, id, LEVEL_GROUND);
        b.id(type_id).pointer(t.path_provider);
        b.id(path);
        b.out
    }

    /// (superGeometry) A mullion's own symbol: a rectangle profile, its
    /// widths, thickness and offset, its path and normal.
    fn mullion_symbol(t: &Tags, id: i64, name: &str, widths: [f64; 2], thickness: f64, offset: f64, path: ([f64; 3], [f64; 3]), normal: [f64; 3]) -> Vec<u8> {
        mullion_symbol_with(t, id, name, widths, thickness, offset, path, normal, None, None)
    }

    /// (superGeometry) A mullion's own symbol as [`mullion_symbol`], with a
    /// profile family's type for its profile (a custom profile) and its end
    /// trimmed to a neighbour: its end's number, the neighbour's path (in
    /// this symbol's coordinates), the trim's flags and the neighbour's
    /// symbol.
    #[allow(clippy::too_many_arguments)]
    fn mullion_symbol_with(
        t: &Tags,
        id: i64,
        name: &str,
        widths: [f64; 2],
        thickness: f64,
        offset: f64,
        path: ([f64; 3], [f64; 3]),
        normal: [f64; 3],
        profile: Option<i64>,
        trim: Option<(u8, ([f64; 3], [f64; 3]), u32, i64)>,
    ) -> Vec<u8> {
        let sizes = [(-1_007_300, widths[0]), (-1_007_301, widths[1]), (-1_007_304, thickness), (-1_007_351, offset)];
        let trims = match trim {
            Some((0, path, flags, nbr)) => [Some((path, flags, nbr)), None],
            Some((_, path, flags, nbr)) => [None, Some((path, flags, nbr))],
            None => [None, None],
        };
        let class = if profile.is_some() { t.custom_profile } else { t.rect_profile };
        mullion_symbol_of(t, id, name, class, &sizes, path, normal, 0, [0.0; 2], profile, trims)
    }

    /// (superGeometry) A mullion's own symbol: its profile's class and the
    /// type's sizes by parameter, its flags (4: at a border), corner angles
    /// and the trims of its two ends (the neighbour's path, the trim's flags
    /// and the neighbour's symbol).
    #[allow(clippy::too_many_arguments)]
    fn mullion_symbol_of(
        t: &Tags,
        id: i64,
        name: &str,
        class: u16,
        sizes: &[(i64, f64)],
        path: ([f64; 3], [f64; 3]),
        normal: [f64; 3],
        flags: u32,
        angles: [f64; 2],
        profile: Option<i64>,
        trims: [Option<(([f64; 3], [f64; 3]), u32, i64)>; 2],
    ) -> Vec<u8> {
        let mut b = Bytes::new(8, t.mullion_symbol);
        element(&mut b, t, true, id, -1);
        b.pointer(t.symbol_info).u32(0).u32(0).u32(0);
        b.pointer(class).pointer(t.mullion_ref);
        b.id(profile.unwrap_or(-1));
        b.u32(sizes.len() as u32);
        for (k, v) in sizes {
            b.id(*k).f64s(&[*v]);
        }
        b.text(name);
        b.f64s(&normal).pointer(t.line).u32(flags);
        for trim in &trims {
            match trim {
                Some(_) => b.pointer(t.trim_nbr),
                None => b.null(),
            };
        }
        // (In [`walls`] only.)
        if t.v_profile != 0 {
            b.f64s(&angles);
        }
        line3(&mut b, path.0, path.1);
        for (_, flags, nbr) in trims.iter().flatten() {
            b.pointer(t.curve_loop).u32(*flags).id(*nbr).f64s(&normal);
        }
        for _ in trims.iter().flatten() {
            b.u32(1).pointer(t.line);
        }
        for (path, ..) in trims.iter().flatten() {
            line3(&mut b, path.0, path.1);
        }
        b.out
    }

    /// (superGeometry) A panel's own symbol: its cell (a polygon) on a plane
    /// (origin, x, y), its thickness and offset.
    fn panel_symbol(t: &Tags, id: i64, name: &str, thickness: f64, offset: f64, plane: [[f64; 3]; 3], cell: &[[f64; 3]]) -> Vec<u8> {
        let mut b = Bytes::new(8, t.panel_symbol);
        element(&mut b, t, false, id, -1);
        b.pointer(t.symbol_info).u32(0).u32(0).u32(0);
        b.f64s(&[thickness, offset]).flag(false).pointer(t.cell_ref);
        b.text(name);
        b.u32(1).pointer(t.curve_loop).pointer(t.plane).flag(false);
        b.u32(cell.len() as u32);
        for _ in cell {
            b.pointer(t.line);
        }
        b.f64s(&plane[0]).f64s(&plane[1]).f64s(&plane[2]).f64s(&[0.0, 0.0, 10.0, 10.0]);
        for i in 0..cell.len() {
            line3(&mut b, cell[i], cell[(i + 1) % cell.len()]);
        }
        b.out
    }

    /// (superGeometry) A wall sweep along lines through `points`, on a side,
    /// its profile and flip, its wall named.
    fn wall_sweep(t: &Tags, id: i64, host: i64, points: &[[f64; 3]], side: u32, profile: i64, flipped: bool) -> Vec<u8> {
        wall_sweep_with(t, id, host, points, side, profile, flipped, [None, None])
    }

    /// (superGeometry) A wall sweep as [`wall_sweep`], with a return at its
    /// start and at its end (the angle it turns by and its length) - each
    /// a pull-back from the wall's end (`m_end` 0).
    #[allow(clippy::too_many_arguments)]
    fn wall_sweep_with(t: &Tags, id: i64, host: i64, points: &[[f64; 3]], side: u32, profile: i64, flipped: bool, returns: [Option<(f64, f64)>; 2]) -> Vec<u8> {
        let mut b = Bytes::new(8, t.wall_sweep);
        element(&mut b, t, false, id, LEVEL_GROUND);
        b.pointer(t.sweep_steps).id(profile).flag(flipped);
        b.u32(1).pointer(t.sweep_step);
        b.id(host).u32(points.len() as u32 - 1);
        for _ in 1..points.len() {
            b.pointer(t.line);
        }
        b.u32(side);
        for r in returns {
            match r {
                Some((angle, length)) => b.u32(1).u32(0).u32(0).u32(1).f64s(&[angle, length]),
                None => b.u32(0),
            };
        }
        for i in 1..points.len() {
            line3(&mut b, points[i - 1], points[i]);
        }
        b.out
    }

    /// (superGeometry) A slab edge type naming its profile.
    fn edge_type(t: &Tags, id: i64, name: &str, profile: i64) -> Vec<u8> {
        let mut b = Bytes::new(8, t.edge_type);
        element(&mut b, t, false, id, -1);
        b.pointer(t.symbol_info).id(profile);
        b.text(name);
        b.out
    }

    /// (superGeometry) A slab edge of a type along loops of lines through
    /// their points (a loop closed when its last point is its first), its
    /// offsets across and up.
    fn slab_edge(t: &Tags, id: i64, type_id: i64, loops: &[Vec<[f64; 3]>], offsets: [f64; 2]) -> Vec<u8> {
        let mut b = Bytes::new(8, t.slab_edge);
        element(&mut b, t, true, id, LEVEL_GROUND);
        b.id(type_id).flag(false).u32(loops.len() as u32);
        for _ in loops {
            b.pointer(t.host_loop);
        }
        b.u32(2).id(-1_012_825).f64s(&[offsets[0]]).id(-1_012_827).f64s(&[offsets[1]]);
        for _ in loops {
            b.pointer(t.curve_loop).f64s(&[0.0, 0.0, 1.0]);
        }
        for l in loops {
            b.u32(l.len() as u32 - 1);
            for _ in 1..l.len() {
                b.pointer(t.line);
            }
        }
        for l in loops {
            for i in 1..l.len() {
                line3(&mut b, l[i - 1], l[i]);
            }
        }
        b.out
    }

    /// A line record's fields from `a` to `b` (at height 0).
    fn line(b: &mut Bytes, a: [f64; 2], c: [f64; 2]) {
        line_at(b, a, c, 0.0);
    }

    /// A line record's fields from `a` to `b` at height `z`.
    fn line_at(b: &mut Bytes, a: [f64; 2], c: [f64; 2], z: f64) {
        let d = [c[0] - a[0], c[1] - a[1]];
        let l = d[0].hypot(d[1]);
        b.f64s(&[a[0], a[1], z, d[0] / l, d[1] / l, 0.0])
            .f64s(&[0.0, l]);
    }

    /// A line record's fields from `a` to `c`.
    fn line3(b: &mut Bytes, a: [f64; 3], c: [f64; 3]) {
        let d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        let l = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt();
        b.f64s(&a)
            .f64s(&[d[0] / l, d[1] / l, d[2] / l])
            .f64s(&[0.0, l]);
    }

    /// An insert type (mitcad#345): its cut loop, a `width` × `height`
    /// rectangle in its xz plane from its origin up (centred on it across),
    /// cutting along its y axis; or none.
    fn insert_type(t: &Tags, id: i64, name: &str, opening: Option<(f64, f64)>) -> Vec<u8> {
        insert_type_void(t, id, name, opening, None)
    }

    /// (superGeometry) An insert type as [`insert_type`], with void
    /// geometry besides: a box between two corners (its type's coordinates).
    fn insert_type_void(
        t: &Tags,
        id: i64,
        name: &str,
        opening: Option<(f64, f64)>,
        void: Option<([f64; 3], [f64; 3])>,
    ) -> Vec<u8> {
        let mut b = Bytes::new(8, t.family_symbol);
        element(&mut b, t, false, id, -1);
        b.pointer(t.symbol_info);
        match opening {
            Some(_) => {
                b.u32(1).pointer(t.curve_loop);
                b.u32(1).f64s(&[0.0, 1.0, 0.0]);
            }
            None => {
                b.u32(0).u32(0);
            }
        }
        match void {
            Some(_) => b.u32(1).pointer(t.geometry),
            None => b.u32(0),
        };
        // Its name, then its loop and the loop's lines.
        b.text(name);
        if let Some((w, h)) = opening {
            b.u32(4);
            for _ in 0..4 {
                b.pointer(t.line);
            }
            let c = [
                [-w / 2.0, 0.0, 0.0],
                [w / 2.0, 0.0, 0.0],
                [w / 2.0, 0.0, h],
                [-w / 2.0, 0.0, h],
            ];
            for i in 0..4 {
                line3(&mut b, c[i], c[(i + 1) % 4]);
            }
        }
        if let Some((lo, hi)) = void {
            void_box(&mut b, t, lo, hi);
        }
        b.out
    }

    /// (superGeometry) A box as a B-rep `Geometry`'s contents (its pointer
    /// written before): six planes, each its loop of four edges, counter-
    /// clockwise seen from outside; faces numbered 1 to 6, edges 11 on.
    fn void_box(b: &mut Bytes, t: &Tags, lo: [f64; 3], hi: [f64; 3]) {
        let corner = |k: usize| [if k & 1 == 0 { lo[0] } else { hi[0] }, if k & 2 == 0 { lo[1] } else { hi[1] }, if k & 4 == 0 { lo[2] } else { hi[2] }];
        // Each face's corners, counter-clockwise from outside.
        let faces: [[usize; 4]; 6] = [
            [0, 2, 3, 1], // z low
            [4, 5, 7, 6], // z high
            [0, 1, 5, 4], // y low
            [2, 6, 7, 3], // y high
            [0, 4, 6, 2], // x low
            [1, 3, 7, 5], // x high
        ];
        // The edges by their corners (lower first), each side's face and place in its loop.
        let mut edges: Vec<(usize, usize)> = Vec::new();
        let mut sides: Vec<Vec<(usize, usize)>> = Vec::new();
        let mut loops: Vec<Vec<usize>> = Vec::new();
        for (fi, f) in faces.iter().enumerate() {
            let mut l = Vec::new();
            for k in 0..4 {
                let (a, c) = (f[k].min(f[(k + 1) % 4]), f[k].max(f[(k + 1) % 4]));
                let e = edges.iter().position(|x| *x == (a, c)).unwrap_or_else(|| {
                    edges.push((a, c));
                    sides.push(Vec::new());
                    edges.len() - 1
                });
                sides[e].push((fi, k));
                l.push(e);
            }
            loops.push(l);
        }
        let face_no = |f: usize| 1 + f as u32;
        let edge_no = |e: usize| 11 + e as u32;
        let plane = |f: usize| {
            let c = faces[f].map(corner);
            let d = |a: [f64; 3], b: [f64; 3]| [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
            let unit = |v: [f64; 3]| {
                let l = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
                [v[0] / l, v[1] / l, v[2] / l]
            };
            (c[0], unit(d(c[0], c[1])), unit(d(c[0], c[3])))
        };
        let uv = |f: usize, p: [f64; 3]| {
            let (o, x, y) = plane(f);
            let q = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
            [q[0] * x[0] + q[1] * x[1] + q[2] * x[2], q[0] * y[0] + q[1] * y[1] + q[2] * y[2]]
        };
        b.u32(6);
        for f in 0..6 {
            b.u32(face_no(f)).u16(t.face);
        }
        b.u32(edges.len() as u32);
        for e in 0..edges.len() {
            b.u32(edge_no(e)).u16(t.edge);
        }
        for _ in 0..6 {
            b.pointer(t.plane).pointer(t.edge_loop);
        }
        for e in 0..edges.len() {
            let s = &sides[e];
            b.u32(2).u32(face_no(s[0].0)).u32(face_no(s[1].0));
            b.u32(2);
            for (f, k) in s {
                b.u32(edge_no(loops[*f][(k + 1) % 4]));
            }
            b.u32(2);
            for (f, k) in s {
                b.u32(edge_no(loops[*f][(k + 3) % 4]));
            }
            b.u32(2).pointer(t.edge_pnt).pointer(t.edge_pnt);
        }
        for f in 0..6 {
            let (o, x, y) = plane(f);
            b.f64s(&o).f64s(&x).f64s(&y).f64s(&[0.0, 0.0, 1.0, 1.0]);
            b.u32(edge_no(loops[f][0])).u32(edge_no(loops[f][3])).null();
        }
        for e in 0..edges.len() {
            for p in [corner(edges[e].0), corner(edges[e].1)] {
                let (a, c) = (uv(sides[e][0].0, p), uv(sides[e][1].0, p));
                b.f64s(&[a[0], a[1], c[0], c[1]]);
            }
        }
    }

    /// A family instance of `symbol` hosted by `host`, at a transform (the
    /// 3×3 matrix by rows, then the origin).
    fn insert(t: &Tags, id: i64, symbol: i64, host: i64, trf: [f64; 12]) -> Vec<u8> {
        let mut b = Bytes::new(8, t.instance);
        element(&mut b, t, false, id, LEVEL_GROUND);
        b.pointer(t.instance_info).id(symbol).id(host);
        b.f64s(&trf).id(symbol);
        b.out
    }

    /// The gable roof over the house (mitcad#348): a footprint roof
    /// (`ProfileRoof`) over [-1, 21] × [-1, 13] whose two slopes rise from
    /// the eaves at y = 0 and y = 12 (height [`HEIGHT`]) to the ridge at
    /// y = 6, the lower surface `HEIGHT + y / 2` and `HEIGHT + (12 - y) / 2`
    /// ([`ROOF_PITCH`]), the upper [`ROOF_THICKNESS`] above it.
    fn gable_roof(t: &Tags) -> Vec<u8> {
        let mut b = Bytes::new(8, t.profile_roof);
        element(&mut b, t, false, ROOF, LEVEL_UPPER);
        b.id(ROOF_TYPE);
        b.u32(4);
        for _ in 0..4 {
            b.pointer(t.face);
        }
        b.u32(1).pointer(t.curve_loop);
        // The faces' planes, then the footprint's lines.
        for _ in 0..4 {
            b.pointer(t.plane).null();
        }
        b.u32(4);
        for _ in 0..4 {
            b.pointer(t.line);
        }
        let s5 = 5f64.sqrt();
        for (eave, up) in [(0.0, 1.0), (12.0, -1.0)] {
            // The slope's lower face through the eave, up the slope, and
            // its upper face the roof's thickness along its normal.
            let y = [0.0, 2.0 * up / s5, 1.0 / s5];
            let n = [0.0, -up / s5, 2.0 / s5];
            for shift in [0.0, ROOF_THICKNESS] {
                b.f64s(&[0.0, eave + n[1] * shift, HEIGHT + n[2] * shift])
                    .f64s(&[1.0, 0.0, 0.0])
                    .f64s(&y)
                    .f64s(&[-1.0, 0.0, 22.0, 7.0]);
            }
        }
        let c = [[-1.0, -1.0], [21.0, -1.0], [21.0, 13.0], [-1.0, 13.0]];
        for i in 0..4 {
            line_at(&mut b, c[i], c[(i + 1) % 4], HEIGHT);
        }
        b.out
    }

    /// The building project (release 2024, ids of 8 bytes).
    pub fn project() -> Vec<u8> {
        write(false, false, false, false)
    }

    /// The building project with the house's gable roof and the wall
    /// attached to it (mitcad#348), its door and its window (mitcad#345).
    pub fn house() -> Vec<u8> {
        write(true, false, false, false)
    }

    /// (superGeometry) The house with a curved wall besides: half a circle of
    /// radius [`ARC_RADIUS`] round (10, 30) from (20, 30) to (0, 30), with a
    /// door of the house's type in it at its middle (10, 40), cutting along
    /// the radius there.
    pub fn curved() -> Vec<u8> {
        write(true, true, false, false)
    }

    /// (superGeometry) The building project with, besides (all walls 0.5 ft
    /// wide and 10 ft tall):
    /// - 200: a wall from (0, -40) to (10, -40) of an edited profile: a gable
    ///   (8 ft at its ends, 12 in the middle) with a 2 × 2 ft hole; its start
    ///   in a butt with 201, listed after it, from there to (0, -46);
    /// - 210, 211, 212: a T at (40, -40), in this order, a butt: to (30, -40),
    ///   to (50, -40) and to (40, -34);
    /// - 220, 221, 222: a mitre of three at (70, -40), 120° apart, 10 ft each;
    /// - 230, 231 (symbols 232, 233): two mullions meeting in a mitre at
    ///   (4, -60, 0): 4 ft along x, 3 ft up;
    /// - 234 (symbol 235): a mullion bent to a quarter of a circle of 2 ft
    ///   round (10, -60, 0), from +x up;
    /// - 236 (symbol 237): a mullion of two widths, 0.3 ft towards normal ×
    ///   path (down) and 0.1 the other way, 4 ft along x from (20, -60, 0);
    /// - 238 (239), 240 (241): corner mullions 6 ft up, one of two legs (5 in,
    ///   2.5 in thick, along x and y) at (30, -60), one 0.5 × 0.3 ft at (35, -60);
    /// - 242 (243), 244 (245), 246 (247): three border mullions, 0.2 ft wide
    ///   inwards, of a frame at x 40 to 44: the lower one stops at the right
    ///   one's inner side and meets the left one in a mitre;
    /// - 253 and 257 (paths 250, 256, profile 251, 0.2 × 0.1 ft, type 252): rails
    ///   with corners rounded by 0.5 ft: 253 from (50, -60, 3) along x to 54,
    ///   along y to -56, then rising 45° to (54, -53, 6); 257 from (60, -60, 0)
    ///   rising along x to (64, -60, 2) and on along y to (64, -56, 4);
    /// - round walls, each a quarter of a circle of 10 ft from +x to +y: 260
    ///   round (0, -90) in a butt with 261, listed first, from its start 10 ft
    ///   along x; 264 on 260's side at 45°, 10 ft straight out; 262 and 263 as
    ///   260 and 261 round (40, -90), in a mitre; 265 round (80, -90), listed
    ///   first, in a butt with 266, a quarter round (90, -80) from its start;
    /// - round mullions, their radius only in their boxes: 270 (271) 0.1 ft, 5.5 ft up from (70, -60 and
    ///   0.05 off it); 272 (273) 0.1 ft, 5 ft at 3 : 4 up from (75, -60); 274 (275) one whose box is no round
    ///   bar's; rails a quarter of 10 ft round (90, -60) - 276 (277), 0.2 high, 0.4 thick about 10.1 - and one
    ///   as it whose box says otherwise, 278 (279).
    pub fn walls() -> Vec<u8> {
        write(false, false, true, false)
    }

    /// (superGeometry) The building project with, besides, stairs:
    /// - 300: repeated on the upper level (10 ft up), its run type 302 of
    ///   treads (0.15 ft, nosing 0.1) and slanted risers (0.08) on them: run
    ///   304 from (0, -40) 3 ft wide (y to -37), 5 risers to 3 ft, 4 treads
    ///   of 0.9 along x; landing 305 of its run's treads, x 3.6 to 6.6, y -40
    ///   to -34; run 306 back from it (y -37 to -34) up to 6 ft; its railing
    ///   340 with rail 341 (0.2 × 0.1 ft, 4 ft along x at y -40.5, 3 up), a
    ///   support 345 of it and one it does not list, 346;
    /// - 310: monolithic, 0.5 ft deep, nosing 0.1: run 313 from (10, -40), as 304;
    /// - 320: a spiral run 323 round (20, -40), radii 1 and 4 ft, 7 risers to
    ///   4.2 ft in 180°, treads 0.15 thick with a nosing of 0.1, no risers;
    /// - 370: a run 373 from (40, -40) as 304, of treads alone, the profile
    ///   339 along their fronts and both sides (placement 3);
    /// - 330: a landing 335, x 27 to 30, its top at 1 ft, and a run 334 from it
    ///   along x up to 4 ft: 5 risers, 5 treads (the last at its top), upright
    ///   risers down behind the treads, its nosing profile 339 a 0.1 ft strip
    ///   with a bevel of 0.05.
    ///
    /// And three swept profiles (353: 0.3 ft across, 0.2 up from its origin):
    /// - 350 and 351: wall sweeps meeting at (44, -40, 3), 4 ft each, along x
    ///   and (its path the other way, its profile on the right) along y, their
    ///   profiles inside the corner, joined with each other;
    /// - 354 (type 355): a slab edge from (50, -40, 1) 4 ft along x whose box
    ///   lies to the right of its path.
    pub fn stairs_file() -> Vec<u8> {
        write(false, false, false, true)
    }

    /// (superGeometry) [`stairs_file`]'s run type: [`run_type`] with slanted
    /// risers and a nosing profile.
    fn run_type_with(t: &Tags, id: i64, monolithic: Option<f64>, tread: Option<f64>, riser: Option<f64>, on_tread: bool, slanted: bool, nosing_profile: i64, placement: u32) -> Vec<u8> {
        let mut b = Bytes::new(8, t.run_type);
        element(&mut b, t, false, id, -1);
        b.pointer(t.symbol_info);
        for size in [monolithic, tread, riser] {
            b.flag(size.is_some()).f64s(&[size.unwrap_or(0.0)]);
        }
        b.f64s(&[0.1]).u32(u32::from(on_tread)).flag(slanted).id(nosing_profile).u32(placement);
        b.text("Run");
        b.out
    }

    /// (superGeometry) [`stairs_file`]'s landing type: its run's treads.
    fn landing_type_of_run(t: &Tags, id: i64) -> Vec<u8> {
        let mut b = Bytes::new(8, t.landing_type);
        element(&mut b, t, false, id, -1);
        b.pointer(t.symbol_info).flag(false).f64s(&[0.0]).flag(true);
        b.text("Landing of its run");
        b.out
    }

    /// (superGeometry) [`stairs_file`]'s stair, repeated on `levels`.
    fn stairs_on(t: &Tags, id: i64, type_id: i64, levels: &[i64]) -> Vec<u8> {
        let mut b = Bytes::new(8, t.stairs);
        element(&mut b, t, false, id, LEVEL_GROUND);
        b.id(type_id);
        if levels.is_empty() {
            b.null().id(LEVEL_GROUND);
            return b.out;
        }
        b.pointer(t.cells).id(LEVEL_GROUND);
        b.u32(1).pointer(t.multistory_cell);
        b.u32(levels.len() as u32);
        for _ in levels {
            b.pointer(t.level_index);
        }
        for (i, l) in levels.iter().enumerate() {
            b.id(*l).u32(i as u32 + 1);
        }
        b.out
    }

    /// (superGeometry) [`stairs_file`]'s wall sweep: a line, one end of it
    /// joined to another sweep.
    fn wall_sweep_joined(t: &Tags, id: i64, from: [f64; 3], to: [f64; 3], side: u32, end: u32, other: i64) -> Vec<u8> {
        let mut b = Bytes::new(8, t.wall_sweep);
        element(&mut b, t, false, id, LEVEL_GROUND);
        b.pointer(t.sweep_steps).id(353).flag(false);
        b.u32(1).pointer(t.sweep_step);
        b.id(WALL_A).u32(1).pointer(t.line).u32(side).u32(0).u32(0);
        b.u32(1).u32(end).id(other);
        line3(&mut b, from, to);
        b.out
    }

    /// (superGeometry) [`stairs_file`]'s landing with the runs it joins.
    fn landing_with(t: &Tags, id: i64, stair: i64, top: f64, c: [f64; 4], joins: &[(i64, u32)]) -> Vec<u8> {
        let mut b = Bytes::new(8, t.landing);
        element(&mut b, t, false, id, LEVEL_GROUND);
        b.id(stair).f64s(&[top]).pointer(t.curve_loop);
        b.u32(joins.len() as u32);
        for _ in joins {
            b.pointer(t.logic_join);
        }
        b.u32(4);
        for _ in 0..4 {
            b.pointer(t.line);
        }
        for (run, end) in joins {
            b.id(*run).u32(*end);
        }
        let c = [[c[0], c[1]], [c[2], c[1]], [c[2], c[3]], [c[0], c[3]]];
        for i in 0..4 {
            line_at(&mut b, c[i], c[(i + 1) % 4], top);
        }
        b.out
    }

    /// (superGeometry) A wall along an arc round `center` of `radius`, from
    /// angle `a0` to `a1` (radians, counter-clockwise from +x), no joins.
    fn wall_arc(t: &Tags, id: i64, center: [f64; 3], radius: f64, a0: f64, a1: f64) -> Vec<u8> {
        wall_arc_joined(t, id, center, radius, a0, a1, &[], 0)
    }

    /// (superGeometry) [`wall_arc`], its start in a joint of `kind` with `corner`.
    #[allow(clippy::too_many_arguments)]
    fn wall_arc_joined(t: &Tags, id: i64, center: [f64; 3], radius: f64, a0: f64, a1: f64, corner: &[(i64, u32)], kind: u32) -> Vec<u8> {
        let mut b = Bytes::new(8, t.wall);
        element(&mut b, t, true, id, LEVEL_GROUND);
        b.id(WALL_TYPE).id(LEVEL_UPPER).pointer(t.driver);
        b.null();
        b.u32(1).id(-1_001_101).f64s(&[HEIGHT]);
        if corner.is_empty() {
            b.u32(0);
        } else {
            b.u32(1).u32(corner.len() as u32);
            for (e, joined) in corner {
                b.id(*e).u32(*joined);
            }
            b.u32(kind).u32(0);
        }
        b.pointer(t.arc);
        b.f64s(&center).f64s(&[radius]).f64s(&[1.0, 0.0, 0.0]).f64s(&[0.0, 1.0, 0.0]).f64s(&[a0, a1]);
        b.out
    }

    /// (superGeometry) [`walls`]' profiled wall.
    fn wall_with_profile(t: &Tags, id: i64, start: [f64; 3], end: [f64; 3], corner: &[(i64, u32)], loops: &[Vec<[f64; 3]>]) -> Vec<u8> {
        let mut b = Bytes::new(8, t.wall_profiled);
        element(&mut b, t, true, id, LEVEL_GROUND);
        b.id(WALL_TYPE).id(LEVEL_UPPER).pointer(t.driver).null().pointer(t.cells);
        b.u32(1).id(-1_001_101).f64s(&[HEIGHT]);
        b.u32(1).u32(corner.len() as u32);
        for (e, joined) in corner {
            b.id(*e).u32(*joined);
        }
        b.u32(0).u32(0).pointer(t.line);
        b.u32(1).pointer(t.wall_helper);
        line3(&mut b, start, end);
        b.u32(loops.len() as u32);
        for _ in loops {
            b.pointer(t.curve_loop);
        }
        for l in loops {
            b.u32(l.len() as u32);
            for _ in l {
                b.pointer(t.line);
            }
        }
        for l in loops {
            for i in 0..l.len() {
                line3(&mut b, l[i], l[(i + 1) % l.len()]);
            }
        }
        b.out
    }

    fn write(house: bool, curved: bool, walls: bool, stairs_file: bool) -> Vec<u8> {
        let (schema, t) = schema(walls, stairs_file);
        let level = |id, name: &str, z: f64| {
            let mut b = Bytes::new(8, t.level);
            element(&mut b, &t, false, id, -1);
            b.text(name).pointer(t.plane).flag(true);
            b.f64s(&[0.0, 0.0, z, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0])
                .f64s(&[0.0, 0.0, 100.0, 100.0]);
            b.out
        };
        let mut material = Bytes::new(8, t.material_elem);
        element(&mut material, &t, false, MATERIAL, -1);
        material
            .pointer(t.material)
            .text("Brick")
            .u32(0)
            .u32(0x0030_60c0);
        // The corner at (0, 0): wall A along x, listed first, runs on to
        // wall B's far face.
        let corner = [(WALL_A, 0), (WALL_B, 0)];
        let wall_a = wall(&t, WALL_A, [0.0, 0.0, 0.0], [20.0, 0.0, 0.0], &corner, None);
        let wall_b = wall(&t, WALL_B, [0.0, 0.0, 0.0], [0.0, 12.0, 0.0], &corner, None);
        // The floor: a 20 × 12 rectangle with a 2 × 2 hole, its top at 0.
        let mut floor = Bytes::new(8, t.floor);
        element(&mut floor, &t, false, FLOOR, LEVEL_GROUND);
        floor.id(FLOOR_TYPE).f64s(&[0.0, -0.5]).pointer(t.cells);
        floor.u32(1).pointer(t.helper);
        floor.u32(2).pointer(t.curve_loop).pointer(t.curve_loop);
        let rect = |x0: f64, y0: f64, w: f64, h: f64| {
            let c = [[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]];
            (0..4).map(|i| (c[i], c[(i + 1) % 4])).collect::<Vec<_>>()
        };
        for _ in 0..2 {
            floor.u32(4);
            for _ in 0..4 {
                floor.pointer(t.line);
            }
        }
        for (a, c) in rect(0.0, 0.0, 20.0, 12.0)
            .into_iter()
            .chain(rect(5.0, 5.0, 2.0, 2.0))
        {
            line(&mut floor, a, c);
        }
        let mut grid = Bytes::new(8, t.grid);
        element(&mut grid, &t, false, GRID, -1);
        grid.text("A").pointer(t.plane);
        grid.f64s(&[-5.0, -2.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0])
            .f64s(&[0.0, 0.0, 30.0, 20.0]);
        let mut link_type = Bytes::new(8, t.link_type);
        element(&mut link_type, &t, false, LINK_TYPE, -1);
        link_type.pointer(t.symbol_info).text(LINKED);
        let mut link = Bytes::new(8, t.link);
        element(&mut link, &t, false, LINK, -1);
        link.text("1").pointer(t.instance_info);
        link.f64s(&[1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0])
            .f64s(&[100.0, 0.0, 0.0])
            .id(LINK_TYPE);
        let mut chair = Bytes::new(8, t.instance);
        element(&mut chair, &t, false, CHAIR, LEVEL_GROUND);
        chair.pointer(t.instance_info).id(-1).id(-1);
        if stairs_file {
            chair.id(-1);
        }
        chair
            .f64s(&[1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0])
            .f64s(&[3.0, 3.0, 0.0])
            .id(-1);
        let floors = crate::categories::OST_FLOORS;
        let mut records = vec![
            (
                LEVEL_GROUND,
                header(&t, OST_LEVELS, t.level, None),
                level(LEVEL_GROUND, "Ground", 0.0),
            ),
            (
                LEVEL_UPPER,
                header(&t, OST_LEVELS, t.level, None),
                level(LEVEL_UPPER, "Upper", 10.0),
            ),
            (
                WALL_TYPE,
                header(&t, OST_WALLS, t.wall_type, None),
                layered_type(&t, t.wall_type, WALL_TYPE, "Brick 6", WIDTH),
            ),
            (
                FLOOR_TYPE,
                header(&t, floors, t.floor_type, None),
                layered_type(&t, t.floor_type, FLOOR_TYPE, "Slab 6", 0.5),
            ),
            (
                MATERIAL,
                header(&t, -2_000_700, t.material_elem, None),
                material.out,
            ),
            (
                WALL_A,
                header(
                    &t,
                    OST_WALLS,
                    t.wall,
                    Some([-0.25, -0.25, 0.0, 20.0, 0.25, 10.0]),
                ),
                wall_a,
            ),
            (
                WALL_B,
                header(
                    &t,
                    OST_WALLS,
                    t.wall,
                    Some([-0.25, 0.0, 0.0, 0.25, 12.0, 10.0]),
                ),
                wall_b,
            ),
            (
                FLOOR,
                header(&t, floors, t.floor, Some([0.0, 0.0, -0.5, 20.0, 12.0, 0.0])),
                floor.out,
            ),
            (GRID, header(&t, -2_000_220, t.grid, None), grid.out),
            (
                LINK_TYPE,
                header(&t, -2_001_352, t.link_type, None),
                link_type.out,
            ),
            (LINK, header(&t, -2_001_352, t.link, None), link.out),
            (
                CHAIR,
                header(
                    &t,
                    -2_000_080,
                    t.instance,
                    Some([2.0, 2.0, 0.0, 4.0, 4.0, 3.0]),
                ),
                chair.out,
            ),
        ];
        let mut declared = DECLARED.to_vec();
        if house {
            declared.extend(HOUSE);
            // The roof's box: its eaves' lower edge to its ridge's top.
            let ridge = HEIGHT + 6.0 * ROOF_PITCH + ROOF_THICKNESS * 5f64.sqrt() / 2.0;
            records.extend([
                (
                    ROOF_TYPE,
                    header(&t, crate::categories::OST_ROOFS, t.roof_type, None),
                    layered_type(&t, t.roof_type, ROOF_TYPE, "Roof 6", ROOF_THICKNESS),
                ),
                (
                    ROOF,
                    header(
                        &t,
                        crate::categories::OST_ROOFS,
                        t.profile_roof,
                        Some([-1.0, -1.0, HEIGHT - ROOF_PITCH, 21.0, 13.0, ridge]),
                    ),
                    gable_roof(&t),
                ),
                (
                    WALL_C,
                    header(
                        &t,
                        OST_WALLS,
                        t.wall,
                        Some([19.75, 0.0, 0.0, 20.25, 12.0, HEIGHT + 6.0 * ROOF_PITCH]),
                    ),
                    wall(
                        &t,
                        WALL_C,
                        [20.0, 0.0, 0.0],
                        [20.0, 12.0, 0.0],
                        &[],
                        Some(ROOF),
                    ),
                ),
            ]);
            // The door and the window (mitcad#345), each turned a quarter
            // about z: its type's x along its wall (y), its cut direction
            // across it.
            let doors = crate::categories::OST_DOORS;
            let windows = crate::categories::OST_WINDOWS;
            let turned =
                |x: f64, y: f64, z: f64| [0.0, -1.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, x, y, z];
            records.extend([
                (
                    DOOR_TYPE,
                    header(&t, doors, t.family_symbol, None),
                    insert_type(&t, DOOR_TYPE, "Door 3 x 7", Some((DOOR_WIDTH, DOOR_HEIGHT))),
                ),
                (
                    DOOR,
                    header(
                        &t,
                        doors,
                        t.instance,
                        Some([19.75, 1.5, 0.0, 20.25, 4.5, DOOR_HEIGHT]),
                    ),
                    insert(&t, DOOR, DOOR_TYPE, WALL_C, turned(20.0, 3.0, 0.0)),
                ),
                (
                    WINDOW_TYPE,
                    header(&t, windows, t.family_symbol, None),
                    insert_type(&t, WINDOW_TYPE, "Window without its cut", None),
                ),
                (
                    WINDOW,
                    header(
                        &t,
                        windows,
                        t.instance,
                        Some([-0.25, 5.0, 3.0, 0.25, 7.0, 6.0]),
                    ),
                    insert(&t, WINDOW, WINDOW_TYPE, WALL_B, turned(0.0, 6.0, 3.0)),
                ),
            ]);
        }
        if curved {
            declared.extend([WALL_D, DOOR_D, FLOOR_E, WALL_E, WALL_F, VOID_TYPE, WINDOW_F, NICHE_TYPE, NICHE_G, ROOF_X, WALL_G, WALL_H, WALL_I]);
            declared.extend([STAIR_TYPE, RUN_TYPE, LANDING_TYPE, STAIR, RUN_1, LANDING_1, RUN_2, STAIR_B_TYPE, RUN_B_TYPE, STAIR_B, RUN_B]);
            declared.extend([PATH_R, PROFILE_R, RAIL_TYPE, RAIL]);
            declared.extend([PANEL_SYM, PANEL, MULLION_V_SYM, MULLION_V, MULLION_H_SYM, MULLION_H, MULLION_C_SYM, MULLION_C, MULLION_T_SYM, MULLION_T]);
            declared.extend([PROFILE_W, SWEEP_W, PROFILE_E, EDGE_TYPE, EDGE, SWEEP_RET]);
            declared.extend([STAIR_S, RUN_S, STAIR_W, RUN_W]);
            records.extend([
                (STAIR_W, header(&t, -2_000_120, t.stairs, Some([180.0, 0.0, 0.0, 184.0, 3.0, 3.0])), stairs(&t, STAIR_W, STAIR_TYPE)),
                (
                    RUN_W,
                    header(&t, -2_000_919, t.run, Some([180.0, 0.0, 0.0, 184.0, 3.0, 3.0])),
                    winder_run(
                        &t,
                        RUN_W,
                        STAIR_W,
                        0.0,
                        3.0,
                        &[([180.0, 0.0], [180.0, 3.0]), ([181.0, 0.0], [181.0, 3.0]), ([182.0, 0.0], [181.5, 3.0]), ([183.0, 0.0], [182.0, 3.0]), ([184.0, 0.0], [182.5, 3.0])],
                    ),
                ),
            ]);
            records.extend([
                (STAIR_S, header(&t, -2_000_120, t.stairs, Some([166.0, -4.0, 0.0, 174.0, 4.0, 4.2])), stairs(&t, STAIR_S, STAIR_TYPE)),
                (
                    RUN_S,
                    header(&t, -2_000_919, t.run, Some([166.0, -4.0, 0.0, 174.0, 4.0, 4.2])),
                    spiral_run(&t, RUN_S, STAIR_S, 0.0, 4.2, [170.0, 0.0], [1.0, 4.0], &[0.0, 30.0, 60.0, 90.0, 120.0, 150.0, 180.0]),
                ),
            ]);
            let rect = |w: f64, h: f64| vec![vec![[0.0, 0.0], [w, 0.0], [w, h], [0.0, h]]];
            records.extend([
                (PROFILE_W, header(&t, -2_000_181, t.profile_symbol, None), profile_type(&t, PROFILE_W, "Cornice 3 x 2", &rect(0.3, 0.2))),
                (
                    SWEEP_W,
                    header(&t, -2_000_181, t.wall_sweep, Some([130.0, -0.3, 2.8, 136.3, 4.0, 3.0])),
                    wall_sweep(&t, SWEEP_W, SWEEP_HOST, &[[130.0, 0.0, 3.0], [136.0, 0.0, 3.0], [136.0, 4.0, 3.0]], 1, PROFILE_W, true),
                ),
                (
                    SWEEP_RET,
                    header(&t, -2_000_181, t.wall_sweep, Some([129.7, 9.5, 3.0, 134.3, 10.3, 3.2])),
                    wall_sweep_with(
                        &t,
                        SWEEP_RET,
                        SWEEP_HOST,
                        &[[130.0, 10.0, 3.0], [134.0, 10.0, 3.0]],
                        0,
                        PROFILE_W,
                        false,
                        [Some((std::f64::consts::FRAC_PI_2, 0.0)), Some((std::f64::consts::FRAC_PI_2, 0.5))],
                    ),
                ),
                (PROFILE_E, header(&t, -2_000_151, t.profile_symbol, None), profile_type(&t, PROFILE_E, "Fascia 6 x 12", &rect(0.5, 1.0))),
                (EDGE_TYPE, header(&t, -2_000_151, t.edge_type, None), edge_type(&t, EDGE_TYPE, "Fascia", PROFILE_E)),
                (
                    EDGE,
                    header(&t, -2_000_151, t.slab_edge, Some([140.0, 0.0, 0.0, 154.0, 4.0, 1.0])),
                    slab_edge(
                        &t,
                        EDGE,
                        EDGE_TYPE,
                        &[
                            vec![[140.0, 0.0, 1.0], [146.0, 0.0, 1.0]],
                            vec![[150.0, 0.0, 1.0], [154.0, 0.0, 1.0], [154.0, 4.0, 1.0], [150.0, 4.0, 1.0], [150.0, 0.0, 1.0]],
                        ],
                        [0.2, -1.0],
                    ),
                ),
            ]);
            let (panels, mullions) = (-2_000_170, -2_000_171);
            let at = |x: f64, y: f64, z: f64| [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, x, y, z];
            // (Its symbol's z along x, its x down, its y as it is.)
            let turned_x = [0.0, 0.0, 1.0, 0.0, 1.0, 0.0, -1.0, 0.0, 0.0, 120.0, 0.0, 6.0];
            let up = |h: f64| ([0.0, 0.0, 0.0], [0.0, 0.0, h]);
            records.extend([
                (
                    PANEL_SYM,
                    header(&t, panels, t.panel_symbol, None),
                    panel_symbol(&t, PANEL_SYM, "Glazed", 0.1, 0.0, [[0.0; 3], [1.0, 0.0, 0.0], [0.0, 0.0, 1.0]], &[[0.0, 0.0, 0.0], [4.0, 0.0, 0.0], [4.0, 0.0, 6.0], [0.0, 0.0, 6.0]]),
                ),
                (PANEL, header(&t, panels, t.instance, Some([120.0, -0.05, 0.0, 124.0, 0.05, 6.0])), insert(&t, PANEL, PANEL_SYM, -1, at(120.0, 0.0, 0.0))),
                (
                    MULLION_V_SYM,
                    header(&t, mullions, t.mullion_symbol, None),
                    mullion_symbol(&t, MULLION_V_SYM, "Rectangular 2.5 x 5", [0.1, 0.1], 0.4, 0.1, up(6.0), [0.0, 1.0, 0.0]),
                ),
                (MULLION_V, header(&t, mullions, t.instance, Some([123.9, -0.1, 0.0, 124.1, 0.3, 6.0])), insert(&t, MULLION_V, MULLION_V_SYM, -1, at(124.0, 0.0, 0.0))),
                (
                    MULLION_H_SYM,
                    header(&t, mullions, t.mullion_symbol, None),
                    mullion_symbol(&t, MULLION_H_SYM, "Rectangular 2.5 x 5", [0.1, 0.1], 0.4, 0.1, up(4.0), [0.0, 1.0, 0.0]),
                ),
                (MULLION_H, header(&t, mullions, t.instance, Some([120.0, -0.1, 5.9, 124.0, 0.3, 6.1])), insert(&t, MULLION_H, MULLION_H_SYM, -1, turned_x)),
                (
                    MULLION_C_SYM,
                    header(&t, mullions, t.mullion_symbol, None),
                    mullion_symbol_with(&t, MULLION_C_SYM, "Tube", [0.0, 0.0], 0.0, 0.0, up(6.0), [0.0, 1.0, 0.0], Some(PROFILE_R), None),
                ),
                (MULLION_C, header(&t, mullions, t.instance, Some([126.9, -0.075, 0.0, 127.1, 0.075, 6.0])), insert(&t, MULLION_C, MULLION_C_SYM, -1, at(127.0, 0.0, 0.0))),
                (
                    MULLION_T_SYM,
                    header(&t, mullions, t.mullion_symbol, None),
                    mullion_symbol_with(
                        &t,
                        MULLION_T_SYM,
                        "Rectangular 2.5 x 5",
                        [0.1, 0.1],
                        0.4,
                        0.1,
                        ([0.0, 0.0, 0.0], [4.0, 0.0, 0.0]),
                        [0.0, 1.0, 0.0],
                        None,
                        Some((1, ([4.0, 0.0, -3.0], [4.0, 0.0, 3.0]), 0, MULLION_V_SYM)),
                    ),
                ),
                (MULLION_T, header(&t, mullions, t.instance, Some([120.0, -0.1, 2.9, 124.0, 0.3, 3.1])), insert(&t, MULLION_T, MULLION_T_SYM, -1, at(120.0, 0.0, 3.0))),
            ]);
            let railing = -2_000_126;
            let tube = [
                vec![[-0.1, -0.075], [0.1, -0.075], [0.1, 0.075], [-0.1, 0.075]],
                vec![[-0.05, -0.025], [-0.05, 0.025], [0.05, 0.025], [0.05, -0.025]],
            ];
            let rail_path = [[90.0, -0.5, 3.625], [97.0, -0.5, 8.0], [101.5, -0.5, 8.0], [101.5, 8.0, 8.0]];
            records.extend([
                (PATH_R, header(&t, -1, t.path3d, None), path3d(&t, PATH_R, &rail_path)),
                (PROFILE_R, header(&t, railing, t.profile_symbol, None), profile_type(&t, PROFILE_R, "Tube 2 x 1.5", &tube)),
                (RAIL_TYPE, header(&t, railing, t.rail_type, None), rail_type(&t, RAIL_TYPE, "Tube Rail", PROFILE_R)),
                (RAIL, header(&t, railing, t.rail, Some([89.9, -0.6, 3.5, 101.6, 8.0, 8.1])), rail(&t, RAIL, RAIL_TYPE, PATH_R)),
            ]);
            let (st, runs, lands) = (-2_000_120, -2_000_919, -2_000_920);
            records.extend([
                (STAIR_TYPE, header(&t, st, t.stairs_type, None), stairs_type(&t, STAIR_TYPE, "Monolithic Stair", RUN_TYPE, LANDING_TYPE)),
                (RUN_TYPE, header(&t, runs, t.run_type, None), run_type(&t, RUN_TYPE, "Monolithic Run", Some(1.0), None, None, false)),
                (LANDING_TYPE, header(&t, lands, t.landing_type, None), landing_type(&t, LANDING_TYPE, "Landing 12", 1.0)),
                (STAIR, header(&t, st, t.stairs, Some([90.0, 0.0, 0.0, 101.0, 8.0, 10.0])), stairs(&t, STAIR, STAIR_TYPE)),
                (
                    RUN_1,
                    header(&t, runs, t.run, Some([90.0, 0.0, 0.0, 97.0, 4.0, 5.0])),
                    run(&t, RUN_1, STAIR, 0.0, 5.0, 8, &[1.0; 7], [[90.0, 0.0], [90.0, 4.0]], [[97.0, 0.0], [97.0, 4.0]]),
                ),
                (
                    LANDING_1,
                    header(&t, lands, t.landing, Some([97.0, 0.0, 4.0, 101.0, 8.0, 5.0])),
                    landing(&t, LANDING_1, STAIR, 5.0, &[[97.0, 0.0], [101.0, 0.0], [101.0, 8.0], [97.0, 8.0]]),
                ),
                (
                    RUN_2,
                    header(&t, runs, t.run, Some([90.0, 4.0, 5.0, 97.0, 8.0, 10.0])),
                    run(&t, RUN_2, STAIR, 5.0, 10.0, 8, &[1.0; 7], [[97.0, 8.0], [97.0, 4.0]], [[90.0, 8.0], [90.0, 4.0]]),
                ),
                (STAIR_B_TYPE, header(&t, st, t.stairs_type, None), stairs_type(&t, STAIR_B_TYPE, "Assembled Stair", RUN_B_TYPE, -1)),
                (RUN_B_TYPE, header(&t, runs, t.run_type, None), run_type(&t, RUN_B_TYPE, "Treads and Risers", None, Some((0.15, 0.1)), Some(0.08), false)),
                (STAIR_B, header(&t, st, t.stairs, Some([109.9, 0.0, 0.0, 113.68, 3.0, 3.0])), stairs(&t, STAIR_B, STAIR_B_TYPE)),
                (
                    RUN_B,
                    header(&t, runs, t.run, Some([109.9, 0.0, 0.0, 113.68, 3.0, 3.0])),
                    run(&t, RUN_B, STAIR_B, 0.0, 3.0, 5, &[0.9; 4], [[110.0, 0.0], [110.0, 3.0]], [[113.6, 0.0], [113.6, 3.0]]),
                ),
            ]);
            let (c60, s60) = (0.5, 3f64.sqrt() / 2.0);
            let mitre = [(WALL_G, 0), (WALL_H, 0)];
            records.extend([
                (
                    WALL_G,
                    header(&t, OST_WALLS, t.wall, Some([69.5, -0.25, 0.0, 80.0, 0.25, HEIGHT])),
                    wall_joined(&t, WALL_G, [70.0, 0.0, 0.0], [80.0, 0.0, 0.0], &mitre, 1),
                ),
                (
                    WALL_H,
                    header(&t, OST_WALLS, t.wall, Some([69.5, -0.25, 0.0, 70.0 + 10.0 * c60 + 0.25, 10.0 * s60, HEIGHT])),
                    wall_joined(&t, WALL_H, [70.0, 0.0, 0.0], [70.0 + 10.0 * c60, 10.0 * s60, 0.0], &mitre, 1),
                ),
                (
                    WALL_I,
                    header(&t, OST_WALLS, t.wall, Some([74.75, -6.0, 0.0, 75.25, 0.0, HEIGHT])),
                    wall_joined(&t, WALL_I, [75.0, 0.0, 0.0], [75.0, -6.0, 0.0], &[(WALL_I, 0), (WALL_G, 2)], 0),
                ),
            ]);
            let mut xr = Bytes::new(8, t.extrusion_roof);
            element(&mut xr, &t, false, ROOF_X, LEVEL_GROUND);
            xr.id(ROOF_TYPE).u32(0).pointer(t.cells).f64s(&[0.0, 8.0]);
            xr.u32(1).pointer(t.roof_helper);
            xr.u32(1).pointer(t.curve_loop);
            xr.u32(2).pointer(t.line).pointer(t.line);
            line3(&mut xr, [50.0, 0.0, 10.0], [55.0, 0.0, 12.5]);
            line3(&mut xr, [55.0, 0.0, 12.5], [60.0, 0.0, 10.0]);
            records.push((
                ROOF_X,
                header(&t, crate::categories::OST_ROOFS, t.extrusion_roof, Some([49.8, 0.0, 9.4, 60.2, 8.0, 12.5])),
                xr.out,
            ));
            // A straight wall along x at y = 10 from x 30 to 40, and a window in it whose type has no cut loops,
            // only void geometry: a box 3 ft wide, from 3 to 6 ft up, 2 ft through (the wall half a foot thick).
            records.extend([
                (
                    WALL_F,
                    header(&t, OST_WALLS, t.wall, Some([30.0, 9.75, 0.0, 40.0, 10.25, HEIGHT])),
                    wall(&t, WALL_F, [30.0, 10.0, 0.0], [40.0, 10.0, 0.0], &[], None),
                ),
                (
                    VOID_TYPE,
                    header(&t, crate::categories::OST_WINDOWS, t.family_symbol, None),
                    insert_type_void(&t, VOID_TYPE, "Window cut by its void", None, Some(([-1.5, -1.0, 3.0], [1.5, 1.0, 6.0]))),
                ),
                (
                    WINDOW_F,
                    header(&t, crate::categories::OST_WINDOWS, t.instance, Some([33.5, 9.75, 3.0, 36.5, 10.25, 6.0])),
                    insert(&t, WINDOW_F, VOID_TYPE, WALL_F, [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 35.0, 10.0, 0.0]),
                ),
                // And a niche whose void stops inside the wall (0.2 ft of its 0.5): not cut through, said.
                (
                    NICHE_TYPE,
                    header(&t, crate::categories::OST_WINDOWS, t.family_symbol, None),
                    insert_type_void(&t, NICHE_TYPE, "Niche", None, Some(([-0.5, -0.1, 1.0], [0.5, 0.1, 2.0]))),
                ),
                (
                    NICHE_G,
                    header(&t, crate::categories::OST_WINDOWS, t.instance, Some([37.5, 9.9, 1.0, 38.5, 10.1, 2.0])),
                    insert(&t, NICHE_G, NICHE_TYPE, WALL_F, [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 38.0, 10.0, 0.0]),
                ),
            ]);
            // A platform: 10 × 5 at (30, 0), its top at PLATFORM ft, half a foot thick; a wall along its middle from
            // the ground level, its base attached to the platform (so standing on it, up to its own top).
            let mut platform = Bytes::new(8, t.floor);
            element(&mut platform, &t, false, FLOOR_E, LEVEL_GROUND);
            platform.id(FLOOR_TYPE).f64s(&[PLATFORM, PLATFORM - 0.5]).pointer(t.cells);
            platform.u32(1).pointer(t.helper);
            platform.u32(1).pointer(t.curve_loop);
            platform.u32(4);
            for _ in 0..4 {
                platform.pointer(t.line);
            }
            let c = [[30.0, 0.0], [40.0, 0.0], [40.0, 5.0], [30.0, 5.0]];
            for i in 0..4 {
                line_at(&mut platform, c[i], c[(i + 1) % 4], PLATFORM);
            }
            records.extend([
                (
                    FLOOR_E,
                    header(&t, floors, t.floor, Some([30.0, 0.0, PLATFORM - 0.5, 40.0, 5.0, PLATFORM])),
                    platform.out,
                ),
                (
                    WALL_E,
                    header(&t, OST_WALLS, t.wall, Some([30.0, 2.25, PLATFORM, 40.0, 2.75, HEIGHT])),
                    wall_attached(&t, WALL_E, [30.0, 2.5, 0.0], [40.0, 2.5, 0.0], &[], Some((FLOOR_E, 0))),
                ),
            ]);
            let doors = crate::categories::OST_DOORS;
            let r = ARC_RADIUS;
            records.extend([
                (
                    WALL_D,
                    header(
                        &t,
                        OST_WALLS,
                        t.wall,
                        Some([10.0 - r - 0.25, 30.0, 0.0, 10.0 + r + 0.25, 30.0 + r + 0.25, HEIGHT]),
                    ),
                    wall_arc(&t, WALL_D, [10.0, 30.0, 0.0], r, 0.0, std::f64::consts::PI),
                ),
                (
                    DOOR_D,
                    header(
                        &t,
                        doors,
                        t.instance,
                        Some([8.5, 30.0 + r - 0.25, 0.0, 11.5, 30.0 + r + 0.25, DOOR_HEIGHT]),
                    ),
                    // Its type's x along the wall there (x), its cut along y (the radius).
                    insert(&t, DOOR_D, DOOR_TYPE, WALL_D, [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 10.0, 30.0 + r, 0.0]),
                ),
            ]);
        }
        if walls {
            declared.extend([200, 201, 210, 211, 212, 220, 221, 222, 230, 231, 232, 233, 234, 235]);
            declared.extend(236..248);
            declared.extend([250, 251, 252, 253, 256, 257]);
            let wall_box = |a: [f64; 2], c: [f64; 2], top: f64| Some([a[0].min(c[0]) - 0.25, a[1].min(c[1]) - 0.25, 0.0, a[0].max(c[0]) + 0.25, a[1].max(c[1]) + 0.25, top]);
            let gable = vec![[0.0, -40.0, 0.0], [10.0, -40.0, 0.0], [10.0, -40.0, 8.0], [5.0, -40.0, 12.0], [0.0, -40.0, 8.0]];
            let hole = vec![[2.0, -40.0, 3.0], [2.0, -40.0, 5.0], [4.0, -40.0, 5.0], [4.0, -40.0, 3.0]];
            let corner = [(200, 0), (201, 0)];
            records.push((
                200,
                header(&t, OST_WALLS, t.wall_profiled, wall_box([0.0, -40.0], [10.0, -40.0], 12.0)),
                wall_with_profile(&t, 200, [0.0, -40.0, 0.0], [10.0, -40.0, 0.0], &corner, &[gable, hole]),
            ));
            let (c60, s60) = (0.5, 3f64.sqrt() / 2.0);
            let (tee, wye) = ([(210, 0), (211, 0), (212, 0)], [(220, 0), (221, 0), (222, 0)]);
            for (id, a, c, joined, kind) in [
                (201, [0.0, -40.0], [0.0, -46.0], &corner[..], 0),
                (210, [40.0, -40.0], [30.0, -40.0], &tee[..], 0),
                (211, [40.0, -40.0], [50.0, -40.0], &tee[..], 0),
                (212, [40.0, -40.0], [40.0, -34.0], &tee[..], 0),
                (220, [70.0, -40.0], [80.0, -40.0], &wye[..], 1),
                (221, [70.0, -40.0], [70.0 - 10.0 * c60, -40.0 + 10.0 * s60], &wye[..], 1),
                (222, [70.0, -40.0], [70.0 - 10.0 * c60, -40.0 - 10.0 * s60], &wye[..], 1),
            ] {
                records.push((
                    id,
                    header(&t, OST_WALLS, t.wall, wall_box(a, c, HEIGHT)),
                    wall_joined(&t, id, [a[0], a[1], 0.0], [c[0], c[1], 0.0], joined, kind),
                ));
            }
            declared.extend(260..267);
            declared.extend(270..280);
            let quarter = std::f64::consts::FRAC_PI_2;
            let (butt, side, mitre, two) = ([(261, 0), (260, 0)], [(264, 0), (260, 2)], [(262, 0), (263, 0)], [(265, 0), (266, 0)]);
            for (id, c, a0, joined, kind) in [(260, [0.0, -90.0], 0.0, &butt, 0), (262, [40.0, -90.0], 0.0, &mitre, 1), (265, [80.0, -90.0], 0.0, &two, 0), (266, [90.0, -80.0], -quarter, &two, 0)] {
                records.push((
                    id,
                    header(&t, OST_WALLS, t.wall, wall_box([c[0] - 10.0, c[1] - 10.0], [c[0] + 10.0, c[1] + 10.0], HEIGHT)),
                    wall_arc_joined(&t, id, [c[0], c[1], 0.0], 10.0, a0, a0 + quarter, joined, kind),
                ));
            }
            let h = 0.5f64.sqrt();
            for (id, a, c, joined, kind) in [
                (261, [10.0, -90.0], [20.0, -90.0], &butt, 0),
                (263, [50.0, -90.0], [60.0, -90.0], &mitre, 1),
                (264, [10.0 * h, -90.0 + 10.0 * h], [20.0 * h, -90.0 + 20.0 * h], &side, 0),
            ] {
                records.push((
                    id,
                    header(&t, OST_WALLS, t.wall, wall_box(a, c, HEIGHT)),
                    wall_joined(&t, id, [a[0], a[1], 0.0], [c[0], c[1], 0.0], joined, kind),
                ));
            }
            let mullions = -2_000_171;
            let at = |x: f64| [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, x, -60.0, 0.0];
            let (o, y) = ([0.0; 3], [0.0, 1.0, 0.0]);
            let mitred = |id: i64, path: ([f64; 3], [f64; 3]), end: u8, other: ([f64; 3], [f64; 3]), nbr: i64| {
                mullion_symbol_with(&t, id, "Rectangular 2.5 x 5", [0.1, 0.1], 0.4, 0.1, path, y, None, Some((end, other, 2, nbr)))
            };
            let mut bent = Bytes::new(8, t.mullion_symbol);
            element(&mut bent, &t, true, 235, -1);
            bent.pointer(t.symbol_info).u32(0).u32(0).u32(0);
            bent.pointer(t.rect_profile).pointer(t.mullion_ref).id(-1).u32(4);
            for (k, v) in [(-1_007_300, 0.1), (-1_007_301, 0.1), (-1_007_304, 0.4), (-1_007_351, 0.1)] {
                bent.id(k).f64s(&[v]);
            }
            bent.text("Rectangular 2.5 x 5").f64s(&y).pointer(t.arc).u32(0).null().null().f64s(&[0.0; 2]);
            bent.f64s(&o).f64s(&[2.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, std::f64::consts::FRAC_PI_2]);
            let rect = [(-1_007_300, 0.1), (-1_007_301, 0.1), (-1_007_304, 0.4), (-1_007_351, 0.0)];
            let uneven = [(-1_007_300, 0.3), (-1_007_301, 0.1), (-1_007_304, 0.4), (-1_007_351, 0.0)];
            let legs = [(-1_007_354, 5.0 / 12.0), (-1_007_355, 5.0 / 12.0), (-1_007_304, 2.5 / 12.0), (-1_007_351, 0.0)];
            let depths = [(-1_007_357, 0.5), (-1_007_358, 0.3)];
            let none_known: [(i64, f64); 0] = [];
            let up6 = (o, [0.0, 0.0, 6.0]);
            let (low, right, left) = (([4.0, 0.0, 0.0], o), ([4.0, 0.0, 3.0], [4.0, 0.0, 0.0]), (o, [0.0, 0.0, 3.0]));
            let none = [None, None];
            let quarter = std::f64::consts::FRAC_PI_2;
            for (id, class, sizes, path, flags, angles, trims, x, bbox) in [
                (237, t.rect_profile, &uneven[..], (o, [4.0, 0.0, 0.0]), 0, [0.0; 2], none, 20.0, [0.0, -0.2, -0.3, 4.0, 0.2, 0.1]),
                (239, t.v_profile, &legs[..], up6, 0, [0.0, quarter], none, 30.0, [-0.32, -0.32, 0.0, 0.21, 0.21, 6.0]),
                (241, t.quad_profile, &depths[..], up6, 0, [0.0; 2], none, 35.0, [-0.25, -0.15, 0.0, 0.25, 0.15, 6.0]),
                (243, t.rect_profile, &rect[..], low, 4, [0.0; 2], [Some((right, 1, 245)), Some((left, 3, 247))], 40.0, [0.0, -0.2, 0.0, 3.8, 0.2, 0.2]),
                (245, t.rect_profile, &rect[..], right, 4, [0.0; 2], none, 40.0, [3.8, -0.2, 0.0, 4.0, 0.2, 3.0]),
                (247, t.rect_profile, &rect[..], left, 4, [0.0; 2], [Some((low, 3, 243)), None], 40.0, [0.0, -0.2, 0.0, 0.2, 0.2, 3.0]),
                (271, t.round_profile, &none_known[..], up6, 0, [0.0; 2], none, 70.0, [-0.1, -0.05, 0.0, 0.1, 0.15, 5.5]),
                (273, t.round_profile, &none_known[..], (o, [3.0, 0.0, 4.0]), 0, [0.0; 2], none, 75.0, [-0.08, -0.1, -0.06, 3.08, 0.1, 4.06]),
                (275, t.round_profile, &none_known[..], up6, 0, [0.0; 2], none, 80.0, [-0.1, -0.2, 0.0, 0.1, 0.2, 6.0]),
            ] {
                records.push((id, header(&t, mullions, t.mullion_symbol, None), mullion_symbol_of(&t, id, "Mullion", class, sizes, path, y, flags, angles, None, trims)));
                let b = [bbox[0] + x, bbox[1] - 60.0, bbox[2], bbox[3] + x, bbox[4] - 60.0, bbox[5]];
                records.push((id - 1, header(&t, mullions, t.instance, Some(b)), insert(&t, id - 1, id, -1, at(x))));
            }
            // Rails of a round curtain wall: a quarter of 10 ft round (90 or 110, -60), flat, thick along the radius.
            for (id, x, bbox) in [(276, 90.0, [0.0, 0.0, -0.1, 10.3, 10.3, 0.1]), (278, 110.0, [0.0, 0.0, -0.1, 10.5, 10.5, 0.1])] {
                let mut b = Bytes::new(8, t.mullion_symbol);
                element(&mut b, &t, true, id + 1, -1);
                b.pointer(t.symbol_info).u32(0).u32(0).u32(0);
                b.pointer(t.rect_profile).pointer(t.mullion_ref).id(-1).u32(4);
                for (k, v) in [(-1_007_300, 0.1), (-1_007_301, 0.1), (-1_007_304, 0.4), (-1_007_351, 0.1)] {
                    b.id(k).f64s(&[v]);
                }
                b.text("Rectangular 2.5 x 5").f64s(&[1.0, 0.0, 0.0]).pointer(t.arc).u32(0).null().null().f64s(&[0.0; 2]);
                b.f64s(&o).f64s(&[10.0, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, std::f64::consts::FRAC_PI_2]);
                records.push((id + 1, header(&t, mullions, t.mullion_symbol, None), b.out));
                records.push((id, header(&t, mullions, t.instance, Some([bbox[0] + x, bbox[1] - 60.0, bbox[2], bbox[3] + x, bbox[4] - 60.0, bbox[5]])), insert(&t, id, id + 1, -1, at(x))));
            }
            let railing = -2_000_126;
            let flat = [vec![[-0.1, -0.05], [0.1, -0.05], [0.1, 0.05], [-0.1, 0.05]]];
            records.extend([
                (250, header(&t, -1, t.path3d, None), path3d(&t, 250, &[[50.0, -60.0, 3.0], [54.0, -60.0, 3.0], [54.0, -56.0, 3.0], [54.0, -53.0, 6.0]])),
                (256, header(&t, -1, t.path3d, None), path3d(&t, 256, &[[60.0, -60.0, 0.0], [64.0, -60.0, 2.0], [64.0, -56.0, 4.0]])),
                (251, header(&t, railing, t.profile_symbol, None), profile_type(&t, 251, "Flat 2 x 1", &flat)),
                (252, header(&t, railing, t.rail_type, None), rail_type_round(&t, 252, "Flat Rail", 251, 0.5)),
                (253, header(&t, railing, t.rail, Some([50.0, -60.1, 2.95, 54.1, -53.0, 6.08])), rail(&t, 253, 252, 250)),
                (257, header(&t, railing, t.rail, Some([60.0, -60.1, -0.06, 64.1, -56.0, 4.06])), rail(&t, 257, 252, 256)),
            ]);
            records.extend([
                (232, header(&t, mullions, t.mullion_symbol, None), mitred(232, (o, [4.0, 0.0, 0.0]), 1, ([4.0, 0.0, 0.0], [4.0, 0.0, 3.0]), 233)),
                (233, header(&t, mullions, t.mullion_symbol, None), mitred(233, (o, [0.0, 0.0, 3.0]), 0, ([-4.0, 0.0, 0.0], o), 232)),
                (235, header(&t, mullions, t.mullion_symbol, None), bent.out),
                (230, header(&t, mullions, t.instance, Some([0.0, -60.1, -0.1, 4.1, -59.7, 0.1])), insert(&t, 230, 232, -1, at(0.0))),
                (231, header(&t, mullions, t.instance, Some([3.9, -60.1, -0.1, 4.1, -59.7, 3.0])), insert(&t, 231, 233, -1, at(4.0))),
                (234, header(&t, mullions, t.instance, Some([10.0, -60.1, 0.0, 12.1, -59.7, 2.1])), insert(&t, 234, 235, -1, at(10.0))),
            ]);
        }
        if stairs_file {
            declared.extend(300..307);
            declared.extend([310, 311, 312, 313, 320, 321, 322, 323, 330, 331, 332, 333, 334, 335, 339, 370, 371, 372, 373]);
            declared.extend(340..348);
            declared.extend([350, 351, 353, 354, 355]);
            let cornice = [vec![[0.0, 0.0], [0.3, 0.0], [0.3, 0.2], [0.0, 0.2]]];
            let (st, runs, lands, railing, supports) = (-2_000_120, -2_000_919, -2_000_920, -2_000_126, -2_000_948);
            let run_at = |id: i64, stair: i64, z: f64, treads: usize, x0: f64, x1: f64, y0: f64, y1: f64| {
                run(&t, id, stair, z, z + 3.0, 5, &vec![0.9; treads], [[x0, y0], [x0, y1]], [[x1, y0], [x1, y1]])
            };
            let rays: Vec<f64> = (0..7).map(|k| 30.0 * f64::from(k)).collect();
            let bevel = [vec![[0.05, 0.0], [0.0, -0.05], [0.0, -0.15], [0.1, -0.15], [0.1, 0.0]]];
            let flat = [vec![[-0.1, -0.05], [0.1, -0.05], [0.1, 0.05], [-0.1, 0.05]]];
            let support = |id: i64, x: f64| {
                let mut b = Bytes::new(8, t.instance);
                element(&mut b, &t, false, id, LEVEL_GROUND);
                b.pointer(t.instance_info).id(347).id(-1).id(341);
                b.f64s(&[1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, x, -40.5, 2.0]).id(347);
                b.out
            };
            let mut the_railing = Bytes::new(8, t.railing);
            element(&mut the_railing, &t, false, 340, LEVEL_GROUND);
            the_railing.id(300);
            let mut the_rail = Bytes::new(8, t.rail);
            element(&mut the_rail, &t, false, 341, LEVEL_GROUND);
            the_rail.id(343).pointer(t.path_provider).id(340).u32(1).id(345);
            the_rail.id(342);
            records.extend([
                (300, header(&t, st, t.stairs, Some([0.0, -40.0, 0.0, 6.6, -34.0, 6.0])), stairs_on(&t, 300, 301, &[LEVEL_UPPER])),
                (301, header(&t, st, t.stairs_type, None), stairs_type(&t, 301, "Slanted", 302, 303)),
                (302, header(&t, runs, t.run_type, None), run_type_with(&t, 302, None, Some(0.15), Some(0.08), true, true, -1, 0)),
                (303, header(&t, lands, t.landing_type, None), landing_type_of_run(&t, 303)),
                (304, header(&t, runs, t.run, Some([0.0, -40.0, 0.0, 3.8, -37.0, 3.0])), run_at(304, 300, 0.0, 4, 0.0, 3.6, -40.0, -37.0)),
                (305, header(&t, lands, t.landing, Some([3.4, -40.0, 2.85, 6.6, -34.0, 3.0])), landing_with(&t, 305, 300, 3.0, [3.6, -40.0, 6.6, -34.0], &[(304, 2), (306, 1)])),
                (306, header(&t, runs, t.run, Some([-0.2, -37.0, 3.0, 3.6, -34.0, 6.0])), run_at(306, 300, 3.0, 4, 3.6, 0.0, -37.0, -34.0)),
                (310, header(&t, st, t.stairs, Some([10.0, -40.0, 0.0, 13.7, -37.0, 3.0])), stairs_on(&t, 310, 311, &[])),
                (311, header(&t, st, t.stairs_type, None), stairs_type(&t, 311, "Monolithic", 312, -1)),
                (312, header(&t, runs, t.run_type, None), run_type_with(&t, 312, Some(0.5), None, None, false, true, -1, 0)),
                (313, header(&t, runs, t.run, Some([10.0, -40.0, 0.0, 13.7, -37.0, 3.0])), run_at(313, 310, 0.0, 4, 10.0, 13.6, -40.0, -37.0)),
                (320, header(&t, st, t.stairs, Some([16.0, -40.1, 0.0, 24.0, -36.0, 4.2])), stairs_on(&t, 320, 321, &[])),
                (321, header(&t, st, t.stairs_type, None), stairs_type(&t, 321, "Spiral", 322, -1)),
                (322, header(&t, runs, t.run_type, None), run_type_with(&t, 322, None, Some(0.15), None, false, false, -1, 0)),
                (323, header(&t, runs, t.run, Some([16.0, -40.1, 0.0, 24.0, -36.0, 4.2])), spiral_run(&t, 323, 320, 0.0, 4.2, [20.0, -40.0], [1.0, 4.0], &rays)),
                (370, header(&t, st, t.stairs, Some([40.0, -40.1, 0.45, 43.7, -36.9, 2.4])), stairs_on(&t, 370, 371, &[])),
                (371, header(&t, st, t.stairs_type, None), stairs_type(&t, 371, "Side nosings", 372, 333)),
                (372, header(&t, runs, t.run_type, None), run_type_with(&t, 372, None, Some(0.15), None, false, false, 339, 3)),
                (373, header(&t, runs, t.run, Some([40.0, -40.1, 0.45, 43.7, -36.9, 2.4])), run_at(373, 370, 0.0, 4, 40.0, 43.6, -40.0, -37.0)),
                (330, header(&t, st, t.stairs, Some([27.0, -40.0, 0.85, 34.5, -37.0, 4.0])), stairs_on(&t, 330, 331, &[])),
                (331, header(&t, st, t.stairs_type, None), stairs_type(&t, 331, "Nosings", 332, 333)),
                (332, header(&t, runs, t.run_type, None), run_type_with(&t, 332, None, Some(0.15), Some(0.08), false, false, 339, 0)),
                (333, header(&t, lands, t.landing_type, None), landing_type_of_run(&t, 333)),
                (334, header(&t, runs, t.run, Some([30.0, -40.0, 0.85, 34.5, -37.0, 4.0])), run_at(334, 330, 1.0, 5, 30.0, 33.6, -40.0, -37.0)),
                (335, header(&t, lands, t.landing, Some([27.0, -40.0, 0.85, 30.1, -37.0, 1.0])), landing_with(&t, 335, 330, 1.0, [27.0, -40.0, 30.0, -37.0], &[(334, 1)])),
                (339, header(&t, -2_003_000, t.profile_symbol, None), profile_type(&t, 339, "Bevelled nosing", &bevel)),
                (340, header(&t, railing, t.railing, Some([0.0, -40.6, 2.0, 4.0, -40.4, 3.05])), the_railing.out),
                (341, header(&t, railing, t.rail, Some([0.0, -40.6, 2.95, 4.0, -40.4, 3.05])), the_rail.out),
                (342, header(&t, -1, t.path3d, None), path3d(&t, 342, &[[0.0, -40.5, 3.0], [4.0, -40.5, 3.0]])),
                (343, header(&t, railing, t.rail_type, None), rail_type_round(&t, 343, "Flat Rail", 344, 0.0)),
                (344, header(&t, railing, t.profile_symbol, None), profile_type(&t, 344, "Flat 2 x 1", &flat)),
                (345, header(&t, supports, t.instance, Some([0.9, -40.6, 2.0, 1.1, -40.4, 3.0])), support(345, 1.0)),
                (346, header(&t, supports, t.instance, Some([1.9, -40.6, 2.0, 2.1, -40.4, 3.0])), support(346, 2.0)),
                (350, header(&t, -2_000_181, t.wall_sweep, Some([40.0, -40.0, 3.0, 44.0, -39.7, 3.2])), wall_sweep_joined(&t, 350, [40.0, -40.0, 3.0], [44.0, -40.0, 3.0], 0, 1, 351)),
                (351, header(&t, -2_000_181, t.wall_sweep, Some([43.7, -40.0, 3.0, 44.0, -36.0, 3.2])), wall_sweep_joined(&t, 351, [44.0, -36.0, 3.0], [44.0, -40.0, 3.0], 1, 1, 350)),
                (353, header(&t, -2_003_000, t.profile_symbol, None), profile_type(&t, 353, "Cornice", &cornice)),
                (354, header(&t, -2_001_392, t.slab_edge, Some([50.0, -40.3, 1.0, 54.0, -40.0, 1.2])), slab_edge(&t, 354, 355, &[vec![[50.0, -40.0, 1.0], [54.0, -40.0, 1.0]]], [0.0, 0.0])),
                (355, header(&t, -2_000_151, t.edge_type, None), edge_type(&t, 355, "Fascia", 353)),
                (347, header(&t, supports, t.mullion_symbol, None), mullion_symbol(&t, 347, "Support", [0.1, 0.1], 0.2, 0.0, ([0.0; 3], [0.0, 0.0, 1.0]), [0.0, 1.0, 0.0])),
            ]);
        }
        let mut table = Bytes::new(8, t.elem_table);
        table.u32(declared.len() as u32);
        for id in declared {
            table.id(id).id(-1);
        }
        table.flag(false).u32(0);
        compound(&[
            ("BasicFileInfo", basic_file_info(2024, "20230509_0315(x64)")),
            ("Formats/Latest", add_pages(&gzip(&schema))),
            ("Global/ElemTable", global(0, &table.out)),
            ("Partitions/3", add_pages(&write_partition(9, 8, &records))),
            ("TransmissionData", transmission_data()),
        ])
    }
}
