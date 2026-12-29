/** LynkMedix beyond one place (MED, owner 24 December 2026; rules in catalog/health.v1.json): home visits, vaccine drives, outbreaks, camps,
 *  records moved in and out, the travel summary, the outage pack, what LynkAssist may draft, and the guard that keeps a person's name apart
 *  from their health in every event, message and bill. Counts below five are hidden. Whole numbers only. */
import { HEALTH_REG } from "./health.generated.js";
const mrNo = (why) => ({ ok: false, why });
const mrLeast = HEALTH_REG.counts.smallest_group;
// ---- the guard: nothing that leaves the record joins a person with their health
/** Every private field found in an event, message or bill line, by its path. Empty means it may go. */
export function medPrivate(x, at = "") {
    if (x === null || typeof x !== "object")
        return [];
    const out = [];
    for (const [k, v] of Object.entries(x)) {
        if (HEALTH_REG.private_words.fields.includes(k))
            out.push(at + k);
        else if (typeof v === "object")
            out.push(...medPrivate(v, `${at}${k}.`));
    }
    return out;
}
/** What the other services are told: a kind, a time and a tracking number, never who with what. */
export function medEvent(o, track) { return { type: `health_${o.kind}`, at: o.at, ref: track(o.p) }; }
// ---- counts that may be shown
/** Small groups are hidden, and a second one with them when the total would give the first away. */
export function medCounts(g) {
    const keys = Object.keys(g).sort(), small = keys.filter((k) => g[k] > 0 && g[k] < mrLeast), hide = new Set(small);
    if (small.length === 1) {
        const next = keys.filter((k) => !hide.has(k) && g[k] > 0).sort((a, b) => g[a] - g[b])[0];
        if (next)
            hide.add(next);
    }
    return { shown: Object.fromEntries(keys.map((k) => [k, hide.has(k) ? null : g[k]])), total: keys.reduce((a, k) => a + g[k], 0) };
}
/** Visits from many phones, each counted once; a danger sign with no referral is a task for a named worker. */
export function medRounds(visits, homes) {
    const m = new Map();
    for (const v of visits)
        if (!m.has(v.id))
            m.set(v.id, v);
    const seen = new Set(), tasks = [], wrong = [];
    let danger = 0, referred = 0;
    for (const v of m.values()) {
        seen.add(v.home);
        if (homes.get(v.home) !== v.worker)
            wrong.push(v.id);
        if (v.danger) {
            danger++;
            if (v.referred)
                referred++;
            else
                tasks.push({ home: v.home, worker: homes.get(v.home) ?? v.worker });
        }
    }
    return { visits: m.size, homes: seen.size, danger, referred, tasks, missed: [...homes.keys()].filter((h) => !seen.has(h)), wrong_area: wrong };
}
// ---- a national vaccine drive
/** Doses from every post, each post's own running number once, ready for the ministry's own system. A report sent twice changes nothing. */
export class MedDrive {
    most;
    posts = new Map();
    sent = new Set();
    constructor(most) {
        this.most = most;
    }
    dose(post, area, k) {
        if (!Number.isSafeInteger(k) || k < 0 || k >= this.most)
            return false;
        let p = this.posts.get(post);
        if (!p)
            this.posts.set(post, (p = { bits: new Uint32Array((this.most + 31) >>> 5), n: 0, area }));
        const i = k >>> 5, b = 1 << (k & 31);
        if (p.bits[i] & b)
            return false;
        p.bits[i] |= b;
        p.n++;
        return true;
    }
    areas() { const o = {}; for (const p of this.posts.values())
        o[p.area] = (o[p.area] ?? 0) + p.n; return o; }
    total() { let n = 0; for (const p of this.posts.values())
        n += p.n; return n; }
    report(period) { const id = `drive/${period}`, first = !this.sent.has(id); this.sent.add(id); return { id, period, areas: this.areas(), total: this.total(), first }; }
}
/** One person is one case and one contact, however many posts wrote them. A district sees its own people; above it there are only counts. */
export class MedOutbreak {
    follow_days;
    cases = new Map();
    contacts = new Map();
    constructor(follow_days) {
        this.follow_days = follow_days;
    }
    caseOf(person, district, day) { const old = this.cases.get(person); if (old) {
        old.day = Math.min(old.day, day);
        return false;
    } this.cases.set(person, { district, day }); return true; }
    contact(c) { const x = this.contacts.get(c.person); if (x) {
        x.of.add(c.of);
        x.last = Math.max(x.last, c.day);
        return false;
    } this.contacts.set(c.person, { district: c.district, of: new Set([c.of]), last: c.day, checked: new Set() }); return true; }
    check(person, day) { this.contacts.get(person)?.checked.add(day); }
    /** Who is still to be seen today in this district, never anybody who is a case already. */
    due(district, day) { return [...this.contacts].filter(([p, c]) => c.district === district && !this.cases.has(p) && day <= c.last + this.follow_days && !c.checked.has(day)).map(([p]) => p); }
    forDistrict(district) { return { cases: [...this.cases].filter(([, c]) => c.district === district).map(([p]) => p), contacts: [...this.contacts].filter(([, c]) => c.district === district).map(([p]) => p) }; }
    above() { const g = (m) => { const o = {}; for (const x of m)
        o[x.district] = (o[x.district] ?? 0) + 1; return medCounts(o); }; return { cases: g(this.cases.values()), contacts: g(this.contacts.values()) }; }
}
const mrPlain = (s) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const medDayOk = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (!m)
    return false; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]; };
/** Old records come in only after a report. The same record is never taken twice; records that look like one person are shown to a person,
 *  never joined by themselves; a line that cannot be read is kept with its reason, never guessed. */
export function medMoveIn(rows) {
    const seen = new Set(), by = new Map(), good = [], again = [], look = [], unread = [];
    for (const r of rows) {
        if (seen.has(`${r.from}/${r.id}`)) {
            again.push(`${r.from}/${r.id}`);
            continue;
        }
        seen.add(`${r.from}/${r.id}`);
        const why = !mrPlain(r.name) ? "name" : !medDayOk(r.born) ? "born" : r.allergies?.includes("?") ? "allergies" : null;
        if (why) {
            unread.push({ from: r.from, line: r.line, why });
            continue;
        }
        const k = `${mrPlain(r.name).split(" ").sort().join(" ")}/${r.born}`, o = by.get(k);
        if (o)
            look.push({ a: `${o.from}/${o.id}`, b: `${r.from}/${r.id}` });
        else
            by.set(k, r);
        good.push(r);
    }
    return { good, again, look, unread, total: rows.length };
}
/** Everything out again, one line for each entry, with a count and a fingerprint so both sides can check nothing is missing. */
export function medMoveOut(ops, digest) { const text = [...ops].sort((a, b) => (a.id < b.id ? -1 : 1)).map((o) => JSON.stringify([o.id, o.at, o.by, o.p, o.kind, o.d])).join("\n"); return { text, entries: ops.length, seal: digest(text) }; }
export function medReadOut(text, seal, digest) { if (digest(text) !== seal)
    return mrNo("changed_on_the_way"); return { ok: true, ops: text ? text.split("\n").map((l) => { const [id, at, by, p, kind, d] = JSON.parse(l); return { id, at, by, p, kind, d }; }) : [] }; }
/** A code with no word in the reader's language is shown as its code, clearly marked, never guessed or left out. */
export function medTravelRead(t, words) {
    const line = (part, c, more = "") => { const key = `${c.system}:${c.code}`, w = words[key]; return { part, key, text: (w ?? key) + more, known: w !== undefined }; };
    return [...t.allergies.map((c) => line("allergies", c)), ...t.medicines.map((c) => line("medicines", c, ` ${c.dose}`)), ...t.conditions.map((c) => line("conditions", c)), ...t.vaccines.map((c) => line("vaccines", c))];
}
/** Paper written while the systems were locked comes back as the same entries. A form scanned twice counts once; an unreadable one waits for a person. */
export function medScanBack(forms, printed) {
    const seen = new Set(), ops = [], again = [], bad = [], strange = [];
    for (const f of forms) {
        if (!printed.has(f.form)) {
            strange.push(f.form);
            continue;
        }
        if (seen.has(f.form)) {
            again.push(f.form);
            continue;
        }
        seen.add(f.form);
        if ("unread" in f)
            bad.push(f.form);
        else
            ops.push({ id: `paper-${f.form}:1`, at: f.at, by: f.by, p: f.p, kind: f.kind, d: { ...f.d, came_in: "paper" } });
    }
    return { ops, again, to_read: bad, not_ours: strange, missing: [...printed].filter((x) => !seen.has(x)) };
}
/** Each fact must point to an entry that really says it. One without a source, or that differs from it, is taken out and shown. Nothing is signed. */
export function medDraft(facts, heard) {
    const keep = [], out = [];
    for (const f of facts) {
        const s = f.source === null ? undefined : heard[f.source];
        if (s === undefined)
            out.push({ fact: f, why: "no_source" });
        else if (s !== f.value)
            out.push({ fact: f, why: "differs" });
        else
            keep.push(f);
    }
    return { keep, out, signed: false, waits_for: "a named clinician" };
}
