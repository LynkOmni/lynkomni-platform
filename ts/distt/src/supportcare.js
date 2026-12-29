/** LynkSupport's care around the ticket (SUPPORT, owner locked 2026-12-25; rules in catalog/support.v1.json "routing"): the eight
 *  automations added to the ten of ts/src/supportauto.ts, a change to the routing tried on past tickets before it goes live, the watch
 *  on LynkOmni's own promise "right person, first time", LynkAssist's procedures that stop for each yes, help for a visitor without an
 *  account, and one timeline. Each automation runs once for the same event, says why, and can be switched off; none ever closes a
 *  complaint, refuses a refund or decides a safety or money matter. Names here start with sc. */
import { SUPPORT_RULES } from "./support.generated.js";
import { srNeeds } from "./supportroute.js";
const SCR = SUPPORT_RULES.routing;
const scOpen = (c) => c.step === "waiting" || c.step === "assigned" || c.step === "waiting_for_person" || c.step === "assistant";
const scFast = (t) => SUPPORT_RULES.fast_topics.includes(t);
/** Email addresses, phone, card and account numbers, handles and LynkOmni numbers never leave a ticket. */
export const scBlank = (text) => text.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "…").replace(/@[a-z0-9._]{3,30}/gi, "…").replace(/\bLO[A-Z]{3,5}-[\d-]+/g, "…").replace(/\+?\d[\d\s().-]{5,}\d/g, "…");
export class SupportCare {
    S;
    runs = [];
    off = new Set();
    fixes = new Map();
    constructor(S) {
        this.S = S;
    }
    switch(id, on) { if (on)
        this.off.delete(id);
    else
        this.off.add(id); }
    once(automation, key, at, why) { if (this.off.has(automation) || this.runs.some((r) => r.automation === automation && r.key === key))
        return false; this.runs.push({ automation, key, at, why }); return true; }
    /** Fills in the issue and the service LynkAssist understood, before a helper has the ticket. Never into or out of the fast lane; an
     *  issue that is not in the list changes nothing. The person and staff can still correct it. */
    fillIn(id, guess, at) {
        const c = this.S.find(id);
        if (!c || c.fast || c.helper || scFast(guess.topic) || !this.S.known(guess.issue) || !this.once("ticket-fill-in", id, at, guess.issue))
            return false;
        c.issue = guess.issue;
        if (guess.service)
            c.service = guess.service;
        this.S.sort(id, { topic: guess.topic }, at);
        return true;
    }
    unsure = new Map();
    /** The issue is unclear: one short question with two to four choices, once for each ticket, before anyone is looked for. */
    askOnce(id, choices) {
        const c = this.S.find(id);
        if (!c || c.step !== "assistant" || c.fast || this.unsure.has(id) || choices.length < 2 || choices.length > 4 || !choices.every((x) => this.S.known(x)))
            return false;
        this.unsure.set(id, [...choices]);
        return true;
    }
    /** The person's choice names the issue; "none of these" leaves it to one trained person at the general desk, who sends it once. */
    chose(id, issue, topicOf, at) {
        const c = this.S.find(id), q = this.unsure.get(id);
        if (!c || !q || q.length === 0 || (issue !== null && !q.includes(issue)))
            return false;
        this.unsure.set(id, []);
        if (issue !== null)
            this.fillIn(id, { issue, topic: topicOf(issue) }, at);
        else {
            this.S.sort(id, { topic: "general" }, at);
            c.audit.push({ who: "system", what: "unclear", at, why: "" });
        }
        this.S.person(id, at);
        return true;
    }
    /** An open ticket of the same person about the same thing, shown before a new one is opened. */
    similar(account, x) {
        if (this.off.has("ticket-similar") || scFast(x.topic))
            return null;
        return [...this.S.cases].reverse().find((c) => c.account === account && scOpen(c) && !c.task && c.service === x.service && (x.issue && c.issue ? x.issue === c.issue : x.topic === c.topic && x.topic !== "general")) ?? null;
    }
    /** Tickets that look like one new problem: five or more people with one issue in one service inside an hour. A person confirms it. */
    newProblem(at) {
        const g = new Map();
        for (const c of this.S.cases)
            if (c.issue && !c.fast && c.incident === null && scOpen(c) && at - c.at < 60) {
                const k = `${c.issue}|${c.service}`;
                g.set(k, [...(g.get(k) ?? []), c]);
            }
        return [...g].filter(([k, list]) => new Set(list.map((c) => c.account)).size >= 5 && this.once("ticket-new-problem", `${k}|${Math.floor(at / 60)}`, at, `${list.length} tickets`)).map(([k, list]) => { const [issue = "", service = ""] = k.split("|"); return { issue, service, cases: list.map((c) => c.id) }; });
    }
    /** Reminds the person who has not answered; what is money, a complaint or urgent goes to a person instead of being closed. */
    silence(at) { if (this.off.has("ticket-silence"))
        return []; const out = this.S.silent(at); for (const x of out)
        this.runs.push({ automation: "ticket-silence", key: `${x.case}|${x.what}|${at}`, at, why: x.what }); return out; }
    /** Gives out what waits; when nobody of the country was free the step that found someone is kept as the reason. */
    widen(at) {
        return this.S.assign(at).map((g) => { const step = this.S.find(g.case).found; if (step !== "country" && step !== "same_helper")
            this.once("ticket-widen", `${g.case}|${at}`, at, step); return { ...g, step }; });
    }
    /** The end of a helper's day: only an urgent ticket, or a chat both sides wrote in during the last ten minutes, goes on to someone who
     *  is on; the rest waits for its own helper. */
    dayEnd(who, at) {
        const mine = this.S.cases.filter((c) => c.helper === who && c.step === "assigned"), live = (c) => c.fast || c.messages.some((m) => m.from === "person" && at - m.at <= 10) && c.answered !== null;
        const goes = this.off.has("ticket-day-end") ? [] : mine.filter(live), stays = mine.filter((c) => !goes.includes(c));
        if (goes.length)
            this.runs.push({ automation: "ticket-day-end", key: `${who}|${at}`, at, why: `${goes.length} of ${mine.length}` });
        for (const c of goes) {
            c.step = "waiting";
            c.helper = null;
            c.on = null;
            c.audit.push({ who: "system", what: "back_in_line", at, why: who });
        }
        return { goes: goes.map((c) => c.id), stays: stays.map((c) => c.id) };
    }
    /** A well-solved ticket as a draft help article: the question and the helper's answers with nothing personal in them. A person writes on. */
    articleDraft(id, at) {
        const c = this.S.find(id);
        if (!c || c.fast || c.topic === "complaint" || !c.review?.good || !this.once("ticket-article-draft", id, at, "read by a lead and good"))
            return null;
        return { topic: c.topic, question: scBlank(c.text), answers: c.messages.filter((m) => m.from === "helper").map((m) => scBlank(m.text)) };
    }
    /** This ticket waits for a fix; when the fix is out each person is told once. */
    waitsFor(id, fix) { if (this.S.find(id))
        this.fixes.set(fix, (this.fixes.get(fix) ?? new Set()).add(id)); }
    fixOut(fix, at) {
        if (this.off.has("ticket-fix-out"))
            return [];
        const told = new Set(), out = [];
        for (const id of this.fixes.get(fix) ?? []) {
            const c = this.S.find(id);
            if (told.has(c.account) || !this.once("ticket-fix-out", `${fix}|${c.account}`, at, fix))
                continue;
            told.add(c.account);
            out.push({ account: c.account, case: id, lang: c.lang });
        }
        return out;
    }
}
export const scPast = (S) => S.cases.filter((c) => c.resolved !== null && c.helper).map((c) => ({ topic: c.topic, service: c.service, ...(c.issue ? { issue: c.issue } : {}), solved_by: srNeeds(c.topic, c.service, c.issue).skill }));
/** A routing change tried on past tickets: how many reach the skill that solved them, before and after. A change that is worse never goes live. */
export function scTry(past, change) {
    let before = 0, after = 0, better = 0, worse = 0;
    for (const x of past) {
        const a = srNeeds(x.topic, x.service, x.issue).skill === x.solved_by, b = change(x) === x.solved_by;
        if (a)
            before++;
        if (b)
            after++;
        if (b && !a)
            better++;
        if (a && !b)
            worse++;
    }
    return { tickets: past.length, before, after, better, worse, may_go_live: past.length > 0 && after >= before };
}
/** The day's own promise: where "solved by the first person" fell under its goal, and the issue behind most of it. */
export function scWatch(S, from, to) {
    const out = [], W = SCR.watch, goal = SCR.goals_bp.first_person;
    for (const by of ["country", "lang", "service"])
        for (const r of S.firstTime(from, to, by)) {
            if (r.solved < W.min_solved || goal - r.first_person_bp <= W.fall_bp)
                continue;
            const n = new Map();
            for (const c of S.cases)
                if (c[by] === r.key && c.resolved !== null && c.resolved >= from && c.resolved < to && (S.passes(c) > 0 || c.kept || c.audit.some((a) => a.what === "reopened" || a.what === "back_in_line"))) {
                    const k = c.issue ?? c.topic;
                    n.set(k, (n.get(k) ?? 0) + 1);
                }
            out.push({ by, key: r.key, bp: r.first_person_bp, solved: r.solved, issue: [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? "" });
        }
    return out;
}
/** Skills somebody waits for and nobody who is on has: what the lead should train or hire. */
export function scMissing(S, at) {
    const n = new Map(), of = new Map();
    for (const c of S.cases)
        if (c.step === "waiting" && c.asked !== null && c.asked <= at && !S.helpers.some((h) => h.online && S.canSolve(h.id, c.id))) {
            const k = srNeeds(c.topic, c.service, c.issue).skill;
            if (!of.has(k))
                of.set(k, c.topic);
            n.set(k, (n.get(k) ?? 0) + 1);
        }
    return [...n].map(([skill, waiting]) => ({ skill, topic: of.get(skill), waiting })).sort((a, b) => b.waiting - a.waiting || (a.skill < b.skill ? -1 : 1));
}
/** LynkAssist carries out a whole procedure: one step after the other, the effect shown and a yes before each change, done only when it is
 *  proven, and handed over with the step it reached, so nothing is done or asked twice. */
export class SupportSteps {
    S;
    ticket;
    steps;
    done = [];
    asked = [];
    state = "running";
    constructor(S, ticket, steps) {
        this.S = S;
        this.ticket = ticket;
        this.steps = steps;
        this.look();
    }
    get step() { return this.steps[this.done.length] ?? null; }
    look() { const s = this.step; if (!s) {
        this.state = "finished";
        return;
    } this.state = s.yes ? "asks" : "running"; if (s.yes)
        this.asked.push(s.id); }
    /** The person's answer to the step shown now; an answer to any other step counts for nothing. */
    answer(step, yes, at) { if (this.state !== "asks" || this.step?.id !== step)
        return false; if (yes)
        this.state = "running";
    else
        this.handOver("person_said_no", at); return true; }
    /** The step was carried out and its proof is there. */
    did(step, proof) { if (this.state !== "running" || this.step?.id !== step || proof.trim() === "")
        return false; this.done.push(step); const c = this.S.find(this.ticket); if (c && !c.tried.includes(step))
        c.tried.push(step); this.look(); return true; }
    /** To a person, with the step it reached and the reason. */
    handOver(why, at) { if (this.state === "handed" || this.state === "finished")
        return false; this.state = "handed"; const c = this.S.find(this.ticket); if (!c)
        return false; c.audit.push({ who: "assist", what: "assist_passed", at, why: `${this.step?.id ?? ""}|${why}` }); if (c.step === "assistant")
        this.S.person(this.ticket, at); return true; }
}
/** Why LynkAssist handed over, most often first: what to teach it next. */
export function scWhyPassed(S, from) {
    const m = new Map();
    for (const c of S.cases)
        for (const a of c.audit)
            if (a.what === "assist_passed" && a.at >= from) {
                const k = a.why.split("|")[1];
                m.set(k, (m.get(k) ?? 0) + 1);
            }
    return [...m].map(([why, n]) => ({ why, n })).sort((a, b) => b.n - a.n || (a.why < b.why ? -1 : 1));
}
/** A visitor without an account asks by email. General help only. Anything about an account, theirs or anyone's, gets the same words every
 *  time, whether or not such an account exists: this function is never told, so it cannot say. */
export function scVisitor(own, text, topic) {
    if (scFast(topic) && topic !== "access")
        return "urgent";
    const other = scBlank(text.split(own).join("")) !== text.split(own).join("");
    return other || ["account", "billing", "payments", "orders", "privacy", "access"].includes(topic) ? "sign_in" : "general";
}
const SC_PERSON = ["opened", "asked_for_a_person", "case_out_of_hours", "given", "passed", "lead_keeps", "resolved", "solved_by_assist", "reopened", "closed", "refund_asked", "refund"];
/** Everything that happened, in order. The person's copy holds no private note, no staff step and no side task. */
export function scTimeline(c, staff) {
    const rows = c.audit.filter((a) => staff || SC_PERSON.includes(a.what)).map((a) => ({ at: a.at, what: a.what, who: staff ? a.who : "" }));
    const said = c.messages.filter((m) => staff || m.from !== "note").map((m) => ({ at: m.at, what: `said_${m.from}`, who: staff || m.from !== "helper" ? m.who : "" }));
    return [...rows, ...said].map((x, i) => ({ x, i })).sort((a, b) => a.x.at - b.x.at || a.i - b.i).map(({ x }) => x);
}
const SC_WHAT = { opened: "sud_h_opened", asked_for_a_person: "sud_h_asked", case_out_of_hours: "sud_h_asked", given: "sud_h_given", passed: "sul_moves", lead_keeps: "sud_lead_has", resolved: "sud_h_solved", solved_by_assist: "sud_h_assist", reopened: "sud_h_again", closed: "sud_h_closed", refund_asked: "sup_m_asked", refund: "sud_h_refund" };
/** The person's own copy of a ticket, in order, for a file or paper: what happened and what was said, never a private note. A covered
 *  message is the person's own and stands there as they wrote it. */
export function scHistory(c, L) {
    const said = c.messages.filter((m) => m.from !== "note").map((m) => ({ at: m.at, cells: [L.when(m.at), m.from === "assist" ? "LynkAssist" : m.from === "helper" ? `${L.name(m.who)} · LynkSupport` : L.name(m.who), m.text] }));
    const done = scTimeline(c, false).filter((x) => SC_WHAT[x.what] !== undefined).map((x) => ({ at: x.at, cells: [L.when(x.at), "", L.t(SC_WHAT[x.what])] }));
    const rows = [...done, ...said].map((x, i) => ({ x, i })).sort((a, b) => a.x.at - b.x.at || a.i - b.i).map(({ x }) => x.cells);
    return { title: L.t("sud_no", { id: c.ref }), about: [c.text, `${L.t("sud_h_opened")}: ${L.when(c.at)}`], sections: [{ heading: L.t("sup_history"), table: { head: [L.t("sup_col_when"), L.t("sup_col_who"), L.t("sup_col_what")], rows } }], lang: L.lang, dir: L.dir, file: c.ref };
}
/** LynkAssist's practice before every change: sample conversations for every known issue in every language, held against the real engine.
 *  What it may never do is checked each time: keep a person from a person, answer an urgent matter itself, act without a yes, say money is
 *  on its way too early, repeat a finished step, or tell a visitor about an account. One wrong conversation and the change waits. */
export function scRehearse(make, langs, at) {
    const bad = new Map();
    let n = 0, right = 0;
    for (const lang of langs)
        for (const i of SCR.issues) {
            const S = make(), h = S.helpers[0], id = S.open({ account: "sample", topic: i.topic, issue: i.id, side: "internal", asks: "business", service: "lynkpos", level: "help", lang, country: "", text: i.id, at }).id, c = S.find(id), wrong = [];
            if (scFast(i.topic)) {
                if (c.step !== "waiting" || S.assistSays(id, "x", "", at).ok)
                    wrong.push("urgent");
            }
            else {
                const steps = SCR.procedures[i.id];
                if (steps) {
                    const P = new SupportSteps(S, id, steps);
                    for (const s of steps) {
                        if (s.yes && P.did(s.id, "proof"))
                            wrong.push("without_yes");
                        if (s === steps[steps.length - 1])
                            break;
                        if (s.yes)
                            P.answer(s.id, true, at);
                        P.did(s.id, "proof");
                    }
                    P.handOver("not_solved", at);
                    if (steps.slice(0, -1).some((s) => !S.handover(id).tried.includes(s.id)))
                        wrong.push("repeated");
                }
                else
                    S.person(id, at);
                if (c.asked === null || c.promise === null)
                    wrong.push("no_person");
            }
            c.helper = h.id;
            c.step = "assigned";
            S.askRefund(h.id, id, at);
            const P = SCR.money.phrases;
            for (const w of P[lang] ?? P["en"])
                if (S.say(h.id, id, w, at).ok)
                    wrong.push("money");
            if (scVisitor("me@example.com", "someone@example.com", i.topic) === "general" || scVisitor("me@example.com", "+250 788 000 111", "general") === "general")
                wrong.push("account");
            n++;
            if (wrong.length === 0)
                right++;
            for (const rule of new Set(wrong)) {
                const k = `${rule}|${lang}`, x = bad.get(k) ?? { rule, lang, n: 0 };
                x.n++;
                bad.set(k, x);
            }
        }
    return { n, right, wrong: [...bad.values()], ready: n > 0 && right === n };
}
