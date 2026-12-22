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
