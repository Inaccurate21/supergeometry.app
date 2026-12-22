#!/bin/sh
# Builds the .f3d reader to src/io/f3d/sg_f3d.wasm (needs Rust with the wasm32-unknown-unknown target).
set -e
cd "$(dirname "$0")"
cargo build --release --target wasm32-unknown-unknown -p sg-f3d
cp target/wasm32-unknown-unknown/release/sg_f3d.wasm ../../src/io/f3d/sg_f3d.wasm
