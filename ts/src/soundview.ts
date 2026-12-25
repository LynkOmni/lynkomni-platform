/** Choose your sounds (NOTICE part 4, points 23 to 36, owner 2026-12-25): the one screen where a person, or the manager of a shared
 *  device, chooses the sound of each group and edits it. Rules from ts/src/sounds.ts, the editing from ts/src/soundedit.ts. The original
 *  and the finished sound stay on this device (ts/src/storage.ts, item sound_files); nothing is sent. Words: sy_ in web/sounds. */
import { noticeHtml } from "./errorbox.js";
import { playSound } from "./keytones.js";
import { SOUNDS } from "./sounds.generated.js";
import { SOUND_CHOICE, SOUND_EDIT } from "./soundchoice.generated.js";
import { alike, applyRecipe, joinSounds, loudnessDb, mixDown, soundMs, soundPicture, toRate, vibrationFrom, wavFile } from "./soundedit.js";
import { pickSound, recipeProblems, soundProblem } from "./sounds.js";
import type { SoundPick, SoundPlan, SoundPrefsFor, SoundRecipe, SoundRepeat, SoundSource } from "./sounds.js";
import { dropFile, keepFile, keepValue, keptFile, keptFileNames, keptValue } from "./storage.js";
import type { Icon, T } from "./shell.js";

const SY_KEY = "lynkomni.soundpicks.v1", SY_FILES = "sound_files";
/** The groups in their fixed order: everything first, then by how much they matter (a scale, not an alphabet). */
export const SOUND_ROWS = ["all", "danger", "security", "call", "messages", "orders", "money", "work", "reminders", "other"] as const;
export type SoundRow = (typeof SOUND_ROWS)[number];
/** What is kept for one sound: the original as it came, the recipe on top of it, and the finished sound every place plays. */
interface KeptSound { original: ArrayBuffer; recipe: SoundRecipe; ready: ArrayBuffer; vibration: number[] }
type SyProblem = "open" | "big" | "long" | "short" | "quiet" | "never";
interface Draft { source: SoundSource; volume: number; repeat: SoundRepeat; bytes: ArrayBuffer | null; samples: Float32Array | null; recipe: SoundRecipe; problem: SyProblem | null; more: boolean }

const syEsc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const syNum = (v: unknown, lo: number, hi: number, or: number): number => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? v as number : or);
export function loadPicks(): SoundPrefsFor { try { const p = JSON.parse(keptValue(SY_KEY) ?? "{}") as SoundPrefsFor; return p && typeof p === "object" ? p : {}; } catch { return {}; } }
const syOne = (p: SoundPrefsFor, row: string): SoundPick | undefined => (row === "all" ? p.all : p.group?.[row]);

/** The one player: a sound of the person's own, LynkOmni's tone, or nothing where the device plays its own. */
let syAudio: AudioContext | null = null, syPlaying: AudioBufferSourceNode | null = null;
const syContext = (): AudioContext | null => { const AC = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext; if (!AC) return null; syAudio ??= new AC(); if (syAudio.state === "suspended") void syAudio.resume(); return syAudio; };
export function stopSound(): void { try { syPlaying?.stop(); } catch { /* already over */ } syPlaying = null; }
function sySamples(x: Float32Array, rate: number, volume: number, times: number, pauseMs: number, over: () => void): boolean {
  const ac = syContext(); if (!ac || !x.length) return false;
  stopSound();
  const gap = Math.round((pauseMs * rate) / 1000), all = new Float32Array(x.length * times + gap * (times - 1));
  for (let i = 0; i < times; i++) all.set(x, i * (x.length + gap));
  const b = ac.createBuffer(1, all.length, rate); b.getChannelData(0).set(all);
  const n = ac.createBufferSource(), g = ac.createGain(); n.buffer = b; g.gain.value = (volume / 100) ** 2; n.connect(g).connect(ac.destination);
  n.onended = () => { if (syPlaying === n) { syPlaying = null; over(); } }; syPlaying = n; n.start(); return true;
}
/** Plays the plan of one message (ts/src/sounds.ts soundForMessage). Returns false when the device must play its own sound: the caller
 *  then shows the notification with the device's sound, or its spare tone. Never throws and never leaves danger silent. */
export async function playPlan(plan: SoundPlan, vibration = true): Promise<boolean> {
  const buzz = (p: number[]): void => { try { if (vibration && typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(p); } catch { /* no vibration here */ } };
  if (plan.source === "silent") return true;
  if (plan.source === "vibrate") { buzz([200, 100, 200]); return true; }
  if (plan.source === "lynk") { playSound(SOUNDS, "confirm", { tones: true, vibration, volume: plan.volume < 34 ? "low" : plan.volume < 67 ? "medium" : "high" }); return true; }
  if (plan.source !== "device" && plan.id) {
    const f = await keptFile<KeptSound>(SY_FILES, plan.id), ac = syContext();
    if (f && ac) { try { const b = await ac.decodeAudioData(f.ready.slice(0)); buzz(f.vibration); return sySamples(b.getChannelData(0), b.sampleRate, plan.volume, plan.repeat === "once" ? 1 : 3, plan.pause_ms, () => undefined); } catch { return false; } }
  }
  return false;
}

export class SoundHost {
  prefs: SoundPrefsFor = loadPicks(); open: SoundRow | null = null; draft: Draft | null = null; playing = false; recording = false; saved: "" | "device" | "visit" = "";
  private have: string[] | null = null; private near: string | null = null; private rec: MediaRecorder | null = null; private timer: ReturnType<typeof setTimeout> | null = null;
  /** redraw: draws the page again; mic: asks for the microphone through the page's own AccessGate and opens it, or null. */
  constructor(private o: { redraw: () => void; mic: () => Promise<MediaStream | null>; may?: () => boolean }) { void keptFileNames(SY_FILES).then((n) => { this.have = n; if (this.open === null && n.length) this.o.redraw(); }); }
  get may(): boolean { return this.o.may?.() ?? true; }
  plan(row: string): SoundPlan { return pickSound(this.prefs, row, { have: this.have }); }
  private keep(): void { keepValue(SY_KEY, JSON.stringify(this.prefs)); }
  private set(row: SoundRow, c: SoundPick | null): void {
    if (row === "all") { if (c) this.prefs.all = c; else delete this.prefs.all; }
    else { const g = { ...this.prefs.group }; if (c) g[row] = c; else delete g[row]; this.prefs.group = g; }
    this.keep();
  }
  begin(row: SoundRow): void {
    stopSound(); this.playing = false; this.saved = ""; this.near = null; this.open = row;
    const c = syOne(this.prefs, row), p = this.plan(row === "all" ? "other" : row);
    this.draft = { source: c?.source ?? "device", volume: c?.volume ?? p.volume, repeat: c?.repeat ?? p.repeat, bytes: null, samples: null, recipe: {}, problem: null, more: false };
    if (c?.id) { const id = c.id; void keptFile<KeptSound>(SY_FILES, id).then(async (f) => { if (!f || this.open !== row || !this.draft) return; await this.load(f.original, f.recipe); this.o.redraw(); }); }
  }
  shut(): void { stopSound(); this.stopRecording(); this.playing = false; this.open = null; this.draft = null; }
  private async load(bytes: ArrayBuffer, recipe: SoundRecipe): Promise<void> {
    const d = this.draft; if (!d) return;
    d.problem = null;
    if (bytes.byteLength > SOUND_EDIT.file_most_bytes) { d.problem = "big"; return; }
    try {
      const ac = syContext(); if (!ac) throw new Error("no sound here");
      const b = await ac.decodeAudioData(bytes.slice(0)), ch: Float32Array[] = []; for (let i = 0; i < b.numberOfChannels; i++) ch.push(b.getChannelData(i));
      d.samples = toRate(mixDown(ch), b.sampleRate); d.bytes = bytes; d.recipe = recipe;
      if (d.recipe.end_ms === undefined && soundMs(d.samples) > SOUND_EDIT.most_ms) d.recipe = { ...d.recipe, start_ms: 0, end_ms: SOUND_EDIT.most_ms };   // a whole song: its first 30 seconds to begin with
      this.check();
    } catch { d.problem = "open"; d.samples = null; d.bytes = null; }
  }
  async file(f: { size: number; arrayBuffer(): Promise<ArrayBuffer> }): Promise<void> {
    const d = this.draft; if (!d) return;
    if (f.size > SOUND_EDIT.file_most_bytes) d.problem = "big"; else { d.source = "file"; await this.load(await f.arrayBuffer(), {}); }
    this.o.redraw();
  }
  /** Another sound joined to the end, such as a spoken name after a chime; the joined sound is then the original. */
  async add(f: { size: number; arrayBuffer(): Promise<ArrayBuffer> }): Promise<void> {
    const d = this.draft, first = d?.samples; if (!d || !first) return;
    const before = { bytes: d.bytes, recipe: d.recipe }, head = this.result() ?? first;
    if (f.size > SOUND_EDIT.file_most_bytes) { d.problem = "big"; this.o.redraw(); return; }
    await this.load(await f.arrayBuffer(), {});
    if (!d.samples) { d.samples = first; d.bytes = before.bytes; d.recipe = before.recipe; d.problem = "open"; }
    else { const all = joinSounds([head, d.samples.slice(0, (SOUND_EDIT.most_ms * SOUND_EDIT.rate) / 1000)]); d.samples = all; d.bytes = wavFile(all).buffer; d.recipe = soundMs(all) > SOUND_EDIT.most_ms ? { start_ms: 0, end_ms: SOUND_EDIT.most_ms } : {}; this.check(); }
    this.o.redraw();
  }
  async record(): Promise<void> {
    const s = await this.o.mic(), MR = (globalThis as { MediaRecorder?: typeof MediaRecorder }).MediaRecorder;
    if (!s || !MR || !this.draft) { s?.getTracks().forEach((t) => t.stop()); return; }
    const parts: Blob[] = [], r = new MR(s); this.rec = r; this.recording = true;
    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    r.onstop = () => { s.getTracks().forEach((t) => t.stop()); this.recording = false; this.rec = null; const d = this.draft; if (!d) return; d.source = "recording"; void new Blob(parts).arrayBuffer().then((b) => this.load(b, { trim_silence: true })).then(() => this.o.redraw()); };
    r.start(); this.timer = setTimeout(() => this.stopRecording(), SOUND_EDIT.most_ms); this.o.redraw();
  }
  stopRecording(): void { if (this.timer) clearTimeout(this.timer); this.timer = null; if (this.rec && this.rec.state !== "inactive") this.rec.stop(); }
  private result(): Float32Array | null { const d = this.draft; return d?.samples && !recipeProblems(d.recipe, soundMs(d.samples)).length ? applyRecipe(d.samples, d.recipe) : null; }
  private check(): void {
    const d = this.draft; if (!d || !d.samples) return;
    const p = recipeProblems(d.recipe, soundMs(d.samples));
    d.problem = p.includes("too_long") ? "long" : p.length ? "short" : null;
  }
  change(k: keyof SoundRecipe | "cut_from" | "cut_to", v: number | boolean): void {
    const d = this.draft; if (!d?.samples) return;
    const all = soundMs(d.samples), r: SoundRecipe = { ...d.recipe };
    if (k === "cut_from" || k === "cut_to") { const [a, b] = r.cuts?.[0] ?? [0, all], x = Number(v), s = r.start_ms ?? 0, e = r.end_ms ?? all; r.cuts = [k === "cut_from" ? [syNum(x, s, b - 50, a), b] : [a, syNum(x, a + 50, e, b)]]; d.recipe = r; this.check(); return; }
    if (k === "start_ms") r.start_ms = syNum(v, 0, Math.max(0, (r.end_ms ?? all) - SOUND_EDIT.least_ms), 0);
    else if (k === "end_ms") r.end_ms = syNum(v, (r.start_ms ?? 0) + SOUND_EDIT.least_ms, all, all);
    else (r as Record<string, unknown>)[k] = v;
    const c = r.cuts?.[0]; if (c && (c[0] < (r.start_ms ?? 0) || c[1] > (r.end_ms ?? all))) delete r.cuts;   // the part is outside now
    d.recipe = r; this.check();
  }
  /** Cut out a part: the middle third to begin with; again puts it back. */
  cut(): void { const d = this.draft; if (!d?.samples) return; const r: SoundRecipe = { ...d.recipe }, s = r.start_ms ?? 0, e = r.end_ms ?? soundMs(d.samples), p = Math.floor((e - s) / 3); if (r.cuts) delete r.cuts; else r.cuts = [[s + p, e - p]]; d.recipe = r; this.check(); }
  listen(): void {
    const d = this.draft; if (!d) return;
    if (this.playing) { stopSound(); this.playing = false; this.o.redraw(); return; }
    const x = this.result();
    if (d.source === "lynk") void playPlan({ source: "lynk", id: null, from: "all", volume: d.volume, repeat: "once", pause_ms: 0, fallback: null });
    else if (x) this.playing = sySamples(x, SOUND_EDIT.rate, d.volume, d.repeat === "once" ? 1 : 3, SOUND_CHOICE.pause_ms.start, () => { this.playing = false; this.o.redraw(); });
    this.o.redraw();
  }
  async use(): Promise<void> {
    const d = this.draft, row = this.open; if (!d || !row || d.problem) return;
    const old = syOne(this.prefs, row)?.id, own = d.source === "file" || d.source === "recording", x = own ? this.result() : null;
    if (own && (!x || !d.bytes)) return;
    const c: SoundPick = { source: d.source, volume: d.volume, repeat: d.repeat, ...(x ? { id: `${row}-${Date.now().toString(36)}`, length_ms: soundMs(x), loudness_db: Math.round(loudnessDb(x)) } : {}) };
    const why = soundProblem(c, row);
    if (why) { d.problem = why === "never_silent" ? "never" : why === "too_short" ? "short" : why === "too_quiet" ? "quiet" : "open"; this.o.redraw(); return; }
    let kept = true;
    if (x && d.bytes && c.id) {
      this.near = null;
      for (const g of SOUND_ROWS) { const o = g === row ? undefined : syOne(this.prefs, g); if (!o?.id) continue; const f = await keptFile<KeptSound>(SY_FILES, o.id); if (f && alike(x, syWav(f.ready)) >= 85) { this.near = g; break; } }
      const ready = wavFile(x).buffer, value: KeptSound = { original: d.bytes, recipe: d.recipe, ready, vibration: vibrationFrom(x) };
      kept = await keepFile(SY_FILES, c.id, value, d.bytes.byteLength + ready.byteLength);
    }
    this.set(row, c);
    if (old && old !== c.id) await dropFile(SY_FILES, old);
    this.have = await keptFileNames(SY_FILES); stopSound(); this.playing = false; this.saved = kept ? "device" : "visit"; this.open = null; this.draft = null; this.o.redraw();
  }
  async back(row: SoundRow): Promise<void> { const old = syOne(this.prefs, row)?.id; this.set(row, null); if (old) await dropFile(SY_FILES, old); this.saved = "device"; this.near = null; this.open = null; this.draft = null; this.o.redraw(); }
  get alikeTo(): string | null { return this.near; }
  /** A button of this screen; true when it was one. */
  act(a: string): boolean {
    if (!a.startsWith("sy:")) return false;
    if (!this.may) return true;
    const [, what = "", v = ""] = a.split(":"), d = this.draft;
    if (what === "open") this.begin(v as SoundRow);
    else if (what === "shut") this.shut();
    else if (what === "src" && d) { stopSound(); this.playing = false; if (v === "same" && this.open) { void this.back(this.open); return true; } d.source = v as SoundSource; d.problem = null; if (v !== "file" && v !== "recording") { d.samples = null; d.bytes = null; d.recipe = {}; } if (SOUND_CHOICE.never_silent.includes(this.open as never) && SOUND_CHOICE.without_sound.includes(v as never)) d.problem = "never"; }
    else if (what === "rec") { if (this.recording) this.stopRecording(); else void this.record(); return true; }
    else if (what === "listen") { this.listen(); return true; }
    else if (what === "ready" && d) { const r = d.recipe, keep: SoundRecipe = { ...(r.start_ms !== undefined ? { start_ms: r.start_ms } : {}), ...(r.end_ms !== undefined ? { end_ms: r.end_ms } : {}), ...(r.cuts ? { cuts: r.cuts } : {}) }; d.recipe = { ...keep, ...(SOUND_EDIT.ready as Record<string, SoundRecipe>)[v] }; this.check(); }
    else if (what === "cut") this.cut();
    else if (what === "more" && d) d.more = !d.more;
    else if (what === "rep" && d) d.repeat = v as SoundRepeat;
    else if (what === "undo" && d) { d.recipe = {}; if (d.samples && soundMs(d.samples) > SOUND_EDIT.most_ms) d.recipe = { start_ms: 0, end_ms: SOUND_EDIT.most_ms }; d.volume = SOUND_CHOICE.volume.start; this.check(); }
    else if (what === "use") { void this.use(); return true; }
    this.o.redraw(); return true;
  }
  /** A slider, a switch or the file box; true when it was one. final: the finger left the slider (then the picture is drawn again). */
  input(el: HTMLInputElement, final: boolean): boolean {
    const k = el.dataset["sy"]; if (!k) return false;
    const d = this.draft; if (!d || !this.may) return true;
    if (k === "file") { const f = el.files?.[0]; if (f && final) void this.file(f); return true; }
    if (k === "add") { const f = el.files?.[0]; if (f && final) void this.add(f); return true; }
    if (k === "volume") d.volume = syNum(Number(el.value), 0, 100, d.volume);
    else this.change(k as keyof SoundRecipe | "cut_from" | "cut_to", el.type === "checkbox" ? el.checked : Number(el.value));
    if (final) this.o.redraw(); else { const out = el.closest("label")?.querySelector("output"); if (out) out.textContent = out.dataset["ms"] ? syEsc((out.dataset["ms"] ?? "").replace("{n}", syAt(Number(el.value)))) : el.value; }
    return true;
  }
}
const syAt = (ms: number): string => (ms / 1000).toFixed(1);
/** The samples of our own finished file (always one channel, 16 bits, the editor's rate). */
function syWav(b: ArrayBuffer): Float32Array { const v = new DataView(b, 44), x = new Float32Array(v.byteLength >> 1); for (let i = 0; i < x.length; i++) x[i] = v.getInt16(i * 2, true) / 32767; return x; }

/** What a group plays now, in words. */
export function soundNow(h: SoundHost, row: SoundRow, t: T): string {
  const c = syOne(h.prefs, row); if (!c && row !== "all") return h.prefs.all && h.plan(row).from === "all" ? t("sy_same") : t("sy_device");
  const p = h.plan(row === "all" ? "other" : row);
  return t(p.source === "file" || p.source === "recording" ? "sy_own" : `sy_${p.source}`);
}
export function soundChoiceHtml(h: SoundHost, t: T, icon: Icon, lang = "en"): string {
  const E = (k: string, v?: Record<string, string | number>): string => syEsc(t(k, v)), n = (ms: number): string => new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(ms / 1000);
  const chip = (act: string, on: boolean, label: string): string => `<button type="button" class="sy-chip${on ? " on" : ""}" aria-pressed="${on}" data-act="${act}">${label}</button>`;
  const slide = (k: string, label: string, lo: number, hi: number, v: number, step: number, shown: string, ms = false): string => `<label class="sy-slide"><span>${label}</span><input type="range" data-sy="${k}" min="${lo}" max="${hi}" step="${step}" value="${v}"${ms ? ` aria-valuetext="${syEsc(shown)}"` : ""}><output${ms ? ` data-ms="${E("sy_seconds")}"` : ""}>${syEsc(shown)}</output></label>`;
  const editor = (row: SoundRow): string => {
    const d = h.draft; if (!d) return "";
    const own = d.source === "file" || d.source === "recording", r = d.recipe, x = d.samples, all = x ? soundMs(x) : 0, start = r.start_ms ?? 0, end = r.end_ms ?? all;
    const sources = [...(row === "all" ? [] : ["same"]), "device", "lynk", "vibrate", "silent"].map((s) => chip(`sy:src:${s}`, !own && (s === "same" ? false : d.source === s), E(`sy_${s}`))).join("") + (own ? chip(`sy:src:${d.source}`, true, E("sy_own")) : "");
    const pic = x ? soundPicture(x, 60) : [], top = Math.max(...pic, 1), gone = r.cuts?.[0], bars = x ? pic.map((v0, i) => { const at = ((i + 0.5) * all) / 60, v = (v0 * 94) / top; return `<rect x="${i * 5 + 1}" y="${50 - Math.max(1, v / 2)}" width="3" height="${Math.max(2, v)}"${at < start || at > end || (gone && at >= gone[0] && at <= gone[1]) ? ' class="off"' : ""}/>`; }).join("") : "";
    const lim = SOUND_EDIT.limits as Record<string, readonly [number, number]>;
    const more = d.more && x ? `<div class="sy-more">${Object.entries(lim).map(([k, [lo, hi]]) => { const ms = k.endsWith("_ms"), v = (r as Record<string, number | undefined>)[k] ?? (k === "speed_pct" ? 100 : 0); return slide(k, E(`sy_${k}`), lo, hi, v, ms ? 100 : k === "speed_pct" ? 5 : 1, ms ? t("sy_seconds", { n: n(v) }) : new Intl.NumberFormat(lang, k === "speed_pct" ? { style: "percent" } : { signDisplay: "exceptZero" }).format(k === "speed_pct" ? v / 100 : v), ms); }).join("")}
      ${SOUND_EDIT.switches.map((k) => `<label class="sy-tick"><input type="checkbox" data-sy="${k}"${(r as Record<string, unknown>)[k] ? " checked" : ""}><span>${E(`sy_${k}`)}</span></label>`).join("")}</div>` : "";
    const wrong = d.problem ? noticeHtml(t, { level: "error", text: t(`sy_e_${d.problem}`), how: t(`sy_f_${d.problem}`) }) : "";
    const edit = x ? `<svg class="sy-wave" viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label="${E("sy_picture")}">${bars}</svg>
      ${slide("start_ms", E("sy_start"), 0, all, start, 50, t("sy_seconds", { n: n(start) }), true)}${slide("end_ms", E("sy_end"), 0, all, end, 50, t("sy_seconds", { n: n(end) }), true)}
      ${gone ? slide("cut_from", E("sy_cut_from"), start, end, gone[0], 50, t("sy_seconds", { n: n(gone[0]) }), true) + slide("cut_to", E("sy_cut_to"), start, end, gone[1], 50, t("sy_seconds", { n: n(gone[1]) }), true) : ""}
      <div class="sy-row"><button type="button" class="sy-btn" data-act="sy:cut:" aria-pressed="${Boolean(gone)}">${E(gone ? "sy_cut_back" : "sy_cut")}</button><label class="sy-btn sy-file">${icon("ui-plus")}<span>${E("sy_add")}</span><input type="file" accept="audio/*" data-sy="add"></label></div>
      <div class="sy-row" role="group" aria-label="${E("sy_ready")}"><span class="sy-lead">${E("sy_ready")}</span>${Object.keys(SOUND_EDIT.ready).map((k) => chip(`sy:ready:${k}`, false, E(`sy_r_${k}`)).replace(' aria-pressed="false"', "")).join("")}</div>
      <button type="button" class="sy-btn" data-act="sy:more:" aria-expanded="${d.more}">${E("sy_more")}</button>${more}` : "";
    const heard = d.source === "lynk" || x !== null, sounds = d.source !== "silent" && d.source !== "vibrate";
    const rep = (["once", "three", ...(row === "danger" || row === "call" ? ["until_answered"] : [])] as SoundRepeat[]);
    return `<div class="sy-edit" role="group" aria-label="${E(`sy_g_${row}`)}"><div class="sy-row" role="group" aria-label="${E("sy_sound")}">${sources}</div>
      <div class="sy-row"><label class="sy-btn sy-file">${icon("ui-plus")}<span>${E("sy_pick")}</span><input type="file" accept="audio/*" data-sy="file"></label><button type="button" class="sy-btn" data-act="sy:rec:" aria-pressed="${h.recording}">${E(h.recording ? "sy_rec_stop" : "sy_record")}</button></div>
      ${h.recording ? `<p class="sy-note" role="status">${E("sy_rec_on")}</p>` : ""}${wrong}${edit}
      ${sounds ? slide("volume", E("sy_volume"), 0, 100, d.volume, 5, new Intl.NumberFormat(lang).format(d.volume)) : ""}
      ${sounds ? `<div class="sy-row" role="group" aria-label="${E("sy_repeat")}"><span class="sy-lead">${E("sy_repeat")}</span>${rep.map((k) => chip(`sy:rep:${k}`, d.repeat === k, E(`sy_${k}`))).join("")}</div>` : ""}
      <div class="sy-row sy-end">${heard ? `<button type="button" class="sy-btn" data-act="sy:listen:">${E(h.playing ? "sy_stop" : "sy_listen")}</button>` : ""}${x ? `<button type="button" class="sy-btn" data-act="sy:undo:">${E("sy_undo_all")}</button>` : ""}<button type="button" class="sy-btn" data-act="sy:shut:">${E("sy_cancel")}</button><button type="button" class="sy-btn primary" data-act="sy:use:"${d.problem || (own && !x) ? " disabled" : ""}>${E("sy_use")}</button></div></div>`;
  };
  const rows = SOUND_ROWS.map((row) => { const gone = h.plan(row === "all" ? "other" : row).fallback === "gone" && syOne(h.prefs, row)?.id;
    return `<li class="sy-item" data-sound-row="${row}"><div class="sy-head"><span class="sy-name">${E(`sy_g_${row}`)}</span><span class="sy-now">${syEsc(soundNow(h, row, t))}</span>${h.open === row ? "" : `<button type="button" class="sy-btn" data-act="sy:open:${row}"${h.may ? "" : " disabled"}>${E("sy_change")}</button>`}</div>${gone ? `<p class="sy-note">${E("sy_gone")}</p>` : ""}${h.open === row ? editor(row) : ""}</li>`; }).join("");
  const near = h.alikeTo ? noticeHtml(t, { level: "info", text: t("sy_alike", { group: t(`sy_g_${h.alikeTo}`) }) }) : "";
  return `<section class="sy" aria-labelledby="syT"><h2 id="syT">${E("sy_title")}</h2><p class="sy-note">${E("sy_intro")}</p>${h.saved ? noticeHtml(t, { level: h.saved === "device" ? "success" : "warning", text: t(h.saved === "device" ? "sy_saved" : "sy_this_visit") }) : ""}${near}
    <ul class="sy-list">${rows}</ul><p class="sy-note">${E("sy_browser")}</p></section>`;
}
