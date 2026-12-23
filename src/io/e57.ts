// .e57 scans (the open laser-scanner exchange format): read the points of each scan in the file, cartesian or
// spherical, stored as floats or as scaled integers packed to any number of bits, each scan put where its pose says,
// in millimetres (the file holds metres). Points marked invalid are left out. Written from the format's published
// layout: 1024-byte pages each ending in a 4-byte check sum, an XML tree describing the data, and "compressed
// vector" sections of data packets holding one byte stream per field. Plain functions; tests/files14.test.ts runs them.

export interface E57Scan {
  name: string;
  points: Float64Array;
}

// ------------------------------------------------------------------ a small XML tree

interface XNode {
  tag: string;
  attrs: Record<string, string>;
  kids: XNode[];
  text: string;
}

export function parseXml(src: string): XNode {
  const root: XNode = { tag: "#root", attrs: {}, kids: [], text: "" };
  const stack = [root];
  const re = /<!\[CDATA\[([^]*?)\]\]>|<!--[^]*?-->|<\?[^]*?\?>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  for (let m; (m = re.exec(src)); ) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) top.text += m[1];
    else if (m[3]) {
      if (m[2]) {
        stack.pop();
        continue;
      }
      const attrs: Record<string, string> = {};
      for (const a of m[4].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = a[2] ?? a[3];
      const n: XNode = { tag: m[3], attrs, kids: [], text: "" };
      top.kids.push(n);
      if (!m[5]) stack.push(n);
    } else if (m[6] !== undefined) top.text += m[6].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  }
  return root;
}
const kid = (n: XNode | undefined, tag: string) => n?.kids.find((k) => k.tag === tag);
const num = (n: XNode | undefined, fallback = 0) => {
  const v = n ? Number(n.text.trim()) : NaN;
  return Number.isFinite(v) && n!.text.trim() !== "" ? v : fallback;
};

// ------------------------------------------------------------------ the file

const PAGE = 1024;

/** `n` bytes of the file read from logical offset `at` (the check sums at each page's end skipped). */
function logical(b: Uint8Array, physical: number, n: number): Uint8Array {
  const out = new Uint8Array(n);
  let got = 0;
  let at = physical;
  while (got < n) {
    const inPage = at % PAGE;
    if (inPage >= PAGE - 4) {
      at += PAGE - inPage;
      continue;
    }
    const take = Math.min(n - got, PAGE - 4 - inPage);
    if (at + take > b.length) throw new Error("the file is cut short");
    out.set(b.subarray(at, at + take), got);
    got += take;
    at += take;
  }
  return out;
}
/** A physical offset moved on by `n` logical bytes. */
function advance(physical: number, n: number): number {
  let at = physical;
  while (n > 0) {
    const room = PAGE - 4 - (at % PAGE);
    if (n < room) return at + n;
    n -= room;
    at += room + 4;
  }
  return at;
}

interface Field {
  name: string;
  kind: "float" | "int";
  bits: number;
  double: boolean;
  min: number;
  scale: number;
  offset: number;
}

function fieldsOf(proto: XNode): Field[] {
  return proto.kids.map((k) => {
    const t = k.attrs.type;
    if (t === "Float") {
      const double = (k.attrs.precision ?? "double") !== "single";
      return { name: k.tag, kind: "float" as const, bits: double ? 64 : 32, double, min: 0, scale: 1, offset: 0 };
    }
    if (t === "Integer" || t === "ScaledInteger") {
      const min = Number(k.attrs.minimum ?? (t === "Integer" ? -(2 ** 63) : -(2 ** 63)));
      const max = Number(k.attrs.maximum ?? 2 ** 63 - 1);
      const range = max - min;
      const bits = range <= 0 ? 0 : Math.ceil(Math.log2(range + 1));
      return { name: k.tag, kind: "int" as const, bits, double: false, min, scale: t === "ScaledInteger" ? Number(k.attrs.scale ?? 1) : 1, offset: t === "ScaledInteger" ? Number(k.attrs.offset ?? 0) : 0 };
    }
    throw new Error(`fields of type ${t} are not read`);
  });
}

/** One field's values out of its byte stream (bits packed from the lowest bit of each byte up). */
class BitReader {
  bytes: Uint8Array[] = [];
  total = 0;
  pos = 0;
  push(b: Uint8Array) {
    this.bytes.push(b);
    this.total += b.length;
  }
  private joined: Uint8Array | null = null;
  private all(): Uint8Array {
    if (!this.joined || this.joined.length !== this.total) {
      const j = new Uint8Array(this.total);
      let o = 0;
      for (const b of this.bytes) (j.set(b, o), (o += b.length));
      this.joined = j;
    }
    return this.joined;
  }
  left(bits: number): number {
    return bits ? Math.floor((this.total * 8 - this.pos) / bits) : Infinity;
  }
  read(f: Field, out: number[], n: number) {
    const b = this.all();
    if (f.kind === "float") {
      const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
      for (let i = 0; i < n; i++) {
        const byte = this.pos >> 3;
        out.push(f.double ? dv.getFloat64(byte, true) : dv.getFloat32(byte, true));
        this.pos += f.bits;
      }
      return;
    }
    for (let i = 0; i < n; i++) {
      let v = 0;
      let mul = 1;
      for (let got = 0; got < f.bits; ) {
        const byte = b[(this.pos + got) >> 3];
        const shift = (this.pos + got) & 7;
        const take = Math.min(8 - shift, f.bits - got);
        v += ((byte >> shift) & ((1 << take) - 1)) * mul;
        mul *= 2 ** take;
        got += take;
      }
      this.pos += f.bits;
      out.push((v + f.min) * f.scale + f.offset);
    }
  }
}

function readSection(b: Uint8Array, physical: number, count: number, fields: Field[]): number[][] {
  const head = logical(b, physical, 32);
  const dv = new DataView(head.buffer);
  if (head[0] !== 1) throw new Error("not a compressed vector section");
  const sectionLength = Number(dv.getBigUint64(8, true));
  let at = Number(dv.getBigUint64(16, true));
  const end = advance(physical, sectionLength);
  const streams = fields.map(() => new BitReader());
  const values: number[][] = fields.map(() => []);
  const drain = () => {
    const n = Math.min(count - values[0].length, ...fields.map((f, i) => streams[i].left(f.bits)));
    if (n > 0 && n !== Infinity) fields.forEach((f, i) => streams[i].read(f, values[i], n));
  };
  while (at < end && values[0].length < count) {
    const ph = logical(b, at, 6);
    const type = ph[0];
    const len = (ph[2] | (ph[3] << 8)) + 1;
    if (type === 1) {
      const p = logical(b, at, len);
      const pv = new DataView(p.buffer);
      const nStreams = pv.getUint16(4, true);
      let o = 6 + nStreams * 2;
      for (let s = 0; s < nStreams; s++) {
        const l = pv.getUint16(6 + s * 2, true);
        if (s < streams.length) streams[s].push(p.subarray(o, o + l));
        o += l;
      }
      drain();
    } else if (type !== 0 && type !== 2) throw new Error("a damaged data packet");
    at = advance(at, len);
  }
  drain();
  return values;
}

/** The scans in an .e57 file, each in millimetres, put where its pose says. */
export function readE57(b: Uint8Array): E57Scan[] {
  if (new TextDecoder().decode(b.subarray(0, 8)) !== "ASTM-E57") throw new Error("not an E57 file");
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const xmlAt = Number(dv.getBigUint64(24, true));
  const xmlLen = Number(dv.getBigUint64(32, true));
  const xml = parseXml(new TextDecoder().decode(logical(b, xmlAt, xmlLen)));
  const root = kid(xml, "e57Root");
  const scans: E57Scan[] = [];
  for (const scan of kid(root, "data3D")?.kids ?? []) {
    const pts = kid(scan, "points");
    const proto = kid(pts, "prototype");
    if (!pts || !proto) continue;
    const count = Number(pts.attrs.recordCount ?? 0);
    const fields = fieldsOf(proto);
    const values = readSection(b, Number(pts.attrs.fileOffset), count, fields);
    const col = (n: string) => values[fields.findIndex((f) => f.name === n)];
    const [x, y, z] = ["cartesianX", "cartesianY", "cartesianZ"].map(col);
    const [r, az, el] = ["sphericalRange", "sphericalAzimuth", "sphericalElevation"].map(col);
    const bad = col("cartesianInvalidState") ?? col("sphericalInvalidState");
    const pose = kid(scan, "pose");
    const q = kid(pose, "rotation");
    const t = kid(pose, "translation");
    const [w, qx, qy, qz] = [num(kid(q, "w"), 1), num(kid(q, "x")), num(kid(q, "y")), num(kid(q, "z"))];
    const tr = [num(kid(t, "x")), num(kid(t, "y")), num(kid(t, "z"))];
    // The rotation as a matrix (unit quaternion w, x, y, z).
    const R = [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - w * qz), 2 * (qx * qz + w * qy), 2 * (qx * qy + w * qz), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - w * qx), 2 * (qx * qz - w * qy), 2 * (qy * qz + w * qx), 1 - 2 * (qx * qx + qy * qy)];
    if (!(x && y && z) && !(r && az && el)) continue;
    const out: number[] = [];
    for (let i = 0; i < count; i++) {
      if (bad && bad[i] !== 0) continue;
      let p: number[];
      if (x && y && z) p = [x[i], y[i], z[i]];
      else {
        const c = Math.cos(el[i]);
        p = [r[i] * c * Math.cos(az[i]), r[i] * c * Math.sin(az[i]), r[i] * Math.sin(el[i])];
      }
      for (let k = 0; k < 3; k++) out.push((R[k * 3] * p[0] + R[k * 3 + 1] * p[1] + R[k * 3 + 2] * p[2] + tr[k]) * 1000);
    }
    scans.push({ name: kid(scan, "name")?.text.trim() || `Scan ${scans.length + 1}`, points: Float64Array.from(out) });
  }
  if (!scans.length) throw new Error("no points in it");
  return scans;
}

/** A picture the scanner took (a "2D image" of the file): its name, the picture's bytes as stored, and its size. */
export interface E57Image {
  name: string;
  type: "image/jpeg" | "image/png";
  data: Uint8Array;
  width: number;
  height: number;
  /** Which kind of camera model holds it: pinhole, spherical, cylindrical or a plain visual reference. */
  kind: string;
}

/**
 * The 2D images in an .e57 file (`images2D`): each kept as a JPEG or PNG blob in a camera "representation"; the blob's
 * section starts with a 16-byte header, then the picture.
 */
export function readE57Images(b: Uint8Array): E57Image[] {
  if (new TextDecoder().decode(b.subarray(0, 8)) !== "ASTM-E57") throw new Error("not an E57 file");
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const xml = parseXml(new TextDecoder().decode(logical(b, Number(dv.getBigUint64(24, true)), Number(dv.getBigUint64(32, true)))));
  const out: E57Image[] = [];
  for (const im of kid(kid(xml, "e57Root"), "images2D")?.kids ?? []) {
    for (const kind of ["pinholeRepresentation", "sphericalRepresentation", "cylindricalRepresentation", "visualReferenceRepresentation"]) {
      const rep = kid(im, kind);
      if (!rep) continue;
      const blob = kid(rep, "jpegImage") ?? kid(rep, "pngImage");
      if (!blob) continue;
      const len = Number(blob.attrs.length ?? 0);
      const at = Number(blob.attrs.fileOffset ?? 0);
      if (!(len > 0)) continue;
      out.push({
        name: kid(im, "name")?.text.trim() || `Image ${out.length + 1}`,
        type: blob.tag === "pngImage" ? "image/png" : "image/jpeg",
        data: logical(b, advance(at, 16), len),
        width: num(kid(rep, "imageWidth")),
        height: num(kid(rep, "imageHeight")),
        kind: kind.replace("Representation", ""),
      });
      break;
    }
  }
  return out;
}

// ------------------------------------------------------------------ writing (for tests: a file to read back)

/** CRC-32C (Castagnoli), the check sum at each page's end, big-endian. */
function crc32c(b: Uint8Array): number {
  let c = ~0;
  for (let i = 0; i < b.length; i++) {
    c ^= b[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0x82f63b78 : c >>> 1;
  }
  return ~c >>> 0;
}

/**
 * A small .e57 file: one scan, points in metres as doubles (or as scaled integers of `bits` bits), with an optional
 * pose (w, x, y, z rotation and a shift) and invalid points.
 */
export function writeE57(points: number[][], opts: { bits?: number; scale?: number; pose?: { q: number[]; t: number[] }; invalid?: number[]; images?: { name: string; png: Uint8Array; width: number; height: number }[] } = {}): Uint8Array {
  const n = points.length;
  const bits = opts.bits ?? 0;
  const scale = opts.scale ?? 1e-6;
  const lo = -(2 ** (bits - 1));
  const hi = 2 ** (bits - 1) - 1;
  const fieldXml = bits ? (a: string) => `<cartesian${a} type="ScaledInteger" minimum="${lo}" maximum="${hi}" scale="${scale}"/>` : (a: string) => `<cartesian${a} type="Float"/>`;
  // Byte streams: x, y, z, invalid (1 bit).
  const pack = (vals: number[], width: number, float: boolean): Uint8Array => {
    if (float) {
      const o = new Uint8Array(vals.length * 8);
      const d = new DataView(o.buffer);
      vals.forEach((v, i) => d.setFloat64(i * 8, v, true));
      return o;
    }
    const o = new Uint8Array(Math.ceil((vals.length * width) / 8));
    let pos = 0;
    for (const v of vals) {
      for (let k = 0; k < width; k++, pos++) if (Math.floor(v / 2 ** k) % 2) o[pos >> 3] |= 1 << (pos & 7);
    }
    return o;
  };
  const raw = (a: number) => points.map((p) => (bits ? Math.round(p[a] / scale) - lo : p[a]));
  const invalid = points.map((_, i) => (opts.invalid?.includes(i) ? 1 : 0));
  const streams = [pack(raw(0), bits, !bits), pack(raw(1), bits, !bits), pack(raw(2), bits, !bits), pack(invalid, 1, false)];
  const packetLen = 6 + streams.length * 2 + streams.reduce((s, x) => s + x.length, 0);
  const padded = packetLen + ((4 - (packetLen % 4)) % 4);
  if (padded > 65536) throw new Error("too many points for one packet");
  const packet = new Uint8Array(padded);
  const pv = new DataView(packet.buffer);
  packet[0] = 1;
  pv.setUint16(2, padded - 1, true);
  pv.setUint16(4, streams.length, true);
  let o = 6 + streams.length * 2;
  streams.forEach((s, i) => (pv.setUint16(6 + i * 2, s.length, true), packet.set(s, o), (o += s.length)));
  const pose = opts.pose
    ? `<pose type="Structure"><rotation type="Structure"><w type="Float">${opts.pose.q[0]}</w><x type="Float">${opts.pose.q[1]}</x><y type="Float">${opts.pose.q[2]}</y><z type="Float">${opts.pose.q[3]}</z></rotation><translation type="Structure"><x type="Float">${opts.pose.t[0]}</x><y type="Float">${opts.pose.t[1]}</y><z type="Float">${opts.pose.t[2]}</z></translation></pose>`
    : "";
  // Logical layout: header 48, section header 32, packet, then the XML.
  const sectionAt = 48;
  const dataAt = sectionAt + 32;
  // Each picture a blob section (16-byte header, then its bytes), after the points.
  const blobs: { at: number; png: Uint8Array }[] = [];
  let next = dataAt + padded;
  for (const im of opts.images ?? []) {
    blobs.push({ at: next, png: im.png });
    next += 16 + im.png.length;
    next += (4 - (next % 4)) % 4;
  }
  const xmlAtLogical = next;
  const toPhysical = (l: number) => Math.floor(l / (PAGE - 4)) * PAGE + (l % (PAGE - 4));
  const images = (opts.images ?? []).length
    ? `<images2D type="Vector">${(opts.images ?? []).map((im, i) => `<vectorChild type="Structure"><name type="String"><![CDATA[${im.name}]]></name><pinholeRepresentation type="Structure"><pngImage type="Blob" fileOffset="${toPhysical(blobs[i].at)}" length="${im.png.length}"/><imageWidth type="Integer">${im.width}</imageWidth><imageHeight type="Integer">${im.height}</imageHeight></pinholeRepresentation></vectorChild>`).join("")}</images2D>`
    : "";
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<e57Root type="Structure" xmlns="http://www.astm.org/COMMIT/E57/2010-e57-v1.0"><formatName type="String"><![CDATA[ASTM E57 3D Imaging Data File]]></formatName><versionMajor type="Integer">1</versionMajor><data3D type="Vector"><vectorChild type="Structure"><name type="String"><![CDATA[Test scan]]></name>${pose}<points type="CompressedVector" fileOffset="${toPhysical(sectionAt)}" recordCount="${n}"><prototype type="Structure">${fieldXml("X")}${fieldXml("Y")}${fieldXml("Z")}<cartesianInvalidState type="Integer" minimum="0" maximum="1"/></prototype><codecs type="Vector"/></points></vectorChild></data3D>${images}</e57Root>`;
  const xmlBytes = new TextEncoder().encode(xml);
  const logicalLen = xmlAtLogical + xmlBytes.length;
  const pages = Math.ceil(logicalLen / (PAGE - 4));
  const L = new Uint8Array(pages * (PAGE - 4));
  const lv = new DataView(L.buffer);
  L.set(new TextEncoder().encode("ASTM-E57"), 0);
  lv.setUint32(8, 1, true);
  lv.setBigUint64(16, BigInt(pages * PAGE), true);
  lv.setBigUint64(24, BigInt(toPhysical(xmlAtLogical)), true);
  lv.setBigUint64(32, BigInt(xmlBytes.length), true);
  lv.setBigUint64(40, BigInt(PAGE), true);
  L[sectionAt] = 1;
  lv.setBigUint64(sectionAt + 8, BigInt(32 + padded), true);
  lv.setBigUint64(sectionAt + 16, BigInt(toPhysical(dataAt)), true);
  L.set(packet, dataAt);
  for (const bl of blobs) {
    lv.setBigUint64(bl.at + 8, BigInt(16 + bl.png.length), true);
    L.set(bl.png, bl.at + 16);
  }
  L.set(xmlBytes, xmlAtLogical);
  const out = new Uint8Array(pages * PAGE);
  for (let p = 0; p < pages; p++) {
    const chunk = L.subarray(p * (PAGE - 4), (p + 1) * (PAGE - 4));
    out.set(chunk, p * PAGE);
    new DataView(out.buffer).setUint32(p * PAGE + PAGE - 4, crc32c(chunk), false);
  }
  return out;
}
