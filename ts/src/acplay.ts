/** A lesson's player (build section 7, blueprint 78.4; catalog/academy.v1.json player): a film, a sound or slides with their words in time,
 *  used by My learning and by a course's page in LynkMarket. Nothing plays by itself and nothing makes a sound until the person asks.
 *  The words lead: they show large, can be searched and pressed to jump there, and are read by the device's own voice when sound is on.
 *  A film file joins through the same clock once LynkOmni's place for films is there; without it the words are the film. The page around
 *  is never redrawn while it plays, so nothing typed is lost. Words: web/courses (prefix cp_). Styles: web/shell/player.css. */
import { ACADEMY_RULES } from "./academy.generated.js";
import type { AcCue, AcMedia } from "./academylive.js";
import { deviceVoice } from "./readaloud.js";
import type { RaVoice } from "./readaloud.js";

const PLR = ACADEMY_RULES.player;
type CpT = (k: string, v?: Record<string, string | number>) => string;
export type CpKind = "video" | "audio" | "slides";
const cpEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const cpFold = (s: string): string => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
/** Which words are said at a moment: the last ones that have begun, or none before the first. Milliseconds. */
export function cpCueAt(cues: readonly AcCue[], at: number): number { let i = -1; while (i + 1 < cues.length && cues[i + 1]!.at * 1000 <= at) i += 1; return i; }
/** The words that hold what is searched, whatever the capitals or accents. */
export const cpFind = (cues: readonly { text: string }[], q: string): number[] => { const x = cpFold(q.trim()); return x ? cues.flatMap((c, i) => (cpFold(c.text).includes(x) ? [i] : [])) : cues.map((_, i) => i); };
/** What a key does while the player is chosen, or nothing. */
export const cpKey = (key: string): string | null => (PLR.keys as Record<string, string>)[key.length === 1 ? key.toLowerCase() : key] ?? null;

/** The clock of one film, sound or set of slides. Whole milliseconds; the speed in ten-thousandths. */
export class CpClock {
  at = 0; on = false; speed = 10000; sound = false; words = true; size = "full"; lang = "";
  constructor(readonly m: AcMedia, readonly kind: CpKind, start = 0) { this.at = Math.min(Math.max(0, start), this.end); this.size = m.sizes[0]?.id ?? "words"; }
  get end(): number { return this.kind === "slides" ? Math.max(0, this.cues().length - 1) * 1000 : this.m.seconds * 1000; }
  /** The words in one language, else in the reader's own, else in the first there is. */
  cues(lang = this.lang): readonly AcCue[] { const c = this.m.cues; return c[lang] ?? c["x"] ?? Object.values(c)[0] ?? []; }
  /** What is on the stage now. Slides count one step for each. */
  now(): number { return this.kind === "slides" ? Math.round(this.at / 1000) : cpCueAt(this.cues(), this.at); }
  /** Time goes on. While the voice still speaks, the next words wait for it. */
  step(ms: number, speaking = false): void {
    if (!this.on) return; const c = this.cues(), i = this.now(), next = c[i + 1]?.at;
    let to = this.at + Math.floor((ms * this.speed) / 10000); if (speaking) to = Math.min(to, (next === undefined ? this.end : next * 1000) - 1);
    this.at = Math.max(this.at, Math.min(to, this.end)); if (this.at >= this.end) this.on = false;
  }
  seek(ms: number): void { this.at = Math.min(Math.max(0, Math.floor(ms)), this.end); }
  skip(way: 1 | -1): void { this.seek(this.at + way * (this.kind === "slides" ? 1000 : PLR.skip_seconds * 1000)); }
  /** Play again from the start once it has ended. */
  toggle(): void { if (!this.on && this.at >= this.end) this.at = 0; this.on = !this.on; }
}

export interface CpCtx { t: CpT; lang: () => string; say: (s: string) => string; prefix: string; redraw: () => void; /** a note at this second */ note?: (second: number) => void; /** where the person is, kept when it stops */ keep?: (id: string, second: number) => void }
/** One player on a page. The host gives act and input with its prefix; everything else is here. */
export class CpPlayer {
  C: CpClock | null = null; id = ""; private q = ""; private keysOpen = false; private wordsOpen = false; private timer = 0; private last = 0; private said = -1; private speaking = false; private mute = false;
  constructor(private readonly c: CpCtx, private readonly voice: RaVoice = deviceVoice()) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private get code(): string { const l = this.c.lang(); return /^[a-z]{2,3}(-|$)/.test(l) && !l.startsWith("xx") ? l : "en"; }
  private num(n: number): string { return new Intl.NumberFormat(this.code).format(n); }
  /** Minutes and seconds in the reader's own digits. */
  clock(ms: number): string { const s = Math.floor(ms / 1000), two = new Intl.NumberFormat(this.code, { minimumIntegerDigits: 2 }); return `${this.num(Math.floor(s / 60))}:${two.format(s % 60)}`; }
  private mb(b: number): string { return new Intl.NumberFormat(this.code, { style: "unit", unit: b < 1000000 ? "kilobyte" : "megabyte", maximumFractionDigits: 0 }).format(Math.ceil(b / (b < 1000000 ? 1000 : 1000000))); }
  open(id: string, m: AcMedia, kind: CpKind, start = 0): CpClock { if (this.id !== id || !this.C || this.C.m !== m) { this.stop(); this.C = new CpClock(m, kind, start * 1000); this.id = id; this.mute = false; this.q = ""; this.said = -1; this.keysOpen = false; this.wordsOpen = false; } CP_LIVE.player = this; cpListen(); return this.C; }
  close(): void { this.stop(); this.C = null; this.id = ""; }
  stop(): void { if (this.C) { this.C.on = false; if (this.id) this.c.keep?.(this.id, Math.floor(this.C.at / 1000)); } this.hush(); if (this.timer) { window.clearInterval(this.timer); this.timer = 0; } }
  private hush(): void { if (this.speaking) this.voice.stop(); this.speaking = false; this.said = -1; }
  private go(): void { this.last = Date.now(); if (!this.timer && typeof window !== "undefined") this.timer = window.setInterval(() => this.tick(), 200); this.tick(); }
  /** A slide's words, read once when it shows and the person asked for sound. */
  private slide(): void { const C = this.C!; if (C.kind !== "slides" || !C.sound) return; this.speaking = this.voice.speak(this.c.say(C.cues()[C.now()]?.text ?? ""), C.lang && C.lang !== "x" ? C.lang : this.c.lang(), () => { this.speaking = false; }); this.mute = !this.speaking; }
  /** Five times a second while it plays: the clock, the voice, and only the player's own part of the page. */
  private tick(): void {
    const C = this.C, now = Date.now(); if (!C || !document.querySelector("[data-cp]")) { this.stop(); return; }
    C.step(Math.min(1000, now - this.last), this.speaking); this.last = now; const i = C.now();
    if (C.on && C.sound && !this.mute && i >= 0 && i !== this.said) { this.said = i; this.speaking = this.voice.speak(this.c.say(C.cues()[i]!.text), C.lang && C.lang !== "x" ? C.lang : this.c.lang(), () => { this.speaking = false; }, C.speed / 10000); if (!this.speaking) { this.mute = true; this.c.redraw(); } }
    this.paint(); if (!C.on) { this.stop(); this.c.redraw(); }
  }
  private paint(): void {
    const C = this.C, r = typeof document === "undefined" ? null : document.querySelector<HTMLElement>("[data-cp]"); if (!C || !r) return; const i = C.now();
    const stage = r.querySelector<HTMLElement>("[data-cp-now]"), bar = r.querySelector<HTMLInputElement>("[data-cp-bar]"), time = r.querySelector<HTMLElement>("[data-cp-time]"); const say = i < 0 ? "" : this.c.say(C.cues()[i]!.text);
    if (stage && stage.textContent !== say) stage.textContent = say; if (bar && document.activeElement !== bar) bar.value = String(Math.floor(C.at / 1000)); if (bar) bar.setAttribute("aria-valuetext", this.clock(C.at)); if (time) time.textContent = this.where();
    r.querySelectorAll<HTMLElement>("[data-cp-cue]").forEach((b) => { if (Number(b.dataset["cpCue"]) === i) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
  }
  private where(): string { const C = this.C!; return C.kind === "slides" ? this.t("cp_slide", { n: this.num(C.now() + 1), all: this.num(C.cues().length) }) : `${this.clock(C.at)} / ${this.clock(C.end)}`; }
  act(k: string, v = ""): boolean {
    const C = this.C; if (!C) return false;
    if (k === "play") { if (C.kind === "slides") C.skip(1); else { C.toggle(); this.hush(); if (C.on) { this.go(); this.c.redraw(); return true; } this.stop(); } }
    else if (k === "back" || k === "on") { C.skip(k === "on" ? 1 : -1); this.hush(); this.c.keep?.(this.id, Math.floor(C.at / 1000)); }
    else if (k === "sound") { C.sound = !C.sound; this.mute = false; this.hush(); } else if (k === "words") C.words = !C.words;
    else if (k === "large") { const r = document.querySelector<HTMLElement>("[data-cp]"); if (document.fullscreenElement) void document.exitFullscreen(); else if (r?.requestFullscreen) void r.requestFullscreen().catch(() => r.classList.toggle("cp-large")); else r?.classList.toggle("cp-large"); return true; }
    else if (k === "cue") { C.seek(C.kind === "slides" ? Number(v) * 1000 : (C.cues()[Number(v)]?.at ?? 0) * 1000); this.hush(); } else if (k === "at") { C.seek(Number(v) * 1000); this.hush(); }
    else if (k === "note") this.c.note?.(Math.floor(C.at / 1000)); else if (k === "list") this.wordsOpen = !this.wordsOpen; else if (k === "keys") this.keysOpen = !this.keysOpen; else return false;
    if (["back", "on", "cue", "sound"].includes(k)) this.slide();
    this.c.redraw(); return true;
  }
  /** Answers whether the page has to be drawn again. */
  input(k: string, v: string): boolean {
    const C = this.C; if (!C) return false;
    if (k === "bar") { C.seek(Number(v) * 1000); this.hush(); this.paint(); return false; }
    if (k === "find") { this.q = v; const on = new Set(cpFind(this.lines(), v)); document.querySelectorAll<HTMLElement>("[data-cp-cue]").forEach((b) => { b.parentElement!.hidden = !on.has(Number(b.dataset["cpCue"])); }); const n = document.querySelector<HTMLElement>("[data-cp-none]"); if (n) n.hidden = on.size > 0; return false; }
    if (k === "speed") C.speed = Number(v); else if (k === "size") { C.size = v; if (v === "words") C.sound = false; } else if (k === "lang") { C.lang = v; this.hush(); } else return false; return true;
  }
  private lines(): { at: number; text: string }[] { return this.C!.cues().map((x) => ({ at: x.at, text: this.c.say(x.text) })); }
  private select(id: string, key: string, word: string, opts: readonly [string, string][], v: string): string { return `<label class="cp-pick" for="${id}"><span>${cpEsc(this.t(word))}</span><select id="${id}" data-in="${this.c.prefix}${key}">${opts.map(([a, b]) => `<option value="${cpEsc(a)}"${a === v ? " selected" : ""}>${cpEsc(b)}</option>`).join("")}</select></label>`; }
  private btn(act: string, word: string, cls = "secondary", more = ""): string { return `<button type="button" class="${cls}" data-act="${this.c.prefix}${act}"${more}>${cpEsc(this.t(word))}</button>`; }
  html(): string {
    const C = this.C; if (!C) return ""; const t = this.t, p = this.c.prefix, L = this.lines(), i = C.now(), slides = C.kind === "slides", hit = new Set(cpFind(L, this.q)), langs = Object.keys(C.m.cues).filter((l) => l === "x" || l !== this.code.split("-")[0]), name = (l: string): string => { try { return new Intl.DisplayNames([this.code], { type: "language" }).of(l === "x" ? this.code : l) ?? l; } catch { return l; } };
    const top = `<div class="cp-stage${C.words || slides || C.kind === "audio" ? "" : " cp-quiet"}"><p data-cp-now dir="auto">${cpEsc(L[i]?.text ?? "")}</p></div>${slides ? "" : `<input type="range" data-cp-bar min="0" max="${C.m.seconds}" step="1" value="${Math.floor(C.at / 1000)}" data-in="${p}bar" aria-label="${cpEsc(t("cp_where"))}" aria-valuetext="${cpEsc(this.clock(C.at))}">`}<p class="cp-time note" data-cp-time>${cpEsc(this.where())}</p>`;
    const main = slides ? `${this.btn("back", "cp_before", "secondary", i <= 0 ? " disabled" : "")}${this.btn("on", "cp_after", "primary", i >= L.length - 1 ? " disabled" : "")}` : `${this.btn("play", C.on ? "cp_stop" : C.at >= C.end ? "cp_again" : "cp_play", "primary")}${this.btn("back", "cp_back")}${this.btn("on", "cp_on")}`;
    const more = `${C.size === "words" ? "" : this.btn("sound", "cp_sound", "secondary", ` aria-pressed="${C.sound}"`)}${C.kind === "video" ? this.btn("words", "cp_words", "secondary", ` aria-pressed="${C.words}"`) : ""}${C.kind === "audio" ? "" : this.btn("large", "cp_large")}${this.c.note && !slides ? this.btn("note", "cp_note") : ""}`;
    const picks = slides ? "" : `<div class="cp-picks">${this.select("cpSpeed", "speed", "cp_speed", PLR.speeds_bp.map((x): [string, string] => [String(x), `${new Intl.NumberFormat(this.code, { maximumFractionDigits: 2 }).format(x / 10000)}×`]), String(C.speed))}${C.m.sizes.length > 1 ? this.select("cpSize", "size", "cp_size", C.m.sizes.map((x): [string, string] => [x.id, `${t(`cp_z_${x.id}`)} · ${this.mb(x.bytes)}`]), C.size) : ""}${langs.length > 1 ? this.select("cpLang", "lang", "cp_lang", langs.map((l): [string, string] => [l, name(l)]), C.lang || "x") : ""}</div>`;
    const list = `<details class="cp-more"${this.wordsOpen ? " open" : ""}><summary data-act="${p}list">${cpEsc(t("cp_all_words"))}</summary><label class="cp-pick" for="cpFind"><span>${cpEsc(t("cp_find"))}</span><input id="cpFind" type="search" autocomplete="off" data-in="${p}find" data-recents="lesson-words" value="${cpEsc(this.q)}" placeholder="${cpEsc(t("cp_find_eg"))}"></label><ol class="cp-words" data-order="fixed" data-why="time_size">${L.map((x, n) => `<li${hit.has(n) ? "" : " hidden"}><button type="button" data-cp-cue="${n}" data-act="${p}cue:${n}"${n === i ? ' aria-current="true"' : ""}><span class="cp-at">${cpEsc(slides ? this.num(n + 1) : this.clock(x.at * 1000))}</span><span dir="auto">${cpEsc(x.text)}</span></button></li>`).join("")}</ol><p class="note" data-cp-none${hit.size ? " hidden" : ""}>${cpEsc(t("cp_find_none"))}</p></details>`;
    const names: Record<string, string> = { " ": t("cp_key_space"), ArrowLeft: "←", ArrowRight: "→" }, does: Record<string, string> = { play: "cp_play", back: "cp_back", on: "cp_on", words: "cp_words", large: "cp_large", sound: "cp_sound", note: "cp_note" };
    const keys = slides ? "" : `<details class="cp-more"${this.keysOpen ? " open" : ""}><summary data-act="${p}keys">${cpEsc(t("cp_keys"))}</summary><p class="note">${cpEsc(t("cp_keys_how"))}</p><dl class="cp-keys">${Object.entries(PLR.keys).filter(([k, d]) => k !== "k" && (d !== "note" || this.c.note) && (d !== "large" && d !== "words" || C.kind === "video")).map(([k, d]) => `<div><dt><kbd>${cpEsc(names[k] ?? k.toUpperCase())}</kbd></dt><dd>${cpEsc(t(does[d]!))}</dd></div>`).join("")}</dl></details>`;
    return `<section class="cp" data-cp tabindex="0" aria-label="${cpEsc(t(`cs_k_${C.kind}`))}">${top}<div class="cp-acts">${main}</div><div class="cp-acts">${more}</div>${this.mute ? `<p class="note" role="status">${cpEsc(t("ra_none"))}</p>` : ""}${picks}</section>${list}${keys}`;
  }
}
/** One set of listeners for the page, for the player that is shown. */
const CP_LIVE: { player: CpPlayer | null; heard: boolean } = { player: null, heard: false };
function cpListen(): void {
  if (CP_LIVE.heard || typeof document === "undefined") return; CP_LIVE.heard = true;
  document.addEventListener("keydown", (e) => {
    const at = e.target as HTMLElement, P = CP_LIVE.player; if (!P?.C || e.ctrlKey || e.metaKey || e.altKey || !at.closest?.("[data-cp]") || at.closest("input, select, textarea, summary") || (e.key === " " && at.closest("button"))) return;
    const k = cpKey(e.key); if (!k) return; e.preventDefault(); e.stopPropagation(); P.act(k); document.querySelector<HTMLElement>("[data-cp]")?.focus({ preventScroll: true });
  }, true);
}
