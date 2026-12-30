/** The one player of the person's own sounds (NOTICE part 4, owner 2026-12-25): every place that rings asks ringFor, so the sound chosen
 *  on the sound screen (ts/src/soundview.ts) is the one heard, on any page. Where a page cannot play the device's own sound, the spare
 *  tone handed in plays instead: never silence for danger. Rules: ts/src/sounds.ts. Nothing leaves the device. */
import { playSound } from "./keytones.js";
import { nightVolume, pickSound } from "./sounds.js";
import type { SoundPlan, SoundPrefsFor, SoundRecipe } from "./sounds.js";
import { SOUNDS } from "./sounds.generated.js";
import { loadPrefs } from "./soundprefs.js";
import { keptFile, keptValue } from "./storage.js";

export const SY_KEY = "lynkomni.soundpicks.v1", SY_FILES = "sound_files";
/** A sound that goes on until somebody answers stops by itself after this long; the alert then calls the next person. */
const SY_LONGEST_S = 120;
/** What is kept for one sound: the original as it came, the recipe on top of it, and the finished sound every place plays. */
export interface KeptSound { original: ArrayBuffer; recipe: SoundRecipe; ready: ArrayBuffer; vibration: number[] }
export function loadPicks(): SoundPrefsFor { try { const p = JSON.parse(keptValue(SY_KEY) ?? "{}") as SoundPrefsFor; return p && typeof p === "object" ? p : {}; } catch { return {}; } }

/** The one player: a sound of the person's own, LynkOmni's tone, or nothing where the device plays its own. */
let syAudio: AudioContext | null = null, syPlaying: AudioBufferSourceNode | null = null;
export const syContext = (): AudioContext | null => { const AC = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext; if (!AC) return null; syAudio ??= new AC(); if (syAudio.state === "suspended") void syAudio.resume(); return syAudio; };
export function stopSound(): void { try { syPlaying?.stop(); } catch { /* already over */ } syPlaying = null; }
export function sySamples(x: Float32Array, rate: number, volume: number, times: number, pauseMs: number, over: () => void, on = false): boolean {
  const ac = syContext(); if (!ac || !x.length) return false;
  stopSound();
  const gap = Math.round((pauseMs * rate) / 1000), all = new Float32Array(x.length * times + gap * (on ? times : times - 1));   // a sound that goes on keeps its pause at the end too
  for (let i = 0; i < times; i++) all.set(x, i * (x.length + gap));
  const b = ac.createBuffer(1, all.length, rate); b.getChannelData(0).set(all);
  const n = ac.createBufferSource(), g = ac.createGain(); n.buffer = b; n.loop = on; g.gain.value = (volume / 100) ** 2; n.connect(g).connect(ac.destination);
  n.onended = () => { if (syPlaying === n) { syPlaying = null; over(); } }; syPlaying = n; n.start(); if (on) n.stop(ac.currentTime + SY_LONGEST_S); return true;
}
/** Plays the plan of one message (ts/src/sounds.ts soundForMessage). Returns false when the device must play its own sound: the caller
 *  then shows the notification with the device's sound, or its spare tone. Never throws and never leaves danger silent. */
export async function playPlan(plan: SoundPlan, vibration = true, group = "other"): Promise<boolean> {
  const buzz = (p: number[]): void => { try { if (vibration && typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(p); } catch { /* no vibration here */ } };
  if (plan.source === "silent") return true;
  if (plan.source === "vibrate") { buzz([200, 100, 200]); return true; }
  if (plan.source === "lynk") { const say = (): void => playSound(SOUNDS, `group_${group}`, { tones: true, vibration, volume: plan.volume < 34 ? "low" : plan.volume < 67 ? "medium" : "high" });   // each group has its own pattern, so the ear knows which it is
    say(); if (plan.repeat !== "once") for (let i = 1; i < 3; i++) setTimeout(say, i * plan.pause_ms); return true; }
  if (plan.source !== "device" && plan.id) {
    const f = await keptFile<KeptSound>(SY_FILES, plan.id), ac = syContext();
    if (f && ac) { try { const b = await ac.decodeAudioData(f.ready.slice(0)); buzz(f.vibration); return sySamples(b.getChannelData(0), b.sampleRate, plan.volume, plan.repeat === "three" ? 3 : 1, plan.pause_ms, () => undefined, plan.repeat === "until_answered"); } catch { return false; } }
  }
  return false;
}
/** Another phone at this counter rings already (ts/src/noticebeside.ts): this one only lights up. Danger, security and calls always ring. */
let syBeside: ((kind: string) => "ring" | "light") | null = null;
export function besideWith(fn: ((kind: string) => "ring" | "light") | null): void { syBeside = fn; }
/** Rings for one group with the person's choice; spare plays where the device's own sound cannot be played from here. */
export function ringFor(group: string, spare: () => void, o: { kind?: string; service?: string; person?: string; vibration?: boolean; /** The message kind phones side by side decide by, where it is not a kind of its own. */ beside?: string } = {}): void {
  const k = o.beside ?? o.kind; if (k && syBeside?.(k) === "light") return;
  const prefs = loadPicks(), plan = pickSound(prefs, group, o); if (prefs.night) plan.volume = nightVolume(plan.volume, group, new Date().getHours());
  void playPlan(plan, o.vibration ?? loadPrefs().vibration, group).then((done) => { if (!done) spare(); }, () => spare());
}
