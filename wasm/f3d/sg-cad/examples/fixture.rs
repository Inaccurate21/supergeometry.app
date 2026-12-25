//! Writes the CAD test files of tests/fixtures/cad from the readers' own test writers (MIT, ../crates):
//!   cargo run -p sg-cad --example fixture -- ../../tests/fixtures/cad
//! - cube.x_b: a 10 mm cube from the origin, its +z face red; cylinder.x_b: r 5 h 20 mm.
//! - cube.x_t: the cube (as modeller version 13 wrote it) in the text form, header and 80-column lines as the
//!   modeller writes them, written out here from its nodes.
//! - block.sldprt: the cube as a part; bracket.zip: Top.SLDASM placing it twice (as it is, and turned 90° about z,
//!   moved 50 mm along x) and once hidden, with block.sldprt beside it.
//! - cube.ipt: the reader's test part; project.zip: its test project's top.iam with its parts; mirrored.zip: its
//!   assembly of placements that mirror (in x; the sub-assembly in y) and scale (by 2).
//! - inside.prt, inside.par, inside.shapr: made up here to stand for files that carry Parasolid inside them (not
//!   written by those programs): the cylinder's XT between other bytes; a compound file with a stream of zlib-packed
//!   XT (the cube); a .zip with the cube in the text form, and the same cube a second time (read once).
//! - small.rvt, small.rfa: the .rvt reader's test project (an element with a saved mesh: a pyramid) and family;
//!   building.rvt, house.rvt: its building project (two levels, two walls with a material, a floor with a hole, a
//!   chair known by its box only) and its house (a roof, a third wall, a door and a window besides); curved.rvt: the
//!   house with a curved wall (half a circle) and a door in it besides.
//! - walls.rvt: walls of an edited profile, three at a joint (butt, mitre), mullions in a mitre and bent
//!   (what each is: testfile::building::walls).
//! - stairs.rvt: stairs by their types' treads, risers and nosings, one repeated a storey up with its rail
//!   (what each is: testfile::building::stairs_file).
//! - forms.rfa: a family of ten forms, sketches and boxes only (what each is: testfile::forms_family).
//! - sample.3dm: the reader's sample model (cm): a box, a cylinder, a plate with a hole, an extrusion, a mesh, a
//!   curve, a block placed twice.
use std::fs;
use std::path::Path;

fn main() {
    let out = std::env::args().nth(1).unwrap_or_else(|| "../../tests/fixtures/cad".into());
    let out = Path::new(&out);
    fs::create_dir_all(out).unwrap();
    fs::write(out.join("cube.x_b"), mitcad_xt::testdata::cube(0.01, false)).unwrap();
    fs::write(out.join("cube.x_t"), text_form(&mitcad_xt::testdata::version_13_cube(0.01))).unwrap();
    fs::write(out.join("cylinder.x_b"), mitcad_xt::testdata::cylinder(0.005, 0.02, false)).unwrap();
    use mitcad_sldprt::ContainerKind;
    let part = mitcad_sldprt::write::part(ContainerKind::Records, &[("Default", 0, true, mitcad_xt::testdata::cube(0.01, true))]);
    fs::write(out.join("block.sldprt"), &part).unwrap();
    let tree = r#"<?xml version="1.0" encoding="UTF-8"?>
<root xmlns="urn:test"><swHeader>
<swFile id="1" swDocType="ASSEMBLY" swPath="C:\work\Top.SLDASM"/>
<swFile id="2" swDocType="PART" swPath="C:\work\parts\Block.SLDPRT"/>
</swHeader><swModelList>
<swModel id="10" swName="Block" swConfigurationName="Default" swConfigurationId="0" swFileRef="2"/>
<swModel id="12" swName="Top" swConfigurationName="Default" swConfigurationId="0" swFileRef="1">
<swReference id="20" swName="Block" swReferenceNumber="1" swModelRef="10" swSuppressed="NO" swHidden="NO" swTransform="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>
<swReference id="21" swName="Block" swReferenceNumber="2" swModelRef="10" swSuppressed="NO" swHidden="NO" swTransform="0 1 0 0 -1 0 0 0 0 0 1 0 0.05 0 0 1"/>
<swReference id="22" swName="Block" swReferenceNumber="3" swModelRef="10" swSuppressed="NO" swHidden="YES" swTransform="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.1 1"/>
</swModel>
</swModelList></root>"#;
    let top = mitcad_sldprt::write::assembly(ContainerKind::Compound, tree);
    fs::write(out.join("bracket.zip"), mitcad_zip::stored_zip(&[("Top.SLDASM", &top), ("parts/block.sldprt", &part)])).unwrap();
    fs::write(out.join("cube.ipt"), mitcad_ipt::testdata::test_part()).unwrap();
    use mitcad_ipt::testassembly as ta;
    let pair = ta::with_document_id(&mitcad_ipt::testdata::test_part(), ta::PAIR_ID);
    let cube = ta::with_document_id(&mitcad_ipt::testdata::test_part_with_design(), ta::CUBE_ID);
    let topf = ta::assembly_file(&ta::top_assembly());
    let sub = ta::assembly_file(&ta::sub_assembly());
    fs::write(out.join("project.zip"), mitcad_zip::stored_zip(&[("top.iam", &topf), ("sub/sub.iam", &sub), ("cube.ipt", &cube), ("parts/pair.ipt", &pair), ("elsewhere/found.ipt", &pair)])).unwrap();
    let mirrored = ta::assembly_file(&ta::mirrored_assembly());
    fs::write(out.join("mirrored.zip"), mitcad_zip::stored_zip(&[("mirrored.iam", &mirrored), ("sub/sub.iam", &sub), ("cube.ipt", &cube), ("parts/pair.ipt", &pair)])).unwrap();
    let cyl = mitcad_xt::testdata::cylinder(0.005, 0.02, false);
    let mut prt = b"#UGC:2 PART 1234 some header the reader does not know\0\0\x01\x02".to_vec();
    prt.extend_from_slice(&cyl);
    prt.extend_from_slice(&[0x13; 300]);
    fs::write(out.join("inside.prt"), &prt).unwrap();
    let mut packed = vec![0u8; 64];
    packed.extend(miniz_oxide::deflate::compress_to_vec_zlib(&mitcad_xt::testdata::cube(0.01, false), 6));
    let mut cfb = mitcad_cfb::Writer::new();
    cfb.stream("JSummaryInformation", b"not a model").stream("Parasolid", &packed);
    fs::write(out.join("inside.par"), cfb.finish()).unwrap();
    let text = text_form(&mitcad_xt::testdata::version_13_cube(0.01));
    fs::write(out.join("inside.shapr"), mitcad_zip::stored_zip(&[("meta.json", b"{}"), ("bodies/a.x_t", &text), ("history/b.x_t", &text)])).unwrap();
    fs::write(out.join("small.rvt"), mitcad_rvt::testfile::project()).unwrap();
    fs::write(out.join("small.rfa"), mitcad_rvt::testfile::family()).unwrap();
    fs::write(out.join("forms.rfa"), mitcad_rvt::testfile::forms_family()).unwrap();
    fs::write(out.join("building.rvt"), mitcad_rvt::testfile::building::project()).unwrap();
    // (building.rvt links linked.rvt, 100 ft along x: with it in a .zip - the house, which names itself as its link.)
    fs::write(out.join("linked.zip"), mitcad_zip::stored_zip(&[("linked.rvt", &mitcad_rvt::testfile::building::house()), ("projekt/Budynek.rvt", &mitcad_rvt::testfile::building::project())])).unwrap();
    fs::write(out.join("house.rvt"), mitcad_rvt::testfile::building::house()).unwrap();
    fs::write(out.join("curved.rvt"), mitcad_rvt::testfile::building::curved()).unwrap();
    fs::write(out.join("walls.rvt"), mitcad_rvt::testfile::building::walls()).unwrap();
    fs::write(out.join("stairs.rvt"), mitcad_rvt::testfile::building::stairs_file()).unwrap();
    fs::write(out.join("sample.3dm"), mitcad_3dm::testfile::sample()).unwrap();
}

/// XT data of the base schema (none embedded, no user fields) in the text form: numbers each followed by a space,
/// characters as they are, logicals T or F, a value not set ?; lines of 80 characters.
fn text_form(binary: &[u8]) -> Vec<u8> {
    use mitcad_xt::{read::Value, schema::FieldType};
    let x = mitcad_xt::XtFile::parse(binary).unwrap();
    assert!(x.header.base_schema.is_none() && x.header.user_field_size == 0);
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
        for (f, v) in s.fields.iter().zip(&n.values) {
            let one = |t: &mut String, i: i64| match f.ty {
                FieldType::Char => t.push(char::from(i as u8)),
                FieldType::Logical => t.push(if i != 0 { 'T' } else { 'F' }),
                _ => *t += &format!("{i} "),
            };
            match v {
                Value::Int(i) => one(&mut t, *i),
                Value::Ptr(p) => t += &format!("{p} "),
                Value::Real(r) => real(&mut t, *r),
                Value::Vector(v) => if mitcad_xt::read::is_null(v[0]) { t.push('?') } else { for c in v { real(&mut t, *c) } },
                Value::Reals(v) => for c in v { real(&mut t, *c) },
                Value::Ints(v) => for i in v { one(&mut t, *i) },
                Value::Ptrs(v) => for p in v { t += &format!("{p} ") },
                Value::Vectors(v) => for w in v { for c in w { real(&mut t, *c) } },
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
    out.into_bytes()
}
