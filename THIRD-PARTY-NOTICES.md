# Other authors' code

superGeometry.app is free software under the GNU AGPL v3 (see LICENSE). The parts listed here come from other authors and keep their own licenses, which allow their use in this program (MIT, Apache-2.0 and the GNU GPL v3 are compatible with the AGPL v3). Their copyright notices are kept here.

## GNU LibreDWG - reading DWG and DXF drawings

Drawings in the DWG format (and DXF files opened in 2D design) are read by GNU LibreDWG, compiled to WebAssembly. It is fetched only when such a file is opened, and it only reads: drawings are saved as DXF by this program's own code.

- GNU LibreDWG: Copyright (C) 2009-2025 Free Software Foundation, Inc. - a GNU project - https://www.gnu.org/software/libredwg/ (sources: https://github.com/LibreDWG/libredwg)
- The WebAssembly build and its JavaScript wrapper used here: `@mlightcad/libredwg-web` 0.9.11 by MLight Lee - https://github.com/mlightcad/libredwg-web (its sources, with those of the LibreDWG it is built from: https://github.com/mlightcad/libredwg, folder `bindings/javascript`)
- License: GNU General Public License, version 3 or later (full text in `licenses/GPL-3.0.txt`). The GNU AGPL v3 this program is under allows combining with code under the GNU GPL v3 (section 13 of both licenses).
- Used unchanged, as published in the package. The code that turns what it reads into this program's own objects (`src/io/dwg.ts`) is this program's.
- The sample drawings in `tests/fixtures/dwg/` come from LibreDWG's own test data (see the note beside them).

DWG is a file format of another company; this program is not affiliated with or endorsed by its owner, and uses no code or library of theirs.

## The geometry kernel's build (replicad-opencascadejs)

The app runs on OpenCascade Technology compiled to WebAssembly. It is built as the `replicad-opencascadejs` package builds it, from that package's own build configuration with more of the kernel's classes added to its list (`kernel-build/`; the built files are in `vendor/replicad-opencascadejs/`).

- OpenCascade Technology: Copyright (c) OPEN CASCADE SAS - https://dev.opencascade.org - GNU LGPL 2.1 with the Open CASCADE exception (text in `vendor/replicad-opencascadejs/LICENSE`)
- The build configuration and its C++ helpers (`kernel-build/custom_build_single.yml`, `kernel-build/wrappers/`): from replicad by Steve Genoud - https://github.com/sgenoud/replicad - MIT license, Copyright 2023 QuaroTech Sàrl. Changed here: classes added to the list (marked in the file).
- Built with opencascade.js (the build image `ghcr.io/taucad/opencascade.js`), LGPL 2.1.

## mesh2cad - turning a mesh into a CAD solid

Mesh to Solid (a mesh put in from a file made a solid of true faces; the code in `src/mesh2cad/`) is a port of the mesh2cad engine, rewritten in TypeScript. Its fitting of free-form surfaces is ported too (`src/mesh2cad/freeform.ts`): areas no plane, cylinder, cone, sphere or torus fits become B-spline faces. Threads in a mesh are recovered by this program's own code (`src/mesh2cad/thread.ts`: the thread found from the directions of its faces, cut out, and cut again by the program's own Thread step); `recovery/thread_kernel.py` (Apache-2.0) is not used.

- Author of mesh2cad: gregfranco (Copyright (c) 2026 gregfranco)
- The copy it was taken from: the `mesh2cad/` folder of Meshmelt by camchatt (MeshToCAD contributors) - https://github.com/camchatt/meshmelt
- License: MIT (full text below and in `licenses/MESH2CAD-MIT.txt`)
- Only the MIT parts are used. The rest of Meshmelt is "all rights reserved" and none of it is copied into this program.

```
MIT License

Copyright (c) 2026 gregfranco

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Reading .f3d files (the MitCad reader)

Insert file reads .f3d files with a WebAssembly module built from the reader crates of MitCad (`wasm/f3d/crates/`: `asm`, `f3d-file`, `zip`, `vec3` for the bodies, `dump`, `f3d-decode`, `f3d-names`, `f3d-design` for components and occurrences; the changes are listed in `wasm/f3d/CHANGES.md`). A second module (`src/io/f3d/sg_cad.wasm`, from `wasm/f3d/sg-cad`) reads Parasolid XT, .sldprt/.sldasm, .ipt/.iam and .3dm with MitCad's crates `xt`, `sldprt`, `ipt`, `3dm`, `cfb`, `subdiv` and `rvt` (with parts of `import-rvt`, for .rvt/.rfa), under the same licence. The making of solids from what it reads (`src/kernel/f3dBuild.ts`) ports MitCad's C++ B-rep builder (`geometry/src/brep_import.cpp`) to TypeScript.

- Authors: the MitCad contributors (Copyright (c) 2026 MitCad contributors) - https://github.com/mitcad/Mitcad
- The copy it was taken from: commit given in `wasm/f3d/UPSTREAM`
- License: MIT (full text below and in `licenses/F3D-READER-MIT.txt`)

```
MIT License

Copyright (c) 2026 MitCad contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Polygon operations in the .rvt reader (i_overlay)

Walls of an .rvt built from their dimensions have their doors', windows' and openings' outlines taken out of them with the `i_overlay` crate (its dependencies `i_float`, `i_shape`, `i_tree`, `i_key_sort` and `libm` come with it), compiled into `src/io/f3d/sg_cad.wasm`.

- Authors: Nail Sharipov (i_overlay, i_float, i_shape, i_tree, i_key_sort) - https://github.com/iShape-Rust/iOverlay; the Rust libm contributors (libm) - https://github.com/rust-lang/compiler-builtins
- License: MIT OR Apache-2.0 (used under MIT; MIT text as above, with the authors' names)

## Helical thread construction (cq_warehouse)

The ruled helical-face construction of recovered threads adapts the thread code of cq_warehouse, through Meshmelt's `recovery/thread_kernel.py`. (Not used: the program recovers threads with its own code and cuts them with its own Thread step, so no code from `thread_kernel.py` or cq_warehouse is in it. The notice is kept here in case it ever is.)

- Original author: Gumyr (Copyright 2021 Gumyr) - https://github.com/gumyr/cq_warehouse
- Adapted in 2026 by the Meshmelt contributors (camchatt), and again for this program (TypeScript, OpenCascade)
- License: Apache License 2.0 (full text in `licenses/APACHE-2.0.txt`)

Its notice, as given with it:

```
Thread construction attribution

Copyright 2021 Gumyr.
The helical ruled-face construction in recovery/thread_kernel.py adapts
cq_warehouse Thread.make_thread_faces, licensed under Apache License 2.0.
https://github.com/gumyr/cq_warehouse/blob/main/src/cq_warehouse/thread.py

Modified in 2026 for typed OCP-only operations, explicit measured profiles,
deterministic validation, and audit checks. No cq_warehouse runtime is bundled.
The accompanying THREAD-APACHE-2.0.txt contains the license terms.
```
