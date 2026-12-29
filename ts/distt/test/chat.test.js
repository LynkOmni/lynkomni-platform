import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canMove, shownState, editAllowed, ordered, hasWord, mask, liveSign, ownConnection, chatSoundFor, routeSupport, routeTeam, escalate, replyTime, offlineRule, cardAction, toolsOk, identityPicture, identityLabel, identityHeader, identityLine } from "../src/chat.js";
import { CHAT } from "../src/chat.generated.js";
const root = new URL("../../..", import.meta.url).pathname;
const V = JSON.parse(readFileSync(`${root}/contract/vectors/chat.v1.json`, "utf8"));
test("message states, edits and order agree with the Python reference (CHAT UPDATE)", () => {
    for (const c of V.moves)
        assert.equal(canMove(CHAT, c.from, c.to, c.writer), c.expect, JSON.stringify(c));
    for (const c of V.shown)
        assert.equal(shownState(c.state, c.reader, c.seen), c.expect, JSON.stringify(c));
    for (const c of V.edits)
        assert.equal(editAllowed(CHAT, c.body, c.author, c.me, c.min), c.expect, JSON.stringify(c));
    assert.deepEqual(ordered(V.ordered.in).map((m) => m.id), V.ordered.expect);
});
test("masking: card numbers and codes never leave the device", () => {
    for (const c of V.words)
        assert.equal(hasWord(c.text, c.word), c.expect, JSON.stringify(c));
    for (const c of V.mask)
        assert.deepEqual(mask(CHAT, c.text, c.words), c.expect, JSON.stringify(c));
});
test("live signs, own connection and sounds agree", () => {
    for (const c of V.signs)
        assert.deepEqual(liveSign(CHAT, c.sign, c.author, { onlineBoth: c.o.online_both, reducedMotion: c.o.reduced_motion, teamView: c.o.team_view, senderAllows: c.o.sender_allows }), c.expect, JSON.stringify(c));
    for (const c of V.connection)
        assert.deepEqual(ownConnection(CHAT, c.online, c.was, c.n), c.expect, JSON.stringify(c));
    for (const c of V.sounds)
        assert.deepEqual(chatSoundFor(CHAT, c.event, c.s), c.expect, JSON.stringify(c));
});
test("routing agrees: support and a business's own team", () => {
    for (const c of V.route)
        assert.deepEqual(routeSupport(CHAT, c.conv, V.helpers, c.open_now), c.expect, JSON.stringify(c));
    for (const c of V.team)
        assert.deepEqual(routeTeam(CHAT, c.conv, c.staff, c.mode, c.turn), c.expect, JSON.stringify(c));
});
test("offline rules, cards, tools, escalation and reply time agree", () => {
    for (const [w, want] of Object.entries(V.offline))
        assert.equal(offlineRule(CHAT, w), want, w);
    for (const c of V.cards)
        assert.equal(cardAction(CHAT, c.kind, c.action, c.online), c.expect, JSON.stringify(c));
    for (const c of V.tools)
        assert.equal(toolsOk(CHAT, c.choices, c.fields), c.expect, JSON.stringify(c));
    for (const c of V.escalate)
        assert.equal(escalate(CHAT, c.min, c.setting), c.expect, JSON.stringify(c));
    for (const c of V.reply_time)
        assert.equal(replyTime(c.xs), c.expect, JSON.stringify(c.xs));
});
test("chat identity agrees with the Python reference (CHAT IDENTITY 119)", () => {
    for (const c of V.identity.pictures)
        assert.deepEqual(identityPicture(CHAT, c.who, c.place), c.expect, JSON.stringify(c));
    for (const c of V.identity.labels)
        assert.deepEqual(identityLabel(CHAT, c.author, { name: c.name, supervisor: c.supervisor, business: c.business, ownAssistant: c.own }), c.expect, JSON.stringify(c));
    for (const c of V.identity.headers)
        assert.deepEqual(identityHeader(CHAT, c.who, c.name, c.supervisor), c.expect, JSON.stringify(c));
    for (const c of V.identity.lines)
        assert.deepEqual(identityLine(CHAT, c.kind, c.values), c.expect, JSON.stringify(c));
    // both pictures are always the same circle size in the same place
    for (const place of ["list", "header", "message", "label"])
        assert.equal(identityPicture(CHAT, "assistant", place).size_px, identityPicture(CHAT, "support", place).size_px);
    assert.equal(identityPicture(CHAT, "assistant", "message").small, false); // the full picture from 28 px
    assert.equal(identityPicture(CHAT, "assistant", "label").small, true);
    assert.equal(identityPicture(CHAT, "support", "message").small, true); // the small-size emblem beside a message
});
