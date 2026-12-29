/** A voice message: the person speaks, hears it again, and it goes with the email as a sound that every device can play. The words stand in the email too, so nobody has to listen. Nothing leaves the device before it is put into the email. */
import { esc } from "./app.js";
import type { Answer, Ask } from "./door.js";
import { LANGS } from "../src/smart.js";
import { clock, wavOf, type Sounds } from "./sounds.js";
import { EARS, joined, langName, type Ear } from "./speak.js";
import type { Word } from "./words.js";
export interface VoiceHost {
  t: (w: Word, x?: Record<string, string | number>) => string; i: (n: string) => string; pop(html: string | null): void; toast(text: string): void; root(): HTMLElement; trouble(a: Answer): void; ask: Ask | undefined; sounds: Sounds;
  /** What the plan and the smart help allow. */ may(): { voice: boolean; hears: boolean }; lang(): string; keep(lang: string): void;
  /** Sends the sound up for its words, and puts both into the email of window k. */ words(k: number, f: File, lang: string): Promise<Answer>; put(k: number, f: File, html: string): void
}
export const LONGEST = 5 * 60;
const TICK = 100, RATE = 16_000, AAC = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4;codecs=aac"];
/** A phone gives its microphone to one listener at a time: there the words come afterwards. */
const alone = (): boolean => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || /Mac/.test(navigator.platform ?? "") && navigator.maxTouchPoints > 1;
type Step = "ready" | "on" | "making" | "done";

export class Voice {
  private k = 0; private step: Step = "ready"; private rec: MediaRecorder | null = null; private mic: MediaStream | null = null; private ear: Ear | null = null; private parts: Blob[] = []; private sum: AudioContext | null = null; private look: AnalyserNode | null = null; private timer = 0; private awake: { release(): Promise<void> } | null = null;
  private secs = 0; private held = false; private loud = 0; private text = ""; private soft = ""; private file: File | null = null; private url = ""; private busy = false; private run = 0;
  constructor(private h: VoiceHost) { document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && this.step === "on" && !this.held) this.hold(); }); }
  get can(): boolean { return typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia && this.h.may().voice; }
  button(): string { return this.can ? `<button class="ib" data-act="vo_open" aria-haspopup="dialog" aria-label="${this.h.t("vo_open")}" title="${this.h.t("vo_open")}">${this.h.i("voice")}</button>` : ""; }
  private lang(): string { return this.h.lang() || navigator.language || document.documentElement.lang || "en"; }
  private live(): boolean { return !!EARS() && !alone(); }
  private box(): HTMLElement | null { return this.h.root().querySelector(".pop .voicebox"); }
  private sheet(): void {
    const { t, i } = this.h, s = this.step; let body = "", feet = ""; if (s === "ready") {
      const own = this.lang(), seen = new Set<string>(), l = [...new Set([own, ...(navigator.languages ?? []), ...LANGS])].map((x): [string, string] => [x, langName(x)]).filter(([, n]) => !seen.has(n) && seen.add(n)).sort((a, b) => a[1].localeCompare(b[1])), words = this.live() || this.h.may().hears;
      body = `<p>${t("vo_say", { n: LONGEST / 60 })}</p>${words ? `<label class="choice"><span>${t("sk_lang")}</span><select id="vo_lang" data-own-from="languages">${l.map(([x, n]) => `<option value="${esc(x)}" ${x === own ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>` : ""}<p class="hint">${t(this.live() ? "sk_away" : words ? "vo_after" : "vo_type")}</p>`; feet = `<button class="btn" data-act="shut">${t("cancel")}</button><button class="btn main" data-first data-act="vo_go">${i("mic")}${t("vo_go")}</button>`;
    } else if (s === "on") {
      body = `<div class="rec ${this.held ? "held" : ""}"><span class="pulse" aria-hidden="true"></span><b class="tm" role="timer" dir="ltr">${clock(this.secs)}</b><span class="level" aria-hidden="true"><i></i></span><span class="off" role="status">${t(this.held ? "vo_held" : "vo_on")}</span></div>${this.live() ? `<p class="heard" dir="auto">${esc(joined("", `${this.text} ${this.soft}`)) || t("sk_now")}</p>` : this.held ? "" : `<p class="hint">${t("sk_now")}</p>`}`; feet = `<button class="btn" data-act="vo_drop">${t("vo_drop")}</button><button class="btn" data-act="vo_hold">${i(this.held ? "mic" : "pause")}${t(this.held ? "vo_on_again" : "vo_pause")}</button><button class="btn main" data-first data-act="vo_done">${t("done")}</button>`;
    } else if (s === "making") body = `<p role="status">${t("vo_making")}</p>`;
    else { body = `${this.h.sounds.html(this.url, t("vo_title"))}${this.loud < 0.02 ? `<p class="note bad" role="alert">${i("warning")}<span>${t("vo_silent")}</span></p>` : ""}<label class="choice"><span>${t("vo_words")}</span><textarea id="vo_text" rows="5" dir="auto" placeholder="${t("vo_words_hint")}">${esc(this.text)}</textarea><small>${t("vo_words_say")}</small></label>${this.h.may().hears && !this.text ? `<button class="btn" data-act="vo_words" ${this.busy ? "disabled" : ""}>${i("quill")}${t(this.busy ? "vo_writing" : "vo_write")}</button>` : ""}`; feet = `<button class="btn" data-act="vo_again">${t("vo_again")}</button><button class="btn main" data-first data-act="vo_put">${t("vo_put")}</button>`; }
    this.h.pop(`<div class="menu sheet voicebox" role="dialog" aria-label="${t("vo_title")}"><h2>${t("vo_title")}</h2>${body}${feet ? `<div class="feet">${feet}</div>` : ""}</div>`);
  }
  private kept(): void { const a = this.h.root().querySelector<HTMLTextAreaElement>("#vo_text"); if (a) this.text = a.value; }
  private async start(): Promise<void> {
    const run = ++this.run; let mic: MediaStream; try { mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch (e) { this.h.toast(this.h.t(["NotFoundError", "OverconstrainedError"].includes((e as Error).name) ? "sk_no_mic" : (e as Error).name === "NotReadableError" ? "vo_taken" : "sk_no_right")); return; }
    if (run !== this.run || !this.box()) { for (const x of mic.getTracks()) x.stop(); return; }
    this.mic = mic; this.parts = []; this.secs = 0; this.held = false; this.loud = 0; this.text = ""; this.soft = ""; const type = AAC.find((x) => MediaRecorder.isTypeSupported(x)), rec = this.rec = new MediaRecorder(mic, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32_000 }); rec.ondataavailable = (e) => { if (e.data.size) this.parts.push(e.data); }; rec.start(1000);
    mic.getAudioTracks()[0]!.onended = () => { if (this.step === "on") void this.end(); }; try { this.sum = new AudioContext(); this.look = this.sum.createAnalyser(); this.sum.createMediaStreamSource(mic).connect(this.look); } catch { this.look = null; this.loud = 1; } try { this.awake = await (navigator as unknown as { wakeLock?: { request(x: string): Promise<{ release(): Promise<void> }> } }).wakeLock?.request("screen") ?? null; } catch { /* the screen may go dark; the recording waits then */ }
    this.step = "on"; this.sheet(); if (this.live()) this.listen(); let last = performance.now(); this.timer = window.setInterval(() => { const now = performance.now(); if (!this.held) this.secs += (now - last) / 1000; last = now; if (!this.box()) { this.quit(); return; } this.beat(); if (this.secs >= LONGEST) { this.h.toast(this.h.t("vo_full", { n: LONGEST / 60 })); void this.end(); } }, TICK);
  }
  private beat(): void {
    const b = this.box()!, tm = b.querySelector(".tm"); if (tm && tm.textContent !== clock(this.secs)) tm.textContent = clock(this.secs); let p = 0; if (this.look && !this.held) { const a = new Uint8Array(this.look.fftSize); this.look.getByteTimeDomainData(a); for (const x of a) p = Math.max(p, Math.abs(x - 128) / 128); this.loud = Math.max(this.loud, p); } b.querySelector<HTMLElement>(".level i")?.style.setProperty("inline-size", `${Math.round(Math.min(1, p * 1.600) * 100)}%`);
  }
  private listen(): void {
    const E = EARS()!, ear = this.ear = new E(); ear.lang = this.lang(); ear.continuous = true; ear.interimResults = true; ear.onresult = (e) => { if (this.ear !== ear) return; let soft = ""; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]!, s = r[0]!.transcript; if (r.isFinal) this.text += joined(this.text, s); else soft += s; } this.soft = soft; const el = this.box()?.querySelector(".heard"); if (el) el.textContent = this.text + (soft ? joined(this.text, soft) : "") || this.h.t("sk_now"); };
    ear.onerror = () => undefined; let quick = 0, from = Date.now(); ear.onend = () => { if (this.ear !== ear || this.held || this.step !== "on") return; quick = Date.now() - from < 500 ? quick + 1 : 0; from = Date.now(); if (quick < 5) try { ear.start(); } catch { /* the words can still be typed */ } }; try { ear.start(); } catch { this.ear = null; }
  }
  private hold(): void { const on = !this.held; this.held = on; try { if (on) { this.rec?.pause(); this.ear?.stop(); if (this.soft) { this.text += joined(this.text, this.soft); this.soft = ""; } } else { this.rec?.resume(); this.ear?.start(); } } catch { /* it was so already */ } this.sheet(); }
  /** The microphone is let go at once, whatever comes next. */
  private free(): void { clearInterval(this.timer); const e = this.ear; this.ear = null; try { e?.stop(); } catch { /* it had ended already */ } for (const x of this.mic?.getTracks() ?? []) { x.onended = null; x.stop(); } this.mic = null; void this.sum?.close().catch(() => undefined); this.sum = null; this.look = null; void this.awake?.release().catch(() => undefined); this.awake = null; }
  private quit(): void { this.run++; const r = this.rec; this.rec = null; if (r && r.state !== "inactive") { r.ondataavailable = null; r.stop(); } this.free(); this.parts = []; this.step = "ready"; this.text = ""; this.soft = ""; this.file = null; this.busy = false; if (this.url) { this.h.sounds.drop(this.url); URL.revokeObjectURL(this.url); this.url = ""; } }
  private async end(): Promise<void> {
    const r = this.rec, run = this.run; if (!r || this.step !== "on") return; this.step = "making"; if (this.soft) { this.text += joined(this.text, this.soft); this.soft = ""; } await new Promise<void>((ok) => { r.onstop = () => ok(); if (r.state === "inactive") ok(); else r.stop(); }); this.rec = null; this.free(); if (run !== this.run) return; this.sheet(); const whole = new Blob(this.parts, { type: r.mimeType }); this.parts = []; let b: Blob = whole, end = "m4a";
    if (!/^audio\/mp4/.test(r.mimeType)) try { const a = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await whole.arrayBuffer()); b = new Blob([wavOf(a.getChannelData(0), a.sampleRate) as Uint8Array<ArrayBuffer>], { type: "audio/wav" }); end = "wav"; } catch { end = /ogg/.test(r.mimeType) ? "ogg" : "webm"; }
    if (run !== this.run) return; if (!b.size) { this.quit(); this.sheet(); this.h.toast(this.h.t("vo_lost")); return; } const d = new Date(), two = (n: number): string => String(n).padStart(2, "0"); this.file = new File([b], `${this.h.t("vo_title")} ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}.${two(d.getMinutes())}.${end}`, { type: b.type.split(";")[0]! }); this.url = URL.createObjectURL(b); this.step = "done"; this.sheet();
  }
  act(a: string, _v: string, el: HTMLElement): boolean {
    if (!a.startsWith("vo_")) return false; switch (a) {
      case "vo_open": this.quit(); this.k = Number(el.closest<HTMLElement>(".win")?.dataset["k"] ?? 0); this.sheet(); break; case "vo_go": { const l = this.h.root().querySelector<HTMLSelectElement>("#vo_lang")?.value; if (l) this.h.keep(l); void this.start(); break; } case "vo_hold": this.hold(); break; case "vo_done": void this.end(); break; case "vo_drop": this.quit(); this.h.pop(null); break; case "vo_again": this.quit(); this.sheet(); break;
      case "vo_words": { this.kept(); this.busy = true; this.sheet(); const f = this.file!; void this.h.words(this.k, f, this.lang()).then((r) => { if (this.file !== f) return; this.busy = false; this.kept(); if (r.error) this.h.trouble(r); else if (!this.text.trim()) this.text = (r.v as { text: string }).text; if (this.box()) this.sheet(); }); break; }
      case "vo_put": { this.kept(); const f = this.file!, w = this.text.trim(); this.h.pop(null); this.h.put(this.k, f, `<p><b>${esc(this.h.t("vo_line", { t: clock(this.secs) }))}</b></p>${w.split(/\n{2,}/).filter(Boolean).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("")}`); this.quit(); break; }
    } return true;
  }
}
