/** LynkMap's service (MAP, owner 24 December 2026; rules in catalog/map.v1.json): places and doors with no street name, search that
 *  forgives, areas with prices, links that end, sharing where I am, road news, corrections checked by a second person, claims,
 *  protected places and a person's own history. It works on its own; other services hand their places in as doors and read back only
 *  what they may. No customer's name or contact is kept here, and no event ever carries a position. Times are UTC seconds. */
import { MAP_REG } from "./map.generated.js";
import { locDistanceMm, locInZone, locZoneProblems } from "./location.js";
import { mpAreaM2, mpFold, mpPlaceOk, mpPlus, mpRead } from "./mapgeo.js";
import { mpNews } from "./mapnet.js";
const mpNo = (why) => ({ ok: false, why });
/** How many letters differ, giving up above the limit. */
export function mpDiffer(a, b, max) {
    if (Math.abs(a.length - b.length) > max)
        return max + 1;
    let row = Array.from({ length: b.length + 1 }, (_, i) => i), before = [];
    for (let i = 1; i <= a.length; i++) {
        const next = [i];
        for (let j = 1; j <= b.length; j++) {
            let v = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
                v = Math.min(v, before[j - 2] + 1);
            next.push(v);
        }
        if (Math.min(...next) > max)
            return max + 1;
        before = row;
        row = next;
    }
    return row[b.length];
}
export function mpOpen(h, t, offset_min) {
    if (!h)
        return null;
    const local = Math.floor(t / 60) + offset_min, day = new Date(local * 60_000).getUTCDay(), min = ((local % 1440) + 1440) % 1440;
    return h.some((x) => (x.day === day && min >= x.open && min < x.close) || (x.day === (day + 6) % 7 && min + 1440 < x.close));
}
export class LiveMap {
    people;
    tier;
    now;
    door;
    places = [];
    areas = [];
    fixes = [];
    raw = [];
    links = [];
    sharing = [];
    meets = [];
    hidden = new Set();
    log = [];
    n = 0;
    style = { choice: null };
    /** digest: the one way of keeping a link's code; checked: LynkCheck's answer to a claim (null while it waits). */
    constructor(people, tier, now, door) {
        this.people = people;
        this.tier = tier;
        this.now = now;
        this.door = door;
    }
    may(who, what) { return MAP_REG.roles[what].includes(this.people.find((p) => p.id === who)?.role ?? ""); }
    note(by, did, what) { this.log.push({ t: this.now(), by, did, what }); }
    get plan() { return MAP_REG.plans[this.tier]; }
    styleFor(darkDevice) { return this.style.choice ?? (darkDevice ? "dark" : "standard"); }
    addPerson(id, role, by) {
        if (!this.may(by, "people"))
            return mpNo("not_allowed");
        if (this.people.some((p) => p.id === id))
            return mpNo("already_there");
        if (this.people.length >= this.plan.people)
            return mpNo("plan_people");
        this.people.push({ id, role });
        this.note(by, "person_added", id);
        return { ok: true, id };
    }
    // ---- places and doors
    place(id) { return this.places.find((p) => p.id === id); }
    add(x) {
        const r = MAP_REG.places, name = x.name.trim();
        if (!this.may(x.by, "edit"))
            return mpNo("not_allowed");
        if (this.places.length >= this.plan.places)
            return mpNo("plan_places");
        if (!mpPlaceOk(x.at) || (x.gate && !mpPlaceOk(x.gate)))
            return mpNo("place");
        if (!name || name.length > r.name_max || (x.note?.length ?? 0) > r.note_max || (x.nicknames?.length ?? 0) > r.nicknames_max)
            return mpNo("name");
        if (x.hours?.some((h) => !Number.isSafeInteger(h.open) || h.day < 0 || h.day > 6 || h.open < 0 || h.close <= h.open || h.close > 2880))
            return mpNo("hours");
        if (this.places.some((p) => mpFold(p.name) === mpFold(name) && locDistanceMm(p.at, x.at) < 25_000))
            return mpNo("already_there");
        const id = `p${++this.n}`;
        this.places.push({ id, kind: x.kind, name, names: x.names ?? {}, nicknames: x.nicknames ?? [], at: x.at, gate: x.gate ?? null, floor: x.floor ?? null, landmark: x.landmark?.trim() || null, note: x.note?.trim() || null, photo: x.photo ?? null, hours: x.hours ?? null, seen_at: this.now(), public: x.public ?? false, by: x.by, v: 1, from: x.from ?? "typed" });
        this.note(x.by, "place_added", id);
        return { ok: true, id };
    }
    change(id, x, by, v) {
        const p = this.place(id);
        if (!p)
            return mpNo("no_place");
        if (!this.may(by, "edit"))
            return mpNo("not_allowed");
        if (v !== p.v)
            return mpNo("changed_meanwhile");
        if ((x.at && !mpPlaceOk(x.at)) || (x.gate && !mpPlaceOk(x.gate)))
            return mpNo("place");
        if (x.name !== undefined && !x.name.trim())
            return mpNo("name");
        Object.assign(p, x);
        p.v++;
        p.seen_at = this.now();
        this.note(by, "place_changed", id);
        return { ok: true, id };
    }
    remove(id, by) {
        if (!this.may(by, "edit"))
            return mpNo("not_allowed");
        const i = this.places.findIndex((p) => p.id === id);
        if (i < 0)
            return mpNo("no_place");
        this.places.splice(i, 1);
        this.links.forEach((l) => { if (l.place === id)
            l.off = true; });
        this.note(by, "place_removed", id);
        return { ok: true };
    }
    /** Everything a stranger needs to find the door: its code, the landmark, the gate and the last metres. Refused when only a pin is there. */
    doorway(id) {
        const p = this.place(id);
        if (!p || !(p.landmark || p.note || p.gate))
            return null;
        const at = p.gate ?? p.at;
        return { code: mpPlus(at, 11), at, landmark: p.landmark, note: p.note, floor: p.floor, photo: p.photo, gate_m: Math.round(locDistanceMm(at, p.at) / 1000) };
    }
    /** The gate, learned from deliveries that were confirmed there, only with the business's yes. */
    learnGate(id, confirmed, yes) {
        const p = this.place(id), min = MAP_REG.learn.min_vehicles;
        if (!p)
            return mpNo("no_place");
        if (!yes)
            return mpNo("no_consent");
        const near = confirmed.filter((c) => locDistanceMm(c, p.at) <= 300_000);
        if (near.length < min)
            return mpNo("not_enough");
        const mid = (k) => { const s = near.map((c) => c[k]).sort((a, b) => a - b); return s[s.length >> 1]; };
        p.gate = [mid(0), mid(1)];
        p.v++;
        this.note("system", "gate_learned", id);
        return { ok: true, id };
    }
    /** Words, nicknames, landmarks, spelling mistakes, coordinates and codes; nearest first among equals. */
    search(text, near, limit = 10) {
        const read = mpRead(text, near);
        if (read)
            return [{ place: null, at: read.place, how: read.how, m: near ? Math.round(locDistanceMm(near, read.place) / 1000) : null, score: 100 }];
        const q = mpFold(text).split(" ").filter(Boolean), out = [];
        if (!q.length)
            return [];
        for (const p of [...this.places, ...(this.door.doorsOf?.() ?? [])]) {
            if (this.hidden.has(p.id))
                continue;
            let best = 0, how = "name";
            for (const [w, s] of [["name", p.name], ...Object.values(p.names).map((x) => ["name", x]), ...p.nicknames.map((x) => ["nickname", x]), ["landmark", p.landmark ?? ""], ["note", p.note ?? ""], ["kind", p.kind.replace("_", " ")]]) {
                const words = mpFold(s).split(" ").filter(Boolean);
                if (!words.length)
                    continue;
                let sum = 0;
                for (const x of q) {
                    let one = 0;
                    for (const y of words) {
                        const max = x.length < 4 ? 0 : x.length < 8 ? 1 : 2;
                        one = Math.max(one, x === y ? 100 : y.startsWith(x) && x.length > 1 ? 85 : max && mpDiffer(x, y, max) <= max ? 70 : 0);
                    }
                    if (!one) {
                        sum = 0;
                        break;
                    }
                    sum += one;
                }
                const score = Math.floor(sum / q.length) - (w === "name" || w === "nickname" ? 0 : 10);
                if (score > best) {
                    best = score;
                    how = w;
                }
            }
            if (best > 0)
                out.push({ place: p, at: p.gate ?? p.at, how, m: near ? Math.round(locDistanceMm(near, p.gate ?? p.at) / 1000) : null, score: best });
        }
        return out.sort((a, b) => b.score - a.score || (a.m ?? 0) - (b.m ?? 0) || (a.place.id < b.place.id ? -1 : 1)).slice(0, limit);
    }
    /** Nearest help. Open now first; unknown hours come after the open ones and say so. */
    help(kind, near, offset_min) {
        const rank = (o) => (o ? 0 : o === null ? 1 : 2);
        return this.places.filter((p) => p.kind === kind && !this.hidden.has(p.id)).map((place) => ({ place, m: Math.round(locDistanceMm(near, place.at) / 1000), open: mpOpen(place.hours, this.now(), offset_min), seen_days: Math.floor((this.now() - place.seen_at) / 86_400) })).sort((a, b) => rank(a.open) - rank(b.open) || a.m - b.m);
    }
    // ---- links that end, and sharing where I am
    share(id, by, days = MAP_REG.address.share_default_days) {
        const [lo, hi] = MAP_REG.address.share_days, p = this.place(id);
        if (!p)
            return mpNo("no_place");
        if (p.by !== by && !this.may(by, "edit"))
            return mpNo("not_allowed");
        if (!Number.isSafeInteger(days) || days < lo || days > hi)
            return mpNo("days");
        if (!this.doorway(id))
            return mpNo("nothing_to_look_for");
        const code = this.door.code(), ends = this.now() + days * 86_400;
        this.links.push({ digest: this.door.digest(code), place: id, ends, by, views: 0, off: false });
        this.note(by, "place_shared", id);
        return { ok: true, id, code, ends };
    }
    openLink(code) {
        const d = this.door.digest(code), l = this.links.find((x) => x.digest === d && !x.off && x.ends > this.now()), door = l && !this.hidden.has(l.place) ? this.doorway(l.place) : null;
        if (!l || !door)
            return { ok: false, why: "gone" };
        l.views++;
        return { ok: true, door, name: this.place(l.place).name, ends: l.ends };
    }
    stopLinks(id, by) { const p = this.place(id); if (!p || (p.by !== by && !this.may(by, "edit")))
        return 0; let k = 0; for (const l of this.links)
        if (l.place === id && !l.off && l.ends > this.now()) {
            l.off = true;
            k++;
        } if (k)
        this.note(by, "links_stopped", id); return k; }
    shareMe(who, seconds, meet = null) {
        if (!Number.isSafeInteger(seconds) || seconds < 60 || seconds > MAP_REG.live_share.max_s)
            return mpNo("how_long");
        const id = `s${++this.n}`;
        this.sharing.push({ id, who, ends: this.now() + seconds, at: null, t: 0, off: false, meet });
        return { ok: true, id };
    }
    iAm(id, who, at) { const s = this.sharing.find((x) => x.id === id); if (!s || s.who !== who || s.off || s.ends <= this.now())
        return mpNo("ended"); if (!mpPlaceOk(at))
        return mpNo("place"); s.at = at; s.t = this.now(); return { ok: true }; }
    whereIs(id) { const s = this.sharing.find((x) => x.id === id); if (!s)
        return null; if (s.off || s.ends <= this.now()) {
        s.at = null;
        return null;
    } return s.at ? { at: s.at, age_s: this.now() - s.t, ends: s.ends } : null; }
    stopMe(id, who) { const s = this.sharing.find((x) => x.id === id && x.who === who); if (!s)
        return false; s.off = true; s.at = null; return true; }
    /** A meeting: nobody's place is used before every person said yes, and it ends by itself. */
    meet(by, people, seconds) {
        const all = [...new Set([by, ...people])], r = MAP_REG.live_share;
        if (all.length < 2 || all.length > r.meet_max)
            return mpNo("people");
        if (seconds < 300 || seconds > r.meet_max_s)
            return mpNo("how_long");
        const id = `m${++this.n}`;
        this.meets.push({ id, asked: all, yes: new Set([by]), ends: this.now() + seconds, by });
        return { ok: true, id };
    }
    meetYes(id, who, yes) { const m = this.meets.find((x) => x.id === id); if (!m || m.ends <= this.now() || !m.asked.includes(who))
        return mpNo("ended"); if (yes)
        m.yes.add(who);
    else
        m.yes.delete(who); return { ok: true }; }
    /** The fairest place among those offered: the longest trip of anyone is the shortest it can be. */
    meetAt(id, spots) {
        const m = this.meets.find((x) => x.id === id);
        if (!m || m.ends <= this.now())
            return mpNo("ended");
        if (m.asked.some((p) => !m.yes.has(p)))
            return mpNo("waiting_for_yes");
        const can = spots.filter((s) => m.asked.every((p) => Number.isSafeInteger(s.seconds[p]))).map((s) => ({ id: s.id, longest: Math.max(...m.asked.map((p) => s.seconds[p])), all: m.asked.reduce((x, p) => x + s.seconds[p], 0) })).sort((a, b) => a.longest - b.longest || a.all - b.all);
        return can[0] ? { ok: true, id: can[0].id, longest_s: can[0].longest } : mpNo("no_way");
    }
    // ---- areas
    addArea(x) {
        if (!this.may(x.by, "areas"))
            return mpNo("not_allowed");
        if (this.plan.areas !== null && this.areas.length >= this.plan.areas)
            return mpNo("plan_areas");
        if (!x.name.trim())
            return mpNo("name");
        const bad = locZoneProblems({ shape: "polygon", points: x.points });
        if (bad.length)
            return mpNo(bad[0]);
        if (x.kind === "delivery" ? !x.price : !!x.price)
            return mpNo("price");
        if (x.price && (!Number.isSafeInteger(x.price.minor) || x.price.minor < 0 || !/^[A-Z]{3}$/.test(x.price.currency)))
            return mpNo("price");
        const id = `a${++this.n}`;
        this.areas.push({ id, name: x.name.trim(), kind: x.kind, points: x.points, price: x.price ?? null, m2: mpAreaM2(x.points) });
        this.note(x.by, "area_added", id);
        return { ok: true, id };
    }
    removeArea(id, by) {
        if (!this.may(by, "areas"))
            return mpNo("not_allowed");
        const i = this.areas.findIndex((a) => a.id === id);
        if (i < 0)
            return mpNo("not_there");
        this.areas.splice(i, 1);
        this.note(by, "area_removed", id);
        return { ok: true, id };
    }
    /** What delivery to a door costs here: the cheaper of two that overlap, named; a no-go area wins; nothing is guessed outside. */
    deliverTo(at, currency) {
        const here = this.areas.filter((a) => locInZone(at, { shape: "polygon", points: a.points }));
        if (here.some((a) => a.kind === "no_go"))
            return { ok: false, why: "no_go" };
        const d = here.filter((a) => a.kind === "delivery" && a.price.currency === currency).sort((a, b) => a.price.minor - b.price.minor || (a.id < b.id ? -1 : 1))[0];
        return d ? { ok: true, area: d.id, name: d.name, minor: d.price.minor, currency } : { ok: false, why: "outside" };
    }
    // ---- road news
    report(x) {
        const t = x.t ?? this.now();
        if (!MAP_REG.reports.kinds[x.kind])
            return mpNo("kind");
        if (t > this.now() || !Number.isSafeInteger(t))
            return mpNo("time");
        if (this.raw.some((r) => r.road === x.road && r.kind === x.kind && r.by === x.by && r.t === t))
            return { ok: true };
        this.raw.push({ road: x.road, kind: x.kind, by: x.by, t, gone: x.gone, checker: this.may(x.by, "check") });
        return { ok: true };
    }
    news() { return mpNews(this.raw, this.now()); }
    // ---- corrections, claims and safety
    correct(x) {
        if (!x.say.trim())
            return mpNo("say_what");
        const r = MAP_REG.corrections, mine = this.fixes.filter((f) => f.by === x.by && this.now() - f.t < r.mass.window_s);
        const id = `c${++this.n}`, burst = mine.length + 1 >= r.mass.count;
        if (burst)
            mine.forEach((f) => { if (f.state === "sent")
                f.held = true; });
        this.fixes.push({ id, kind: x.kind, target: x.target, say: x.say.trim(), change: x.change ?? null, by: x.by, t: this.now(), state: "sent", held: burst, decided_by: null, decided_at: null, why: null, before: null });
        return { ok: true, id };
    }
    decide(id, yes, by, why = null, release = false) {
        const f = this.fixes.find((x) => x.id === id);
        if (!f)
            return mpNo("no_correction");
        if (!this.may(by, "check"))
            return mpNo("not_allowed");
        if (f.by === by)
            return mpNo("own_correction");
        if (f.state !== "sent" && f.state !== "checking")
            return mpNo("decided");
        if (!yes && !why)
            return mpNo("reason_missing");
        if (yes && f.held && !release)
            return mpNo("held_burst");
        if (yes && f.change) {
            const p = this.place(f.target);
            if (p) {
                f.before = Object.fromEntries(Object.keys(f.change).map((k) => [k, p[k]]));
                Object.assign(p, f.change);
                p.v++;
                p.seen_at = this.now();
            }
        }
        f.state = yes ? "accepted" : "refused";
        f.decided_by = by;
        f.decided_at = this.now();
        f.why = why;
        this.note(by, yes ? "correction_accepted" : "correction_refused", id);
        return { ok: true, id };
    }
    undo(id, by) {
        const f = this.fixes.find((x) => x.id === id);
        if (!f || f.state !== "accepted")
            return mpNo("nothing_to_undo");
        if (!this.may(by, "check"))
            return mpNo("not_allowed");
        const p = this.place(f.target);
        if (p && f.before) {
            Object.assign(p, f.before);
            p.v++;
        }
        f.state = "undone";
        this.note(by, "correction_undone", id);
        return { ok: true };
    }
    claim(place, business, by) {
        const p = this.place(place), says = this.door.checked?.(place, business) ?? "waiting";
        if (!p)
            return mpNo("no_place");
        if (says !== "passed")
            return mpNo(says);
        p.from = `claimed:${business}`;
        p.v++;
        this.note(by, "place_claimed", place);
        return { ok: true, id: place };
    }
    /** Shelters and safe houses, and a home whose owner asked: never shown, searched or opened by a link. */
    hide(place, why, by) { if (why !== "blur_home" && why !== "remove_name" && !this.may(by, "check"))
        return mpNo("not_allowed"); this.hidden.add(place); this.note(by, "place_hidden", why); return { ok: true }; }
    shown() { return this.places.filter((p) => !this.hidden.has(p.id)); }
    /** What another service reads: how many places and areas, never who added them. */
    statusFor() { return Object.freeze({ places: this.places.length, areas: this.areas.length, news: this.news().length, waiting: this.fixes.filter((f) => f.state === "sent").length }); }
}
/** A person's own history: off until they ask, only on their phone. */
export class MpHistory {
    on = false;
    items = [];
    keep(x) { if (this.on)
        this.items.push(x); return this.on; }
    forget(x) { const before = this.items.length; this.items = x === "all" ? [] : this.items.filter((i) => ("t" in x ? i.t !== x.t : Math.floor(i.t / 86_400) !== x.day)); return before - this.items.length; }
}
