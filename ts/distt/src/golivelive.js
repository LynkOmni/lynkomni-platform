/** Bringing a new company, country or branch live (enterprise step 11; catalog/golive.v1.json; MIG-001, MIG-002, LOC-001, NFR-001;
 *  Johnny's PLT-01): records move in from the old system with their columns matched, checked and rehearsed until every total agrees
 *  with the old system's; someone else approves, and only then they join the real records, each once. The old and the new system run
 *  side by side for a month; a country pack is on only once every area is reviewed, with a register of changes in the law; and a
 *  restore is timed and counted. The services that keep the records are doors handed in; this engine brings in none of them. */
import { GOLIVE } from "./golive.generated.js";
import { ENTERPRISE } from "./enterprise.generated.js";
import { moveInCheck, parseAmount } from "./enterprise.js";
import { ChainLog, chPrint } from "./chainlog.js";
const GVM = GOLIVE.migration;
/** Every kind of record that can move in: the office services' own (catalog/enterprise.v1.json move_in) and LynkCRM's. */
export const GV_REG = { ...ENTERPRISE, move_in: { ...ENTERPRISE.move_in, kinds: { ...ENTERPRISE.move_in.kinds, ...GVM.kinds } } };
const gvYes = (id) => ({ ok: true, ...(id ? { id } : {}) }), gvNo = (why) => ({ ok: false, why });
const gvDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const gvIs = (list, x) => list.includes(x);
export const gvSumCols = (kind) => GVM.sums[kind] ?? [];
const gvSame = (a, b, cols) => a.count === b.count && cols.every((c) => (a.sums[c] ?? 0) === (b.sums[c] ?? 0));
/** The file's rows under LynkOmni's own columns, with the old system's words changed to ours where the person said so. */
export function gvMapped(f) {
    const header = Object.keys(f.map), at = header.map((c) => f.header.indexOf(f.map[c]));
    return { header, rows: f.rows.map((r) => at.map((i, k) => { const v = String(r[i] ?? "").trim(); return f.values[header[k]]?.[v] ?? v; })) };
}
/** The columns matched by themselves: the same word whatever its case, spaces or underscores. A person can change each one. */
export function gvGuess(kind, header) {
    const flat = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""), out = {};
    for (const c of GV_REG.move_in.kinds[kind]?.columns ?? []) {
        const h = header.find((x) => flat(x) === flat(c));
        if (h !== undefined)
            out[c] = h;
    }
    return out;
}
/** What a file adds up to, in whole minor units (or whole numbers for quantities). */
export function gvAdd(kind, m, decimals) {
    const sums = {};
    for (const c of gvSumCols(kind)) {
        const i = m.header.indexOf(c), whole = gvIs(GVM.whole, c);
        sums[c] = i < 0 ? 0 : m.rows.reduce((s, r) => s + (r[i] ? parseAmount(r[i], whole ? 0 : decimals) ?? 0 : 0), 0);
    }
    return { count: m.rows.length, sums };
}
export class LiveGoLive {
    people;
    now;
    door;
    plans = [];
    countries = [];
    laws = [];
    log = new ChainLog();
    n = 0;
    constructor(people, now, door) {
        this.people = people;
        this.now = now;
        this.door = door;
    }
    role = (id) => this.people.find((p) => p.id === id)?.role ?? "";
    may = (id, what) => gvIs(GOLIVE.roles[what], this.role(id));
    note(what, ref, by) { this.log.add(what, ref, by, this.now()); }
    plan = (id) => this.plans.find((p) => p.id === id);
    areaOf = (kind) => Object.keys(GVM.doors).find((a) => gvIs(GVM.doors[a], kind));
    // ---- moving records in (MIG-001, MIG-002) --------------------------------------------------------------------------------------
    open(o, by) {
        if (!this.may(by, "prepare"))
            return gvNo("gv_why_role");
        if (!o.name.trim())
            return gvNo("gv_why_name");
        if (!/^[A-Z]{2}$/.test(o.country) || !/^[A-Z]{3}$/.test(o.currency) || !gvDay(o.day))
            return gvNo("gv_why_details");
        const id = `gl-${++this.n}`;
        this.plans.push({ id, ...o, name: o.name.trim(), state: "draft", by, files: [], rehearsals: [], approvedBy: null, cut: null, sides: [], ids: {}, liveBy: null });
        this.note("opened", id, by);
        return gvYes(id);
    }
    /** Adds or replaces the file for one kind. Any change sends the plan back to draft: what was rehearsed is no longer what is here. */
    addFile(plan, f, by) {
        const p = this.plan(plan);
        if (!p)
            return gvNo("gv_why_missing");
        if (!this.may(by, "prepare"))
            return gvNo("gv_why_role");
        if (p.state === "cut_over" || p.state === "live")
            return gvNo("gv_why_moved");
        if (!this.areaOf(f.kind))
            return gvNo("gv_why_kind");
        if (!f.rows.length || f.rows.length > GVM.max_rows)
            return gvNo("gv_why_rows");
        if (!Number.isInteger(f.control.count) || Object.values(f.control.sums).some((v) => !Number.isSafeInteger(v)) || gvSumCols(f.kind).some((c) => f.map[c] && f.control.sums[c] === undefined))
            return gvNo("gv_why_control");
        p.files = [...p.files.filter((x) => x.kind !== f.kind), { ...f, values: f.values ?? {}, by }];
        if (p.state !== "draft") {
            p.state = "draft";
            p.approvedBy = null;
        }
        this.note("file", `${plan}:${f.kind}`, by);
        return gvYes(f.kind);
    }
    print = (p) => chPrint([p.country, p.currency, p.decimals, p.day, [...p.files].sort((a, b) => (a.kind < b.kind ? -1 : 1)).map((f) => [f.kind, f.header, f.rows, f.map, f.values, f.control])]);
    order(p) { const all = Object.values(GVM.doors).flat(); return [...p.files].sort((a, b) => all.indexOf(a.kind) - all.indexOf(b.kind)); }
    /** Every problem before anything moves, each on its own row; and what the file adds up to beside what the old system says. */
    check(plan) {
        const p = this.plan(plan);
        if (!p)
            return [];
        const known = {}, col = (kind, c) => { const f = p.files.find((x) => x.kind === kind); if (!f)
            return []; const m = gvMapped(f), i = m.header.indexOf(c); return i < 0 ? [] : m.rows.map((r) => r[i]); };
        for (const k of Object.keys(GV_REG.move_in.kinds))
            known[k] = col(k, "ref");
        const accounts = p.files.some((x) => x.kind === "chart") ? [...(this.door("acc", true, p)?.known?.("accounts") ?? []), ...col("chart", "code")] : this.door("acc", true, p)?.known?.("accounts") ?? null;
        return this.order(p).map((f) => {
            const m = gvMapped(f), r = moveInCheck(GV_REG, f.kind, m.header, m.rows, p.decimals, "iso", known, accounts), got = gvAdd(f.kind, m, p.decimals), errors = [...r.errors];
            // a list of open items must add up to its own account in the opening balances
            const acct = GVM.subledgers[f.kind];
            if (acct && p.files.some((x) => x.kind === "opening_balances")) {
                const a = col("opening_balances", "account"), d = col("opening_balances", "debit"), c = col("opening_balances", "credit");
                const bal = a.reduce((s, x, i) => s + (x === acct ? (parseAmount(d[i] || "0", p.decimals) ?? 0) - (parseAmount(c[i] || "0", p.decimals) ?? 0) : 0), 0);
                const cols = ["quantity", "unit_cost"].map((x) => col(f.kind, x)), list = f.kind === "opening_stock" ? cols[0].reduce((s, q, i) => s + (parseAmount(q, 0) ?? 0) * (parseAmount(cols[1][i], p.decimals) ?? 0), 0) : got.sums["amount"] ?? 0;
                if (Math.abs(bal) !== list)
                    errors.push({ row: 0, column: "amount", issue: "not_the_account" });
            }
            return { kind: f.kind, errors, got, want: f.control, agrees: gvSame(got, f.control, gvSumCols(f.kind)) };
        });
    }
    run(p, real, by) {
        const doors = new Map(), ids = real ? p.ids : {}, lines = [], refused = [];
        for (const f of this.order(p)) {
            const a = this.areaOf(f.kind);
            if (!doors.has(a)) {
                const d = this.door(a, real, p);
                if (!d)
                    return null;
                doors.set(a, d);
            }
        }
        for (const f of this.order(p)) {
            const m = gvMapped(f), once = gvIs(GVM.once, f.kind), refCol = f.kind === "chart" ? "code" : "ref", had = (ids[f.kind] ??= {});
            const rows = m.rows.map((r) => Object.fromEntries(m.header.map((h, i) => [h, r[i]]))).filter((r) => !once || had[r[refCol]] === undefined);
            const res = doors.get(this.areaOf(f.kind)).load(f.kind, rows, (k, ref) => ids[k]?.[ref], by);
            Object.assign(had, res.ids);
            refused.push(...res.refused.map((x) => ({ kind: f.kind, ...x })));
        }
        for (const f of this.order(p)) {
            const got = doors.get(this.areaOf(f.kind)).totals(f.kind, Object.values(ids[f.kind] ?? {}));
            lines.push({ kind: f.kind, want: f.control, got, ok: gvSame(got, f.control, gvSumCols(f.kind)) });
        }
        return { n: p.rehearsals.length + 1, at: this.now(), by, print: this.print(p), lines, refused, ok: !refused.length && lines.every((l) => l.ok) };
    }
    /** Moves everything into an empty copy and counts back what arrived. The real records are not touched. */
    rehearse(plan, by) {
        const p = this.plan(plan);
        if (!p)
            return gvNo("gv_why_missing");
        if (!this.may(by, "prepare"))
            return gvNo("gv_why_role");
        if (p.state === "cut_over" || p.state === "live")
            return gvNo("gv_why_moved");
        if (!p.files.length)
            return gvNo("gv_why_rows");
        if (this.check(plan).some((c) => c.errors.length))
            return gvNo("gv_why_errors");
        const r = this.run(p, false, by);
        if (!r)
            return gvNo("gv_why_door");
        p.rehearsals.push(r);
        p.approvedBy = null;
        p.state = r.ok ? "rehearsed" : "draft";
        this.note(r.ok ? "rehearsed" : "rehearsal_differs", plan, by);
        return r.ok ? gvYes(String(r.n)) : gvNo("gv_why_differs");
    }
    approve(plan, by) {
        const p = this.plan(plan);
        if (!p)
            return gvNo("gv_why_missing");
        if (!this.may(by, "approve"))
            return gvNo("gv_why_role");
        const last = p.rehearsals[p.rehearsals.length - 1];
        if (p.state !== "rehearsed" || !last?.ok || last.print !== this.print(p))
            return gvNo("gv_why_rehearse");
        if (p.by === by || last.by === by || p.files.some((f) => f.by === by))
            return gvNo("gv_why_own");
        p.approvedBy = by;
        p.state = "approved";
        this.note("approved", plan, by);
        return gvYes();
    }
    /** The records join the real services, each once; then everything is counted back again. Pressing it twice changes nothing. */
    cutOver(plan, by) {
        const p = this.plan(plan);
        if (!p)
            return gvNo("gv_why_missing");
        if (!this.may(by, "prepare"))
            return gvNo("gv_why_role");
        if (p.state === "cut_over" || p.state === "live")
            return gvYes();
        const last = p.rehearsals[p.rehearsals.length - 1];
        if (p.state !== "approved" || last?.print !== this.print(p))
            return gvNo("gv_why_approve");
        const r = this.run(p, true, by);
        if (!r)
            return gvNo("gv_why_door");
        p.cut = r;
        p.state = "cut_over";
        this.note(r.ok ? "moved" : "moved_differs", plan, by);
        return r.ok ? gvYes() : gvNo("gv_why_differs");
    }
    // ---- both systems side by side ---------------------------------------------------------------------------------------------------
    /** One figure of the old system for a month beside the new one's own. Typed again it replaces the earlier one and its approval. */
    side(plan, o, by) {
        const p = this.plan(plan);
        if (!p)
            return gvNo("gv_why_missing");
        if (!this.may(by, "prepare"))
            return gvNo("gv_why_role");
        if (p.state !== "cut_over")
            return gvNo("gv_why_not_moved");
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(o.month) || o.month < p.day.slice(0, 7) || !gvIs(GVM.parallel.measures, o.measure) || !Number.isSafeInteger(o.old))
            return gvNo("gv_why_details");
        const now = this.door("acc", true, p)?.figure?.(o.month, o.measure) ?? null;
        p.sides = [...p.sides.filter((s) => s.month !== o.month || s.measure !== o.measure), { month: o.month, measure: o.measure, old: o.old, now, by, reason: (o.reason ?? "").trim(), okBy: null }];
        this.note("side", `${plan}:${o.month}:${o.measure}`, by);
        return gvYes();
    }
    /** A difference that has a reason is accepted by someone who did not type it. */
    acceptSide(plan, month, measure, by) {
        const s = this.plan(plan)?.sides.find((x) => x.month === month && x.measure === measure);
        if (!s)
            return gvNo("gv_why_missing");
        if (!this.may(by, "approve"))
            return gvNo("gv_why_role");
        if (s.by === by)
            return gvNo("gv_why_own");
        if (!s.reason)
            return gvNo("gv_why_reason");
        s.okBy = by;
        this.note("side_accepted", `${plan}:${month}:${measure}`, by);
        return gvYes();
    }
    sideOk = (s) => s.now !== null && (s.now === s.old || s.okBy !== null);
    parallelDone(plan) {
        const p = this.plan(plan);
        if (!p?.cut?.ok)
            return false;
        // the new system's figure is read again now: a late posting shows as a difference, never as an old agreement
        const d = this.door("acc", true, p), whole = [...new Set(p.sides.map((s) => s.month))].filter((m) => GVM.parallel.measures.every((x) => { const s = p.sides.find((y) => y.month === m && y.measure === x); return !!s && this.sideOk(s) && (d?.figure?.(m, x) ?? null) === s.now; }));
        return whole.length >= GVM.parallel.months;
    }
    // ---- country packs and changes in the law (LOC-001) ------------------------------------------------------------------------------
    country(c) { let x = this.countries.find((y) => y.country === c); if (!x) {
        x = { country: c, state: "off", areas: Object.fromEntries(Object.keys(GOLIVE.country.areas).map((a) => [a, null])), onBy: null };
        this.countries.push(x);
    } return x; }
    /** One area of a country's rules read and confirmed by the kind of person it needs, with the written reference. */
    review(c, area, ref, by) {
        const need = GOLIVE.country.areas[area];
        if (!need || !/^[A-Z]{2}$/.test(c))
            return gvNo("gv_why_details");
        if (this.role(by) !== need)
            return gvNo("gv_why_reviewer");
        if (!ref.trim())
            return gvNo("gv_why_reference");
        const x = this.country(c);
        x.areas[area] = { by, ref: ref.trim(), at: this.now() };
        if (x.state !== "on")
            x.state = Object.values(x.areas).every(Boolean) ? "reviewed" : "in_review";
        this.note("reviewed", `${c}:${area}`, by);
        return gvYes();
    }
    switchOn(c, by) {
        const x = this.country(c);
        if (!this.may(by, "approve"))
            return gvNo("gv_why_role");
        if (x.state === "on")
            return gvYes();
        if (x.state !== "reviewed")
            return gvNo("gv_why_review_first");
        if (Object.values(x.areas).some((a) => a?.by === by))
            return gvNo("gv_why_own");
        if (this.late(c).length)
            return gvNo("gv_why_law_late");
        x.state = "on";
        x.onBy = by;
        this.note("country_on", c, by);
        return gvYes();
    }
    addLaw(o, by) {
        if (!this.may(by, "prepare") && !gvIs(GOLIVE.roles.review_country, this.role(by)))
            return gvNo("gv_why_role");
        if (!o.title.trim() || !o.source.trim() || !gvDay(o.from) || !(o.area in GOLIVE.country.areas) || !/^[A-Z]{2}$/.test(o.country))
            return gvNo("gv_why_details");
        const id = `law-${this.laws.length + 1}`;
        this.laws.push({ id, ...o, title: o.title.trim(), source: o.source.trim(), state: "noted", assessedBy: null, note: "", doneBy: null });
        this.note("law_noted", id, by);
        return gvYes(id);
    }
    /** The area's own reviewer says what the change means: something to do, or nothing. */
    assessLaw(id, needed, note, by) {
        const l = this.laws.find((x) => x.id === id);
        if (!l || l.state === "done")
            return gvNo("gv_why_missing");
        if (this.role(by) !== GOLIVE.country.areas[l.area])
            return gvNo("gv_why_reviewer");
        if (!note.trim())
            return gvNo("gv_why_reason");
        l.state = needed ? "assessed" : "not_needed";
        l.assessedBy = by;
        l.note = note.trim();
        this.note("law_assessed", id, by);
        return gvYes();
    }
    doneLaw(id, by) {
        const l = this.laws.find((x) => x.id === id);
        if (!l || l.state !== "assessed")
            return gvNo("gv_why_assess");
        if (!this.may(by, "approve"))
            return gvNo("gv_why_role");
        if (l.assessedBy === by)
            return gvNo("gv_why_own");
        l.state = "done";
        l.doneBy = by;
        this.note("law_done", id, by);
        return gvYes();
    }
    today = () => new Date(this.now() * 60_000).toISOString().slice(0, 10);
    /** Changes already in force that nobody has finished: they stop a switch-on and a go-live. */
    late(c) { const t = this.today(); return this.laws.filter((l) => l.country === c && l.from <= t && (l.state === "noted" || l.state === "assessed")); }
    soon(c) { const t = this.today(), end = new Date(this.now() * 60_000 + GOLIVE.country.warn_days * 864e5).toISOString().slice(0, 10); return this.laws.filter((l) => l.country === c && l.from > t && l.from <= end && l.state !== "done" && l.state !== "not_needed"); }
    // ---- going live ---------------------------------------------------------------------------------------------------------------------
    /** What must be true first: this engine's own checks, and those of the services handed in (access, settings, restore). */
    gates(plan, more = []) {
        const p = this.plan(plan);
        if (!p)
            return [];
        return [{ id: "moved", ok: p.cut?.ok === true }, { id: "parallel", ok: this.parallelDone(plan) }, { id: "country", ok: this.country(p.country).state === "on" && !this.late(p.country).length }, ...more.map((g) => ({ id: g.id, ok: g.done() }))];
    }
    goLive(plan, by, more = []) {
        const p = this.plan(plan);
        if (!p)
            return gvNo("gv_why_missing");
        if (!this.may(by, "approve"))
            return gvNo("gv_why_role");
        if (p.state === "live")
            return gvYes();
        if (this.gates(plan, more).some((g) => !g.ok))
            return gvNo("gv_why_gates");
        if (p.by === by)
            return gvNo("gv_why_own");
        p.state = "live";
        p.liveBy = by;
        this.note("live", plan, by);
        return gvYes();
    }
}
export class LiveRestore {
    parts;
    now;
    copies = [];
    drills = [];
    log = new ChainLog();
    seq = 0;
    constructor(parts, now) {
        this.parts = parts;
        this.now = now;
    }
    /** Keeps a copy of whatever changed since the last one. */
    keep() {
        let n = 0;
        const at = this.now();
        for (const p of this.parts) {
            const text = p.copy(), print = chPrint(text), last = [...this.copies].reverse().find((c) => c.part === p.id);
            if (last?.print === print) {
                last.upTo = at;
                continue;
            }
            this.copies.push({ at, upTo: at, part: p.id, text, print });
            n++;
        }
        return n;
    }
    /** A drill: the newest whole copy from before the failure is put back into an empty place and compared, record by record, with what
     *  was there when it failed. A copy whose fingerprint no longer agrees is never used. */
    start(failedAt, runBy) {
        const lines = this.parts.map((p) => {
            const was = p.inside(p.copy()), c = [...this.copies].reverse().find((x) => x.part === p.id && x.at <= failedAt && chPrint(x.text) === x.print), got = c ? p.inside(c.text) : [];
            const seen = new Map();
            for (const g of got)
                seen.set(g.id, (seen.get(g.id) ?? 0) + 1);
            return { part: p.id, copyAt: c ? Math.min(c.upTo, failedAt) : null, before: was.length, after: got.length, lost: was.filter((w) => !seen.has(w.id)).map((w) => w.id), doubled: [...seen].filter(([, n]) => n > 1).map(([id]) => id), changed: got.filter((g) => { const w = was.find((x) => x.id === g.id); return !w || w.print !== g.print; }).map((g) => g.id) };
        });
        const at = this.now(), id = `rs-${++this.seq}`, oldest = Math.min(...lines.map((l) => l.copyAt ?? -Infinity));
        this.drills.push({ id, at, failedAt, startedAt: at, endedAt: null, runBy, witness: null, witnessedAt: null, lines, point: Number.isFinite(oldest) ? failedAt - oldest : -1, time: -1, ok: false, print: "" });
        this.log.add("drill_started", id, runBy, at);
        return id;
    }
    end(id) {
        const d = this.drills.find((x) => x.id === id);
        if (!d || d.endedAt !== null)
            return gvNo("gv_why_missing");
        d.endedAt = this.now();
        d.time = d.endedAt - d.failedAt;
        // the point is how far back a lost record could be; with nothing lost the copy held everything there was
        d.ok = d.point >= 0 && d.time <= GOLIVE.restore.time_minutes && d.lines.every((l) => !l.lost.length && !l.doubled.length && !l.changed.length && l.copyAt !== null) && d.point <= GOLIVE.restore.point_minutes;
        d.print = chPrint([d.id, d.failedAt, d.startedAt, d.endedAt, d.lines]);
        this.log.add(d.ok ? "drill_passed" : "drill_failed", id, d.runBy, d.endedAt);
        return gvYes();
    }
    /** A person who did not run it says they saw it. */
    witness(id, by) {
        const d = this.drills.find((x) => x.id === id);
        if (!d || d.endedAt === null)
            return gvNo("gv_why_missing");
        if (by === d.runBy)
            return gvNo("gv_why_own");
        d.witness = by;
        d.witnessedAt = this.now();
        this.log.add("drill_witnessed", id, by, d.witnessedAt);
        return gvYes();
    }
    /** Proven: a passed and witnessed drill within the last three months. */
    proven = () => this.drills.some((d) => d.ok && d.witness !== null && this.now() - d.at <= GOLIVE.restore.every_days * 1440);
}
