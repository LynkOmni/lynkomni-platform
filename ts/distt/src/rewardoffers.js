/** LynkRewards for the shop that wants more, on a device (catalog/rewards.v1.json offers to causes; section 14): the port of
 *  core/reward_offers.py and services/reward_offers.py, proved by contract/vectors/reward-offers.v1.json (`python3 tools/rewards_vectors.py`
 *  after a change). It follows the same members and points as ts/src/rewardslive.ts and never keeps a second balance. */
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { dayNumber } from "./books.js";
import { RW, rwAddDays, rwBalance, rwEarned, rwLevelOf, rwPoints, rwProblem, rwTake, rwWhole } from "./rewardslive.js";
const RO_FULL = 10_000, RO_LEADS = ["owner", "manager"];
const roNo = (why) => ({ ok: false, why }), roYes = (x = {}) => ({ ok: true, ...x }), roMul = (a, b, c) => Number((BigInt(a) * BigInt(b)) / BigInt(c));
const roDay = (x) => typeof x === "string" && /^\d{4}-\d\d-\d\d$/.test(x) && new Date(`${x}T00:00:00Z`).getTime() > 0 && new Date(`${x}T00:00:00Z`).toISOString().slice(0, 10) === x;
/** Monday is 0, as in the register. */
export const roWeekday = (day) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
export function roOfferProblem(o) {
    const q = RW.offers;
    if (!q.kinds.includes(o.kind ?? "") || !o.id || !o.name)
        return "kind";
    if (o.kind === "times" && !(rwWhole(o.value) && o.value >= q.times[0] && o.value <= q.times[1]))
        return "value";
    if (o.kind === "extra" && !(rwWhole(o.value) && o.value > 0 && o.value <= q.most_extra))
        return "value";
    if (o.kind === "voucher" && !o.reward)
        return "value";
    if (!roDay(o.from) || !roDay(o.to) || o.to < o.from || (o.weekdays ?? []).some((x) => !Number.isInteger(x) || x < 0 || x > 6) || (o.hours && !(o.hours[0] >= 0 && o.hours[0] < o.hours[1] && o.hours[1] <= 24)))
        return "days";
    if (!rwWhole(o.least ?? 0) || !rwWhole(o.pot ?? 0) || (o.kind !== "voucher" && !o.pot))
        return "pot";
    if (!rwWhole(o.hold_bp ?? 0) || (o.hold_bp ?? 0) > q.most_hold_bp)
        return "hold";
    return o.each !== undefined && (!rwWhole(o.each) || !o.each) ? "each" : null;
}
/** Whether chance put this member in the group that goes without: always the same answer, and nothing about the person decides it. */
export const roHeld = (o, member) => Number(BigInt(`0x${shaHex(sha256(shaUtf8(`${o.id}|${member}`))).slice(0, 16)}`) % BigInt(RO_FULL)) < (o.hold_bp ?? 0);
export function roFits(o, s, level, first = false) {
    return s.day >= o.from && s.day <= o.to && s.total >= (o.least ?? 0) && (!o.weekdays?.length || o.weekdays.includes(roWeekday(s.day))) && (!o.hours || (s.hour >= o.hours[0] && s.hour < o.hours[1])) && (!o.items?.length || o.items.some((x) => x in s.items)) && (!o.places?.length || o.places.includes(s.place)) && (!o.levels?.length || o.levels.includes(level)) && (!o.first || first);
}
export function roBest(offers, s, member, level, base, used, given, first = false) {
    const out = [], v = (o) => Number(o.kind === "voucher");
    for (const o of offers) {
        if (o.ended || !roFits(o, s, level, first) || roHeld(o, member) || (o.each && (used.get(o.id) ?? 0) >= o.each))
            continue;
        const gave = given.get(o.id) ?? 0;
        let n = o.kind === "times" ? base * (o.value - 1) : v(o) ? 0 : o.value;
        if (!v(o)) {
            n = Math.min(n, o.pot - gave);
            if (n <= 0)
                continue;
        }
        else if (o.pot && gave >= o.pot)
            continue;
        out.push({ offer: o, n });
    }
    return out.sort((a, b) => b.n - a.n || v(b.offer) - v(a.offer) || (a.offer.id < b.offer.id ? 1 : -1))[0] ?? null;
}
export function roChallengeProblem(c) {
    const q = RW.challenges;
    if (!q.kinds.includes(c.kind ?? "") || !c.id || !c.name)
        return "kind";
    if (!rwWhole(c.need) || !c.need || (c.kind !== "spend" && c.need > q.most_need))
        return "need";
    if (!roDay(c.from) || !roDay(c.to) || c.to < c.from)
        return "days";
    if (!!c.points === !!c.reward || !rwWhole(c.points ?? 0))
        return "prize";
    return c.kind === "weeks" && dayNumber(c.to) - dayNumber(c.from) < c.need * 7 - 1 ? "days" : null;
}
const roWeek = (day) => rwAddDays(day, -roWeekday(day));
export function roProgress(c, sales, today) {
    const end = c.to < today ? c.to : today, mine = sales.filter((s) => s.day >= c.from && s.day <= end && s.total >= (c.least ?? 0));
    if (c.kind === "sales")
        return mine.length;
    if (c.kind === "spend")
        return mine.reduce((n, s) => n + s.total, 0);
    if (c.kind === "items")
        return mine.reduce((n, s) => n + Object.entries(s.items).reduce((a, [k, x]) => a + (!c.items?.length || c.items.includes(k) ? x : 0), 0), 0);
    if (c.kind === "places")
        return new Set(mine.map((s) => s.place).filter(Boolean)).size;
    const weeks = new Set(mine.map((s) => roWeek(s.day)));
    let w = roWeek(today), n = 0;
    if (!weeks.has(w))
        w = rwAddDays(w, -7);
    while (weeks.has(w)) {
        n += 1;
        w = rwAddDays(w, -7);
    }
    return n;
}
export const roWorth = (points, per100) => roMul(points, per100, 100);
export function roLiability(left, used, gone, per100) {
    const seen = used + gone, few = seen < RW.liability.min_history, share = few ? RO_FULL : roMul(used, RO_FULL, seen), worth = roWorth(left, per100);
    return { points: left, worth, used_share_bp: share, expected: roMul(worth, share, RO_FULL), too_little_history: few };
}
export function roTrial(now, next, sales, per100) {
    const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0), run = (p) => {
        const lots = new Map(), got = new Set();
        let points = 0, credit = 0;
        for (const s of [...sales].sort((a, b) => cmp(a.day, b.day) || cmp(a.id, b.id))) {
            const mine = lots.get(s.member) ?? [], base = rwPoints(p, s.total), at = rwLevelOf(p.levels ?? [], rwEarned(mine, s.day)), n = base + (at >= 0 ? Math.floor((base * p.levels[at].bonus_bp) / RO_FULL) : 0);
            mine.push({ id: s.id, day: s.day, base, left: 0, until: null, source: "" });
            lots.set(s.member, mine);
            points += n;
            credit += roMul(s.total, p.cashback_bp ?? 0, RO_FULL);
            if (n)
                got.add(s.member);
        }
        return { points, worth: roWorth(points, per100), store_credit: credit, members: got.size };
    }, a = run(now), b = run(next), took = sales.reduce((n, s) => n + s.total, 0), cost = (x) => (took ? roMul(x.worth + x.store_credit, RO_FULL, took) : 0);
    return { now: a, new: b, sales: took, cost_now_bp: cost(a), cost_new_bp: cost(b) };
}
export function roProof(o, spent) {
    const out = [], got = [];
    for (const [k, v] of spent)
        (roHeld(o, k) ? out : got).push(v);
    if (Math.min(out.length, got.length) < RW.proof.smallest_group)
        return null;
    const avg = (x) => Math.floor(x.reduce((a, b) => a + b, 0) / x.length), a = avg(got), b = avg(out);
    return { with: a, without: b, with_n: got.length, without_n: out.length, difference: a - b };
}
/** The shop's own side, on its LynkRewards engine. Days are ISO dates; the cloud writes what others must confirm. */
export class LiveOffers {
    R;
    home;
    offers = new Map();
    challenges = new Map();
    referral = null;
    actions = {};
    causes = new Map();
    worth = 0;
    sales = new Map();
    given = new Map();
    joined = new Map();
    friends = new Map();
    careLog = [];
    stock = new Map();
    spent = 0;
    used = new Map();
    won = new Set();
    did = new Map();
    codes = new Map();
    open = new Map();
    claims = new Map();
    nudged = new Map();
    n = 0;
    constructor(R, home = "here") {
        this.R = R;
        this.home = home;
    }
    leads = (role) => RO_LEADS.includes(role);
    points(m, n, day, source) { return this.R.lot(m, 0, n, day, source); } // never counts towards a level: only buying does
    setOffer(role, o) { if (!this.leads(role))
        return roNo("role"); const bad = roOfferProblem(o); if (bad)
        return roNo(bad); if (!this.offers.has(o.id) && this.offers.size >= RW.offers.most)
        return roNo("most"); if (this.given.get(o.id))
        return roNo("started"); this.offers.set(o.id, { ...o }); return roYes(); }
    endOffer(role, id) { const o = this.offers.get(id); if (!this.leads(role) || !o)
        return roNo("role"); o.ended = true; return roYes(); }
    /** The till's sale: the programme's own points first, then the one best offer. The same sale never gives twice. */
    sale(id, person, total, day, x = {}) {
        const R = this.R, had = R.sales.get(id);
        if (had)
            return had.gave;
        const m = R.of(person);
        if (!m)
            return null;
        const first = ![...R.sales.values()].some((v) => v.member === m.id), gave = R.sale(id, person, total, day, x.servedBy ?? null);
        if (!gave)
            return null;
        const row = { id, member: m.id, day, hour: x.hour ?? 12, total, items: { ...(x.items ?? {}) }, place: x.place ?? this.home, back: 0, offer: null, extra: 0, taken: 0 }, mine = new Map([...this.used].filter(([k]) => k.startsWith(`${m.id}|`)).map(([k, v]) => [k.slice(m.id.length + 1), v])), best = roBest([...this.offers.values()], row, m.id, m.level, R.sales.get(id).base, mine, this.given, first);
        if (best) {
            const { offer: o, n } = best;
            this.used.set(`${m.id}|${o.id}`, (mine.get(o.id) ?? 0) + 1);
            this.given.set(o.id, (this.given.get(o.id) ?? 0) + (n || 1));
            row.offer = o.id;
            row.extra = n;
            gave.offer = o.name;
            if (n) {
                this.points(m, n, day, `offer:${id}`);
                gave.points += n;
            }
            else
                gave.vouchers = [...gave.vouchers, R.voucher(m, o.reward, "offer", rwAddDays(day, RW.rewards.voucher_days))];
        }
        this.sales.set(id, row);
        this.check(m, day);
        const f = this.friends.get(m.id);
        if (f && f.sale === null && total >= (this.referral?.least ?? 0)) {
            f.sale = id;
            f.day = day;
            f.state = "waiting";
        }
        return gave;
    }
    takeBack(m, n, day) { const have = Math.min(n, rwBalance(m.lots, day)); if (have)
        rwTake(m.lots, have, day); m.debt += n - have; }
    refund(id, amount, day) {
        const row = this.sales.get(id), due = this.R.refund(id, amount, day);
        if (!row || !rwWhole(amount) || !amount)
            return due;
        row.back = Math.min(row.total, row.back + amount);
        let back = roMul(row.extra, row.back, row.total) - row.taken;
        row.taken += back;
        const m = this.R.members.get(row.member);
        if (back)
            this.given.set(row.offer, this.given.get(row.offer) - back);
        if (!m)
            return due;
        if (back)
            this.takeBack(m, back, day);
        for (const [k, c] of this.challenges)
            if (this.won.has(`${m.id}|${k}`) && c.kind !== "weeks" && roProgress(c, this.net(m), day < c.to ? day : c.to) < c.need) {
                this.won.delete(`${m.id}|${k}`);
                if (c.points) {
                    this.takeBack(m, c.points, day);
                    back += c.points;
                    continue;
                }
                const v = [...this.R.vouchers.values()].find((x) => x.member === m.id && x.source === "challenge" && x.what === c.reward);
                if (v && !v.used)
                    this.R.vouchers.delete(v.id);
                else if (v)
                    this.R.checks.push({ member: m.id, why: "used_then_refunded", sale: id, settled: false });
            }
        return due + back;
    }
    setChallenge(role, c) { if (!this.leads(role))
        return roNo("role"); const bad = roChallengeProblem(c); if (bad)
        return roNo(bad); if (this.joined.get(c.id)?.size)
        return roNo("started"); if (!this.challenges.has(c.id) && this.challenges.size >= RW.challenges.most)
        return roNo("most"); this.challenges.set(c.id, { ...c }); return roYes(); }
    joinChallenge(person, id, day) { const m = this.R.of(person), c = this.challenges.get(id); if (!m || !c)
        return roNo("state"); if (day > c.to)
        return roNo("over"); this.joined.set(id, (this.joined.get(id) ?? new Set()).add(m.id)); this.check(m, day); return roYes(); }
    net(m) { return [...this.sales.values()].filter((r) => r.member === m.id && r.back < r.total).map((r) => ({ ...r, total: r.total - r.back })); }
    check(m, day) { for (const [k, c] of this.challenges) {
        if (!this.joined.get(k)?.has(m.id) || this.won.has(`${m.id}|${k}`) || roProgress(c, this.net(m), day) < c.need)
            continue;
        this.won.add(`${m.id}|${k}`);
        if (c.points)
            this.points(m, c.points, day, `challenge:${k}`);
        else
            this.R.voucher(m, c.reward, "challenge", rwAddDays(day, RW.rewards.voucher_days));
    } }
    standing(person, day) { const m = this.R.of(person); return !m ? [] : [...this.challenges.values()].filter((c) => day <= c.to).map((c) => ({ id: c.id, name: c.name, kind: c.kind, have: Math.min(c.need, roProgress(c, this.net(m), day)), need: c.need, to: c.to, points: c.points ?? 0, reward: c.reward ?? "", won: this.won.has(`${m.id}|${c.id}`), in: !!this.joined.get(c.id)?.has(m.id) })); }
    setReferral(role, mine, friend, least = 0) { if (!this.leads(role))
        return roNo("role"); if (![mine, friend, least].every(rwWhole) || !(mine || friend))
        return roNo("points"); this.referral = { mine, friend, least }; return roYes(); }
    /** The code comes from the cloud; the device keeps who made it and until when. */
    invite(person, day, code) { const m = this.R.of(person); if (!m || !this.referral)
        return roNo("state"); this.codes.set(code, { by: m.id, until: rwAddDays(day, RW.referral.code_days) }); return roYes({ id: code }); }
    brought(person, name, code, yes, day) { const c = this.codes.get(code.toUpperCase().replace(/[^A-Z0-9]/g, "")); if (!c || day >= c.until)
        return roNo("code"); if (this.R.of(person))
        return roNo("member_already"); const r = this.R.join(person, name, yes, day); if (r.ok)
        this.friends.set(r.id, { by: c.by, sale: null, day: "", state: "joined", paid: "" }); return r; }
    referralsDue(day) {
        let n = 0;
        const q = RW.referral, r = this.referral;
        if (!r)
            return 0;
        for (const [i, f] of this.friends) {
            if (f.state !== "waiting" || day < rwAddDays(f.day, q.wait_days))
                continue;
            const row = this.sales.get(f.sale), a = this.R.members.get(f.by), b = this.R.members.get(i);
            if (row.total - row.back < Math.max(1, r.least) || !a || !b) {
                f.state = "joined";
                f.sale = null;
                continue;
            }
            if ([...this.friends.values()].filter((g) => g.by === f.by && g.paid.slice(0, 7) === day.slice(0, 7)).length >= q.most_a_month) {
                f.state = "please_check";
                this.R.checks.push({ member: a.id, why: "many_friends", sale: row.id, settled: false });
                continue;
            }
            f.state = "given";
            f.paid = day;
            n += 1;
            if (r.mine)
                this.points(a, r.mine, day, "referral");
            if (r.friend)
                this.points(b, r.friend, day, "referral");
        }
        return n;
    }
    setActions(role, points) { if (!this.leads(role))
        return roNo("role"); if (Object.entries(points).some(([k, n]) => !RW.actions.kinds.includes(k) || !rwWhole(n) || !n))
        return roNo("points"); this.actions = { ...points }; return roYes(); }
    /** Called when the service that owns it says it happened, never from what a person says they did. */
    happened(person, kind, ref, day) { const m = this.R.of(person), n = this.actions[kind] ?? 0, k = `${m?.id}|${kind}|${ref}`; if (!m || !n || this.did.has(k) || [...this.did].filter(([x, d]) => x.startsWith(`${m.id}|`) && d === day).length >= RW.actions.most_a_day)
        return 0; this.did.set(k, day); this.points(m, n, day, `${kind}:${ref}`); return n; }
    receipt(sale, code, total, day, items = {}, hour = 12) { this.open.set(code, { sale, total, day, hour, items, used: false }); }
    claim(person, code, day) { const m = this.R.of(person), r = this.open.get(code.trim().toUpperCase()), k = `${m?.id}|${day.slice(0, 7)}`; if (!m)
        return roNo("to"); if ((this.claims.get(k) ?? 0) >= RW.claim.most_a_month)
        return roNo("claims"); if (!r || r.used || this.R.sales.has(r.sale))
        return roNo("code"); if (day >= rwAddDays(r.day, RW.claim.days))
        return roNo("over"); r.used = true; this.claims.set(k, (this.claims.get(k) ?? 0) + 1); return roYes({ n: this.sale(r.sale, person, r.total, r.day, { items: r.items, hour: r.hour }).points }); }
    setCause(role, id, name, per100) { if (!this.leads(role))
        return roNo("role"); if (!name || !rwWhole(per100) || !per100 || (!this.causes.has(id) && this.causes.size >= RW.causes.most))
        return roNo("points"); this.causes.set(id, { name, per_100: per100, points: this.causes.get(id)?.points ?? 0 }); return roYes(); }
    toCause(person, id, n, day) { const m = this.R.of(person), c = this.causes.get(id); if (!m || !c)
        return roNo("state"); if (!rwTake(m.lots, n, day))
        return roNo("few"); c.points += n; this.spent += n; return roYes({ n }); }
    setStock(role, reward, left, level = null, each = null) { if (!this.leads(role))
        return roNo("role"); this.stock.set(reward, { left, level, each, had: new Map() }); return roYes(); }
    redeem(person, reward, day) {
        const m = this.R.of(person), q = this.stock.get(reward);
        if (m && q) {
            if (q.left !== null && q.left <= 0)
                return roNo("none_left");
            if (q.level !== null && m.level < q.level)
                return roNo("level");
            if (q.each !== null && (q.had.get(m.id) ?? 0) >= q.each)
                return roNo("each");
        }
        const r = this.R.redeem(person, reward, day);
        if (r.ok) {
            this.spent += this.R.programme.rewards.find((x) => x.id === reward).cost;
            if (q) {
                if (q.left !== null)
                    q.left -= 1;
                q.had.set(m.id, (q.had.get(m.id) ?? 0) + 1);
            }
        }
        return r;
    }
    /** Points put right by staff: alone up to the limit, above it a second person who did not ask; nobody changes their own. */
    care(staff, role, member, n, reason, day) {
        const m = this.R.members.get(member), q = RW.care;
        if (![...RO_LEADS, "cashier", "support"].includes(role))
            return roNo("role");
        if (!m || !Number.isSafeInteger(n) || !n || !q.reasons.includes(reason))
            return roNo("number");
        if (m.person === staff)
            return roNo("own");
        const row = { id: `C${String(++this.n).padStart(4, "0")}`, member, points: n, reason, by: staff, second: null, day, state: "waiting" };
        this.careLog.push(row);
        if (Math.abs(n) <= q.alone)
            this.put(row, day);
        return roYes({ id: row.id });
    }
    careYes(id, staff, role, day) { const row = this.careLog.find((x) => x.id === id); if (!this.leads(role) || !row)
        return roNo("role"); if (row.state !== "waiting")
        return roYes(); if (staff === row.by || this.R.members.get(row.member)?.person === staff)
        return roNo("second"); row.second = staff; this.put(row, day); return roYes(); }
    put(row, day) { const m = this.R.members.get(row.member); if (m) {
        if (row.points > 0)
            this.points(m, row.points, day, `care:${row.id}`);
        else {
            const have = Math.min(-row.points, rwBalance(m.lots, day));
            if (have)
                rwTake(m.lots, have, day);
            row.points = have ? -have : 0;
        }
    } row.state = "done"; }
    setWorth(role, per100) { if (!this.leads(role))
        return roNo("role"); if (!rwWhole(per100) || !per100)
        return roNo("amount"); this.worth = per100; return roYes(); }
    liability(day) { const ms = [...this.R.members.values()]; return roLiability(ms.reduce((n, m) => n + rwBalance(m.lots, day), 0), this.spent, ms.reduce((n, m) => n + m.lots.reduce((a, l) => a + (l.until !== null && l.until < day ? l.left : 0), 0), 0), this.worth); }
    trial(role, p, days, day) { if (!this.leads(role) || rwProblem(p) || days < 1 || days > RW.trial.most_days)
        return null; const since = rwAddDays(day, -days); return roTrial(this.R.programme, p, [...this.sales.values()].filter((r) => r.day > since), this.worth); }
    proof(role, id) { const o = this.offers.get(id); if (!this.leads(role) || !o)
        return null; const spent = new Map([...this.R.members.values()].filter((m) => m.since <= o.from).map((m) => [m.id, 0])); for (const r of this.sales.values())
        if (r.day >= o.from && r.day <= o.to && spent.has(r.member))
            spent.set(r.member, spent.get(r.member) + r.total - r.back); return roProof(o, spent); }
    /** Members really close to something, each at most once in thirty days. */
    closeBy(day, tell = true) {
        const q = RW.nudges, p = this.R.programme, out = [];
        for (const m of this.R.members.values()) {
            if (day < (this.nudged.get(m.id) ?? ""))
                continue;
            const e = rwEarned(m.lots, day), have = rwBalance(m.lots, day), near = (a, b) => a < b && a * RO_FULL >= b * q.near_bp, up = p.levels?.find((l) => l.from > e), rw = [...(p.rewards ?? [])].sort((a, b) => a.cost - b.cost).find((r) => near(have, r.cost)), ch = this.standing(m.person, day).find((c) => c.in && !c.won && near(c.have, c.need));
            const best = up && near(e, up.from) ? { member: m.id, what: "level", name: up.name, left: up.from - e, need: up.from } : rw ? { member: m.id, what: "reward", name: rw.name, left: rw.cost - have, need: rw.cost } : ch ? { member: m.id, what: "challenge", name: ch.name, left: ch.need - ch.have, need: ch.need } : null;
            if (best) {
                if (tell)
                    this.nudged.set(m.id, rwAddDays(day, q.again_days));
                out.push(best);
            }
        }
        return out;
    }
}
