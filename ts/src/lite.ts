/** LynkOmni Lite in the browser (LITE UPDATE, master blueprint section 96; catalog/lite.v1.json, core/lite.py the reference).
 *  Light mode switches on by itself on a weak device and the person's own choice wins. The hosted copy of the app (web/litesite.mjs)
 *  installs from the browser, opens without internet, updates by itself and fetches a language only when the person chooses it;
 *  opened as one file, every language is already inside and there is nothing to install. The device's facts are never sent. */
import { LITE } from "./lite.generated.js";

export type LiteChoice = "auto" | "on" | "off";
export interface LiteFacts { memory_gb?: number; cores?: number; touch?: boolean; save_data?: boolean; network?: string; storage_mb?: number }
export interface LiteState { on: boolean; why: string }
/** Why this device counts as weak, or null. A fact the browser does not tell counts as fine. */
export function weakDevice(f: LiteFacts): string | null {
  const w = LITE.weak, found: Record<string, boolean> = {
    data: f.save_data === true,
    memory: f.memory_gb ? f.memory_gb <= w.memory_gb_max : Boolean(f.touch && f.cores && f.cores <= w.touch_cores_max),
    network: (w.networks as readonly string[]).includes(f.network ?? ""),
    storage: f.storage_mb !== undefined && f.storage_mb < w.storage_mb_min,
  };
  return w.order.find((k) => found[k]) ?? null;
}
export function lightMode(f: LiteFacts, choice: LiteChoice = "auto"): LiteState {
  if (choice !== "auto") return { on: choice === "on", why: "choice" };
  const why = weakDevice(f);
  return { on: why !== null, why: why ?? "fast" };
}
export const liteChoice = (v: unknown): LiteChoice => ((LITE.choices as readonly unknown[]).includes(v) ? (v as LiteChoice) : "auto");
/** What this browser says about its device; the free space arrives a moment later (ts/src/storage.ts freeSpace). */
export function deviceFacts(): LiteFacts {
  const n = (typeof navigator === "undefined" ? {} : navigator) as { deviceMemory?: number; hardwareConcurrency?: number; maxTouchPoints?: number; connection?: { saveData?: boolean; effectiveType?: string } };
  return { ...(n.deviceMemory ? { memory_gb: n.deviceMemory } : {}), ...(n.hardwareConcurrency ? { cores: n.hardwareConcurrency } : {}), touch: (n.maxTouchPoints ?? 0) > 0, save_data: n.connection?.saveData === true, ...(n.connection?.effectiveType ? { network: n.connection.effectiveType } : {}) };
}

// ---- the hosted Lite web app -------------------------------------------------------------------------------------------------------
interface LiteFiles { langs: Record<string, string>; sw: string }
let LT_FILES: LiteFiles | null | undefined;
/** The hosted copy's list of files (written by web/litesite.mjs), or null when the page is one single file. */
export function liteFiles(): LiteFiles | null {
  if (LT_FILES === undefined) { try { const el = document.getElementById("lynk-lite") as HTMLTemplateElement | null; LT_FILES = el ? JSON.parse(el.content.textContent || "null") as LiteFiles : null; } catch { LT_FILES = null; } }
  return LT_FILES;
}
/** Gets one of the hosted copy's own files: only that copy has it (web/lite/hosted.js); a page opened as one file loads nothing. */
const liteGet = (file: string): Promise<Response> => (globalThis as { lynkFile?: (u: string) => Promise<Response> }).lynkFile?.(file) ?? Promise.reject(new Error("one file"));
interface LitePack { texts?: Record<string, string> }
const LT_GOT = new Set<string>(["en"]);
/** The words of a language, fetched the first time it is chosen (and kept by the service worker from then on). True when it is ready;
 *  false when it could not arrive, so the person keeps the language they have. */
export async function languageReady(code: string, packs: Record<string, LitePack>, words: readonly string[]): Promise<boolean> {
  const file = liteFiles()?.langs[code], pack = packs[code];
  if (!file || !pack || LT_GOT.has(code)) return true;                     // one single file, or already here
  try {
    const r = await liteGet(file); if (!r.ok || !r.body) return false;
    const list = JSON.parse(await new Response(r.body.pipeThrough(new DecompressionStream("deflate-raw"))).text()) as (string | null)[], texts: Record<string, string> = {};
    list.forEach((x, i) => { const k = words[i]; if (x !== null && k) texts[k] = x; });
    Object.defineProperty(pack, "texts", { value: texts, enumerable: true, configurable: true });
    LT_GOT.add(code); return true;
  } catch { return false; }
}
type InstallAsk = Event & { prompt: () => Promise<unknown> };
/** Installing, opening without internet and updating: one of these per page. changed() is called when something to show changed. */
export class LiteApp {
  ready = false; installed = false; private ask: InstallAsk | null = null; private asked = false; private touched = false;
  constructor(private changed: () => void) {}
  get canInstall(): boolean { return this.ask !== null; }
  async start(): Promise<void> {
    const files = liteFiles();
    try { this.installed = matchMedia("(display-mode: standalone)").matches; } catch { /* a browser that cannot say */ }
    if (!files) return;
    addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); this.ask = e as InstallAsk; this.changed(); });
    addEventListener("appinstalled", () => { this.installed = true; this.ask = null; this.changed(); });
    for (const e of ["pointerdown", "keydown"]) addEventListener(e, () => { this.touched = true; }, { once: true, capture: true });
    if (!("serviceWorker" in navigator)) return;
    try {
      const reg = await navigator.serviceWorker.register(files.sw);
      navigator.serviceWorker.addEventListener("controllerchange", () => { if (this.asked) location.reload(); });
      if (reg.waiting && navigator.serviceWorker.controller && !this.touched) { this.asked = true; reg.waiting.postMessage({ type: "take-over" }); return; }   // just opened, nothing begun: the version that is waiting takes over
      const on = await navigator.serviceWorker.ready;
      // what this first visit already fetched (its language, its fonts) is kept too, so the next opening needs no internet
      on.active?.postMessage({ type: "keep", urls: performance.getEntriesByType("resource").map((x) => x.name) });
      this.ready = true; this.changed();
      const look = (): void => { reg.update().catch(() => undefined); };
      setInterval(look, LITE.update_check_minutes * 60000); addEventListener("online", look);
    } catch { /* no service worker here (a private window): the page works, with internet */ }
  }
  async install(): Promise<void> { const a = this.ask; this.ask = null; if (a) await a.prompt(); this.changed(); }
}
