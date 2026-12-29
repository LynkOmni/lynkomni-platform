/** LynkSurvey's global feedback programme (enterprise step 7, Johnny's SRV-01; rules in catalog/feedback.v1.json, read through
 *  ts/src/feedback.generated.ts). Relationship and transaction surveys measured as NPS, CSAT or CES, written by the business in
 *  every language they offer, approved by someone other than their builder, sent within the contact rules, answered at a
 *  branch and added up through the organisation's tree with results hidden below 5 answers (and a second group hidden when the
 *  first could be worked out by subtraction). Every unhappy answer from a customer who agreed to be contacted gets a follow-up
 *  with an owner and a due day; LynkCRM's service desk is a door handed in (fbCasesFor), never brought in as running code, and
 *  without it LynkSurvey keeps the follow-up itself. Scores are whole numbers; results are fbTenths, rounded once, half away from
 *  zero; days are ISO dates. Catch-up 4 (Johnny's SRV-02 to SRV-19) adds attributes rated beside the score and their key drivers,
 *  topics found in comments by the business's own words (a comment's feeling only from its score), customers who may leave (an
 *  estimate on the business's own rules, never an accusation) and action plans for units, approved by someone else. */
import { FEEDBACK } from "./feedback.generated.js";
import { dayNumber, fromDayNumber } from "./books.js";
const FDB = FEEDBACK;
/** The door to LynkCRM's service desk: each case starts as an email conversation in LynkChat's inbox with the customer's comment,
 *  in the reason's category; a customer LynkCRM does not know is refused, and the follow-up stays with LynkSurvey. */
export function fbCasesFor(service, o) {
    return {
        open: (c) => {
            const customer = o.customerOf ? o.customerOf(c.contact) : c.contact;
            const cust = service.customers.find((x) => x.id === customer);
            if (!cust)
                return { ok: false, why: "customer" };
            const at = o.minuteOf(c.day);
            const conv = service.inbox.open("email", customer, cust.org, c.lang, c.reason ?? "other", at);
            if (!conv.ok || !conv.id)
                return { ok: false, why: conv.why ?? "conversation" };
            service.inbox.fromCustomer(conv.id, c.text || c.reason || "-", at);
            const r = service.open({ conv: conv.id, category: (c.reason && o.category[c.reason]) || o.category.other, priority: c.priority, severity: "sev4", lang: c.lang, at });
            return r.ok && r.id ? { ok: true, id: r.id } : { ok: false, why: r.why ?? "case" };
        },
        state: (id) => { const k = service.case(id); return k ? { solved: k.state === "solved" || k.state === "closed", ref: k.ref } : null; },
    };
}
const FB_MIN = FDB.anonymity.min_group;
/** Text as compared for topics: the same letters however they were typed, in one case. */
const fbNorm = (x) => x.normalize("NFKC").toLowerCase();
/** Scripts written without spaces between words: a word in them is found anywhere in a comment. */
const FB_NO_SPACE = new RegExp(`[${FDB.topics.no_space_scripts.map((x) => `\\p{Script=${x}}`).join("")}]`, "u");
/** Whether a comment mentions any of the words: a word in a script written without spaces (or a phrase) anywhere in it, any other
 *  word as a whole word (a word ending in * matches any word that starts with it). */
export function fbMentions(comment, words) {
    const text = fbNorm(comment);
    const tokens = text.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
    return words.some((w0) => {
        const w = fbNorm(w0.trim());
        if (!w)
            return false;
        const stem = w.endsWith("*") ? w.slice(0, -1) : null;
        if (FB_NO_SPACE.test(w) || /\s/.test(w))
            return text.includes(stem ?? w);
        return stem !== null ? tokens.some((t) => t.startsWith(stem)) : tokens.includes(w);
    });
}
/** Whole-number division rounded half away from zero (the one rounding of every result). */
export function fbHalfAway(num, den) { const s = num < 0 ? -1 : 1; return s * Math.floor((2 * Math.abs(num) + den) / (2 * den)); }
const fbZ = FDB.confidence.z_thousandths; // 1960: z = 1.96
/** sqrt(x) rounded to whole fbTenths: x is a margin squared, worked in exact whole numbers up to the one square root. */
const fbTenths = (x) => Math.floor(Math.floor(Math.sqrt(x) * 1e6 + 0.5) / 1e6 + 0.5);
/** The result of good, mid and bad counts: NPS in fbTenths of a point, or the share of good answers in fbTenths of a percent. */
export function fbValue(metric, good, bad, n) {
    return FDB.metrics[metric].result === "net" ? fbHalfAway((good - bad) * 1000, n) : fbHalfAway(good * 1000, n);
}
/** The variance numerator over n^3: NPS (P + D)n - (P - D)^2, a share G(n - G). */
const fbVarNum = (metric, good, bad, n) => FDB.metrics[metric].result === "net" ? (good + bad) * n - (good - bad) ** 2 : good * (n - good);
/** The margin at 95% confidence, in the result's tenths: z * sqrt(variance / n), in whole tenths. */
export function fbMargin(metric, good, bad, n) {
    if (n < 1)
        return null;
    return fbTenths((fbZ * fbZ * fbVarNum(metric, good, bad, n)) / (n ** 3));
}
/** Which parts of a total to hide: below min_group, and when exactly one part is hidden, the next smallest part too. */
export function fbSuppress(counts, totalShown) {
    const out = counts.map((n) => (n > 0 && n < FB_MIN ? "few" : null));
    if (totalShown && out.filter((x) => x === "few").length === 1) {
        let pick = -1;
        counts.forEach((n, i) => { if (out[i] === null && n > 0 && (pick < 0 || n < counts[pick]))
            pick = i; });
        if (pick >= 0)
            out[pick] = "protect";
    }
    return out;
}
export class LiveFeedback {
    cases;
    units = [];
    people = [];
    contacts = [];
    surveys = [];
    invites = [];
    answers = [];
    follows = [];
    log = [];
    topics = [];
    plans = [];
    n = 0;
    constructor(cases = null) {
        this.cases = cases;
    }
    id(p) { this.n += 1; return `${p}-${this.n}`; }
    person(id) { return this.people.find((p) => p.id === id); }
    unit(id) { return this.units.find((u) => u.id === id); }
    survey(id) { return this.surveys.find((s) => s.id === id); }
    follow(id) { return this.follows.find((f) => f.id === id); }
    root() { return this.units.find((u) => u.parent === null); }
    children(id) { return this.units.filter((u) => u.parent === id); }
    /** The unit and everything below it. */
    below(id) {
        const out = new Set([id]);
        let grew = true;
        while (grew) {
            grew = false;
            for (const u of this.units)
                if (u.parent && out.has(u.parent) && !out.has(u.id)) {
                    out.add(u.id);
                    grew = true;
                }
        }
        return out;
    }
    /** The unit at the top of what a person may see, or null for people who see only their own follow-ups. */
    scopeOf(by) {
        const p = this.person(by);
        if (!p)
            return null;
        const sees = FDB.roles[p.role].sees;
        return sees === "all" ? this.root()?.id ?? null : sees === "unit" ? p.unit : null;
    }
    sees(by, unit) { const s = this.scopeOf(by); return s !== null && this.below(s).has(unit); }
    note(by, what, unit, ok, day) { this.log.push({ day, by, what, unit, ok }); }
    // ---- setup ---------------------------------------------------------------------------------------------------------------------
    addUnit(u) {
        if (!FDB.units.kinds.includes(u.kind))
            return { ok: false, why: "kind" };
        if (u.parent === null ? !!this.root() : !this.unit(u.parent))
            return { ok: false, why: "parent" };
        if (this.unit(u.id))
            return { ok: false, why: "exists" };
        this.units.push(u);
        return { ok: true, id: u.id };
    }
    addPerson(p) { if (!(p.role in FDB.roles) || !this.unit(p.unit))
        return { ok: false, why: "person" }; this.people.push(p); return { ok: true, id: p.id }; }
    addContact(c) {
        if (this.unit(c.unit)?.kind !== "branch")
            return { ok: false, why: "branch" };
        this.contacts.push({ ...c, optOut: false, asked: [] });
        return { ok: true, id: c.id };
    }
    /** Don't ask me again: respected at once, for every survey of the programme. */
    optOut(contact) { const c = this.contacts.find((x) => x.id === contact); if (!c)
        return { ok: false, why: "contact" }; c.optOut = true; return { ok: true }; }
    // ---- surveys ---------------------------------------------------------------------------------------------------------------------
    build(by, o) {
        const p = this.person(by);
        if (!p || !FDB.roles[p.role].builds)
            return { ok: false, why: "role" };
        if (!o.name.trim())
            return { ok: false, why: "name" };
        if (!FDB.kinds.includes(o.kind) || !(o.metric in FDB.metrics) || o.metric === "rule")
            return { ok: false, why: "metric" };
        const langs = [...new Set(o.languages)];
        if (!langs.length || langs.length > FDB.survey.max_languages)
            return { ok: false, why: "languages" };
        const id = this.id("svy");
        this.surveys.push({ id, name: o.name.trim(), kind: o.kind, metric: o.metric, languages: langs, texts: Object.fromEntries(langs.map((l) => [l, {}])), anonymous: o.anonymous, state: "draft", builtBy: by, approvedBy: null, created: o.day, attrs: [] });
        return { ok: true, id };
    }
    /** An attribute the customer rates from 1 to 5 beside the score; its question is written in every language like the others. */
    addAttribute(by, survey, attr) {
        const s = this.survey(survey);
        if (!s)
            return { ok: false, why: "survey" };
        const p = this.person(by);
        if (!p || !FDB.roles[p.role].builds)
            return { ok: false, why: "role" };
        if (s.state !== "draft")
            return { ok: false, why: "state" };
        if (!/^[a-z][a-z0-9_]*$/.test(attr) || s.attrs.includes(attr))
            return { ok: false, why: "attribute" };
        if (s.attrs.length >= FDB.attributes.max_per_survey)
            return { ok: false, why: "attributes_limit" };
        s.attrs.push(attr);
        return { ok: true };
    }
    keysOf(s) { return s.anonymous ? FDB.survey.anonymous_keys : FDB.survey.keys; }
    /** Every question the survey asks: its fixed questions and one for each attribute. */
    textKeys(s) { return [...this.keysOf(s), ...s.attrs.map((a) => `attr:${a}`)]; }
    write(by, survey, lang, key, text) {
        const s = this.survey(survey);
        if (!s)
            return { ok: false, why: "survey" };
        const p = this.person(by);
        if (!p || !FDB.roles[p.role].builds)
            return { ok: false, why: "role" };
        if (s.state !== "draft")
            return { ok: false, why: "state" };
        if (!s.languages.includes(lang))
            return { ok: false, why: "language" };
        if (!this.textKeys(s).includes(key))
            return { ok: false, why: s.anonymous && key === "contact_ok" ? "anonymous" : "key" };
        if (!text.trim())
            return { ok: false, why: "text" };
        s.texts[lang][key] = text.trim();
        return { ok: true };
    }
    /** What is still to write before launch: each missing text, and each text whose {placeholders} differ from the first language's. */
    missing(survey) {
        const s = this.survey(survey);
        if (!s)
            return [];
        const marks = (x) => (x ?? "").match(/\{[a-z_]+\}/g)?.sort().join(",") ?? "";
        const first = s.texts[s.languages[0]];
        const out = [];
        for (const l of s.languages)
            for (const k of this.textKeys(s)) {
                const t = s.texts[l]?.[k];
                if (!t)
                    out.push({ lang: l, key: k, why: "missing" });
                else if (first[k] && marks(t) !== marks(first[k]))
                    out.push({ lang: l, key: k, why: "placeholders" });
            }
        return out;
    }
    submit(by, survey) {
        const s = this.survey(survey);
        if (!s)
            return { ok: false, why: "survey" };
        if (s.state !== "draft")
            return { ok: false, why: "state" };
        const p = this.person(by);
        if (!p || !FDB.roles[p.role].builds)
            return { ok: false, why: "role" };
        const m = this.missing(survey);
        if (m.length)
            return { ok: false, why: "translations", value: m.length };
        s.state = "waiting";
        return { ok: true };
    }
    /** Goes live only on the approval of someone other than its builder. */
    approve(by, survey) {
        const s = this.survey(survey);
        if (!s)
            return { ok: false, why: "survey" };
        const p = this.person(by);
        if (!p || !FDB.roles[p.role].approves)
            return { ok: false, why: "role" };
        if (by === s.builtBy)
            return { ok: false, why: "own" };
        if (s.state !== "waiting")
            return { ok: false, why: "state" };
        s.state = "live";
        s.approvedBy = by;
        return { ok: true };
    }
    sendBack(by, survey) {
        const s = this.survey(survey);
        if (!s || s.state !== "waiting")
            return { ok: false, why: "state" };
        const p = this.person(by);
        if (!p || !FDB.roles[p.role].approves)
            return { ok: false, why: "role" };
        s.state = "draft";
        return { ok: true };
    }
    close(by, survey) {
        const s = this.survey(survey);
        if (!s || s.state !== "live")
            return { ok: false, why: "state" };
        const p = this.person(by);
        if (!p || !FDB.roles[p.role].approves)
            return { ok: false, why: "role" };
        s.state = "closed";
        return { ok: true };
    }
    /** The survey's language for a customer: theirs when it is offered, otherwise the survey's first language. */
    langFor(s, lang) { return s.languages.includes(lang) ? lang : s.languages[0]; }
    // ---- invitations -------------------------------------------------------------------------------------------------------------
    /** Why a customer may not be asked on a day, or null when they may. */
    mayAsk(contact, day) {
        if (contact.optOut)
            return "opted_out";
        const d = dayNumber(day);
        if (contact.asked.some((a) => d - dayNumber(a) < FDB.contact.rest_days))
            return "resting";
        if (contact.asked.filter((a) => d - dayNumber(a) < FDB.contact.window_days).length >= FDB.contact.max_in_window)
            return "too_often";
        return null;
    }
    invite(by, survey, contacts, day) {
        const s = this.survey(survey);
        const skipped = {};
        const sent = [];
        if (!s)
            return { ok: false, why: "survey", sent, skipped };
        const p = this.person(by);
        if (!p || !FDB.roles[p.role].builds)
            return { ok: false, why: "role", sent, skipped };
        if (s.state !== "live")
            return { ok: false, why: "state", sent, skipped };
        for (const cid of contacts) {
            const c = this.contacts.find((x) => x.id === cid);
            const why = !c ? "contact" : !this.sees(by, c.unit) ? "scope" : this.mayAsk(c, day);
            if (why || !c) {
                skipped[why ?? "contact"] = (skipped[why ?? "contact"] ?? 0) + 1;
                continue;
            }
            c.asked.push(day);
            const id = this.id("inv");
            this.invites.push({ id, survey, contact: cid, lang: this.langFor(s, c.lang), day, answered: false });
            sent.push(id);
        }
        return { ok: true, sent, skipped };
    }
    /** The questions as the customer sees them, in their language; an anonymous survey never asks to contact them. */
    questions(invite) {
        const v = this.invites.find((i) => i.id === invite);
        const s = v && this.survey(v.survey);
        return v && s ? { ...s.texts[v.lang] } : null;
    }
    // ---- answers ------------------------------------------------------------------------------------------------------------------
    /** An answer from an invitation, or from an open link at a branch. On an anonymous survey it carries nobody. */
    answer(from, a, day) {
        const inv = "invite" in from ? this.invites.find((i) => i.id === from.invite) : undefined;
        if ("invite" in from && !inv)
            return { ok: false, why: "invite" };
        if (inv?.answered)
            return { ok: false, why: "answered" };
        const s = this.survey(inv ? inv.survey : from.survey);
        if (!s)
            return { ok: false, why: "survey" };
        if (s.state !== "live")
            return { ok: false, why: "state" };
        const contact = inv ? this.contacts.find((c) => c.id === inv.contact) : undefined;
        const unit = contact ? contact.unit : from.unit;
        if (this.unit(unit)?.kind !== "branch")
            return { ok: false, why: "branch" };
        const m = FDB.metrics[s.metric];
        if (!Number.isInteger(a.score) || a.score < m.min || a.score > m.max)
            return { ok: false, why: "score" };
        if (a.reason && !FDB.survey.reasons.includes(a.reason))
            return { ok: false, why: "reason" };
        const AT = FDB.attributes;
        if (Object.entries(a.ratings ?? {}).some(([k, v]) => !s.attrs.includes(k) || !Number.isInteger(v) || v < AT.min || v > AT.max))
            return { ok: false, why: "rating" };
        if (s.anonymous && a.contactOk)
            return { ok: false, why: "anonymous" };
        if (!inv && a.contactOk)
            return { ok: false, why: "no_contact" };
        const lang = inv ? inv.lang : this.langFor(s, from.lang);
        if (inv)
            inv.answered = true;
        const id = this.id("ans");
        const ans = { id, survey: s.id, unit, lang, score: a.score, reason: a.reason ?? null, comment: (a.comment ?? "").trim(), day, contact: s.anonymous ? null : contact?.id ?? null, contactOk: !s.anonymous && !!a.contactOk, ratings: { ...(a.ratings ?? {}) } };
        this.answers.push(ans);
        if (ans.contact && ans.contactOk && ans.score <= m.bad_max)
            this.openFollow(ans, m.high_priority_max >= ans.score ? "high" : "normal");
        return { ok: true, id };
    }
    // ---- closing the loop ----------------------------------------------------------------------------------------------------------
    ownerFor(unit) {
        for (let u = this.unit(unit); u; u = u.parent ? this.unit(u.parent) : undefined) {
            const f = this.people.find((p) => p.unit === u.id && p.role === "follow_up") ?? this.people.find((p) => p.unit === u.id && p.role === "unit_lead");
            if (f)
                return f.id;
        }
        return this.people.find((p) => p.role === "cx_lead")?.id ?? this.people.find((p) => p.role === "owner")?.id ?? "";
    }
    leadFor(unit, not) {
        for (let u = this.unit(unit); u; u = u.parent ? this.unit(u.parent) : undefined) {
            const l = this.people.find((p) => p.unit === u.id && (p.role === "unit_lead" || p.role === "cx_lead" || p.role === "owner") && p.id !== not);
            if (l)
                return l.id;
        }
        return null;
    }
    openFollow(a, priority) {
        const id = this.id("fu");
        const f = { id, answer: a.id, survey: a.survey, unit: a.unit, contact: a.contact, owner: this.ownerFor(a.unit), opened: a.day, due: fromDayNumber(dayNumber(a.day) + FDB.loop.due_days),
            state: "open", priority, caseId: null, caseRef: "", caseWhy: null, attempts: [], outcome: null, note: "", told: false, closedBy: null, closedDay: null, escalatedTo: null };
        if (this.cases) {
            const r = this.cases.open({ contact: a.contact, unit: a.unit, lang: a.lang, reason: a.reason, priority, text: a.comment, day: a.day });
            if (r.ok && r.id) {
                f.caseId = r.id;
                f.caseRef = this.cases.state(r.id)?.ref ?? "";
                f.state = "in_case";
            }
            else
                f.caseWhy = r.why ?? "case";
        }
        this.follows.push(f);
    }
    mayFollow(by, f) {
        const p = this.person(by);
        if (!p || !FDB.roles[p.role].follows_up)
            return false;
        return f.owner === by || f.escalatedTo === by || (FDB.roles[p.role].sees !== "own_follow_ups" && this.sees(by, f.unit));
    }
    /** The daily run: follow-ups past their due day go to the unit lead; nothing closes by itself. */
    tick(day) {
        let overdue = 0;
        for (const f of this.follows) {
            if (f.state === "closed" || dayNumber(day) <= dayNumber(f.due))
                continue;
            if (f.state === "open")
                f.state = "overdue";
            if (!f.escalatedTo) {
                f.escalatedTo = this.leadFor(f.unit, f.owner);
                overdue += 1;
            }
        }
        return { overdue };
    }
    attempt(by, id, note, day) {
        const f = this.follow(id);
        if (!f)
            return { ok: false, why: "follow_up" };
        if (!this.mayFollow(by, f))
            return { ok: false, why: "role" };
        if (f.state === "closed")
            return { ok: false, why: "closed" };
        if (!note.trim())
            return { ok: false, why: "note" };
        f.attempts.push({ day, by, note: note.trim() });
        return { ok: true, value: f.attempts.length };
    }
    /** Closed only with an outcome and a note, once the customer was told; could_not_reach needs the logged attempts; a case must be solved first. */
    closeFollow(by, id, o, day) {
        const f = this.follow(id);
        if (!f)
            return { ok: false, why: "follow_up" };
        if (!this.mayFollow(by, f))
            return { ok: false, why: "role" };
        if (f.state === "closed")
            return { ok: false, why: "closed" };
        if (!FDB.loop.outcomes.includes(o.outcome))
            return { ok: false, why: "outcome" };
        if (!o.note.trim())
            return { ok: false, why: "note" };
        if (o.outcome === "could_not_reach") {
            if (f.attempts.length < FDB.loop.attempts_for_unreachable)
                return { ok: false, why: "attempts" };
        }
        else if (!o.told)
            return { ok: false, why: "told" };
        if (f.caseId && this.cases && !this.cases.state(f.caseId)?.solved)
            return { ok: false, why: "case_open" };
        Object.assign(f, { state: "closed", outcome: o.outcome, note: o.note.trim(), told: o.outcome !== "could_not_reach" && o.told, closedBy: by, closedDay: day });
        return { ok: true };
    }
    /** The follow-ups a person works on: their own, those passed to them, and for leads everything in their part. */
    followUpsFor(by) { return this.follows.filter((f) => this.mayFollow(by, f)); }
    // ---- results -------------------------------------------------------------------------------------------------------------------
    pick(surveys, units, from, to) {
        return this.answers.filter((a) => surveys.includes(a.survey) && units.has(a.unit) && (!from || a.day >= from) && (!to || a.day <= to));
    }
    figure(metric, list) {
        const m = FDB.metrics[metric];
        const n = list.length;
        const good = list.filter((a) => a.score >= m.good_min).length, bad = list.filter((a) => a.score <= m.bad_max).length;
        return { n, good, bad, mid: n - good - bad, value: n ? fbValue(metric, good, bad, n) : null, margin: fbMargin(metric, good, bad, n) };
    }
    /** One survey's results (or several of the same measure) for a unit, its parts and its languages; every look is logged. */
    results(by, o, day) {
        const ss = o.surveys.map((x) => this.survey(x));
        const metric = ss[0]?.metric;
        const ok = !!metric && ss.every((s) => s && s.metric === metric) && this.sees(by, o.unit);
        this.note(by, "results", o.unit, ok, day);
        if (!ok || !metric)
            return null;
        const all = this.pick(o.surveys, this.below(o.unit), o.from, o.to);
        const f = this.figure(metric, all);
        const shown = f.n >= FB_MIN;
        const parts = this.children(o.unit).map((u) => ({ u, f: this.figure(metric, this.pick(o.surveys, this.below(u.id), o.from, o.to)) }));
        const hideP = fbSuppress(parts.map((p) => p.f.n), shown);
        const langs = [...new Set(all.map((a) => a.lang))].sort().map((l) => ({ l, f: this.figure(metric, all.filter((a) => a.lang === l)) }));
        const hideL = fbSuppress(langs.map((x) => x.f.n), shown);
        const fig = (unit, x, why) => why ? { unit, n: null, value: null, margin: null, hidden: true, why } : { unit, n: x.n, value: x.value, margin: x.margin, hidden: false, why: null };
        const reasons = FDB.survey.reasons.map((r) => ({ reason: r, n: all.filter((a) => a.reason === r).length })).filter((r) => r.n > 0);
        return {
            metric, ...fig(o.unit, f, shown || f.n === 0 ? null : "few"),
            good: shown ? f.good : null, mid: shown ? f.mid : null, bad: shown ? f.bad : null, reasons: shown ? reasons : [],
            children: parts.map((p, i) => fig(p.u.id, p.f, hideP[i])),
            languages: langs.map((x, i) => ({ lang: x.l, ...fig(o.unit, x.f, hideL[i]) })),
            comments: shown ? all.filter((a) => a.comment).map((a) => a.comment) : [],
        };
    }
    /** Did the result really change between two periods? Only when the difference is bigger than its margin at 95% confidence. */
    compare(by, o, day) {
        const ss = o.surveys.map((x) => this.survey(x));
        const metric = ss[0]?.metric;
        const ok = !!metric && ss.every((s) => s && s.metric === metric) && this.sees(by, o.unit);
        this.note(by, "compare", o.unit, ok, day);
        if (!ok || !metric)
            return null;
        const units = this.below(o.unit);
        const A = this.figure(metric, this.pick(o.surveys, units, ...o.a)), B = this.figure(metric, this.pick(o.surveys, units, ...o.b));
        if (A.n < FB_MIN || B.n < FB_MIN)
            return { a: null, b: null, diff: null, margin: null, real: false };
        const margin = fbTenths(fbZ * fbZ * (fbVarNum(metric, A.good, A.bad, A.n) / A.n ** 3 + fbVarNum(metric, B.good, B.bad, B.n) / B.n ** 3));
        const diff = B.value - A.value;
        return { a: A.value, b: B.value, diff, margin, real: Math.abs(diff) > margin };
    }
    /** The loop for a unit: follow-ups by state and outcome, on time or late, and the unhappy answers no one can be called about (anonymous or no consent) by reason, shown from min_group up. */
    loop(by, unit, day) {
        const ok = this.sees(by, unit);
        this.note(by, "loop", unit, ok, day);
        if (!ok)
            return null;
        const units = this.below(unit);
        const fs = this.follows.filter((f) => units.has(f.unit));
        const outcomes = {};
        for (const f of fs)
            if (f.outcome)
                outcomes[f.outcome] = (outcomes[f.outcome] ?? 0) + 1;
        const silent = this.answers.filter((a) => units.has(a.unit) && !(a.contact && a.contactOk) && a.score <= FDB.metrics[this.survey(a.survey).metric].bad_max);
        const shown = silent.length >= FB_MIN;
        return {
            open: fs.filter((f) => f.state === "open").length, inCase: fs.filter((f) => f.state === "in_case").length, overdue: fs.filter((f) => f.state === "overdue").length,
            closed: fs.filter((f) => f.state === "closed").length, onTime: fs.filter((f) => f.state === "closed" && f.closedDay <= f.due).length, outcomes,
            unreachable: shown ? silent.length : null,
            byReason: shown ? FDB.survey.reasons.map((r) => ({ reason: r, n: silent.filter((a) => a.reason === r).length })).filter((x) => x.n > 0) : [],
        };
    }
    // ---- key drivers (catch-up 4) ------------------------------------------------------------------------------------------------------
    sameMetric(surveys) {
        const ss = surveys.map((x) => this.survey(x));
        const m = ss[0]?.metric;
        return m && ss.every((x) => x && x.metric === m) ? m : null;
    }
    /** Which attributes move the result: for each, the result among high ratings less the result among low ratings (both groups from
     *  min_group), the share rated high, and where it sits. A view, never proof; every look is logged. */
    drivers(by, o, day) {
        const metric = this.sameMetric(o.surveys), ok = !!metric && this.sees(by, o.unit);
        this.note(by, "drivers", o.unit, ok, day);
        if (!ok || !metric)
            return null;
        const all = this.pick(o.surveys, this.below(o.unit), o.from, o.to), AT = FDB.attributes, DR = FDB.drivers;
        const attrs = [...new Set(o.surveys.flatMap((x) => this.survey(x).attrs))];
        const rows = attrs.map((attr) => {
            const rated = all.filter((a) => a.ratings[attr] !== undefined);
            const hi = rated.filter((a) => a.ratings[attr] >= AT.high_min), lo = rated.filter((a) => a.ratings[attr] <= AT.low_max);
            const shownR = rated.length >= FB_MIN;
            const performance = shownR ? fbHalfAway(hi.length * 1000, rated.length) : null;
            const impact = hi.length >= FB_MIN && lo.length >= FB_MIN ? this.figure(metric, hi).value - this.figure(metric, lo).value : null;
            const quadrant = impact === null || performance === null ? null
                : impact >= DR.fix_first_impact ? (performance < DR.good_performance ? "fix_first" : "keep") : performance < DR.good_performance ? "watch" : "less_urgent";
            return { attr, rated: shownR ? rated.length : null, nHigh: hi.length >= FB_MIN ? hi.length : null, nLow: lo.length >= FB_MIN ? lo.length : null, impact, performance, quadrant };
        });
        rows.sort((a, b) => (b.impact ?? -1e9) - (a.impact ?? -1e9) || (a.attr < b.attr ? -1 : 1));
        return { metric, n: all.length, rows };
    }
    // ---- topics in comments (catch-up 4) ----------------------------------------------------------------------------------------------
    /** A topic and its words in each language, written by someone who builds surveys. */
    addTopic(by, o, day) {
        const p = this.person(by);
        if (!p || !FDB.roles[p.role].builds)
            return { ok: false, why: "role" };
        const name = o.name.trim();
        if (!name || this.topics.some((t) => t.name === name))
            return { ok: false, why: "name" };
        if (this.topics.length >= FDB.topics.max_topics)
            return { ok: false, why: "topics_limit" };
        const words = {};
        for (const [l, ws] of Object.entries(o.words)) {
            const kept = ws.map((w) => w.trim()).filter(Boolean);
            if (kept.length)
                words[l] = kept;
        }
        const count = Object.values(words).reduce((n, ws) => n + ws.length, 0);
        if (!count || count > FDB.topics.max_words)
            return { ok: false, why: "words" };
        const id = this.id("top");
        this.topics.push({ id, name, words, by, day });
        return { ok: true, id };
    }
    removeTopic(by, id) {
        const p = this.person(by);
        if (!p || !FDB.roles[p.role].builds)
            return { ok: false, why: "role" };
        if (!this.topics.some((t) => t.id === id))
            return { ok: false, why: "topic" };
        this.topics = this.topics.filter((t) => t.id !== id);
        return { ok: true };
    }
    /** Every word of a topic, in every language: a comment may mix languages, and a survey's language is not always the comment's. */
    wordsOf(t) { return Object.values(t.words).flat(); }
    feeling(metric, score) {
        const m = FDB.metrics[metric];
        return score >= m.good_min ? "positive" : score <= m.bad_max ? "negative" : "neutral";
    }
    /** Each topic in the comments of a unit: how many mention it, their result, how they felt (from their scores) and the comments,
     *  all shown only from min_group mentions and never with a name; and how many comments no topic covers. Every look is logged. */
    topicResults(by, o, day) {
        const metric = this.sameMetric(o.surveys), ok = !!metric && this.sees(by, o.unit);
        this.note(by, "topics", o.unit, ok, day);
        if (!ok || !metric)
            return null;
        const said = this.pick(o.surveys, this.below(o.unit), o.from, o.to).filter((a) => a.comment);
        const rows = this.topics.map((t) => {
            const m = said.filter((a) => fbMentions(a.comment, this.wordsOf(t)));
            if (m.length < FB_MIN)
                return { topic: t.id, name: t.name, n: m.length ? null : 0, value: null, margin: null, hidden: m.length > 0, sentiment: null, comments: [] };
            const f = this.figure(metric, m), sentiment = { positive: 0, neutral: 0, negative: 0 };
            for (const a of m)
                sentiment[this.feeling(metric, a.score)] += 1;
            return { topic: t.id, name: t.name, n: m.length, value: f.value, margin: f.margin, hidden: false, sentiment, comments: m.map((a) => a.comment) };
        });
        rows.sort((a, b) => (b.n ?? -1) - (a.n ?? -1) || a.name.localeCompare(b.name));
        const none = said.filter((a) => !this.topics.some((t) => fbMentions(a.comment, this.wordsOf(t)))).length;
        return { metric, comments: said.length >= FB_MIN ? said.length : null, none: said.length >= FB_MIN && (none === 0 || none >= FB_MIN) ? none : null, rows };
    }
    /** Suggested topics: words (in languages written with spaces) found in at least min_group comments that no topic covers, at least
     *  suggest_min_letters letters long, most found first. Suggestions only: a person decides whether to add them. */
    suggestTopics(by, o, day) {
        const metric = this.sameMetric(o.surveys), ok = !!metric && this.sees(by, o.unit);
        this.note(by, "suggest_topics", o.unit, ok, day);
        if (!ok)
            return null;
        const said = this.pick(o.surveys, this.below(o.unit), o.from, o.to).filter((a) => a.comment);
        const count = new Map();
        for (const a of said) {
            // only words of scripts written with spaces can be told apart; nothing is guessed in the others
            const seen = new Set((fbNorm(a.comment).match(/[\p{L}\p{M}]+/gu) ?? []).filter((w) => !FB_NO_SPACE.test(w) && [...w].filter((c) => /\p{L}/u.test(c)).length >= FDB.topics.suggest_min_letters));
            for (const w of seen)
                if (!this.topics.some((t) => fbMentions(w, this.wordsOf(t))))
                    count.set(w, (count.get(w) ?? 0) + 1);
        }
        return [...count].filter(([, n]) => n >= FB_MIN).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).slice(0, FDB.topics.suggest_max).map(([word, n]) => ({ word, n }));
    }
    // ---- customers who may leave (catch-up 4) ---------------------------------------------------------------------------------------
    /** Customers who agreed to be contacted whose latest answer is bad and either fell by drop_min or more, or whose follow-up is not
     *  closed. An estimate to act on, never an accusation; only for people who follow up for that part; every look is logged. */
    atRisk(by, unit, day) {
        const p = this.person(by), ok = !!p && FDB.roles[p.role].follows_up && this.sees(by, unit);
        this.note(by, "at_risk", unit, ok, day);
        if (!ok)
            return null;
        const units = this.below(unit), out = [];
        const byContact = new Map();
        for (const a of this.answers)
            if (a.contact && units.has(a.unit))
                byContact.set(a.contact, [...(byContact.get(a.contact) ?? []), a]);
        for (const [contact, list] of byContact) {
            const latest = list[list.length - 1], metric = this.survey(latest.survey).metric, m = FDB.metrics[metric];
            if (!latest.contactOk || latest.score > m.bad_max)
                continue;
            const prev = [...list.slice(0, -1)].reverse().find((a) => this.survey(a.survey).metric === metric);
            const drop = !!prev && prev.score - latest.score >= FDB.risk.drop_min[metric];
            const open = this.follows.some((f) => f.answer === latest.id && f.state !== "closed");
            if (drop || open)
                out.push({ contact, unit: latest.unit, day: latest.day, score: latest.score, previous: prev?.score ?? null, why: drop ? "drop" : "open_follow_up" });
        }
        return out.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : a.contact < b.contact ? -1 : 1));
    }
    // ---- action plans (catch-up 4) ---------------------------------------------------------------------------------------------------
    plan(id) { return this.plans.find((x) => x.id === id); }
    mayMake(by, unit) { const p = this.person(by); return !!p && FDB.plans.makers.includes(p.role) && this.sees(by, unit); }
    /** A plan for a unit on one driver, topic or reason, with a target result (in the result's tenths). */
    makePlan(by, o, day) {
        if (!this.mayMake(by, o.unit))
            return { ok: false, why: "role" };
        const metric = this.sameMetric(o.surveys);
        if (!metric)
            return { ok: false, why: "survey" };
        const f = o.focus;
        const known = f.kind === "driver" ? o.surveys.some((x) => this.survey(x).attrs.includes(f.id)) : f.kind === "topic" ? this.topics.some((t) => t.id === f.id) : f.kind === "reason" && FDB.survey.reasons.includes(f.id);
        if (!FDB.plans.focus.includes(f.kind) || !known)
            return { ok: false, why: "focus" };
        if (!o.title.trim())
            return { ok: false, why: "name" };
        const lo = FDB.metrics[metric].result === "net" ? -1000 : 0;
        if (!Number.isInteger(o.target) || o.target < lo || o.target > 1000)
            return { ok: false, why: "target" };
        const id = this.id("plan");
        this.plans.push({ id, unit: o.unit, surveys: [...o.surveys], focus: { ...f }, title: o.title.trim(), target: o.target, state: "draft", by, approvedBy: null, start: null, baseline: null, actions: [], reason: "", closedDay: null, after: null });
        this.note(by, "plan_made", o.unit, true, day);
        return { ok: true, id };
    }
    /** An action with its owner (someone who sees the unit) and its due day, on a plan not yet done. */
    addAction(by, planId, o) {
        const pl = this.plan(planId);
        if (!pl)
            return { ok: false, why: "plan" };
        if (!this.mayMake(by, pl.unit))
            return { ok: false, why: "role" };
        if (!["draft", "active"].includes(pl.state))
            return { ok: false, why: "state" };
        if (pl.actions.length >= FDB.plans.max_actions)
            return { ok: false, why: "actions_limit" };
        if (!o.text.trim())
            return { ok: false, why: "note" };
        if (!this.person(o.owner) || !this.sees(o.owner, pl.unit))
            return { ok: false, why: "owner" };
        if (!/^\d{4}-\d{2}-\d{2}$/.test(o.due))
            return { ok: false, why: "due" };
        const id = this.id("act");
        pl.actions.push({ id, text: o.text.trim(), owner: o.owner, due: o.due, state: "open", doneDay: null, reason: "" });
        return { ok: true, id };
    }
    movePlan(pl, to) { return (FDB.plans.moves[pl.state] ?? []).includes(to); }
    submitPlan(by, planId) {
        const pl = this.plan(planId);
        if (!pl)
            return { ok: false, why: "plan" };
        if (!this.mayMake(by, pl.unit))
            return { ok: false, why: "role" };
        if (!this.movePlan(pl, "waiting"))
            return { ok: false, why: "state" };
        if (!pl.actions.length)
            return { ok: false, why: "actions" };
        pl.state = "waiting";
        return { ok: true };
    }
    /** Someone else who may approve and sees the unit starts the plan; the starting result is the baseline_days before today. */
    approvePlan(by, planId, day) {
        const pl = this.plan(planId);
        if (!pl)
            return { ok: false, why: "plan" };
        if (by === pl.by)
            return { ok: false, why: "own" };
        const p = this.person(by);
        if (!p || !FDB.roles[p.role].approves || !this.sees(by, pl.unit))
            return { ok: false, why: "role" };
        if (!this.movePlan(pl, "active"))
            return { ok: false, why: "state" };
        const metric = this.sameMetric(pl.surveys), d = dayNumber(day);
        const f = this.figure(metric, this.pick(pl.surveys, this.below(pl.unit), fromDayNumber(d - FDB.plans.baseline_days), fromDayNumber(d - 1)));
        Object.assign(pl, { state: "active", approvedBy: by, start: day, baseline: f.n >= FB_MIN ? { n: f.n, value: f.value, margin: f.margin } : { n: f.n, value: null, margin: null } });
        this.note(by, "plan_approved", pl.unit, true, day);
        return { ok: true };
    }
    sendBackPlan(by, planId) {
        const pl = this.plan(planId);
        if (!pl)
            return { ok: false, why: "plan" };
        const p = this.person(by);
        if (!p || !FDB.roles[p.role].approves || !this.sees(by, pl.unit) || by === pl.by)
            return { ok: false, why: "role" };
        if (pl.state !== "waiting")
            return { ok: false, why: "state" };
        pl.state = "draft";
        return { ok: true };
    }
    /** The action's owner or the plan's maker marks it done; dropping one needs a reason. */
    doneAction(by, planId, actionId, day) {
        const pl = this.plan(planId), a = pl?.actions.find((x) => x.id === actionId);
        if (!pl || !a)
            return { ok: false, why: "plan" };
        if (by !== a.owner && by !== pl.by)
            return { ok: false, why: "role" };
        if (pl.state !== "active" || a.state !== "open")
            return { ok: false, why: "state" };
        a.state = "done";
        a.doneDay = day;
        return { ok: true };
    }
    dropAction(by, planId, actionId, reason) {
        const pl = this.plan(planId), a = pl?.actions.find((x) => x.id === actionId);
        if (!pl || !a)
            return { ok: false, why: "plan" };
        if (!this.mayMake(by, pl.unit))
            return { ok: false, why: "role" };
        if (pl.state !== "active" || a.state !== "open")
            return { ok: false, why: "state" };
        if (!reason.trim())
            return { ok: false, why: "reason" };
        a.state = "dropped";
        a.reason = reason.trim();
        return { ok: true };
    }
    /** Open actions past their due day, for the plans a person may see. */
    lateActions(by, day) {
        return this.plans.filter((pl) => pl.state === "active" && this.sees(by, pl.unit)).flatMap((pl) => pl.actions.filter((a) => a.state === "open" && a.due < day).map((a) => ({ plan: pl.id, action: a.id, owner: a.owner, due: a.due })));
    }
    /** Done only when every action is done or dropped; the result since the start is compared with the baseline and its margin. */
    closePlan(by, planId, day) {
        const pl = this.plan(planId);
        if (!pl)
            return { ok: false, why: "plan" };
        if (!this.mayMake(by, pl.unit))
            return { ok: false, why: "role" };
        if (!this.movePlan(pl, "done"))
            return { ok: false, why: "state" };
        if (pl.actions.some((a) => a.state === "open"))
            return { ok: false, why: "actions_open" };
        const metric = this.sameMetric(pl.surveys);
        const B = this.figure(metric, this.pick(pl.surveys, this.below(pl.unit), fromDayNumber(dayNumber(pl.start) - FDB.plans.baseline_days), fromDayNumber(dayNumber(pl.start) - 1)));
        const A = this.figure(metric, this.pick(pl.surveys, this.below(pl.unit), pl.start, day));
        const shown = A.n >= FB_MIN, both = shown && B.n >= FB_MIN;
        const changeMargin = both ? fbTenths(fbZ * fbZ * (fbVarNum(metric, B.good, B.bad, B.n) / B.n ** 3 + fbVarNum(metric, A.good, A.bad, A.n) / A.n ** 3)) : null;
        const diff = both ? A.value - B.value : null;
        Object.assign(pl, { state: "done", closedDay: day, after: { n: A.n, value: shown ? A.value : null, margin: shown ? A.margin : null, diff, changeMargin, real: diff !== null && changeMargin !== null && Math.abs(diff) > changeMargin } });
        this.note(by, "plan_done", pl.unit, true, day);
        return { ok: true };
    }
    dropPlan(by, planId, reason, day) {
        const pl = this.plan(planId);
        if (!pl)
            return { ok: false, why: "plan" };
        if (!this.mayMake(by, pl.unit))
            return { ok: false, why: "role" };
        if (!this.movePlan(pl, "dropped"))
            return { ok: false, why: "state" };
        if (!reason.trim())
            return { ok: false, why: "reason" };
        Object.assign(pl, { state: "dropped", reason: reason.trim(), closedDay: day });
        return { ok: true };
    }
    /** The plans a person may see. */
    plansFor(by) { return this.plans.filter((pl) => this.sees(by, pl.unit)); }
}
