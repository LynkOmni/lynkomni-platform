/** LynkMap's names (MAP; catalog/map.v1.json names): countries, towns, neighbourhoods, streets and places change their names, and the map
 *  follows by itself without ever showing a wrong one. A place is known by its identifier. Its names have days on which they start and end,
 *  old names are kept and still find it, papers already issued keep the name of their day, and a change nobody checked is said to be so. */
import { MAP_REG } from "./map.generated.js";
import { mpDiffer } from "./maplive.js";
import { mpFold } from "./mapgeo.js";
const no = (why) => ({ ok: false, why });
const first = (d) => (d.length === 4 ? `${d}-01-01` : d.length === 7 ? `${d}-01` : d);
const dayOk = (d) => { if (!/^\d{4}(-\d\d(-\d\d)?)?$/.test(d))
    return false; const x = new Date(`${first(d)}T00:00:00Z`); return !Number.isNaN(+x) && x.toISOString().slice(0, 10) === first(d); };
export const mnDay = (t) => new Date(t * 1000).toISOString().slice(0, 10);
/** 100 the same, 90 begins so, 70 a letter or two away; every word asked must be there. */
const like = (q, name) => { const have = name.split(" "), ask = q.split(" "); if (q === name)
    return 100; let sum = 0; for (const a of ask) {
    let b = 0;
    for (const h of have) {
        const far = a.length < 4 ? 0 : a.length < 8 ? 1 : 2;
        b = Math.max(b, a === h ? 95 : a.length > 1 && h.startsWith(a) ? 90 : far && mpDiffer(a, h, far) <= far ? 70 : 0);
    }
    if (!b)
        return 0;
    sum += b;
} return Math.floor(sum / ask.length); };
const on = (n, day) => (!n.from || first(n.from) <= day) && (!n.to || first(n.to) > day);
const copy = (p) => structuredClone(p);
export class LiveNames {
    now;
    key;
    places = new Map();
    changes = [];
    feed = [];
    log = [];
    prior = new Map();
    serial = 0;
    /** key: a short fingerprint made by the page or the cloud, so a change that was altered on the way to a phone is noticed. */
    constructor(now, key) {
        this.now = now;
        this.key = key;
    }
    add(p) {
        if (!p.id || this.places.has(p.id) || !p.names.length || p.names.some((n) => !this.textOk(n.text) || (n.from && !dayOk(n.from)) || (n.to && !dayOk(n.to))))
            return no("place");
        this.places.set(p.id, copy({ ...p, seen: p.seen ?? this.now() }));
        return { ok: true };
    }
    textOk(t) { return t.trim().length > 0 && t.length <= MAP_REG.names.text_max && !/[\u0000-\u001f<>]|https?:|www\.|@|\d{7,}/i.test(t); }
    current(p, lang, day, reader) {
        const live = p.names.filter((n) => !n.also && on(n, day)), pick = (l) => live.filter((n) => n.lang === l);
        for (const l of [lang, lang.split("-")[0], p.local, "en"]) {
            const a = pick(l);
            if (!a.length)
                continue;
            const mine = reader ? a.filter((n) => n.view?.includes(reader)) : [];
            return mine.length ? mine : a.filter((n) => !n.view).length ? a.filter((n) => !n.view) : a;
        }
        return live.slice(0, 1);
    }
    /** The name to show: in the reader's language, on a day (today when none is given). A disputed name shows the reader's own, or all of them. */
    name(id, o = {}) {
        const p = this.places.get(id);
        if (!p)
            return null;
        const day = o.day ?? mnDay(this.now()), a = this.current(p, o.lang ?? "en", day, o.reader), n = a[0] ?? p.names.at(-1), tell = mnDay(Date.parse(`${day}T00:00:00Z`) / 1000 - MAP_REG.names.tell_days * 86_400);
        const old = n.from ? p.names.filter((x) => !x.also && x.lang === n.lang && x.to && first(x.to) <= day && x.text !== n.text).sort((x, y) => (first(x.to) < first(y.to) ? 1 : -1))[0] : undefined;
        const said = this.changes.filter((c) => c.id === id && c.lang === n.lang && c.state === "said" && c.said.length > 1).sort((x, y) => y.said.length - x.said.length)[0];
        return { text: a.map((x) => x.text).join(" / ") || n.text, lang: n.lang, was: old && n.from && first(n.from) > tell ? old.text : null, since: n.from ?? null, both: a.length > 1 ? a.map((x) => x.text) : [], maybe: said?.text ?? null, stale: this.now() - p.seen > MAP_REG.names.stale_days[p.kind] * 86_400, gone: p.gone && first(p.gone.day) <= day ? { how: p.gone.how, day: p.gone.day, now: [...p.gone.now] } : null };
    }
    /** Every name it ever had, the newest first. */
    history(id, lang) { return [...(this.places.get(id)?.names ?? [])].filter((n) => !lang || n.lang === lang).sort((a, b) => ((a.from ? first(a.from) : "0") < (b.from ? first(b.from) : "0") ? 1 : -1)); }
    /** Any name it has or had finds it, also misspelt, and the answer says what it is called now. */
    find(text, lang = "en", limit = 5) {
        const q = mpFold(text);
        if (q.length < 2)
            return [];
        const day = mnDay(this.now()), out = [];
        for (const p of this.places.values()) {
            let best = null;
            for (const n of p.names) {
                const s = like(q, mpFold(n.text));
                if (s > (best?.s ?? 0) || (s === best?.s && on(n, day)))
                    best = { n, s };
            }
            if (best && best.s >= 60)
                out.push({ id: p.id, now: this.name(p.id, { lang }).text, by: best.n.text, old: !on(best.n, day), until: best.n.to ?? null, score: best.s });
        }
        return out.sort((a, b) => b.score - a.score || Number(a.old) - Number(b.old) || (a.now < b.now ? -1 : 1)).slice(0, limit);
    }
    /** Someone or some source says a name has changed. Who may say it, and who must check it, depends on the kind of place. */
    propose(x) {
        const p = this.places.get(x.id), R = MAP_REG.names, t = this.now(), day = x.day ?? mnDay(t), text = x.text.trim().replace(/\s+/g, " ");
        if (!p || p.gone)
            return no("place");
        if (!this.textOk(text))
            return no("name");
        if (!dayOk(day))
            return no("day");
        const need = R.rules[p.kind][x.source];
        if (need === null)
            return no("source");
        if (x.source === "official" && !x.proof?.trim())
            return no("proof");
        const at = this.current(p, x.lang, first(day) > mnDay(t) ? first(day) : mnDay(t)).find((n) => n.lang === x.lang);
        if (at?.text === text) {
            p.seen = Math.max(p.seen, t);
            return no("already_right");
        }
        const open = this.changes.find((c) => c.id === x.id && c.lang === x.lang && c.source === x.source && mpFold(c.text) === mpFold(text) && ["said", "checking", "held", "waiting"].includes(c.state));
        if (open) {
            if (open.said.some((s) => s.by === x.by))
                return no("asked_twice");
            open.said.push({ by: x.by, t });
            this.weigh(open);
            return { ok: true, n: open.n, state: open.state };
        }
        const lot = this.changes.filter((c) => c.by === x.by && t - c.t < MAP_REG.corrections.mass.window_s).length + 1 > MAP_REG.corrections.mass.count;
        const c = { n: this.changes.length + 1, id: x.id, lang: x.lang, was: at?.text ?? "", text, day, source: x.source, proof: x.proof?.trim() ?? "", by: x.by, t, state: lot ? "held" : "said", yes: [], said: [{ by: x.by, t }], why: null };
        this.changes.push(c);
        this.note(x.by, "name_said", x.id);
        if (lot)
            for (const o of this.changes)
                if (o.by === x.by && t - o.t < MAP_REG.corrections.mass.window_s && ["said", "checking", "waiting"].includes(o.state))
                    o.state = "held";
        this.weigh(c);
        return { ok: true, n: c.n, state: c.state };
    }
    weigh(c) {
        if (c.state === "held")
            return;
        const need = MAP_REG.names.rules[this.places.get(c.id).kind][c.source], t = this.now(), R = MAP_REG.names;
        if (need > 0) {
            c.state = c.yes.length >= need ? "waiting" : c.source === "person" && c.said.length < 2 ? "said" : "checking";
            if (c.state === "waiting")
                this.due(c);
            return;
        }
        const ready = c.yes.length > 0 || (c.source === "person" ? new Set(c.said.filter((s) => t - s.t <= R.agree_window_s).map((s) => s.by)).size >= R.agree_people : c.source === "open_map" ? t - c.t >= R.settle_s : true);
        if (ready) {
            c.state = "waiting";
            this.due(c);
        }
    }
    /** A checker never checks what they said themselves, and one person counts once. */
    decide(n, yes, by, why = null) {
        const c = this.changes[n - 1];
        if (!c || !["said", "checking", "held"].includes(c.state))
            return no("not_now");
        if (c.said.some((s) => s.by === by))
            return no("own_change");
        if (!yes) {
            if (!why || !MAP_REG.names.reasons_refused.includes(why))
                return no("reason");
            c.state = "refused";
            c.why = why;
            this.note(by, "name_refused", c.id);
            return { ok: true, state: c.state };
        }
        if (c.yes.includes(by))
            return no("asked_twice");
        if (c.state === "held")
            c.state = "checking";
        c.yes.push(by);
        this.note(by, "name_checked", c.id);
        this.weigh(c);
        return { ok: true, state: c.state };
    }
    /** The open map took it back before it settled: it was a mistake or a joke, and nobody ever saw it. */
    withdrawn(n) { const c = this.changes[n - 1]; if (!c || !["said", "checking", "held", "waiting"].includes(c.state))
        return no("not_now"); c.state = "refused"; c.why = "not_true"; return { ok: true }; }
    due(c) {
        if (c.state !== "waiting" || first(c.day) > mnDay(this.now()))
            return;
        const p = this.places.get(c.id);
        this.prior.set(c.n, copy(p));
        const day = first(c.day);
        // a name that came back takes over from its new day; nothing is ever written over
        for (const o of p.names)
            if (!o.also && !o.view && o.lang === c.lang && on(o, day)) {
                if (o.from && first(o.from) >= day)
                    o.also = true;
                o.to = c.day;
            }
        p.names.push({ lang: c.lang, text: c.text, from: c.day });
        p.seen = this.now();
        c.state = "live";
        this.out(p);
        this.note("lynkmap", "name_live", c.id);
    }
    /** Run by the clock: names that settled, names whose day has come. */
    tick() { const live = () => this.changes.filter((c) => c.state === "live").length, was = live(); for (const c of this.changes)
        if (c.state === "waiting")
            this.due(c);
        else if (c.state === "said")
            this.weigh(c); return live() - was; }
    /** A checked source still says the same: the name is fresh again. */
    confirm(ids, by) { for (const id of ids) {
        const p = this.places.get(id);
        if (p)
            p.seen = this.now();
    } this.note(by, "names_confirmed", String(ids.length)); }
    stale() { return [...this.places.values()].filter((p) => !p.gone && this.now() - p.seen > MAP_REG.names.stale_days[p.kind] * 86_400).map((p) => p.id); }
    undo(n, by, why) {
        const c = this.changes[n - 1];
        if (!c || c.state !== "live" || this.changes.some((o) => o.id === c.id && o.state === "live" && o.n > n))
            return no("not_now");
        if (!why.trim())
            return no("reason");
        const p = { ...this.prior.get(n), seen: this.now() };
        this.places.set(c.id, p);
        c.state = "undone";
        c.why = why;
        this.out(p);
        this.note(by, "name_undone", c.id);
        return { ok: true };
    }
    /** Towns join, countries part, streets are cut in two: the old one stays findable and points to what it became. */
    became(id, how, now, day, by, checked_by) {
        const p = this.places.get(id);
        if (!p || p.gone)
            return no("place");
        if (!dayOk(day))
            return no("day");
        if (by === checked_by)
            return no("own_change");
        if (now.some((x) => x === id || !this.places.has(x)) || (how === "split" ? now.length < 2 : how === "merged" ? now.length !== 1 : now.length > 0))
            return no("not_there");
        p.gone = { day, how, now: [...now] };
        p.seen = this.now();
        this.out(p);
        this.note(checked_by, `place_${how}`, id);
        return { ok: true };
    }
    tells = [];
    /** A person says a place was cut in two, joined another or is gone. Nothing changes until someone else has checked it; a country or a region only from an official source. */
    tell(x) {
        const p = this.places.get(x.id), now = x.how === "removed" ? [] : (x.now ?? "").split(/[,;،、\n]+/).map((s) => s.trim().replace(/\s+/g, " ")).filter(Boolean);
        if (!p || p.gone)
            return no("place");
        if (MAP_REG.names.rules[p.kind].person === null)
            return no("source");
        if (now.some((s) => !this.textOk(s)) || (x.how === "split" ? now.length < 2 : x.how === "merged" ? now.length !== 1 : false))
            return no("not_there");
        if (this.tells.some((o) => o.id === x.id && o.by === x.by && o.how === x.how && o.state === "checking"))
            return no("asked_twice");
        const t = this.now(), since = MAP_REG.corrections.mass;
        if (this.tells.filter((o) => o.by === x.by && t - o.t < since.window_s).length >= since.count)
            return no("not_now");
        this.tells.push({ n: this.tells.length + 1, id: x.id, how: x.how, now, by: x.by, t, state: "checking" });
        this.note(x.by, "place_said", x.id);
        return { ok: true, n: this.tells.length };
    }
    /** Someone else looked: with the new places (added first, so they can be found) it becomes true from that day; or it is refused with a reason. */
    settle(n, by, x) {
        const o = this.tells[n - 1];
        if (!o || o.state !== "checking")
            return no("not_now");
        if (o.by === by)
            return no("own_change");
        if ("refuse" in x) {
            if (!MAP_REG.names.reasons_refused.includes(x.refuse))
                return no("reason");
            o.state = "refused";
            this.note(by, "place_refused", o.id);
            return { ok: true };
        }
        const r = this.became(o.id, o.how, x.now, x.day, o.by, by);
        if (r.ok)
            o.state = "done";
        return r;
    }
    /** What stood here before: the places that parted or joined to become this one, the newest first. */
    before(id) {
        return [...this.places.values()].filter((p) => p.gone?.now.includes(id)).map((p) => ({ id: p.id, name: p.names[0].text, how: p.gone.how, day: p.gone.day, now: [...p.gone.now] })).sort((a, b) => (first(a.day) < first(b.day) ? 1 : -1));
    }
    // ---- phones, papers and the other services
    out(p) { const place = copy(p), s = ++this.serial; this.feed.push({ s, id: p.id, place, key: this.key(`${s}|${this.feed.at(-1)?.key ?? ""}|${JSON.stringify(place)}`) }); }
    since(s) { return this.feed.filter((f) => f.s > s).map((f) => ({ ...f, place: copy(f.place) })); }
    /** A phone that was away takes only what changed, in order; a missing or altered piece stops it, and the old names stay until it is whole. */
    take(list) {
        let s = this.serial, last = this.feed.at(-1)?.key ?? "";
        const good = [];
        for (const f of [...list].sort((a, b) => a.s - b.s)) {
            if (f.s <= s)
                continue;
            if (f.s !== s + 1)
                return no("gap");
            if (f.key !== this.key(`${f.s}|${last}|${JSON.stringify(f.place)}`))
                return no("changed_on_the_way");
            good.push(f);
            s = f.s;
            last = f.key;
        }
        for (const f of good) {
            this.places.set(f.id, copy(f.place));
            this.feed.push({ ...f, place: copy(f.place) });
        }
        this.serial = s;
        return { ok: true, taken: good.length };
    }
    /** What a paper of that day says, and what the place is called now. */
    onPaper(id, day, lang = "en") { const a = this.name(id, { lang, day }), b = this.name(id, { lang }); return a && b ? { text: a.text, now: a.text === b.text ? null : b.text } : null; }
    /** Every record of every service that names the place: open ones follow by themselves, issued papers never change and say the new name beside the old. */
    follow(id, refs, lang = "en") {
        const now = this.name(id, { lang })?.text ?? "";
        return refs.filter((r) => r.place === id).map((r) => { const kept = MAP_REG.names.never_changed.includes(r.kind), was = this.name(id, { lang, day: r.day }).text; return { service: r.service, record: r.record, text: kept ? was : now, changed: !kept && was !== now, beside: kept && was !== now ? now : null }; });
    }
    note(by, what, id) { this.log.push({ t: this.now(), by, what, id }); }
}
