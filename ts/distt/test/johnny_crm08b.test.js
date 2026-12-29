/** Johnny's task CRM-08B (catalog/requirements.v1.json): "Moderated community", at Microsoft with an invented sample support team,
 *  customers and a partner. Customers and partners ask and answer in two spaces, one moderated before posts show and one after;
 *  reported posts are settled by a person; the best answer becomes a knowledge article through the service desk; a private matter
 *  moves to a support case. Passes when nothing unmoderated shows where moderation comes first, every report is reviewed by a
 *  person, and private data is never shown. Proves the community of PRT-002. Times are minutes since 1970 (UTC). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveInbox } from "../src/inboxlive.js";
import { LiveService, sampleCalendar } from "../src/servicelive.js";
import { LiveCommunity, cmPrivate } from "../src/communitylive.js";
const T0 = Date.UTC(2027, 0, 11, 9, 0) / 60_000;
const MEMBERS = {
    dana: { kind: "customer", display: "Dana K." }, riya: { kind: "customer", display: "Riya P." }, tom: { kind: "partner", display: "Tom at Northwind" },
    ana: { kind: "staff", display: "Ana (Contoso)" }, max: { kind: "staff", display: "Max (Contoso)" }, sam: { kind: "staff", display: "Sam (Contoso)" }, kim: { kind: "staff", display: "Kim (Contoso)" }, omar: { kind: "staff", display: "Omar (Contoso)" },
};
const PEOPLE = [{ id: "ana", role: "agent" }, { id: "max", role: "lead" }, { id: "sam", role: "service_manager" }, { id: "kim", role: "knowledge_editor" }, { id: "omar", role: "owner" }];
function setUp() {
    const clock = { at: T0 }, inbox = new LiveInbox(), S = new LiveService(inbox), cal = sampleCalendar();
    S.calendars = [cal];
    for (const p of PEOPLE)
        S.addAgent({ id: p.id, name: p.id, role: p.role, skills: ["community"], langs: ["en"], entitlements: ["standard"], online: true, calendar: cal.id, team: "t1" });
    S.addCategory({ id: "community", skills: ["community"], rootCause: false });
    for (const c of ["dana", "riya"])
        S.addCustomer({ id: c, org: "fabrikam", entitlement: "standard", calendar: cal.id });
    const desk = {
        draftArticle: (by, title, text) => { const r = S.draftArticle(by, title, "customers", text, clock.at); return { ok: r.ok, ...(r.id ? { id: r.id } : {}) }; },
        openCase: (_by, customer, subject) => {
            const c = inbox.open("portal", customer, "fabrikam", "en", subject, clock.at);
            if (!c.ok)
                return { ok: false };
            const o = S.open({ conv: c.id, category: "community", priority: "normal", severity: "sev4", at: clock.at });
            return o.ok ? { ok: true, ref: S.refOf(o.id) } : { ok: false };
        },
    };
    const C = new LiveCommunity(PEOPLE, (id) => MEMBERS[id] ?? null, desk, () => clock.at);
    return { C, S, inbox, clock };
}
const flat = (f) => JSON.stringify(f);
test("CRM-08B: nothing unmoderated shows where moderation comes first, every report is settled by a person, private data never shows", () => {
    const { C, S, clock } = setUp();
    // 1. Spaces are opened by the service manager or the owner: customers are moderated before, partners after.
    assert.equal(C.openSpace({ id: "product-help", name: "Product help", audience: "customers", moderation: "before" }, "max").why, "fa_why_role");
    assert.ok(C.openSpace({ id: "product-help", name: "Product help", audience: "customers", moderation: "before" }, "sam").ok);
    assert.ok(C.openSpace({ id: "partners", name: "Partners", audience: "partners", moderation: "after" }, "omar").ok);
    assert.equal(C.openSpace({ id: "partners", name: "Again", audience: "partners", moderation: "after" }, "omar").why, "cu_why_space");
    assert.equal(C.openSpace({ id: "open", name: "Open", audience: "everyone", moderation: "sometimes" }, "omar").why, "cu_why_space");
    // 2. Private data is refused before it is kept: an email address, a phone number, a card number. Only a count is kept.
    assert.deepEqual(cmPrivate("Write to dana.k@fabrikam.example please"), ["email"]);
    assert.deepEqual(cmPrivate("Call me on +1 (425) 555-0100"), ["number"]); // 11 digits
    assert.deepEqual(cmPrivate("My card is 4111 1111 1111 1111"), ["number"]); // 16 digits
    assert.deepEqual(cmPrivate("Version 2027.1 on 3 laptops since 11 January, order 4520"), [], "short numbers are ordinary words");
    assert.equal(C.ask("product-help", "dana", "Cannot sign in", "Call me on +1 (425) 555-0100").why, "cu_why_private");
    assert.equal(C.ask("product-help", "dana", "Mail dana.k@fabrikam.example", "It fails.").why, "cu_why_private", "the title is checked too");
    assert.deepEqual([C.posts.length, C.refused], [0, 2]);
    assert.equal(C.ask("product-help", "tom", "A partner question", "Where is the price list?").why, "fa_why_role", "a partner does not write in the customers' space");
    assert.equal(C.ask("product-help", "stranger", "Hello", "Anyone?").why, "fa_why_role");
    assert.equal(C.ask("product-help", "dana", " ", "No title").why, "cu_why_text");
    // 3. Moderation first: a customer's question shows to nobody else until a moderator who did not write it shows it.
    const q1 = C.ask("product-help", "dana", "Export stops at 500 rows", "The export to a spreadsheet stops after 500 rows. How do I get them all?").id;
    assert.equal(C.post(q1).state, "held");
    assert.equal(C.feed("riya").length, 0, "another customer sees nothing");
    assert.deepEqual(C.feed("dana").map((p) => [p.id, p.state, p.mine]), [[q1, "held", true]], "the writer sees their own post waiting");
    assert.equal(C.answer(q1, "riya", "Same here").why, "fa_why_state", "nobody answers what does not show");
    assert.equal(C.show(q1, "ana").why, "fa_why_role", "an agent is not a moderator");
    assert.ok(C.show(q1, "max").ok);
    assert.deepEqual(C.feed("riya").map((p) => [p.title, p.by]), [["Export stops at 500 rows", "Dana K."]]);
    assert.equal(C.feed("tom").length, 0, "the partner does not read the customers' space");
    //    Staff posts wait too, and nobody shows their own.
    const a1 = C.answer(q1, "max", "Choose All rows in the export box, then Export.").id;
    assert.equal(C.post(a1).state, "held");
    assert.equal(C.show(a1, "max").why, "acl_why_own");
    assert.equal(C.feed("dana")[0].answers.length, 0);
    assert.ok(C.show(a1, "sam").ok);
    const a2 = C.answer(q1, "riya", "It also works from the list menu, under Download.").id;
    assert.ok(C.show(a2, "max").ok);
    const a3 = C.answer(q1, "riya", "Buy my export tool instead, it is cheaper.").id;
    assert.deepEqual(C.queue().map((p) => p.id), [a3]);
    assert.equal(C.remove(a3, "because", "max").why, "acl_why_reason");
    assert.ok(C.remove(a3, "advertising", "max").ok);
    assert.deepEqual(C.feed("dana")[0].answers.map((a) => [a.by, a.state]), [["Max (Contoso)", "shown"], ["Riya P.", "shown"]], "the removed answer shows to nobody");
    assert.equal(C.feed("riya")[0].answers.length, 2, "not even to its writer");
    //    At no moment did a held or removed post reach another member's feed.
    assert.ok(!flat(C.feed("riya")).includes("cheaper"));
    // 4. Moderation after: a partner's post shows at once and waits in the moderators' list until one of them has looked.
    clock.at += 30;
    const q2 = C.ask("partners", "tom", "Co-selling the spring offer", "Can partners quote the spring offer to public bodies?").id;
    assert.equal(C.post(q2).state, "shown");
    assert.deepEqual(C.queue().map((p) => p.id), [q2]);
    assert.equal(C.feed("dana").some((p) => p.id === q2), false, "customers do not read the partners' space");
    assert.ok(C.show(q2, "max").ok);
    assert.deepEqual(C.queue(), []);
    assert.equal(C.show(q2, "sam").why, "fa_why_state", "looked at once");
    const a4 = C.answer(q2, "ana", "Yes, through the public sector price book.").id;
    assert.equal(C.post(a4).state, "shown");
    // 5. Reports: once per person, never on your own post, never hiding anything, settled only by a moderator who neither wrote
    //    the post nor reported it. The writer never learns who reported.
    assert.equal(C.report(a2, "riya", "abuse").why, "cu_why_reported", "not your own post");
    assert.equal(C.report(a2, "tom", "abuse").why, "fa_why_state", "the partner cannot read it");
    assert.equal(C.report(a2, "dana", "rude").why, "acl_why_reason");
    const r1 = C.report(a2, "dana", "wrong_answer", "The list menu has no Download here").id;
    assert.equal(C.report(a2, "dana", "abuse").why, "cu_why_reported", "once per person");
    const r2 = C.report(a4, "max", "wrong_answer", "Public bodies need the framework price").id; // a moderator may report too
    assert.equal(C.post(a2).state, "shown", "a report hides nothing");
    assert.equal(C.openReports().length, 2);
    assert.ok(!flat(C.feed("riya")).includes("dana") && !flat(C.feed("riya")).includes("report"), "who reported is in nobody's feed");
    assert.equal(C.settle(r1, "kept", "ana").why, "fa_why_role");
    assert.equal(C.settle(r2, "removed", "max", "other").why, "acl_why_own", "the reporter does not settle their own report");
    assert.equal(C.settle(r2, "removed", "sam", "nonsense").why, "acl_why_reason");
    assert.ok(C.settle(r1, "kept", "max").ok);
    assert.equal(C.post(a2).state, "shown");
    assert.ok(C.settle(r2, "removed", "sam", "other").ok);
    assert.equal(C.post(a4).state, "removed");
    assert.equal(C.settle(r1, "removed", "sam", "other").why, "fa_why_state", "settled once");
    assert.deepEqual([C.openReports().length, C.reports.every((r) => !!r.settledBy && PEOPLE.some((p) => p.id === r.settledBy))], [0, true], "every report was settled by a person");
    //    A note with a phone number in it is dropped, never kept.
    const a5 = C.answer(q2, "ana", "Use the framework price for public bodies.").id;
    const r3 = C.report(a5, "tom", "other", "Ring me on 425 555 0100 about this").id;
    assert.equal(C.reports.find((r) => r.id === r3).note, "");
    assert.ok(C.settle(r3, "kept", "max").ok);
    // 6. The best answer: the asker or a moderator marks one; a moderator never crowns their own answer.
    assert.equal(C.best(a1, "riya").why, "fa_why_role");
    assert.equal(C.best(a1, "max").why, "acl_why_own");
    assert.ok(C.best(a2, "dana").ok);
    assert.ok(C.best(a1, "dana").ok);
    assert.deepEqual(C.feed("riya")[0].answers.map((a) => [a.by, a.best]), [["Max (Contoso)", true], ["Riya P.", false]], "one best answer, shown first");
    // 7. A shown best answer becomes a knowledge article draft through the service desk, once, and follows the knowledge rules.
    assert.equal(C.toArticle(a2, "max").why, "fa_why_state", "only the best answer");
    assert.equal(C.toArticle(a1, "ana").why, "fa_why_role");
    assert.equal(C.toArticle(a1, "sam").why, "fa_why_role", "the desk lets editors, agents and leads draft");
    const art = C.toArticle(a1, "max");
    assert.ok(art.ok, art.why ?? "");
    assert.equal(C.toArticle(a1, "max").why, "fa_why_state", "once");
    const A = S.article(art.id);
    assert.deepEqual([A.title, A.audience, A.versions[0].state, A.author], ["Export stops at 500 rows", "customers", "draft", "max"]);
    assert.equal(S.portalArticles(true).length, 0, "a draft is not published");
    assert.ok(S.submit(A.id, "max").ok);
    assert.equal(S.approve(A.id, "max", clock.at).why, "role");
    assert.ok(S.approve(A.id, "kim", clock.at).ok);
    assert.deepEqual(S.portalArticles(true).map((x) => x.title), ["Export stops at 500 rows"]);
    assert.ok(!cmPrivate(A.versions[0].text).length);
    // 8. A matter that needs private details moves to a support case, once; the community only shows that it went private.
    const q3 = C.ask("product-help", "riya", "Refund for a double charge", "I was charged twice this month. Who can look at my account?").id;
    assert.ok(C.show(q3, "max").ok);
    assert.equal(C.toCase(q3, "ana").why, "fa_why_role");
    const moved = C.toCase(q3, "max");
    assert.ok(moved.ok, moved.why ?? "");
    assert.ok(/^LOCASE-/.test(moved.id));
    assert.equal(C.toCase(q3, "max").why, "fa_why_state");
    assert.equal(S.cases.length, 1);
    assert.equal(C.answer(q3, "dana", "Me too").why, "fa_why_state", "it continues in private");
    const seen = C.feed("dana").find((p) => p.id === q3);
    assert.equal(seen.inPrivate, true);
    assert.ok(!flat([seen]).includes("LOCASE-"), "the case reference stays with the desk");
    // 9. What a member can ever see: display names only, no ids of people, no email address, no long number, nothing held or removed
    //    that is not their own.
    for (const who of ["dana", "riya", "tom"]) {
        const f = C.feed(who), text = flat(f);
        assert.deepEqual(cmPrivate(text.replace(/CQ-\d+/g, "")), [], who);
        const all = (ps) => ps.flatMap((p) => [p, ...all(p.answers)]);
        assert.ok(all(f).every((p) => p.state === "shown" || p.mine), who);
        assert.ok(all(f).every((p) => Object.values(MEMBERS).some((m) => m.display === p.by)), who);
    }
    //    The log holds who did what; nothing was shown, removed or settled by anyone but a moderator.
    assert.ok(C.log.filter((l) => ["shown", "removed", "looked", "report_settled"].includes(l.what)).every((l) => ["max", "sam", "omar"].includes(l.by)));
    assert.equal(C.log.filter((l) => l.what === "reported").every((l) => l.by === "member"), true, "the log does not name who reported");
});
