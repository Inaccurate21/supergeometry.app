// Files for robot simulators and older 3D viewers, written from the bodies' meshes:
//
// - URDF (robotics): a link for every body, a joint for every assembly joint between two of them (a hinge turns, a
//   slide slides, the rest are held fixed), each link's mass and inertia from its mesh. Bodies no joint ties in are
//   fixed to the first link. Zipped with the meshes it points to (meshes/<name>.stl, in mm, scaled to metres).
// - VRML 97 (.wrl): the meshes with their colours, in metres, Y up (as the format has it).
//
// Plain functions of meshes and joints: the page gathers them (app.ts), these only write.

import type { Joint } from "../assembly/joints";

export interface RobotMesh {
  id: string;
  name: string;
  /** Flat x, y, z (mm), three to a corner. */
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
  color?: string;
  /** kg; missing: worked out at 1000 kg/m³ (water) from the mesh. */
  mass?: number | null;
}

type V = [number, number, number];

/** Volume (mm³), centre of mass (mm) and the inertia about it (kg·m², for `mass` kg) of a closed mesh. */
export function meshInertia(m: { positions: ArrayLike<number>; indices: ArrayLike<number> }, mass?: number | null): {
  volume: number;
  centre: V;
  mass: number;
  inertia: { ixx: number; iyy: number; izz: number; ixy: number; ixz: number; iyz: number };
} {
  const p = m.positions;
  const at = (i: number): V => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
  // Signed tetrahedra from the origin to each triangle: volume, first and second moments (canonical sums).
  let vol = 0;
  const c: V = [0, 0, 0];
  let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0;
  for (let t = 0; t + 2 < m.indices.length; t += 3) {
    const a = at(m.indices[t]), b = at(m.indices[t + 1]), d = at(m.indices[t + 2]);
    const v6 = a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0]);
    vol += v6 / 6;
    for (let k = 0; k < 3; k++) c[k] += (v6 / 24) * (a[k] + b[k] + d[k]);
    const s = (i: number, j: number) => (v6 / 120) * (a[i] * a[j] + b[i] * b[j] + d[i] * d[j] + (a[i] + b[i] + d[i]) * (a[j] + b[j] + d[j]));
    xx += s(0, 0); yy += s(1, 1); zz += s(2, 2); xy += s(0, 1); xz += s(0, 2); yz += s(1, 2);
  }
  if (vol < 0) ((vol = -vol), c.forEach((_, k) => (c[k] = -c[k])), (xx = -xx), (yy = -yy), (zz = -zz), (xy = -xy), (xz = -xz), (yz = -yz));
  const centre: V = vol > 0 ? [c[0] / vol, c[1] / vol, c[2] / vol] : [0, 0, 0];
  const kg = mass && mass > 0 ? mass : vol * 1e-9 * 1000;
  const rho = vol > 0 ? kg / vol : 0; // kg per mm³
  // About the centre (parallel axes), mm² → m².
  const [cx, cy, cz] = centre;
  const Sxx = xx - vol * cx * cx, Syy = yy - vol * cy * cy, Szz = zz - vol * cz * cz;
  const Sxy = xy - vol * cx * cy, Sxz = xz - vol * cx * cz, Syz = yz - vol * cy * cz;
  const k = rho * 1e-6;
  return {
    volume: vol,
    centre,
    mass: kg,
    inertia: { ixx: k * (Syy + Szz), iyy: k * (Sxx + Szz), izz: k * (Sxx + Syy), ixy: -k * Sxy, ixz: -k * Sxz, iyz: -k * Syz },
  };
}

const num = (v: number) => {
  const r = +v.toPrecision(9);
  return Object.is(r, -0) ? "0" : String(r);
};
const m3 = (v: V) => v.map((x) => num(x / 1000)).join(" ");
const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A name fit for a URDF link or a file: letters, digits and _ only, not starting with a digit, each its own. */
export function urdfNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((n) => {
    let base = n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").replace(/Ł/g, "L").replace(/[^A-Za-z0-9_]+/g, "_").replace(/^_+|_+$/g, "") || "part";
    if (/^[0-9]/.test(base)) base = "p_" + base;
    let out = base;
    for (let i = 2; used.has(out.toLowerCase()); i++) out = `${base}_${i}`;
    used.add(out.toLowerCase());
    return out;
  });
}

export interface UrdfResult {
  urdf: string;
  /** What each body's mesh file is called (meshes/<name>.stl), by body id. */
  files: Map<string, string>;
  /** Joints left fixed because URDF has no such kind, by their names. */
  heldFixed: string[];
}

/**
 * The robot: `ground` (or the first body) is the base link. Each joint makes the body it reaches a child of the one
 * it comes from; a link's frame sits at its joint's point, turned as the world is, so the joint's axis is written
 * as it is in the model and the mesh is put back where it was by the opposite shift.
 */
export function urdf(robot: string, meshes: RobotMesh[], joints: readonly Joint[], ground?: string): UrdfResult {
  const names = urdfNames(meshes.map((m) => m.name));
  const nameOf = new Map(meshes.map((m, i) => [m.id, names[i]]));
  const files = new Map(meshes.map((m, i) => [m.id, `${names[i]}.stl`]));
  const root = meshes.some((m) => m.id === ground) ? ground! : meshes[0]?.id;
  // The tree: from the root, each joint reaching a body not reached yet.
  const frame = new Map<string, V>([[root, [0, 0, 0]]]);
  const parentJoint: { j: Joint; parent: string; child: string }[] = [];
  const usable = joints.filter((j) => nameOf.has(j.a) && nameOf.has(j.b) && j.a !== j.b);
  for (let grew = true; grew; ) {
    grew = false;
    for (const j of usable) {
      const [from, to] = frame.has(j.a) && !frame.has(j.b) ? [j.a, j.b] : frame.has(j.b) && !frame.has(j.a) ? [j.b, j.a] : [null, null];
      if (!from || !to) continue;
      frame.set(to, [j.origin[0], j.origin[1], j.origin[2]] as V);
      parentJoint.push({ j, parent: from, child: to });
      grew = true;
    }
  }
  const out: string[] = [`<?xml version="1.0"?>`, `<robot name="${xml(urdfNames([robot])[0])}">`];
  for (const m of meshes) {
    const f = frame.get(m.id) ?? [0, 0, 0];
    const inr = meshInertia(m, m.mass);
    const back: V = [-f[0], -f[1], -f[2]];
    const com: V = [inr.centre[0] - f[0], inr.centre[1] - f[1], inr.centre[2] - f[2]];
    const i = inr.inertia;
    const geo = `<geometry><mesh filename="meshes/${files.get(m.id)}" scale="0.001 0.001 0.001"/></geometry>`;
    out.push(
      `  <link name="${nameOf.get(m.id)}">`,
      `    <inertial><origin xyz="${m3(com)}" rpy="0 0 0"/><mass value="${num(inr.mass)}"/>` +
        `<inertia ixx="${num(i.ixx)}" ixy="${num(i.ixy)}" ixz="${num(i.ixz)}" iyy="${num(i.iyy)}" iyz="${num(i.iyz)}" izz="${num(i.izz)}"/></inertial>`,
      `    <visual><origin xyz="${m3(back)}" rpy="0 0 0"/>${geo}` +
        (m.color ? `<material name="${nameOf.get(m.id)}_colour"><color rgba="${[1, 3, 5].map((k) => num(parseInt(m.color!.slice(k, k + 2), 16) / 255)).join(" ")} 1"/></material>` : "") +
        `</visual>`,
      `    <collision><origin xyz="${m3(back)}" rpy="0 0 0"/>${geo}</collision>`,
      `  </link>`,
    );
  }
  const heldFixed: string[] = [];
  const jointNames = urdfNames(parentJoint.map((p) => p.j.name || p.j.type));
  parentJoint.forEach(({ j, parent, child }, n) => {
    const pf = frame.get(parent)!;
    const cf = frame.get(child)!;
    const at: V = [cf[0] - pf[0], cf[1] - pf[1], cf[2] - pf[2]];
    const len = Math.hypot(...j.axis) || 1;
    const axis = j.axis.map((v) => num(v / len)).join(" ");
    let kind: string;
    let limit = "";
    if (j.type === "hinge") {
      const bounded = j.min !== undefined && j.max !== undefined;
      kind = bounded ? "revolute" : "continuous";
      if (bounded) limit = `<limit lower="${num((j.min! * Math.PI) / 180)}" upper="${num((j.max! * Math.PI) / 180)}" effort="10" velocity="1"/>`;
    } else if (j.type === "slide") {
      kind = "prismatic";
      limit = `<limit lower="${num((j.min ?? -100) / 1000)}" upper="${num((j.max ?? 100) / 1000)}" effort="10" velocity="0.1"/>`;
    } else if (j.type === "planar") kind = "planar";
    else {
      kind = "fixed";
      if (j.type !== "fixed") heldFixed.push(j.name || j.type);
    }
    out.push(
      `  <joint name="${jointNames[n]}" type="${kind}">` +
        `<parent link="${nameOf.get(parent)}"/><child link="${nameOf.get(child)}"/>` +
        `<origin xyz="${m3(at)}" rpy="0 0 0"/>` +
        (kind === "fixed" ? "" : `<axis xyz="${axis}"/>`) +
        limit +
        `</joint>`,
    );
  });
  // Bodies no joint reaches: held to the base where they are.
  const loose = meshes.filter((m) => !frame.has(m.id));
  const looseNames = urdfNames(loose.map((m) => `${nameOf.get(m.id)}_held`));
  loose.forEach((m, n) => out.push(`  <joint name="${looseNames[n]}" type="fixed"><parent link="${nameOf.get(root)}"/><child link="${nameOf.get(m.id)}"/><origin xyz="0 0 0" rpy="0 0 0"/></joint>`));
  out.push(`</robot>`, "");
  return { urdf: out.join("\n"), files, heldFixed };
}

/** The meshes as a VRML 97 world: in metres, Y up, each its own shape in its colour. */
export function vrml(meshes: { name: string; positions: ArrayLike<number>; indices: ArrayLike<number>; color?: string; opacity?: number }[]): string {
  const out = ["#VRML V2.0 utf8", "# superGeometry", "Transform {", "  rotation 1 0 0 -1.5707963", "  scale 0.001 0.001 0.001", "  children ["];
  for (const m of meshes) {
    const rgb = m.color ? [1, 3, 5].map((k) => num(parseInt(m.color!.slice(k, k + 2), 16) / 255)).join(" ") : "0.7 0.7 0.75";
    const pts: string[] = [];
    for (let i = 0; i + 2 < m.positions.length; i += 3) pts.push(`${num(m.positions[i])} ${num(m.positions[i + 1])} ${num(m.positions[i + 2])}`);
    const faces: string[] = [];
    for (let i = 0; i + 2 < m.indices.length; i += 3) faces.push(`${m.indices[i]} ${m.indices[i + 1]} ${m.indices[i + 2]} -1`);
    out.push(
      `    DEF ${urdfNames([m.name])[0]} Shape {`,
      `      appearance Appearance { material Material { diffuseColor ${rgb}${m.opacity !== undefined && m.opacity < 1 ? ` transparency ${num(1 - m.opacity)}` : ""} } }`,
      `      geometry IndexedFaceSet {`,
      `        solid TRUE creaseAngle 0.5`,
      `        coord Coordinate { point [ ${pts.join(", ")} ] }`,
      `        coordIndex [ ${faces.join(", ")} ]`,
      `      }`,
      `    }`,
    );
  }
  out.push("  ]", "}", "");
  return out.join("\n");
}

/** A mesh's triangles, as moreFormats.stlOfTriangles takes them. */
export function trianglesOf(m: { positions: ArrayLike<number>; indices: ArrayLike<number> }): number[][][] {
  const p = m.positions;
  const at = (i: number) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
  const out: number[][][] = [];
  for (let t = 0; t + 2 < m.indices.length; t += 3) out.push([at(m.indices[t]), at(m.indices[t + 1]), at(m.indices[t + 2])]);
  return out;
}

// ------------------------------------------------------------------ SDF and MJCF (the same tree as URDF)

interface RobotTree {
  names: Map<string, string>;
  files: Map<string, string>;
  root: string;
  /** Where each link's frame is (the joint's point that reaches it; the root at 0). */
  frame: Map<string, V>;
  edges: { j: Joint; parent: string; child: string }[];
}

function robotTree(meshes: RobotMesh[], joints: readonly Joint[], ground?: string): RobotTree {
  const n = urdfNames(meshes.map((m) => m.name));
  const names = new Map(meshes.map((m, i) => [m.id, n[i]]));
  const files = new Map(meshes.map((m, i) => [m.id, `${n[i]}.stl`]));
  const root = meshes.some((m) => m.id === ground) ? ground! : meshes[0]?.id;
  const frame = new Map<string, V>([[root, [0, 0, 0]]]);
  const edges: RobotTree["edges"] = [];
  const usable = joints.filter((j) => names.has(j.a) && names.has(j.b) && j.a !== j.b);
  for (let grew = true; grew; ) {
    grew = false;
    for (const j of usable) {
      const [from, to] = frame.has(j.a) && !frame.has(j.b) ? [j.a, j.b] : frame.has(j.b) && !frame.has(j.a) ? [j.b, j.a] : [null, null];
      if (!from || !to) continue;
      frame.set(to, [j.origin[0], j.origin[1], j.origin[2]] as V);
      edges.push({ j, parent: from, child: to });
      grew = true;
    }
  }
  // Bodies no joint reaches: held to the root where they are.
  for (const m of meshes) if (!frame.has(m.id)) (frame.set(m.id, [0, 0, 0]), edges.push({ j: { type: "fixed", name: `${names.get(m.id)}_held`, a: root, b: m.id, origin: [0, 0, 0], axis: [0, 0, 1] } as unknown as Joint, parent: root, child: m.id }));
  return { names, files, root, frame, edges };
}

const unitAxis = (j: Joint) => {
  const len = Math.hypot(...j.axis) || 1;
  return j.axis.map((v) => num(v / len)).join(" ");
};
const rgba = (c?: string) => (c ? `${[1, 3, 5].map((k) => num(parseInt(c.slice(k, k + 2), 16) / 255)).join(" ")} 1` : "0.7 0.7 0.7 1");

/** SDF 1.7 (simulators of the Gazebo kind): links posed in the model, joints by parent and child, meshes in metres. */
export function sdf(robot: string, meshes: RobotMesh[], joints: readonly Joint[], ground?: string): UrdfResult {
  const t = robotTree(meshes, joints, ground);
  const out = [`<?xml version="1.0"?>`, `<sdf version="1.7">`, `  <model name="${xml(urdfNames([robot])[0])}">`];
  for (const m of meshes) {
    const f = t.frame.get(m.id)!;
    const inr = meshInertia(m, m.mass);
    const i = inr.inertia;
    const geo = `<geometry><mesh><uri>meshes/${t.files.get(m.id)}</uri><scale>0.001 0.001 0.001</scale></mesh></geometry>`;
    const back = m3([-f[0], -f[1], -f[2]]);
    out.push(
      `    <link name="${t.names.get(m.id)}">`,
      `      <pose>${m3(f)} 0 0 0</pose>`,
      `      <inertial><pose>${m3([inr.centre[0] - f[0], inr.centre[1] - f[1], inr.centre[2] - f[2]])} 0 0 0</pose><mass>${num(inr.mass)}</mass>` +
        `<inertia><ixx>${num(i.ixx)}</ixx><ixy>${num(i.ixy)}</ixy><ixz>${num(i.ixz)}</ixz><iyy>${num(i.iyy)}</iyy><iyz>${num(i.iyz)}</iyz><izz>${num(i.izz)}</izz></inertia></inertial>`,
      `      <visual name="visual"><pose>${back} 0 0 0</pose>${geo}<material><diffuse>${rgba(m.color)}</diffuse></material></visual>`,
      `      <collision name="collision"><pose>${back} 0 0 0</pose>${geo}</collision>`,
      `    </link>`,
    );
  }
  if (t.root && ground) out.push(`    <joint name="ground" type="fixed"><parent>world</parent><child>${t.names.get(t.root)}</child></joint>`);
  const heldFixed: string[] = [];
  const jn = urdfNames(t.edges.map((e) => e.j.name || e.j.type));
  t.edges.forEach(({ j, parent, child }, k) => {
    let kind = "fixed";
    let limit = "";
    if (j.type === "hinge") {
      kind = "revolute";
      limit = j.min !== undefined && j.max !== undefined ? `<limit><lower>${num((j.min * Math.PI) / 180)}</lower><upper>${num((j.max * Math.PI) / 180)}</upper></limit>` : `<limit><lower>-1e16</lower><upper>1e16</upper></limit>`;
    } else if (j.type === "slide") {
      kind = "prismatic";
      limit = `<limit><lower>${num((j.min ?? -100) / 1000)}</lower><upper>${num((j.max ?? 100) / 1000)}</upper></limit>`;
    } else if (j.type === "ball") kind = "ball";
    else if (j.type !== "fixed") heldFixed.push(j.name || j.type);
    out.push(`    <joint name="${jn[k]}" type="${kind}"><parent>${t.names.get(parent)}</parent><child>${t.names.get(child)}</child>` + (kind === "revolute" || kind === "prismatic" ? `<axis><xyz>${unitAxis(j)}</xyz>${limit}</axis>` : "") + `</joint>`);
  });
  out.push(`  </model>`, `</sdf>`, "");
  return { urdf: out.join("\n"), files: t.files, heldFixed };
}

/** MJCF (MuJoCo-kind simulators): bodies nested along the joints, each joint inside the body it moves. */
export function mjcf(robot: string, meshes: RobotMesh[], joints: readonly Joint[], ground?: string): UrdfResult {
  const t = robotTree(meshes, joints, ground);
  const byId = new Map(meshes.map((m) => [m.id, m]));
  const heldFixed: string[] = [];
  const out = [`<mujoco model="${xml(urdfNames([robot])[0])}">`, `  <compiler angle="radian" meshdir="meshes"/>`, `  <asset>`];
  for (const m of meshes) out.push(`    <mesh name="${t.names.get(m.id)}" file="${t.files.get(m.id)}" scale="0.001 0.001 0.001"/>`);
  out.push(`  </asset>`, `  <worldbody>`);
  const body = (id: string, parentFrame: V, depth: number, j?: Joint) => {
    const m = byId.get(id)!;
    const f = t.frame.get(id)!;
    const pad = "  ".repeat(depth);
    const inr = meshInertia(m, m.mass);
    const i = inr.inertia;
    out.push(`${pad}<body name="${t.names.get(id)}" pos="${m3([f[0] - parentFrame[0], f[1] - parentFrame[1], f[2] - parentFrame[2]])}">`);
    if (!j && id === t.root && !ground) out.push(`${pad}  <freejoint/>`);
    if (j) {
      if (j.type === "hinge") out.push(`${pad}  <joint name="${xml(urdfNames([j.name || "hinge"])[0])}" type="hinge" axis="${unitAxis(j)}"${j.min !== undefined && j.max !== undefined ? ` limited="true" range="${num((j.min * Math.PI) / 180)} ${num((j.max * Math.PI) / 180)}"` : ""}/>`);
      else if (j.type === "slide") out.push(`${pad}  <joint name="${xml(urdfNames([j.name || "slide"])[0])}" type="slide" axis="${unitAxis(j)}" limited="true" range="${num((j.min ?? -100) / 1000)} ${num((j.max ?? 100) / 1000)}"/>`);
      else if (j.type === "ball") out.push(`${pad}  <joint name="${xml(urdfNames([j.name || "ball"])[0])}" type="ball"/>`);
      else if (j.type !== "fixed") heldFixed.push(j.name || j.type);
    }
    out.push(
      `${pad}  <inertial pos="${m3([inr.centre[0] - f[0], inr.centre[1] - f[1], inr.centre[2] - f[2]])}" mass="${num(inr.mass)}" fullinertia="${[i.ixx, i.iyy, i.izz, i.ixy, i.ixz, i.iyz].map(num).join(" ")}"/>`,
      `${pad}  <geom type="mesh" mesh="${t.names.get(id)}" pos="${m3([-f[0], -f[1], -f[2]])}" rgba="${rgba(m.color)}"/>`,
    );
    for (const e of t.edges) if (e.parent === id) body(e.child, f, depth + 1, e.j);
    out.push(`${pad}</body>`);
  };
  if (t.root) body(t.root, [0, 0, 0], 2);
  out.push(`  </worldbody>`, `</mujoco>`, "");
  return { urdf: out.join("\n"), files: t.files, heldFixed };
}
