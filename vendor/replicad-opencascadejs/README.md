# replicad-opencascadejs, the app's own build

The geometry kernel the app runs on: OpenCascade compiled to WebAssembly as the `replicad-opencascadejs` package
(version 1.2.1) builds it, with the classes the mesh-to-solid engine needs added to its list. How it is built, and
what was added, is in `kernel-build/` at the root of the repository; the files in `dist/` are the artifact of the
GitHub workflow "Build the geometry kernel".

Single-threaded build only (the one the app uses). OpenCascade Technology is under the GNU LGPL 2.1 with its
exception - see LICENSE; the build configuration and its C++ helpers come from replicad (MIT).
