# Mesh files for the tests

`plate-hole-rounds.stl` - a plate 60 × 40 × 12 mm with a hole of radius 6 through it and its four upright edges
rounded with radius 5, made in this app and written by its own STL export (2032 triangles). Used by the real test of
Mesh to Solid (`tests/browser/meshsolid.real.mjs`); `tests/meshtosolid.test.ts` makes the same part afresh.

`bump-box.stl` - a box 40 × 40 mm whose top is a smooth bump on a slight slope (height 8 + 3·e^(−((x−20)² + (y−22)²)/90)
+ 0.03·x mm), a grid of 24 × 24 squares (2496 triangles); the same mesh as `bumpBox(24)` in
`tests/meshfreeform.test.ts`. No plane, cylinder, cone, sphere or torus fits its top: used by the real test of the smooth
(B-spline) faces of Mesh to Solid (`tests/browser/meshfreeform.real.mjs`).

`screw-m10.stl` - an M10 × 1.5 screw: a hex head 17 across flats, 6.4 high, and a shank 30 mm long threaded its whole
length by this app's Thread step, written by its own STL export (44888 triangles). Used by the real test of thread
recovery in Mesh to Solid (`tests/browser/meshthread.real.mjs`); `tests/meshthread.test.ts` makes the same screw afresh.
