# The geometry kernel's build

The app's geometry kernel is OpenCascade compiled to WebAssembly, as the `replicad-opencascadejs` package builds it:
a list of the kernel's classes to make callable from JavaScript (`custom_build_single.yml`) and a few small C++
helpers (`wrappers/`), linked by the opencascade.js build image.

This folder is that build with more classes in the list - the ones the mesh-to-solid engine (`src/mesh2cad/`) calls
and replicad itself has no use for: surface/surface intersection, shell and tolerance repair, surface analysis,
point classification on a face, and a few more. They are marked in `custom_build_single.yml`.

- `custom_build_single.yml` and `wrappers/*.cpp` come from replicad
  (https://github.com/sgenoud/replicad, `packages/replicad-opencascadejs/build-config`, commit 2ab37cdc - the build
  of replicad-opencascadejs 1.2.1), MIT license, Copyright 2023 QuaroTech Sàrl. Only the marked lines were added.
- OpenCascade Technology itself is under the GNU LGPL 2.1 with its exception (as the package it replaces).

## Building

It is built on GitHub (`.github/workflows/kernel-build.yml`) whenever this folder changes; the result is the
workflow run's artifact `kernel`: `replicad_single.js`, `replicad_single.wasm`, `replicad_single.d.ts`.

By hand, with Docker:

```
cd kernel-build
docker run --rm -v "$(pwd):/src" -u "$(id -u):$(id -g)" ghcr.io/taucad/opencascade.js:3.1.0-single-threaded link custom_build_single.yml
```
