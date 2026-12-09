// Standard parts: every kind and size builds, sizes as the tables say.
import { after, check, done, volume } from "./kit";
import { BEARING, HEX, SOCKET, WASHER, sizesOf, stdName, type StdKind } from "../src/doc/stdParts";
import type { Feature } from "../src/doc/types";

const part = (kind: StdKind, size: string, length?: number): Feature => ({ id: "S", name: "S", type: "stdPart", kind, size, length, plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] } }) as Feature;

let built = 0;
let failed: string[] = [];
for (const kind of ["hexBolt", "socketScrew", "hexNut", "washer", "bearing", "dowel"] as StdKind[]) {
  for (const size of sizesOf(kind)) {
    const r = await after([part(kind, size, 20)], "S");
    if (r.err || !(volume(r.body) > 0)) failed.push(`${kind} ${size}: ${r.err}`);
    else built++;
  }
}
check(`every kind and size builds (${built})`, failed.length === 0, failed);

{
  const h = HEX.find((x) => x.size === "M8")!;
  const r = await after([part("hexBolt", "M8", 30)], "S");
  const hexArea = ((3 * Math.sqrt(3)) / 2) * (h.s / Math.sqrt(3)) ** 2;
  check("M8×30 hex bolt: head + shank", Math.abs(volume(r.body) - (hexArea * h.k + Math.PI * 16 * 30)) < 0.5, volume(r.body));
  const bb = r.body!.boundingBox.bounds;
  check("…head on the plane, shank 30 below it", Math.abs(bb[1][2] - h.k) < 1e-6 && Math.abs(bb[0][2] + 30) < 1e-6, bb);
}
{
  const s = SOCKET.find((x) => x.size === "M6")!;
  const r = await after([part("socketScrew", "M6", 16)], "S");
  const socket = ((3 * Math.sqrt(3)) / 2) * (s.s / Math.sqrt(3)) ** 2 * s.t;
  check("M6×16 socket head screw: head less its hex socket, shank", Math.abs(volume(r.body) - (Math.PI * 25 * 6 - socket + Math.PI * 9 * 16)) < 0.5, volume(r.body));
}
{
  const w = WASHER.find((x) => x.size === "M10")!;
  const r = await after([part("washer", "M10")], "S");
  check("M10 washer: a ring", Math.abs(volume(r.body) - (Math.PI / 4) * (w.d2 ** 2 - w.d1 ** 2) * w.h) < 0.05, volume(r.body));
}
{
  const b = BEARING.find((x) => x.size === "608")!;
  const r = await after([part("bearing", "608")], "S");
  const bb = r.body!.boundingBox.bounds;
  check("608 bearing: 22 across, 7 wide", Math.abs(bb[1][0] - bb[0][0] - b.D) < 1e-6 && Math.abs(bb[1][2] - bb[0][2] - b.B) < 1e-6, bb);
}
{
  const r = await after([part("dowel", "Ø6", 20)], "S");
  check("Ø6×20 dowel, its middle on the plane", Math.abs(volume(r.body) - Math.PI * 9 * 20) < 0.05 && Math.abs(r.body!.boundingBox.bounds[0][2] + 10) < 1e-6);
  const bad = await after([part("hexBolt", "M7", 20)], "S");
  check("an unknown size is refused", /no hex bolt M7/.test(bad.err ?? ""), bad.err);
  const noLen = await after([part("hexBolt", "M8", 0)], "S");
  check("no length: refused", /length/.test(noLen.err ?? ""), noLen.err);
}
check("names as a parts list has them", stdName("hexBolt", "M8", 30) === "Hex bolt M8×30" && stdName("bearing", "608") === "Ball bearing 608");
done();
