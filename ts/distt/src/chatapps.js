/** Small apps inside the chat (CHAT improvement 10; rules in catalog/chat-world.v1.json apps). The app's own server sends what to ask as
 *  plain data and LynkChat draws it from its own parts, so no outside code ever runs here. Every screen is checked before anyone sees it;
 *  one that asks for a secret, carries a link or takes LynkOmni's name stops the app for good in this chat. The app learns only the
 *  answers. LynkHub (which apps are listed and switched on) and the payment partner are doors. The cloud's twin is core/chat_jobs.py
 *  small_screen. Times are whole minutes since 1970 (UTC). */
import { hasWord, mask } from "./chat.js";
import { CHAT } from "./chat.generated.js";
import { CHAT_WORLD } from "./chatworld.generated.js";
import { SERVICE } from "./service.generated.js";
import { skeleton } from "./usernames.js";
const APPS = CHAT_WORLD.apps, APP_SECRET = SERVICE.code_words;
const apText = (v, most) => typeof v === "string" && v.trim().length > 0 && v.length <= most;
const apSecret = (t, lang) => [...(APP_SECRET[lang] ?? APP_SECRET[lang.split("-")[0]] ?? []), ...APP_SECRET["en"]].some((s) => hasWord(t, s)) || mask(CHAT, t).found.length > 0;
const apLink = (t) => /https?:|www\.|\b[\p{L}\p{N}-]+\.(?:com|net|org|io|app|co|info|xyz|me|link|shop|site|online)\b/iu.test(t);
/** Why a screen may not be shown, or null. Anything not on the list is refused, never guessed. */
export function smallScreen(x, lang = "en") {
    const s = x;
    if (!s || typeof s !== "object" || !apText(s.title, APPS.label_max) || !Array.isArray(s.parts) || !s.parts.length || s.parts.length > APPS.parts_max)
        return "shape";
    const words = [s.title], ids = new Set();
    let pays = 0;
    for (const p of s.parts) {
        if (!p || typeof p !== "object" || !APPS.parts.includes(p["kind"]))
            return "part";
        if (p["kind"] === "text" || p["kind"] === "done") {
            if (!apText(p["text"], APPS.text_max))
                return "part";
            words.push(p["text"]);
            continue;
        }
        if (!apText(p["label"], APPS.label_max) || typeof p["id"] !== "string" || !/^[a-z][a-z0-9_]{0,19}$/.test(p["id"]) || ids.has(p["id"]))
            return "part";
        ids.add(p["id"]);
        words.push(p["label"]);
        if (p["kind"] === "choice") {
            const o = p["options"];
            if (!Array.isArray(o) || o.length < 2 || o.length > APPS.choices_max || !o.every((y) => apText(y, APPS.label_max)) || new Set(o).size !== o.length)
                return "part";
            words.push(...o);
        }
        if (p["kind"] === "share" && !APPS.share.includes(p["what"]))
            return "part";
        if (p["kind"] === "pay") {
            pays += 1;
            if (pays > 1 || !Number.isSafeInteger(p["price"]) || p["price"] < 1 || typeof p["currency"] !== "string" || !/^[A-Z]{3}$/.test(p["currency"]))
                return "part";
        }
    }
    if (words.some(apLink))
        return "link";
    if (words.some((w) => apSecret(w, lang)))
        return "secret";
    if (skeleton(s.title).includes(skeleton("lynkomni")))
        return "name";
    return null;
}
/** Does an answer fit its part? A share or a payment is never answered this way. */
export function smallAnswer(p, v) {
    if (p.kind === "choice")
        return typeof v === "string" && p.options.includes(v);
    if (p.kind === "number")
        return typeof v === "number" && Number.isSafeInteger(v);
    if (p.kind === "write")
        return apText(v, APPS.text_max) && !mask(CHAT, v).found.length;
    return p.kind === "date" && typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
}
export class SmallApps {
    listed;
    ref;
    visits = new Map();
    n = 0;
    stopped = new Set();
    /** ref makes the number the app knows this person by: never the same in two businesses, and nothing can be read from it. */
    constructor(listed, ref) {
        this.listed = listed;
        this.ref = ref;
    }
    open(business, app, person, at, lang = "en", child = false) {
        if (child)
            return { ok: false, why: "child" };
        const a = this.listed(business, app);
        if (!a)
            return { ok: false, why: "missing" };
        if (this.stopped.has(`${business} ${app}`))
            return { ok: false, why: "stopped" };
        const id = `ap-${++this.n}`, v = { id, app, name: a.name, business, ref: this.ref(business, app, person), lang, n: 0, screen: null, shared: [], paid: {}, last: at, state: "open", why: "", result: "" };
        this.visits.set(id, v);
        this.next(v, a.server, {});
        return v.state === "stopped" ? { ok: false, why: v.why } : { ok: true, id };
    }
    /** The business looked at it and lets it back in. */
    allow(business, app) { this.stopped.delete(`${business} ${app}`); }
    isStopped(business, app) { return this.stopped.has(`${business} ${app}`); }
    end(v, state, why) { v.state = state; v.why = why; if (state === "stopped")
        v.screen = null; }
    next(v, server, answers) {
        if (v.n >= APPS.steps_max) {
            this.end(v, "stopped", "too_long");
            return;
        }
        let x;
        try {
            x = structuredClone(server.step(v.ref, v.n, answers, v.lang));
        }
        catch {
            this.end(v, "stopped", "app_down");
            return;
        }
        const bad = smallScreen(x, v.lang);
        if (bad) {
            this.end(v, "stopped", bad);
            if (["link", "secret", "name"].includes(bad))
                this.stopped.add(`${v.business} ${v.app}`);
            return;
        }
        v.n += 1;
        v.screen = x;
        v.shared = [];
        v.paid = {};
        const done = v.screen.parts.find((p) => p.kind === "done");
        if (done && done.kind === "done") {
            v.result = done.text;
            this.end(v, "done", "");
        }
    }
    live(id, at) { const v = this.visits.get(id); if (!v || v.state !== "open")
        return null; if (at - v.last >= APPS.ends_after_minutes) {
        this.end(v, "stopped", "quiet");
        return null;
    } if (!this.listed(v.business, v.app)) {
        this.end(v, "stopped", "switched_off");
        return null;
    } v.last = at; return v; }
    /** The person's yes to give one thing, or their no. */
    share(id, what, yes, at) { const v = this.live(id, at); if (!v || !v.screen.parts.some((p) => p.kind === "share" && p.what === what))
        return false; v.shared = [...v.shared.filter((x) => x !== what), ...(yes ? [what] : [])]; return true; }
    /** A yes to the price: from here on only the payment partner's answer counts. Returns what to pay. */
    pay(id, yes, at) { const v = this.live(id, at), p = v?.screen.parts.find((x) => x.kind === "pay"); if (!v || !p || p.kind !== "pay" || !yes || v.paid[p.id] === "paid")
        return null; v.paid[p.id] = "asked"; return { price: p.price, currency: p.currency }; }
    partner(id, paid) { const v = this.visits.get(id), k = v && Object.keys(v.paid).find((x) => v.paid[x] === "asked"); if (!v || !k)
        return false; v.paid[k] = paid ? "paid" : "no"; return true; }
    /** The person goes on. Everything asked must be answered; a no to sharing is an answer too, and what was shared comes from who holds it. */
    answer(id, given, at, own = {}) {
        const v = this.live(id, at);
        if (!v)
            return { ok: false, why: this.visits.get(id)?.why || "missing" };
        const out = {};
        for (const p of v.screen.parts) {
            if (p.kind === "text" || p.kind === "done")
                continue;
            if (p.kind === "share") {
                const x = v.shared.includes(p.what) ? own[p.what] : undefined;
                out[p.id] = x ?? false;
                continue;
            }
            if (p.kind === "pay") {
                if (v.paid[p.id] === "asked")
                    return { ok: false, why: "paying" };
                out[p.id] = v.paid[p.id] === "paid";
                continue;
            }
            if (!smallAnswer(p, given[p.id]))
                return { ok: false, why: "answer" };
            out[p.id] = given[p.id];
        }
        this.next(v, this.listed(v.business, v.app).server, out);
        return v.state === "stopped" ? { ok: false, why: v.why } : { ok: true, id };
    }
    close(id) { const v = this.visits.get(id); if (v?.state === "open")
        this.end(v, "stopped", "left"); }
}
