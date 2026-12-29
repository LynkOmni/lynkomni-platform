/** LynkAcc's close and control (enterprise step 2b; catalog/gl.v1.json periods, close_calendar, recurring, allocation, schedules,
 *  splitting, intercompany, suspense, approval_matrix, documents). One legal entity's months and their close, its templates and
 *  recurring journals, spread schedules, approval rules with delegation and escalation, and its document store. LiveBooks
 *  (ts/src/acclive.ts) holds one GlControl as books.ctl and asks it before every posting and every approval. Whole numbers only. */
import { GL } from "./gl.generated.js";
import { sha256, shaHex } from "./sha256.js";
export const GL_TASKS = GL.close_calendar.default_tasks;
export const GL_EVERY = GL.recurring.every;
export const GL_SCHEDULE_KINDS = GL.schedules.kinds;
export const GL_SEGMENTS = GL.splitting.segment_dimensions;
export const GL_RISKS = GL.approval_matrix.risks;
const CLEARING = GL.splitting.clearing_account;
const MAX_RUN = GL.recurring.max_per_run;
const ctlNo = (why) => ({ ok: false, why, id: null });
const ctlYes = (id) => ({ ok: true, why: null, id });
export const monthOf = (day) => day.slice(0, 7);
export const addMonth = (m, n) => { const [y, mo] = m.split("-").map(Number), t = y * 12 + (mo - 1) + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; };
const lastDay = (m) => { const [y, mo] = m.split("-").map(Number); return new Date(Date.UTC(y, mo, 0)).getUTCDate(); };
export const dayIn = (m, d) => `${m}-${String(Math.min(Math.max(1, d), lastDay(m))).padStart(2, "0")}`;
export const glAddDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
/** Shares an amount exactly by whole basis points that add up to 10000: the remainder goes to the last share. */
export function shareOut(amount, bps) {
    if (!Number.isInteger(amount) || bps.some((b) => !Number.isInteger(b) || b < 0) || bps.reduce((s, b) => s + b, 0) !== 10000)
        return null;
    const out = bps.map((b) => Math.floor((amount * b) / 10000));
    out[out.length - 1] += amount - out.reduce((s, x) => s + x, 0);
    return out;
}
/** Basis points from quantities (a statistical driver such as head count), adding up to exactly 10000. */
export function driverShares(qty) {
    const total = qty.reduce((s, q) => s + q, 0);
    if (!qty.length || total <= 0 || qty.some((q) => !Number.isInteger(q) || q < 0))
        return null;
    const out = qty.map((q) => Math.floor((q * 10000) / total));
    out[out.length - 1] += 10000 - out.reduce((s, x) => s + x, 0);
    return out;
}
/** A schedule's amount for each month, exactly; the remainder is in the last month. */
export function spread(total, months) {
    if (!Number.isInteger(total) || total <= 0 || !Number.isInteger(months) || months < 1 || months > 600)
        return null;
    const each = Math.floor(total / months);
    return Array.from({ length: months }, (_, i) => (i === months - 1 ? total - each * (months - 1) : each));
}
/** Document splitting: each segment of a journal must balance; any difference gets a clearing line in that segment. */
export function splitLines(lines, dims, by) {
    const net = new Map();
    lines.forEach(([, d, c], i) => { const seg = dims[i]?.[by] ?? ""; net.set(seg, (net.get(seg) ?? 0) + d - c); });
    const outL = lines.map((l) => [...l]), outD = lines.map((_, i) => ({ ...(dims[i] ?? {}) }));
    for (const [seg, n] of net)
        if (n !== 0 && seg) {
            outL.push([CLEARING, n < 0 ? -n : 0, n > 0 ? n : 0]);
            outD.push({ [by]: seg });
        }
    // a journal that balances overall leaves the clearing lines of all segments at nothing between them
    return { lines: outL, dims: outD };
}
/** The dates a recurrence is due up to a day, after what it has already made. */
export function dueDates(r, upTo) {
    const step = r.every === "quarter" ? 3 : r.every === "year" ? 12 : 1, out = [];
    for (let m = monthOf(r.from), i = 0; i < 1200; m = addMonth(m, step), i++) {
        const d = dayIn(m, r.day);
        if (d > upTo || (r.until && d > r.until))
            break;
        if (d >= r.from && !r.made.includes(d))
            out.push(d);
    }
    return out;
}
export class GlControl {
    periods = [];
    reopens = [];
    tasks = [];
    templates = [];
    recurrences = [];
    schedules = [];
    rules = [];
    delegations = [];
    docs = [];
    splitBy = null;
    seq = 0;
    now = () => new Date().toISOString().slice(0, 16).replace("T", " ");
    id = (p) => `${p}${++this.seq}`;
    // ---- months (GL-007, GL-012) -------------------------------------------------------------------------------------------------
    stateOf = (month) => this.periods.find((p) => p.month === month)?.state ?? "open";
    stateOn = (day) => this.stateOf(monthOf(day));
    /** The first day of the first open month after a day's month. */
    firstOpenAfter(day) { let m = addMonth(monthOf(day), 1); for (let i = 0; i < 600 && this.stateOf(m) !== "open"; i++)
        m = addMonth(m, 1); return `${m}-01`; }
    /** Where a posting lands (never refused): its own day, or the first open day with the month it belongs to. */
    landing(day, approved) {
        const st = this.stateOn(day);
        if (st === "open" || (st === "soft_closed" && approved))
            return { day, movedFrom: null, priorPeriod: null };
        const to = this.firstOpenAfter(day);
        return { day: to, movedFrom: day, priorPeriod: st === "hard_closed" && approved ? monthOf(day) : null };
    }
    /** Soft or hard closes a month. A hard close needs every close task done, an empty suspense account and agreeing control accounts. */
    close(month, to, by, checks) {
        if (!/^\d{4}-\d{2}$/.test(month))
            return ctlNo("acl_why_date");
        const from = this.stateOf(month), moves = GL.periods.moves[from] ?? [];
        if (!moves.includes(to))
            return ctlNo("acl_why_state");
        if (to === "hard_closed") {
            if (this.calendar(month).some((t) => !t.done))
                return ctlNo("gl_why_tasks_open");
            if (checks.suspense !== 0)
                return ctlNo("gl_why_suspense");
            if (!checks.controlsAgree)
                return ctlNo("gl_why_controls");
        }
        this.setState(month, to, by);
        return ctlYes(month);
    }
    setState(month, state, by) { const p = this.periods.find((x) => x.month === month); if (p)
        Object.assign(p, { state, by, at: this.now() });
    else
        this.periods.push({ month, state, by, at: this.now() }); }
    askReopen(month, reason, by) {
        if (this.stateOf(month) === "open")
            return ctlNo("acl_why_state");
        if (!reason.trim())
            return ctlNo("gl_why_reason");
        if (this.reopens.some((r) => r.month === month))
            return ctlNo("gl_why_twice");
        const id = this.id("r");
        this.reopens.push({ id, month, reason: reason.trim(), by, at: this.now() });
        return ctlYes(id);
    }
    approveReopen(id, who) {
        const r = this.reopens.find((x) => x.id === id);
        if (!r)
            return ctlNo("acl_why_state");
        if (r.by === who)
            return ctlNo("acl_why_own");
        this.setState(r.month, "open", who);
        this.reopens = this.reopens.filter((x) => x.id !== id);
        return ctlYes(r.month);
    }
    // ---- the close calendar ------------------------------------------------------------------------------------------------------
    /** A month's close tasks (made from the register's list the first time), each due a working day after the month ends. */
    calendar(month) {
        if (!this.tasks.some((t) => t.month === month)) {
            const next = `${addMonth(month, 1)}-01`;
            for (const t of GL_TASKS)
                this.tasks.push({ month, id: t.id, owner: "", due: workDay(next, t.day), done: false, by: "", at: "" });
        }
        return this.tasks.filter((t) => t.month === month);
    }
    setOwner(month, task, owner) { const t = this.calendar(month).find((x) => x.id === task); if (!t)
        return ctlNo("acl_why_state"); t.owner = owner; return ctlYes(task); }
    markDone(month, task, by) {
        const t = this.calendar(month).find((x) => x.id === task);
        if (!t || t.done)
            return ctlNo("acl_why_state");
        if (t.owner && t.owner !== by)
            return ctlNo("gl_why_not_owner");
        Object.assign(t, { done: true, by, at: this.now() });
        return ctlYes(task);
    }
    // ---- templates and recurring journals (GL-011, AUT-001) --------------------------------------------------------------------
    saveTemplate(name, lines, by) {
        if (!name.trim() || lines.length < 2)
            return ctlNo("gl_why_template");
        const t = this.templates.find((x) => x.name.toLowerCase() === name.trim().toLowerCase());
        if (t) {
            t.version++;
            t.lines = lines.map((l) => [...l]);
            t.history.push({ version: t.version, lines: t.lines, by, at: this.now() });
            return ctlYes(t.id);
        }
        const id = this.id("t"), copy = lines.map((l) => [...l]);
        this.templates.push({ id, name: name.trim(), version: 1, lines: copy, owner: by, history: [{ version: 1, lines: copy, by, at: this.now() }] });
        return ctlYes(id);
    }
    addRecurrence(o) {
        if (!this.templates.some((t) => t.id === o.template))
            return ctlNo("gl_why_template");
        if (!GL_EVERY.includes(o.every) || !Number.isInteger(o.day) || o.day < 1 || o.day > 31 || !/^\d{4}-\d{2}-\d{2}$/.test(o.from))
            return ctlNo("gl_why_recurrence");
        const id = this.id("c");
        this.recurrences.push({ id, template: o.template, every: o.every, day: o.day, from: o.from, until: o.until ?? null, owner: o.owner, on: true, made: [] });
        return ctlYes(id);
    }
    /** What a run up to a day would make: each due date of each recurrence that is on, never more than the cap. */
    plan(upTo) {
        const out = [];
        for (const r of this.recurrences.filter((x) => x.on)) {
            const t = this.templates.find((x) => x.id === r.template);
            if (t)
                for (const d of dueDates(r, upTo))
                    if (out.length < MAX_RUN)
                        out.push({ rec: r, template: t, day: d });
        }
        return out;
    }
    addSchedule(o) {
        if (!GL_SCHEDULE_KINDS.includes(o.kind) || !spread(o.total, o.months) || !/^\d{4}-\d{2}$/.test(o.start) || o.day < 1 || o.day > 31)
            return ctlNo("gl_why_schedule");
        const id = this.id("s");
        this.schedules.push({ ...o, id, made: [] });
        return ctlYes(id);
    }
    /** A schedule's lines for one month: a prepayment moves cost out of the prepaid account, an accrual builds what is owed, deferred income releases income. */
    scheduleLines(s, amount) {
        return s.kind === "deferred_income" ? [[s.balance, amount, 0], [s.result, 0, amount]] : s.kind === "accrual" ? [[s.result, amount, 0], [s.balance, 0, amount]] : [[s.result, amount, 0], [s.balance, 0, amount]];
    }
    // ---- approval rules, delegation and escalation (SOD-001) ------------------------------------------------------------------
    addRule(o) {
        if (!o.kind.trim() || !Number.isInteger(o.from) || o.from < 0 || (o.to !== null && (!Number.isInteger(o.to) || o.to < o.from)) || !GL_RISKS.includes(o.risk) || !o.roles.length)
            return ctlNo("gl_why_rule");
        const id = this.id("a");
        this.rules.push({ id, kind: o.kind.trim(), from: o.from, to: o.to, risk: o.risk, roles: [...o.roles] });
        return ctlYes(id);
    }
    /** The roles that approve, in order, for a kind, amount and risk: the most specific rule wins, none means the books' own rule. */
    steps(kind, amount, risk = "normal") {
        const fits = this.rules.filter((r) => (r.kind === kind || r.kind === "*") && amount >= r.from && (r.to === null || amount <= r.to) && (r.risk === risk || r.risk === "normal"));
        fits.sort((a, b) => (a.kind === "*" ? 1 : 0) - (b.kind === "*" ? 1 : 0) || (b.risk === risk ? 1 : 0) - (a.risk === risk ? 1 : 0));
        return fits[0]?.roles ?? [];
    }
    delegate(o) {
        if (!o.from || !o.to || o.from === o.to || !/^\d{4}-\d{2}-\d{2}$/.test(o.start) || !/^\d{4}-\d{2}-\d{2}$/.test(o.end) || o.end < o.start)
            return ctlNo("gl_why_delegation");
        this.delegations.push({ ...o });
        return ctlYes(`${o.from}:${o.to}`);
    }
    /** The roles a person acts in on a day: their own, plus those delegated to them while the delegation lasts. */
    rolesOf(person, own, day, roleOf) {
        return [own, ...this.delegations.filter((d) => d.to === person && d.start <= day && day <= d.end).map((d) => roleOf(d.from))];
    }
    // ---- documents (DOC-001) ---------------------------------------------------------------------------------------------------
    store(record, file, o) {
        const name = file.name.trim();
        if (!record || !name || !file.bytes.length)
            return ctlNo("gl_why_document");
        const v = this.docs.filter((d) => d.record === record && d.name === name).length + 1, id = this.id("f");
        this.docs.push({ id, record, name, version: v, hash: shaHex(sha256(file.bytes)), size: file.bytes.length, type: file.type || "application/octet-stream", roles: [...o.roles], keepUntil: o.keepUntil, by: o.by, at: this.now(), deleted: false });
        return ctlYes(id);
    }
    mayOpen = (id, role) => { const d = this.docs.find((x) => x.id === id); return !!d && !d.deleted && (d.roles.length === 0 || d.roles.includes(role) || role === "owner"); };
    /** A document is never deleted before its keep-until day, nor while its record exists. */
    remove(id, today, recordExists) {
        const d = this.docs.find((x) => x.id === id);
        if (!d || d.deleted)
            return ctlNo("acl_why_state");
        if (recordExists)
            return ctlNo("gl_why_in_use");
        if (today < d.keepUntil)
            return ctlNo("gl_why_keep_until");
        d.deleted = true;
        return ctlYes(id);
    }
    toJSON() { const { periods, reopens, tasks, templates, recurrences, schedules, rules, delegations, docs, splitBy, seq } = this; return { periods, reopens, tasks, templates, recurrences, schedules, rules, delegations, docs, splitBy, seq }; }
    load(d) { const self = this; for (const k of ["periods", "reopens", "tasks", "templates", "recurrences", "schedules", "rules", "delegations", "docs", "splitBy", "seq"])
        if (d[k] !== undefined)
            self[k] = d[k]; }
}
/** The n-th working day (Monday to Friday) from a day, counting that day if it is one. */
export function workDay(from, n) {
    let d = from, seen = 0;
    for (let i = 0; i < 60; i++, d = glAddDays(d, 1)) {
        const w = new Date(`${d}T00:00:00Z`).getUTCDay();
        if (w !== 0 && w !== 6 && ++seen === n)
            return d;
    }
    return d;
}
