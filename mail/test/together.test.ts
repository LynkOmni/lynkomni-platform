/** Write together: whatever two, three or five people type at the same moment, everybody ends with the same email and nobody's words are lost. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { applied, changed, lengthOf, moved, placed, rowOf, Side, tame } from "../src/together.js"; import { company, home, mate, says, v, type Home } from "./home.js"; import { FileSql } from "../hosts/node/store.js"; import { Mailbox } from "../src/mailbox.js"; import type { Change, Writer } from "../src/together.js";

const dice = (seed: number): (() => number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const BITS = ["a", "b", " ", "ö", "日", "😀", "&amp;", "<b>", "</b>", "<br>", "<p>", "</p>"], some = (r: () => number, n: number): string[] => Array.from({ length: n }, () => BITS[Math.floor(r() * BITS.length)]!);
/** Types, takes out or replaces somewhere. */
const edit = (row: string[], r: () => number): string[] => { const l = [...row], n = 1 + Math.floor(r() * 3); for (let i = 0; i < n; i++) { const at = Math.floor(r() * (l.length + 1)); l.splice(at, Math.floor(r() * 4), ...some(r, Math.floor(r() * 5))); } return l; };

test("a change says exactly what it does, and two changes moved over each other end alike", () => {
  const r = dice(7); for (let i = 0; i < 4000; i++) { const a = some(r, Math.floor(r() * 30)), b = edit(a, r), c = edit(a, r), x = changed(a, b), y = changed(a, c); assert.deepEqual(applied(a, x), b); assert.ok(lengthOf(x)! <= a.length); assert.deepEqual(applied(b, moved(y, x, false)), applied(c, moved(x, y, true))); }
  const long = some(r, 5000), far = [...long]; far.splice(10, 0, "x"); far.splice(4900, 1); assert.equal(changed(long, far).filter((x) => typeof x !== "number" || x < 0).length, 2, "two places stay two small changes"); assert.deepEqual(applied(long, changed(long, some(r, 5000))).length, 5000);
  assert.deepEqual([placed(3, [1, "zz"]), placed(1, [1, "zz"]), placed(5, [2, -2]), placed(3, [2, -4]), placed(4, [9])], [5, 1, 3, 2, 4]);
});
test("nothing that could run, ask or phone home gets into a shared email", () => {
  assert.equal(rowOf('<p onclick="x()">Hi<script>alert(1)</script><img src="' + "https://spy.example/p.gif" + '" onerror="x()"><img src="cid:a1" data-cid="a1"><form><input></form><a href="javascript:x()">go</a><a href="https://ok.example/?a=1&amp;b=2">ok</a><!-- no --></p>').join(""), '<p>Hi<img><img src="cid:a1" data-cid="a1"><a>go</a><a href="https://ok.example/?a=1&amp;b=2">ok</a></p>');
  assert.equal(tame('<span style="color: rgb(1, 2, 3); font-weight: bold;">'), '<span style="color: rgb(1, 2, 3); font-weight: bold;">'); assert.equal(tame('<div style="background-image:url(https://spy.example)">'), "<div>"); assert.equal(rowOf("a < b & c").join(""), "a &lt; b &amp; c"); const twice = rowOf('<P STYLE="color:red">x</P><br/>').join(""); assert.equal(rowOf(twice).join(""), twice);
});
test("five people, slow lines, answers that get lost: everybody ends with the same words", () => {
  for (let seed = 1; seed <= 25; seed++) {
    const r = dice(seed), b = new Mailbox(new FileSql(":memory:"), "ama"), first = "<p>Dear Mei,</p><p>We would come on Wednesday.</p>", { id } = b.saveLetter("", { html: first, subject: "Visit" }, 1); b.withAsk(id, [], "Ama", 1); let k = 0;
    const l = Array.from({ length: 2 + seed % 4 }, (_x, i) => ({ who: { person: `p${i}`, name: `P${i}`, address: `p${i}@x.example` }, side: new Side(0, rowOf(first), () => `t${++k}`), row: rowOf(first), flight: null as null | { rev: number; op: Change | null; turn: string }, answer: null as null | ReturnType<Mailbox["withTake"]> }));
    const beat = (x: (typeof l)[number], lose: boolean): void => { if (x.answer) { const g = x.side.got(x.answer, x.row); if (g) x.row = g.row; x.answer = null; return; } const s = x.side.send(x.row), a = b.withTake(id, x.who, { ...s, pos: 0 }, 1000 + k); if (!lose) x.answer = a; };
    for (let i = 0; i < 300; i++) { const x = l[Math.floor(r() * l.length)]!; if (r() < 0.6) x.row = edit(x.row, r); if (r() < 0.7) beat(x, r() < 0.2); } for (let i = 0; i < 12; i++) for (const x of l) beat(x, false);
    const doc = b.letter(id)!.letter.html; for (const x of l) assert.equal(x.row.join(""), doc, `seed ${seed}`);
  }
});
test("from the question to the send: a colleague writes in this one email and in nothing else, and one sends it", async () => {
  const x: Home = home("own"), a = await company(x, "c1", "bank.example");
  const kofi = await mate(x, a, "Kofi"), yaw = await mate(x, a, "Yaw"), ask = <T>(token: string, name: string, args: Record<string, unknown>): Promise<T> => x.ask(name, token, args).then((r) => v<T>(r));
  const { id } = await ask<{ id: string }>(a.token, "letter.save", { box: a.box, id: "", version: 0, letter: { from: "ama@bank.example", name: "Ama", to: [{ name: "", address: "mei@far.example" }], cc: [], bcc: [], subject: "Visit", html: "<p>Dear Mei,</p>", text: "Dear Mei,", files: [] } }), at = `${a.box}.${id}`;
  const l = await ask<{ people: { id: string; name: string }[] }>(a.token, "with", { box: a.box, id }); assert.ok(l.people.some((p) => p.id === kofi.id) && !l.people.some((p) => p.name.startsWith("Ama"))); says(await x.ask("with.open", kofi.token, { at }), "with_over"); await ask(a.token, "with.ask", { box: a.box, id, people: [kofi.id] }); await x.h.clock(x.clock.now + 1000);
  const box = x.h.mailboxHere("c1", kofi.id), row = box.list("inbox").rows.find((r) => r.subject.includes("Visit"))!; assert.equal(row.subject, "Write with me: Visit"); assert.match(JSON.stringify(await ask(kofi.token, "mail.open", { box: kofi.id, id: (await box.thread(row.thread))[0]!.id })), new RegExp(`with=${at.replace(".", "\\.")}`));
  const o = await ask<{ rev: number; doc: string; ours: boolean; people: Writer[] }>(kofi.token, "with.open", { at }); assert.deepEqual([o.rev, o.doc, o.ours], [0, "<p>Dear Mei,</p>", false]); says(await x.ask("with.open", yaw.token, { at }), "with_over"); says(await x.ask("letter", kofi.token, { box: a.box, id }), "not_yours"); says(await x.ask("letter.send", kofi.token, { box: a.box, id }), "not_yours");
  const row0 = rowOf(o.doc), two = rowOf("<p>Dear Mei,</p><p>Wednesday is best.</p>"), s1 = await ask<{ rev: number }>(kofi.token, "with.sync", { at, rev: 0, turn: "k1", op: changed(row0, two), pos: 5 }); assert.equal(s1.rev, 1); const s2 = await ask<{ rev: number; ops: Change[]; people: Writer[]; head: { subject: string } }>(a.token, "with.sync", { at, rev: 0, turn: "a1", op: changed(row0, rowOf("<p>Dear Mei Lin,</p>")), pos: 9, head: { subject: "Your visit" } });
  assert.equal(s2.ops.length, 1); assert.deepEqual(s2.people.map((p) => [p.name, p.here, p.asked]), [["Ama Mensah", true, false], ["Kofi Test", true, true]]); assert.equal(s2.head.subject, "Your visit"); const now = x.h.mailboxHere("c1", a.box).letter(id)!; assert.equal(now.letter.html, "<p>Dear Mei Lin,</p><p>Wednesday is best.</p>"); assert.match(now.letter.text, /Wednesday/);
  says(await x.ask("with.sync", kofi.token, { at, rev: 2, turn: "k2", op: ["<script>x</script>"], pos: 0 }), "with_wrong"); says(await x.ask("with.sync", kofi.token, { at, rev: 2, turn: "k2", op: [99999, "x"], pos: 0 }), "with_wrong"); says(await x.ask("with.sync", kofi.token, { at, rev: 9, turn: "k2", pos: 0 }), "with_lost");
  const s = await ask<{ split: boolean }>(a.token, "letter.save", { box: a.box, id, version: 0, letter: { html: "<p>old</p>", receipt: true } }); assert.ok(!s.split); assert.match(x.h.mailboxHere("c1", a.box).letter(id)!.letter.html, /Mei Lin/, "an ordinary save never writes over what they write together");
  await ask(a.token, "letter.send", { box: a.box, id, undo: 10 }); const e2 = v<{ over: { how: string } }>(await x.ask("with.sync", kofi.token, { at, rev: 2, pos: 0 })); assert.equal(e2.over.how, "sent");
  assert.ok(await ask(a.token, "letter.call_back", { box: a.box, id })); assert.equal(v<{ over: unknown }>(await x.ask("with.sync", kofi.token, { at, rev: 2, pos: 0 })).over, null, "called back, it goes on"); await ask(a.token, "with.out", { box: a.box, id, person: kofi.id }); says(await x.ask("with.sync", kofi.token, { at, rev: 2, pos: 0 }), "with_over");
  await ask(a.token, "letter.send", { box: a.box, id, undo: 0 }); await x.h.clock(x.clock.now + 60_000); assert.ok(x.sent.some((m) => JSON.stringify(Array.from(m.raw, (c) => String.fromCharCode(c)).join("")).includes("Wednesday is best")));
  const f = home("sold", 1), b = await company(f, "c1", "bank.example"); assert.notEqual((await f.ask("with", b.token, { box: b.box, id: "x" })).status, 200);
});
