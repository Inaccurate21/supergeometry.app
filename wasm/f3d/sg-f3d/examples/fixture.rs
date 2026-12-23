//! Writes tests/fixtures/f3d/shapes.f3d (and shapes.f3z, a package of it and a cube; and assembly.f3d and sketch.f3d, below): a small .f3d file of our own for the tests, its bodies written by the
//! reader's own test writer (crates/asm/src/testdata.rs) - no file of any other program in it.
//! Run: cargo run --release -p sg-f3d --example fixture
//!
//! Its current bodies (history blobs, .smbh): a cylinder r 10 mm h 20 mm, a cone r 10 mm h 20 mm, and a 10 mm cube
//! with one edge bevelled 2 mm. An .smb blob (an earlier state, as the timeline keeps them) holds a plain 10 mm
//! cube: not a current body, so not to be brought in.
use mitcad_asm::testdata;
use mitcad_f3d_design::writer::DesignWriter;
use mitcad_zip::{Method, Writer};

fn main() {
    let mut z = Writer::new();
    let dir = "FusionAssetName[Active]/Breps.BlobParts";
    z.add(&format!("{dir}/BREP.00000000-0000-4000-8000-000000000001.smbh"), &testdata::cylinder_blob(), Method::Deflate).unwrap();
    z.add(&format!("{dir}/BREP.00000000-0000-4000-8000-000000000002.smbh"), &testdata::cone_blob(), Method::Deflate).unwrap();
    z.add(&format!("{dir}/BREP.00000000-0000-4000-8000-000000000003.smbh"), &testdata::bevelled_cube_history_blob(0.2), Method::Deflate).unwrap();
    z.add(&format!("{dir}/BREP.00000000-0000-4000-8000-000000000004.smb"), &testdata::cube_blob(), Method::Deflate).unwrap();
    let shapes = z.finish().unwrap();
    let dir_out = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../tests/fixtures/f3d");
    std::fs::create_dir_all(&dir_out).unwrap();
    std::fs::write(dir_out.join("shapes.f3d"), &shapes).unwrap();

    // shapes.f3z: a package of two designs - shapes.f3d (the root) and cube.f3d, a 10 mm cube.
    let mut c = Writer::new();
    c.add(&format!("{dir}/BREP.00000000-0000-4000-8000-000000000005.smbh"), &testdata::cube_blob(), Method::Deflate).unwrap();
    let cube = c.finish().unwrap();
    let mut p = Writer::new();
    p.add("Manifest.json", br#"{"root": "shapes.f3d"}"#, Method::Deflate).unwrap();
    p.add("cube.f3d", &cube, Method::Stored).unwrap();
    p.add("shapes.f3d", &shapes, Method::Stored).unwrap();
    std::fs::write(dir_out.join("shapes.f3z"), p.finish().unwrap()).unwrap();
    std::fs::write(dir_out.join("assembly.f3d"), assembly(false)).unwrap();
    std::fs::write(dir_out.join("assembly-smb.f3d"), assembly(true)).unwrap();
    std::fs::write(dir_out.join("sketch.f3d"), sketched()).unwrap();
    println!("{}", dir_out.display());
}

fn s16(s: &str) -> Vec<u8> {
    let units: Vec<u16> = s.encode_utf16().collect();
    let mut v = (units.len() as u32).to_le_bytes().to_vec();
    v.extend(units.iter().flat_map(|u| u.to_le_bytes()));
    v
}
fn r(id: u64) -> Vec<u8> {
    let mut v = vec![1];
    v.extend(id.to_le_bytes());
    v.extend([0, 0]);
    v
}
fn f64s(v: &[f64]) -> Vec<u8> {
    v.iter().flat_map(|x| x.to_le_bytes()).collect()
}

/// assembly.f3d: a design of two components - the root one, "Assembly", with a 10 mm cube, and "Pin", a cylinder
/// r 10 h 20 mm, placed twice: moved 30 mm along x, and turned 90 degrees about z and moved 40 mm along y. Its design
/// segment is written by the reader's own synthetic writer (crates/f3d-decode/src/writer.rs) with the layouts its
/// tests use (components, occurrences, the body holders); the body map records name each history blob.
/// `plain`: assembly-smb.f3d - the same, its bodies in plain blobs (.smb, as some files keep them, with no history
/// blobs) and its second occurrence of Pin hidden (its light bulb off).
fn assembly(plain: bool) -> Vec<u8> {
    const ROOT: &str = "98542EB9-A4F2-4137-A808-DBB5B3CD6159";
    const FEATURE_MANAGER: &str = "C3423E04-7E85-4B44-8E31-A5FA9C100052";
    const COMPONENT: &str = "E03784ED-5E19-4E14-B9F2-3B07017018CD";
    const OCCURRENCE: &str = "CE2913AA-CFE0-4F04-9102-24424ED3BCFA";
    const OCCURRENCE_CONTAINER: &str = "904F885E-D859-4755-A7EF-6EBED8732FAD";
    const BLOB_HOLDER: &str = "CD57BC48-50EC-47DC-975A-FB6DEA72F4DA";
    const BODY_MAP: &str = "74CA4562-59F8-4C97-8AD1-F8297C21F9AA";
    const HIDDEN_OCCURRENCE: &str = "2BB3BB69-B0FD-4D56-B4CD-DEBD30847BE3";
    let ext = if plain { "smb" } else { "smbh" };
    let cube = format!("BREP.00000000-0000-4000-8000-0000000000a1.{ext}");
    let pin = format!("BREP.00000000-0000-4000-8000-0000000000a2.{ext}");
    let (cube, pin) = (cube.as_str(), pin.as_str());
    let mut d = DesignWriter::default();
    d.class(ROOT, "", 0);
    for g in [FEATURE_MANAGER, COMPONENT, OCCURRENCE, OCCURRENCE_CONTAINER, BLOB_HOLDER, BODY_MAP, HIDDEN_OCCURRENCE] {
        d.class(g, ROOT, 1);
    }
    let z = |parts: &[&[u8]]| -> Vec<u8> { [&[0u8, 0][..]].iter().copied().chain(parts.iter().copied()).collect::<Vec<&[u8]>>().concat() };
    d.obj(1, FEATURE_MANAGER, z(&[&r(2)]));
    d.obj(2, COMPONENT, z(&[&s16("0_2"), &s16("Assembly")]));
    d.obj(5, COMPONENT, z(&[&s16("Pin")]));
    // Occurrences of Pin (cm, row-major): +3 x; 90 degrees about z then +4 y.
    let t1 = [1.0, 0.0, 0.0, 3.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0];
    let t2 = [0.0, -1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 4.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0];
    d.obj(80, OCCURRENCE, z(&[&r(5), &[0], &f64s(&t1), &0u32.to_le_bytes(), &r(81)]));
    d.obj(81, OCCURRENCE_CONTAINER, z(&[&r(80), &r(2)]));
    d.obj(82, OCCURRENCE, z(&[&r(5), &[0], &f64s(&t2), &0u32.to_le_bytes(), &r(83)]));
    d.obj(83, OCCURRENCE_CONTAINER, z(&[&r(82), &r(2)]));
    // (The root component's own occurrence, in no container.)
    d.obj(84, OCCURRENCE, z(&[&r(2), &[1]]));
    // Each component's body holder, and the body map record of its history blob.
    d.obj(90, BLOB_HOLDER, z(&[&r(91), &r(2)]));
    d.obj(91, BODY_MAP, z(&[&0u32.to_le_bytes(), &r(90), &s16(cube)]));
    d.obj(92, BLOB_HOLDER, z(&[&r(93), &r(5)]));
    d.obj(93, BODY_MAP, z(&[&0u32.to_le_bytes(), &r(92), &s16(pin)]));
    // (The second occurrence of Pin hidden: a hidden-occurrence object naming its path, one level.)
    if plain { d.obj(95, HIDDEN_OCCURRENCE, z(&[&1u32.to_le_bytes(), &r(82)])); }
    let (meta, bulk) = d.streams();
    let mut z = Writer::new();
    let a = "FusionAssetName[Active]";
    z.add(&format!("{a}/Breps.BlobParts/{cube}"), &testdata::cube_blob(), Method::Deflate).unwrap();
    z.add(&format!("{a}/Breps.BlobParts/{pin}"), &testdata::cylinder_blob(), Method::Deflate).unwrap();
    z.add(&format!("{a}/FusionDesignSegmentType1/MetaStream.dat"), &meta, Method::Deflate).unwrap();
    z.add(&format!("{a}/FusionDesignSegmentType1/BulkStream.dat"), &bulk, Method::Deflate).unwrap();
    z.finish().unwrap()
}

/// sketch.f3d: a design with a 10 mm cube and, in its timeline, a sketch on a plane moved (10, 20, 30) mm from the
/// origin: a line from (0, 0) to (20, 0) mm, held horizontal, its length the dimension "width / 2"; and the user
/// parameter width = 40 mm. The design segment is laid out as the reader's own tests lay out theirs
/// (crates/f3d-design/src/tests.rs, `sample`).
fn sketched() -> Vec<u8> {
    use mitcad_f3d_design::classes::*;
    const ROOT: &str = "98542EB9-A4F2-4137-A808-DBB5B3CD6159";
    const BODY_MAP: &str = "74CA4562-59F8-4C97-8AD1-F8297C21F9AA";
    const USAGE: &str = "0000AAAA-0000-0000-0000-000000000001";
    let cube = "BREP.00000000-0000-4000-8000-0000000000b1.smbh";
    let cat = |parts: &[&[u8]]| -> Vec<u8> { parts.concat() };
    let s8 = |s: &str| -> Vec<u8> { let mut v = (s.len() as u32).to_le_bytes().to_vec(); v.extend(s.as_bytes()); v };
    let u32b = |v: u32| v.to_le_bytes().to_vec();
    let tail = |base: &str, health: u64| -> Vec<u8> {
        cat(&[&(-1i32).to_le_bytes(), &s16(base), &u32b(1), &u32b(0), &s16(""), &u32b(0), &[0, 0, 0], &r(health), &[0]])
    };
    let parameter = |number: u32, holder: Option<u64>, expr: &str, role: &str, unit: &str, name: &str, value: f64| -> Vec<u8> {
        cat(&[&[0, 0], &[0; 10], &u32b(number), &holder.map_or(vec![0], r), &s16(expr), &[0; 9], &s16(role), &s16(""), &s16(unit), &s16(name), &f64s(&[value]), &[0], &r(32)])
    };
    let mut d = DesignWriter::default();
    for (g, p, v) in [
        (ROOT, "", 0), (TIMELINE, ROOT, 3), (FEATURE_MANAGER, ROOT, 1), (COMPONENT, ROOT, 1), (SKETCH_FEATURE, ROOT, 1),
        (HEALTH, ROOT, 1), (PARAMETER_HOLDER, ROOT, 1), (PARAMETER, ROOT, 7), (PARAMETER_LIST, ROOT, 1), (SKETCH, ROOT, 18),
        (SKETCH_TRANSFORM, ROOT, 1), (SKETCH_POINT, ROOT, 11), (USAGE, ROOT, 1), (SKETCH_CURVE, ROOT, 1),
        (SKETCH_LINE, SKETCH_CURVE, 2), (SKETCH_CONSTRAINT, ROOT, 1), (SKETCH_DIMENSION, ROOT, 1),
        (LINEAR_DIMENSION, SKETCH_DIMENSION, 1), (ENTITY_REF, ROOT, 1), (REF_TARGET, ROOT, 1), (ORIGIN_PLANE, ROOT, 1),
        (BLOB_HOLDER, ROOT, 1), (BODY_MAP, ROOT, 1), (OCCURRENCE, ROOT, 1),
    ] {
        d.class(g, p, v);
    }
    d.obj(1, FEATURE_MANAGER, cat(&[&[0, 0], &r(2)]));
    d.obj(2, COMPONENT, cat(&[&[0, 0], &s16("0_2"), &s16("Plate")]));
    d.obj(3, TIMELINE, cat(&[&[0, 0], &r(1), &u32b(1), &r(10)]));
    d.obj(10, SKETCH_FEATURE, cat(&[&[0, 0], &r(60), &tail("Sketch", 11)]));
    d.obj(11, HEALTH, vec![0, 0]);
    d.obj(32, PARAMETER_LIST, vec![0, 0]);
    d.obj(33, PARAMETER, parameter(2, None, "40 mm", "User Parameter", "mm", "width", 4.0));
    d.obj_sub(40, SKETCH, cat(&[&[0, 0], &[1], &u32b(1), &r(54), &[1], &u32b(1), &r(55), &r(10)]), cat(&[&r(41), &u32b(3), &r(50), &r(51), &r(52)]));
    // The sketch's frame (cm, row-major): moved (1, 2, 3).
    let m = [1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 0.0, 2.0, 0.0, 0.0, 1.0, 3.0, 0.0, 0.0, 0.0, 1.0];
    d.obj(41, SKETCH_TRANSFORM, cat(&[&[0, 0], &[0], &f64s(&m), &[0], &r(2)]));
    for (id, x) in [(50, 0.0), (51, 2.0)] {
        d.obj(id, SKETCH_POINT, cat(&[&[0, 1], &u32b(1), &s8("pt_tag"), &s8("IntrinsicMetaTypeuint64"), &7u64.to_le_bytes(), &r(53), &[0, 0, 0, 0, 1, 0, 1, 0], &f64s(&[x, 0.0, 0.0]), &r(40)]));
    }
    d.obj(52, SKETCH_LINE, cat(&[&[0, 0], &f64s(&[0.0, 0.0, 0.0, 2.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, -1.0]), &r(51), &r(50), &r(40)]));
    d.obj(53, USAGE, vec![0, 0]);
    // Horizontal (mask 0x40) on the line.
    d.obj(54, SKETCH_CONSTRAINT, cat(&[&[0, 0], &r(40), &0x40u64.to_le_bytes(), &u32b(1), &r(52), &[0]]));
    let mut flags = vec![0u8; 21];
    flags[15] = 0x40;
    d.obj(55, LINEAR_DIMENSION, cat(&[&[0, 0], &s16("width / 2"), &f64s(&[1.0, 0.5, 0.0]), &flags, &r(56), &u32b(2), &r(50), &r(51), &[0]]));
    d.obj(56, PARAMETER_HOLDER, cat(&[&[1], &u32b(1), &r(10), &[0]]));
    d.obj(57, PARAMETER, parameter(3, Some(56), "width / 2", "Linear Dimension-1", "mm", "d2", 2.0));
    d.obj(60, ENTITY_REF, cat(&[&[0, 0], &r(61)]));
    d.obj(61, REF_TARGET, cat(&[&[0, 0], &62u64.to_le_bytes()]));
    d.obj(62, ORIGIN_PLANE, cat(&[&[0, 0], &s16("XY"), &f64s(&[-5.0, -5.0]), &[0], &f64s(&[0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 5.0, 5.0])]));
    d.obj(82, OCCURRENCE, cat(&[&[0, 0], &r(2), &[1]]));
    d.obj(90, BLOB_HOLDER, cat(&[&[0, 0], &r(91), &r(2)]));
    d.obj(91, BODY_MAP, cat(&[&[0, 0], &u32b(0), &r(90), &s16(cube)]));
    let (meta, bulk) = d.streams();
    let mut z = Writer::new();
    let a = "FusionAssetName[Active]";
    z.add(&format!("{a}/Breps.BlobParts/{cube}"), &testdata::cube_blob(), Method::Deflate).unwrap();
    z.add(&format!("{a}/FusionDesignSegmentType1/MetaStream.dat"), &meta, Method::Deflate).unwrap();
    z.add(&format!("{a}/FusionDesignSegmentType1/BulkStream.dat"), &bulk, Method::Deflate).unwrap();
    z.finish().unwrap()
}
