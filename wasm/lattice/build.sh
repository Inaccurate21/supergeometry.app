#!/bin/sh
# Builds the airflow's vector step to src/analysis/latticeWasm.ts (its bytes in base64: a few KB, so the worker needs no
# file of its own). Needs Rust with the wasm32-unknown-unknown target.
set -e
cd "$(dirname "$0")"
RUSTFLAGS="-C target-feature=+simd128 -C link-arg=-zstack-size=16384" cargo build --release --target wasm32-unknown-unknown
W=target/wasm32-unknown-unknown/release/sg_lattice.wasm
{
  echo "// Built by wasm/lattice/build.sh from wasm/lattice/src/lib.rs - do not edit."
  printf 'export const LATTICE_WASM = "%s";\n' "$(base64 -w0 "$W")"
} > ../../src/analysis/latticeWasm.ts
ls -l "$W"
