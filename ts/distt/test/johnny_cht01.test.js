/** Johnny's task CHT-01 (catalog/requirements.v1.json): "Contact centre inbox", at Microsoft with an invented sample support team of
 *  50 people and invented customers. LynkChat is proven on its own first (ts/src/inboxlive.ts with no other LynkOmni product):
 *  email, text, in-app and chat; one status across channels, idle away and per-channel capacity; queues with conditions, primary and
 *  fallback groups and a skills timeout; live conversations offered and passed on; transfers; saved replies in the customer's
 *  language; the collision guard and one answer per customer message; service levels for the first reply, the next reply, the
 *  periodic update and resolution in business hours with waiting, a holiday and a reopen. Then it is proven again joined with
 *  LynkCRM's cases (ts/src/servicelive.ts) on the same inbox. Passes when no two agents answer the same message, the service level
 *  timers are exact and WhatsApp is never a channel. Every expected figure is worked out beside it (TST-001). Proves ENG-001.
 *  Times are minutes since 1970 (UTC). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveInbox } from "../src/inboxlive.js";
import { LiveService, sampleCalendar } from "../src/servicelive.js";
import { SERVICE } from "../src/service.generated.js";
const T = (y, m, d, h, mi = 0) => Date.UTC(y, m - 1, d, h, mi) / 60_000;
const MON = (h, mi = 0) => T(2026, 12, 14, h, mi); // Monday 14 December 2026
/** The invented team: a01-a30 English support, a31-a40 French support, a41-a50 billing (English and French, skill billing), and a
 *  lead who is in no group. Every capacity is the register's sample default (chat 3, in-app 3, phone 1, text 4, email 8, portal 8). */
function team() {
    const I = new LiveInbox();
    const id = (n) => `a${String(n).padStart(2, "0")}`;
    for (let n = 1; n <= 50; n++) {
        if (n <= 30)
            I.addAgent({ id: id(n), name: `Agent ${n}`, groups: ["en"], langs: ["en"] });
        else if (n <= 40)
            I.addAgent({ id: id(n), name: `Agent ${n}`, groups: ["fr"], langs: ["fr"] });
        else
            I.addAgent({ id: id(n), name: `Agent ${n}`, groups: ["billing"], langs: ["en", "fr"], skills: ["billing"] });
    }
    I.addAgent({ id: "lead", name: "Lead", role: "lead" });
    assert.equal(I.addQueue("lead", { id: "q_billing", name: "Billing", tags: ["billing"], primary: ["billing"], fallback: ["en"], optional: ["billing"] }).ok, true);
    I.addQueue("lead", { id: "q_fr", name: "French", langs: ["fr"], primary: ["fr"] });
    I.addQueue("lead", { id: "q_en", name: "English", langs: ["en"], primary: ["en"] });
    const conv = (ch, lang, at, o = {}) => {
        const c = I.open(ch, "c-sample", "contoso", lang, "Sample question", at, o).id;
        I.fromCustomer(c, "Hello, I need help (sample).", at);
        return c;
    };
    return { I, id, conv };
}
test("CHT-01 standalone: 50 people, capacity per channel, offers passed on when not accepted", () => {
    const { I, id, conv } = team();
    for (let n = 1; n <= 50; n++)
        I.setStatus(id(n), "online", MON(10));
    const cs = Array.from({ length: 150 }, () => conv("chat", "en", MON(10)));
    // 30 English people x chat capacity 3 = 90 offered; 150 - 90 = 60 wait. Every round gives one to each in turn (the most spare
    // capacity, then the longest without a chat, then by name), so everyone carries exactly 3.
    assert.equal(I.route(MON(10)), 90);
    for (let n = 1; n <= 30; n++)
        assert.equal(I.load(id(n), "chat", MON(10)), 3, id(n));
    for (let n = 31; n <= 50; n++)
        assert.equal(I.load(id(n), "chat", MON(10)), 0, "French and billing people never take English chats");
    assert.deepEqual(I.board(MON(10)).queues.find((q) => q.id === "q_en"), { id: "q_en", name: "English", waiting: 60, offered: 90, longest: 0, atRisk: 0, missed: 0 });
    // a01-a29 accept their three at once; a30 does not. a30 had the 30th, 60th and 90th chat (seq 29, 59, 89).
    for (const c of cs) {
        const o = I.conv(c).offered;
        if (o && o.to !== "a30")
            assert.equal(I.accept(c, o.to, MON(10)).ok, true);
    }
    // At 10:01 a30's three offers have waited offer_minutes (1) and pass on. Only a30 has room, but it declined those three, so the
    // next three in order (seq 90, 91, 92) go to a30; 60 still wait: the 3 a30 let go and 57 of seq 93-149.
    assert.equal(I.route(MON(10, 1)), 3);
    assert.deepEqual([cs[29], cs[59], cs[89]].map((c) => [I.conv(c).offered, I.conv(c).declined]), [[null, ["a30"]], [null, ["a30"]], [null, ["a30"]]]);
    assert.deepEqual([cs[90], cs[91], cs[92]].map((c) => I.conv(c).offered?.to), ["a30", "a30", "a30"]);
    assert.equal(I.waiting(MON(10, 1)).length, 60);
    assert.equal(I.accept(cs[90], "a30", MON(10, 2)).why, "too_late"); // 10:02 is a minute after the offer
    // Email waits for no offer: 5 English emails go to the people with most email room (all 8): a01-a05, one each.
    const em = Array.from({ length: 5 }, () => conv("email", "en", MON(10, 3)));
    I.route(MON(10, 3));
    assert.deepEqual(em.map((c) => I.conv(c).assignee), ["a01", "a02", "a03", "a04", "a05"]);
    assert.equal(I.spare("a01", "email", MON(10, 3)), 7); // 8 - 1
    // Text and in-app have their own capacity: a01 still takes 4 texts although its chats are full.
    const tx = Array.from({ length: 4 }, () => conv("text", "en", MON(10, 4), { group: "en" }));
    for (const c of tx)
        I.assign(c, "a01", MON(10, 4));
    assert.equal(I.spare("a01", "text", MON(10, 4)), 0);
    // Never WhatsApp: no channel outside the register can be opened.
    assert.equal(I.open("whatsapp", "c-sample", "contoso", "en", "", MON(10)).why, "channel");
    assert.equal(SERVICE.channels.some((c) => c.toLowerCase().includes("whatsapp")), false);
});
test("CHT-01 standalone: no two agents ever answer the same message", () => {
    const { I, id, conv } = team();
    for (let n = 1; n <= 50; n++)
        I.setStatus(id(n), "online", MON(9));
    // Assigned conversation: a02 is held while a01 has it open, then because it is a01's; a01 answers; a02's confirmed answer goes
    // but answers nothing, because the only customer message is already answered.
    const x = conv("email", "en", MON(10));
    I.route(MON(10));
    assert.equal(I.conv(x).assignee, "a01");
    I.look(x, "a01", MON(10, 2));
    assert.deepEqual(I.write(x, "a02", "public", "Answer (sample).", MON(10, 3)), { ok: false, why: "someone_else", held: true }); // 60 s < 120 s
    assert.deepEqual(I.write(x, "a02", "public", "Answer (sample).", MON(10, 5)), { ok: false, why: "assigned_to_other", held: true }); // 180 s > 120 s
    const a1 = I.write(x, "a01", "public", "Answer from a01 (sample).", MON(10, 5));
    assert.equal(a1.answered, 1);
    assert.equal(I.write(x, "a02", "public", "Answer from a02 (sample).", MON(10, 6), true).answered, 0);
    // A stale draft on an unassigned conversation: a03 and a04 both read message m at 11:00; a03 sends at 11:03 (a04's look is 180 s
    // old, so no collision); a04 sends at 11:06 (a03's own look at 11:03 is 180 s old by then) from the same read and is held
    // because an answer came after what it saw.
    const y = I.open("in_app", "c-sample", "contoso", "en", "", MON(11)).id;
    const m = I.fromCustomer(y, "Is my order on its way? (sample)", MON(11)).id;
    I.look(y, "a03", MON(11));
    I.look(y, "a04", MON(11));
    assert.equal(I.write(y, "a03", "public", "Yes (sample).", MON(11, 3), false, m).answered, 1);
    assert.deepEqual(I.write(y, "a04", "public", "Yes it is (sample).", MON(11, 6), false, m), { ok: false, why: "answered_meanwhile", held: true });
    // 100 conversations, two people pressing through on each (confirm): 100 customer messages, 200 answers, each message answered by
    // exactly one answer of one person; 100 answers answered 1 message and 100 answered 0.
    let ones = 0, zeros = 0;
    for (let k = 0; k < 100; k++) {
        const c = I.open("chat", "c-sample", "contoso", "en", "", MON(12)).id;
        I.fromCustomer(c, "Hello (sample).", MON(12));
        for (const who of [id(1 + (k % 50)), id(1 + ((k + 17) % 50))]) {
            const r = I.write(c, who, "public", "On it (sample).", MON(12, 1), true);
            if (r.answered === 1)
                ones++;
            else if (r.answered === 0)
                zeros++;
        }
    }
    assert.deepEqual([ones, zeros], [100, 100]);
    for (const msg of I.messages.filter((q) => q.fromCustomer)) {
        const by = I.messages.filter((q) => q.answers.includes(msg.id));
        assert.equal(by.length, 1, msg.id);
        assert.equal(msg.answeredBy, by[0].id);
    }
    // An observer writes notes only; notes never reach the customer.
    I.addAgent({ id: "obs", name: "Observer", role: "observer", groups: ["en"] });
    assert.equal(I.write(x, "obs", "public", "Hi (sample).", MON(13), true).why, "observer");
    assert.equal(I.write(x, "obs", "note", "Check the old plan (internal).", MON(13)).ok, true);
    assert.equal(I.customerView(x).some((q) => q.kind === "note"), false);
    assert.equal(I.staffView(x).filter((q) => q.kind === "note").length, 1);
});
test("CHT-01 standalone: service level timers exact in business hours, waiting, a holiday and a reopen", () => {
    const { I } = team();
    // Office hours Monday to Friday 09:00 to 17:00 UTC; Christmas Day 2026 (Friday 25 December) is a holiday. High priority targets:
    // first reply 60, next reply 60, periodic update 480, resolution 960 business minutes.
    I.calendars = [{ ...sampleCalendar(), holidays: ["2026-12-25"] }];
    const c = I.open("email", "c-sample", "contoso", "en", "", T(2026, 12, 18, 16, 30), { priority: "high" }).id; // Friday 16:30
    I.fromCustomer(c, "Our invoices fail to send (sample).", T(2026, 12, 18, 16, 30));
    I.assign(c, "a01", T(2026, 12, 18, 16, 30));
    // Monday 21 09:20: Friday 16:30-17:00 = 30, the weekend 0, Monday 09:00-09:20 = 20: 50 of 60. 50 x 10000 >= 60 x 7500, so at
    // risk; 10 minutes left, due Monday 09:30.
    assert.deepEqual(I.sla(c, "first_reply", T(2026, 12, 21, 9, 20)), { metric: "first_reply", start: T(2026, 12, 18, 16, 30), end: null, target: 60, elapsed: 50, state: "at_risk", due: T(2026, 12, 21, 9, 30) });
    // Answer at Monday 09:40: 30 + 40 = 70 > 60, missed. Then waiting on the customer (pending): every clock stops.
    I.write(c, "a01", "public", "We are looking (sample).", T(2026, 12, 21, 9, 40));
    assert.deepEqual([I.sla(c, "first_reply", T(2026, 12, 21, 9, 40)).elapsed, I.sla(c, "first_reply", T(2026, 12, 21, 9, 40)).state], [70, "missed"]);
    I.setState(c, "pending", "a01", T(2026, 12, 21, 9, 40));
    // Monday 12:00 while pending: resolution 30 + 40 = 70, paused; the periodic update started at 09:40 and has counted 0, paused.
    assert.deepEqual([I.sla(c, "resolution", T(2026, 12, 21, 12)).elapsed, I.sla(c, "resolution", T(2026, 12, 21, 12)).state], [70, "paused"]);
    assert.deepEqual([I.sla(c, "periodic_update", T(2026, 12, 21, 12)).elapsed, I.sla(c, "periodic_update", T(2026, 12, 21, 12)).state], [0, "paused"]);
    // Tuesday 22 10:00 the customer answers (open again; the next reply starts); a01 answers at 10:45: 45 of 60, met. The first
    // periodic update ran Monday 09:40 to Tuesday 10:45 but counted only open time, Tuesday 10:00-10:45 = 45, met.
    I.fromCustomer(c, "Here is the log (sample).", T(2026, 12, 22, 10));
    assert.equal(I.conv(c).state, "open");
    I.write(c, "a01", "public", "Found it (sample).", T(2026, 12, 22, 10, 45));
    // Thursday 24 16:40 the customer writes again; a01 answers Monday 28 09:15: Thursday 16:40-17:00 = 20, Christmas 0, the weekend
    // 0, Monday 09:00-09:15 = 15: 35 of 60, met.
    I.fromCustomer(c, "Still failing (sample).", T(2026, 12, 24, 16, 40));
    I.write(c, "a01", "public", "Fixed now (sample).", T(2026, 12, 28, 9, 15));
    assert.deepEqual(I.slaAll(c, "next_reply", T(2026, 12, 28, 9, 15)).map((t) => [t.elapsed, t.state]), [[45, "met"], [35, "met"]]);
    // Solved Monday 28 09:30. Periodic updates: 45 met; Tuesday 10:45 to Monday 09:15 = Tuesday 10:45-17:00 375 + Wednesday 480 +
    // Thursday 480 + Monday 15 = 1350 > 480, missed; Monday 09:15-09:30 = 15, met.
    I.setState(c, "solved", "a01", T(2026, 12, 28, 9, 30));
    assert.deepEqual(I.slaAll(c, "periodic_update", T(2026, 12, 28, 10)).map((t) => [t.elapsed, t.state]), [[45, "met"], [1350, "missed"], [15, "met"]]);
    // Resolution: new Friday 30 + Monday 21 09:00-09:40 40 + Tuesday 10:00-17:00 420 + Wednesday 480 + Thursday 480 + Christmas 0 +
    // Monday 28 09:00-09:30 30 = 1480 > 960, missed.
    assert.deepEqual([I.sla(c, "resolution", T(2026, 12, 28, 10)).elapsed, I.sla(c, "resolution", T(2026, 12, 28, 10)).state], [1480, "missed"]);
    // A reply within reopen_days (7) opens it again; the resolution clock goes on from 1480: Monday 28 11:00-11:30 adds 30 = 1510.
    I.fromCustomer(c, "One more question (sample).", T(2026, 12, 28, 11));
    assert.deepEqual([I.sla(c, "resolution", T(2026, 12, 28, 11, 30)).elapsed, I.sla(c, "resolution", T(2026, 12, 28, 11, 30)).end], [1510, null]);
    I.setState(c, "solved", "a01", T(2026, 12, 28, 11, 30));
    I.setState(c, "closed", "a01", T(2026, 12, 28, 12));
    const later = I.fromCustomer(c, "Hello? (sample)", T(2026, 12, 28, 13));
    assert.equal(later.why, "closed");
    assert.notEqual(later.conv, c); // it goes on in a new conversation
    // The report counts every clock that ran: first reply 1 missed; next reply 2 met plus the reopen's still unanswered 1; periodic
    // update 2 met and 1 missed (the reopen did not start one: it starts only at an answer); resolution 1 missed (1510 > 960). The new
    // conversation opened at 13:00 adds its own first reply and resolution, both still running.
    assert.deepEqual(I.report(T(2026, 12, 28, 13)), {
        first_reply: { met: 0, missed: 1, running: 1 }, next_reply: { met: 2, missed: 0, running: 1 },
        periodic_update: { met: 2, missed: 1, running: 0 }, resolution: { met: 0, missed: 1, running: 1 },
    });
});
test("CHT-01 standalone: statuses, idle away, skills timeout, transfer, round robin and saved replies in the customer's language", () => {
    const { I, id, conv } = team();
    for (let n = 1; n <= 40; n++)
        I.setStatus(id(n), "online", MON(10)); // the billing group is not in yet
    // A billing email at 10:00: the billing group is offline, the English fallback lacks the optional skill billing, so it waits; at
    // 10:05 (skills_timeout_minutes 5) the optional skill no longer counts and a01 takes it (most email room, then by name).
    const b = conv("email", "en", MON(10), { tags: ["billing"] });
    assert.equal(I.queueOf(I.conv(b)).id, "q_billing");
    assert.equal(I.route(MON(10, 4)), 0);
    assert.equal(I.route(MON(10, 5)), 1);
    assert.equal(I.conv(b).assignee, "a01");
    // A French chat and a French email at 10:06: both go to a31 (each channel's room and time are counted on their own). a31 accepts
    // the chat at 10:06 and does nothing more, while everyone else is active at 10:15; at 10:16 (idle_minutes 10) a31 goes away: the
    // live chat goes back to the queue and is offered to a32 (most chat room, never had a chat, then by name), the email stays.
    const fc = conv("chat", "fr", MON(10, 6));
    const fe = conv("email", "fr", MON(10, 6));
    for (let n = 1; n <= 40; n++)
        if (n !== 31)
            I.setStatus(id(n), "online", MON(10, 15));
    I.route(MON(10, 6));
    assert.equal(I.conv(fc).offered?.to, "a31");
    I.accept(fc, "a31", MON(10, 6));
    assert.equal(I.conv(fe).assignee, "a31");
    const t = I.tick(MON(10, 16));
    assert.equal(I.agent("a31").status, "away");
    assert.equal(t.away, 1); // everyone else was active at 10:15 or later
    assert.equal(I.conv(fe).assignee, "a31");
    assert.deepEqual([I.conv(fc).assignee, I.conv(fc).offered?.to], [null, "a32"]);
    // Custom statuses only from the lead's list, and they count as away.
    assert.equal(I.setStatus("a33", "away", MON(10, 17), "In a meeting").why, "custom");
    assert.equal(I.addCustomStatus("a01", "In a meeting").why, "role");
    assert.equal(I.addCustomStatus("lead", "In a meeting").ok, true);
    assert.equal(I.setStatus("a33", "away", MON(10, 17), "In a meeting").ok, true);
    // Transfer with a note: a01 hands the billing email to the French group. At 10:20 it routes first (its reply is due before the
    // chat's): a31 and a33 are away, a32 to a40 all have 8 email room and never had an email, so a32 by name.
    assert.equal(I.transfer(b, "fr", "a01", "", MON(10, 20)).why, "note");
    assert.equal(I.transfer(b, "fr", "a01", "Customer prefers French (internal).", MON(10, 20)).ok, true);
    assert.equal(I.conv(b).assignee, null);
    I.conv(b).tags = [];
    I.conv(b).lang = "fr";
    I.route(MON(10, 20));
    assert.equal(I.conv(b).assignee, "a32");
    // Round robin: a text queue for the English group takes turns by name regardless of load.
    I.addQueue("lead", { id: "q_text", name: "Text", channels: ["text"], primary: ["en"], mode: "round_robin" });
    I.queues.unshift(I.queues.pop()); // put it first so it matches before the language queues
    const txt = Array.from({ length: 3 }, () => conv("text", "en", MON(10, 30)));
    I.route(MON(10, 30));
    assert.deepEqual(txt.map((c) => I.conv(c).assignee), ["a01", "a02", "a03"]);
    // Saved replies: the French variant is used on a French conversation, and the reply's state (pending) and tag apply; a personal
    // reply is only for its owner (a32, who now has the email).
    const sr = I.addSaved("Refund", "Hello, your refund of {amount} is on its way (sample).", { state: "pending", tags: ["refund"], variants: { fr: "Bonjour, votre remboursement de {amount} est en route (exemple)." } }).id;
    const mine = I.addSaved("Mine", "My own words (sample).", { owner: "a32" }).id;
    assert.equal(I.useSaved(b, sr, "a32", {}, MON(10, 40)).why, "placeholder");
    assert.equal(I.useSaved(b, sr, "a32", { amount: "20,00" }, MON(10, 40)).ok, true);
    assert.equal(I.customerView(b).at(-1).text, "Bonjour, votre remboursement de 20,00 est en route (exemple).");
    assert.deepEqual([I.conv(b).state, I.conv(b).tags, I.saved[0].uses], ["pending", ["refund"], 1]);
    assert.equal(I.useSaved(b, mine, "a01", {}, MON(10, 41)).why, "saved_reply");
    assert.deepEqual(I.savedFor("a32").map((s) => s.title), ["Refund", "Mine"]);
});
test("CHT-01 joined with LynkCRM: the case and the conversation keep one assignee, one answer per message and the same clock", () => {
    const I = new LiveInbox();
    const S = new LiveService(I, null);
    const cal = { ...sampleCalendar(), holidays: ["2026-12-25"] };
    S.calendars = [cal];
    I.calendars = [cal];
    for (const a of ["ana", "ben"]) {
        S.addAgent({ id: a, name: a, role: "agent", skills: ["billing"], langs: ["en"], entitlements: ["standard"], online: true, calendar: cal.id, team: "t1" });
        I.addAgent({ id: a, name: a, groups: ["en"], langs: ["en"] });
    }
    S.addCategory({ id: "billing", skills: ["billing"], rootCause: false });
    S.addCustomer({ id: "c-contoso", org: "contoso", entitlement: "standard", calendar: cal.id });
    const c = I.open("email", "c-contoso", "contoso", "en", "", T(2026, 12, 18, 16, 30), { priority: "normal" }).id;
    I.fromCustomer(c, "Help (sample).", T(2026, 12, 18, 16, 30));
    const k = S.open({ conv: c, category: "billing", priority: "normal", severity: "sev3", at: T(2026, 12, 18, 16, 30) }).id;
    // LynkCRM's routing assigns the case and, through LynkChat, the conversation: both to ana (least open, then by name).
    assert.deepEqual([S.case(k).agent, I.conv(c).assignee], ["ana", "ana"]);
    // Ben answering the case is held by LynkChat's rule (the conversation is ana's); ana's answer answers the one message.
    assert.equal(S.answer(k, "ben", "public", "Hi (sample).", T(2026, 12, 21, 9, 10)).why, "assigned_to_other");
    assert.equal(S.answer(k, "ana", "public", "Hi, on it (sample).", T(2026, 12, 21, 9, 15)).ok, true);
    assert.equal(I.unanswered(c).length, 0);
    // Both clocks count the same business minutes: Friday 16:30-17:00 30 + Monday 09:00-09:15 15 = 45; LynkChat's normal first
    // reply target is 240 and LynkCRM's standard one 240 too: met in both.
    const crm = S.sla(k, "first", T(2026, 12, 21, 9, 15)), chat = I.sla(c, "first_reply", T(2026, 12, 21, 9, 15));
    assert.deepEqual([crm.elapsed, crm.state, chat.elapsed, chat.state], [45, "met", 45, "met"]);
});
