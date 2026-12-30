/** Hear an email, and read it large and calm: one sentence at a time with the voice of the device itself. Nothing leaves the device, and it starts only when the person presses it. */
import { esc } from "./app.js";
import { deviceVoice, sentencesOf, type RaVoice } from "../../ts/src/readaloud.js";
import type { Word } from "./words.js";
import { plainOf } from "./net.js";

import { languageOf } from "../src/language.js"; export { languageOf };
interface Host { t(w: Word, x?: Record<string, string | number>): string; i(n: string): string; pop(html: string | null, from?: HTMLElement | null): void; root(): HTMLElement }
export class Aloud {
  private lines: { who: string; s: string }[] = []; private at = 0; private on = false; private none = false; private lang = "en"; private title = "";
  constructor(private h: Host, private voice: RaVoice = deviceVoice()) {}
  open(title: string, l: { who: string; html: string }[]): void {
    this.stop(); this.title = title; this.at = 0; this.moved = false; this.none = false; this.lines = l.flatMap((m) => plainOf(m.html.replace(/<i hidden[^>]*><\/i>/g, "").replace(/<blockquote[\s\S]*<\/blockquote>/g, "")).split(/\n+/).flatMap(sentencesOf).map((s, k) => ({ who: k ? "" : m.who, s }))); this.lang = languageOf(this.lines.map((x) => x.s).join(" "), document.documentElement.lang || "en"); this.h.pop(this.html());
  }
  stop(): void { if (this.on) this.voice.stop(); this.on = false; }
  /** Somebody went forward or back, so the place shows also while nothing is read. */
  private moved = false;
  private html(): string { const t = this.h.t; return `<div class="sheet settings aloud" role="dialog" aria-label="${t("ra_open")}"><header><h2>${esc(this.title || t("ra_open"))}</h2><button type="button" class="ib" data-act="ra_shut" aria-label="${t("close")}">${this.h.i("close")}</button></header><div class="in"><div class="big" dir="auto" lang="${this.lang}">${this.lines.map((x, k) => `${x.who ? `<h3>${esc(x.who)}</h3>` : ""}<button type="button" class="say ${(this.on || this.moved) && k === this.at ? "now" : ""}" data-act="ra_at" data-v="${k}">${esc(x.s)}</button>`).join("") || `<p class="hint">${t("ra_empty")}</p>`}</div></div>${this.none ? `<p class="note" role="status">${this.h.i("info")}<span>${t("ra_no_voice")}</span></p>` : ""}<footer>${this.lines.length ? `<button type="button" class="btn" data-act="ra_step" data-v="-1" ${this.at ? "" : "disabled"}>${t("ra_back")}</button><button type="button" class="btn main" data-act="ra_go" aria-pressed="${this.on}" ${this.none ? "disabled" : ""}>${this.h.i("sound")}${t(this.on ? "ra_stop" : "ra_go")}</button><button type="button" class="btn" data-act="ra_step" data-v="1" ${this.at < this.lines.length - 1 ? "" : "disabled"}>${t("ra_next")}</button>` : ""}</footer></div>`; }
  private paint(): void { const el = this.h.root().querySelector(".pop .aloud"); if (!el) { this.stop(); return; } const f = (document.activeElement as HTMLElement | null)?.dataset["act"], y = el.querySelector(".in")!.scrollTop; el.outerHTML = this.html(); const now = this.h.root().querySelector(".pop .aloud")!; now.querySelector(".in")!.scrollTop = y; if (f) now.querySelector<HTMLElement>(`[data-act="${f}"]${f === "ra_at" ? `[data-v="${this.at}"]` : ""}`)?.focus({ preventScroll: true }); if (this.on || this.moved) now.querySelector(".now")?.scrollIntoView({ block: "center" }); }
  private speak(): void { const n = this.at; if (n >= this.lines.length || !this.h.root().querySelector(".pop .aloud")) { this.on = false; this.at = 0; this.paint(); return; } this.on = true; const ok = this.voice.speak(this.lines[n]!.s, this.lang, () => { if (this.on && this.at === n) { this.at++; this.speak(); } }); if (!ok) { this.on = false; this.none = true; } this.paint(); }
  act(a: string, v: string): boolean {
    switch (a) { case "ra_shut": this.stop(); this.h.pop(null); return true; case "ra_go": if (this.on) { this.stop(); this.paint(); } else this.speak(); return true; case "ra_at": this.stop(); this.at = Number(v); this.speak(); return true; case "ra_step": { const was = this.on; this.moved = true; this.stop(); this.at = Math.max(0, Math.min(this.lines.length - 1, this.at + Number(v))); if (was) this.speak(); else this.paint(); return true; } case "shut": this.stop(); return false; } return false;
  }
}
