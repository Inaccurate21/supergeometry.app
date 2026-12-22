//! Writes tests/fixtures/f3d/shapes.f3d (and shapes.f3z, a package of it and a cube): a small .f3d file of our own for the tests, its bodies written by the
//! reader's own test writer (crates/asm/src/testdata.rs) - no file of any other program in it.
//! Run: cargo run --release -p sg-f3d --example fixture
//!
//! Its current bodies (history blobs, .smbh): a cylinder r 10 mm h 20 mm, a cone r 10 mm h 20 mm, and a 10 mm cube
//! with one edge bevelled 2 mm. An .smb blob (an earlier state, as the timeline keeps them) holds a plain 10 mm
//! cube: not a current body, so not to be brought in.
use mitcad_asm::testdata;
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
    println!("{}", dir_out.display());
}
