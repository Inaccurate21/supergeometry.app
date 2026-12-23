#!/bin/sh
# Builds the .f3d reader to src/io/f3d/sg_f3d.wasm and the other CAD readers to src/io/f3d/sg_cad.wasm (needs Rust with the wasm32-unknown-unknown target).
set -e
cd "$(dirname "$0")"
cargo build --release --target wasm32-unknown-unknown -p sg-f3d
cp target/wasm32-unknown-unknown/release/sg_f3d.wasm ../../src/io/f3d/sg_f3d.wasm
# The other CAD readers (XT, .sldprt/.sldasm, .ipt/.iam, .3dm) to src/io/f3d/sg_cad.wasm.
cargo build --release --target wasm32-unknown-unknown -p sg-cad
cp target/wasm32-unknown-unknown/release/sg_cad.wasm ../../src/io/f3d/sg_cad.wasm
