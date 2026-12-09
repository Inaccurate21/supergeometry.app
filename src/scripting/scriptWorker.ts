// Scripts run here, off the page (script.ts): a script cannot reach the page, and one that loops forever is
// stopped from outside (the worker ended).
import { runScript, type ScriptContext } from "./script";

self.onmessage = (e: MessageEvent<{ code: string; ctx: ScriptContext; stamp: string }>) => {
  try {
    self.postMessage({ result: runScript(e.data.code, e.data.ctx, e.data.stamp) });
  } catch (err) {
    // The line it failed on, where the engine says (the function's own two lines before the script's taken off).
    const stack = err instanceof Error ? (err.stack ?? "") : "";
    const m = /<anonymous>:(\d+):(\d+)/.exec(stack);
    self.postMessage({ error: err instanceof Error ? err.message : String(err), line: m ? Number(m[1]) - 3 : undefined });
  }
};
