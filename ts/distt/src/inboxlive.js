/** LynkChat's one inbox and contact centre (enterprise step 7a, requirement ENG-001; Johnny's CHT-01; rules in catalog/service.v1.json
 *  inbox and contact_centre, read through ts/src/service.generated.ts). Conversations on chat, email, the portal, phone, text and
 *  in-app; notes that only the organisation's people see; saved replies in every language with placeholders and actions; the
 *  collision guard; one answer per customer message (no two people ever answer the same message); people with one status across
 *  channels, idle away and per-channel capacity; queues with conditions, primary and fallback groups, required and optional skills;
 *  live conversations offered and passed on when not accepted; transfers; service levels for the first reply, the next reply, the
 *  periodic update and resolution in business minutes of a calendar (ts/src/bizcal.ts) with waiting and solved stopping every
 *  clock; and the live board. LynkChat works on its own; LynkCRM's cases link to these conversations (ts/src/servicelive.ts) and
 *  read them only through here. Times are whole minutes since 1970 (UTC); a message's words stay in this engine and never go into
 *  an event. Routing never reads a customer's value. */
import { SERVICE } from "./service.generated.js";
import { ALWAYS, bizAdd, bizMinutes } from "./bizcal.js";
import { CHAT } from "./chat.generated.js";
import { mask } from "./chat.js";
const IN = SERVICE.inbox;
const IN_CODE_WORDS = SERVICE.code_words;
const CC = SERVICE.contact_centre;
export const CC_METRICS = Object.keys(CC.metrics);
/** LynkChat's assistant as the author of a message (ts/src/chatassist.ts): never a person, so never a person's reply in the clocks. */
export const IN_ASSISTANT = "assistant";
const OPEN_STATES = ["new", "open", "on_hold"];
const isLive = (ch) => CC.live_channels.includes(ch);
const inBase = (l) => l.toLowerCase().split("-")[0];
const CC_RANK = { low: 0, normal: 1, high: 2, urgent: 3 };
export class LiveInbox {
    convs = [];
    messages = [];
    saved = [];
    agents = [];
    queues = [];
    calendars = [ALWAYS];
    customStatuses = [];
    /** The organisation's own targets, in business minutes, starting from the register's sample defaults. */
    targets = JSON.parse(JSON.stringify(CC.targets));
    /** who opened or started answering each conversation, and when (the collision guard) */
    byId = new Map();
    byConv = new Map();
    byMsg = new Map();
    refs = new Map();
    agentOf = new Map();
    held = new Map();
    /** Who carries a conversation now: the one place an assignee or an offer changes. */
    give(c, assignee, offered = null) {
        for (const p of [c.assignee, c.offered?.to])
            if (p)
                this.held.get(p)?.delete(c);
        c.assignee = assignee;
        c.offered = offered;
        for (const p of [assignee, offered?.to])
            if (p)
                (this.held.get(p) ?? this.held.set(p, new Set()).get(p)).add(c);
    }
    /** Card numbers always, and codes and passwords beside a word for them, are hidden before anything is kept. */
    hide(c, text) {
        const w = IN_CODE_WORDS;
        return mask(CHAT, text, [...(w[c.lang] ?? w[inBase(c.lang)] ?? []), ...w["en"]]);
    }
    keep(m) { this.messages.push(m); this.byMsg.set(m.id, m); (this.byConv.get(m.conv) ?? this.byConv.set(m.conv, []).get(m.conv)).push(m); }
    /** The messages of one conversation, in the order they reached LynkChat. */
    of(conv) { return this.byConv.get(conv) ?? []; }
    seen = new Map();
    n = 0;
    id(p) { this.n += 1; return `${p}-${this.n}`; }
    // ---- conversations ------------------------------------------------------------------------------------------------------------
    open(channel, customer, org, lang, subject, at, o = {}) {
        if (!SERVICE.channels.includes(channel))
            return { ok: false, why: "channel" };
        const id = this.id("cv");
        const c = { id, seq: this.convs.length, channel, customer, org, lang, assignee: null, subject, opened: at, last: at, state: "new", priority: o.priority ?? "normal", tags: [...(o.tags ?? [])],
            group: o.group ?? null, calendar: o.calendar ?? this.calendars[0].id, offered: null, declined: [], waitingSince: at, log: [{ state: "new", at }], solvedAt: null, history: [{ at, what: "opened", by: "customer" }], handed: null, follows: null };
        this.convs.push(c);
        this.byId.set(id, c);
        return { ok: true, id };
    }
    conv(id) { return this.byId.get(id); }
    /** Assignment by a person or by LynkCRM's routing. */
    assign(conv, person, at) {
        const c = this.conv(conv);
        if (!c)
            return { ok: false, why: "conversation" };
        const a = this.agent(person);
        if (a && (a.role === "observer" || a.gone))
            return { ok: false, why: "agent" };
        if (person === null && c.assignee && at !== undefined)
            c.waitingSince = this.unanswered(conv)[0]?.at ?? at;
        this.give(c, person);
        if (a && at !== undefined)
            a.lastAssigned[c.channel] = at;
        return { ok: true };
    }
    /** The customer writes (on the conversation's channel or another one LynkOmni carries); waiting or solved conversations open again. */
    /** ref is the channel's own number for the message: the same one delivered again changes nothing. A conversation that is closed, or
     *  solved longer ago than reopen_days, stays closed and the message opens a new one that names it: no customer's words are lost. */
    fromCustomer(conv, text, at, channel, ref) {
        const c = this.conv(conv);
        if (!c)
            return { ok: false, why: "conversation" };
        if (!text.trim())
            return { ok: false, why: "empty" };
        const key = ref ? `${channel ?? c.channel}|${ref}` : "", had = key ? this.refs.get(key) : undefined;
        if (had)
            return { ok: true, id: had.id, conv: had.conv };
        if (c.state === "closed" || (c.state === "solved" && at - (c.solvedAt ?? at) > CC.reopen_days * 1440)) {
            const next = this.convs.find((x) => x.follows === conv && x.state !== "closed"), to = next?.id ?? this.open(channel ?? c.channel, c.customer, c.org, c.lang, c.subject, at, { priority: c.priority, tags: c.tags, group: c.group, calendar: c.calendar }).id;
            this.conv(to).follows = conv;
            return { ...this.fromCustomer(to, text, at, channel, ref), why: "closed" };
        }
        const id = this.id("m"), safe = this.hide(c, text), m = { id, conv, kind: "public", author: c.customer, fromCustomer: true, text: safe.text, at, channel: channel ?? c.channel, answers: [], answeredBy: null, ...(ref ? { ref } : {}) };
        this.keep(m);
        if (key)
            this.refs.set(key, m);
        c.last = Math.max(c.last, at);
        const again = c.state === "pending" || c.state === "on_hold" || c.state === "solved";
        if (again)
            this.move(c, "open", at, "customer");
        if (!c.assignee && !c.offered && c.state !== "new")
            c.waitingSince = Math.min(c.waitingSince, at);
        // a live conversation opened again never waits for someone who is not there
        if (again && c.assignee && isLive(c.channel) && this.agent(c.assignee) && this.agent(c.assignee).status !== "online") {
            this.give(c, null);
            c.waitingSince = at;
            c.history.push({ at, what: "returned", by: "customer" });
        }
        return { ok: true, id, conv, ...(safe.found.length ? { masked: safe.found } : {}) };
    }
    /** Someone of the organisation opens the conversation or starts answering: the guard remembers it for collision_seconds. */
    look(conv, person, at) {
        const list = (this.seen.get(conv) ?? []).filter((x) => x.person !== person && at - x.at < IN.collision_seconds / 60 + 1);
        list.push({ person, at });
        this.seen.set(conv, list);
        this.active(person, at);
    }
    /** Others looking at the same conversation within the guard's time. */
    others(conv, person, at) {
        return (this.seen.get(conv) ?? []).filter((x) => x.person !== person && (at - x.at) * 60 < IN.collision_seconds).map((x) => x.person);
    }
    /** Someone who may answer; an observer looking on never holds anyone back. */
    answering(conv, person, at) { return this.others(conv, person, at).some((p) => this.agent(p)?.role !== "observer"); }
    /** Customer messages nobody has answered yet. */
    unanswered(conv) { return this.of(conv).filter((m) => m.fromCustomer && !m.answeredBy); }
    /** An answer (public) or a note. A public answer is held until its writer confirms when someone else is on the conversation, when it
     *  is assigned to someone else, or when another person's answer arrived after `seenId` (the last message the writer saw). Each public
     *  answer answers only the customer messages nobody has answered yet: no two people ever answer the same message. A customer message
     *  that came after `seenId` was not read by the writer: it stays to be answered and its clock runs on. */
    write(conv, person, kind, text, at, confirm = false, seenId, ref) {
        const c = this.conv(conv);
        if (!c)
            return { ok: false, why: "conversation" };
        const own = ref ? `answer|${ref}` : "", had = own ? this.refs.get(own) : undefined;
        if (had)
            return { ok: true, id: had.id, again: true }; // the same answer came before: once is enough
        if (!IN.message_kinds.includes(kind))
            return { ok: false, why: "kind" };
        if (!text.trim())
            return { ok: false, why: "empty" };
        if (/\{\w+\}/.test(text))
            return { ok: false, why: "placeholder" };
        if (c.state === "closed")
            return { ok: false, why: "closed" };
        if (kind === "public" && this.agent(person)?.role === "observer")
            return { ok: false, why: "observer" };
        if (kind === "public" && !confirm) {
            if (this.answering(conv, person, at))
                return { ok: false, why: "someone_else", held: true };
            if (c.assignee && c.assignee !== person)
                return { ok: false, why: "assigned_to_other", held: true };
            if (seenId !== undefined && this.answeredSince(conv, seenId, person))
                return { ok: false, why: "answered_meanwhile", held: true };
        }
        this.look(conv, person, at);
        const id = this.id("m"), open = kind === "public" ? this.unanswered(conv) : [], all = this.of(conv), upTo = seenId === undefined ? -1 : all.findIndex((m) => m.id === seenId);
        const read = upTo < 0 ? open : open.filter((m) => all.indexOf(m) <= upTo), answers = read.map((m) => m.id), newer = open.length - read.length;
        for (const m of read)
            m.answeredBy = id;
        const safe = this.hide(c, text);
        const m = { id, conv, kind, author: person, fromCustomer: false, text: safe.text, at, channel: c.channel, answers, answeredBy: null };
        this.keep(m);
        if (own)
            this.refs.set(own, m);
        c.last = Math.max(c.last, at);
        if (kind === "public" && c.state === "new")
            this.move(c, "open", at, person);
        return { ok: true, id, answered: answers.length, ...(newer ? { newer } : {}), ...(safe.found.length ? { masked: safe.found } : {}) };
    }
    /** Did this answer (by its own reference) already come in? */
    hasAnswer(ref) { return this.refs.has(`answer|${ref}`); }
    /** The assistant's answer, only on a conversation no person has, was offered, is looking at or has answered; it then waits on the customer. */
    assist(conv, text, at, answering) {
        const c = this.conv(conv);
        if (!c)
            return { ok: false, why: "conversation" };
        if (!text.trim() || /\{\w+\}/.test(text))
            return { ok: false, why: "placeholder" };
        if (c.state === "solved" || c.state === "closed")
            return { ok: false, why: "closed" };
        if (this.withPerson(conv, at))
            return { ok: false, why: "person_has_it" };
        const id = this.id("m"), answers = answering ? this.unanswered(conv).map((m) => m.id) : [];
        for (const x of answers)
            this.byMsg.get(x).answeredBy = id;
        this.keep({ id, conv, kind: "public", author: IN_ASSISTANT, fromCustomer: false, text, at, channel: c.channel, answers, answeredBy: null });
        c.last = Math.max(c.last, at);
        if (answering)
            this.move(c, "pending", at, IN_ASSISTANT);
        return { ok: true, id, answered: answers.length };
    }
    /** Does a person have this conversation: assigned, offered, being looked at, or already answered by one? */
    withPerson(conv, at) {
        const c = this.conv(conv);
        return !!c && (!!c.assignee || !!c.offered || this.answering(conv, "", at) || this.firstAnswer(conv) !== null);
    }
    /** The assistant could not settle it: the customer's last question counts as unanswered again and the conversation goes to routing. */
    toPeople(conv, at, urgent) {
        const c = this.conv(conv);
        if (!c)
            return { ok: false, why: "conversation" };
        const last = this.of(conv).filter((m) => m.fromCustomer).at(-1), by = last?.answeredBy ? this.byMsg.get(last.answeredBy) : undefined;
        if (last && by?.author === IN_ASSISTANT) {
            last.answeredBy = null;
            by.answers = by.answers.filter((x) => x !== last.id);
        }
        if (urgent)
            c.priority = "urgent";
        if (c.state !== "new")
            this.move(c, "open", at, IN_ASSISTANT);
        c.history.push({ at, what: "to_people", by: IN_ASSISTANT });
        return { ok: true };
    }
    /** One reminder while a conversation waits on a quiet customer: once for each wait, in open hours only. It answers nothing and moves nothing. */
    remind(conv, text, at) {
        const c = this.conv(conv);
        if (!c)
            return { ok: false, why: "conversation" };
        if (!text.trim() || /\{\w+\}/.test(text))
            return { ok: false, why: "placeholder" };
        const since = c.log[c.log.length - 1].at;
        if (c.state !== "pending" || this.unanswered(conv).length || c.history.some((h) => h.what === "reminded" && h.at >= since))
            return { ok: false, why: "not_waiting" };
        if (bizMinutes(this.cal(c.calendar), at, at + 1) === 0)
            return { ok: false, why: "closed_hours" };
        const id = this.id("m");
        this.keep({ id, conv, kind: "public", author: IN_ASSISTANT, fromCustomer: false, text, at, channel: c.channel, answers: [], answeredBy: null });
        c.last = Math.max(c.last, at);
        c.history.push({ at, what: "reminded", by: IN_ASSISTANT });
        return { ok: true, id };
    }
    answeredSince(conv, seenId, person) {
        const all = this.of(conv), i = all.findIndex((m) => m.id === seenId);
        return all.some((m, j) => j > i && !m.fromCustomer && m.kind === "public" && m.author !== person);
    }
    /** A person asks for their words to go (CHAT 51): every text, subject and name of theirs in these conversations is emptied, on both sides; that a conversation took place stays as a number. */
    forget(convs) { let n = 0; for (const id of convs) {
        const c = this.conv(id);
        if (!c || !c.customer)
            continue;
        for (const m of this.of(id)) {
            m.text = "";
            if (m.fromCustomer)
                m.author = "";
        }
        if (c.state !== "solved" && c.state !== "closed")
            c.state = "closed";
        for (const m of this.of(id))
            if (m.fromCustomer && !m.answeredBy)
                m.answeredBy = m.id;
        for (const h of c.history)
            if (h.by === c.customer)
                h.by = "";
        c.customer = "";
        c.subject = "";
        n++;
    } return n; }
    /** What the organisation's people see: every message, notes marked. */
    staffView(conv) { return [...this.of(conv)]; }
    /** What the customer sees on any channel or the portal: never a note. */
    customerView(conv) { return this.of(conv).filter((m) => m.kind === "public"); }
    /** The first public answer from the organisation, if any. */
    firstAnswer(conv) { const m = this.of(conv).find((x) => x.kind === "public" && !x.fromCustomer && x.author !== IN_ASSISTANT); return m ? m.at : null; }
    /** Moves a conversation between its states; pending (waiting on the customer) and solved stop every clock. */
    setState(conv, state, by, at) {
        const c = this.conv(conv);
        if (!c)
            return { ok: false, why: "conversation" };
        if (c.state === "closed")
            return { ok: false, why: "closed" };
        if (state === "closed" && c.state !== "solved")
            return { ok: false, why: "solve_first" };
        if (state === "new")
            return { ok: false, why: "state" };
        this.move(c, state, at, by);
        this.active(by, at);
        return { ok: true };
    }
    move(c, state, at, by) {
        if (c.state === state)
            return;
        c.state = state;
        c.log.push({ state, at });
        c.history.push({ at, what: state, by });
        if (state === "solved")
            c.solvedAt = at;
        if (c.offered && !OPEN_STATES.includes(state))
            this.give(c, c.assignee); // an offer ends with the conversation
    }
    tag(conv, tags) { const c = this.conv(conv); if (!c)
        return { ok: false, why: "conversation" }; for (const t of tags)
        if (!c.tags.includes(t))
            c.tags.push(t); return { ok: true }; }
    // ---- saved replies ------------------------------------------------------------------------------------------------------------
    addSaved(title, text, o = {}) {
        if (!title.trim() || !text.trim())
            return { ok: false, why: "empty" };
        if (o.state === "new")
            return { ok: false, why: "state" };
        const id = this.id("sr");
        this.saved.push({ id, title, text, variants: { ...(o.variants ?? {}) }, owner: o.owner ?? null, state: o.state ?? null, tags: [...(o.tags ?? [])], uses: 0 });
        return { ok: true, id };
    }
    /** The saved replies a person may use: the shared ones and their own. */
    savedFor(person) { return this.saved.filter((s) => s.owner === null || s.owner === person); }
    /** A saved reply with its placeholders filled, in the given language when it has that variant; refused while any placeholder is left. */
    fill(id, vars, lang) {
        const s = this.saved.find((x) => x.id === id);
        if (!s)
            return { ok: false, why: "saved_reply" };
        const missing = [];
        const base = (lang && s.variants[lang]) || s.text;
        const text = base.replace(/\{(\w+)\}/g, (m, k) => { const v = vars[k]; if (v === undefined || !v.trim()) {
            missing.push(k);
            return m;
        } return v; });
        return missing.length ? { ok: false, why: "placeholder", missing } : { ok: true, text };
    }
    /** Sends a saved reply on a conversation in its language, then applies the reply's state and tags. */
    useSaved(conv, id, person, vars, at, confirm = false, seenId) {
        const c = this.conv(conv);
        if (!c)
            return { ok: false, why: "conversation" };
        const s = this.savedFor(person).find((x) => x.id === id);
        if (!s)
            return { ok: false, why: "saved_reply" };
        const f = this.fill(id, vars, c.lang);
        if (!f.ok)
            return { ok: false, why: f.why };
        const r = this.write(conv, person, "public", f.text, at, confirm, seenId);
        if (!r.ok)
            return r;
        s.uses += 1;
        this.tag(conv, s.tags);
        if (s.state && !r.newer)
            this.move(c, s.state, at, person); // never waiting or solved while a newer question is unread
        return r;
    }
    // ---- people, statuses and capacity --------------------------------------------------------------------------------------------
    agent(id) { return id ? this.agentOf.get(id) : undefined; }
    addAgent(a) {
        const x = { id: a.id, name: a.name, role: a.role ?? "agent", groups: [...(a.groups ?? [])], skills: [...(a.skills ?? [])], langs: [...(a.langs ?? [])], status: "offline", custom: null,
            capacity: { ...CC.capacity, ...(a.capacity ?? {}) }, lastAssigned: {}, lastActive: 0 };
        this.agents.push(x);
        this.agentOf.set(x.id, x);
        return x;
    }
    addCustomStatus(by, name) {
        if (!this.lead(by))
            return { ok: false, why: "role" };
        if (!name.trim())
            return { ok: false, why: "empty" };
        if (this.customStatuses.length >= CC.custom_statuses_max)
            return { ok: false, why: "limit" };
        if (!this.customStatuses.includes(name))
            this.customStatuses.push(name);
        return { ok: true };
    }
    /** Someone leaves the organisation: everything they carried, on every channel, goes back in line, and nothing is routed to them again. */
    leave(agent, by, at) {
        const a = this.agent(agent);
        if (!a || a.gone)
            return { ok: false, why: "agent" };
        if (!this.lead(by) || agent === by)
            return { ok: false, why: "role" };
        a.status = "offline";
        a.custom = null;
        a.gone = true;
        let n = 0;
        for (const c of [...(this.held.get(agent) ?? [])]) {
            const open = c.state !== "solved" && c.state !== "closed", mine = c.offered?.to === agent;
            if (!mine && c.assignee !== agent)
                continue;
            this.give(c, null);
            if (open) {
                if (!mine)
                    c.waitingSince = this.unanswered(c.id)[0]?.at ?? at;
                n++;
            }
            c.history.push({ at, what: "returned", by });
        }
        return { ok: true, returned: n };
    }
    lead(by) { const a = this.agent(by); return !!a && (a.role === "lead" || a.role === "admin"); }
    active(person, at) { const a = this.agent(person); if (a)
        a.lastActive = Math.max(a.lastActive, at); }
    /** One status across every channel. A custom status counts as away. Going away or offline gives offered and live conversations back. */
    setStatus(agent, status, at, custom = null) {
        const a = this.agent(agent);
        if (!a || a.gone)
            return { ok: false, why: "agent" };
        if (custom !== null && (status !== "away" || !this.customStatuses.includes(custom)))
            return { ok: false, why: "custom" };
        a.status = status;
        a.custom = custom;
        if (status === "online")
            a.lastActive = at;
        if (status !== "online")
            this.giveBack(a, at);
        return { ok: true };
    }
    giveBack(a, at) {
        for (const c of [...(this.held.get(a.id) ?? [])]) {
            if (c.offered?.to === a.id) {
                this.give(c, null);
                c.history.push({ at, what: "returned", by: a.id });
            }
            if (c.assignee === a.id && OPEN_STATES.includes(c.state) && isLive(c.channel)) {
                this.give(c, null);
                c.waitingSince = this.unanswered(c.id)[0]?.at ?? at;
                c.history.push({ at, what: "returned", by: a.id });
            }
        }
    }
    /** Open conversations a person carries on a channel: offered ones and assigned ones that are not waiting; a live one quiet for
     *  inactive_minutes no longer counts, except a phone call, which lasts until it is ended. */
    load(agent, ch, now) {
        const quiet = isLive(ch) && ch !== "phone";
        let n = 0;
        for (const c of this.held.get(agent) ?? [])
            if (c.channel === ch && (c.offered?.to === agent || (c.assignee === agent && (c.state === "new" || c.state === "open") && !(quiet && now - c.last >= CC.inactive_minutes))))
                n++;
        return n;
    }
    spare(agent, ch, now) { const a = this.agent(agent); return a ? a.capacity[ch] - this.load(agent, ch, now) : 0; }
    // ---- queues and routing -------------------------------------------------------------------------------------------------------
    addQueue(by, q) {
        if (!this.lead(by))
            return { ok: false, why: "role" };
        if (!q.primary.length)
            return { ok: false, why: "group" };
        if (this.queues.some((x) => x.id === q.id))
            return { ok: false, why: "exists" };
        this.queues.push({ id: q.id, name: q.name, channels: [...(q.channels ?? [])], langs: [...(q.langs ?? [])], tags: [...(q.tags ?? [])], priorities: [...(q.priorities ?? [])], primary: [...q.primary],
            fallback: [...(q.fallback ?? [])], skills: [...(q.skills ?? [])], optional: [...(q.optional ?? [])], mode: q.mode ?? "spare_capacity", last: "" });
        return { ok: true, id: q.id };
    }
    /** The first queue whose conditions a conversation meets; none means the standard queue (its group, or everyone). */
    queueOf(c) {
        return this.queues.find((q) => (!q.channels.length || q.channels.includes(c.channel)) && (!q.langs.length || q.langs.some((l) => l === c.lang || l === inBase(c.lang)))
            && (!q.tags.length || q.tags.some((t) => c.tags.includes(t))) && (!q.priorities.length || q.priorities.includes(c.priority))) ?? null;
    }
    /** Conversations waiting for someone, in the register's order: soonest reply due, then priority, then oldest wait. */
    waiting(now) {
        const due = (c) => { const t = this.reply(c, now); return t?.due ?? Number.MAX_SAFE_INTEGER; };
        const list = this.convs.filter((c) => !c.assignee && !c.offered && (c.state === "new" || c.state === "open")), by = new Map(list.map((c) => [c, due(c)]));
        return list.sort((x, y) => by.get(x) - by.get(y) || CC_RANK[y.priority] - CC_RANK[x.priority] || x.waitingSince - y.waitingSince || x.seq - y.seq);
    }
    speaks(a, lang) { return !a.langs.length || a.langs.some((l) => l === lang || inBase(l) === inBase(lang)); }
    /** Could this person ever take it: their role, language and the skills it needs, whatever they are doing now. */
    could(a, c, q) { return a.role !== "observer" && !a.gone && this.speaks(a, c.lang) && (q?.skills ?? []).every((s) => a.skills.includes(s)); }
    eligible(a, c, q, now) {
        if (a.status !== "online" || c.declined.includes(a.id) || !this.could(a, c, q))
            return false;
        const need = [...(q?.skills ?? []), ...(q && now - c.waitingSince < CC.skills_timeout_minutes ? q.optional : [])];
        if (!need.every((s) => a.skills.includes(s)))
            return false;
        return this.spare(a.id, c.channel, now) > 0;
    }
    /** The groups that may take it, first choice first; null is everyone. A hand-over by a person wins over every queue. */
    groupsFor(c, q) { return c.handed ? [[c.handed]] : q ? [q.primary, q.fallback] : c.group ? [[c.group]] : null; }
    pool(c, q, now) {
        const gs = this.groupsFor(c, q);
        if (!gs)
            return this.agents.filter((a) => this.eligible(a, c, null, now));
        for (const g of gs) {
            const p = this.agents.filter((a) => a.groups.some((x) => g.includes(x)) && this.eligible(a, c, q, now));
            if (p.length)
                return p;
        }
        return [];
    }
    queueFor(c) { return c.handed ? null : this.queueOf(c); }
    /** Waiting conversations nobody in the team could ever take, and why: a lead has to add someone or hand them over. */
    nobody(now) {
        return this.waiting(now).flatMap((c) => {
            const q = this.queueFor(c), gs = this.groupsFor(c, q), team = this.agents.filter((a) => !a.gone && a.role !== "observer" && (!gs || gs.some((g) => a.groups.some((x) => g.includes(x)))));
            return team.some((a) => this.could(a, c, q)) ? [] : [{ conv: c.id, why: !team.length ? "group" : !team.some((a) => this.speaks(a, c.lang)) ? "language" : "skill" }];
        });
    }
    /** Offers that were not accepted in time pass on, then every waiting conversation is routed: live ones are offered, others assigned. */
    route(now) {
        for (const c of this.convs)
            if (c.offered && now - c.offered.at >= CC.offer_minutes) {
                c.declined.push(c.offered.to);
                c.history.push({ at: now, what: "not_accepted", by: c.offered.to });
                this.give(c, null);
            }
        let n = 0;
        for (const c of this.waiting(now)) {
            const q = this.queueFor(c);
            let pool = this.pool(c, q, now);
            if (!pool.length && c.declined.length) { // everyone here who could take it let it go once: the round starts again, so no customer is forgotten
                const gs = this.groupsFor(c, q);
                if (!this.agents.some((a) => a.status === "online" && !c.declined.includes(a.id) && this.could(a, c, q) && (!gs || gs.some((g) => a.groups.some((x) => g.includes(x)))))) {
                    c.declined = [];
                    pool = this.pool(c, q, now);
                }
            }
            if (!pool.length)
                continue;
            let pick;
            if (q?.mode === "round_robin") {
                const s = [...pool].sort((x, y) => (x.id < y.id ? -1 : 1));
                pick = s.find((a) => a.id > q.last) ?? s[0];
                q.last = pick.id;
            } // the next one after the last, whoever comes and goes
            else
                pick = [...pool].sort((x, y) => this.spare(y.id, c.channel, now) - this.spare(x.id, c.channel, now)
                    || (x.lastAssigned[c.channel] ?? -1) - (y.lastAssigned[c.channel] ?? -1) || (x.id < y.id ? -1 : 1))[0];
            pick.lastAssigned[c.channel] = now;
            if (isLive(c.channel)) {
                this.give(c, null, { to: pick.id, at: now });
                c.history.push({ at: now, what: "offered", by: pick.id });
            }
            else {
                this.give(c, pick.id);
                c.history.push({ at: now, what: "assigned", by: "routing" });
            }
            n++;
        }
        return n;
    }
    accept(conv, agent, now) {
        const c = this.conv(conv);
        if (!c)
            return { ok: false, why: "conversation" };
        if (c.offered?.to !== agent)
            return { ok: false, why: "not_offered" };
        if (now - c.offered.at >= CC.offer_minutes)
            return { ok: false, why: "too_late" };
        this.give(c, agent);
        c.history.push({ at: now, what: "accepted", by: agent });
        this.active(agent, now);
        return { ok: true };
    }
    decline(conv, agent, now) {
        const c = this.conv(conv);
        if (!c || c.offered?.to !== agent)
            return { ok: false, why: "not_offered" };
        c.declined.push(agent);
        this.give(c, null);
        c.history.push({ at: now, what: "declined", by: agent });
        this.active(agent, now);
        return { ok: true };
    }
    /** Hands a conversation to another group, with a note for them; it goes back to routing. */
    transfer(conv, group, by, note, at) {
        const c = this.conv(conv);
        if (!c)
            return { ok: false, why: "conversation" };
        if (!this.agent(by))
            return { ok: false, why: "agent" };
        if (!note.trim())
            return { ok: false, why: "note" };
        if (!this.agents.some((a) => !a.gone && a.groups.includes(group)))
            return { ok: false, why: "group" };
        const w = this.write(conv, by, "note", note, at);
        if (!w.ok)
            return w;
        c.group = group;
        c.handed = group;
        this.give(c, null);
        c.declined = this.agents.some((a) => a.id !== by && !a.gone && a.groups.includes(group)) ? [by] : [];
        c.waitingSince = at;
        c.history.push({ at, what: "transferred", by });
        return { ok: true };
    }
    /** People who stayed idle for idle_minutes go away; then routing runs. */
    tick(now) {
        let away = 0;
        for (const a of this.agents)
            if (a.status === "online" && now - a.lastActive >= CC.idle_minutes && ![...(this.held.get(a.id) ?? [])].some((c) => c.channel === "phone" && c.assignee === a.id && OPEN_STATES.includes(c.state))) // on a call is never idle
             {
                this.setStatus(a.id, "away", now);
                away++;
            }
        return { away, routed: this.route(now) };
    }
    // ---- service levels -----------------------------------------------------------------------------------------------------------
    cal(id) { return this.calendars.find((c) => c.id === id) ?? this.calendars[0]; }
    /** Business minutes in [a, b) spent in the states a metric counts. */
    counted(c, metric, a, b) {
        const states = CC.metrics[metric], cal = this.cal(c.calendar);
        let sum = 0;
        c.log.forEach((s, i) => {
            const end = i + 1 < c.log.length ? c.log[i + 1].at : Number.MAX_SAFE_INTEGER;
            if (states.includes(s.state))
                sum += bizMinutes(cal, Math.max(a, s.at), Math.min(b, end));
        });
        return sum;
    }
    /** Every time the metric's clock ran, from start to end (null while still running). */
    spans(c, metric) {
        const ms = this.of(c.id).filter((m) => m.kind === "public" && m.author !== IN_ASSISTANT);
        const answers = ms.filter((m) => !m.fromCustomer);
        const first = answers[0];
        const solvedEnd = c.state === "solved" || c.state === "closed" ? c.solvedAt : null;
        if (metric === "first_reply" && !first && solvedEnd !== null)
            return []; // settled without a person: no person's first reply was due
        if (metric === "first_reply")
            return [{ start: c.opened, end: first ? first.at : null }];
        if (metric === "resolution")
            return [{ start: c.opened, end: solvedEnd }];
        const out = [];
        if (!first)
            return out;
        if (metric === "next_reply") {
            const pos = new Map(ms.map((m, i) => [m.id, i]));
            // a customer message already there that this answer (or an earlier one) did not answer: its writer had not read it
            const late = (a) => ms.find((x) => x.fromCustomer && pos.get(x.id) < pos.get(a.id) && (!x.answeredBy || (pos.get(x.answeredBy) ?? -1) > pos.get(a.id)));
            let open = late(first)?.at ?? null;
            for (const m of ms) {
                if (pos.get(m.id) <= pos.get(first.id))
                    continue;
                if (m.fromCustomer && open === null)
                    open = m.at;
                else if (!m.fromCustomer && open !== null) {
                    out.push({ start: open, end: m.at });
                    const left = late(m);
                    open = left ? left.at : null;
                }
            }
            if (open !== null)
                out.push({ start: open, end: null });
            return out;
        }
        answers.forEach((m, i) => out.push({ start: m.at, end: answers[i + 1]?.at ?? solvedEnd })); // periodic update
        return out;
    }
    judge(c, metric, s, now) {
        const target = this.targets[c.priority][metric];
        const elapsed = this.counted(c, metric, s.start, s.end ?? now);
        let state;
        if (s.end !== null)
            state = elapsed <= target ? "met" : "missed";
        else if (elapsed > target)
            state = "missed";
        else if (!CC.metrics[metric].includes(c.state))
            state = "paused";
        else
            state = elapsed * 10000 >= target * SERVICE.sla.at_risk_bp ? "at_risk" : "running";
        const due = state === "running" || state === "at_risk" ? bizAdd(this.cal(c.calendar), now, target - elapsed) : null;
        return { metric, start: s.start, end: s.end, target, elapsed, state, due };
    }
    /** The metric's latest clock on a conversation (null when it never ran). */
    sla(conv, metric, now) {
        const c = this.conv(conv);
        if (!c)
            return null;
        const s = this.spans(c, metric);
        return s.length ? this.judge(c, metric, s[s.length - 1], now) : null;
    }
    /** Every clock the metric ran on a conversation. */
    slaAll(conv, metric, now) { const c = this.conv(conv); return c ? this.spans(c, metric).map((s) => this.judge(c, metric, s, now)) : []; }
    /** The reply clock now running: the first reply until answered, then the next reply. */
    reply(c, now) {
        for (const m of ["first_reply", "next_reply"]) {
            const t = this.sla(c.id, m, now);
            if (t && t.end === null)
                return t;
        }
        return null;
    }
    // ---- the live board and reports ----------------------------------------------------------------------------------------------
    board(now) {
        const byQ = new Map();
        for (const c of this.convs)
            if (!c.assignee && (c.state === "new" || c.state === "open")) {
                const k = this.queueFor(c)?.id ?? "standard";
                (byQ.get(k) ?? byQ.set(k, []).get(k)).push(c);
            }
        const names = [...this.queues.map((q) => [q.id, q.name]), ["standard", ""]];
        const queues = names.filter(([id]) => id !== "standard" || byQ.has("standard")).map(([id, name]) => {
            const cs = byQ.get(id) ?? [], wait = cs.filter((c) => !c.offered), rs = cs.map((c) => this.reply(c, now)).filter((t) => !!t);
            return { id, name, waiting: wait.length, offered: cs.length - wait.length, longest: wait.length ? now - wait.reduce((m, c) => Math.min(m, c.waitingSince), now) : 0, atRisk: rs.filter((t) => t.state === "at_risk").length, missed: rs.filter((t) => t.state === "missed").length };
        });
        const ch = SERVICE.channels;
        const agents = this.agents.filter((a) => a.role !== "observer" && !a.gone).map((a) => ({ id: a.id, name: a.name, status: a.status, custom: a.custom, load: ch.reduce((s, x) => s + this.load(a.id, x, now), 0), capacity: ch.reduce((s, x) => s + a.capacity[x], 0) }));
        return { queues, agents, open: this.convs.filter((c) => OPEN_STATES.includes(c.state)).length, solved: this.convs.filter((c) => c.state === "solved" || c.state === "closed").length };
    }
    /** Met, missed and still running for each metric, over every clock that ran. */
    report(now) {
        const out = {};
        for (const m of CC_METRICS) {
            const r = { met: 0, missed: 0, running: 0 };
            for (const c of this.convs)
                for (const t of this.slaAll(c.id, m, now)) {
                    if (t.state === "met")
                        r.met++;
                    else if (t.state === "missed")
                        r.missed++;
                    else
                        r.running++;
                }
            out[m] = r;
        }
        return out;
    }
}
