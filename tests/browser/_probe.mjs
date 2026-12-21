import { chromium } from "playwright";
const b = await chromium.launch(); const p = await b.newPage();
p.on("console", m => m.type()==="error" && console.log("console:", m.text().slice(0,200)));
p.on("requestfailed", r => console.log("failed:", r.url().slice(0,120)));
const t=Date.now();
try { await p.goto("http://localhost:5179/", { waitUntil: "domcontentloaded", timeout: 30000 }); console.log("dom", Date.now()-t); await p.waitForLoadState("load",{timeout:60000}); console.log("load", Date.now()-t);} catch(e){ console.log("ERR", e.message.slice(0,200)); }
const pending = await p.evaluate(() => performance.getEntriesByType("resource").length); console.log("res", pending);
await b.close();
