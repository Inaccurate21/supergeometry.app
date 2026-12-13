# Other authors' code

superGeometry.app is free software under the GNU AGPL v3 (see LICENSE). The parts listed here come from other authors and keep their own licenses, which allow their use in this program (MIT and Apache-2.0 are compatible with the AGPL v3). Their copyright notices are kept here.

## mesh2cad - turning a mesh into a CAD solid

The mesh-to-solid engine (being brought in) is a port of the mesh2cad engine, rewritten in TypeScript.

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

## Helical thread construction (cq_warehouse)

The ruled helical-face construction of recovered threads adapts the thread code of cq_warehouse, through Meshmelt's `recovery/thread_kernel.py`.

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
