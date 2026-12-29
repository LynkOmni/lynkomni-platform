/** Who may come in, to what and until when (enterprise step 11; catalog/golive.v1.json access and support; SEC-001, ORG-003; Johnny's
 *  PLT-01): people come and go with the organisation's own staff directory, everyone signs in strongly, each access has an end day,
 *  rules about the company, country, amount or network only ever take rights away, every access is reviewed, and LynkOmni's own
 *  support comes in only when asked, approved, for a reason and for minutes. Everything, refusals included, is in a log that shows
 *  any change to it. The staff directory and the organisation's own sign-in are a partner (provider ledger staff_directory): only its
 *  answer, written by the cloud, brings people in or makes that sign-in live. */
import { GOLIVE } from "./golive.generated.js";
import { ENTERPRISE } from "./enterprise.generated.js";
import { ChainLog } from "./chainlog.js";
const TR_ACC = GOLIVE.access, TR_SUP = GOLIVE.support, TR_DAY = 1440;
const TR_BASE = ENTERPRISE.roles.base;
const trYes = (id) => ({ ok: true, ...(id ? { id } : {}) }), trNo = (why) => ({ ok: false, why });
const trIs = (l, x) => l.includes(x);
export class LiveTrust {
    now;
    supporters;
    people = [];
    grants = [];
    rules = [];
    reviews = [];
    support = [];
    log = new ChainLog();
    sso = { state: "off", required: false, ref: null, keeps: null };
    n = 0;
    sessions = new Map();
    /** `supporters` are LynkOmni's own support people; they are never people of the organisation. */
    constructor(now, owner, supporters = []) {
        this.now = now;
        this.supporters = supporters;
        this.people.push({ ...owner, active: true, gone: null });
        this.grants.push({ id: "gr-0", who: owner.id, role: "owner", from: now(), until: Infinity, by: owner.id, ended: null, reviewed: now() });
    }
    note(what, ref, by) { this.log.add(what, ref, by, this.now()); }
    id = (p) => `${p}-${++this.n}`;
    person = (id) => this.people.find((p) => p.id === id);
    live = (g, at = this.now()) => g.ended === null && g.from <= at && at < g.until && this.person(g.who)?.active === true;
    roles = (who) => this.grants.filter((g) => g.who === who && this.live(g)).map((g) => g.role);
    boss = (who) => this.roles(who).some((r) => trIs(GOLIVE.roles.approve, r));
    // ---- signing in ------------------------------------------------------------------------------------------------------------------
    /** Written by the cloud from the directory partner's answer only. */
    ssoAnswer(answer, ref) {
        if (answer === "live" && this.sso.state !== "asked")
            return trNo("gv_why_state");
        this.sso = { ...this.sso, state: answer, ref, ...(answer === "ended" ? { required: false } : {}) };
        this.note(`sso_${answer}`, ref, "partner");
        return trYes();
    }
    askSso(by) { if (!this.roles(by).includes("owner"))
        return trNo("gv_why_role"); if (this.sso.state === "live")
        return trYes(); this.sso.state = "asked"; this.note("sso_asked", "", by); return trYes(); }
    /** Everyone through the organisation's own sign-in, except one owner with a strong factor of their own, so nobody is ever locked out. */
    requireSso(on, keeps, by) {
        if (!this.roles(by).includes("owner"))
            return trNo("gv_why_role");
        if (on && this.sso.state !== "live")
            return trNo("gv_why_sso");
        if (on && !(this.roles(keeps).includes("owner") && this.person(keeps).factors.length))
            return trNo("gv_why_keeps");
        this.sso.required = on;
        this.sso.keeps = on ? keeps : null;
        this.note(on ? "sso_required" : "sso_optional", keeps, by);
        return trYes();
    }
    addFactor(who, factor) { const p = this.person(who); if (!p?.active)
        return trNo("gv_why_person"); if (!trIs(TR_ACC.factors, factor))
        return trNo("gv_why_factor"); if (!p.factors.includes(factor)) {
        p.factors.push(factor);
        this.note("factor", `${who}:${factor}`, who);
    } return trYes(); }
    signIn(who, way) {
        const p = this.person(who), no = (why) => { this.note("sign_in_refused", `${who}:${why}`, who); return trNo(why); };
        if (!p?.active)
            return no("gv_why_person");
        if (!trIs(TR_ACC.factors, way.factor) || (!way.sso && !p.factors.includes(way.factor)))
            return no("gv_why_factor");
        if (way.sso ? this.sso.state !== "live" : this.sso.required && this.sso.keeps !== who)
            return no("gv_why_sso");
        if (!this.roles(who).length)
            return no("gv_why_ended");
        this.sessions.set(who, this.now());
        this.note("signed_in", who, who);
        return trYes();
    }
    signedIn = (who) => this.sessions.has(who) && this.roles(who).length > 0;
    // ---- people from the organisation's own staff directory ---------------------------------------------------------------------------
    /** Changes the directory sent. Someone suspended or removed there is out at once; nothing they did is deleted. */
    directory(changes) {
        if (this.sso.state !== "live")
            return trNo("gv_why_sso");
        for (const c of changes) {
            const p = this.person(c.id);
            if (c.do === "add" || c.do === "update") {
                if (p)
                    Object.assign(p, { name: c.name, entity: c.entity, country: c.country, active: true, gone: null });
                else
                    this.people.push({ id: c.id, name: c.name, entity: c.entity, country: c.country, active: true, factors: [], gone: null });
            }
            else if (p) {
                p.active = false;
                p.gone = this.now();
                this.sessions.delete(c.id);
                if (c.do === "remove")
                    for (const g of this.grants)
                        if (g.who === c.id && g.ended === null)
                            g.ended = this.now();
            }
            this.note(`directory_${c.do}`, c.id, "directory");
        }
        return trYes(String(changes.length));
    }
    // ---- access with an end day, and rules ------------------------------------------------------------------------------------------------
    grant(who, role, days, by) {
        if (!this.boss(by))
            return trNo("gv_why_role");
        if (who === by)
            return trNo("gv_why_own");
        if (!this.person(who)?.active)
            return trNo("gv_why_person");
        if (!(role in TR_BASE))
            return trNo("gv_why_details");
        if (role === "owner" && !this.roles(by).includes("owner"))
            return trNo("gv_why_role");
        if (!Number.isInteger(days) || days < 1 || days > TR_ACC.longest_days)
            return trNo("gv_why_days");
        for (const g of this.grants)
            if (g.who === who && g.ended === null) {
                if (g.role === "owner" && !this.roles(by).includes("owner"))
                    return trNo("gv_why_role");
                g.ended = this.now();
            }
        const id = this.id("gr"), at = this.now();
        this.grants.push({ id, who, role, from: at, until: at + days * TR_DAY, by, ended: null, reviewed: at });
        this.note("access_given", `${who}:${role}:${days}`, by);
        return trYes(id);
    }
    addRule(r, by) {
        if (!this.boss(by))
            return trNo("gv_why_role");
        if (!trIs(ENTERPRISE.areas, r.area) || !trIs(ENTERPRISE.permissions, r.perm) || !trIs(TR_ACC.attributes, r.attribute))
            return trNo("gv_why_details");
        if (r.attribute === "amount" ? !Number.isSafeInteger(r.most) || r.most < 0 : !r.allow.length)
            return trNo("gv_why_details");
        const id = this.id("ru");
        this.rules.push({ ...r, id, by });
        this.note("rule_added", `${id}:${r.area}:${r.perm}:${r.attribute}`, by);
        return trYes(id);
    }
    /** May this person do this, to this? The role gives, the rules only take away, and the answer is written down either way. A rule on
     *  something the request does not say is a no: nothing is guessed. The word "own" allows the person's own company or country. */
    decide(who, area, perm, on = {}) {
        const say = (r) => { this.note(r.ok ? "allowed" : "refused", `${area}:${perm}:${r.why ?? ""}`, who); return r; };
        const p = this.person(who);
        if (!p?.active || !this.signedIn(who))
            return say(trNo("gv_why_signed_out"));
        if (!this.roles(who).some((r) => trIs((TR_BASE[r]?.[area] ?? []), perm)))
            return say(trNo("gv_why_right"));
        for (const r of this.rules) {
            if (r.area !== area || r.perm !== perm)
                continue;
            if (r.attribute === "amount") {
                if (on.amount === undefined || on.amount > r.most)
                    return say(trNo("gv_why_rule"));
                continue;
            }
            const v = on[r.attribute], own = r.attribute === "network" ? undefined : p[r.attribute];
            if (v === undefined || !(r.allow.includes(v) || (r.allow.includes("own") && v === own)))
                return say(trNo("gv_why_rule"));
        }
        return say(trYes());
    }
    // ---- the access review -------------------------------------------------------------------------------------------------------------------
    openReview(by) {
        if (!this.boss(by))
            return trNo("gv_why_role");
        if (this.reviews.some((r) => r.closed === null))
            return trNo("gv_why_review_open");
        const at = this.now(), id = this.id("rv"), items = this.grants.filter((g) => this.live(g)).map((g) => ({ grant: g.id, answer: null, by: null }));
        this.reviews.push({ id, opened: at, due: at + TR_ACC.review_open_days * TR_DAY, by, items, closed: null });
        this.note("review_opened", id, by);
        return trYes(id);
    }
    /** Nobody reviews their own access. Removing it ends it at once. */
    answer(review, grant, keep, by) {
        const r = this.reviews.find((x) => x.id === review && x.closed === null), i = r?.items.find((x) => x.grant === grant), g = this.grants.find((x) => x.id === grant);
        if (!r || !i || !g)
            return trNo("gv_why_missing");
        if (!this.boss(by))
            return trNo("gv_why_role");
        if (g.who === by)
            return trNo("gv_why_own");
        if (g.role === "owner" && (!this.roles(by).includes("owner") || (!keep && this.grants.filter((x) => x.role === "owner" && this.live(x)).length < 2)))
            return trNo("gv_why_role");
        i.answer = keep ? "keep" : "remove";
        i.by = by;
        if (keep)
            g.reviewed = this.now();
        else {
            g.ended = this.now();
            this.sessions.delete(g.who);
        }
        this.note(keep ? "access_kept" : "access_removed", `${g.who}:${g.role}`, by);
        if (r.items.every((x) => x.answer)) {
            r.closed = this.now();
            this.note("review_done", review, by);
        }
        return trYes();
    }
    /** The clock: access nobody answered for by the due day ends (never the last owner's), and support ends on its minute. */
    tick() {
        const at = this.now();
        for (const r of this.reviews)
            if (r.closed === null && at >= r.due) {
                for (const i of r.items)
                    if (!i.answer) {
                        const g = this.grants.find((x) => x.id === i.grant);
                        if (g.role === "owner")
                            continue;
                        i.answer = "remove";
                        i.by = "clock";
                        if (g.ended === null)
                            g.ended = at;
                        this.sessions.delete(g.who);
                        this.note("access_not_answered", `${g.who}:${g.role}`, "clock");
                    }
                if (r.items.every((x) => x.answer)) {
                    r.closed = at;
                    this.note("review_done", r.id, "clock");
                }
            }
        for (const s of this.support)
            if (s.state === "open" && at >= s.ends) {
                s.state = "ended";
                this.note("support_ended", s.id, "clock");
            }
    }
    /** Reviewed: every access people have today was given or kept within the review period, and at least one review is finished. */
    reviewed = () => this.reviews.some((r) => r.closed !== null && this.now() - r.closed <= TR_ACC.review_every_days * TR_DAY) && this.grants.filter((g) => this.live(g)).every((g) => this.now() - g.reviewed <= TR_ACC.review_every_days * TR_DAY);
    // ---- LynkOmni's own support ---------------------------------------------------------------------------------------------------------------
    askSupport(o, by) {
        if (!this.supporters.includes(by))
            return trNo("gv_why_role");
        if (!trIs(TR_SUP.reasons, o.reason) || !o.note.trim())
            return trNo("gv_why_reason");
        if (!o.areas.length || o.areas.some((a) => !trIs(TR_SUP.areas, a)))
            return trNo("gv_why_details");
        if (!Number.isInteger(o.minutes) || o.minutes < 1 || o.minutes > TR_SUP.longest_minutes)
            return trNo("gv_why_minutes");
        const id = this.id("su");
        this.support.push({ id, who: by, reason: o.reason, note: o.note.trim(), areas: [...o.areas], minutes: o.minutes, state: "asked", asked: this.now(), approvedBy: null, opened: null, ends: null, views: [] });
        this.note("support_asked", id, by);
        return trYes(id);
    }
    /** The organisation says yes or no. Fewer minutes may be given, never more. */
    answerSupport(id, yes, minutes, by) {
        const s = this.support.find((x) => x.id === id);
        if (!s || s.state !== "asked")
            return trNo("gv_why_state");
        if (!this.boss(by) || this.supporters.includes(by))
            return trNo("gv_why_role");
        if (yes && (!Number.isInteger(minutes) || minutes < 1 || minutes > s.minutes))
            return trNo("gv_why_minutes");
        s.state = yes ? "approved" : "refused";
        s.approvedBy = by;
        if (yes)
            s.minutes = minutes;
        this.note(yes ? "support_approved" : "support_refused", id, by);
        return trYes();
    }
    openSupport(id, factor, by) {
        const s = this.support.find((x) => x.id === id);
        if (!s || s.state !== "approved")
            return trNo("gv_why_state");
        if (s.who !== by)
            return trNo("gv_why_role");
        if (!trIs(TR_ACC.factors, factor))
            return trNo("gv_why_factor");
        s.state = "open";
        s.opened = this.now();
        s.ends = s.opened + s.minutes;
        this.note("support_opened", id, by);
        return trYes();
    }
    /** Support looks at one record: only while open, only in the areas approved; each look is written down for the organisation. */
    supportLook(id, area, record, by) {
        this.tick();
        const s = this.support.find((x) => x.id === id), no = (why) => { this.note("support_look_refused", `${id}:${area}`, by); return trNo(why); };
        if (!s || s.who !== by || s.state !== "open")
            return no("gv_why_state");
        if (!s.areas.includes(area))
            return no("gv_why_right");
        s.views.push({ at: this.now(), area, record });
        this.note("support_looked", `${id}:${area}:${record}`, by);
        return trYes();
    }
    stopSupport(id, by) {
        const s = this.support.find((x) => x.id === id);
        if (!s || (s.state !== "open" && s.state !== "approved" && s.state !== "asked"))
            return trNo("gv_why_state");
        if (!this.boss(by) && s.who !== by)
            return trNo("gv_why_role");
        s.state = "ended";
        this.note("support_ended", id, by);
        return trYes();
    }
}
