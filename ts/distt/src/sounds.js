/** Which sound plays, and what an edit may do (NOTICE part 4, owner 2026-12-25): LynkOmni always uses the device's own sound, and the
 *  person may choose any sound from the device for everything, a group, a service, a kind or one person. The port of core/sounds.py on
 *  catalog/sounds.v1.json (`python3 tools/sounds_vectors.py`; contract/vectors/sounds.v1.json). The editing is ts/src/soundedit.ts. */
import { presentNotice } from "./notice.js";
import { SOUND_CHOICE, SOUND_EDIT } from "./soundchoice.generated.js";
/** The language for dates and numbers: a tag the browser does not know (the made-up test languages) counts as English. */
export const wordsLang = (l) => (l !== undefined && /^[a-z]{2,3}(-|$)/.test(l) && !l.startsWith("xx") ? l : "en");
const SO_NEVER = SOUND_CHOICE.never_silent, SO_NONE = SOUND_CHOICE.without_sound, SO_ON = SOUND_CHOICE.repeat_until_for;
const soFile = (s) => s === "file" || s === "recording";
export const deviceSound = (group) => SOUND_CHOICE.device_sound[group] ?? SOUND_CHOICE.device_sound.other;
/** null when this choice may be kept for this group, else why not. */
export function soundProblem(c, group) {
    if (!(c.source in SOUND_CHOICE.sources))
        return "unknown_source";
    if (soFile(c.source) && !c.id)
        return "no_file";
    if (c.repeat === "until_answered" && !SO_ON.includes(group))
        return "until_answered";
    if (!SO_NEVER.includes(group))
        return null;
    const least = SOUND_CHOICE.never_silent_least;
    if (SO_NONE.includes(c.source))
        return "never_silent";
    if (soFile(c.source) && (c.length_ms ?? 0) < least.length_ms)
        return "too_short";
    if ((c.volume ?? SOUND_CHOICE.volume.start) < least.volume || (soFile(c.source) && (c.loudness_db ?? -99) < least.loudness_db))
        return "too_quiet";
    return null;
}
/** The sound for one message: person, kind, service, group, everything, then the device's own. have: the sounds still on this device. */
export function pickSound(prefs, group, o = {}) {
    let fell = null;
    for (const level of SOUND_CHOICE.order) {
        const key = level === "group" ? group : level === "all" ? null : o[level] ?? null;
        let c = level === "all" ? prefs.all : key ? prefs[level]?.[key] : undefined;
        if (!c)
            continue;
        if (level === "all" && c.repeat === "until_answered" && !SO_ON.includes(group))
            c = { ...c, repeat: "once" };
        const why = soundProblem(c, group) ?? (soFile(c.source) && o.have && !o.have.includes(c.id ?? "") ? "gone" : null);
        if (why) {
            fell = fell ?? why;
            continue;
        }
        return { source: c.source, id: c.id || (c.source === "device" ? deviceSound(group) : null), from: level, volume: c.volume ?? SOUND_CHOICE.volume.start, repeat: c.repeat ?? "once", pause_ms: c.pause_ms ?? SOUND_CHOICE.pause_ms.start, fallback: fell };
    }
    return { source: "device", id: deviceSound(group), from: "device", volume: SOUND_CHOICE.volume.start, repeat: group === "danger" ? "until_answered" : "once", pause_ms: SOUND_CHOICE.pause_ms.start, fallback: fell };
}
/** The sound of one message now, or null: a quiet level, quiet hours (danger and security still sound), or another device is in use. */
export function soundForMessage(prefs, kind, o = {}) {
    const group = presentNotice(kind).sound;
    if (group === null || o.inUse === false || (o.quiet && !SO_NEVER.includes(group)))
        return null;
    return pickSound(prefs, group, { ...o, kind });
}
/** What is wrong with an edit of a sound of this length; empty when it may be used. */
export function recipeProblems(r, lengthMs) {
    const start = r.start_ms ?? 0, end = r.end_ms ?? lengthMs, out = [];
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= end || end > lengthMs)
        return ["crop"];
    let left = end - start, at = start;
    for (const [a, b] of r.cuts ?? []) {
        if (!(at <= a && a < b && b <= end)) {
            out.push("cuts");
            break;
        }
        left -= b - a;
        at = b;
    }
    for (const [k, [lo, hi]] of Object.entries(SOUND_EDIT.limits)) {
        const v = r[k];
        if (v !== undefined && (!Number.isInteger(v) || v < lo || v > hi))
            out.push(k);
    }
    if (!out.includes("speed_pct"))
        left = Math.floor((left * 100) / (r.speed_pct ?? 100));
    if (left < SOUND_EDIT.least_ms)
        out.push("too_short");
    if (left > SOUND_EDIT.most_ms)
        out.push("too_long");
    if ((r.fade_in_ms ?? 0) + (r.fade_out_ms ?? 0) > Math.max(left, 0) && !out.includes("fade_in_ms") && !out.includes("fade_out_ms"))
        out.push("fades");
    return out;
}
/** Softer at night, only when the person asked for it (point 133): never for danger or security, no microphone. */
export function nightVolume(volume, group, hour) {
    const n = SOUND_CHOICE.night;
    return n.never_for.includes(group) || !(hour >= n.from_hour || hour < n.to_hour) ? volume : Math.floor((volume * n.volume_pct) / 100);
}
/** A ready set for every group at once (point 134); what the person made or picked themselves stays. */
export function withSet(prefs, name) {
    const own = (c) => c !== undefined && soFile(c.source), s = SOUND_CHOICE.sets[name], { all, ...rest } = s;
    return { ...prefs, all: own(prefs.all) ? prefs.all : { ...all }, group: { ...rest, ...Object.fromEntries(Object.entries(prefs.group ?? {}).filter(([, c]) => own(c))) } };
}
