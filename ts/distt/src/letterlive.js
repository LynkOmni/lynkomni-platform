/** LynkLetter's engine (catch-up 9, 2026-12-22; rules in catalog/letter.v1.json, read through ts/src/letter.generated.ts).
 *  LynkOmni's own newsletter, written and sent only by LynkOmni staff to people who asked for it. A reader is only a vault
 *  reference (ref): the address never appears here. Nobody is on a list until they confirm by email (double opt-in), no list is
 *  imported, and an unsubscribe, complaint or hard bounce is undone only by the person signing up again. An issue is written by
 *  one person, approved by an editor who did not write it, tested to the staff test list on its current version and sent from
 *  the sending domain only while SPF, DKIM and DMARC are found. Each reader gets it in their language (English kept and said
 *  when the translation failed its checks), never in their quiet hours and never twice in one of their days. No open pixels and
 *  no click redirects: results are delivered, bounced, unsubscribed, complaints and visits to LynkOmni's own pages carrying the
 *  letter's tag, each hidden below 5. A subject test picks its winner only by those visits. Times are whole milliseconds since
 *  1970 and time zones whole minutes; nothing here is a decimal. */
import { LETTER } from "./letter.generated.js";
import { BLOG, BLOG_COMPETITORS, BLOG_RETIRED } from "./blog.generated.js";
import { blBodyWords, blFactValue, blHas, blTyped } from "./bloglive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
const LR = LETTER;
const LL = LR.limits;
const DAY = 86_400_000, HOUR = 3_600_000, MIN = 60_000;
const LT_LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;
/** The local hour (0 to 23) and day (YYYY-MM-DD) at a moment, for a time zone in whole minutes. */
export function ltLocal(at, tzMin) {
    const t = at + tzMin * MIN;
    const dayStart = Math.floor(t / DAY) * DAY;
    return { hour: Math.floor((t - dayStart) / HOUR), day: new Date(dayStart).toISOString().slice(0, 10), start: dayStart - tzMin * MIN };
}
/** Is this moment inside the reader's quiet hours; if so, when do they end (the next local quiet_end_hour). */
export function ltQuietUntil(at, tzMin) {
    const here = ltLocal(at, tzMin);
    if (here.hour >= LL.quiet_end_hour && here.hour < LL.quiet_start_hour)
        return null;
    return here.start + (here.hour >= LL.quiet_start_hour ? DAY : 0) + LL.quiet_end_hour * HOUR;
}
/** The fingerprint of what an issue says: a test or an approval counts only for the version it saw. */
export const ltFingerprint = (i) => shaHex(sha256(shaUtf8(JSON.stringify([i.list, i.subject, i.subjectB, i.preheader, i.blocks]))));
/** Every check of the register on one issue. Errors stop it from going to review; warnings are shown and allowed. */
export function ltChecks(i, facts) {
    const out = [];
    const add = (check, part, what) => { out.push({ check, level: LR.checks[check], block: part, detail: what }); };
    for (const s of [i.subject, ...(i.subjectB === null ? [] : [i.subjectB])]) {
        const n = [...s].length;
        if (n < LL.subject_min || n > LL.subject_max)
            add("subject_length", null, String(n));
    }
    if ([...i.preheader].length > LL.preheader_max)
        add("preheader_length", null, String([...i.preheader].length));
    if (blBodyWords(i.blocks) < LL.body_min_words)
        add("body_length", null, String(blBodyWords(i.blocks)));
    i.blocks.forEach((b, n) => {
        if (b.k === "image") {
            const a = [...b.alt.trim()].length;
            if (a < LL.alt_min || a > LL.alt_max)
                add("alt_text", n, String(a));
        }
    });
    const texts = [[null, i.subject], [null, i.subjectB ?? ""], [null, i.preheader], ...i.blocks.flatMap((b, n) => b.k === "list" ? b.items.map((x) => [n, x]) : b.k === "image" ? [[n, b.alt]] : b.k !== "code" && "text" in b ? [[n, b.text]] : [])];
    let links = 0;
    for (const [n, t] of texts) {
        for (const w of BLOG.banned)
            if (blHas(t, w))
                add("banned_words", n, w);
        if (blTyped(t))
            add("typed_figures", n, t);
        for (const c of BLOG_COMPETITORS)
            if (blHas(t, c))
                add("competitor_names", n, c);
        for (const r of BLOG_RETIRED)
            if (blHas(t, r))
                add("retired_names", n, r);
        for (const m of t.matchAll(LT_LINK)) {
            links++;
            const label = (m[1] ?? "").trim().toLowerCase(), to = m[2] ?? "";
            if (LR.vague_links.includes(label))
                add("link_text", n, label);
            if (!to.startsWith("/") || !facts.isAddress(to.split(/[?#]/)[0]))
                add("inside_links", n, to);
        }
    }
    if (links > LL.links_max)
        add("too_many_links", null, String(links));
    return out;
}
export const ltErrors = (ps) => ps.filter((x) => x.level === "error");
export class LiveLetter {
    staff;
    facts;
    domain;
    readers = new Map();
    issues = [];
    events = [];
    log = [];
    /** The staff test list: staff references only, never a reader. */
    testList = [];
    n = 0;
    constructor(staff, facts, domain = { spf: true, dkim: true, dmarc: true }) {
        this.staff = staff;
        this.facts = facts;
        this.domain = domain;
    }
    emit(type, payload) { this.events.push({ type, payload }); }
    note(at, by, what, target, ok) { this.log.push({ at, by, what, target, ok }); }
    can(id, what) { const s = this.staff.find((x) => x.id === id); return !!s && LR.roles[s.role][what]; }
    get(key) { return this.issues.find((i) => i.key === key); }
    reader(ref) { return this.readers.get(ref); }
    // ---- readers -------------------------------------------------------------------------------------------------------------
    /** A sign-up: consent required and never pre-ticked; the reader waits as pending until they click the confirmation. A
     *  confirmed reader signing up again changes nothing; a reader who left signs up again as a new pending request. The answer
     *  never says whether the address was already on the list (mail says only whether a confirmation goes out now). */
    subscribe(ref, lists, lang, tzMin, consent, at) {
        if (!consent)
            return { ok: false, why: "consent" };
        if (!lists.length || lists.some((l) => !LR.lists.includes(l)))
            return { ok: false, why: "lists" };
        if (!Number.isInteger(tzMin) || Math.abs(tzMin) > 14 * 60)
            return { ok: false, why: "time_zone" };
        const r = this.readers.get(ref);
        if (r?.state === "confirmed" || r?.state === "paused")
            return { ok: true, mail: false };
        if (r?.state === "pending" && at - r.lastTry < LR.consent.resend_wait_minutes * MIN)
            return { ok: true, mail: false };
        this.readers.set(ref, { ref, state: "pending", lists: [...new Set(lists)], freq: "every_issue", lang, tzMin, consentVersion: LR.consent.version, askedAt: at, confirmedAt: null, reconfirmAsked: null, pausedUntil: null, softBounces: 0, sentDays: r?.sentDays ?? [], lastTry: at });
        this.emit("LetterSubscribed", { ref, lists: lists.join(",") });
        return { ok: true, mail: true };
    }
    /** Lists bought or brought from elsewhere are never added. */
    importList() { return { ok: false, why: "imports" }; }
    confirm(ref, at) {
        const r = this.readers.get(ref);
        if (!r || r.state !== "pending")
            return { ok: false, why: "state" };
        if (at - r.askedAt > LR.consent.confirm_hours * HOUR)
            return { ok: false, why: "expired" };
        r.state = "confirmed";
        r.confirmedAt = at;
        r.reconfirmAsked = null;
        this.emit("LetterConfirmed", { ref });
        return { ok: true };
    }
    /** The preference centre (no sign-in: the reader's own link): lists, how often and language. */
    prefs(ref, at, patch) {
        const r = this.readers.get(ref);
        if (!r || (r.state !== "confirmed" && r.state !== "paused"))
            return { ok: false, why: "state" };
        if (patch.lists && (!patch.lists.length || patch.lists.some((l) => !LR.lists.includes(l))))
            return { ok: false, why: "lists" };
        if (patch.freq && !LR.frequencies.includes(patch.freq))
            return { ok: false, why: "freq" };
        if (patch.lists)
            r.lists = [...new Set(patch.lists)];
        if (patch.freq)
            r.freq = patch.freq;
        if (patch.lang)
            r.lang = patch.lang;
        this.emit("LetterPreferencesChanged", { ref, what: Object.keys(patch).sort().join(",") });
        this.note(at, ref, "prefs", ref, true);
        return { ok: true };
    }
    pause(ref, at, days) {
        const r = this.readers.get(ref);
        if (!r || r.state !== "confirmed")
            return { ok: false, why: "state" };
        if (!LL.pause_days.includes(days))
            return { ok: false, why: "days" };
        r.state = "paused";
        r.pausedUntil = at + days * DAY;
        this.emit("LetterPreferencesChanged", { ref, what: "pause" });
        return { ok: true };
    }
    /** Ends pauses whose time has come (and a reader's own Resume). */
    resume(at, ref) {
        const out = [];
        for (const r of this.readers.values())
            if (r.state === "paused" && (r.ref === ref || (r.pausedUntil ?? 0) <= at)) {
                r.state = "confirmed";
                r.pausedUntil = null;
                out.push(r.ref);
            }
        return out;
    }
    /** One click from the letter (RFC 8058 List-Unsubscribe-Post) or the preference centre; doing it twice changes nothing. */
    unsubscribe(ref, at) {
        const r = this.readers.get(ref);
        if (!r)
            return { ok: true };
        if (r.state === "unsubscribed")
            return { ok: true };
        r.state = "unsubscribed";
        this.emit("LetterUnsubscribed", { ref });
        this.note(at, ref, "unsubscribe", ref, true);
        for (const i of this.issues)
            if (i.sentTo.has(ref) && i.sentAt !== null && at - i.sentAt < 30 * DAY)
                i.results.unsubscribed++;
        return { ok: true };
    }
    bounce(ref, hard, at) {
        const r = this.readers.get(ref);
        if (!r)
            return { ok: false, why: "reader" };
        if (!hard)
            r.softBounces++;
        if (hard || r.softBounces >= LL.soft_bounce_max) {
            if (r.state !== "bounced") {
                r.state = "bounced";
                this.emit("LetterBounced", { ref, hard: hard ? 1 : 0 });
            }
        }
        const last = [...this.issues].reverse().find((i) => i.sentTo.has(ref));
        if (last)
            last.results.bounced++;
        this.note(at, "mailer", hard ? "bounce:hard" : "bounce:soft", ref, true);
        return { ok: true };
    }
    complain(ref, at) {
        const r = this.readers.get(ref);
        if (!r)
            return { ok: false, why: "reader" };
        r.state = "complained";
        this.emit("LetterComplained", { ref });
        const last = [...this.issues].reverse().find((i) => i.sentTo.has(ref));
        if (last)
            last.results.complaints++;
        this.note(at, "mailer", "complaint", ref, true);
        return { ok: true };
    }
    /** The yearly Still want this?: every confirmed reader whose last yes is older than reconfirm_days is asked once. */
    reconfirmDue(at) {
        const out = [];
        for (const r of this.readers.values())
            if (r.state === "confirmed" && r.reconfirmAsked === null && at - (r.confirmedAt ?? at) >= LR.consent.reconfirm_days * DAY) {
                r.reconfirmAsked = at;
                out.push(r.ref);
                this.emit("LetterReconfirmAsked", { ref: r.ref });
            }
        return out;
    }
    stillWant(ref, at) {
        const r = this.readers.get(ref);
        if (!r || r.state !== "confirmed" || r.reconfirmAsked === null)
            return { ok: false, why: "state" };
        r.confirmedAt = at;
        r.reconfirmAsked = null;
        this.emit("LetterConfirmed", { ref });
        return { ok: true };
    }
    /** Readers who did not answer within reconfirm_answer_days leave the list (lapsed). */
    lapse(at) {
        const out = [];
        for (const r of this.readers.values())
            if (r.state === "confirmed" && r.reconfirmAsked !== null && at - r.reconfirmAsked >= LR.consent.reconfirm_answer_days * DAY) {
                r.state = "lapsed";
                out.push(r.ref);
                this.emit("LetterLapsed", { ref: r.ref });
            }
        return out;
    }
    /** Readers by state for staff: each count below min_group hidden (null). */
    counts(by) {
        if (!this.can(by, "reads_figures"))
            return null;
        const c = Object.fromEntries(LR.subscriber_states.map((s) => [s, 0]));
        for (const r of this.readers.values())
            c[r.state]++;
        return Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v < LL.min_group ? null : v]));
    }
    // ---- issues --------------------------------------------------------------------------------------------------------------
    create(by, at, o) {
        if (!this.can(by, "writes"))
            return { ok: false, why: "role" };
        const i = { key: `l${++this.n}`, list: o.list, subject: o.subject, subjectB: null, preheader: o.preheader ?? "", blocks: o.blocks ?? [], writer: by, state: "draft", version: 1,
            approvedBy: null, approvedFp: null, testedFp: null, scheduledAt: null, sentAt: null, winner: null, translations: {}, results: { delivered: 0, bounced: 0, unsubscribed: 0, complaints: 0, visits: { a: 0, b: 0 } }, sentTo: new Map(), held: [] };
        this.issues.push(i);
        this.note(at, by, "create", i.key, true);
        return { ok: true, id: i.key };
    }
    move(i, to) { if (!LR.moves[i.state].includes(to))
        return false; i.state = to; return true; }
    /** Edits a draft; an approved issue that is changed goes back to draft and needs approval and a test again. */
    edit(by, at, key, patch) {
        const i = this.get(key);
        if (!i)
            return { ok: false, why: "issue" };
        if (!this.can(by, "writes"))
            return { ok: false, why: "role" };
        if (i.state === "approved" || i.state === "scheduled") {
            this.move(i, i.state === "scheduled" ? "approved" : i.state);
            this.move(i, "draft");
            i.scheduledAt = null;
        }
        if (i.state !== "draft")
            return { ok: false, why: "state" };
        Object.assign(i, patch);
        i.version++;
        i.approvedBy = null;
        i.approvedFp = null;
        this.note(at, by, "edit", key, true);
        return { ok: true };
    }
    checks(key) { const i = this.get(key); return i ? ltChecks(i, this.facts) : []; }
    submit(by, at, key) {
        const i = this.get(key);
        if (!i)
            return { ok: false, why: "issue" };
        if (!this.can(by, "writes"))
            return { ok: false, why: "role" };
        const problems = ltErrors(this.checks(key));
        if (problems.length) {
            this.note(at, by, "submit", key, false);
            return { ok: false, why: "checks", problems };
        }
        if (!this.move(i, "in_review"))
            return { ok: false, why: "state" };
        this.note(at, by, "submit", key, true);
        return { ok: true };
    }
    /** An editor who did not write it approves the exact version they read, or sends it back with a reason. */
    review(by, at, key, yes, why = "") {
        const i = this.get(key);
        if (!i)
            return { ok: false, why: "issue" };
        if (i.state !== "in_review")
            return { ok: false, why: "state" };
        if (by === i.writer)
            return { ok: false, why: "own_issue" };
        if (!this.can(by, "approves"))
            return { ok: false, why: "role" };
        if (!yes) {
            if (!why.trim())
                return { ok: false, why: "reason" };
            this.move(i, "draft");
            this.note(at, by, `back:${why}`, key, true);
            return { ok: true };
        }
        this.move(i, "approved");
        i.approvedBy = by;
        i.approvedFp = ltFingerprint(i);
        this.note(at, by, "approve", key, true);
        this.emit("LetterIssueApproved", { issue: key, by });
        return { ok: true };
    }
    /** The test send: only to the staff test list (never a reader), at most test_list_max people, and it counts for this version. */
    test(by, at, key, to) {
        const i = this.get(key);
        if (!i)
            return { ok: false, why: "issue" };
        if (!this.can(by, "writes"))
            return { ok: false, why: "role" };
        if (!to.length || to.length > LL.test_list_max)
            return { ok: false, why: "test_list" };
        if (to.some((x) => !this.testList.includes(x) || this.readers.has(x)))
            return { ok: false, why: "not_staff" };
        i.testedFp = ltFingerprint(i);
        this.note(at, by, "test", key, true);
        return { ok: true };
    }
    schedule(by, at, key, when) {
        const i = this.get(key);
        if (!i)
            return { ok: false, why: "issue" };
        if (!this.can(by, "sends"))
            return { ok: false, why: "role" };
        if (when <= at || when > at + LL.schedule_max_days * DAY)
            return { ok: false, why: "time" };
        if (i.state !== "approved" || !this.move(i, "scheduled"))
            return { ok: false, why: "state" };
        i.scheduledAt = when;
        this.note(at, by, "schedule", key, true);
        return { ok: true };
    }
    cancel(by, at, key) {
        const i = this.get(key);
        if (!i)
            return { ok: false, why: "issue" };
        if (!this.can(by, "sends"))
            return { ok: false, why: "role" };
        if (!this.move(i, "cancelled"))
            return { ok: false, why: "state" };
        i.scheduledAt = null;
        this.note(at, by, "cancel", key, true);
        return { ok: true };
    }
    /** Translation through services/translation.run (handed in): a language that fails keeps English and says so. */
    translate(key, langs, ok) {
        const i = this.get(key);
        if (!i)
            return;
        for (const l of langs)
            if (l !== BLOG.translation.source)
                i.translations[l] = ok(l) ? "machine" : "kept_english";
    }
    /** Readers due an issue of this list now by their own frequency: every issue, or the first issue of their week or month. */
    wants(r, i, at) {
        if (r.state !== "confirmed" || !r.lists.includes(i.list))
            return false;
        if (r.freq === "every_issue")
            return true;
        const span = r.freq === "weekly" ? 7 * DAY : 30 * DAY;
        return !this.issues.some((o) => o !== i && o.list === i.list && o.sentTo.has(r.ref) && o.sentAt !== null && at - o.sentAt < span);
    }
    deliver(i, r, at, variant, out) {
        const lang = i.translations[r.lang] === "machine" || r.lang === BLOG.translation.source ? r.lang : BLOG.translation.source;
        i.sentTo.set(r.ref, variant);
        i.results.delivered++;
        r.sentDays.push(ltLocal(at, r.tzMin).day);
        out.sent.push({ ref: r.ref, variant, lang, keptEnglish: lang !== r.lang });
    }
    /** Sends an approved or scheduled issue that was tested on this exact version, while the domain's records are found. Readers
     *  in their quiet hours are held to their morning; a reader who already had a letter in their day is held to the next day.
     *  With a subject test, ab_share_bps of the readers get each subject and the rest wait for pickWinner. */
    send(by, at, key) {
        const i = this.get(key);
        if (!i)
            return { ok: false, why: "issue" };
        if (by !== "flow" && !this.can(by, "sends"))
            return { ok: false, why: "role" };
        if (i.state !== "approved" && i.state !== "scheduled")
            return { ok: false, why: "state" };
        const fp = ltFingerprint(i);
        if (i.approvedFp !== fp)
            return { ok: false, why: "approval" };
        if (i.testedFp !== fp)
            return { ok: false, why: "test" };
        if (!(this.domain.spf && this.domain.dkim && this.domain.dmarc))
            return { ok: false, why: "domain" };
        this.move(i, "sending");
        i.sentAt = at;
        const out = { sent: [], held: [], skipped: [] };
        const due = [...this.readers.values()].sort((a, b) => a.ref.localeCompare(b.ref));
        const want = [];
        for (const r of due) {
            if (!r.lists.includes(i.list))
                continue;
            if (LR.never_send.includes(r.state)) {
                out.skipped.push({ ref: r.ref, why: r.state });
                continue;
            }
            if (!this.wants(r, i, at)) {
                out.skipped.push({ ref: r.ref, why: "frequency" });
                continue;
            }
            want.push(r);
        }
        let test = null;
        if (i.subjectB !== null) {
            const each = Math.floor((want.length * LL.ab_share_bps) / 10_000);
            test = new Set(want.slice(0, each * 2).map((r) => r.ref));
            want.forEach((r, n) => {
                if (test.has(r.ref)) {
                    this.place(i, r, at, n < each ? "a" : "b", out);
                    return;
                }
                const until = at + LL.ab_wait_hours * HOUR;
                i.held.push({ ref: r.ref, at: until, why: "test" });
                out.held.push({ ref: r.ref, at: until, why: "test" });
            });
        }
        else
            for (const r of want)
                this.place(i, r, at, "a", out);
        if (!i.held.length)
            this.move(i, "sent");
        this.note(at, by, "send", key, true);
        this.emit("LetterIssueSent", { issue: key, count: out.sent.length });
        return { ok: true, result: out };
    }
    /** Delivers now, or holds to the reader's morning or next day. */
    place(i, r, at, variant, out) {
        const quiet = ltQuietUntil(at, r.tzMin);
        if (quiet !== null) {
            i.held.push({ ref: r.ref, at: quiet, why: "quiet" });
            out.held.push({ ref: r.ref, at: quiet, why: "quiet" });
            return;
        }
        const day = ltLocal(at, r.tzMin);
        if (r.sentDays.filter((d) => d === day.day).length >= LL.per_day_per_reader) {
            const next = day.start + DAY + LL.quiet_end_hour * HOUR;
            i.held.push({ ref: r.ref, at: next, why: "today" });
            out.held.push({ ref: r.ref, at: next, why: "today" });
            return;
        }
        this.deliver(i, r, at, variant, out);
    }
    /** A visit to LynkOmni's own page carrying this letter's tag (no person, no address: a total by variant). */
    visit(key, variant) { const i = this.get(key); if (i)
        i.results.visits[variant]++; }
    /** After ab_wait_hours the subject with more tagged visits wins; when either total is below min_group, the editor's first
     *  subject (a) is kept. The waiting readers are then sent the winner (still held by their quiet hours and their day). */
    pickWinner(at, key) {
        const i = this.get(key);
        if (!i || i.subjectB === null || i.state !== "sending")
            return { ok: false, why: "state" };
        if (i.winner !== null)
            return { ok: false, why: "done" };
        const wait = i.held.filter((h) => h.why === "test");
        if (wait.some((h) => h.at > at))
            return { ok: false, why: "wait" };
        const { a, b } = i.results.visits;
        i.winner = a < LL.min_group || b < LL.min_group ? "a" : b > a ? "b" : "a";
        if (i.winner === "b") {
            i.subject = i.subjectB;
        }
        i.held = i.held.filter((h) => h.why !== "test");
        const out = { sent: [], held: [], skipped: [] };
        for (const h of wait) {
            const r = this.readers.get(h.ref);
            if (r && r.state === "confirmed")
                this.place(i, r, at, i.winner, out);
            else
                out.skipped.push({ ref: h.ref, why: r?.state ?? "reader" });
        }
        if (!i.held.length)
            this.move(i, "sent");
        this.note(at, "flow", `winner:${i.winner}`, key, true);
        return { ok: true, result: out };
    }
    /** Sends every held reader whose time has come (and who is still confirmed), across issues. */
    release(at) {
        const out = { sent: [], held: [], skipped: [] };
        for (const i of this.issues) {
            if (i.state !== "sending")
                continue;
            const due = i.held.filter((h) => h.why !== "test" && h.at <= at);
            i.held = i.held.filter((h) => !due.includes(h));
            for (const h of due) {
                const r = this.readers.get(h.ref);
                if (r && r.state === "confirmed")
                    this.place(i, r, at, i.winner ?? "a", out);
                else
                    out.skipped.push({ ref: h.ref, why: r?.state ?? "reader" });
            }
            if (!i.held.length)
                this.move(i, "sent");
        }
        return out;
    }
    /** Automation: every scheduled issue whose time has come is sent by itself (on the same checks as a person's send). */
    tick(at) {
        return this.issues.filter((i) => i.state === "scheduled" && (i.scheduledAt ?? Infinity) <= at).filter((i) => this.send("flow", at, i.key).ok).map((i) => i.key);
    }
    /** Results for staff: every figure below min_group hidden (null). No opens: there are none to count. */
    results(by, key) {
        const i = this.get(key);
        if (!i || !this.can(by, "reads_figures"))
            return null;
        const h = (n) => (n < LL.min_group ? null : n);
        const r = i.results;
        return { delivered: h(r.delivered), bounced: h(r.bounced), unsubscribed: h(r.unsubscribed), complaints: h(r.complaints), visitsA: h(r.visits.a), visitsB: i.subjectB === null ? null : h(r.visits.b) };
    }
    /** The headers of one reader's letter: one-click unsubscribe (RFC 8058) by the reader's own link and by mail. */
    headers(key, link, mailto) {
        return { From: `LynkLetter <${LR.sender.address}>`, "List-Unsubscribe": `<${link}>, <mailto:${mailto}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click", "X-Letter": key };
    }
    /** The plain-text part, with live facts written in at sending time and links written out; every letter has one. */
    plainText(key) {
        const i = this.get(key);
        if (!i)
            return "";
        const lines = [i.subject, ""];
        const links = (t) => t.replace(LT_LINK, (_m, a, b) => `${a} (https://lynkomni.com${b})`);
        for (const b of i.blocks) {
            if (b.k === "heading" || b.k === "paragraph" || b.k === "quote" || b.k === "callout")
                lines.push(links(b.text), "");
            else if (b.k === "list")
                lines.push(...b.items.map((x) => `- ${links(x)}`), "");
            else if (b.k === "product")
                lines.push(`${this.facts.name(b.family) ?? b.family} (https://lynkomni.com${this.facts.page(b.family) ?? ""})`, "");
            else if (b.k === "fact") {
                const v = blFactValue(b, this.facts);
                if (v)
                    lines.push(v.kind === "price" ? `${v.family} ${v.tier}: ${v.cents}` : String(v.n), "");
            }
            else if (b.k === "image")
                lines.push(`[${b.alt}]`, "");
        }
        return lines.join("\n").trim() + "\n";
    }
    /** The archive of sent issues (their web pages), newest first. */
    archive() { return this.issues.filter((i) => i.state === "sent" || i.state === "sending").sort((a, b) => (b.sentAt ?? 0) - (a.sentAt ?? 0)); }
}
