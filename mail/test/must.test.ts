/** A company message that everybody confirms they have read: each once, in their own morning, and the list of who has read it is exact. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { company, home, says, v } from "./home.js";
import type { Args } from "../src/api.js";
const HOUR = 3_600_000, DAY = 24 * HOUR;
interface Mail { thread: number; subject: string; unread: number }
test("a must-read message: each person once, confirmed by themselves alone, asked again until they do", async () => {
  const x = home(), a = await company(x, "c1", "bank.example"), co = x.h.company("c1"), run = (n: string, args: Args = {}): ReturnType<typeof x.ask> => x.ask(n, a.token, args);
  for (const p of ["kofi", "lena", "tunde"]) { await co.addPerson(p, `${p} name`); await co.addMailbox(p, `${p}@bank.example`, `${p} name`); await co.give(p, p, "manage"); }
  const box = (p: string): ReturnType<typeof x.h.mailbox> => x.h.mailbox("c1", p), list = async (p: string): Promise<Mail[]> => (await box(p).list("inbox")).rows as unknown as Mail[];
  says(await run("run.must.send", { subject: " ", text: "x", to: ["*"] }), "subject_missing"); says(await run("run.must.send", { subject: "Doors", text: " ", to: ["*"] }), "words_missing"); says(await run("run.must.send", { subject: "Doors", text: "x", to: ["none"] }), "team_unknown"); says(await run("run.must.send", { subject: "Doors", text: "x", to: [] }), "nobody_to_read");
  const { id, count } = await v<{ id: string; count: number }>(await run("run.must.send", { subject: "New door codes", text: "From Monday the codes change.\n\nAsk me if anything is unclear.", to: ["*"], every: 1 })); assert.equal(count, 3); await x.h.run(x.clock.now); await x.h.run(x.clock.now);
  for (const p of ["kofi", "lena", "tunde"]) assert.deepEqual((await list(p)).map((m) => [m.subject, m.unread]), [["New door codes", 1]], p); assert.equal((await list(a.box)).filter((m) => m.subject === "New door codes").length, 0, "whoever sends it doesn't get it");
  const one = async (): Promise<{ all: number; read: number; came: number; over: boolean }> => (await v<{ one: { all: number; read: number; came: number; over: boolean } }>(await run("run.must.one", { id }))).one; assert.deepEqual([(await one()).all, (await one()).came, (await one()).read], [3, 3, 0]);
  await co.mustRead(id, "kofi", x.clock.now); await co.mustRead(id, "kofi", x.clock.now + 5); says(await run("must.read", { id }), "not_yours"); assert.equal((await one()).read, 1); const waits = await v<{ list: { rows: { person: string }[] } }>(await run("run.must.one", { id })); assert.deepEqual(waits.list.rows.map((r) => r.person), ["lena", "tunde"]);
  const t = (await list("lena"))[0]!.thread; await box("lena").act({ threads: [t] }, "archive", { now: x.clock.now }); assert.equal((await list("lena")).length, 0); x.clock.now += DAY + 60_000; await x.h.clock(x.clock.now); await x.h.run(x.clock.now); assert.deepEqual((await list("lena")).map((m) => m.unread), [1], "put away without reading it, it comes back"); assert.equal((await list("kofi")).length, 1);
  await co.setPersonState("tunde", "left"); assert.deepEqual([(await one()).all, (await one()).read], [2, 1], "who left the company isn't waited for"); assert.equal(await v<number>(await run("run.must.remind", { id })), 1);
  const f = await v<{ name: string; text: string; count: number }>(await run("run.must.file", { id })); assert.equal(f.count, 2); assert.match(f.text, /lena name/);
  await v(await run("run.must.over", { id })); x.clock.now += DAY; await x.h.clock(x.clock.now); assert.equal((await one()).over, true); says(await run("run.must.remind", { id }), "message_unknown"); assert.equal(await co.mustCopy(id, "lena"), null);
});
test("in each person's own morning: at once while they work, otherwise at eight on their clock, and rules can't hide it", async () => {
  const x = home(), a = await company(x, "c1", "bank.example"), co = x.h.company("c1"); x.clock.now = Date.UTC(2026, 11, 28, 12);
  for (const [p, z] of [["kofi", "Africa/Douala"], ["yuki", "Asia/Tokyo"], ["ana", "America/Los_Angeles"]] as const) { await co.addPerson(p, p); await co.addMailbox(p, `${p}@bank.example`, p); await co.give(p, p, "manage"); await x.h.mailbox("c1", p).setZone(z); }
  await x.h.mailbox("c1", "kofi").addRule({ name: "all away", when: [{ field: "subject", value: "codes" }], then: [{ do: "trash" }], all: true, stop: false, on: true });
  await v(await x.ask("run.must.send", a.token, { subject: "New door codes", text: "Read this.", to: ["*"], morning: true })); const has = async (p: string): Promise<number> => (await x.h.mailbox("c1", p).list("inbox")).rows.length;
  await x.h.run(x.clock.now); await x.h.run(x.clock.now); assert.deepEqual([await has("kofi"), await has("yuki"), await has("ana")], [1, 0, 0]); x.clock.now = Date.UTC(2026, 11, 28, 16, 1); await x.h.clock(x.clock.now); assert.deepEqual([await has("yuki"), await has("ana")], [0, 1]); x.clock.now = Date.UTC(2026, 11, 28, 23, 1); await x.h.clock(x.clock.now); assert.equal(await has("yuki"), 1);
});
