/** LynkStock's sourcing (enterprise step 4c; catalog/requirements.v1.json PRC-001, PRC-002, PRC-003 and PRC-005; rules in
 *  catalog/sourcing.v1.json; Johnny's STK-01). Supplier registrations with their due diligence checks, screening and certificates;
 *  sourcing events with sealed bids, opening by two people, evaluation and an award approved by a second person; purchase
 *  agreements (contracts, frameworks and blanket orders) with release orders, change orders and renewal alerts; the catalogue of
 *  agreed prices; spend, concentration and supplier scorecards. It works on its own: when the business keeps LynkAcc's supplier
 *  list, an approved registration joins it through LiveSuppliers (add, then approve by the same approver), and nothing else is
 *  written there. Money is whole minor units, quantities whole thousandths, weights, scores and shares whole basis points. */
import { SOURCING } from "./sourcing.generated.js";
import { mulDiv } from "./books.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { bankProblem, taxIdProblem } from "./suplive.js";
/** SANDBOX: takes the request and answers "pending"; it never claims a result. */
export class SandboxScreening {
    asked = [];
    start(requestId, country, fingerprint) {
        if (!requestId || !fingerprint)
            return { ok: false, reason: "request_needed" };
        if (!/^[A-Z]{2}$/.test(country))
            return { ok: false, reason: "country_needed" };
        this.asked.push(requestId);
        return { ok: true, state: "pending" };
    }
}
export const srcDayOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const srcDays = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
/** The same day a number of months later (the last day of the month where that day does not exist). */
export function srcAddMonths(day, months) {
    const [y, m, d] = day.split("-").map(Number);
    const t = (m - 1) + months, ny = y + Math.floor(t / 12), nm = ((t % 12) + 12) % 12, last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
    return `${ny}-${String(nm + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}
const fp = (x) => shaHex(sha256(shaUtf8(JSON.stringify(x)))).slice(0, 16);
export class LiveSourcing {
    today;
    regs = [];
    events = [];
    agreements = [];
    releases = [];
    changes = [];
    receipts = [];
    /** Sealed bids, kept apart: read only through bids() once the event is opened. */
    sealed = new Map();
    people = [];
    screening = new SandboxScreening();
    /** LynkAcc's supplier list, when the business keeps one; sourcing works without it. */
    sups = null;
    /** Held by its own answer to a stop question (ts/src/fairlive.ts), when the business asks them. */
    hold = null;
    constructor(today) {
        this.today = today;
    }
    role = (who) => this.people.find((p) => p.id === who)?.role ?? "";
    boss = (who) => !this.people.length || ["owner", "manager"].includes(this.role(who));
    mayDecide(who, asker) { return who === asker ? "so_why_own" : this.boss(who) ? null : "so_why_role"; }
    reg = (key) => this.regs.find((r) => r.id === key || r.name.toLowerCase() === key.trim().toLowerCase());
    event = (id) => this.events.find((e) => e.id === id);
    agreement = (id) => this.agreements.find((a) => a.id === id);
    // ---- registration and due diligence (PRC-001) --------------------------------------------------------------------------------
    register(o, by) {
        const name = o.name.trim();
        if (!name || !o.legal_name.trim())
            return { ok: false, why: "sp_why_name" };
        if (this.reg(name))
            return { ok: false, why: "sp_why_twice" };
        const bad = taxIdProblem(o.tax_id) ?? bankProblem(o.bank) ?? (/^[A-Z]{2}$/.test(o.country) ? null : "sp_why_country") ?? (/^[A-Z]{3}$/.test(o.currency) ? null : "sp_why_currency")
            ?? (Number.isInteger(o.terms) && o.terms >= 0 && o.terms <= 365 ? null : "sp_why_terms");
        if (bad)
            return { ok: false, why: bad };
        const id = `REG-${1000 + this.regs.length + 1}`;
        this.regs.push({ id, name, legal_name: o.legal_name.trim(), tax_id: o.tax_id.trim(), country: o.country, currency: o.currency, terms: o.terms, bank: o.bank, categories: o.categories.map((c) => c.trim()).filter(Boolean),
            by, at: this.today(), checks: {}, certs: [], screening: "not_asked", screeningTicket: null, review: null, state: "pending", approvedBy: null, validUntil: null, supplierId: null });
        return { ok: true, id };
    }
    /** Ticks a due diligence check with its evidence (a LynkFiles reference). Screening is never ticked by hand here. */
    tick(id, check, ref, by) {
        const r = this.reg(id);
        if (!r)
            return { ok: false, why: "acl_why_state" };
        if (!SOURCING.registration.checks.includes(check) || check === "screening")
            return { ok: false, why: "sr_why_check" };
        if (!ref.trim())
            return { ok: false, why: "sr_why_evidence" };
        r.checks[check] = { ref: ref.trim(), by, at: this.today() };
        return { ok: true };
    }
    /** Asks the screening partner; only its answer (screeningAnswer, written by the cloud) counts. */
    screen(id) {
        const r = this.reg(id);
        if (!r || r.state !== "pending")
            return { ok: false, why: "acl_why_state" };
        const ticket = `SCR-${r.id}-${(r.screeningTicket ? Number(r.screeningTicket.split("-").pop()) : 0) + 1}`;
        const a = this.screening.start(ticket, r.country, fp({ n: r.legal_name, t: r.tax_id }));
        if (!a.ok)
            return { ok: false, why: "sr_why_screening_off" };
        r.screening = "pending";
        r.screeningTicket = ticket;
        return { ok: true, id: ticket };
    }
    /** CLOUD ONLY: the screening partner's answer for a ticket. A repeated answer changes nothing. */
    screeningAnswer(ticket, result) {
        const r = this.regs.find((x) => x.screeningTicket === ticket);
        if (!r || r.screening !== "pending")
            return { ok: false, why: "acl_why_state" };
        r.screening = result;
        if (result === "clear")
            r.checks.screening = { ref: ticket, by: "partner", at: this.today() };
        return { ok: true };
    }
    /** A possible match is reviewed by an owner with a reason; it is never an accusation. */
    reviewMatch(id, clear, reason, who) {
        const r = this.reg(id);
        if (!r || r.screening !== "possible_match")
            return { ok: false, why: "acl_why_state" };
        if (this.people.length && this.role(who) !== "owner")
            return { ok: false, why: "sr_why_owner" };
        if (!reason.trim())
            return { ok: false, why: "so_why_reason" };
        r.review = { by: who, reason: reason.trim() };
        if (clear) {
            r.screening = "reviewed";
            r.checks.screening = { ref: r.screeningTicket ?? "", by: who, at: this.today() };
        }
        else
            r.state = "rejected";
        return { ok: true };
    }
    addCertificate(id, c) {
        const r = this.reg(id);
        if (!r)
            return { ok: false, why: "acl_why_state" };
        if (!SOURCING.certificates.kinds.includes(c.kind))
            return { ok: false, why: "sr_why_cert_kind" };
        if (!c.number.trim())
            return { ok: false, why: "sr_why_cert_number" };
        if (!srcDayOk(c.expires))
            return { ok: false, why: "acl_why_date" };
        r.certs = r.certs.filter((x) => !(x.kind === c.kind && x.number === c.number.trim())).concat({ kind: c.kind, number: c.number.trim(), expires: c.expires });
        return { ok: true };
    }
    expiredCerts = (r, day = this.today()) => r.certs.filter((c) => c.expires < day);
    expiringCerts = (r, day = this.today()) => r.certs.filter((c) => c.expires >= day && srcDays(day, c.expires) <= SOURCING.certificates.warn_days);
    missing = (r) => SOURCING.registration.required.filter((k) => !r.checks[k]);
    /** Approves a registration: an owner or manager who did not register it, once every required check is done and no certificate
     *  has expired. It joins LynkAcc's supplier list when the business keeps one. */
    approve(id, who) {
        const r = this.reg(id);
        if (!r || r.state !== "pending")
            return { ok: false, why: "acl_why_state" };
        const bad = this.mayDecide(who, r.by);
        if (bad)
            return { ok: false, why: bad };
        if (this.missing(r).length)
            return { ok: false, why: "sr_why_checks" };
        if (this.expiredCerts(r).length)
            return { ok: false, why: "sr_why_cert_expired" };
        if (this.sups) {
            const a = this.sups.add({ name: r.name, legal_name: r.legal_name, tax_id: r.tax_id, country: r.country, currency: r.currency, terms: r.terms, bank: r.bank }, r.by);
            if (!a.ok)
                return { ok: false, why: a.why ?? "acl_why_state" };
            const b = this.sups.approve(a.id, who);
            if (!b.ok)
                return { ok: false, why: b.why ?? "acl_why_state" };
            r.supplierId = a.id;
        }
        r.state = "approved";
        r.approvedBy = who;
        r.validUntil = srcAddMonths(this.today(), SOURCING.registration.revalidate_months);
        return { ok: true, id: r.supplierId ?? r.id };
    }
    /** Revalidates an approved supplier: an owner or manager, with every required check in place and no expired certificate. */
    revalidate(id, who) {
        const r = this.reg(id);
        if (!r || r.state !== "approved")
            return { ok: false, why: "acl_why_state" };
        if (!this.boss(who))
            return { ok: false, why: "so_why_role" };
        if (this.missing(r).length)
            return { ok: false, why: "sr_why_checks" };
        if (this.expiredCerts(r).length)
            return { ok: false, why: "sr_why_cert_expired" };
        r.validUntil = srcAddMonths(this.today(), SOURCING.registration.revalidate_months);
        return { ok: true };
    }
    standing(r, day = this.today()) {
        if (r.state === "rejected")
            return "rejected";
        if (r.state === "pending")
            return r.screening === "possible_match" ? "review" : "pending";
        if (this.expiredCerts(r, day).length)
            return "certificate_expired";
        if (r.validUntil && r.validUntil < day)
            return "revalidate";
        if (this.hold?.(r.id))
            return "held";
        return "approved";
    }
    eligible = (key, day = this.today()) => { const r = this.reg(key); return !!r && this.standing(r, day) === "approved"; };
    // ---- sourcing events, sealed bids, evaluation and award (PRC-002) ----------------------------------------------------------------
    createEvent(o, by) {
        if (!o.title.trim())
            return { ok: false, why: "sr_why_title" };
        if (!SOURCING.events.kinds.includes(o.kind) || o.kind === "auction")
            return { ok: false, why: "acl_why_state" }; // an auction is run by ts/src/supacclive.ts
        if (!o.lines.length || o.lines.some((l) => !l.sku.trim() || !Number.isInteger(l.qty) || l.qty <= 0))
            return { ok: false, why: "sr_why_lines" };
        if (!srcDayOk(o.closes) || o.closes < this.today())
            return { ok: false, why: "sr_why_closes" };
        const ws = [o.priceWeight, ...o.criteria.map((c) => c.weight)];
        if (ws.some((w) => !Number.isInteger(w) || w < 0) || ws.reduce((s, w) => s + w, 0) !== 10000 || o.priceWeight <= 0)
            return { ok: false, why: "sr_why_weights" };
        if (new Set(o.criteria.map((c) => c.key)).size !== o.criteria.length || o.criteria.some((c) => !c.key.trim()))
            return { ok: false, why: "sr_why_criteria" };
        const id = `RFQ-${1000 + this.events.length + 1}`;
        this.events.push({ id, title: o.title.trim(), kind: o.kind, lines: o.lines.map((l) => ({ ...l, sku: l.sku.trim() })), closes: o.closes, priceWeight: o.priceWeight, criteria: o.criteria.map((c) => ({ key: c.key.trim(), weight: c.weight })),
            by, state: "draft", invited: [], opener: null, witness: null, openedAt: null, conflicts: {}, scores: [], recommended: null, awardedBy: null, agreement: null, cancelWhy: "" });
        return { ok: true, id };
    }
    /** A closed auction's result (ts/src/supacclive.ts): every supplier's last bid, already open to the business, joins as an opened
     *  event on price alone, so the recommendation, the second person's approval and the agreement are the ordinary ones. */
    fromAuction(o, by) {
        if (!o.bids.length)
            return { ok: false, why: "acl_why_state" };
        const id = `RFQ-${1000 + this.events.length + 1}`;
        this.events.push({ id, title: o.title, kind: "auction", lines: o.lines.map((l) => ({ ...l })), closes: o.day, priceWeight: 10000, criteria: [], by, state: "opened", invited: [...o.invited], opener: by, witness: null, openedAt: this.today(),
            conflicts: {}, scores: [], recommended: null, awardedBy: null, agreement: null, cancelWhy: "" });
        for (const b of o.bids) {
            this.sealed.set(`${id}/${b.reg}`, { lines: b.lines.map((l) => ({ price: l.price })), note: "" });
            this.receipts.push({ event: id, reg: b.reg, at: b.at, version: b.version, fingerprint: fp({ e: id, r: b.reg, v: b.version, l: b.lines.map((l) => l.price), n: "" }) });
        }
        return { ok: true, id };
    }
    invite(id, reg) {
        const e = this.event(id), r = this.reg(reg);
        if (!e || !r || e.state !== "draft")
            return { ok: false, why: "acl_why_state" };
        if (!this.eligible(r.id))
            return { ok: false, why: "sr_why_not_eligible" };
        if (!e.invited.includes(r.id))
            e.invited.push(r.id);
        return { ok: true };
    }
    publish(id, by) {
        const e = this.event(id);
        if (!e || e.state !== "draft")
            return { ok: false, why: "acl_why_state" };
        if (e.invited.length < SOURCING.events.min_invited)
            return { ok: false, why: "sr_why_invite_more" };
        if (e.by !== by && !this.boss(by))
            return { ok: false, why: "so_why_role" };
        e.state = "open";
        return { ok: true };
    }
    /** A supplier's sealed bid: one price per line. It may be replaced until the closing day; only the last counts. */
    bid(id, reg, lines, note = "", day = this.today()) {
        const e = this.event(id), r = this.reg(reg);
        if (!e || !r)
            return { ok: false, why: "acl_why_state" };
        if (e.state !== "open")
            return { ok: false, why: "sr_why_not_open" };
        if (!e.invited.includes(r.id))
            return { ok: false, why: "sr_why_not_invited" };
        if (day > e.closes)
            return { ok: false, why: "sr_why_late" };
        if (lines.length !== e.lines.length || lines.some((l) => !Number.isInteger(l.price) || l.price <= 0))
            return { ok: false, why: "sr_why_bid_lines" };
        const prev = this.receipts.find((x) => x.event === e.id && x.reg === r.id), version = (prev?.version ?? 0) + 1;
        this.sealed.set(`${e.id}/${r.id}`, { lines: lines.map((l) => ({ price: l.price })), note });
        const receipt = { event: e.id, reg: r.id, at: day, version, fingerprint: fp({ e: e.id, r: r.id, v: version, l: lines.map((l) => l.price), n: note }) };
        this.receipts = this.receipts.filter((x) => !(x.event === e.id && x.reg === r.id)).concat(receipt);
        return { ok: true, id: receipt.fingerprint };
    }
    received = (id) => this.receipts.filter((x) => x.event === id);
    /** Opens the bids after the closing day: an opener and a different witness, both on the team. Nothing is readable before. */
    open(id, opener, witness, day = this.today()) {
        const e = this.event(id);
        if (!e || e.state !== "open")
            return { ok: false, why: "acl_why_state" };
        if (day <= e.closes)
            return { ok: false, why: "sr_why_not_closed" };
        if (opener === witness)
            return { ok: false, why: "sr_why_witness" };
        if (this.people.length && (!this.people.some((p) => p.id === opener) || !this.people.some((p) => p.id === witness)))
            return { ok: false, why: "so_why_role" };
        e.state = "opened";
        e.opener = opener;
        e.witness = witness;
        e.openedAt = day;
        return { ok: true, value: this.received(id).length };
    }
    /** The bids with their prices, only once opened; before that, null for everybody. */
    bids(id) {
        const e = this.event(id);
        if (!e || !["opened", "awarded"].includes(e.state))
            return null;
        return this.received(id).map((x) => { const b = this.sealed.get(`${id}/${x.reg}`); return { reg: x.reg, lines: b.lines, note: b.note, version: x.version, total: this.bidTotal(e, b.lines) }; });
    }
    bidTotal = (e, lines) => e.lines.reduce((s, l, i) => s + mulDiv(l.qty, lines[i].price, 1000), 0);
    /** An evaluator names the suppliers they have a conflict with before scoring; they never score those. */
    declare(id, evaluator, conflictWith) {
        const e = this.event(id);
        if (!e || !["opened"].includes(e.state))
            return { ok: false, why: "acl_why_state" };
        // a conflict once said stays, and what the person had already scored for that supplier no longer counts
        const all = [...new Set([...(e.conflicts[evaluator] ?? []), ...conflictWith.map((k) => this.reg(k)?.id ?? k)])];
        e.conflicts[evaluator] = all;
        e.scores = e.scores.filter((s) => !(s.evaluator === evaluator && all.includes(s.reg)));
        return { ok: true };
    }
    score(id, evaluator, reg, key, score) {
        const e = this.event(id), r = this.reg(reg);
        if (!e || !r || e.state !== "opened")
            return { ok: false, why: "acl_why_state" };
        if (!(evaluator in e.conflicts))
            return { ok: false, why: "sr_why_declare" };
        if (e.conflicts[evaluator].includes(r.id))
            return { ok: false, why: "sr_why_conflict" };
        if (!e.criteria.some((c) => c.key === key))
            return { ok: false, why: "sr_why_criteria" };
        if (!Number.isInteger(score) || score < 0 || score > SOURCING.evaluation.score_max)
            return { ok: false, why: "sr_why_score" };
        if (!this.received(id).some((x) => x.reg === r.id))
            return { ok: false, why: "acl_why_state" };
        e.scores = e.scores.filter((s) => !(s.evaluator === evaluator && s.reg === r.id && s.key === key)).concat({ evaluator, reg: r.id, key, score });
        return { ok: true };
    }
    /** The ranking: price points (price weight x lowest total / own total) plus each criterion's weight x scores / the most they
     *  could be; highest first, ties to the lower price. */
    rank(id) {
        const e = this.event(id), b = this.bids(id);
        if (!e || !b || !b.length)
            return [];
        const low = Math.min(...b.map((x) => x.total));
        return b.map((x) => {
            const pricePoints = mulDiv(e.priceWeight, low, x.total), criteriaPoints = {};
            for (const c of e.criteria) {
                const ss = e.scores.filter((s) => s.reg === x.reg && s.key === c.key);
                criteriaPoints[c.key] = ss.length ? mulDiv(c.weight, ss.reduce((s, y) => s + y.score, 0), ss.length * SOURCING.evaluation.score_max) : 0;
            }
            const points = pricePoints + Object.values(criteriaPoints).reduce((s, v) => s + v, 0);
            return { reg: x.reg, total: x.total, price: x.total, points, pricePoints, criteriaPoints };
        }).sort((a, b2) => b2.points - a.points || a.total - b2.total);
    }
    recommend(id, reg, by, reason = "") {
        const e = this.event(id), r = this.reg(reg);
        if (!e || !r || e.state !== "opened")
            return { ok: false, why: "acl_why_state" };
        const rk = this.rank(id);
        if (!rk.some((x) => x.reg === r.id))
            return { ok: false, why: "acl_why_state" };
        if (rk[0].reg !== r.id && !reason.trim())
            return { ok: false, why: "sr_why_reason_not_best" };
        if (e.conflicts[by]?.includes(r.id))
            return { ok: false, why: "sr_why_conflict_award" };
        e.recommended = { reg: r.id, by, reason: reason.trim() };
        return { ok: true };
    }
    /** Approves the award (an owner or manager who did not recommend it) and makes the purchase agreement at the bid's prices. */
    award(id, who, o) {
        const e = this.event(id);
        if (!e || e.state !== "opened" || !e.recommended)
            return { ok: false, why: "acl_why_state" };
        const bad = this.mayDecide(who, e.recommended.by);
        if (bad)
            return { ok: false, why: bad };
        if (e.conflicts[who]?.includes(e.recommended.reg))
            return { ok: false, why: "sr_why_conflict_award" };
        if (!this.eligible(e.recommended.reg))
            return { ok: false, why: "sr_why_not_eligible" };
        const b = this.bids(id).find((x) => x.reg === e.recommended.reg);
        const a = this.makeAgreement({ kind: o.kind, reg: e.recommended.reg, lines: e.lines.map((l, i) => ({ sku: l.sku, unit: l.unit, price: b.lines[i].price })), from: o.from, to: o.to, cap: o.cap, event: e.id }, e.recommended.by, who);
        if (!a.ok)
            return a;
        e.state = "awarded";
        e.awardedBy = who;
        e.agreement = a.id;
        return a;
    }
    cancel(id, who, reason) {
        const e = this.event(id);
        if (!e || ["awarded", "cancelled"].includes(e.state))
            return { ok: false, why: "acl_why_state" };
        if (!this.boss(who))
            return { ok: false, why: "so_why_role" };
        if (!reason.trim())
            return { ok: false, why: "so_why_reason" };
        e.state = "cancelled";
        e.cancelWhy = reason.trim();
        return { ok: true };
    }
    // ---- purchase agreements, release orders and change orders (PRC-003) -------------------------------------------------------------
    makeAgreement(o, by, approvedBy) {
        if (!SOURCING.agreements.kinds.includes(o.kind))
            return { ok: false, why: "acl_why_state" };
        if (!srcDayOk(o.from) || !srcDayOk(o.to) || o.to < o.from)
            return { ok: false, why: "sr_why_dates" };
        if (o.kind !== "contract" && (o.cap === null || !Number.isInteger(o.cap) || o.cap <= 0))
            return { ok: false, why: "sr_why_cap" };
        if (o.cap !== null && (!Number.isInteger(o.cap) || o.cap <= 0))
            return { ok: false, why: "sr_why_cap" };
        const id = `AGR-${1000 + this.agreements.length + 1}`;
        this.agreements.push({ id, kind: o.kind, reg: o.reg, lines: o.lines, from: o.from, to: o.to, cap: o.cap, used: 0, version: 1, event: o.event, by, approvedBy });
        return { ok: true, id };
    }
    /** An agreement made without an event (a direct contract): asked by one person, approved by an owner or manager who did not ask. */
    directAgreement(o, by, who) {
        const r = this.reg(o.reg);
        if (!r)
            return { ok: false, why: "acl_why_state" };
        const bad = this.mayDecide(who, by);
        if (bad)
            return { ok: false, why: bad };
        if (!this.eligible(r.id))
            return { ok: false, why: "sr_why_not_eligible" };
        if (!o.lines.length || o.lines.some((l) => !l.sku.trim() || !Number.isInteger(l.price) || l.price <= 0))
            return { ok: false, why: "sr_why_lines" };
        return this.makeAgreement({ ...o, reg: r.id, event: null }, by, who);
    }
    inForce = (a, day = this.today()) => a.from <= day && day <= a.to;
    /** A release order against an agreement, at its prices: in force, under its cap and for an eligible supplier only. */
    release(id, lines, due, by, day = this.today()) {
        const a = this.agreement(id);
        if (!a)
            return { ok: false, why: "acl_why_state" };
        if (!this.inForce(a, day))
            return { ok: false, why: "sr_why_not_in_force" };
        if (!this.eligible(a.reg, day))
            return { ok: false, why: "sr_why_not_eligible" };
        if (!srcDayOk(due) || due < day)
            return { ok: false, why: "sr_why_due" };
        if (!lines.length || lines.some((l) => !Number.isInteger(l.qty) || l.qty <= 0))
            return { ok: false, why: "sr_why_lines" };
        const priced = [];
        for (const l of lines) {
            const al = a.lines.find((x) => x.sku === l.sku.trim());
            if (!al)
                return { ok: false, why: "sr_why_not_agreed" };
            priced.push({ sku: al.sku, qty: l.qty, price: al.price });
        }
        const value = priced.reduce((s, l) => s + mulDiv(l.qty, l.price, 1000), 0);
        if (a.cap !== null && a.used + value > a.cap)
            return { ok: false, why: "sr_why_over_cap" };
        const rid = `REL-${1000 + this.releases.length + 1}`;
        a.used += value;
        this.releases.push({ id: rid, agreement: a.id, version: a.version, lines: priced, value, day, due, by, received: [] });
        return { ok: true, id: rid, value };
    }
    /** Goods in against a release order: what was accepted and what was not; used for the scorecard. */
    receiveRelease(id, day, good, bad) {
        const r = this.releases.find((x) => x.id === id);
        if (!r)
            return { ok: false, why: "acl_why_state" };
        if (!srcDayOk(day) || !Number.isInteger(good) || !Number.isInteger(bad) || good < 0 || bad < 0 || good + bad <= 0)
            return { ok: false, why: "sr_why_lines" };
        const ordered = r.lines.reduce((s, l) => s + l.qty, 0), got = r.received.reduce((s, x) => s + x.good + x.bad, 0);
        if (got + good + bad > ordered)
            return { ok: false, why: "sr_why_more_in" };
        r.received.push({ day, good, bad });
        return { ok: true };
    }
    /** A change order (a line's price, the end day or the cap) waits for an owner or a manager who did not ask, with a reason. */
    askChange(id, field, value, by, reason, sku = "") {
        const a = this.agreement(id);
        if (!a)
            return { ok: false, why: "acl_why_state" };
        if (!reason.trim())
            return { ok: false, why: "so_why_reason" };
        if (field === "price" && (!a.lines.some((l) => l.sku === sku) || !Number.isInteger(value) || value <= 0))
            return { ok: false, why: "sr_why_lines" };
        if (field === "to" && (typeof value !== "string" || !srcDayOk(value) || value < a.from))
            return { ok: false, why: "sr_why_dates" };
        if (field === "cap" && value !== null && (!Number.isInteger(value) || value < a.used))
            return { ok: false, why: "sr_why_cap" };
        const cid = `CHG-${1000 + this.changes.length + 1}`;
        this.changes.push({ id: cid, agreement: a.id, field, sku, value, by, reason: reason.trim(), state: "waiting", decidedBy: null });
        return { ok: true, id: cid };
    }
    decideChange(id, yes, who) {
        const c = this.changes.find((x) => x.id === id);
        if (!c || c.state !== "waiting")
            return { ok: false, why: "acl_why_state" };
        const bad = this.mayDecide(who, c.by);
        if (bad)
            return { ok: false, why: bad };
        if (yes && c.field === "cap" && c.value !== null && c.value < this.agreement(c.agreement).used)
            return { ok: false, why: "sr_why_cap" }; // more was ordered since it was asked
        if (yes && c.field === "to" && c.value < this.agreement(c.agreement).from)
            return { ok: false, why: "sr_why_dates" };
        c.state = yes ? "approved" : "rejected";
        c.decidedBy = who;
        if (yes) {
            const a = this.agreement(c.agreement);
            if (c.field === "price")
                a.lines = a.lines.map((l) => (l.sku === c.sku ? { ...l, price: c.value } : l));
            else if (c.field === "to")
                a.to = c.value;
            else
                a.cap = c.value;
            a.version += 1;
        }
        return { ok: true };
    }
    /** Agreements in force that end within the alert days. */
    renewals = (day = this.today()) => this.agreements.filter((a) => a.to >= day && srcDays(day, a.to) <= SOURCING.agreements.renewal_alert_days);
    /** The catalogue: every line of the agreements in force, cheapest first per item. */
    catalogue(day = this.today()) {
        return this.agreements.filter((a) => this.inForce(a, day) && this.eligible(a.reg, day)).flatMap((a) => a.lines.map((l) => ({ sku: l.sku, price: l.price, unit: l.unit, agreement: a.id, reg: a.reg })))
            .sort((x, y) => x.sku.localeCompare(y.sku) || x.price - y.price);
    }
    /** The lowest agreed price for an item today, for a purchase request. */
    priceFor = (sku, day = this.today()) => {
        const l = this.catalogue(day).find((x) => x.sku === sku);
        return l ? { price: l.price, agreement: l.agreement, reg: l.reg } : null;
    };
    // ---- spend, concentration and scorecards (PRC-005) --------------------------------------------------------------------------------
    spend(from, to) {
        const rel = this.releases.filter((r) => r.day >= from && r.day <= to), total = rel.reduce((s, r) => s + r.value, 0);
        const sup = new Map(), item = new Map();
        for (const r of rel) {
            const reg = this.agreement(r.agreement).reg;
            sup.set(reg, (sup.get(reg) ?? 0) + r.value);
            for (const l of r.lines)
                item.set(l.sku, (item.get(l.sku) ?? 0) + mulDiv(l.qty, l.price, 1000));
        }
        const sources = (sku) => new Set(this.agreements.filter((a) => a.from <= to && a.to >= from && a.lines.some((l) => l.sku === sku)).map((a) => a.reg)).size; // agreed at any time in the period
        return {
            total,
            bySupplier: [...sup.entries()].map(([reg, value]) => { const share = total ? mulDiv(value, 10000, total) : 0; return { reg, value, share, flagged: share > SOURCING.spend.concentration_bps }; }).sort((a, b) => b.value - a.value),
            byItem: [...item.entries()].map(([sku, value]) => { const n = sources(sku); return { sku, value, suppliers: n, singleSource: n <= 1 }; }).sort((a, b) => b.value - a.value),
        };
    }
    /** A supplier's scorecard, each part out of 10,000: deliveries on time, goods accepted, bids answered; then weighed. */
    scorecard(key) {
        const r = this.reg(key);
        if (!r)
            return null;
        const rel = this.releases.filter((x) => this.agreement(x.agreement).reg === r.id && x.received.length);
        const deliveries = rel.flatMap((x) => x.received.map((g) => ({ onTime: g.day <= x.due, good: g.good, all: g.good + g.bad })));
        const on_time = deliveries.length ? mulDiv(deliveries.filter((d) => d.onTime).length, 10000, deliveries.length) : 0;
        const all = deliveries.reduce((s, d) => s + d.all, 0), quality = all ? mulDiv(deliveries.reduce((s, d) => s + d.good, 0), 10000, all) : 0;
        const asked = this.events.filter((e) => e.invited.includes(r.id) && e.state !== "draft"), answered = asked.filter((e) => this.receipts.some((x) => x.event === e.id && x.reg === r.id)).length;
        const response = asked.length ? mulDiv(answered, 10000, asked.length) : 0;
        const w = SOURCING.spend.scorecard, overall = mulDiv(on_time, w.on_time, 10000) + mulDiv(quality, w.quality, 10000) + mulDiv(response, w.response, 10000);
        return { on_time, quality, response, overall, deliveries: deliveries.length };
    }
}
