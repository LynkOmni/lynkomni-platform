/** Which sound plays, and what an edit may do (NOTICE part 4, owner 2026-12-25): LynkOmni always uses the device's own sound, and the
 *  person may choose any sound from the device for everything, a group, a service, a kind or one person. The port of core/sounds.py on
 *  catalog/sounds.v1.json (`python3 tools/sounds_vectors.py`; contract/vectors/sounds.v1.json). The editing is ts/src/soundedit.ts. */
import { presentNotice } from "./notice.js";
import { SOUND_CHOICE, SOUND_EDIT } from "./soundchoice.generated.js";

/** The language for dates and numbers: a tag the browser does not know (the made-up test languages) counts as English. */
export const wordsLang = (l: string | undefined): string => (l !== undefined && /^[a-z]{2,3}(-|$)/.test(l) && !l.startsWith("xx") ? l : "en");

export type SoundSource = keyof typeof SOUND_CHOICE.sources;
export type SoundRepeat = (typeof SOUND_CHOICE.repeat)[number];
export type SoundLevel = (typeof SOUND_CHOICE.order)[number];
export interface SoundPick { source: SoundSource; id?: string; volume?: number; repeat?: SoundRepeat; pause_ms?: number; length_ms?: number; loudness_db?: number }
export interface SoundPrefsFor { person?: Record<string, SoundPick>; kind?: Record<string, SoundPick>; service?: Record<string, SoundPick>; group?: Record<string, SoundPick>; all?: SoundPick; /** softer from 21:00 to 07:00 */ night?: boolean }
export interface SoundPlan { source: SoundSource; id: string | null; from: SoundLevel | "device"; volume: number; repeat: SoundRepeat; pause_ms: number; fallback: string | null }
export interface SoundRecipe { start_ms?: number; end_ms?: number; cuts?: readonly (readonly [number, number])[]; gain_db?: number; fade_in_ms?: number; fade_out_ms?: number; bass_db?: number; middle_db?: number; treble_db?: number;
  speed_pct?: number; pitch?: number; even?: boolean; rising?: boolean; trim_silence?: boolean; less_noise?: boolean; clear_voice?: boolean }

const SO_NEVER = SOUND_CHOICE.never_silent as readonly string[], SO_NONE = SOUND_CHOICE.without_sound as readonly string[], SO_ON = SOUND_CHOICE.repeat_until_for as readonly string[];
const soFile = (s: string): boolean => s === "file" || s === "recording";
export const deviceSound = (group: string): string => (SOUND_CHOICE.device_sound as Record<string, string>)[group] ?? SOUND_CHOICE.device_sound.other;

/** null when this choice may be kept for this group, else why not. */
export function soundProblem(c: SoundPick, group: string): string | null {
  if (!(c.source in SOUND_CHOICE.sources)) return "unknown_source";
  if (soFile(c.source) && !c.id) return "no_file";
  if (c.repeat === "until_answered" && !SO_ON.includes(group)) return "until_answered";
  if (!SO_NEVER.includes(group)) return null;
  const least = SOUND_CHOICE.never_silent_least;
  if (SO_NONE.includes(c.source)) return "never_silent";
  if (soFile(c.source) && (c.length_ms ?? 0) < least.length_ms) return "too_short";
  if ((c.volume ?? SOUND_CHOICE.volume.start) < least.volume || (soFile(c.source) && (c.loudness_db ?? -99) < least.loudness_db)) return "too_quiet";
  return null;
}
/** The sound for one message: person, kind, service, group, everything, then the device's own. have: the sounds still on this device. */
export function pickSound(prefs: SoundPrefsFor, group: string, o: { kind?: string | null; service?: string | null; person?: string | null; have?: readonly string[] | null } = {}): SoundPlan {
  let fell: string | null = null;
  for (const level of SOUND_CHOICE.order) {
    const key = level === "group" ? group : level === "all" ? null : o[level] ?? null;
    let c = level === "all" ? prefs.all : key ? prefs[level]?.[key] : undefined;
    if (!c) continue;
    if (level === "all" && c.repeat === "until_answered" && !SO_ON.includes(group)) c = { ...c, repeat: "once" };
    const why = soundProblem(c, group) ?? (soFile(c.source) && o.have && !o.have.includes(c.id ?? "") ? "gone" : null);
    if (why) { fell = fell ?? why; continue; }
    return { source: c.source, id: c.id || (c.source === "device" ? deviceSound(group) : null), from: level, volume: c.volume ?? SOUND_CHOICE.volume.start, repeat: c.repeat ?? "once", pause_ms: c.pause_ms ?? SOUND_CHOICE.pause_ms.start, fallback: fell };
  }
  return { source: "device", id: deviceSound(group), from: "device", volume: SOUND_CHOICE.volume.start, repeat: group === "danger" ? "until_answered" : "once", pause_ms: SOUND_CHOICE.pause_ms.start, fallback: fell };
}
/** The sound of one message now, or null: a quiet level, quiet hours (danger and security still sound), or another device is in use. */
export function soundForMessage(prefs: SoundPrefsFor, kind: string, o: { service?: string | null; person?: string | null; have?: readonly string[] | null; quiet?: boolean; inUse?: boolean } = {}): SoundPlan | null {
  const group = presentNotice(kind).sound;
  if (group === null || o.inUse === false || (o.quiet && !SO_NEVER.includes(group))) return null;
  return pickSound(prefs, group, { ...o, kind });
}
/** What is wrong with an edit of a sound of this length; empty when it may be used. */
export function recipeProblems(r: SoundRecipe, lengthMs: number): string[] {
  const start = r.start_ms ?? 0, end = r.end_ms ?? lengthMs, out: string[] = [];
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= end || end > lengthMs) return ["crop"];
  let left = end - start, at = start;
  for (const [a, b] of r.cuts ?? []) { if (!(at <= a && a < b && b <= end)) { out.push("cuts"); break; } left -= b - a; at = b; }
  for (const [k, [lo, hi]] of Object.entries(SOUND_EDIT.limits)) { const v = r[k as keyof SoundRecipe]; if (v !== undefined && (!Number.isInteger(v) || (v as number) < lo || (v as number) > hi)) out.push(k); }
  if (!out.includes("speed_pct")) left = Math.floor((left * 100) / (r.speed_pct ?? 100));
  if (left < SOUND_EDIT.least_ms) out.push("too_short");
  if (left > SOUND_EDIT.most_ms) out.push("too_long");
  if ((r.fade_in_ms ?? 0) + (r.fade_out_ms ?? 0) > Math.max(left, 0) && !out.includes("fade_in_ms") && !out.includes("fade_out_ms")) out.push("fades");
  return out;
}

/** Softer at night, only when the person asked for it (point 133): never for danger or security, no microphone. */
export function nightVolume(volume: number, group: string, hour: number): number {
  const n = SOUND_CHOICE.night;
  return (n.never_for as readonly string[]).includes(group) || !(hour >= n.from_hour || hour < n.to_hour) ? volume : Math.floor((volume * n.volume_pct) / 100);
}
export type SoundSet = keyof typeof SOUND_CHOICE.sets;
/** A ready set for every group at once (point 134); what the person made or picked themselves stays. */
export function withSet(prefs: SoundPrefsFor, name: SoundSet): SoundPrefsFor {
  const own = (c?: SoundPick): boolean => c !== undefined && soFile(c.source), s = SOUND_CHOICE.sets[name] as unknown as Record<string, SoundPick>, { all, ...rest } = s;
  return { ...prefs, all: own(prefs.all) ? prefs.all! : { ...all! }, group: { ...rest, ...Object.fromEntries(Object.entries(prefs.group ?? {}).filter(([, c]) => own(c))) } };
}
