# Changes to the copied crates

`crates/asm`, `crates/f3d-file`, `crates/zip` and `crates/vec3` are copied from the MIT-licensed reader named in
`UPSTREAM` (commit and date) and `LICENSE-reader`. Changed:

- `crates/asm/src/convert.rs` (`timed`): no clock is read when built for WebAssembly (`std::time::Instant` is not
  available there without a host); the time an offset check takes is then not counted in its statistics.

`sg-f3d` is ours: it reads a whole file and hands each current body back as plain arrays.

## crates/f3d-decode/Cargo.toml

The dev-dependency `mitcad-test-time` (a crate of the reader's own test timing, not copied) is taken out, so the
workspace resolves without it. The tests that use it are not built here; nothing else changes.

## crates/f3d-design/src/build/sweeps.rs, build/profiles.rs

Each section of a loft gets the loops of its profile (`_f3d_profile_loops`, as an extrusion has them:
`section_loops`), so the shape of the sketch it takes can be told; `source_loops` is made `pub(super)` for that.
Nothing else changes.

## Which crates

`asm`, `f3d-file`, `zip`, `vec3` (the bodies) and, for components and occurrences, `dump`, `f3d-decode`,
`f3d-names`, `f3d-design` (the design segment), all from the commit in `UPSTREAM`.
- (superGeometry) `sweep_loops`: the loops of a sweep's profiles as `_f3d_profile_loops` (as an extrusion's), so the shapes it sweeps are known.

## crates/cfb, xt, sldprt, ipt, 3dm, subdiv, rvt (23.12.2026, same commit)

Copied from the same commit for `sg-cad` (XT, .sldprt/.sldasm, .ipt/.iam, .3dm) and the .rvt import. Changed:

- each `Cargo.toml`: the dev-dependencies taken out (crates of the reader's own tests, not copied); the tests that
  use them are not built here.
- `crates/xt/src/clock.rs` (new) and its uses in `xt/src/convert.rs`, `xt/src/profile.rs`, `sldprt/src/part.rs`:
  `std::time::Instant` panics in WebAssembly without a host; there the clock stands still (steps are not timed).
- `crates/xt/src/read.rs`: the text form (.x_t) read too (`text_body`, a `text` flag on the parser): numbers in
  decimal each followed by a space, characters as they stand, logicals T/F, a value not set `?`, pointers and counts
  as their values, user fields after every node; lines rejoined (they are cut at 80 columns anywhere).

## sg-cad (23.12.2026, ours)

The second module: `read_cad` makes the same F3DB buffer as sg-f3d from XT, .sldprt/.sldasm, .ipt/.iam, .3dm, a
.zip of an assembly with its parts, and XT found inside other files (.prt, .par, .psm, JT, .shapr). Its test files:
`cargo run -p sg-cad --example fixture -- ../../tests/fixtures/cad`.

## sg-cad: .rvt / .rfa (23.12.2026, ours, from MitCad's import-rvt)

- `sg-cad/src/rvt_mesh.rs`: `core/import-rvt/src/geometry.rs` of the same commit (an element's geometry the file
  keeps, made triangles), its tests left out; what it used from the import's other files gathered in `mod helpers`
  (the polygon triangulation from `core/ifc/src/geometry.rs`, the frame and inverse from `core/ifc/src/math.rs`, the
  mesh measures).
- `sg-cad/src/rvt_build.rs` (ours, after `plan.rs`/`footprint.rs`, simplified): walls and floors that keep no
  geometry, from their parameters - ends square. 24.12: a line wall's openings (its inserts' cut loops square to it,
  as `wall_openings`/`cut_loop_tools`; its opening elements' rectangles and loops) taken out of its side view (the
  `i_overlay` crate, MIT OR Apache-2.0) and the rest extruded through its width; a top attached to roofs or floors
  cut under their lower planes; footprint roofs as `roof_solid` builds them (the footprint between the slopes' lower
  and upper planes, `slope_groups`/`slope_bounds`), made by cutting a closed mesh with planes (a piece per lower
  plane). Arc walls' openings, inserts' void geometry, base attachments and extrusion roofs are said, not built.
- `read_rvt` in `lib.rs`: the elements the import would leave out skipped and counted; each element one mesh (mm)
  named `level / Family:Type:id`, coloured by its type's thickest layer's material.
- Test files `small.rvt`, `small.rfa`, `building.rvt`, `house.rvt` from `mitcad_rvt::testfile`.
