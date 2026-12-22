//! Writes tests/fixtures/f3d/shapes.f3d (and shapes.f3z, a package of it and a cube; and assembly.f3d, below): a small .f3d file of our own for the tests, its bodies written by the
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
    std::fs::write(dir_out.join("assembly.f3d"), assembly()).unwrap();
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
fn assembly() -> Vec<u8> {
    const ROOT: &str = "98542EB9-A4F2-4137-A808-DBB5B3CD6159";
    const FEATURE_MANAGER: &str = "C3423E04-7E85-4B44-8E31-A5FA9C100052";
    const COMPONENT: &str = "E03784ED-5E19-4E14-B9F2-3B07017018CD";
    const OCCURRENCE: &str = "CE2913AA-CFE0-4F04-9102-24424ED3BCFA";
    const OCCURRENCE_CONTAINER: &str = "904F885E-D859-4755-A7EF-6EBED8732FAD";
    const BLOB_HOLDER: &str = "CD57BC48-50EC-47DC-975A-FB6DEA72F4DA";
    const BODY_MAP: &str = "74CA4562-59F8-4C97-8AD1-F8297C21F9AA";
    let cube = "BREP.00000000-0000-4000-8000-0000000000a1.smbh";
    let pin = "BREP.00000000-0000-4000-8000-0000000000a2.smbh";
    let mut d = DesignWriter::default();
    d.class(ROOT, "", 0);
    for g in [FEATURE_MANAGER, COMPONENT, OCCURRENCE, OCCURRENCE_CONTAINER, BLOB_HOLDER, BODY_MAP] {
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
    let (meta, bulk) = d.streams();
    let mut z = Writer::new();
    let a = "FusionAssetName[Active]";
    z.add(&format!("{a}/Breps.BlobParts/{cube}"), &testdata::cube_blob(), Method::Deflate).unwrap();
    z.add(&format!("{a}/Breps.BlobParts/{pin}"), &testdata::cylinder_blob(), Method::Deflate).unwrap();
    z.add(&format!("{a}/FusionDesignSegmentType1/MetaStream.dat"), &meta, Method::Deflate).unwrap();
    z.add(&format!("{a}/FusionDesignSegmentType1/BulkStream.dat"), &bulk, Method::Deflate).unwrap();
    z.finish().unwrap()
}
