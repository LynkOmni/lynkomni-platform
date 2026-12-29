import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pcControlsHtml, pcDelivers, pcDesk, pcFirstContact, pcHeadHtml, pcInbox, pcInboxHtml, pcLookAlike, pcMay } from "../src/personchats.js";
import { PERSON_CHATS } from "../src/personchats.generated.js";
import { CHAT } from "../src/chat.generated.js";
const root = new URL("../../..", import.meta.url).pathname;
const V = JSON.parse(readFileSync(`${root}/contract/vectors/person-chats.v1.json`, "utf8"));
const look = (online = true) => ({ t: (k, v) => (v ? `${k}${JSON.stringify(v)}` : k), icon: (id) => `<i data-ic="${id}"></i>`, chip: (s) => `[${s}]`, clock: (at) => `at${at}`,
    esc: (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), btn: { primary: "primary", secondary: "secondary" }, online });
test("a person's chat rules agree with the Python reference (CHAT UPDATE 74)", () => {
    for (const c of V.inbox)
        assert.deepEqual(pcInbox(c.in[0], c.in[1]), c.out, JSON.stringify(c.in));
    for (const c of V.look_alike)
        assert.equal(pcLookAlike(c.in[0], c.in[1]), c.out, JSON.stringify(c.in));
    for (const c of V.may)
        assert.equal(pcMay(c.in[0], c.in[1]), c.out, JSON.stringify(c.in));
    for (const c of V.delivers)
        assert.equal(pcDelivers(c.in[0], c.in[1], c.in[2]), c.out, JSON.stringify(c.in));
    for (const c of V.desk)
        assert.equal(pcDesk(c.in[0]), c.out, JSON.stringify(c.in));
    for (const c of V.first_contact)
        assert.equal(pcFirstContact(c.in[0], c.in[1], c.in[2]), c.out, JSON.stringify(c.in));
});
test("the inbox pins LynkSupport, puts the newest first and keeps blocked businesses apart with Unblock", () => {
    const rows = [
        { id: "a", business: "shop.a", name: "Shop A", last: "hello", at: 100, unread: 0 },
        { id: "s", business: "lynksupport", name: "LynkSupport", last: "", at: null, unread: 0, support: true },
        { id: "b", business: "shop.b", name: "Shop B", last: "new", at: 300, unread: 2 },
        { id: "c", business: "shop.c", name: "Shop C", last: "x", at: 900, unread: 0 },
    ];
    const html = pcInboxHtml(CHAT, rows, ["shop.c"], look(), "pinned");
    const at = (x) => html.indexOf(`data-act="pc:open:${x}"`);
    assert.ok(at("s") >= 0 && at("s") < at("b") && at("b") < at("a"));
    assert.equal(at("c"), -1, "a blocked business is not in the inbox");
    assert.match(html, /data-act="pc:unblock:shop\.c"/);
    assert.match(html, /data-order="fixed" data-why="time_size"/);
    assert.match(html, /ch_protected_note/);
    assert.doesNotMatch(html, /pc_none/);
    assert.match(pcInboxHtml(CHAT, [rows[1]], [], look(), "pinned"), /pc_none/, "only LynkSupport: the empty state says what to do");
});
test("above a conversation: the verified mark in words, the look-alike warning and the first-contact notice", () => {
    const real = { username: "mamas.kitchen", name: "Mama's Kitchen", verified: true };
    const yes = pcHeadHtml(real, look(), { lookAlike: null, firstContact: false });
    assert.match(yes, /pc_verified/);
    assert.doesNotMatch(yes, /pc_lookalike|pc_first/);
    const copy = pcHeadHtml({ username: "mamas_kitchen", name: "Mamas Kitchen" }, look(), { lookAlike: real, firstContact: true });
    assert.doesNotMatch(copy, /pc_verified/);
    assert.match(copy, /pc_lookalike/);
    assert.match(copy, /mamas\.kitchen/);
    assert.match(copy, /pc_first/);
});
test("the person's choices: LynkSupport can only be muted, changes need the cloud, a report asks why", () => {
    const s = { muted: null, stopped: false, blocked: false, reportOpen: false, reported: false };
    const support = pcControlsHtml(CHAT, s, look(), true);
    assert.match(support, /data-act="pc:mute:/);
    assert.doesNotMatch(support, /pc:stop|pc:block|pc:report/);
    const shop = pcControlsHtml(CHAT, s, look());
    for (const a of ["pc:stop", "pc:block", "pc:report"])
        assert.ok(shop.includes(`data-act="${a}"`), a);
    assert.doesNotMatch(shop, /pc:reason:/);
    const why = pcControlsHtml(CHAT, { ...s, reportOpen: true }, look());
    for (const r of Object.keys(PERSON_CHATS.report_reasons))
        assert.ok(why.includes(`data-act="pc:reason:${r}"`), r);
    const done = pcControlsHtml(CHAT, { ...s, blocked: true, reported: true }, look());
    assert.match(done, /pc_reported/);
    assert.match(done, /pc_blocked_note/);
    assert.doesNotMatch(done, /data-act="pc:report"/);
    const off = pcControlsHtml(CHAT, s, look(false));
    assert.match(off, /data-act="pc:stop" disabled|data-act="pc:stop"[^>]* disabled/);
    assert.match(off, /fd_go_online/);
});
