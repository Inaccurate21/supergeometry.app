# Changes to the copied crates

`crates/asm`, `crates/f3d-file`, `crates/zip` and `crates/vec3` are copied from the MIT-licensed reader named in
`UPSTREAM` (commit and date) and `LICENSE-reader`. Changed:

- `crates/asm/src/convert.rs` (`timed`): no clock is read when built for WebAssembly (`std::time::Instant` is not
  available there without a host); the time an offset check takes is then not counted in its statistics.

`sg-f3d` is ours: it reads a whole file and hands each current body back as plain arrays.
