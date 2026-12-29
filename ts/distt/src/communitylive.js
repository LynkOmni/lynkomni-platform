/** LynkCRM's moderated community (enterprise step 11, Johnny's CRM-08B, requirement PRT-002; rules in catalog/service.v1.json
 *  community): customers and partners ask and answer in spaces the organisation opens. A space is moderated before (nothing shows
 *  until a moderator who did not write it shows it) or after (a post shows at once and waits in the moderators' list). A post with
 *  an email address or a phone, card or account number is refused before it is kept and checked again whenever it is shown. A
 *  report never hides a post by itself and is settled by a moderator who neither wrote the post nor reported it. A best answer
 *  becomes a knowledge article draft through the service desk's door, and a private matter moves to a support case through it. */
import { SERVICE } from "./service.generated.js";
const CM = SERVICE.community;
/** The private details a text holds: an email address, or a run of digits long enough to be a phone, card or account number. */
export function cmPrivate(text) {
    const found = [];
    if (/[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}/.test(text))
        found.push("email");
    if (text.split(/[^\d\s().+\-]+/).some((run) => run.replace(/\D/g, "").length >= CM.number_digits))
        found.push("number");
    return found;
}
export class LiveCommunity {
    people;
    member;
    desk;
    now;
    spaces = [];
    posts = [];
    reports = [];
    log = [];
    /** How many posts were refused for private details: a count only, the words are never kept. */
    refused = 0;
    n = 0;
    constructor(people, member, desk, now) {
        this.people = people;
        this.member = member;
        this.desk = desk;
        this.now = now;
    }
    role = (who) => this.people.find((p) => p.id === who)?.role ?? "";
    mods = (who) => CM.moderate.includes(this.role(who));
    note(what, ref, by) { this.log.push({ at: this.now(), what, ref, by }); }
    space = (id) => this.spaces.find((s) => s.id === id);
    post = (id) => this.posts.find((p) => p.id === id);
    /** A member reads a space when its audience takes their kind; the organisation's own people read every space. */
    mayRead(who, s) {
        const m = this.member(who);
        return !!m && (m.kind === "staff" || s.audience === "everyone" || (s.audience === "customers" && m.kind === "customer") || (s.audience === "partners" && m.kind === "partner"));
    }
    openSpace(o, by) {
        if (!CM.open_space.includes(this.role(by)))
            return { ok: false, why: "fa_why_role" };
        if (!/^[a-z0-9-]{2,24}$/.test(o.id) || this.space(o.id) || !o.name.trim())
            return { ok: false, why: "cu_why_space" };
        if (!CM.audiences.includes(o.audience) || !CM.moderation.includes(o.moderation))
            return { ok: false, why: "cu_why_space" };
        this.spaces.push({ id: o.id, name: o.name.trim(), audience: o.audience, moderation: o.moderation, by });
        this.note("space_opened", o.id, by);
        return { ok: true, id: o.id };
    }
    write(s, of, by, title, text) {
        if (!this.mayRead(by, s))
            return { ok: false, why: "fa_why_role" };
        const t = title.trim(), x = text.trim();
        if ((!of && (!t || [...t].length > CM.title_max)) || !x || [...x].length > CM.text_max)
            return { ok: false, why: "cu_why_text" };
        if (cmPrivate(`${t}\n${x}`).length) {
            this.refused++;
            this.note("refused_private", s.id, by);
            return { ok: false, why: "cu_why_private" };
        }
        const id = `CQ-${1000 + ++this.n}`;
        this.posts.push({ id, space: s.id, of, by, title: t, text: x, state: s.moderation === "before" ? "held" : "shown", at: this.now(), looked: null, decidedBy: null, reason: "", best: false, article: "", caseRef: "" });
        this.note(of ? "answered" : "asked", id, by);
        return { ok: true, id };
    }
    ask(spaceId, by, title, text) {
        const s = this.space(spaceId);
        return s ? this.write(s, "", by, title, text) : { ok: false, why: "cu_why_space" };
    }
    /** An answer to a question that shows. */
    answer(questionId, by, text) {
        const q = this.post(questionId), s = q && this.space(q.space);
        if (!q || !s || q.of || q.state !== "shown" || q.caseRef)
            return { ok: false, why: "fa_why_state" };
        return this.write(s, q.id, by, "", text);
    }
    /** What waits for the moderators: held posts, and shown posts of after-moderation spaces nobody has looked at yet. */
    queue() { return this.posts.filter((p) => p.state === "held" || (p.state === "shown" && !p.looked && this.space(p.space)?.moderation === "after")); }
    /** A moderator shows a held post, or marks a shown one as looked at. Never their own post, and never with private details. */
    show(postId, by) {
        const p = this.post(postId);
        if (!p || p.state === "removed" || (p.state === "shown" && p.looked))
            return { ok: false, why: "fa_why_state" };
        if (!this.mods(by))
            return { ok: false, why: "fa_why_role" };
        if (p.by === by)
            return { ok: false, why: "acl_why_own" };
        if (cmPrivate(`${p.title}\n${p.text}`).length)
            return { ok: false, why: "cu_why_private" };
        const was = p.state;
        p.state = "shown";
        p.looked = by;
        p.decidedBy = by;
        this.note(was === "held" ? "shown" : "looked", p.id, by);
        return { ok: true, id: p.id };
    }
    /** A moderator removes a post with a reason from the register; its answers go with a removed question. */
    remove(postId, reason, by) {
        const p = this.post(postId);
        if (!p || p.state === "removed")
            return { ok: false, why: "fa_why_state" };
        if (!this.mods(by))
            return { ok: false, why: "fa_why_role" };
        if (p.by === by)
            return { ok: false, why: "acl_why_own" };
        if (!CM.remove_reasons.includes(reason))
            return { ok: false, why: "acl_why_reason" };
        for (const x of [p, ...this.posts.filter((a) => a.of === p.id)]) {
            if (x.state !== "removed") {
                x.state = "removed";
                x.decidedBy = by;
                x.reason = reason;
                x.best = false;
            }
        }
        this.note("removed", p.id, by);
        return { ok: true, id: p.id };
    }
    /** Anyone who may read a shown post reports it once, with a reason. Nothing is hidden by a report. */
    report(postId, by, reason, note = "") {
        const p = this.post(postId), s = p && this.space(p.space);
        if (!p || !s || p.state !== "shown" || !this.mayRead(by, s))
            return { ok: false, why: "fa_why_state" };
        if (p.by === by || this.reports.some((r) => r.post === postId && r.by === by))
            return { ok: false, why: "cu_why_reported" };
        if (!CM.report_reasons.includes(reason))
            return { ok: false, why: "acl_why_reason" };
        const id = `CR-${1000 + ++this.n}`;
        this.reports.push({ id, post: postId, by, reason, note: cmPrivate(note).length ? "" : note.trim(), at: this.now(), outcome: "", settledBy: null, why: "" });
        this.note("reported", id, "member");
        return { ok: true, id };
    }
    openReports() { return this.reports.filter((r) => !r.outcome); }
    /** A moderator who neither wrote the post nor reported it settles a report: the post is kept, or removed with a reason. */
    settle(reportId, outcome, by, why = "") {
        const r = this.reports.find((x) => x.id === reportId), p = r && this.post(r.post);
        if (!r || !p || r.outcome)
            return { ok: false, why: "fa_why_state" };
        if (!this.mods(by))
            return { ok: false, why: "fa_why_role" };
        if (p.by === by || r.by === by)
            return { ok: false, why: "acl_why_own" };
        if (!CM.report_outcomes.includes(outcome))
            return { ok: false, why: "fa_why_state" };
        if (outcome === "removed") {
            if (!CM.remove_reasons.includes(why))
                return { ok: false, why: "acl_why_reason" };
            if (p.state !== "removed") {
                const x = this.remove(p.id, why, by);
                if (!x.ok)
                    return x;
            }
        }
        else if (p.state === "shown" && !p.looked)
            p.looked = by;
        r.outcome = outcome;
        r.settledBy = by;
        r.why = why;
        this.note("report_settled", r.id, by);
        return { ok: true, id: r.id };
    }
    /** The asker or a moderator marks one shown answer as the best; marking another moves it. */
    best(answerId, by) {
        const a = this.post(answerId), q = a && this.post(a.of);
        if (!a || !q || a.state !== "shown")
            return { ok: false, why: "fa_why_state" };
        if (q.by !== by && !this.mods(by))
            return { ok: false, why: "fa_why_role" };
        if (a.by === by && q.by !== by)
            return { ok: false, why: "acl_why_own" }; // a moderator never crowns their own answer
        for (const x of this.posts)
            if (x.of === q.id)
                x.best = x.id === a.id;
        this.note("best_answer", a.id, by);
        return { ok: true, id: a.id };
    }
    /** A moderator makes a shown best answer into a knowledge article draft, once. The article then follows the knowledge rules. */
    toArticle(answerId, by) {
        const a = this.post(answerId), q = a && this.post(a.of);
        if (!a || !q || !a.best || a.state !== "shown" || q.state !== "shown" || a.article)
            return { ok: false, why: "fa_why_state" };
        if (!this.mods(by))
            return { ok: false, why: "fa_why_role" };
        if (cmPrivate(`${q.title}\n${q.text}\n${a.text}`).length)
            return { ok: false, why: "cu_why_private" };
        const r = this.desk.draftArticle(by, q.title, `${q.text}\n\n${a.text}`);
        if (!r.ok || !r.id)
            return { ok: false, why: "fa_why_role" };
        a.article = r.id;
        this.note("article_drafted", a.id, by);
        return { ok: true, id: r.id };
    }
    /** A question that needs private details continues as a support case, once; the community shows only that it went private. */
    toCase(questionId, by) {
        const q = this.post(questionId);
        if (!q || q.of || q.state !== "shown" || q.caseRef)
            return { ok: false, why: "fa_why_state" };
        if (!this.mods(by))
            return { ok: false, why: "fa_why_role" };
        const r = this.desk.openCase(by, q.by, q.title);
        if (!r.ok || !r.ref)
            return { ok: false, why: "fa_why_state" };
        q.caseRef = r.ref;
        this.note("moved_to_case", q.id, by);
        return { ok: true, id: r.ref };
    }
    seen(p, who) {
        return { id: p.id, space: p.space, title: p.title, text: p.text, by: this.member(p.by)?.display ?? "", mine: p.by === who, state: p.state, best: p.best, inPrivate: !!p.caseRef,
            answers: this.posts.filter((a) => a.of === p.id && (a.state === "shown" || (a.state === "held" && a.by === who))).sort((x, y) => Number(y.best) - Number(x.best) || x.at - y.at).map((a) => this.seen(a, who)) };
    }
    /** The community as one member sees it: shown questions of the spaces they may read, and their own posts still held. Removed
     *  posts, other people's held posts, reports and who reported are never in it. */
    feed(who) {
        return this.posts.filter((p) => !p.of && (p.state === "shown" || (p.state === "held" && p.by === who)) && this.space(p.space) && this.mayRead(who, this.space(p.space)))
            .sort((a, b) => b.at - a.at).map((p) => this.seen(p, who));
    }
}
