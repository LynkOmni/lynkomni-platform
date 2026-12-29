/** Speaking an email instead of typing it. The browser turns the voice into words, never our server: some do that on the device, others at
 * their maker, and the person is told which before the first word. What was said goes in where the cursor stands, so it can be put right at once. */
import { esc } from "./app.js";
import { LANGS } from "../src/smart.js";
import type { Word } from "./words.js";
export interface Heard { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }
export interface Ear { lang: string; continuous: boolean; interimResults: boolean; processLocally?: boolean; start(): void; stop(): void; abort(): void; onresult: ((e: Heard) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null }
type Ears = (new () => Ear) & { available?(x: { langs: string[]; processLocally: boolean }): Promise<string> };
export const EARS = (): Ears | undefined => { const g = globalThis as unknown as Record<string, Ears | undefined>; return g["SpeechRecognition"] ?? g["webkitSpeechRecognition"]; };
export interface SpeakHost { t: (w: Word, x?: Record<string, string | number>) => string; i: (n: string) => string; pop(html: string | null): void; toast(text: string): void; root(): HTMLElement; area(k: number): HTMLElement | null; /** The language chosen last; kept with the other choices of this person. */ lang(): string; keep(lang: string): void }
const SIGNS: [string, string, Word][] = [[".", ".", "sk_dot"], [",", ",", "sk_comma"], ["?", "?", "sk_ask"], ["\n", "↵", "sk_line"]];
/** How a sentence goes on: a space where one is missing, a capital after a full stop. */
export function joined(before: string, said: string): string {
  const s = said.trim(); if (!s) return ""; const b = before.replace(/\u00a0/g, " "), start = !b.trim() || /[.!?…:]\s*$|\n\s*$/u.test(b); return `${!b || /\s$/.test(b) || /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(s) || /^[.,;:!?…]/.test(s) ? "" : " "}${start && !/[:]\s*$/.test(b) ? s[0]!.toLocaleUpperCase() + s.slice(1) : s}`;
}

/** A language by its name, in the language of the app. */
export const langName = (l: string): string => { try { return new Intl.DisplayNames([document.documentElement.lang || "en"], { type: "language" }).of(l) ?? l; } catch { return l; } };
export class Speak {
  private ear: Ear | null = null; private on = false; private soft = ""; private local = false; private quiet = 0; /** In which window. */ private k = -1;
  constructor(private h: SpeakHost) { document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") this.stop(); }); }
  get can(): boolean { return !!EARS(); }
  button(k: number): string { const on = this.on && this.k === k, w: Word = on ? "sk_stop" : "sk_open"; return this.can ? `<button class="ib ${on ? "live" : ""}" data-act="sk_open" aria-pressed="${on}" aria-label="${this.h.t(w)}" title="${this.h.t(w)}">${this.h.i("mic")}</button>` : ""; }
  strip(k: number): string { return this.on && this.k === k ? `<div class="hearing"><span class="pulse" aria-hidden="true"></span><span class="said" role="status" dir="auto">${esc(this.soft) || this.h.t("sk_now")}</span><span class="signs" role="group" aria-label="${this.h.t("sk_signs")}" data-order="fixed" data-why="most_used">${SIGNS.map(([, s, w], n) => `<button class="ib" data-act="sk_sign" data-v="${n}" aria-label="${this.h.t(w)}" title="${this.h.t(w)}"><b>${s}</b></button>`).join("")}</span><button class="btn" data-act="sk_stop">${this.h.t("sk_done")}</button></div>` : ""; }
  private paint(): void { this.h.root().querySelectorAll<HTMLElement>(".win").forEach((w, k) => { w.querySelector(".hearing")?.remove(); const b = w.querySelector<HTMLElement>("[data-act=sk_open]"), had = b && document.activeElement === b; if (b) { b.outerHTML = this.button(k); if (had) w.querySelector<HTMLElement>("[data-act=sk_open]")?.focus(); } const s = this.strip(k); if (s) w.querySelector("footer")!.insertAdjacentHTML("beforebegin", s); }); }
  private async ask(k: number): Promise<void> {
    this.k = k; const own = this.h.lang() || navigator.language || document.documentElement.lang || "en"; this.local = await this.here(own); const l = [...new Set([own, ...(navigator.languages ?? []), ...LANGS])].map((x): [string, string] => [x, langName(x)]), seen = new Set<string>();
    this.h.pop(`<div class="menu sheet speaks" role="dialog" aria-label="${this.h.t("sk_open")}"><h2>${this.h.t("sk_open")}</h2><p>${this.h.t(this.local ? "sk_here" : "sk_away")}</p><label class="choice"><span>${this.h.t("sk_lang")}</span><select id="sk_lang" data-own-from="languages">${l.filter(([, n]) => !seen.has(n) && seen.add(n)).sort((a, b) => a[1].localeCompare(b[1])).map(([x, n]) => `<option value="${esc(x)}" ${x === own ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label><div class="feet"><button class="btn" data-act="shut">${this.h.t("cancel")}</button><button class="btn main" data-first data-act="sk_go">${this.h.t("sk_go")}</button></div></div>`);
  }
  private async here(lang: string): Promise<boolean> { try { return await EARS()!.available?.({ langs: [lang], processLocally: true }) === "available"; } catch { return false; } }
  private async start(lang: string): Promise<void> {
    const E = EARS(); if (!E) return; this.local = await this.here(lang); this.stop(); this.on = true; this.soft = ""; this.quiet = 0; const area = this.h.area(this.k); if (area) { area.inputMode = "none"; area.focus(); } this.listen(E, lang); this.paint();
  }
  private listen(E: Ears, lang: string): void {
    const ear = this.ear = new E(); ear.lang = lang; ear.interimResults = true; ear.continuous = !/Android/i.test(navigator.userAgent); if (this.local) ear.processLocally = true;          // on Android a long listening says every sentence twice
    ear.onresult = (e) => { if (this.ear !== ear) return; this.quiet = 0; let soft = ""; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]!, s = r[0]!.transcript; if (r.isFinal) this.put(s); else soft += s; } this.soft = soft; const el = this.h.root().querySelector(".hearing .said"); if (el) el.textContent = soft || this.h.t("sk_now"); };
    ear.onerror = (e) => { if (this.ear !== ear || e.error === "no-speech" || e.error === "aborted") return; this.stop(); this.h.toast(this.h.t(e.error === "not-allowed" || e.error === "service-not-allowed" ? "sk_no_right" : e.error === "audio-capture" ? "sk_no_mic" : e.error === "language-not-supported" ? "sk_no_lang" : "sk_no_line")); };
    ear.onend = () => { if (this.ear !== ear || !this.on) return; if (++this.quiet > 4) { this.stop(); this.h.toast(this.h.t("sk_silent")); return; } this.listen(E, lang); }; try { ear.start(); } catch { this.stop(); }
  }
  /** The words go in at the cursor; when it stands nowhere, at the end of what the person wrote, above the older emails. */
  private put(said: string, sign = false): void {
    const a = this.h.area(this.k); if (!a) { this.stop(); return; } const s = document.getSelection(); if (!s) return; if (!s.rangeCount || !a.contains(s.anchorNode) || s.anchorNode === a && !!a.firstElementChild || (s.anchorNode as Element).parentElement?.closest("blockquote")) { const q = a.querySelector(":scope > blockquote"), last = (q ? q.previousElementSibling : a.lastElementChild) ?? null, r = document.createRange(); if (last) { r.selectNodeContents(last); r.collapse(false); if (last.lastChild?.nodeName === "BR") r.setStartBefore(last.lastChild), r.collapse(true); } else { r.setStart(a, 0); r.collapse(true); } a.focus({ preventScroll: true }); s.removeAllRanges(); s.addRange(r); }
    const r = s.getRangeAt(0), block = (r.startContainer instanceof Element ? r.startContainer : r.startContainer.parentElement)?.closest("p, div, li") ?? a, b = document.createRange(); b.setStart(a.contains(block) ? block : a, 0); b.setEnd(r.startContainer, r.startOffset); const was = b.cloneContents(); for (const x of was.querySelectorAll("br")) x.replaceWith("\n"); const text = sign ? said : joined(was.textContent ?? "", said); if (!text) return; if (text === "\n") { if (!document.execCommand?.("insertLineBreak")) { r.deleteContents(); r.insertNode(document.createElement("br")); r.collapse(false); } } else if (!document.execCommand?.("insertText", false, text)) { r.deleteContents(); r.insertNode(document.createTextNode(text)); r.collapse(false); } a.dispatchEvent(new Event("input", { bubbles: true }));
  }
  stop(): void { const e = this.ear, was = this.on; this.ear = null; this.on = false; this.soft = ""; try { e?.stop(); } catch { /* it had ended already */ } const a = this.h.area(this.k); if (a) a.inputMode = ""; if (was) this.paint(); }
  act(a: string, v: string, el: HTMLElement): boolean {
    if (!a.startsWith("sk_")) return false; const k = Number(el.closest<HTMLElement>(".win")?.dataset["k"] ?? 0);
    if (a === "sk_open") { if (this.on) this.stop(); else if (this.h.lang() && this.agreed) { this.k = k; void this.start(this.h.lang()); } else void this.ask(k); } else if (a === "sk_go") { const l = (document.getElementById("sk_lang") as HTMLSelectElement).value; this.agreed = true; this.h.keep(l); this.h.pop(null); void this.start(l); } else if (a === "sk_stop") { this.stop(); this.h.area(k)?.focus(); } else if (a === "sk_sign") this.put(SIGNS[Number(v)]![0], true); return true;
  }
  /** Asked once each time the app is opened, so the language can be changed and nobody is recorded by surprise. */ private agreed = false;
}
