// Projects shared between a user's devices (phone ↔ computer): More → Sync in the app.
//
// It only keeps bytes it cannot read. Every device encrypts a project before it is sent (AES-GCM, with a key that
// never leaves the devices: it is in the QR code or the code typed when they were paired), and names a "space" by a
// hash of that key - so a space's name says nothing, and nothing here could open what is in it.
//
// A space holds projects, each one blob: `<space>/<id>`, with its revision, when it was sent and its encrypted
// name in the blob's metadata. Big projects come in pieces (a function takes about 6 MB a request): put each piece
// (`op=piece`), then `op=commit` joins them - only if the project is still at the revision the device last saw
// (else 409: changed on another device meanwhile; the device keeps both). Read back in pieces too (`op=get&n=`).
//
// A one-off hand-over (Send to a device: a code for 15 minutes; pairing by a typed code) is a space of its own,
// with `ttl`: gone once read, or once its time is up.
//
//   GET    ?op=list&space=S                      → [{ id, rev, at, size, meta }]
//   GET    ?op=get&space=S&id=I&n=0              → bytes (piece n of 4 MB); x-rev, x-size, x-pieces
//   PUT    ?op=piece&space=S&id=I&tx=T&n=0       (body: the piece)
//   POST   ?op=commit&space=S&id=I&tx=T&pieces=N&base=R|new|any&meta=M[&ttl=s]   → { rev, at } | 409 { rev, at }
//   DELETE ?op=del&space=S&id=I

import { getStore } from "@netlify/blobs";

const PIECE = 4 * 1024 * 1024;
const MAX_PIECES = 32; // 128 MB a project
const MAX_TTL = 3600;
const SPACE = /^[a-f0-9]{64}$/;
const ID = /^[A-Za-z0-9_-]{1,80}$/;
const TX = /^[A-Za-z0-9]{8,40}$/;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, PUT, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Expose-Headers": "x-rev, x-size, x-pieces, x-at",
};
const json = (v, status = 200) => Response.json(v, { status, headers: cors });
const fail = (msg, status = 400) => json({ error: msg }, status);

const expired = (m) => m && m.expires && Date.now() > m.expires;

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  const q = new URL(req.url).searchParams;
  const op = q.get("op");
  const space = q.get("space") ?? "";
  if (!SPACE.test(space)) return fail("bad space");
  const store = getStore({ name: "sg-sync", consistency: "strong" });
  const id = q.get("id") ?? "";
  if (op !== "list" && !ID.test(id)) return fail("bad id");
  const key = `${space}/${id}`;

  if (op === "list" && req.method === "GET") {
    const { blobs } = await store.list({ prefix: `${space}/` });
    const out = [];
    for (const b of blobs) {
      const name = b.key.slice(space.length + 1);
      if (name.includes("/")) continue; // (pieces on their way)
      const m = (await store.getMetadata(b.key))?.metadata;
      if (!m) continue;
      if (expired(m)) {
        await store.delete(b.key);
        continue;
      }
      out.push({ id: name, rev: m.rev, at: m.at, size: m.size, meta: m.meta });
    }
    return json(out);
  }

  if (op === "get" && req.method === "GET") {
    const got = await store.getWithMetadata(key, { type: "arrayBuffer" });
    if (!got) return fail("not found", 404);
    if (expired(got.metadata)) {
      await store.delete(key);
      return fail("not found", 404);
    }
    const n = Math.max(0, Number(q.get("n") ?? 0) | 0);
    const bytes = got.data;
    const pieces = Math.max(1, Math.ceil(bytes.byteLength / PIECE));
    if (n >= pieces) return fail("no such piece");
    return new Response(bytes.slice(n * PIECE, (n + 1) * PIECE), {
      headers: { ...cors, "Content-Type": "application/octet-stream", "x-rev": String(got.metadata.rev), "x-size": String(bytes.byteLength), "x-pieces": String(pieces), "x-at": String(got.metadata.at) },
    });
  }

  if (op === "piece" && req.method === "PUT") {
    const tx = q.get("tx") ?? "";
    const n = Number(q.get("n"));
    if (!TX.test(tx) || !(n >= 0 && n < MAX_PIECES && Number.isInteger(n))) return fail("bad piece");
    const body = await req.arrayBuffer();
    if (body.byteLength > PIECE) return fail("piece too big", 413);
    await store.set(`${space}/up/${tx}/${n}`, body, { metadata: { at: Date.now() } });
    return json({ ok: true });
  }

  if (op === "commit" && req.method === "POST") {
    const tx = q.get("tx") ?? "";
    const pieces = Number(q.get("pieces"));
    const base = q.get("base") ?? "new";
    const meta = q.get("meta") ?? "";
    const ttl = Math.min(MAX_TTL, Math.max(0, Number(q.get("ttl") ?? 0) | 0));
    if (!TX.test(tx) || !(pieces >= 1 && pieces <= MAX_PIECES && Number.isInteger(pieces)) || meta.length > 1500) return fail("bad commit");
    const now = (await store.getMetadata(key))?.metadata;
    const live = now && !expired(now) ? now : null;
    // Changed on another device since this one last saw it: not written over (the device keeps both versions).
    if (base !== "any" && (base === "new" ? !!live : !live || String(live.rev) !== base)) return json({ rev: live?.rev ?? null, at: live?.at ?? null }, 409);
    const parts = [];
    for (let n = 0; n < pieces; n++) {
      const p = await store.get(`${space}/up/${tx}/${n}`, { type: "arrayBuffer" });
      if (!p) return fail(`piece ${n} missing`);
      parts.push(new Uint8Array(p));
    }
    const size = parts.reduce((s, p) => s + p.byteLength, 0);
    const all = new Uint8Array(size);
    let o = 0;
    for (const p of parts) all.set(p, o), (o += p.byteLength);
    const at = Date.now();
    const rev = (Number(live?.rev) || 0) + 1;
    await store.set(key, all.buffer, { metadata: { rev, at, size, meta, ...(ttl ? { expires: at + ttl * 1000 } : {}) } });
    for (let n = 0; n < pieces; n++) await store.delete(`${space}/up/${tx}/${n}`);
    return json({ rev, at });
  }

  if (op === "del" && req.method === "DELETE") {
    await store.delete(key);
    return json({ ok: true });
  }

  return fail("unknown request", 405);
};
