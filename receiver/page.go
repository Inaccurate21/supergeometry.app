package main

// The receiver's page (http://127.0.0.1:47800/, only from this computer): the QR code to pair a phone, where files go
// and what opens them. Polish or English, as the browser is set.
const page = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>superGeometry</title>
<style>
body{font:15px/1.45 system-ui,sans-serif;margin:0;background:#1d2026;color:#e8eaee}
main{max-width:760px;margin:0 auto;padding:24px}
h1{font-size:22px;margin:0 0 4px} h2{font-size:16px;margin:24px 0 8px}
.card{background:#272b33;border-radius:10px;padding:16px;margin:12px 0}
.row{display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap}
img{background:#fff;border-radius:8px;width:240px;height:240px}
input[type=text]{width:100%;box-sizing:border-box;background:#1d2026;color:#e8eaee;border:1px solid #444b57;border-radius:6px;padding:7px}
button{background:#3a7bd5;color:#fff;border:0;border-radius:6px;padding:8px 12px;font:inherit;cursor:pointer;margin:4px 4px 0 0}
button.plain{background:#3a404b}
.muted{color:#9aa3b0;font-size:13px} .ok{color:#7bd88f} .bad{color:#ff8a80}
table{width:100%;border-collapse:collapse;font-size:13px} td{padding:4px 6px;border-top:1px solid #353a44}
label{display:block;margin:8px 0}
</style></head><body><main>
<h1>superGeometry – <span data-t="title"></span></h1>
<div class="muted" data-t="what"></div>
<div class="card row">
 <img id="qr" alt="QR">
 <div style="flex:1;min-width:260px">
  <h2 style="margin-top:0" data-t="pair"></h2>
  <div data-t="pairHow"></div>
  <p class="muted"><span data-t="addr"></span> <b id="addr"></b></p>
  <p class="muted" data-t="firewall"></p>
 </div>
</div>
<div class="card">
 <h2 style="margin-top:0" data-t="files"></h2>
 <label><span data-t="folder"></span><input type="text" id="folder"></label>
 <label><input type="checkbox" id="open"> <span data-t="openIt"></span></label>
 <label><span data-t="program"></span><input type="text" id="program" data-p="programHint"></label>
 <button class="plain" id="pick" data-t="pick"></button>
 <button id="save" data-t="save"></button> <span id="saved" class="ok"></span>
 <label style="margin-top:14px"><input type="checkbox" id="autostart"> <span data-t="autostart"></span></label>
</div>
<div class="card">
 <h2 style="margin-top:0" data-t="recent"></h2>
 <table id="recent"></table>
</div>
<div class="card">
 <button class="plain" id="newkey" data-t="newkey"></button>
 <button class="plain" id="quit" data-t="quit"></button>
 <p class="muted" id="ver"></p>
</div>
</main>
<script>
const T = {
 pl: {title:"odbiornik", what:"Odbiera pliki STEP i 3MF wysłane z aplikacji superGeometry na telefonie w tej samej sieci Wi-Fi i otwiera je w slicerze. Nic nie idzie przez internet.",
  pair:"Sparuj telefon", pairHow:"W aplikacji na telefonie: zębatka › Jednostki i siatka › Komputer w tej sieci › Ustaw… › Zeskanuj kod QR komputera. Raz wystarczy.",
  addr:"Adres tego komputera:", firewall:"Jeśli system zapyta o zaporę: zezwól w sieciach prywatnych (domowych).",
  files:"Odebrane pliki", folder:"Folder na pliki", openIt:"Otwieraj od razu", program:"Program, w którym otwierać (puste: ten, którym system otwiera pliki .step / .3mf)", programHint:"ścieżka do programu",
  pick:"Wybierz program…", save:"Zapisz", savedOk:"Zapisane", autostart:"Uruchamiaj razem z systemem", recent:"Ostatnio odebrane", none:"Jeszcze nic.",
  newkey:"Nowy klucz (trzeba będzie sparować telefony od nowa)", quit:"Zakończ odbiornik", sureKey:"Na pewno? Sparowane telefony przestaną wysyłać, dopóki nie zeskanują nowego kodu.", bye:"Odbiornik zakończony. Uruchomisz go znowu z menu Start / Programów albo z aplikacji.",
  opened:"otwarty", saved:"zapisany", version:"Wersja"},
 en: {title:"receiver", what:"Takes STEP and 3MF files sent from the superGeometry app on a phone in the same Wi-Fi network and opens them in the slicer. Nothing goes over the internet.",
  pair:"Pair a phone", pairHow:"In the app on the phone: gear › Units & grid › Computer in this network › Set up… › Scan the computer's QR code. Once is enough.",
  addr:"This computer's address:", firewall:"If the system asks about the firewall: allow it on private (home) networks.",
  files:"Files received", folder:"Folder for the files", openIt:"Open them at once", program:"Program to open them in (empty: the one the system opens .step / .3mf files with)", programHint:"the program's path",
  pick:"Choose a program…", save:"Save", savedOk:"Saved", autostart:"Start with the system", recent:"Received lately", none:"Nothing yet.",
  newkey:"New key (phones must pair again)", quit:"Quit the receiver", sureKey:"Sure? Paired phones stop sending until they scan the new code.", bye:"The receiver has stopped. Start it again from the system's menu or from the app.",
  opened:"opened", saved:"saved", version:"Version"}
};
const L = (navigator.language || "en").toLowerCase().startsWith("pl") ? T.pl : T.en;
document.documentElement.lang = L === T.pl ? "pl" : "en";
document.querySelectorAll("[data-t]").forEach(e => e.textContent = L[e.dataset.t]);
document.querySelectorAll("[data-p]").forEach(e => e.placeholder = L[e.dataset.p]);
const $ = id => document.getElementById(id);
const post = (u, b) => fetch(u, {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify(b || {})}).then(r => r.json());
function pair() {
 $("qr").src = "/v1/pair.png?" + Date.now();
 fetch("/v1/pair").then(r => r.json()).then(p => $("addr").textContent = (p.addresses.join(", ") || "?") + " : " + p.port);
}
function show(s) {
 $("folder").value = s.folder; $("program").value = s.program; $("open").checked = s.open; $("autostart").checked = s.autostart;
 $("ver").textContent = L.version + " " + s.version;
 const t = $("recent"); t.textContent = "";
 if (!s.recent || !s.recent.length) { t.insertRow().insertCell().textContent = L.none; return; }
 for (const r of s.recent) {
  const row = t.insertRow();
  row.insertCell().textContent = r.at; row.insertCell().textContent = r.name; row.insertCell().textContent = r.from;
  const c = row.insertCell(); c.textContent = r.ok ? (r.note === "opened" ? L.opened : L.saved) : r.note; c.className = r.ok ? "ok" : "bad";
 }
}
const load = () => fetch("/v1/settings").then(r => r.json()).then(show);
$("save").onclick = () => post("/v1/settings", {folder: $("folder").value, program: $("program").value, open: $("open").checked}).then(s => { show(s); $("saved").textContent = L.savedOk; setTimeout(() => $("saved").textContent = "", 2000); });
$("autostart").onchange = () => post("/v1/settings", {autostart: $("autostart").checked}).then(show);
$("pick").onclick = () => post("/v1/pick").then(r => { if (r.program) $("program").value = r.program; else if (r.error) alert(r.error); });
$("newkey").onclick = () => { if (confirm(L.sureKey)) post("/v1/newkey").then(pair); };
$("quit").onclick = () => post("/v1/quit").then(() => { document.querySelector("main").textContent = L.bye; });
pair(); load(); setInterval(load, 4000);
</script></body></html>
`
