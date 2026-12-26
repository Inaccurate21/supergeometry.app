// The lattice (airflow.ts, solveLattice) on the graphics card, by WebGPU: the same steps in the same order, in single
// precision (what the flow is kept in anyway). A computer's or a phone's card has hundreds of small cores - a grid this
// size goes many times quicker there. Where the browser has no WebGPU, or the card turns out slower than the processor:
// null, and it is worked out the other way (latticeFast.ts).

import { AIRC, calmer, INLET, latticePlan, latticeStart, looksCalm, looksFast, momentsOf, rampAt, rampOf, SOLID, tailOf, TAU0, wentWild, wildOut, type LatticeInput, type LatticeOut } from "./airflow";
import { fanTable, mostFlux } from "./latticeParts";

// (The browser's own names for them, which TypeScript's list leaves out.)
declare const GPUShaderStage: { COMPUTE: number };
declare const GPUBufferUsage: { STORAGE: number; COPY_DST: number; COPY_SRC: number; UNIFORM: number; MAP_READ: number };
declare const GPUMapMode: { READ: number };

const CX = [0, 1, -1, 0, 0, 0, 0, 1, -1, 1, -1, 1, -1, 1, -1, 0, 0, 0, 0];
const CY = [0, 0, 0, 1, -1, 0, 0, 1, -1, -1, 1, 0, 0, 0, 0, 1, -1, 1, -1];
const CZ = [0, 0, 0, 0, 0, 1, -1, 0, 0, 0, 0, 1, -1, -1, 1, 1, -1, -1, 1];
const W = [1 / 3, ...Array(6).fill(1 / 18), ...Array(12).fill(1 / 36)] as number[];
const Q = W.map((_, q) => q);
/** The shader's number for a (whole or not) JavaScript one. */
const n = (v: number) => (Number.isInteger(v) ? `${v}.0` : String(v));
/** c·(x, y, z) written out for direction q. */
const along = (q: number, x: string, y: string, z: string) => [[CX[q], x], [CY[q], y], [CZ[q], z]].filter(([c]) => c).map(([c, v]) => `${(c as number) < 0 ? "-" : "+"}${v}`).join("").replace(/^\+/, "") || "0.0";

const HEAD = /* wgsl */ `
struct Set {
  nx: i32, ny: i32, nz: i32, M: u32,
  N: u32, others: u32, open: u32, regular: u32,
  wrap: u32, wrapX: u32, mix: u32, groups: u32,
  tau0: f32, cs2: f32, nuLam: f32, perLayer: f32,
  ahead: vec4f,
  fan: vec4f,
  thick: f32, all: f32, swirl: u32, blades: u32,
  omega: f32, gap: f32, tableFrom: f32, tableBy: f32,
  atWall: u32, atCut: u32, atIn: u32, atRoomRho: u32,
  atMix: u32, atFan: u32, atTable: u32, atRoom: u32,
}
struct Now { k: f32, sums: u32, mean: u32, at: u32 }
@group(0) @binding(0) var<uniform> P: Set;
@group(0) @binding(1) var<uniform> T: Now;
@group(0) @binding(2) var<storage, read> f: array<f32>;
@group(0) @binding(3) var<storage, read_write> g: array<f32>;
@group(0) @binding(4) var<storage, read> cell: array<u32>;
@group(0) @binding(5) var<storage, read> list: array<u32>;
@group(0) @binding(6) var<storage, read> geo: array<f32>;
@group(0) @binding(7) var<storage, read_write> sums: array<f32>;
@group(0) @binding(8) var<storage, read_write> mean: array<f32>;
const SQ2 = 1.4142135623730951;
`;

/** The cubes with air alone round them: each direction written out. */
const PLAIN = `${HEAD}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= P.N) { return; }
  let t = cell[i];
  if ((t & 4u) == 0u) { return; }
  let M = P.M;
  let sx = 1;
  let sy = P.nx;
  let sz = P.nx * P.ny;
  // (At a side of a box wrapped round: its neighbour is at the far one.)
  let yb = select(-sy, sy * (P.ny - 1), (t & 8u) != 0u);
  let yf = select(sy, -sy * (P.ny - 1), (t & 16u) != 0u);
  let zb = select(-sz, sz * (P.nz - 1), (t & 32u) != 0u);
  let zf = select(sz, -sz * (P.nz - 1), (t & 64u) != 0u);
  let c = i32(i);
${Q.map((q) => `  let p${q} = f[${q}u * M + u32(c ${CX[q] ? (CX[q] > 0 ? "- sx" : "+ sx") : ""} ${CY[q] ? (CY[q] > 0 ? "+ yb" : "+ yf") : ""} ${CZ[q] ? (CZ[q] > 0 ? "+ zb" : "+ zf") : ""})];`).join("\n")}
  let rho = ${Q.map((q) => `p${q}`).join(" + ")};
  let ux = (${Q.filter((q) => CX[q]).map((q) => `${CX[q] > 0 ? "+" : "-"} p${q}`).join(" ").slice(2)}) / rho;
  let uy = (${Q.filter((q) => CY[q]).map((q) => `${CY[q] > 0 ? "+" : "-"} p${q}`).join(" ").slice(2)}) / rho;
  let uz = (${Q.filter((q) => CZ[q]).map((q) => `${CZ[q] > 0 ? "+" : "-"} p${q}`).join(" ").slice(2)}) / rho;
  let u2 = 1.5 * (ux * ux + uy * uy + uz * uz);
${Q.map((q) => (q ? `  let c${q} = 3.0 * (${along(q, "ux", "uy", "uz")}); let e${q} = ${n(W[q])} * rho * (1.0 + c${q} + 0.5 * c${q} * c${q} - u2);` : `  let e0 = ${n(W[0])} * rho * (1.0 - u2);`)).join("\n")}
${Q.slice(1).map((q) => `  let n${q} = p${q} - e${q};`).join("\n")}
  let pxx = ${Q.filter((q) => CX[q]).map((q) => `n${q}`).join(" + ")};
  let pyy = ${Q.filter((q) => CY[q]).map((q) => `n${q}`).join(" + ")};
  let pzz = ${Q.filter((q) => CZ[q]).map((q) => `n${q}`).join(" + ")};
  let pxy = n7 + n8 - n9 - n10;
  let pxz = n11 + n12 - n13 - n14;
  let pyz = n15 + n16 - n17 - n18;
  let S = sqrt(pxx * pxx + pyy * pyy + pzz * pzz + 2.0 * (pxy * pxy + pxz * pxz + pyz * pyz));
  var eddy = P.cs2;
  if (P.mix != 0u) { eddy = geo[P.atMix + i]; }
  let tau = 0.5 * (P.tau0 + sqrt(P.tau0 * P.tau0 + (18.0 * SQ2 * eddy * S) / rho));
  let om = 1.0 / tau;
  if (P.regular != 0u) {
    let a = 1.0 - om;
    let hi = 2.0 / 3.0;
    let lo = -1.0 / 3.0;
${Q.map((q) => `    g[${q}u * M + i] = e${q} + a * ${n(W[q] * 4.5)} * (${CX[q] ? "hi" : "lo"} * pxx + ${CY[q] ? "hi" : "lo"} * pyy + ${CZ[q] ? "hi" : "lo"} * pzz${CX[q] * CY[q] ? ` ${CX[q] * CY[q] > 0 ? "+" : "-"} 2.0 * pxy` : ""}${CX[q] * CZ[q] ? ` ${CX[q] * CZ[q] > 0 ? "+" : "-"} 2.0 * pxz` : ""}${CY[q] * CZ[q] ? ` ${CY[q] * CZ[q] > 0 ? "+" : "-"} 2.0 * pyz` : ""});`).join("\n")}
  } else {
${Q.map((q) => `    g[${q}u * M + i] = p${q} - om * (p${q} - e${q});`).join("\n")}
  }
}
`;

const DIRS = `
const C = array<vec3i, 19>(${Q.map((q) => `vec3i(${CX[q]}, ${CY[q]}, ${CZ[q]})`).join(", ")});
const WT = array<f32, 19>(${W.map(n).join(", ")});
fn feq(q: u32, rho: f32, u: vec3f) -> f32 {
  let cu = 3.0 * dot(vec3f(C[q]), u);
  return WT[q] * rho * (1.0 + cu + 0.5 * cu * cu - 1.5 * dot(u, u));
}
`;

/** The cubes by a wall, let in, a fan's (the same as airflow.ts's loop over \`others\`). */
const OTHERS = `${HEAD}${DIRS}
var<workgroup> part: array<array<f32, 5>, 64>;

fn opp(q: u32) -> u32 { return select(((q - 1u) ^ 1u) + 1u, 0u, q == 0u); }

fn friction(u: f32, yc: f32) -> f32 {
  if (u < 1e-12) { return 0.0; }
  let nu = P.nuLam;
  let y = max(yc, 0.5);
  var ut = sqrt((nu * u) / y);
  if ((y * ut) / nu > 11.06) {
    ut = (u * 0.41) / log(9.8 * 11.06);
    for (var k = 0; k < 14; k++) {
      let lg = log((9.8 * y * ut) / nu);
      let next = max(1e-12, ut - ((ut * lg) / 0.41 - u) / ((lg + 1.0) / 0.41));
      let stop = abs(next - ut) < 1e-6 * ut;
      ut = next;
      if (stop) { break; }
    }
  }
  return ut * ut;
}

fn one(n: u32) -> array<f32, 5> {
  var sum = array<f32, 5>(0.0, 0.0, 0.0, 0.0, 0.0);
  let O = P.others;
  let i = list[n];
  let M = P.M;
  let kind = cell[i] & 3u;
  if (kind == ${INLET}u) {
    let a = P.atIn + 4u * list[5u * O + n];
    let u = vec3f(geo[a], geo[a + 1u], geo[a + 2u]) * T.k;
    var r0 = geo[a + 3u];
    let src = list[4u * O + n];
    if (src > 0u) {
      r0 = 0.0;
      for (var q = 0u; q < 19u; q++) { r0 += f[q * M + src - 1u]; }
    }
    for (var q = 0u; q < 19u; q++) { g[q * M + i] = feq(q, r0, u); }
    return sum;
  }
  let size = vec3i(P.nx, P.ny, P.nz);
  let at = vec3i(i32(i) % P.nx, (i32(i) / P.nx) % P.ny, i32(i) / (P.nx * P.ny));
  let cut = list[3u * O + n];
  var pop: array<f32, 19>;
  var rho = 0.0;
  var m = vec3f(0.0);
  var e = vec3f(0.0);
  for (var q = 0u; q < 19u; q++) {
    var s = at - C[q];
    if (P.wrapX != 0u) { s.x = (s.x + P.nx) % P.nx; }
    if (P.wrap != 0u) {
      s.y = (s.y + P.ny) % P.ny;
      s.z = (s.z + P.nz) % P.nz;
    }
    let j = u32(s.x + P.nx * (s.y + P.ny * s.z));
    var v = 0.0;
    if ((cell[j] & 3u) == ${SOLID}u) {
      let p = opp(q);
      let fp = f[p * M + i];
      v = fp;
      if (cut > 0u) {
        let d = geo[P.atCut + 19u * (cut - 1u) + q];
        if (d >= 0.0) {
          if (d < 0.5) {
            var a = at + C[q];
            if (P.wrapX != 0u) { a.x = (a.x + P.nx) % P.nx; }
            if (P.wrap != 0u) {
              a.y = (a.y + P.ny) % P.ny;
              a.z = (a.z + P.nz) % P.nz;
            }
            if (all(a >= vec3i(0)) && all(a < size)) {
              let b = u32(a.x + P.nx * (a.y + P.ny * a.z));
              if ((cell[b] & 3u) == ${AIRC}u) { v = 2.0 * d * fp + (1.0 - 2.0 * d) * f[p * M + b]; }
            }
          } else { v = fp / (2.0 * d) + ((2.0 * d - 1.0) / (2.0 * d)) * f[q * M + i]; }
        }
      }
      e += vec3f(C[p]) * (fp + v);
    } else { v = f[q * M + j]; }
    pop[q] = v;
    rho += v;
    m += v * vec3f(C[q]);
  }
  var u = m / rho;
  let fk = list[2u * O + n];
  let pushed = fk > 0u;
  let fanF = sums[0];
  let dir = P.fan.xyz;
  var F = fanF * dir;
  if (pushed) {
    let a = P.atFan + 8u * (fk - 1u);
    let round = vec3f(geo[a], geo[a + 1u], geo[a + 2u]);
    if (P.blades != 0u) {
      let ua = dot(u, dir);
      let wt = P.omega * geo[a + 3u] - dot(u, round);
      let phi = atan2(ua, wt);
      let al = geo[a + 4u] - phi;
      let aa = abs(al);
      var keeps = geo[a + 6u];
      if (P.gap > 0.0) { keeps *= endLift(geo[a + 7u], sin(phi)); }
      var cl = 0.0;
      if (aa < 0.21) { cl = 2.0 * 3.14159265358979 * al; } else { cl = sign(al) * 1.1 * abs(sin(2.0 * al)) * select(-1.0, 1.0, aa < 1.5707963267949); }
      cl *= keeps;
      let cd = 0.02 + 1.8 * sin(al) * sin(al);
      let push = 0.5 * rho * (ua * ua + wt * wt) * geo[a + 5u] * T.k;
      let fa = push * (cl * cos(phi) - cd * sin(phi));
      let ft = push * (cl * sin(phi) + cd * cos(phi));
      F = fa * dir + ft * round;
      sum[4] = fa;
    } else if (P.swirl != 0u) {
      let sl = length(round);
      let uAx = max(0.0, sums[1] / P.perLayer);
      if (sl > 0.0) { F += min(1.0, uAx * sl) * fanF * round / sl; }
    }
    u += F / (2.0 * rho);
  }
  var eq: array<f32, 19>;
  var d3 = vec3f(0.0); // xx yy zz
  var o3 = vec3f(0.0); // xy xz yz
  for (var q = 0u; q < 19u; q++) {
    let v = feq(q, rho, u);
    eq[q] = v;
    let ne = pop[q] - v;
    let c = vec3f(C[q]);
    d3 += c * c * ne;
    o3 += vec3f(c.x * c.y, c.x * c.z, c.y * c.z) * ne;
  }
  let S = sqrt(dot(d3, d3) + 2.0 * dot(o3, o3));
  var eddy = P.cs2;
  if (P.mix != 0u) { eddy = geo[P.atMix + i]; }
  var tau = 0.5 * (P.tau0 + sqrt(P.tau0 * P.tau0 + (18.0 * SQ2 * eddy * S) / rho));
  let wk = list[O + n];
  var law = false;
  var lawT2 = 0.0;
  var lt = vec3f(0.0);
  var w0 = 0u;
  if (wk > 0u) {
    w0 = P.atWall + 10u * (wk - 1u);
    let no = vec3f(geo[w0], geo[w0 + 1u], geo[w0 + 2u]);
    lt = u - dot(u, no) * no;
    var ur = length(lt);
    var yr = geo[w0 + 4u];
    law = true;
    let far = i32(geo[w0 + 5u]);
    if (far >= 0) {
      var r = 0.0;
      var a = vec3f(0.0);
      for (var q = 0u; q < 19u; q++) {
        let v = f[q * M + u32(far)];
        r += v;
        a += v * vec3f(C[q]);
      }
      let an = dot(a, no) / r;
      ur = sqrt(max(0.0, dot(a, a) / (r * r) - an * an));
      yr = geo[w0 + 6u];
      if (P.ahead.w > 0.0) {
        let tt = P.ahead.xyz - dot(P.ahead.xyz, no) * no;
        if (length(tt) > 0.3 && dot(a, tt) / r <= 0.0) { law = false; }
      }
    }
    if (law) { lawT2 = friction(ur, yr); }
    tau = max(tau, 0.5 + 3.0 * 0.41 * sqrt(lawT2) * (max(geo[w0 + 4u], 0.5) + 0.5));
    let tl = length(lt);
    if (tl > 1e-12 && P.regular != 0u && law) {
      let e0 = lt / tl;
      let k = (-tau / (tau - 0.5)) * rho * lawT2;
      let pt = vec3f(d3.x * e0.x + o3.x * e0.y + o3.y * e0.z, o3.x * e0.x + d3.y * e0.y + o3.z * e0.z, o3.y * e0.x + o3.z * e0.y + d3.z * e0.z);
      let dk = k - dot(no, pt);
      d3 += 2.0 * dk * no * e0;
      o3 += dk * vec3f(no.x * e0.y + no.y * e0.x, no.x * e0.z + no.z * e0.x, no.y * e0.z + no.z * e0.y);
    }
  }
  let om = 1.0 / tau;
  var extra = vec3f(0.0);
  if (law) {
    let no = vec3f(geo[w0], geo[w0 + 1u], geo[w0 + 2u]);
    let d = e - rho * vec3f(geo[w0 + 7u], geo[w0 + 8u], geo[w0 + 9u]);
    let ut = length(lt);
    var drag = 0.0;
    if (ut > 1e-12) { drag = (rho * lawT2 * geo[w0 + 3u]) / ut; }
    extra = d - dot(d, no) * no - drag * lt;
    e -= extra;
  }
  for (var q = 0u; q < 19u; q++) {
    let c = vec3f(C[q]);
    var v = 0.0;
    if (P.regular != 0u) {
      let ne = WT[q] * 4.5 * (dot(c * c - vec3f(1.0 / 3.0), d3) + 2.0 * (c.x * c.y * o3.x + c.x * c.z * o3.y + c.y * c.z * o3.z));
      v = eq[q] + (1.0 - om) * ne;
      if (pushed) { v -= (1.0 - om) * 1.5 * WT[q] * dot(c, F); }
    } else { v = pop[q] - om * (pop[q] - eq[q]); }
    if (pushed) { v += (1.0 - om / 2.0) * WT[q] * dot(3.0 * (c - u) + 9.0 * dot(c, u) * c, F); }
    if (law && q > 0u) { v += 3.0 * WT[q] * dot(c, extra); }
    g[q * M + i] = v;
  }
  if (pushed) { sum[3] = rho * dot(u, dir); }
  sum[0] = e.x;
  sum[1] = e.y;
  sum[2] = e.z;
  return sum;
}

fn endLift(past: f32, sinPhi: f32) -> f32 { return END_LIFT; }

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u, @builtin(workgroup_id) w: vec3u, @builtin(local_invocation_index) li: u32) {
  if (id.x < P.others) { part[li] = one(id.x); } else { part[li] = array<f32, 5>(0.0, 0.0, 0.0, 0.0, 0.0); }
  workgroupBarrier();
  if (li == 0u && T.sums != 0u) {
    var t = array<f32, 5>(0.0, 0.0, 0.0, 0.0, 0.0);
    for (var k = 0u; k < 64u; k++) { for (var a = 0u; a < 5u; a++) { t[a] += part[k][a]; } }
    for (var a = 0u; a < 5u; a++) { sums[8u + T.at * P.groups * 5u + w.x * 5u + a] = t[a]; }
  }
}
`;

/** The cubes open to the room, after the others: as the air next to them (latticeStep.ts, openStep). */
const ROOM = `${HEAD}${DIRS}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let k = id.x;
  if (k >= P.open) { return; }
  let i = list[P.atRoom + 8u * k];
  let c = list[P.atRoom + 8u * k + 1u];
  var u = vec3f(0.0);
  for (var a = 0u; a < c; a++) {
    let j = list[P.atRoom + 8u * k + 2u + a];
    var r = 0.0;
    var m = vec3f(0.0);
    for (var q = 0u; q < 19u; q++) {
      let v = g[q * P.M + j];
      r += v;
      m += v * vec3f(C[q]);
    }
    u += m / r;
  }
  u /= f32(c);
  let rho = geo[P.atRoomRho + k];
  for (var q = 0u; q < 19u; q++) { g[q * P.M + i] = feq(q, rho, u); }
}
`;

/** Each cube's density (less 1: finer so) and speed added to their sums. */
const MEAN = `${HEAD}${DIRS}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= P.N || (cell[i] & 3u) == ${SOLID}u) { return; }
  var r = 0.0;
  var m = vec3f(0.0);
  for (var q = 0u; q < 19u; q++) {
    let v = g[q * P.M + i];
    r += v - WT[q];
    m += v * vec3f(C[q]);
  }
  mean[4u * i] += r;
  mean[4u * i + 1u] += m.x / (1.0 + r);
  mean[4u * i + 2u] += m.y / (1.0 + r);
  mean[4u * i + 3u] += m.z / (1.0 + r);
}
`;

/** The fan's flux from the groups' sums, and its push for the next step. */
const FAN = `${HEAD}
@compute @workgroup_size(1)
fn main() {
  var flux = 0.0;
  var ax = 0.0;
  for (var k = 0u; k < P.groups; k++) {
    let o = 8u + T.at * P.groups * 5u + k * 5u;
    flux += sums[o + 3u];
    ax += sums[o + 4u];
  }
  flux /= P.thick;
  sums[1] = flux;
  if (P.blades != 0u) {
    sums[0] = ax / P.all;
    return;
  }
  let x = clamp((flux - P.tableFrom) / P.tableBy, 0.0, 4095.0);
  let k = min(4094u, u32(x));
  let a = geo[P.atTable + k];
  let b = geo[P.atTable + k + 1u];
  sums[0] += 0.05 * ((a + (x - f32(k)) * (b - a)) * T.k - sums[0]);
}
`;

/** The fastest air in each group of cubes (its speed squared), and their density (no number: the flow is lost). */
const FAST = `${HEAD}${DIRS}
var<workgroup> v2: array<vec2f, 64>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u, @builtin(workgroup_id) w: vec3u, @builtin(local_invocation_index) li: u32) {
  let i = id.x;
  v2[li] = vec2f(0.0);
  if (i < P.N && (cell[i] & 3u) != ${SOLID}u) {
    var r = 0.0;
    var m = vec3f(0.0);
    for (var q = 0u; q < 19u; q++) {
      let v = g[q * P.M + i];
      r += v;
      m += v * vec3f(C[q]);
    }
    v2[li] = vec2f(dot(m, m) / (r * r), r);
  }
  workgroupBarrier();
  if (li == 0u) {
    var t = vec2f(0.0);
    for (var k = 0u; k < 64u; k++) { t = vec2f(max(t.x, v2[k].x), t.y + v2[k].y); }
    sums[8u + 2u * w.x] = t.x;
    sums[9u + 2u * w.x] = t.y;
  }
}
`;

/** What the loss at a blade's end leaves of its lift (blades.ts, endLift). */
const END_LIFT = "1.0 - P.gap * (1.0 - 0.6366197723675814 * acos(min(1.0, exp(-past / max(1e-3, abs(sinPhi))))))";

type Card = { device: GPUDevice; name: string; soft: boolean; pipes: Record<"plain" | "others" | "room" | "mean" | "fan" | "fast", GPUComputePipeline>; layout: GPUBindGroupLayout };
let card: Card | null | undefined;

/** The graphics card made ready (once); null where there is none for this. `soft`: one only made up by the processor too (tests). */
async function getCard(soft: boolean): Promise<Card | null> {
  if (card !== undefined) return card && (soft || !card.soft) ? card : null;
  card = null;
  const gpu = (navigator as Navigator & { gpu?: GPU }).gpu;
  if (!gpu) return null;
  // (Older phones have the plainer kind: enough for this.)
  const adapter = (await gpu.requestAdapter({ powerPreference: "high-performance" })) ?? (await gpu.requestAdapter({ powerPreference: "high-performance", featureLevel: "compatibility" } as GPURequestAdapterOptions));
  if (!adapter) return null;
  const info = adapter.info;
  const isSoft = !!(info as { isFallbackAdapter?: boolean }).isFallbackAdapter || /swiftshader|llvmpipe|basic render/i.test(`${info.architecture} ${info.device} ${info.description}`);
  if (isSoft && !soft) return null;
  const { maxStorageBufferBindingSize, maxBufferSize } = adapter.limits;
  const device = await adapter.requestDevice({ requiredLimits: { maxStorageBufferBindingSize, maxBufferSize } });
  void device.lost.then(() => (card = undefined));
  const V = GPUShaderStage.COMPUTE;
  const layout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: V, buffer: { type: "uniform" } },
      { binding: 1, visibility: V, buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: 16 } },
      ...[2, 3, 4, 5, 6, 7, 8].map((binding) => ({ binding, visibility: V, buffer: { type: (binding === 3 || binding > 6 ? "storage" : "read-only-storage") as GPUBufferBindingType } })),
    ],
  });
  const pl = device.createPipelineLayout({ bindGroupLayouts: [layout] });
  const make = (code: string) => device.createComputePipelineAsync({ layout: pl, compute: { module: device.createShaderModule({ code }), entryPoint: "main" } });
  const [plain, others, room, mean, fan, fast] = await Promise.all([PLAIN, OTHERS.replace("END_LIFT", END_LIFT), ROOM, MEAN, FAN, FAST].map(make));
  const name = [info.vendor, info.architecture].filter(Boolean).join(" ") || "GPU";
  return (card = { device, name, soft: isSoft, layout, pipes: { plain, others, room, mean, fan, fast } });
}

/** A step's own numbers lie this far apart (the least a uniform's place may move by). */
const APART = 256;
/** Slower than this (cubes moved on per second) and the processor's cores do as well. */
const TOO_SLOW = 40e6;

/**
 * The lattice on the graphics card; null where there is none, the grid does not fit it, or it is no quicker than the
 * processor. `said`: the card's name, once it is known to go on there.
 */
export async function solveOnGpu(inp: LatticeInput, said: (name: string) => void, soft = false): Promise<LatticeOut | null> {
  const c = await getCard(soft);
  if (!c) return null;
  const { device, pipes, layout } = c;
  const [nx, ny, nz] = inp.dims;
  const N = nx * ny * nz;
  const plan = latticePlan(inp);
  const { M, others } = plan;
  if (19 * M * 4 > Math.min(device.limits.maxStorageBufferBindingSize, device.limits.maxBufferSize) || N / 64 > 65000) return null;
  const O = others.length, groups = Math.max(1, Math.ceil(O / 64)), R = plan.room.at.length;
  // What each cube is: its kind, whether the quick step does it, and at which sides of a box wrapped round it lies.
  const cell = Uint32Array.from(inp.kind);
  for (const { list } of plan.quick)
    for (const i of list) {
      const y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
      cell[i] |= 4 | (y === 0 ? 8 : 0) | (y === ny - 1 ? 16 : 0) | (z === 0 ? 32 : 0) | (z === nz - 1 ? 64 : 0);
    }
  // The others' list, six columns: the cube; its place (from 1) among the walls, the fan's, the cut links; the cube an
  // inlet takes its density from (from 1); an inlet's place. Then the cubes open to the room: eight each.
  const list = new Uint32Array(6 * O + 8 * R + 1);
  // (Numbers of all kinds one after another, each kind from its own place on. A cube's number fits a single: up to 2²⁴.)
  const atWall = 0, wall = plan.wallGeo;
  const cuts: number[] = [], ins: number[] = [];
  others.forEach((i, k) => {
    list[k] = i;
    if (plan.wallK) list[O + k] = plan.wallK[i] + 1;
    if (plan.fanMask) list[2 * O + k] = plan.fanMask[i];
    if (inp.kind[i] === INLET) {
      list[4 * O + k] = inp.inRho ? Math.max(0, inp.inRho[i] + 1) : 0;
      list[5 * O + k] = ins.length / 4;
      ins.push(inp.inU![3 * i], inp.inU![3 * i + 1], inp.inU![3 * i + 2], inp.openRho ? inp.openRho[i] : 1);
    } else if (inp.walls && Q.some((q) => inp.walls![q * N + i] >= 0)) {
      list[3 * O + k] = cuts.length / 19 + 1;
      for (const q of Q) cuts.push(inp.walls[q * N + i]);
    }
  });
  const { room } = plan;
  room.at.forEach((i, k) => {
    const at = 6 * O + 8 * k, next = room.next.slice(room.first[k], room.first[k + 1]);
    list.set([i, next.length, ...next], at);
  });
  const fan = inp.fan;
  const fans: number[] = [];
  if (fan)
    fan.cells.forEach((_, k) => {
      const b = fan.blades, w = b?.round ?? fan.swirl;
      fans.push(...(w ? [w[3 * k], w[3 * k + 1], w[3 * k + 2]] : [0, 0, 0]), ...(b ? [b.r[k], b.beta[k], b.share[k], b.row ? b.row[k] : 1, b.past ? b.past[k] : 0] : [0, 0, 0, 1, 0]));
    });
  const curve = fan ? fanTable(fan.force, mostFlux(fan)) : { table: new Float64Array(0), from: 0, by: 1 };
  const atCut = wall.length, atIn = atCut + cuts.length, atRoomRho = atIn + ins.length, atMix = atRoomRho + R, atFan = atMix + (inp.mix2 ? N : 0), atTable = atFan + fans.length;
  const all = new Float32Array(Math.max(1, atTable + curve.table.length));
  all.set(wall, 0);
  all.set(cuts, atCut);
  all.set(ins, atIn);
  all.set(room.rho, atRoomRho);
  if (inp.mix2) all.set(inp.mix2, atMix);
  all.set(fans, atFan);
  all.set(curve.table, atTable);

  const tau0 = inp.tau0 ?? TAU0;
  const set = new ArrayBuffer(160), si = new Uint32Array(set), sf = new Float32Array(set);
  si.set([nx, ny, nz, M, N, O, R, inp.regular ? 1 : 0, inp.wrap ? 1 : 0, inp.wrapX ? 1 : 0, inp.mix2 ? 1 : 0, groups], 0);
  sf.set([tau0, 0.17 * 0.17, (tau0 - 0.5) / 3, fan ? (fan.all ?? fan.cells.length) / fan.thick : 1], 12);
  sf.set(inp.attachedAlong ? [...inp.attachedAlong, 1] : [0, 0, 0, 0], 16);
  sf.set(fan ? [...fan.dir, 1] : [0, 0, 0, 0], 20);
  sf.set(fan ? [fan.thick, fan.all ?? fan.cells.length] : [1, 1], 24);
  si.set([fan?.swirl && !fan.blades ? 1 : 0, fan?.blades ? 1 : 0], 26);
  sf.set([fan?.blades?.omega ?? 0, fan?.blades?.open ?? 0, curve.from, curve.by], 28);
  si.set([atWall, atCut, atIn, atRoomRho], 32);
  si.set([atMix, atFan, atTable, 6 * O], 36);

  const { ramp, tail } = { ramp: rampOf(inp), tail: tailOf(inp) };
  const BATCH = 256;
  const made: GPUBuffer[] = [];
  const buffer = (size: number, usage: number, data?: ArrayBufferView) => {
    const b = device.createBuffer({ size: Math.max(16, Math.ceil(size / 4) * 4), usage });
    made.push(b);
    if (data) device.queue.writeBuffer(b, 0, data as BufferSource);
    return b;
  };
  const { STORAGE, COPY_DST, COPY_SRC, UNIFORM, MAP_READ } = GPUBufferUsage;
  try {
    const flowSize = 19 * M * 4;
    let F: Float32Array = new Float32Array(19 * M), G: Float32Array = new Float32Array(19 * M);
    latticeStart(inp, plan, F, G);
    const a = buffer(flowSize, STORAGE | COPY_DST | COPY_SRC, F), b = buffer(flowSize, STORAGE | COPY_DST | COPY_SRC, G);
    F = G = new Float32Array(0);
    const P = buffer(160, UNIFORM | COPY_DST, new Uint8Array(set));
    const T = buffer(BATCH * APART, UNIFORM | COPY_DST);
    const kinds = buffer(4 * N, STORAGE | COPY_DST, cell), lists = buffer(list.byteLength, STORAGE | COPY_DST, list), geos = buffer(all.byteLength, STORAGE | COPY_DST, all);
    // (The groups' sums of a batch of steps when they are read back, of one step otherwise; or the fastest air's.)
    const sumSize = 4 * (8 + Math.max((tail || fan ? BATCH : 1) * groups * 5, 2 * Math.ceil(N / 64)));
    const sums = buffer(sumSize, STORAGE | COPY_DST | COPY_SRC, new Float32Array(sumSize / 4));
    const meanSize = tail ? 16 * N : 16;
    const mean = buffer(meanSize, STORAGE | COPY_SRC);
    const readSums = buffer(sumSize, MAP_READ | COPY_DST);
    const bind = (from: GPUBuffer, to: GPUBuffer) =>
      device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: P } }, { binding: 1, resource: { buffer: T, size: 16 } }, ...[from, to, kinds, lists, geos, sums, mean].map((x, k) => ({ binding: k + 2, resource: { buffer: x } }))] });
    const binds = [bind(a, b), bind(b, a)];
    /** Read back: copied to a buffer the page can look into. */
    const read = async (from: GPUBuffer, size: number, into?: GPUBuffer): Promise<Float32Array<ArrayBuffer>> => {
      const to = into ?? device.createBuffer({ size, usage: MAP_READ | COPY_DST });
      const enc = device.createCommandEncoder();
      enc.copyBufferToBuffer(from, 0, to, 0, size);
      device.queue.submit([enc.finish()]);
      await to.mapAsync(GPUMapMode.READ, 0, size);
      const out = new Float32Array(to.getMappedRange(0, size).slice(0));
      to.unmap();
      if (!into) to.destroy();
      return out;
    };
    const settled = calmer();
    const forces: LatticeOut["forces"] = [];
    let turn = 0, avgN = 0, s = 0, many = 8, stopped = false, known = false;
    const now = new ArrayBuffer(BATCH * APART), ni = new Uint32Array(now), nf = new Float32Array(now);
    const plainGroups = Math.ceil(N / 64);
    let warm = 0;
    while (s < inp.steps && !stopped) {
      // As many steps at once as the card does in some 50 ms (a page that uses it too stays smooth), up to where the
      // flow is looked at.
      let e = s;
      const last = Math.min(inp.steps, s + many);
      while (e < last) if ((e++, looksFast(inp, e - 1) || looksCalm(inp, e - 1, ramp))) break;
      const from = s, count = e - s;
      const reads = tail > 0 && e > inp.steps - tail;
      const enc = device.createCommandEncoder();
      const pass = enc.beginComputePass();
      for (let k = 0; k < count; k++, s++) {
        const counting = tail > 0 && s >= inp.steps - tail, o = (k * APART) / 4;
        const averaged = counting && (inp.steps - 1 - s) % 4 === 0;
        nf[o] = rampAt(s, ramp);
        ni[o + 1] = fan || counting ? 1 : 0;
        ni[o + 2] = averaged ? 1 : 0;
        ni[o + 3] = k;
        const go = (p: GPUComputePipeline, n: number) => {
          pass.setPipeline(p);
          pass.setBindGroup(0, binds[turn], [k * APART]);
          pass.dispatchWorkgroups(n);
        };
        go(pipes.plain, plainGroups);
        if (O) go(pipes.others, groups);
        if (R) go(pipes.room, Math.ceil(R / 64));
        if (averaged) (avgN++, go(pipes.mean, plainGroups));
        if (fan) go(pipes.fan, 1);
        if (k < count - 1) turn = 1 - turn;
      }
      pass.end();
      device.queue.writeBuffer(T, 0, now, 0, count * APART);
      const t0 = performance.now();
      device.queue.submit([enc.finish()]);
      if (reads) {
        const v = await read(sums, sumSize, readSums);
        for (let k = 0; k < count; k++) {
          if (from + k < inp.steps - tail) continue;
          const F3: [number, number, number] = [0, 0, 0];
          for (let w = 0; w < groups; w++) for (let q = 0; q < 3; q++) F3[q] += v[8 + (k * groups + w) * 5 + q];
          forces.push(F3);
        }
      } else await device.queue.onSubmittedWorkDone();
      const ms = performance.now() - t0;
      inp.progress?.(s / inp.steps);
      if (!known) {
        // (The first go is the card waking up: judged by the next ones.)
        if (++warm === 3) {
          if (!soft && (N * count * 1000) / ms < TOO_SLOW && ms > 4) return null;
          known = true;
          said(c.name);
        }
      }
      many = Math.max(4, Math.min(BATCH, Math.round(many * Math.min(3, Math.max(0.3, 50 / Math.max(1, ms))))));
      const end = s - 1;
      if (looksFast(inp, end)) {
        const enc2 = device.createCommandEncoder(), p2 = enc2.beginComputePass();
        // (The fan's state is kept: its sums start after it.)
        p2.setPipeline(pipes.fast);
        p2.setBindGroup(0, binds[turn], [0]);
        p2.dispatchWorkgroups(plainGroups);
        p2.end();
        device.queue.submit([enc2.finish()]);
        const v = await read(sums, sumSize, readSums);
        let most = 0;
        for (let k = 0; k < plainGroups; k++) {
          const r = v[9 + 2 * k], m = v[8 + 2 * k];
          if (!Number.isFinite(r) || !Number.isFinite(m)) most = NaN;
          else if (m > most) most = m;
        }
        if (wentWild(inp, most)) return wildOut(end, most);
      }
      turn = 1 - turn;
      if (looksCalm(inp, end, ramp) && settled(inp.settle!(await read(turn ? b : a, flowSize), M))) stopped = true;
    }
    if (!known) said(c.name);
    const rho = new Float32Array(N), u = new Float32Array(3 * N);
    if (avgN) {
      const v = await read(mean, meanSize);
      for (const i of plan.notSolid) {
        rho[i] = 1 + v[4 * i] / avgN;
        for (let k = 0; k < 3; k++) u[3 * i + k] = v[4 * i + 1 + k] / avgN;
      }
    } else {
      const v = await read(turn ? b : a, flowSize);
      for (const i of plan.notSolid) {
        const [r, x, y, z] = momentsOf(v, M, i);
        rho[i] = r;
        u.set([x, y, z], 3 * i);
      }
    }
    for (const i of plan.notSolid) if (!Number.isFinite(rho[i]) || !Number.isFinite(u[3 * i])) throw new Error("the card's numbers are lost");
    if (!fan) return { rho, u, forces, steps: s };
    const v = await read(sums, sumSize, readSums);
    return { rho, u, forces, steps: s, fan: { flux: v[1], force: v[0] } };
  } finally {
    made.forEach((x) => x.destroy());
  }
}
