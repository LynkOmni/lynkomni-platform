/** LynkRecover on a device (blueprint 67.9, section 14): the port of core/recovery.py and services/recovery.py, proved step by step by
 *  contract/vectors/recovery.v1.json (`python3 tools/recovery_vectors.py` after a change). It shows and plans; the payment provider's
 *  answer, written by the cloud alone, is the only thing that pays or fails. Times are seconds, days ISO dates in the shop's own zone. */
import { RECOVERY } from "./recovery.generated.js";
const RC_H = 3600, RC_D = 86400, RC_F = 10_000;
const rcWhole = (x) => typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
const RC_WHY = RECOVERY.reasons;
const rcWhy = (r) => (r !== "note" && RC_WHY[r]) || RC_WHY["unknown"];
const rcAt = (t, off = 0) => new Date((t + off * 60) * 1000);
export const rcDay = (t, off = 0) => rcAt(t, off).toISOString().slice(0, 10);
export const rcDoes = (reason) => rcWhy(reason).does;
export function rcPolicyProblem(p) {
    const [a, b] = RECOVERY.limits.window_days, g = RECOVERY.limits.grace_days, d = p.messages_on_days ?? [];
    if (!rcWhole(p.window_days) || p.window_days < a || p.window_days > b)
        return "window";
    if (!rcWhole(p.grace_days) || p.grace_days < g[0] || p.grace_days > Math.min(g[1], p.window_days))
        return "grace";
    if (!RECOVERY.policy.at_end.includes(p.at_end ?? ""))
        return "at_end";
    if (d.length > RECOVERY.limits.most_messages || d.some((x) => !rcWhole(x) || x > p.window_days) || d.some((x, i) => i > 0 && x - d[i - 1] < 2))
        return "messages";
    return rcWhole(p.least ?? 0) ? null : "least";
}
export function rcPolicyFor(ps, amount, kind) {
    let best = null;
    for (const p of ps)
        if (amount >= (p.least ?? 0) && (!p.kinds?.length || p.kinds.includes(kind)) && (!best || (p.least ?? 0) > (best.least ?? 0) || ((p.least ?? 0) === (best.least ?? 0) && !!p.kinds?.length && !best.kinds?.length)))
            best = p;
    return best ?? RECOVERY.policy.default;
}
const rcTally = (h, key, off) => { const by = new Map(); let n = 0, won = 0; for (const [t, ok] of h) {
    const k = key(rcAt(t, off)), c = by.get(k) ?? [0, 0];
    c[0] += 1;
    if (ok) {
        c[1] += 1;
        won += 1;
    }
    n += 1;
    by.set(k, c);
} return [by, n, won]; };
export function rcBestHour(h, off = 0, lastOk = null) {
    const q = RECOVERY.timing, usual = Math.min(Math.max(lastOk !== null ? rcAt(lastOk, off).getUTCHours() : 10, q.hour_from), q.hour_to), [by, n, won] = rcTally(h, (d) => d.getUTCHours(), off);
    if (n < q.min_history)
        return usual;
    let top = null;
    for (const [hr, [a, b]] of by) {
        if (hr < q.hour_from || hr > q.hour_to || a * 5 < q.min_history)
            continue;
        const x = [Math.floor((b * RC_F) / a), a, -hr];
        if (!top || x[0] > top[0] || (x[0] === top[0] && (x[1] > top[1] || (x[1] === top[1] && x[2] > top[2]))))
            top = x;
    }
    return top && top[0] >= Math.floor((won * RC_F) / n) + q.smallest_edge_bp ? -top[2] : usual;
}
export function rcBestDays(h, off = 0) { const q = RECOVERY.timing, [by, n, won] = rcTally(h, (d) => d.getUTCDate(), off); return n < q.min_history ? [] : [...by].filter(([, [a, b]]) => a * 5 >= q.min_history && Math.floor((b * RC_F) / a) >= Math.floor((won * RC_F) / n) + q.smallest_edge_bp).map(([d]) => d).sort((a, b) => a - b); }
export function rcNextTry(reason, tries, last, opened, windowDays, hour, days = [], off = 0, network = 0) {
    const r = rcWhy(reason), end = opened + windowDays * RC_D;
    if (r.does !== "wait" || tries >= RECOVERY.limits.tries_a_way)
        return null;
    if (r.hours) {
        const t = last + r.hours[Math.min(network, r.hours.length - 1)] * RC_H;
        return t <= end ? t : null;
    }
    const steps = r.days;
    if (tries > steps.length)
        return null;
    const day0 = Math.floor((last + off * 60) / RC_D);
    let d = day0 + steps.at(tries - 1);
    if (reason === "insufficient_funds" && days.length)
        for (let i = -1; i < 8; i++)
            if (d + i > day0 && days.includes(new Date((d + i) * RC_D * 1000).getUTCDate())) {
                d += i;
                break;
            }
    const t = Math.max(d * RC_D + hour * RC_H - off * 60, last + RECOVERY.limits.gap_hours * RC_H);
    return t <= end ? t : null;
}
export const rcWayOpen = (w, amount, now, asked) => w.agreed && !w.closed && !(w.ends && now >= w.ends) && !(w.cap !== null && amount > w.cap) && asked.filter((t) => now - t < RECOVERY.limits.tries_days * RC_D).length < RECOVERY.limits.tries_a_way;
export function rcOutage(tries, now) { const q = RECOVERY.outage, last = tries.filter(([t]) => now - t >= 0 && now - t < q.minutes * 60); return last.length >= q.min_tries && last.filter(([, w]) => w === "network").length * RC_F >= last.length * q.failed_bp; }
export function rcParts(amount, n, first, gap) { const q = RECOVERY.choices; if (!q.parts.includes(n) || !q.parts_gap_days.includes(gap) || !rcWhole(amount) || amount < n)
    return null; const base = Math.floor(amount / n), left = amount % n, d = Date.parse(`${first}T00:00:00Z`) / 1000; return Array.from({ length: n }, (_, i) => ({ day: rcDay(d + i * gap * RC_D), amount: base + (i < left ? 1 : 0) })); }
export function rcMoveDay(due, day) { if (!rcWhole(day) || day < 1 || day > 31)
    return null; const [y, m] = due.split("-").map(Number); for (let k = 0; k < 2; k++) {
    const last = new Date(Date.UTC(y, m + k, 0)).getUTCDate(), d = new Date(Date.UTC(y, m - 1 + k, Math.min(day, last))).toISOString().slice(0, 10);
    if (d >= due)
        return d;
} return null; }
export function rcFigures(cases) {
    const out = {}, sum = (xs) => xs.reduce((n, c) => n + c.amount, 0);
    for (const cur of [...new Set(cases.map((c) => c.currency))].sort()) {
        const xs = cases.filter((c) => c.currency === cur), won = xs.filter((c) => c.state === "won"), over = xs.filter((c) => ["won", "lost", "stopped"].includes(c.state));
        if (new Set(xs.map((c) => c.customer)).size < RECOVERY.proof.smallest_group) {
            out[cur] = null;
            continue;
        }
        const fa = sum(over), wa = sum(won), by = {}, reasons = {};
        for (const c of won)
            by[c.wonBy] = (by[c.wonBy] ?? 0) + 1;
        for (const c of xs) {
            const r = (reasons[c.first] ??= [0, 0]);
            r[0] += 1;
            if (c.state === "won")
                r[1] += 1;
        }
        out[cur] = { failed: xs.length, failed_amount: sum(xs), won: won.length, won_amount: wa, open: xs.length - over.length, rate_bp: over.length ? Math.floor((won.length * RC_F) / over.length) : 0, amount_rate_bp: fa ? Number((BigInt(wa) * BigInt(RC_F)) / BigInt(fa)) : 0, by, reasons, days: won.length ? Math.floor(won.reduce((n, c) => n + c.days, 0) / won.length) : 0 };
    }
    return out;
}
const RC_OPEN = ["trying", "waiting_customer", "held"], RC_LEADS = ["owner", "manager"];
/** One business's failed payments. */
export class LiveRecovery {
    policies = [];
    offset = 0;
    ways = new Map();
    cases = new Map();
    requests = new Map();
    tries = new Map();
    faults = [];
    byRef = new Map();
    askedAt = new Map();
    hist = [];
    lack = [];
    held = new Map();
    n = 0;
    id = (p) => `${p}${String(++this.n).padStart(4, "0")}`;
    open(customer) { return [...this.cases.values()].filter((c) => RC_OPEN.includes(c.state) && (customer === undefined || c.customer === customer)); }
    setPolicy(role, ps, offset = this.offset) { if (!RC_LEADS.includes(role))
        return "role"; const bad = ps.map(rcPolicyProblem).find(Boolean); if (bad || ps.length > RECOVERY.limits.most_policies)
        return bad ?? "most"; this.policies = ps.map((p) => ({ ...p })); this.offset = offset; return null; }
    agree(customer, id, provider, x = {}) { const w = { id, provider, kind: x.kind ?? "card", cap: x.cap ?? null, ends: x.ends ?? null, agreed: true, closed: false }; this.ways.set(customer, [...(this.ways.get(customer) ?? []).filter((r) => r.id !== id), w]); return w; }
    takeBack(customer, way, now) { for (const r of this.ways.get(customer) ?? [])
        if (r.id === way)
            r.agreed = false; for (const c of this.open(customer))
        this.planNext(c, now); }
    wayUpdated(customer, way, ends, now) { for (const r of this.ways.get(customer) ?? [])
        if (r.id === way) {
            r.ends = ends;
            r.closed = false;
        } for (const c of this.open(customer))
        if (c.way === way && ["expired", "way_closed"].includes(c.reason)) {
            c.next = now;
            c.fresh = true;
            c.state = "trying";
        } }
    heard(c, way, provider, reason, t) { if (way !== null) {
        const k = `${c.customer}|${way}`;
        this.askedAt.set(k, [...(this.askedAt.get(k) ?? []), t]);
    } this.hist.push([t, reason === null]); if (provider)
        this.tries.set(provider, [...(this.tries.get(provider) ?? []), [t, reason]]); }
    may = (c, r, t) => rcWayOpen(r, c.amount, t, this.askedAt.get(`${c.customer}|${r.id}`) ?? []);
    failed(customer, ref, amount, currency, reason, now, x = {}) {
        const had = this.byRef.get(ref);
        if (had)
            return had;
        const id = this.id("R"), kind = x.kind ?? "renewal", way = x.way ?? null;
        this.byRef.set(ref, id);
        const c = { id, customer, ref, amount, currency, kind, reason, first: reason, way, firstWay: way, opened: now, last: now, tries: way === null ? {} : { [way]: 1 }, network: {}, policy: rcPolicyFor(this.policies, amount, kind), state: "trying", next: null, asked: null, lastOk: x.lastOk ?? null, told: new Set(), lastTold: null, wonBy: null, wonWay: null, days: 0, fresh: false, plan: null, pause: 0, pausedUntil: null };
        this.cases.set(id, c);
        this.heard(c, way, x.provider ?? null, reason, now);
        this.planNext(c, now);
        return id;
    }
    planNext(c, t) {
        const does = rcDoes(c.reason), rows = this.ways.get(c.customer) ?? [], mine = rows.find((r) => r.id === c.way);
        if (does === "stop") {
            c.next = null;
            c.state = "stopped";
            return;
        }
        if (does === "wait" && mine && this.may(c, mine, t)) {
            c.next = rcNextTry(c.reason, c.tries[c.way] ?? 1, c.last, c.opened, c.policy.window_days + c.pause, rcBestHour(this.hist, this.offset, c.lastOk), rcBestDays(this.lack, this.offset), this.offset, c.network[c.way] ?? 0);
            if (c.next !== null) {
                c.state = "trying";
                return;
            }
        }
        const other = rows.find((r) => r.id !== c.way && !(r.id in c.tries) && this.may(c, r, t));
        if (other && does !== "ask") {
            c.way = other.id;
            c.next = t;
            c.state = "trying";
            c.network[other.id] = 0;
            return;
        }
        c.next = null;
        c.state = "waiting_customer";
    }
    due(now) {
        const out = [];
        for (const c of this.open()) {
            if (c.state === "held" && now >= c.next)
                c.state = "trying";
            if (c.state !== "trying" || c.asked || c.next === null || c.next > now)
                continue;
            const row = (this.ways.get(c.customer) ?? []).find((r) => r.id === c.way);
            if (!row || !this.may(c, row, now)) {
                this.planNext(c, now);
                continue;
            }
            if (rcOutage(this.tries.get(row.provider) ?? [], now)) {
                c.next = now + RECOVERY.outage.hold_minutes * 60;
                c.state = "held";
                if (now - (this.held.get(row.provider) ?? -RC_D) >= RC_D) {
                    this.held.set(row.provider, now);
                    this.faults.push({ provider: row.provider, at: now });
                }
                continue;
            }
            const a = { id: this.id("Q"), case: c.id, way: row.id, provider: row.provider, state: "asked", at: now };
            c.asked = a.id;
            this.requests.set(a.id, a);
            out.push(a);
        }
        return out;
    }
    answer(request, ok, reason, now) {
        const r = this.requests.get(request), c = this.cases.get(r.case);
        if (r.state !== "asked")
            return r.state;
        const why = ok ? null : reason ?? "unknown", over = !RC_OPEN.includes(c.state);
        r.state = ok ? "confirmed" : "failed";
        c.asked = null;
        c.last = now;
        this.heard(c, r.way, r.provider, why, now);
        if (c.reason === "insufficient_funds")
            this.lack.push([now, ok]);
        if (over)
            return (r.state = ok ? "refund_due" : "failed");
        if (ok) {
            this.won(c, c.fresh ? "new_way" : r.way !== c.firstWay ? "other_way" : "try_again", now);
            return "confirmed";
        }
        const fault = why === "network";
        c.reason = why;
        c.fresh = false;
        c.tries[r.way] = (c.tries[r.way] ?? 0) + (fault ? 0 : 1);
        c.network[r.way] = fault ? (c.network[r.way] ?? 0) + 1 : 0;
        this.planNext(c, now);
        return "failed";
    }
    won(c, by, t) { c.wonBy = by; c.wonWay = c.way; c.days = Math.floor((t - c.opened) / RC_D); c.next = null; c.state = "won"; }
    paidElsewhere(ref, now) { const c = this.cases.get(this.byRef.get(ref) ?? ""); if (!c || c.state === "won" || c.state === "stopped")
        return false; this.won(c, "customer", now); return true; }
    choose(id, customer, what, now, x = {}) {
        const c = this.cases.get(id);
        if (!c || c.customer !== customer)
            return "own";
        if (!RC_OPEN.includes(c.state))
            return "over";
        if (what === "new_way") {
            c.way = x.way;
            c.next = now;
            c.fresh = true;
            c.tries[x.way] ??= 0;
            c.state = "trying";
        }
        else if (what === "parts") {
            const p = rcParts(c.amount, x.n ?? 0, rcDay(now, this.offset), x.gap ?? 0);
            if (!p)
                return "parts";
            c.plan = p;
            c.next = null;
            c.state = "waiting_customer";
        }
        else if (what === "day") {
            const d = rcMoveDay(rcDay(now, this.offset), x.day ?? 0);
            if (!d)
                return "day";
            const at = Date.parse(`${d}T00:00:00Z`) / 1000 + rcBestHour([], 0, c.lastOk) * RC_H - this.offset * 60;
            if (at > c.opened + (c.policy.window_days + c.pause) * RC_D)
                return "too_late";
            c.next = Math.max(at, now);
            c.state = "trying";
        }
        else if (what === "pause") {
            if (c.kind !== "renewal" || c.pause || !RECOVERY.choices.pause_days.includes(x.days ?? 0))
                return "pause";
            c.pause = x.days;
            c.pausedUntil = now + x.days * RC_D;
            const asks = c.way === null || rcDoes(c.reason) !== "wait";
            c.next = asks ? null : c.pausedUntil;
            c.state = asks ? "waiting_customer" : "trying";
        }
        else {
            c.next = null;
            c.state = "stopped";
        }
        return null;
    }
    tick(now) {
        const out = [];
        for (const c of this.open()) {
            if (now > c.opened + (c.policy.window_days + c.pause) * RC_D && !c.asked) {
                c.end = c.policy.at_end;
                c.state = "lost";
                out.push({ case: c.id, message: "payment_ended" });
                continue;
            }
            if (c.pausedUntil !== null && now < c.pausedUntil)
                continue;
            const days = c.policy.messages_on_days.filter((d) => now >= c.opened + (d + c.pause) * RC_D && !c.told.has(d));
            if (!days.length || c.asked || (c.lastTold !== null && now - c.lastTold < RECOVERY.limits.message_gap_hours * RC_H))
                continue;
            days.forEach((d) => c.told.add(d));
            c.lastTold = now;
            out.push({ case: c.id, message: "payment_not_through" });
        }
        return out;
    }
    serviceOn(id, now) { const c = this.cases.get(id); return c.state === "won" || (c.state === "lost" ? c.policy.at_end === "keep_and_owe" : c.state !== "stopped" && !(c.pausedUntil !== null && now < c.pausedUntil) && now <= c.opened + (c.policy.grace_days + c.pause) * RC_D); }
    callList() { const n = (c) => Object.values(c.tries).reduce((a, b) => a + b, 0); return this.open().filter((c) => c.state === "waiting_customer" || n(c) >= RECOVERY.people.list_from).sort((a, b) => (a.currency < b.currency ? -1 : a.currency > b.currency ? 1 : b.amount - a.amount || a.opened - b.opened)); }
}
