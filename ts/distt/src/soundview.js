/** Choose your sounds (NOTICE part 4, points 23 to 36, owner 2026-12-25): the one screen where a person, or the manager of a shared
 *  device, chooses the sound of each group and edits it. Rules from ts/src/sounds.ts, the editing from ts/src/soundedit.ts. The original
 *  and the finished sound stay on this device (ts/src/storage.ts, item sound_files); nothing is sent. Words: sy_ in web/sounds. */
import { noticeHtml } from "./errorbox.js";
import { SOUND_CHOICE, SOUND_EDIT } from "./soundchoice.generated.js";
import { alike, applyRecipe, joinSounds, loudnessDb, mixDown, soundMs, soundPicture, toRate, vibrationFrom, wavFile } from "./soundedit.js";
import { wordsLang, pickSound, recipeProblems, soundProblem, withSet } from "./sounds.js";
import { readSoundsFile, soundsFile } from "./soundmove.js";
import { dropFile, keepFile, keepValue, keptFile, keptFileNames } from "./storage.js";
import { SY_FILES, SY_KEY, loadPicks, playPlan, stopSound, syContext, sySamples } from "./soundplay.js";
/** The groups in their fixed order: everything first, then by how much they matter (a scale, not an alphabet). */
export const SOUND_ROWS = ["all", "danger", "security", "call", "messages", "orders", "money", "work", "reminders", "other"];
/** A whole number below n for the learning game, without the bias of a remainder. */
function syBelow(n) { const most = Math.floor(256 / n) * n, b = new Uint8Array(1); do
    crypto.getRandomValues(b);
while (b[0] >= most); return b[0] % n; }
const sndEsc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const syNum = (v, lo, hi, or) => (Number.isInteger(v) && v >= lo && v <= hi ? v : or);
const syOne = (p, row) => (row === "all" ? p.all : p.group?.[row]);
export class SoundHost {
    o;
    prefs = loadPicks();
    open = null;
    draft = null;
    playing = false;
    recording = false;
    saved = "";
    have = null;
    near = null;
    rec = null;
    timer = null;
    /** redraw: draws the page again; mic: asks for the microphone through the page's own AccessGate and opens it, or null. */
    constructor(o) {
        this.o = o;
        void keptFileNames(SY_FILES).then((n) => { this.have = n; if (this.open === null && n.length)
            this.o.redraw(); });
    }
    get may() { return this.o.may?.() ?? true; }
    plan(row) { return pickSound(this.prefs, row, { have: this.have }); }
    keep() { keepValue(SY_KEY, JSON.stringify(this.prefs)); }
    set(row, c) {
        if (row === "all") {
            if (c)
                this.prefs.all = c;
            else
                delete this.prefs.all;
        }
        else {
            const g = { ...this.prefs.group };
            if (c)
                g[row] = c;
            else
                delete g[row];
            this.prefs.group = g;
        }
        this.keep();
    }
    /** Your sounds on another device: a file the person carries, never through LynkOmni. */
    moved = "";
    async takeOut() {
        const files = {};
        for (const n of await keptFileNames(SY_FILES)) {
            const f = await keptFile(SY_FILES, n);
            if (f)
                files[n] = f;
        }
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([soundsFile(this.prefs, files)], { type: "application/json" }));
        a.download = "lynkomni-sounds.json";
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
    async bringIn(f) {
        const got = readSoundsFile(await f.text());
        this.shut();
        this.moved = got ? "in" : "bad";
        if (got) {
            for (const [k, x] of Object.entries(got.files))
                await keepFile(SY_FILES, k, x, x.original.byteLength + x.ready.byteLength);
            this.have = await keptFileNames(SY_FILES);
            this.prefs = got.prefs;
            this.keep();
        }
        this.o.redraw();
    }
    /** Learn your sounds (point 135): one group sounds, the person says which; three to choose from, never timed and never scored. */
    game = null;
    play() {
        const heard = SOUND_ROWS.filter((r) => r !== "all" && !["silent", "vibrate"].includes(this.plan(r).source));
        if (heard.length < 3) {
            this.game = null;
            return;
        }
        const from = [...heard];
        while (from.length > 3)
            from.splice(syBelow(from.length), 1);
        const want = from[syBelow(3)];
        this.game = { want, from, said: null };
        this.sound(want);
    }
    sound(row) {
        const p = this.plan(row), tone = { ...p, source: "lynk", repeat: "once" };
        void playPlan({ ...p, repeat: "once" }, true, row).then((done) => { if (!done)
            void playPlan(tone, true, row); });
    }
    begin(row) {
        stopSound();
        this.playing = false;
        this.saved = "";
        this.near = null;
        this.open = row;
        const c = syOne(this.prefs, row), p = this.plan(row === "all" ? "other" : row);
        this.draft = { source: c?.source ?? "device", volume: c?.volume ?? p.volume, repeat: c?.repeat ?? p.repeat, bytes: null, samples: null, recipe: {}, problem: null, more: false };
        if (c?.id) {
            const id = c.id;
            void keptFile(SY_FILES, id).then(async (f) => { if (!f || this.open !== row || !this.draft)
                return; await this.load(f.original, f.recipe); this.o.redraw(); });
        }
    }
    shut() { stopSound(); this.stopRecording(); this.playing = false; this.open = null; this.draft = null; }
    async load(bytes, recipe) {
        const d = this.draft;
        if (!d)
            return;
        d.problem = null;
        if (bytes.byteLength > SOUND_EDIT.file_most_bytes) {
            d.problem = "big";
            return;
        }
        try {
            const ac = syContext();
            if (!ac)
                throw new Error("no sound here");
            const b = await ac.decodeAudioData(bytes.slice(0)), ch = [];
            for (let i = 0; i < b.numberOfChannels; i++)
                ch.push(b.getChannelData(i));
            d.samples = toRate(mixDown(ch), b.sampleRate);
            d.bytes = bytes;
            d.recipe = recipe;
            if (d.recipe.end_ms === undefined && soundMs(d.samples) > SOUND_EDIT.most_ms)
                d.recipe = { ...d.recipe, start_ms: 0, end_ms: SOUND_EDIT.most_ms }; // a whole song: its first 30 seconds to begin with
            this.check();
        }
        catch {
            d.problem = "open";
            d.samples = null;
            d.bytes = null;
        }
    }
    async file(f) {
        const d = this.draft;
        if (!d)
            return;
        if (f.size > SOUND_EDIT.file_most_bytes)
            d.problem = "big";
        else {
            d.source = "file";
            await this.load(await f.arrayBuffer(), {});
        }
        this.o.redraw();
    }
    /** Another sound joined to the end, such as a spoken name after a chime; the joined sound is then the original. */
    async add(f) {
        const d = this.draft, first = d?.samples;
        if (!d || !first)
            return;
        const before = { bytes: d.bytes, recipe: d.recipe }, head = this.result() ?? first;
        if (f.size > SOUND_EDIT.file_most_bytes) {
            d.problem = "big";
            this.o.redraw();
            return;
        }
        await this.load(await f.arrayBuffer(), {});
        if (!d.samples) {
            d.samples = first;
            d.bytes = before.bytes;
            d.recipe = before.recipe;
            d.problem = "open";
        }
        else {
            const all = joinSounds([head, d.samples.slice(0, (SOUND_EDIT.most_ms * SOUND_EDIT.rate) / 1000)]);
            d.samples = all;
            d.bytes = wavFile(all).buffer;
            d.recipe = soundMs(all) > SOUND_EDIT.most_ms ? { start_ms: 0, end_ms: SOUND_EDIT.most_ms } : {};
            this.check();
        }
        this.o.redraw();
    }
    async record() {
        const s = await this.o.mic(), MR = globalThis.MediaRecorder;
        if (!s || !MR || !this.draft) {
            s?.getTracks().forEach((t) => t.stop());
            return;
        }
        const parts = [], r = new MR(s);
        this.rec = r;
        this.recording = true;
        r.ondataavailable = (e) => { if (e.data.size)
            parts.push(e.data); };
        r.onstop = () => { s.getTracks().forEach((t) => t.stop()); this.recording = false; this.rec = null; const d = this.draft; if (!d)
            return; d.source = "recording"; void new Blob(parts).arrayBuffer().then((b) => this.load(b, { trim_silence: true })).then(() => this.o.redraw()); };
        r.start();
        this.timer = setTimeout(() => this.stopRecording(), SOUND_EDIT.most_ms);
        this.o.redraw();
    }
    stopRecording() { if (this.timer)
        clearTimeout(this.timer); this.timer = null; if (this.rec && this.rec.state !== "inactive")
        this.rec.stop(); }
    result() { const d = this.draft; return d?.samples && !recipeProblems(d.recipe, soundMs(d.samples)).length ? applyRecipe(d.samples, d.recipe) : null; }
    check() {
        const d = this.draft;
        if (!d || !d.samples)
            return;
        const p = recipeProblems(d.recipe, soundMs(d.samples));
        d.problem = p.includes("too_long") ? "long" : p.length ? "short" : null;
    }
    change(k, v) {
        const d = this.draft;
        if (!d?.samples)
            return;
        const all = soundMs(d.samples), r = { ...d.recipe };
        if (k === "cut_from" || k === "cut_to") {
            const [a, b] = r.cuts?.[0] ?? [0, all], x = Number(v), s = r.start_ms ?? 0, e = r.end_ms ?? all;
            r.cuts = [k === "cut_from" ? [syNum(x, s, b - 50, a), b] : [a, syNum(x, a + 50, e, b)]];
            d.recipe = r;
            this.check();
            return;
        }
        if (k === "start_ms")
            r.start_ms = syNum(v, 0, Math.max(0, (r.end_ms ?? all) - SOUND_EDIT.least_ms), 0);
        else if (k === "end_ms")
            r.end_ms = syNum(v, (r.start_ms ?? 0) + SOUND_EDIT.least_ms, all, all);
        else
            r[k] = v;
        const c = r.cuts?.[0];
        if (c && (c[0] < (r.start_ms ?? 0) || c[1] > (r.end_ms ?? all)))
            delete r.cuts; // the part is outside now
        d.recipe = r;
        this.check();
    }
    /** Cut out a part: the middle third to begin with; again puts it back. */
    cut() { const d = this.draft; if (!d?.samples)
        return; const r = { ...d.recipe }, s = r.start_ms ?? 0, e = r.end_ms ?? soundMs(d.samples), p = Math.floor((e - s) / 3); if (r.cuts)
        delete r.cuts;
    else
        r.cuts = [[s + p, e - p]]; d.recipe = r; this.check(); }
    listen() {
        const d = this.draft;
        if (!d)
            return;
        if (this.playing) {
            stopSound();
            this.playing = false;
            this.o.redraw();
            return;
        }
        const x = this.result();
        if (d.source === "lynk")
            void playPlan({ source: "lynk", id: null, from: "all", volume: d.volume, repeat: "once", pause_ms: 0, fallback: null }, true, this.open && this.open !== "all" ? this.open : "other");
        else if (x)
            this.playing = sySamples(x, SOUND_EDIT.rate, d.volume, d.repeat === "once" ? 1 : 3, SOUND_CHOICE.pause_ms.start, () => { this.playing = false; this.o.redraw(); });
        this.o.redraw();
    }
    async use() {
        const d = this.draft, row = this.open;
        if (!d || !row || d.problem)
            return;
        const old = syOne(this.prefs, row)?.id, own = d.source === "file" || d.source === "recording", x = own ? this.result() : null;
        if (own && (!x || !d.bytes))
            return;
        const c = { source: d.source, volume: d.volume, repeat: d.repeat, ...(x ? { id: `${row}-${Date.now().toString(36)}`, length_ms: soundMs(x), loudness_db: Math.round(loudnessDb(x)) } : {}) };
        const why = soundProblem(c, row);
        if (why) {
            d.problem = why === "never_silent" ? "never" : why === "too_short" ? "short" : why === "too_quiet" ? "quiet" : "open";
            this.o.redraw();
            return;
        }
        let kept = true;
        if (x && d.bytes && c.id) {
            this.near = null;
            for (const g of SOUND_ROWS) {
                const o = g === row ? undefined : syOne(this.prefs, g);
                if (!o?.id)
                    continue;
                const f = await keptFile(SY_FILES, o.id);
                if (f && alike(x, syWav(f.ready)) >= 85) {
                    this.near = g;
                    break;
                }
            }
            const ready = wavFile(x).buffer, value = { original: d.bytes, recipe: d.recipe, ready, vibration: vibrationFrom(x) };
            kept = await keepFile(SY_FILES, c.id, value, d.bytes.byteLength + ready.byteLength);
        }
        this.set(row, c);
        if (old && old !== c.id)
            await dropFile(SY_FILES, old);
        this.have = await keptFileNames(SY_FILES);
        stopSound();
        this.playing = false;
        this.saved = kept ? "device" : "visit";
        this.open = null;
        this.draft = null;
        this.o.redraw();
    }
    async back(row) { const old = syOne(this.prefs, row)?.id; this.set(row, null); if (old)
        await dropFile(SY_FILES, old); this.saved = "device"; this.near = null; this.open = null; this.draft = null; this.o.redraw(); }
    get alikeTo() { return this.near; }
    /** A button of this screen; true when it was one. */
    act(a) {
        if (!a.startsWith("sy:"))
            return false;
        if (!this.may)
            return true;
        const [, what = "", v = ""] = a.split(":"), d = this.draft;
        this.moved = "";
        if (what === "out") {
            void this.takeOut();
            return true;
        }
        if (what === "set" && v in SOUND_CHOICE.sets) {
            this.shut();
            this.prefs = withSet(this.prefs, v);
            this.keep();
            this.saved = "device";
        }
        else if (what === "night") {
            this.prefs.night = !this.prefs.night;
            this.keep();
        }
        else if (what === "game") {
            if (v === "off")
                this.game = null;
            else if (v === "again" && this.game)
                this.sound(this.game.want);
            else
                this.play();
        }
        else if (what === "say" && this.game)
            this.game.said = v;
        else if (what === "open")
            this.begin(v);
        else if (what === "shut")
            this.shut();
        else if (what === "src" && d) {
            stopSound();
            this.playing = false;
            if (v === "same" && this.open) {
                void this.back(this.open);
                return true;
            }
            d.source = v;
            d.problem = null;
            if (v !== "file" && v !== "recording") {
                d.samples = null;
                d.bytes = null;
                d.recipe = {};
            }
            if (SOUND_CHOICE.never_silent.includes(this.open) && SOUND_CHOICE.without_sound.includes(v))
                d.problem = "never";
        }
        else if (what === "rec") {
            if (this.recording)
                this.stopRecording();
            else
                void this.record();
            return true;
        }
        else if (what === "listen") {
            this.listen();
            return true;
        }
        else if (what === "ready" && d) {
            const r = d.recipe, keep = { ...(r.start_ms !== undefined ? { start_ms: r.start_ms } : {}), ...(r.end_ms !== undefined ? { end_ms: r.end_ms } : {}), ...(r.cuts ? { cuts: r.cuts } : {}) };
            d.recipe = { ...keep, ...SOUND_EDIT.ready[v] };
            this.check();
        }
        else if (what === "cut")
            this.cut();
        else if (what === "more" && d)
            d.more = !d.more;
        else if (what === "rep" && d)
            d.repeat = v;
        else if (what === "undo" && d) {
            d.recipe = {};
            if (d.samples && soundMs(d.samples) > SOUND_EDIT.most_ms)
                d.recipe = { start_ms: 0, end_ms: SOUND_EDIT.most_ms };
            d.volume = SOUND_CHOICE.volume.start;
            this.check();
        }
        else if (what === "use") {
            void this.use();
            return true;
        }
        this.o.redraw();
        return true;
    }
    /** A slider, a switch or the file box; true when it was one. final: the finger left the slider (then the picture is drawn again). */
    input(el, final) {
        const k = el.dataset["sy"];
        if (!k)
            return false;
        if (k === "move") {
            const f = el.files?.[0];
            if (f && final && this.may)
                void this.bringIn(f);
            return true;
        }
        const d = this.draft;
        if (!d || !this.may)
            return true;
        if (k === "file") {
            const f = el.files?.[0];
            if (f && final)
                void this.file(f);
            return true;
        }
        if (k === "add") {
            const f = el.files?.[0];
            if (f && final)
                void this.add(f);
            return true;
        }
        if (k === "volume")
            d.volume = syNum(Number(el.value), 0, 100, d.volume);
        else
            this.change(k, el.type === "checkbox" ? el.checked : Number(el.value));
        if (final)
            this.o.redraw();
        else {
            const out = el.closest("label")?.querySelector("output");
            if (out)
                out.textContent = out.dataset["ms"] ? sndEsc((out.dataset["ms"] ?? "").replace("{n}", syAt(Number(el.value)))) : el.value;
        }
        return true;
    }
}
const syAt = (ms) => (ms / 1000).toFixed(1);
/** The samples of our own finished file (always one channel, 16 bits, the editor's rate). */
function syWav(b) { const v = new DataView(b, 44), x = new Float32Array(v.byteLength >> 1); for (let i = 0; i < x.length; i++)
    x[i] = v.getInt16(i * 2, true) / 32767; return x; }
/** What a group plays now, in words. */
export function soundNow(h, row, t) {
    const c = syOne(h.prefs, row);
    if (!c && row !== "all")
        return h.prefs.all && h.plan(row).from === "all" ? t("sy_same") : t("sy_device");
    const p = h.plan(row === "all" ? "other" : row);
    return t(p.source === "file" || p.source === "recording" ? "sy_own" : `sy_${p.source}`);
}
export function soundChoiceHtml(h, t, icon, lang = "en") {
    const E = (k, v) => sndEsc(t(k, v)), n = (ms) => new Intl.NumberFormat(wordsLang(wordsLang(lang)), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(ms / 1000);
    const chip = (act, on, label) => `<button type="button" class="sy-chip${on ? " on" : ""}" aria-pressed="${on}" data-act="${act}">${label}</button>`;
    const slide = (k, label, lo, hi, v, step, shown, ms = false) => `<label class="sy-slide"><span>${label}</span><input type="range" data-sy="${k}" min="${lo}" max="${hi}" step="${step}" value="${v}"${ms ? ` aria-valuetext="${sndEsc(shown)}"` : ""}><output${ms ? ` data-ms="${E("sy_seconds")}"` : ""}>${sndEsc(shown)}</output></label>`;
    const editor = (row) => {
        const d = h.draft;
        if (!d)
            return "";
        const own = d.source === "file" || d.source === "recording", r = d.recipe, x = d.samples, all = x ? soundMs(x) : 0, start = r.start_ms ?? 0, end = r.end_ms ?? all;
        const sources = [...(row === "all" ? [] : ["same"]), "device", "lynk", "vibrate", "silent"].map((s) => chip(`sy:src:${s}`, !own && (s === "same" ? false : d.source === s), E(`sy_${s}`))).join("") + (own ? chip(`sy:src:${d.source}`, true, E("sy_own")) : "");
        const pic = x ? soundPicture(x, 60) : [], top = Math.max(...pic, 1), gone = r.cuts?.[0], bars = x ? pic.map((v0, i) => { const at = ((i + 0.5) * all) / 60, v = (v0 * 94) / top; return `<rect x="${i * 5 + 1}" y="${50 - Math.max(1, v / 2)}" width="3" height="${Math.max(2, v)}"${at < start || at > end || (gone && at >= gone[0] && at <= gone[1]) ? ' class="off"' : ""}/>`; }).join("") : "";
        const lim = SOUND_EDIT.limits;
        const more = d.more && x ? `<div class="sy-more">${Object.entries(lim).map(([k, [lo, hi]]) => { const ms = k.endsWith("_ms"), v = r[k] ?? (k === "speed_pct" ? 100 : 0); return slide(k, E(`sy_${k}`), lo, hi, v, ms ? 100 : k === "speed_pct" ? 5 : 1, ms ? t("sy_seconds", { n: n(v) }) : new Intl.NumberFormat(wordsLang(lang), k === "speed_pct" ? { style: "percent" } : { signDisplay: "exceptZero" }).format(k === "speed_pct" ? v / 100 : v), ms); }).join("")}
      ${SOUND_EDIT.switches.map((k) => `<label class="sy-tick"><input type="checkbox" data-sy="${k}"${r[k] ? " checked" : ""}><span>${E(`sy_${k}`)}</span></label>`).join("")}</div>` : "";
        const wrong = d.problem ? noticeHtml(t, { level: "error", text: t(`sy_e_${d.problem}`), how: t(`sy_f_${d.problem}`) }) : "";
        const edit = x ? `<svg class="sy-wave" viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label="${E("sy_picture")}">${bars}</svg>
      ${slide("start_ms", E("sy_start"), 0, all, start, 50, t("sy_seconds", { n: n(start) }), true)}${slide("end_ms", E("sy_end"), 0, all, end, 50, t("sy_seconds", { n: n(end) }), true)}
      ${gone ? slide("cut_from", E("sy_cut_from"), start, end, gone[0], 50, t("sy_seconds", { n: n(gone[0]) }), true) + slide("cut_to", E("sy_cut_to"), start, end, gone[1], 50, t("sy_seconds", { n: n(gone[1]) }), true) : ""}
      <div class="sy-row"><button type="button" class="sy-btn" data-act="sy:cut:" aria-pressed="${Boolean(gone)}">${E(gone ? "sy_cut_back" : "sy_cut")}</button><label class="sy-btn sy-file">${icon("ui-plus")}<span>${E("sy_add")}</span><input type="file" accept="audio/*" data-sy="add"></label></div>
      <div class="sy-row" role="group" aria-label="${E("sy_ready")}"><span class="sy-lead">${E("sy_ready")}</span>${Object.keys(SOUND_EDIT.ready).map((k) => chip(`sy:ready:${k}`, false, E(`sy_r_${k}`)).replace(' aria-pressed="false"', "")).join("")}</div>
      <button type="button" class="sy-btn" data-act="sy:more:" aria-expanded="${d.more}">${E("sy_more")}</button>${more}` : "";
        const heard = d.source === "lynk" || x !== null, sounds = d.source !== "silent" && d.source !== "vibrate";
        const rep = ["once", "three", ...(row === "danger" || row === "call" ? ["until_answered"] : [])];
        return `<div class="sy-edit" role="group" aria-label="${E(`sy_g_${row}`)}"><div class="sy-row" role="group" aria-label="${E("sy_sound")}">${sources}</div>
      <div class="sy-row"><label class="sy-btn sy-file">${icon("ui-plus")}<span>${E("sy_pick")}</span><input type="file" accept="audio/*" data-sy="file"></label><button type="button" class="sy-btn" data-act="sy:rec:" aria-pressed="${h.recording}">${E(h.recording ? "sy_rec_stop" : "sy_record")}</button></div>
      ${h.recording ? `<p class="sy-note" role="status">${E("sy_rec_on")}</p>` : ""}${wrong}${edit}
      ${sounds ? slide("volume", E("sy_volume"), 0, 100, d.volume, 5, new Intl.NumberFormat(wordsLang(lang)).format(d.volume)) : ""}
      ${sounds ? `<div class="sy-row" role="group" aria-label="${E("sy_repeat")}"><span class="sy-lead">${E("sy_repeat")}</span>${rep.map((k) => chip(`sy:rep:${k}`, d.repeat === k, E(`sy_${k}`))).join("")}</div>` : ""}
      <div class="sy-row sy-end">${heard ? `<button type="button" class="sy-btn" data-act="sy:listen:">${E(h.playing ? "sy_stop" : "sy_listen")}</button>` : ""}${x ? `<button type="button" class="sy-btn" data-act="sy:undo:">${E("sy_undo_all")}</button>` : ""}<button type="button" class="sy-btn" data-act="sy:shut:">${E("sy_cancel")}</button><button type="button" class="sy-btn primary" data-act="sy:use:"${d.problem || (own && !x) ? " disabled" : ""}>${E("sy_use")}</button></div></div>`;
    };
    const rows = SOUND_ROWS.map((row) => {
        const gone = h.plan(row === "all" ? "other" : row).fallback === "gone" && syOne(h.prefs, row)?.id;
        return `<li class="sy-item" data-sound-row="${row}"><div class="sy-head"><span class="sy-name">${E(`sy_g_${row}`)}</span><span class="sy-now">${sndEsc(soundNow(h, row, t))}</span>${h.open === row ? "" : `<button type="button" class="sy-btn" data-act="sy:open:${row}"${h.may ? "" : " disabled"}>${E("sy_change")}</button>`}</div>${gone ? `<p class="sy-note">${E("sy_gone")}</p>` : ""}${h.open === row ? editor(row) : ""}</li>`;
    }).join("");
    const g = h.game, name = (r) => t(`sy_g_${r}`);
    const game = `<div class="sy-row"><button type="button" class="sy-btn" data-act="sy:game:${g ? "off" : ""}" aria-expanded="${g !== null}">${E("sy_game")}</button></div>${g ? `<div class="sy-game"><p>${E("sy_game_q")}</p><div class="sy-row" role="group"><button type="button" class="sy-btn" data-act="sy:game:again">${E("sy_listen")}</button>${g.from.map((r) => `<button type="button" class="sy-btn" data-act="sy:say:${r}" aria-pressed="${g.said === r}">${sndEsc(name(r))}</button>`).join("")}</div>${g.said ? `<p role="status">${sndEsc(t(g.said === g.want ? "sy_game_yes" : "sy_game_no", { group: name(g.want) }))}</p><div class="sy-row"><button type="button" class="sy-btn" data-act="sy:game:next">${E("sy_game_next")}</button></div>` : ""}</div>` : ""}`;
    const near = h.alikeTo ? noticeHtml(t, { level: "info", text: t("sy_alike", { group: t(`sy_g_${h.alikeTo}`) }) }) : "";
    return `<section class="sy" aria-labelledby="syT"><h2 id="syT">${E("sy_title")}</h2><p class="sy-note">${E("sy_intro")}</p>${h.saved ? noticeHtml(t, { level: h.saved === "device" ? "success" : "warning", text: t(h.saved === "device" ? "sy_saved" : "sy_this_visit") }) : ""}${near}
    <div class="sy-row" role="group" aria-label="${E("sy_sets")}"><span class="sy-lead">${E("sy_sets")}</span>${[["calm", E("sy_s_calm")], ["shop", E("sy_s_shop")], ["kitchen", E("sy_s_kitchen")], ["night_shift", E("sy_s_night_shift")], ["hearing", E("sy_s_hearing")]].map(([k, w]) => `<button type="button" class="sy-btn" data-act="sy:set:${k}"${h.may ? "" : " disabled"}>${w}</button>`).join("")}</div><p class="sy-note">${E("sy_sets_note")}</p>
    <div class="sy-row"><button type="button" class="sy-btn" data-act="sy:night:" aria-pressed="${h.prefs.night === true}"${h.may ? "" : " disabled"}>${E("sy_night")}</button></div><p class="sy-note">${E("sy_night_note")}</p>
    <ul class="sy-list">${rows}</ul>${game}
    ${h.may ? `<div class="sy-row"><button type="button" class="sy-btn" data-act="sy:out:">${E("sy_take_out")}</button><label class="sy-btn sy-file">${icon("ui-plus")}<span>${E("sy_take_in")}</span><input type="file" accept="application/json,.json" data-sy="move"></label></div>` : ""}${h.moved ? noticeHtml(t, h.moved === "in" ? { level: "success", text: t("sy_take_done") } : { level: "error", text: t("sy_take_bad"), how: t("sy_take_in") }) : ""}<p class="sy-note">${E("sy_browser")}</p></section>`;
}
