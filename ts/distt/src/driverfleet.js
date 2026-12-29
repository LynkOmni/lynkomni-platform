/** LynkDriver for a whole organisation (DRIVER UPDATE, blueprint 95; catalog/driver-fleet.v1.json, `python3 tools/driver_fleet_register.py`
 *  after a change): every printer of every site in one place. A paper is printed once and by the right printer, a private one waits for its
 *  owner, nothing printed is kept, an update goes to a few devices first and goes back by itself when it does harm. The engine brings in no
 *  service: a device's own part of LynkDriver is handed in. Works without internet; whole numbers only. */
import { DRIVER_FLEET } from "./driverfleet.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
const FLT = DRIVER_FLEET, FLT_HOUR = 3600;
export const fltDocs = () => Object.keys(FLT.documents);
const fltNo = (why) => ({ ok: false, why });
export const fltMay = (role) => FLT.may_change.includes(role);
const fltWhole = (n, least, most) => Number.isSafeInteger(n) && n >= least && n <= most;
export const fltSheets = (j) => j.pages * j.copies;
/** One rounding for the whole paper, half up. */
export const fltCost = (p, j) => (p.cost ? Math.floor((2 * fltSheets(j) * (j.color && p.color ? p.cost.color : p.cost.mono) + 1000) / 2000) : null);
export const fltMonth = (at) => new Date(at * 1000).toISOString().slice(0, 7);
/** Every printer and every paper of one organisation. The names of sites, teams and people are the organisation's own references. */
export class LiveDriverFleet {
    now;
    printers = [];
    jobs = [];
    log = [];
    limits = [];
    data = new Map();
    sources = new Set(["lynkomni"]);
    wrong = new Map();
    n = 0;
    constructor(now) {
        this.now = now;
    }
    note(what, by, about) { this.log.push({ at: this.now(), what, by, about }); }
    time() { return this.now(); }
    clock(now) { this.now = now; }
    get(id) { return this.printers.find((p) => p.id === id); }
    job(n) { return this.jobs.find((j) => j.n === n); }
    /** Whether what is to be printed is still held here: only until it is on paper, or until its time ends. */
    holds(n) { return this.data.has(n); }
    // ---- what the owner or a manager sets
    put(p, who, role) { if (!fltMay(role))
        return fltNo("not_allowed"); const i = this.printers.findIndex((x) => x.id === p.id); if (i < 0)
        this.printers.push({ ...p });
    else
        this.printers[i] = { ...p }; this.note(i < 0 ? "printer_added" : "printer_changed", who, p.id); this.settle(); return { ok: true }; }
    works(id, yes) { const p = this.get(id); if (!p || p.works === yes)
        return; p.works = yes; this.note(yes ? "printer_back" : "printer_away", "", id); if (!yes)
        for (const j of this.jobs)
            if (j.printer === id && (j.state === "sent" || j.state === "accepted"))
                this.away(j); this.settle(); }
    allow(source, yes, who, role) { if (!fltMay(role))
        return fltNo("not_allowed"); if (source === "lynkomni")
        return fltNo("already"); if (yes)
        this.sources.add(source);
    else
        this.sources.delete(source); this.note(yes ? "source_allowed" : "source_stopped", who, source); return { ok: true }; }
    limit(team, pages, who, role) { if (!fltMay(role))
        return fltNo("not_allowed"); if (pages !== null && !fltWhole(pages, 0, 10_000_000))
        return fltNo("too_many"); this.limits = this.limits.filter((l) => l.team !== team); if (pages !== null)
        this.limits.push({ team, pages }); this.note("limit", who, team); return { ok: true }; }
    // ---- a paper
    /** The printer for a paper: the same site and the role it asks for, first where the person is, never one it already left in the middle. */
    best(j) {
        const l = this.printers.filter((p) => p.works && p.site === j.site && p.role === j.role && !j.tried.includes(p.id)), busy = (p) => this.jobs.filter((x) => x.printer === p.id && (x.state === "sent" || x.state === "accepted")).length;
        return l.sort((a, b) => Number(b.place === j.place) - Number(a.place === j.place) || Number(b.color === j.color) - Number(a.color === j.color) || busy(a) - busy(b) || (a.id < b.id ? -1 : 1))[0] ?? null;
    }
    used(team, month = fltMonth(this.now())) { return this.jobs.filter((j) => j.team === team && FLT.documents[j.doc].limited && j.state === "confirmed" && fltMonth(j.ended) === month).reduce((a, j) => a + fltSheets(j), 0) + this.jobs.filter((j) => j.team === team && FLT.documents[j.doc].limited && (j.state === "sent" || j.state === "accepted")).reduce((a, j) => a + fltSheets(j), 0); }
    over(j) { const l = this.limits.find((x) => x.team === j.team); return Boolean(l && FLT.documents[j.doc].limited && !j.yes_by && this.used(j.team) + fltSheets(j) > l.pages); }
    print(a) {
        if (!this.sources.has(a.source)) {
            this.note("source_refused", a.by, a.source);
            return fltNo("source");
        }
        const sha = shaHex(sha256(a.data)), was = this.jobs.find((j) => j.key === a.key && j.source === a.source);
        if (was)
            return was.sha === sha && was.by === a.by ? { ok: true, job: was } : fltNo("changed");
        if (!(a.doc in FLT.documents) || !a.data.length)
            return fltNo("nothing");
        if (!fltWhole(a.pages, 1, FLT.pages_max) || !fltWhole(a.copies, 1, FLT.copies_max))
            return fltNo("too_many");
        const j = { n: ++this.n, key: a.key, by: a.by, team: a.team, site: a.site, place: a.place ?? "", role: a.role, doc: a.doc, pages: a.pages, copies: a.copies, color: a.color, sha, source: a.source, at: this.now(), state: "queued", waits: FLT.documents[a.doc].private ? "owner" : "", printer: "", tried: [], cost: null, ended: null, why: "", yes_by: "" };
        this.jobs.push(j);
        this.data.set(j.n, a.data);
        this.go(j);
        return { ok: true, job: j };
    }
    /** On to the printer when nothing holds it back; a limit is asked before a printer is looked for. */
    go(j, at) {
        if (j.state !== "queued" || j.waits === "owner")
            return;
        if (this.over(j)) {
            j.waits = "yes";
            return;
        }
        const p = at ? this.get(at) : this.best(j);
        if (!p || !p.works) {
            j.waits = "printer";
            return;
        }
        j.waits = "";
        j.printer = p.id;
        j.state = "sent";
        j.cost = fltCost(p, j);
    }
    settle() { for (const j of this.jobs)
        if (j.state === "queued" && (j.waits === "printer" || j.waits === ""))
            this.go(j); }
    /** Its owner stands at a printer and types their own PIN: everything of theirs that waits comes out there, at any site. */
    release(who, pinOk, printer, only) {
        const w = this.wrong.get(who) ?? { n: 0, until: 0 }, now = this.now();
        if (w.until > now)
            return fltNo("locked");
        if (!pinOk) {
            w.n++;
            if (w.n >= FLT.pin.wrong) {
                w.n = 0;
                w.until = now + FLT.pin.lock_minutes * 60;
                this.note("pin_locked", who, printer);
            }
            this.wrong.set(who, w);
            return fltNo("pin");
        }
        this.wrong.delete(who);
        const p = this.get(printer);
        if (!p)
            return fltNo("not_found");
        if (!p.works)
            return fltNo("wrong_state");
        const l = this.jobs.filter((j) => j.by === who && j.state === "queued" && j.waits === "owner" && (!only || only.includes(j.n)) && j.at + FLT.hold_hours * FLT_HOUR > now);
        if (!l.length)
            return fltNo("nothing");
        for (const j of l) {
            j.waits = "";
            this.go(j, printer);
            this.note("released", who, String(j.n));
        }
        return { ok: true, jobs: l };
    }
    /** Over the page limit: somebody else, an owner or a manager, says yes to this one paper. */
    say(n, yes, who, role) { const j = this.job(n); if (!j)
        return fltNo("not_found"); if (!fltMay(role))
        return fltNo("not_allowed"); if (j.by === who)
        return fltNo("same_person"); if (j.waits !== "yes")
        return fltNo("wrong_state"); if (yes) {
        j.yes_by = who;
        j.waits = "";
        this.go(j);
    }
    else
        this.end(j, "failed", "refused"); this.note(yes ? "yes" : "no", who, String(n)); return { ok: true }; }
    cancel(n, who, role) { const j = this.job(n); if (!j)
        return fltNo("not_found"); if (j.by !== who && !fltMay(role))
        return fltNo("not_yours"); if (j.state !== "queued")
        return fltNo("wrong_state"); this.end(j, "failed", "cancelled"); this.note("cancelled", who, String(n)); return { ok: true }; }
    end(j, state, why = "") { j.state = state; j.waits = ""; j.why = why; j.ended = this.now(); if (state === "failed")
        j.cost = null; this.data.delete(j.n); }
    // ---- what the printer says; a repeat changes nothing
    answer(n, what) {
        const j = this.job(n);
        if (!j || (j.state !== "sent" && j.state !== "accepted") || j.waits === "look")
            return;
        if (what === "accepted")
            j.state = "accepted";
        else if (what === "confirmed")
            this.end(j, "confirmed");
        else {
            j.tried.push(j.printer);
            this.back(j);
        }
        this.settle();
    }
    back(j) { j.printer = ""; j.cost = null; j.state = "queued"; j.waits = ""; this.go(j); }
    /** The printer went away. What it had not begun goes to another by itself; what it had begun is looked at by a person when it may be printed only once. */
    away(j) { if (j.state === "accepted" && FLT.documents[j.doc].once) {
        j.waits = "look";
        return;
    } j.tried.push(j.printer); if (FLT.documents[j.doc].private) {
        j.printer = "";
        j.cost = null;
        j.state = "queued";
        j.waits = "owner";
    }
    else
        this.back(j); }
    /** Somebody looked: it came out whole, or it did not. */
    looked(n, came, who) { const j = this.job(n); if (!j)
        return fltNo("not_found"); if (j.waits !== "look")
        return fltNo("wrong_state"); if (FLT.documents[j.doc].private && j.by !== who)
        return fltNo("not_yours"); if (came)
        this.end(j, "confirmed");
    else {
        j.tried.push(j.printer);
        if (FLT.documents[j.doc].private) {
            j.printer = "";
            j.state = "queued";
            j.waits = "owner";
        }
        else
            this.back(j);
    } this.note(came ? "came_out" : "again", who, String(n)); return { ok: true }; }
    /** What nobody fetched in time is deleted, and counted as paper saved. */
    tick() { let k = 0; for (const j of this.jobs)
        if (j.state === "queued" && j.waits === "owner" && j.at + FLT.hold_hours * FLT_HOUR <= this.now()) {
            this.end(j, "failed", "not_fetched");
            k++;
        } return k; }
    // ---- how much, how dear
    /** A month by team. A team with fewer people than the smallest group shows no figures of its own, and the next smallest hides with it when only one would. */
    report(month) {
        const done = this.jobs.filter((j) => j.state === "confirmed" && fltMonth(j.ended) === month), sum = (l) => l.reduce((a, j) => a + fltSheets(j), 0), money = (l) => (l.some((j) => j.cost !== null) ? l.reduce((a, j) => a + (j.cost ?? 0), 0) : null);
        const teams = [...new Set(done.map((j) => j.team))].sort().map((team) => { const l = done.filter((j) => j.team === team); return { team, people: new Set(l.map((j) => j.by)).size, sheets: sum(l), cost: money(l) }; }), small = teams.filter((x) => x.people < FLT.report_people_from), rest = teams.filter((x) => !small.includes(x)).sort((a, b) => a.people - b.people);
        if (small.length === 1 && rest[0])
            small.push(rest[0]);
        for (const x of small)
            x.sheets = x.cost = null;
        return { teams, sheets: sum(done), cost: money(done), saved: sum(this.jobs.filter((j) => j.why === "not_fetched" && fltMonth(j.ended) === month)), every_cost_known: done.every((j) => j.cost !== null) };
    }
    // ---- one site like another, and moving in
    /** Everything of one site for another: names, places, roles, models and page costs, never an address or a serial number. */
    copySite(from, to, who, role) {
        if (!fltMay(role))
            return fltNo("not_allowed");
        if (this.printers.some((p) => p.site === to))
            return fltNo("already");
        const l = this.printers.filter((p) => p.site === from);
        if (!l.length)
            return fltNo("not_found");
        this.note("site_copied", who, `${from} ${to}`);
        return { ok: true, wanted: l.map(({ address: _a, ...p }) => ({ ...p, id: "", site: to, works: false })) };
    }
    /** The devices found at the new site take the wanted places: the same model first, else the same kind of role by the person's own choice. */
    static match(wanted, found) {
        const left = [...found], ready = [], open = [];
        for (const w of wanted) {
            const i = left.findIndex((f) => f.model === w.model);
            if (i < 0) {
                open.push(w);
                continue;
            }
            ready.push({ ...w, id: left[i].id, works: true });
            left.splice(i, 1);
        }
        return { ready, open, spare: left.map((f) => f.id) };
    }
    /** A list from the old print server. Nothing joins while a row has a problem; a second reading of the same list adds nothing. */
    moveIn(rows, who, role) {
        if (!fltMay(role))
            return fltNo("not_allowed");
        if (!rows.length || rows.length > FLT.move_in.rows_max)
            return fltNo("too_many");
        const bad = [], seen = new Set();
        rows.forEach((r, i) => { const a = (r["address"] ?? "").trim(); if (FLT.move_in.columns.some((c) => !(r[c] ?? "").trim()))
            bad.push({ row: i + 1, what: "missing" });
        else if (!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(a) || a.split(".").some((x) => Number(x) > 255))
            bad.push({ row: i + 1, what: "address" });
        else if (seen.has(a))
            bad.push({ row: i + 1, what: "twice" }); seen.add(a); });
        if (bad.length)
            return { ok: false, why: "rows", rows: bad };
        let added = 0, there = 0;
        for (const r of rows) {
            const address = r["address"].trim();
            if (this.printers.some((p) => p.address === address && p.site === r["site"].trim())) {
                there++;
                continue;
            }
            this.printers.push({ id: `ip:${r["site"].trim()}:${address}`, name: r["name"].trim(), site: r["site"].trim(), place: "other", role: r["role"].trim(), model: r["model"].trim(), color: false, works: true, address });
            added++;
        }
        this.note("moved_in", who, String(added));
        this.settle();
        return { ok: true, added, there };
    }
}
/** Always the same place for a device in one update and another place in the next, so it is never the same shop that goes first. */
export const fltPlace = (id, version) => shaHex(sha256(shaUtf8(`${version}|${id}`)));
export function fltRings(ids, version) { const l = [...ids].sort((a, b) => (fltPlace(a, version) < fltPlace(b, version) ? -1 : 1)); let from = 0; return FLT.updates.rings_percent.map((p) => { const to = Math.max(from, Math.ceil((l.length * p) / 100)), r = l.slice(from, to); from = to; return r; }); }
/** Whether a device takes an update now: never in the middle of work, not while the shop is open unless it is about safety, not on a weak battery or a costly line. */
export function fltTakes(u, kind) { if (FLT.updates.never_during.includes(u.busy))
    return { now: false, why: "busy" }; if (u.battery !== null && !u.charging && u.battery < FLT.updates.battery_from_percent)
    return { now: false, why: "battery" }; if (u.metered && !FLT.pieces.metered_kinds.includes(kind))
    return { now: false, why: "metered" }; return u.open && kind !== "security" ? { now: false, why: "open" } : { now: true, why: "" }; }
export class FltUpdates {
    now;
    units = [];
    roll = null;
    bad = new Set();
    constructor(now) {
        this.now = now;
    }
    start(version, kind, sealed, who) { if (!sealed || !who)
        return fltNo("not_allowed"); if (this.roll?.state === "going")
        return fltNo("already"); if (this.bad.has(version))
        return fltNo("changed"); this.roll = { version, kind, ring: 0, since: this.now(), state: "going", answers: {}, was: {} }; return { ok: true }; }
    rings() { return this.roll ? fltRings(this.units.map((u) => u.id), this.roll.version) : []; }
    /** The devices that take it now, in the rings that are open. */
    due() { const r = this.roll; if (!r || r.state !== "going")
        return []; const open = new Set(this.rings().slice(0, r.ring + 1).flat()); return this.units.filter((u) => open.has(u.id) && !(u.id in r.answers) && u.version !== r.version && fltTakes(u, r.kind).now); }
    /** A device says how it went; one that failed is back on its own old version at once. */
    told(id, well) { const r = this.roll, u = this.units.find((x) => x.id === id); if (!r || !u || r.state !== "going" || id in r.answers)
        return; r.answers[id] = well; r.was[id] = u.version; if (well)
        u.version = r.version; this.step(); }
    /** On to the next ring only after its time and enough good answers; too many bad ones stop it and every device goes back. */
    step() {
        const r = this.roll;
        if (!r || r.state !== "going")
            return;
        const all = Object.values(r.answers), bad = all.filter((x) => !x).length, reached = this.rings().slice(0, r.ring + 1).flat();
        if (bad && bad * 100 >= FLT.updates.stop_from_percent * Math.max(1, reached.length)) {
            r.state = "stopped";
            this.bad.add(r.version);
            for (const [id, v] of Object.entries(r.was)) {
                const u = this.units.find((x) => x.id === id);
                if (u)
                    u.version = v;
            }
            return;
        }
        const here = reached.filter((id) => id in r.answers).length;
        if (here * 100 < FLT.updates.least_answers_percent * reached.length)
            return;
        if (r.ring === FLT.updates.rings_percent.length - 1) {
            if (here === reached.length)
                r.state = "done";
            return;
        }
        if (this.now() - r.since >= FLT.updates.wait_hours[r.kind] * FLT_HOUR) {
            r.ring++;
            r.since = this.now();
            this.step();
        }
    }
}
export function fltPack(version, data) { const pieces = []; for (let i = 0; i < data.length; i += FLT.pieces.bytes)
    pieces.push(shaHex(sha256(data.subarray(i, i + FLT.pieces.bytes)))); return { version, bytes: data.length, pieces, whole: shaHex(sha256(data)) }; }
/** A download that goes on where it stopped, takes only what changed since the old pack, and trusts nobody: every piece and the whole must fit the sealed list. */
export class FltFetch {
    pack;
    have = new Map();
    refused = 0;
    constructor(pack, old) {
        this.pack = pack;
        if (old) {
            const by = new Map();
            for (let i = 0; i < old.length; i += FLT.pieces.bytes) {
                const s = old.slice(i, i + FLT.pieces.bytes);
                by.set(shaHex(sha256(s)), s);
            }
            pack.pieces.forEach((h, i) => { const s = by.get(h); if (s)
                this.have.set(i, s); });
        }
    }
    missing() { return this.pack.pieces.map((_, i) => i).filter((i) => !this.have.has(i)); }
    /** A piece from anywhere: LynkOmni, or a device in the same shop. */
    take(i, data) { if (this.pack.pieces[i] !== shaHex(sha256(data))) {
        this.refused++;
        return false;
    } this.have.set(i, data); return true; }
    whole() { if (this.missing().length)
        return null; const out = new Uint8Array(this.pack.bytes); let at = 0; for (let i = 0; i < this.pack.pieces.length; i++) {
        const s = this.have.get(i);
        if (at + s.length > out.length)
            return null;
        out.set(s, at);
        at += s.length;
    } return at === this.pack.bytes && shaHex(sha256(out)) === this.pack.whole ? out : null; }
}
