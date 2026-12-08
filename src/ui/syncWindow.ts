// File → Sync & send: a phone and a computer with the same projects, and a project sent from one to the other.
//
// - Pair: one device shows a QR code (and a code to type, for 15 minutes); the other scans it or types the code.
//   From then on both keep the same projects (src/sync/sync.ts), sealed so that the server cannot read them.
// - Send one project: a QR code / code for 15 minutes; the other device scans or types it and the project opens
//   there in a tab. No pairing needed.

import { tr } from "../i18n";
import { cleanCode, handOver, randomCode, randomSecret, siteLink, takeOver, HANDOVER_TTL } from "../sync/cloud";
import { onSyncChange, pairWith, patchSync, syncNow, syncState, unpair, type SyncHost } from "../sync/sync";
import { icons } from "./icons";
import { canScan, qrElement, scanQr } from "./qr";
import { textField } from "./textField";
import { el, textButton } from "./ui";

export interface SyncWindowHost {
  sync: SyncHost;
  /** The open project: its name, text and picture (null: nothing to send). */
  openProject(): { name: string; text: string; thumb?: string } | null;
  /** A project that came, kept and opened in a tab of its own. */
  received(p: { name: string; text: string; thumb?: string }): Promise<void>;
  toast(text: string, kind?: "error"): void;
}

/** What a QR code of ours says (a link to the app, with its part after # for it). */
export function readLink(text: string): { pair?: string; get?: string } | null {
  const m = text.match(/#sg-(pair|get)=([A-Za-z0-9_-]+)/);
  if (!m) return null;
  return m[1] === "pair" ? { pair: m[2] } : { get: m[2] };
}

const fmtCode = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;

export function showSync(host: SyncWindowHost, start?: { pair?: string; get?: string }): void {
  const back = el("div", "dialog-back");
  const box = el("div", "dialog sync-window");
  const head = el("div", "library-head");
  head.append(el("div", "panel-title", "Sync & send"));
  const closeBtn = el("button", "icon-btn library-close");
  closeBtn.title = "Close";
  closeBtn.innerHTML = icons.close;
  head.append(closeBtn);
  const body = el("div", "dialog-list sync-body");
  box.append(head, body);
  back.append(box);
  document.body.append(back);

  let scanning: { stop: () => void } | null = null;
  const stopScan = () => (scanning?.stop(), (scanning = null));
  const off = onSyncChange(() => !scanning && !showing && draw());
  let showing = false;
  const close = () => {
    stopScan();
    off();
    back.remove();
    window.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") (e.preventDefault(), close());
    e.stopPropagation();
  };
  window.addEventListener("keydown", onKey, true);
  closeBtn.addEventListener("click", close);
  back.addEventListener("pointerdown", (ev) => ev.target === back && close());

  const row = (...kids: HTMLElement[]) => {
    const r = el("div", "panel-buttons sync-row");
    r.append(...kids);
    return r;
  };
  const note = (t: string) => el("div", "dialog-note", t);
  const heading = (t: string) => el("div", "sync-heading", t);

  /** A QR code and the code to type, with how long they work. */
  const codeCard = (title: string, link: string, code: string | null) => {
    const card = el("div", "sync-card");
    card.append(heading(title), qrElement(link, 200));
    if (code) card.append(el("div", "sync-code", fmtCode(code)), note(tr("The code works for {0} minutes.").replace("{0}", String(HANDOVER_TTL / 60))));
    return card;
  };

  /** Scan a QR code or type a code; `use` gets what it says. */
  const askCode = (title: string, use: (v: { pair?: string; get?: string; code?: string }) => Promise<void>) => {
    stopScan();
    body.replaceChildren();
    body.append(heading(title));
    const cam = el("div", "qr-camera");
    const field = textField("sync-code-field");
    field.placeholder = "XXXX-XXXX";
    field.maxLength = 9;
    const go = textButton("OK", "", () => {
      const c = cleanCode(field.value);
      if (c.length !== 8) return host.toast("The code has 8 letters and digits", "error");
      stopScan();
      void use({ code: c });
    }, true);
    const backBtn = textButton("Back", "Esc", () => (stopScan(), draw()));
    body.append(cam, note("Or type the code shown on the other device:"), field, row(backBtn, go));
    if (canScan()) {
      const s = scanQr(cam);
      scanning = s;
      s.result.then(
        (text) => {
          scanning = null;
          if (!text) return;
          const v = readLink(text);
          if (!v) return host.toast("That QR code is not one of superGeometry's", "error");
          void use(v);
        },
        () => {
          scanning = null;
          cam.replaceChildren(note("The camera could not be used here - type the code instead."));
        },
      );
    } else cam.replaceChildren(note("No camera here - type the code instead."));
  };

  const busy = (t: string) => body.replaceChildren(el("div", "sync-busy", t));

  /** Pair with what a QR code or a code gave. */
  const pairFrom = async (v: { pair?: string; code?: string }) => {
    let secret = v.pair ?? null;
    if (!secret && v.code) {
      busy("Pairing…");
      try {
        secret = (await takeOver<{ secret: string }>("pair", v.code))?.secret ?? null;
      } catch (err) {
        host.toast((err as Error).message, "error");
        return draw();
      }
      if (!secret) {
        host.toast("Wrong code, or its time is up", "error");
        return draw();
      }
    }
    if (!secret) return draw();
    pairWith(secret);
    host.toast("Paired: projects sync now");
    draw();
    void runSync();
  };

  /** Receive a sent project. */
  const receive = async (v: { get?: string; code?: string }) => {
    const code = v.get ?? v.code;
    if (!code) return draw();
    busy("Receiving…");
    try {
      const p = await takeOver<{ name: string; text: string; thumb?: string }>("send", cleanCode(code));
      if (!p) {
        host.toast("Wrong code, or its time is up", "error");
        return draw();
      }
      await host.received(p);
      close();
    } catch (err) {
      host.toast((err as Error).message, "error");
      draw();
    }
  };

  const runSync = async () => {
    try {
      const r = await syncNow(host.sync);
      if (r.note) host.toast(`${tr("Sync")}: ${r.note}`);
    } catch (err) {
      host.toast((err as Error).message, "error");
    }
  };

  const draw = () => {
    stopScan();
    showing = false;
    body.replaceChildren();
    const s = syncState();
    // ---- this device's name
    const nameRow = el("label", "dialog-field");
    nameRow.append(el("span", "field-label", "This device"));
    const name = textField();
    name.value = s.device;
    name.maxLength = 40;
    name.addEventListener("change", () => patchSync({ device: name.value.trim() || s.device }));
    name.addEventListener("blur", () => patchSync({ device: name.value.trim() || s.device }));
    nameRow.append(name);

    // ---- sync
    body.append(heading("Sync between my devices"));
    if (!s.secret) {
      body.append(
        note("Pair this device with another one (a phone with a computer): from then on both have the same projects. They go sealed - the server keeps them but cannot read them."),
        row(
          textButton("Show a code to scan", "", () => {
            const secret = randomSecret();
            pairWith(secret);
            void showPairCode(secret);
          }, true),
          textButton("Scan or type a code", "", () => askCode("Scan the code shown on the other device", pairFrom)),
        ),
      );
    } else {
      const sw = el("button", `pop-row toggle-row${s.on ? " on" : ""}`);
      sw.append(el("span", "", "Sync on"), el("span", "switch"));
      sw.addEventListener("click", () => {
        patchSync({ on: !s.on });
        if (!s.on) void runSync();
      });
      const when = s.last ? new Date(s.last).toLocaleString() : tr("not yet");
      body.append(
        sw,
        note(`${tr("Last synced")}: ${when}${s.lastNote ? ` - ${s.lastNote}` : ""}`),
        row(
          textButton("Sync now", "", () => void runSync(), true),
          textButton("Pair another device", "", () => void showPairCode(s.secret!)),
          textButton("Unpair", "", () => {
            unpair();
            host.toast("Unpaired: the projects stay on this device");
          }),
        ),
        note("Changed on both devices before they synced: both are kept (one as \"name (device)\"). Deleted on one: deleted on the other; deleted elsewhere while changed here: kept here."),
      );
    }
    body.append(nameRow);

    // ---- send one
    body.append(heading("Send one project"));
    body.append(
      note("To any device, paired or not: it scans the QR code (or types the code) in File → Sync & send, and the project opens there."),
      row(
        textButton("Send the open project", "", () => void send(), true),
        textButton("Receive a project", "", () => askCode("Scan the code of the project sent", receive)),
      ),
    );
  };

  const showPairCode = async (secret: string) => {
    showing = true;
    body.replaceChildren();
    const code = randomCode();
    const link = siteLink(`sg-pair=${secret}`);
    const card = codeCard("On the other device: File → Sync & send → Scan or type a code", link, null);
    body.append(card, row(textButton("Done", "", () => draw(), true)));
    try {
      await handOver("pair", code, { secret });
      card.append(el("div", "sync-code", fmtCode(code)), note(tr("The code works for {0} minutes.").replace("{0}", String(HANDOVER_TTL / 60))));
    } catch (err) {
      card.append(note(`${tr("No code to type now")}: ${(err as Error).message}`));
    }
  };

  const send = async () => {
    const p = host.openProject();
    if (!p) return host.toast("Nothing to send yet: draw something first", "error");
    showing = true;
    busy("Sending…");
    const code = randomCode();
    try {
      await handOver("send", code, p);
    } catch (err) {
      host.toast((err as Error).message, "error");
      return draw();
    }
    body.replaceChildren(
      codeCard(tr("“{0}” is waiting: on the other device, File → Sync & send → Receive a project").replace("{0}", p.name), siteLink(`sg-get=${code}`), code),
      row(textButton("Done", "", () => draw(), true)),
    );
  };

  if (start?.pair) void pairFrom({ pair: start.pair });
  else if (start?.get) void receive({ get: start.get });
  else draw();
}
