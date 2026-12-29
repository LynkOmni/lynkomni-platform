/** Your sounds on another device (NOTICE points 33 and 62): the person saves their own choices and edited sounds to a file and opens it on the other
 *  device. The file goes from hand to hand and never through LynkOmni. A file is read as data only: unknown choices, sounds that are too big and
 *  anything that would silence danger are left out. */
import { SOUND_CHOICE, SOUND_EDIT } from "./soundchoice.generated.js";
import { recipeProblems, soundProblem } from "./sounds.js";
const SV_MARK = "lynkomni-sounds", SV_MOST = 80 * 1024 * 1024;
const svOut = (b) => { const x = new Uint8Array(b); let s = ""; for (let i = 0; i < x.length; i += 8192)
    s += String.fromCharCode(...x.subarray(i, i + 8192)); return btoa(s); };
const svIn = (s) => { if (typeof s !== "string")
    return null; try {
    const b = atob(s), x = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++)
        x[i] = b.charCodeAt(i);
    return x.buffer;
}
catch {
    return null;
} };
const svObj = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : null);
export function soundsFile(prefs, files) {
    return JSON.stringify({ is: SV_MARK, v: 1, prefs, files: Object.fromEntries(Object.entries(files).map(([k, f]) => [k, { original: svOut(f.original), ready: svOut(f.ready), recipe: f.recipe, vibration: f.vibration }])) });
}
/** What a file holds that this device may use, or null when it is not one of ours. */
export function readSoundsFile(text) {
    let j;
    try {
        j = text.length > SV_MOST ? null : svObj(JSON.parse(text));
    }
    catch {
        return null;
    }
    if (!j || j["is"] !== SV_MARK || j["v"] !== 1)
        return null;
    const files = {};
    for (const [k, raw] of Object.entries(svObj(j["files"]) ?? {})) {
        const f = svObj(raw), original = svIn(f?.["original"]), ready = svIn(f?.["ready"]), recipe = svObj(f?.["recipe"]), vib = f?.["vibration"];
        if (!/^[\w-]{1,60}$/.test(k) || !original || !ready || !recipe || original.byteLength > SOUND_EDIT.file_most_bytes || ready.byteLength > SOUND_EDIT.file_most_bytes || recipeProblems(recipe, 10 * 60_000).some((w) => w !== "too_long"))
            continue;
        files[k] = { original, ready, recipe, vibration: Array.isArray(vib) ? vib.filter((n) => Number.isInteger(n) && n >= 0 && n <= 5000).slice(0, 40) : [] };
    }
    const pick = (c, group) => {
        const x = svObj(c);
        if (!x || !(String(x["source"]) in SOUND_CHOICE.sources))
            return null;
        const p = { source: x["source"] };
        if (typeof x["id"] === "string")
            p.id = x["id"];
        if (Number.isInteger(x["volume"]))
            p.volume = Math.min(100, Math.max(0, x["volume"]));
        if (SOUND_CHOICE.repeat.includes(x["repeat"]))
            p.repeat = x["repeat"];
        for (const k of ["length_ms", "loudness_db"])
            if (Number.isInteger(x[k]))
                p[k] = x[k];
        return (p.source === "file" || p.source === "recording") && !(p.id !== undefined && p.id in files) || soundProblem(p, group) !== null ? null : p;
    };
    const from = svObj(j["prefs"]) ?? {}, prefs = {}, all = pick(from["all"], "other");
    if (all)
        prefs.all = all;
    if (from["night"] === true)
        prefs.night = true;
    for (const level of ["person", "kind", "service", "group"]) {
        const got = Object.entries(svObj(from[level]) ?? {}).slice(0, 200).flatMap(([k, c]) => { const p = /^[\w.:-]{1,60}$/.test(k) && k !== "__proto__" ? pick(c, level === "group" ? k : "other") : null; return p ? [[k, p]] : []; });
        if (got.length)
            prefs[level] = Object.fromEntries(got);
    }
    return { prefs, files };
}
