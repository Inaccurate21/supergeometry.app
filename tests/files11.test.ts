// Run: npx tsx tests/files11.test.ts
// Etap 11 (files): URDF and VRML from meshes, point clouds read and measured against the bodies, laid on them.
import { meshInertia, urdf, urdfNames, vrml } from "../src/io/robotFormats";
import { alignToSurfaces, applyRigid, bestFit, closestOnTriangle, deviationCsv, deviations, parsePointCloud, TriangleGrid, type P3 } from "../src/io/pointCloud";
import type { Joint } from "../src/assembly/joints";
import { check, done, near } from "./kit";

/** A box mesh (outward triangles) from lo to hi. */
function boxMesh(lo: P3, hi: P3) {
  const [a, b, c] = lo, [d, e, f] = hi;
  const positions = [a, b, c, d, b, c, d, e, c, a, e, c, a, b, f, d, b, f, d, e, f, a, e, f];
  const q = (i: number, j: number, k: number, l: number) => [i, j, k, i, k, l];
  const indices = [...q(0, 3, 2, 1), ...q(4, 5, 6, 7), ...q(0, 1, 5, 4), ...q(1, 2, 6, 5), ...q(2, 3, 7, 6), ...q(3, 0, 4, 7)];
  return { positions, indices };
}

// ---- inertia of a 10 x 20 x 30 mm box of 1 kg
{
  const m = boxMesh([0, 0, 0], [10, 20, 30]);
  const r = meshInertia(m, 1);
  check("box volume 6000 mm³", near(r.volume, 6000, 1e-6), r.volume);
  check("box centre (5, 10, 15)", near(r.centre[0], 5) && near(r.centre[1], 10) && near(r.centre[2], 15), r.centre);
  // m(b²+c²)/12 in kg·m²: (0.02²+0.03²)/12
  const ixx = (0.02 ** 2 + 0.03 ** 2) / 12, iyy = (0.01 ** 2 + 0.03 ** 2) / 12, izz = (0.01 ** 2 + 0.02 ** 2) / 12;
  check("box inertia: ixx iyy izz as the formula, no products", near(r.inertia.ixx, ixx, 1e-12) && near(r.inertia.iyy, iyy, 1e-12) && near(r.inertia.izz, izz, 1e-12) && near(r.inertia.ixy, 0, 1e-12) && near(r.inertia.ixz, 0, 1e-12), r.inertia);
  const flipped = { positions: m.positions, indices: m.indices.map((_, i, a) => a[i - (i % 3) + (2 - (i % 3))]) };
  check("inside-out mesh: the same volume", near(meshInertia(flipped, 1).volume, 6000, 1e-6));
  check("no mass given: water (6 g for 6 cm³)", near(meshInertia(m).mass, 0.006, 1e-9));
}

// ---- URDF
{
  check("URDF names: letters only, Polish letters plain, each its own", JSON.stringify(urdfNames(["Bryła 1", "Bryła 1", "3 part", ""])) === JSON.stringify(["Bryla_1", "Bryla_1_2", "p_3_part", "part"]), urdfNames(["Bryła 1", "Bryła 1", "3 part", ""]));
  const base = { id: "a", name: "Base", ...boxMesh([0, 0, 0], [100, 100, 10]), color: "#ff0000", mass: 2 };
  const arm = { id: "b", name: "Arm", ...boxMesh([40, 40, 10], [60, 60, 110]) };
  const loose = { id: "c", name: "Cap", ...boxMesh([0, 0, 200], [10, 10, 210]) };
  const hinge: Joint = { id: "j1", name: "Shoulder", type: "hinge", a: "a", b: "b", origin: [50, 50, 10], axis: [0, 0, 2], min: -90, max: 90 };
  const r = urdf("Robot 1", [base, arm, loose], [hinge], "a");
  const x = r.urdf;
  check("URDF: a link for each body", (x.match(/<link /g) ?? []).length === 3);
  check("URDF: the hinge a revolute joint, ±90° in radians, axis made unit", /<joint name="Shoulder" type="revolute"><parent link="Base"\/><child link="Arm"\/><origin xyz="0.05 0.05 0.01"/.test(x) && /<axis xyz="0 0 1"\/>/.test(x) && /lower="-1.57079633" upper="1.57079633"/.test(x), x.match(/<joint name="Shoulder"[^\n]*/)?.[0]);
  check("URDF: the arm's mesh shifted back by its joint's point", /<link name="Arm">[\s\S]*?<visual><origin xyz="-0.05 -0.05 -0.01"/.test(x));
  check("URDF: a body no joint holds fixed to the base", /<joint name="Cap_held" type="fixed"><parent link="Base"\/><child link="Cap"\/>/.test(x));
  check("URDF: the given mass and colour", /<link name="Base">[\s\S]*?<mass value="2"\/>/.test(x) && /rgba="1 0 0 1"/.test(x));
  check("URDF: mesh files named after the links, scaled to metres", r.files.get("b") === "Arm.stl" && /filename="meshes\/Arm.stl" scale="0.001 0.001 0.001"/.test(x));
  const ball: Joint = { ...hinge, id: "j2", name: "Wrist", type: "ball", a: "b", b: "c" };
  const r2 = urdf("R", [base, arm, loose], [hinge, ball], "a");
  check("URDF: a ball joint (none in URDF) held fixed and said", r2.heldFixed.includes("Wrist") && /<joint name="Wrist" type="fixed">/.test(r2.urdf));
  const slide: Joint = { id: "j3", name: "Lift", type: "slide", a: "a", b: "b", origin: [0, 0, 0], axis: [0, 0, 1], min: 0, max: 50 };
  check("URDF: a slide prismatic, mm limits in metres", /type="prismatic"[\s\S]*?lower="0" upper="0.05"/.test(urdf("R", [base, arm], [slide]).urdf));
}

// ---- VRML
{
  const w = vrml([{ name: "Bryła 1", ...boxMesh([0, 0, 0], [1, 1, 1]), color: "#00ff00", opacity: 0.5 }]);
  check("VRML: header, Y up, metres", w.startsWith("#VRML V2.0 utf8") && /rotation 1 0 0 -1.5707963/.test(w) && /scale 0.001 0.001 0.001/.test(w));
  check("VRML: the shape, its colour and see-through", /DEF Bryla_1 Shape/.test(w) && /diffuseColor 0 1 0 transparency 0.5/.test(w));
  check("VRML: 8 points, 12 faces", (w.match(/coordIndex \[ ([^\]]*) \]/)?.[1].split(",").length ?? 0) === 12);
}

// ---- point clouds: reading
{
  const xyz = parsePointCloud("scan.xyz", new TextEncoder().encode("# head\n1 2 3\n4,5,6,255,0,0\nbad line\n7;8;9\n"));
  check("XYZ text: three points, colours after them left out", JSON.stringify([...xyz]) === "[1,2,3,4,5,6,7,8,9]", [...xyz]);
  const ascii = "ply\nformat ascii 1.0\nelement vertex 2\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nelement face 0\nproperty list uchar int vertex_indices\nend_header\n1 2 3 9\n4 5 6 9\n";
  check("PLY text", JSON.stringify([...parsePointCloud("a.ply", new TextEncoder().encode(ascii))]) === "[1,2,3,4,5,6]");
  // Binary: x y z float, then a double
  const head = new TextEncoder().encode("ply\nformat binary_little_endian 1.0\nelement vertex 2\nproperty float x\nproperty float y\nproperty float z\nproperty double t\nend_header\n");
  const body = new DataView(new ArrayBuffer(2 * 20));
  [[1.5, 2, 3], [4, 5, -6]].forEach((p, i) => (p.forEach((v, k) => body.setFloat32(i * 20 + k * 4, v, true)), body.setFloat64(i * 20 + 12, 99, true)));
  const bin = new Uint8Array(head.length + 40);
  bin.set(head);
  bin.set(new Uint8Array(body.buffer), head.length);
  check("PLY binary (little end), a double after x y z", JSON.stringify([...parsePointCloud("b.ply", bin)]) === "[1.5,2,3,4,5,-6]", [...parsePointCloud("b.ply", bin)]);
  const many = new TextEncoder().encode(Array.from({ length: 1000 }, (_, i) => `${i} 0 0`).join("\n"));
  const thin = parsePointCloud("m.xyz", many, 100);
  check("past the most: thinned out evenly", thin.length === 300 && thin[0] === 0 && thin[297] === 990);
  let err = "";
  try {
    parsePointCloud("e.xyz", new TextEncoder().encode("nothing here"));
  } catch (e) {
    err = String(e);
  }
  check("no points: said", /no points/.test(err));
}

// ---- nearest point and deviation
{
  const t = [0, 0, 0, 10, 0, 0, 0, 10, 0];
  const c = closestOnTriangle([2, 2, 5], t);
  check("nearest on a triangle: straight below inside it", near(c[0], 2) && near(c[1], 2) && near(c[2], 0));
  const e = closestOnTriangle([20, -5, 0], t);
  check("...outside past a corner: the corner", near(e[0], 10) && near(e[1], 0));
  const box = boxMesh([0, 0, 0], [10, 10, 10]);
  const grid = new TriangleGrid([box]);
  const pts = [5, 5, 10.2, 5, 5, -0.4, 5, 5, 5, 30, 5, 5];
  const d = deviations(pts, grid, 0.5);
  check("deviation: 0.2 above, 0.4 below, 5 inside, 20 out", near(d.d[0], 0.2) && near(d.d[1], 0.4) && near(d.d[2], 5) && near(d.d[3], 20), [...d.d]);
  check("...within 0.5: half; the most 20", near(d.within, 0.5) && near(d.max, 20));
  check("deviation CSV", deviationCsv(pts, d.d).split("\n")[1] === "5,5,10.2,0.2");
}

// ---- best fit and laying a scan on the bodies
{
  const ang = 0.3;
  const R = [Math.cos(ang), -Math.sin(ang), 0, Math.sin(ang), Math.cos(ang), 0, 0, 0, 1];
  const a: P3[] = [[0, 0, 0], [10, 0, 0], [0, 5, 0], [0, 0, 7], [3, 4, 5]];
  const b = a.map((p) => applyRigid({ r: R, t: [1, 2, 3] }, p));
  const fit = bestFit(a, b);
  const err = Math.max(...a.map((p, i) => Math.hypot(...applyRigid(fit, p).map((v, k) => v - b[i][k]))));
  check("best fit: a turn and shift found again", err < 1e-9, err);
  // A scan of a box's surface (points on its faces), turned and moved: laid back on it.
  const box = boxMesh([0, 0, 0], [40, 20, 10]);
  const grid = new TriangleGrid([box]);
  const scan: number[] = [];
  for (let i = 0; i <= 8; i++)
    for (let j = 0; j <= 4; j++) {
      scan.push(i * 5, j * 5, 10, i * 5, j * 5, 0);
      scan.push(i * 5, 0, j * 2.5, i * 5, 20, j * 2.5);
    }
  for (let j = 0; j <= 4; j++) for (let k = 0; k <= 4; k++) scan.push(0, j * 5, k * 2.5, 40, j * 5, k * 2.5);
  const off = { r: [Math.cos(0.1), -Math.sin(0.1), 0, Math.sin(0.1), Math.cos(0.1), 0, 0, 0, 1], t: [3, -2, 1] as P3 };
  const moved: number[] = [];
  for (let i = 0; i < scan.length; i += 3) moved.push(...applyRigid(off, scan, i));
  const before = deviations(moved, grid, 0.05);
  const m = alignToSurfaces(moved, grid, [20, 10, 5]);
  const back: number[] = [];
  for (let i = 0; i < moved.length; i += 3) back.push(...applyRigid(m, moved, i));
  const after = deviations(back, grid, 0.05);
  check("a turned and moved scan laid back on the box: all within 0.05 mm", after.within === 1 && before.within < 0.5, { before: before.rms, after: after.rms, max: after.max });
}

done();
