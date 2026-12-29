/** Words on a call and in a voice message (CHAT improvements 22 to 24 and 26; rules in catalog/chat-world.v1.json team.speech). The speech
 *  partner only hears and writes: what it sends is checked here. A finished line never changes, a line that was not clear says so, a
 *  translation counts only when its numbers and dates are the original's, and the original always stands beside it. Card numbers are hidden.
 *  Captions stay only for the time a recording was on, which needs everyone's yes. An interpreter is one more person on the call, so
 *  recording stops until they said yes too. Partners are doors on a test version. Times are whole seconds or minutes as the caller counts. */
import { mask } from "./chat.js";
import { CHAT } from "./chat.generated.js";
import { checkMeaning } from "./chatexact.js";
import { CHAT_WORLD } from "./chatworld.generated.js";
import { SERVICE } from "./service.generated.js";
const SP_RULES = CHAT_WORLD.team.speech, SP_CODES = SERVICE.code_words;
/** Card numbers always, and codes beside a word for them in the speaker's language, are hidden before anything is shown or kept. */
const spHide = (text, lang) => mask(CHAT, text, [...(SP_CODES[lang] ?? SP_CODES[lang.split("-")[0]] ?? []), ...SP_CODES["en"]]).text;
const spGood = (w) => !!w.who && [w.n, w.rev, w.sure, w.at].every((x) => Number.isSafeInteger(x) && x >= 0) && w.sure <= 10_000 && !!w.text.trim() && w.text.length <= SP_RULES.line_chars;
/** One text for one reader: their language when the translation is safe, otherwise the original, saying so. */
export function speechRead(text, from, to, turn) {
    if (from.split("-")[0] === to.split("-")[0])
        return { text, original: null, lang: from, safe: true };
    const out = turn(text, from, to);
    return out !== null && out.trim() && checkMeaning(text, from, out, to).ok ? { text: out, original: text, lang: to, safe: true } : { text, original: null, lang: from, safe: false };
}
export class LiveCaptions {
    turn;
    lines = new Map();
    asked = new Set();
    over = false;
    constructor(turn) {
        this.turn = turn;
    }
    /** Each person switches captions on for themselves. */
    want(who, yes) { if (yes)
        this.asked.add(who);
    else
        this.asked.delete(who); }
    wants(who) { return this.asked.has(who); }
    /** From the partner, in any order and as often as it likes: an older version, or anything after a finished line, changes nothing. */
    heard(w) {
        if (this.over || !spGood(w))
            return false;
        const k = `${w.who} ${w.n}`, old = this.lines.get(k);
        if (old && (old.final || old.rev >= w.rev))
            return false;
        this.lines.set(k, { ...w, text: spHide(w.text, w.lang), at: old ? old.at : w.at });
        return true;
    }
    all() { return [...this.lines.values()].sort((a, b) => a.at - b.at || (a.who < b.who ? -1 : a.who > b.who ? 1 : a.n - b.n)); }
    show(w, lang) {
        const base = { who: w.who, at: w.at, from: w.lang };
        if (!w.final)
            return { ...base, text: w.text, original: null, lang: w.lang, note: "live" };
        if (w.sure < SP_RULES.sure_from_bp)
            return { ...base, text: w.text, original: null, lang: w.lang, note: "unclear" };
        const r = speechRead(w.text, w.lang, lang, this.turn);
        return { ...base, text: r.text, original: r.original, lang: r.lang, note: r.safe ? "" : "original" };
    }
    /** The newest lines for one person, in their language, oldest first; nothing when they did not switch captions on. */
    see(who, lang, most = SP_RULES.captions_shown) { return this.asked.has(who) && !this.over ? this.all().slice(-most).map((w) => this.show(w, lang)) : []; }
    /** The call is over: only finished lines said while the recording was on are kept, the rest is gone. */
    end(recorded, at) { if (this.over)
        return []; this.over = true; const kept = this.all().filter((w) => w.final && recorded.some((r) => w.at >= r.from && w.at < (r.to ?? at))); this.lines.clear(); this.asked.clear(); return kept; }
}
export class VoiceNotes {
    turn;
    all = new Map();
    constructor(turn) {
        this.turn = turn;
    }
    leave(n) { if (!Number.isSafeInteger(n.seconds) || n.seconds < 1 || n.seconds > CHAT_WORLD.team.voicemail_seconds)
        return { ok: false, why: "length" }; if (!n.voice)
        return { ok: false, why: "missing" }; if (!this.all.has(n.id))
        this.all.set(n.id, { ...n, words: null, lang: null, sure: 0 }); return { ok: true, id: n.id }; }
    /** The same answer again, or another one later, changes nothing. */
    wrote(id, words, lang, sure) { const n = this.all.get(id); if (!n || n.words !== null || !words.trim() || !lang || !Number.isSafeInteger(sure) || sure < 0 || sure > 10_000)
        return false; n.words = spHide(words, lang); n.lang = lang; n.sure = sure; return true; }
    /** What one reader sees and hears: null while the words are not there yet. aloud is what the device reads out, never an unclear message. */
    see(id, lang) {
        const n = this.all.get(id);
        if (!n || n.words === null)
            return null;
        const base = { who: n.by, at: n.at, voice: n.voice, from: n.lang };
        if (n.sure < SP_RULES.sure_from_bp)
            return { ...base, text: n.words, original: null, lang: n.lang, note: "unclear", aloud: null };
        const r = speechRead(n.words, n.lang, lang, this.turn);
        return { ...base, text: r.text, original: r.original, lang: r.lang, note: r.safe ? "" : "original", aloud: r.safe ? r.text : null };
    }
}
export class Interpreters {
    desk;
    all = new Map();
    n = 0;
    constructor(desk) {
        this.desk = desk;
    }
    ask(call, sign) { const c = this.desk.calls.get(call); if (!c || c.ended !== null)
        return { ok: false, why: "missing" }; if ([...this.all.values()].some((h) => h.call === call && h.state !== "none"))
        return { ok: false, why: "asked" }; const id = `in-${++this.n}`; this.all.set(id, { id, call, sign, state: "asked", who: null, price: 0, currency: "" }); return { ok: true, id }; }
    /** The partner's own answer: someone at this price in whole minor units, or nobody is free. */
    answer(id, a) { const h = this.all.get(id); if (!h || h.state !== "asked")
        return false; if (!a) {
        h.state = "none";
        return true;
    } if (!a.who || !Number.isSafeInteger(a.price) || a.price < 0 || !/^[A-Z]{3}$/.test(a.currency))
        return false; Object.assign(h, { state: "offered", ...a }); return true; }
    agree(id, yes) { const h = this.all.get(id); if (!h || h.state !== "offered")
        return false; h.state = yes ? "agreed" : "none"; return true; }
    came(id, at) { const h = this.all.get(id); if (!h || h.state !== "agreed")
        return { ok: false, why: "missing" }; const r = this.desk.join(h.call, { id: h.who, device: "partner", lang: h.sign }, at); if (r.ok)
        h.state = "here"; return r; }
}
