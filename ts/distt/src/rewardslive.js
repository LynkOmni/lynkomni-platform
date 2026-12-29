/** LynkRewards for its members on a device (SERVICES UPDATE 67.4; catalog/rewards.v1.json): the port of core/rewards.py and services/rewards.py,
 *  proved by contract/vectors/rewards.v1.json (`python3 tools/rewards_vectors.py` after a change). Points are whole numbers and never money.
 *  Offline a sale still gives its points; they join the cloud once, by the sale's own id. Only the provider's answer starts a paid club. */
import { REWARDS_RULES } from "./rewards.generated.js";
import { dayNumber, fromDayNumber } from "./books.js";
export const RW = REWARDS_RULES;
const RW_FULL = 10000;
const rwYes = (x = {}) => ({ ok: true, ...x }), rwNo = (why) => ({ ok: false, why });
export const rwWhole = (x) => typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
export const rwAddDays = (day, n) => fromDayNumber(dayNumber(day) + n);
export function rwAddMonths(day, n) { const [y, m, d] = day.split("-").map(Number), k = m - 1 + n, yy = y + Math.floor(k / 12), mm = (k % 12) + 1, last = new Date(Date.UTC(yy, mm, 0)).getUTCDate(); return `${yy}-${String(mm).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`; }
/** What is wrong with a shop's own programme, or null. */
export function rwProblem(p) {
    const pt = p.points;
    if (pt) {
        if (!rwWhole(pt.every) || !pt.every || !rwWhole(pt.give) || pt.give < 1 || pt.give > RW.points.most_per_step)
            return "points";
        if (pt.months != null && !RW.points.expire_months.includes(pt.months))
            return "expire";
    }
    const lv = p.levels ?? [];
    if (lv.length > RW.levels.most || lv.some((x) => !rwWhole(x.from) || !x.from || !x.name || !rwWhole(x.bonus_bp) || x.bonus_bp > RW.levels.most_bonus_bp) || lv.some((b, i) => i > 0 && (b.from <= lv[i - 1].from || b.bonus_bp < lv[i - 1].bonus_bp)))
        return "levels";
    const st = p.stamps ?? [], [lo, hi] = RW.stamps.need;
    if (st.length > RW.stamps.most_cards || new Set(st.map((x) => x.id)).size !== st.length || st.some((x) => !rwWhole(x.need) || x.need < lo || x.need > hi || !rwWhole(x.least) || !x.reward))
        return "stamps";
    const rw = p.rewards ?? [];
    if (rw.length > RW.rewards.most || new Set(rw.map((x) => x.id)).size !== rw.length || rw.some((x) => !rwWhole(x.cost) || !x.cost || !x.name))
        return "rewards";
    return !rwWhole(p.cashback_bp ?? 0) || (p.cashback_bp ?? 0) > RW.cashback.most_bp ? "cashback" : null;
}
export const rwPoints = (p, total) => (p.points && total > 0 ? Math.floor(total / p.points.every) * p.points.give : 0);
export const rwLevelOf = (lv, earned) => lv.reduce((at, x, i) => (earned >= x.from ? i : at), -1);
export function rwEarned(lots, day) { const since = rwAddDays(day, -RW.levels.window_days); return lots.reduce((n, x) => n + (since < x.day && x.day <= day ? x.base : 0), 0); }
const rwCmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const rwUsable = (lots, day) => [...lots].sort((a, b) => rwCmp(a.until ?? "9999", b.until ?? "9999") || rwCmp(a.day, b.day)).filter((x) => x.left > 0 && (x.until === null || day <= x.until));
export const rwBalance = (lots, day) => rwUsable(lots, day).reduce((n, x) => n + x.left, 0);
export function rwTake(lots, n, day) { if (!rwWhole(n) || !n || rwBalance(lots, day) < n)
    return null; const out = []; for (const x of rwUsable(lots, day)) {
    const k = Math.min(n, x.left);
    x.left -= k;
    n -= k;
    out.push([x.id, k]);
    if (!n)
        break;
} return out; }
export function rwExpiring(lots, day) { const end = rwAddDays(day, RW.points.tell_days), out = {}; for (const x of rwUsable(lots, day))
    if (x.until !== null && x.until <= end)
        out[x.until] = (out[x.until] ?? 0) + x.left; return out; }
export const rwBirthdayOk = (md) => /^\d\d-\d\d$/.test(md) && (() => { const t = new Date(`2024-${md}T00:00:00Z`); return !Number.isNaN(t.getTime()) && t.toISOString().slice(5, 10) === md; })();
export function rwIsBirthday(md, day) { const y = Number(day.slice(0, 4)), leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0); return day.slice(5) === (md === "02-29" && !leap ? "02-28" : md); }
export class LiveRewards {
    most;
    told;
    programme = {};
    members = new Map();
    sales = new Map();
    vouchers = new Map();
    families = new Map();
    asks = new Map();
    checks = [];
    pays = new Map();
    n = {};
    constructor(most = null, told = {}) {
        this.most = most;
        this.told = told;
    }
    id = (p) => `${p}${String((this.n[p] = (this.n[p] ?? 0) + 1)).padStart(4, "0")}`;
    setProgramme(role, p) { if (role !== "owner" && role !== "manager")
        return rwNo("role"); const bad = rwProblem(p); if (bad)
        return rwNo(bad); this.programme = p; return rwYes(); }
    join(person, name, yes, day) {
        if (yes !== true)
            return rwNo("yes");
        const had = this.of(person);
        if (had)
            return rwYes({ id: had.id });
        if (this.most !== null && this.members.size >= this.most)
            return rwNo("full");
        const id = this.id("M");
        this.members.set(id, { id, person, name, since: day, lots: [], debt: 0, level: -1, level_until: null, stamps: {}, stamped: {}, birthday: null, gave: {}, family: null, club: null });
        return rwYes({ id });
    }
    of(person) { return [...this.members.values()].find((m) => m.person === person); }
    leave(person) { const m = this.of(person); if (!m)
        return false; this.leaveFamily(person); for (const [k, v] of this.vouchers)
        if (v.member === m.id)
            this.vouchers.delete(k); for (const [k, v] of this.sales)
        if (v.member === m.id)
            this.sales.delete(k); this.members.delete(m.id); return true; }
    lot(m, base, extra, day, source, until) { const n = base + extra, pay = Math.min(m.debt, n), mo = this.programme.points?.months ?? null; m.debt -= pay; m.lots.push({ id: this.id("L"), day, base, left: n - pay, until: until !== undefined ? until : mo === null ? null : rwAddMonths(day, mo), source }); return n; }
    voucher(m, what, source, until) { const id = this.id("V"); this.vouchers.set(id, { id, member: m.id, what, source, until, used: null }); return id; }
    // ---- buying ------------------------------------------------------------------------------------------------------------------------
    sale(sale, person, total, day, servedBy = null) {
        const was = this.sales.get(sale);
        if (was)
            return was.gave;
        const m = this.of(person);
        if (!m || !rwWhole(total))
            return null;
        const p = this.programme;
        this.level(m, day);
        const base = rwPoints(p, total), bp = m.level >= 0 ? p.levels[m.level].bonus_bp : 0, n = base ? this.lot(m, base, Math.floor((base * bp) / RW_FULL), day, sale) : 0, full = [];
        for (const c of p.stamps ?? []) {
            const k = `${c.id}|${day}`;
            if (total < c.least || (m.stamped[k] ?? 0) >= RW.stamps.most_a_day)
                continue;
            m.stamped[k] = (m.stamped[k] ?? 0) + 1;
            m.stamps[c.id] = (m.stamps[c.id] ?? 0) + 1;
            if (m.stamps[c.id] === c.need) {
                m.stamps[c.id] = 0;
                full.push(this.voucher(m, c.reward, "stamps", rwAddDays(day, RW.stamps.reward_days)));
            }
        }
        const credit = Math.floor((total * (p.cashback_bp ?? 0)) / RW_FULL);
        if (credit)
            this.told.credit?.(m, credit);
        const gave = { points: n, vouchers: full, store_credit: credit };
        this.sales.set(sale, { member: m.id, day, total, base, points: n, back: 0, taken: 0, gave });
        const same = [...this.sales.values()].filter((v) => v.member === m.id && v.day === day).length;
        if (servedBy === person)
            this.checks.push({ member: m.id, why: "own_sale", sale, settled: false });
        else if (same === RW.watch.sales_a_day + 1)
            this.checks.push({ member: m.id, why: "many_sales", sale, settled: false });
        this.level(m, day);
        return gave;
    }
    refund(sale, amount, day) {
        const v = this.sales.get(sale);
        if (!v || !rwWhole(amount) || !amount)
            return 0;
        v.back = Math.min(v.total, v.back + amount);
        const part = (n) => Number((BigInt(n) * BigInt(v.back)) / BigInt(v.total)), due = part(v.points) - v.taken;
        v.taken += due;
        const m = this.members.get(v.member), lot = m.lots.find((l) => l.source === sale);
        if (lot)
            lot.base = v.base - part(v.base);
        const first = lot ? Math.min(due, lot.left) : 0;
        if (lot)
            lot.left -= first;
        const more = Math.min(due - first, rwBalance(m.lots, day));
        if (more)
            rwTake(m.lots, more, day);
        m.debt += due - first - more;
        return due;
    }
    level(m, day) {
        const lv = this.programme.levels ?? [], at = rwLevelOf(lv, rwEarned(m.lots, day)), was = m.level;
        if (at >= was && at >= 0)
            m.level_until = rwAddDays(day, RW.levels.window_days);
        else if (m.level_until && day <= m.level_until && was < lv.length)
            return;
        if (at !== was) {
            m.level = at;
            this.told.level?.(m, at > was);
        }
    }
    // ---- spending ----------------------------------------------------------------------------------------------------------------------
    pool(m) { return m.family ? this.families.get(m.family).members.map((i) => this.members.get(i)) : [m]; }
    balance(person, day) { const m = this.of(person); return m ? this.pool(m).reduce((n, x) => n + rwBalance(x.lots, day), 0) : 0; }
    redeem(person, reward, day) {
        const m = this.of(person), r = this.programme.rewards?.find((x) => x.id === reward);
        if (!m || !r)
            return rwNo("reward");
        if (this.balance(person, day) < r.cost)
            return rwNo("few");
        let need = r.cost;
        for (const x of this.pool(m).sort((a, b) => Number(a.id !== m.id) - Number(b.id !== m.id))) {
            const k = Math.min(need, rwBalance(x.lots, day));
            if (k) {
                rwTake(x.lots, k, day);
                need -= k;
            }
        }
        return rwYes({ id: this.voucher(m, r.name, "points", rwAddDays(day, RW.rewards.voucher_days)) });
    }
    use(voucher, sale, day) { const v = this.vouchers.get(voucher); if (!v)
        return "unknown"; if (v.used)
        return v.used === sale ? "used" : "already_used"; if (v.until < day)
        return "over"; v.used = sale; return "used"; }
    mine(person, day) { const m = this.of(person); return m ? [...this.vouchers.values()].filter((v) => v.member === m.id && !v.used && v.until >= day) : []; }
    // ---- giving, family, birthday, club -------------------------------------------------------------------------------------------------
    give(person, to, n, day) {
        const m = this.of(person), y = this.members.get(to);
        if (!m || !y || y === m)
            return rwNo("to");
        if ((m.gave[day] ?? 0) >= RW.give.most_a_day)
            return rwNo("gifts");
        const until = new Map(m.lots.map((l) => [l.id, l.until])), took = rwTake(m.lots, n, day);
        if (!took)
            return rwNo("few");
        m.gave = { [day]: (m.gave[day] ?? 0) + 1 };
        for (const [l, k] of took)
            this.lot(y, 0, k, day, "gift", until.get(l) ?? null);
        return rwYes({ n });
    }
    startFamily(person) { const m = this.of(person); if (!m || m.family)
        return rwNo("family"); const f = this.id("F"); this.families.set(f, { by: m.id, members: [m.id] }); m.family = f; return rwYes({ id: f }); }
    askFamily(person, member) { const m = this.of(person), y = this.members.get(member), f = m?.family ? this.families.get(m.family) : undefined; if (!f || f.by !== m.id || !y || y.family)
        return rwNo("to"); this.asks.set(member, m.family); return rwYes(); }
    joinFamily(person, yes) { const m = this.of(person), k = m && this.asks.get(m.id), f = k ? this.families.get(k) : undefined; if (m)
        this.asks.delete(m.id); if (!m || !k || !f || yes !== true)
        return rwNo("yes"); if (f.members.length >= RW.family.most)
        return rwNo("family_full"); f.members.push(m.id); m.family = k; return rwYes(); }
    leaveFamily(person) { const m = this.of(person), k = m?.family, f = k ? this.families.get(k) : undefined; if (!m || !k || !f)
        return false; f.members = f.members.filter((i) => i !== m.id); m.family = null; if (f.by === m.id || !f.members.length) {
        for (const i of f.members)
            this.members.get(i).family = null;
        this.families.delete(k);
    } return true; }
    setBirthday(person, md, yes, day) {
        const m = this.of(person);
        if (!m)
            return rwNo("to");
        const had = m.birthday;
        if (yes !== true) {
            if (had)
                had.on = false;
            return rwYes();
        }
        if (!rwBirthdayOk(md))
            return rwNo("day");
        if (had && had.md !== md && day < rwAddDays(had.set, RW.birthday.change_after_days))
            return rwNo("once_a_year");
        m.birthday = { md, set: had && had.md === md ? had.set : day, on: true, given: had?.given ?? null };
        return rwYes();
    }
    birthdays(day) {
        const gift = this.programme.birthday_reward;
        if (!gift)
            return [];
        const out = [];
        for (const m of this.members.values()) {
            const b = m.birthday;
            if (!b?.on || !rwIsBirthday(b.md, day) || day < rwAddDays(b.set, RW.birthday.wait_days) || (b.given && day < rwAddDays(b.given, 360)))
                continue;
            b.given = day;
            this.voucher(m, gift, "birthday", rwAddDays(day, RW.birthday.voucher_days));
            out.push(m.id);
        }
        return out;
    }
    askClub(person, period) { const m = this.of(person), c = this.programme.club?.[period]; if (!m || !c)
        return rwNo("club"); const id = this.id("P"); this.pays.set(id, { member: m.id, period, amount: c, state: "sent" }); return rwYes({ id, n: c }); }
    /** Written by the cloud from the licensed provider's answer only; a repeated answer changes nothing. */
    answer(pay, confirmed, day) {
        const a = this.pays.get(pay);
        if (a.state !== "sent")
            return a.state;
        const m = this.members.get(a.member);
        a.state = !confirmed ? "failed" : m ? "confirmed" : "refund_due";
        if (confirmed && m)
            m.club = { until: rwAddMonths(m.club && m.club.until > day ? m.club.until : day, a.period === "month" ? 1 : 12), renews: true };
        return a.state;
    }
    inClub(person, day) { const c = this.of(person)?.club; return !!c && day < c.until; }
}
