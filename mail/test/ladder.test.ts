/** The ladder: who passes on to whom, and the next one is called when nobody opens an email in time. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { company, home, says, v } from "./home.js";
import { mail, PASS } from "./help.js";
const MIN = 60_000, HOUR = 60 * MIN;
interface Standing { rows: { address: string; here: boolean; did: { what: string; who: string } | null; called: number | null }[]; next: { to: string; at: number }[] }
async function three() {
  const x = home(), a = await company(x, "c1", "bank.example"), co = x.h.company("c1");
  const boss = (await co.people())[0]!.id; for (const b of ["till", "money", "boss"]) { await co.addMailbox(b, `${b}@bank.example`, b); await co.give(boss, b, "manage"); }
  const run = (n: string, args = {}): ReturnType<typeof x.ask> => x.ask(n, a.token, args), box = (b: string): ReturnType<typeof x.h.mailbox> => x.h.mailbox("c1", b);
  const put = async (subject: string): Promise<string> => { const r = await x.h.post.receive({ from: "z@z.example", to: ["till@bank.example"], raw: mail({ from: { name: "Zoe", address: "z@z.example" }, subject }), proof: PASS, at: x.clock.now }); assert.ok(r.ok); await x.h.run(x.clock.now); await x.h.run(x.clock.now); return r.family; };
  const later = async (ms: number): Promise<void> => { x.clock.now += ms; await x.h.clock(x.clock.now); await x.h.run(x.clock.now); await x.h.run(x.clock.now); };
  const count = async (b: string): Promise<number> => (await box(b).list("inbox")).rows.length;
  return { x, a, co, run, box, put, later, count };
}
test("nobody opens it: the next one is called, then the one after; opened in time, nobody is", async () => {
  const { x, a, run, box, put, later, count } = await three();
  says(await run("run.step.add", { from: "till", to: "money@bank.example", when: "person", within: 3 }), "time_wrong");
  await v(await run("run.step.add", { from: "till", to: "money@bank.example", when: "person", within: 60 })); await v(await run("run.step.add", { from: "money", to: "boss@bank.example", when: "all", within: 30 }));
  const l = await v<{ from: string; to: string; within: number; boxes: { address: string }[] }[]>(await run("run.ladder")); assert.deepEqual(l.map((r) => [r.from, r.within, r.boxes[0]!.address]), [["money@bank.example", 30, "boss@bank.example"], ["till@bank.example", 60, "money@bank.example"]]);
  const f = await put("Is anybody there"), open = async (b: string): Promise<Standing | null> => (await v<{ standing: Standing | null }>(await x.ask("mail.open", a.token, { box: b, id: f }))).standing;
  assert.deepEqual([await count("till"), await count("money"), await count("boss")], [1, 0, 0]); await later(59 * MIN); assert.equal(await count("money"), 0); await later(2 * MIN); assert.deepEqual([await count("money"), await count("boss")], [1, 1], "its copy goes up, and from there as always");
  assert.deepEqual((await box("boss").standing(f)).marks.map((m) => [m.mailbox, m.what]), [["money", "called"]], "the last one has a copy but isn't called yet"); await later(31 * MIN); assert.deepEqual((await box("till").standing(f)).marks.map((m) => [m.mailbox, m.what]), [["money", "called"], ["boss", "called"]]);
  const s = (await open("boss"))!; assert.deepEqual(s.rows.map((r) => [r.address, r.here, r.called !== null]), [["till@bank.example", false, false], ["money@bank.example", false, true], ["boss@bank.example", true, true]]); assert.deepEqual(s.next, []); await later(0); assert.equal((await open("till"))!.rows[2]!.did!.what, "opened");
  const g = await put("Second"); assert.equal((await box("till").standing(g)).next.length, 1); await v(await x.ask("mail.open", a.token, { box: "till", id: g })); assert.equal((await box("till").standing(g)).next.length, 0); await later(2 * HOUR); assert.equal(await count("money"), 1, "opened in time: it stays where it is");
});
test("the time runs only while the mailbox is open, and a customer's question never calls the money desk", async () => {
  const { x, run, box, put, later, count } = await three(); x.clock.now = Date.UTC(2026, 11, 28, 16, 30);
  await v(await run("run.step.add", { from: "till", to: "money@bank.example", when: "all", within: 60 })); await box("till").setClock({ on: true, within: 240, week: [null, ...Array.from({ length: 5 }, () => ({ from: 480, to: 1020 })), null], shut: [], shifts: [], turns: false }, x.clock.now);
  const f = await put("Late in the day"); assert.equal(await count("money"), 1); const due = (await box("till").standing(f)).next[0]!.at; assert.equal(due, Date.UTC(2026, 11, 29, 8, 30)); await later(due - x.clock.now + 1000); assert.equal((await box("money").standing(f)).marks[0]!.what, "called");
  await v(await run("run.step.add", { from: "till", to: "money@bank.example", when: "bills", within: 60 })); const g = await put("When do you open?"); assert.deepEqual((await box("till").standing(g)).next, []);
});
