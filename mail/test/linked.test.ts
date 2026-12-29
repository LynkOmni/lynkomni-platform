/** The days of the business's other services in the calendar beside the mail (mail/src/linked.ts): asked each time, only what each person may see, and never in the group's own app. */
import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { DAY_KINDS, MONEY_KINDS, type LinkedDay, type LinkedDays } from "../src/linked.js"; import type { WorkHouse } from "../src/work.js";
import { company, home, mate, says, v } from "./home.js";
const DAY = 86_400_000, D0 = Date.UTC(2027, 1, 1), one = (o: Partial<LinkedDay>): LinkedDay => ({ kind: "task", number: "LOTSK-1", title: "Paint the door", day: D0, until: D0, at: null, end: null, link: "https://app.example.test/project", ...o });
type Seen = LinkedDays & { away: boolean };

test("The kinds are those of the one shared calendar", () => {
  const l = (JSON.parse(readFileSync("catalog/shared.v1.json", "utf8")) as { calendar: { sources: { id: string }[] } }).calendar.sources.map((x) => x.id).sort(); assert.deepEqual([...DAY_KINDS], l); assert.ok(MONEY_KINDS.every((k) => l.includes(k)));
});

test("Each person sees the days they may see, and a service that is away empties nothing", async () => {
  const asked: string[][] = []; let answer: () => Promise<LinkedDays> = async () => ({ on: ["invoice_due", "leave", "task"], days: [one({}), one({ kind: "invoice_due", number: "41", title: "", link: "https://app.example.test/invoicing" }), one({ kind: "leave", number: "", title: "", until: D0 + DAY }),
    one({ kind: "party" as "task" }), one({ day: 1.5 }), one({ until: D0 - DAY }), one({ at: D0 }), one({ at: D0 + 5, end: D0 + 4 }), one({ title: "Two\nlines", link: "javascript:alert(1)" })] });
  const house = { days: async (c: string, from: string, to: string) => { asked.push([c, from, to]); return answer(); } } as unknown as WorkHouse, x = home("sold", 2, undefined, undefined, async () => house), a = await company(x, "c1", "bank.example"), kofi = await mate(x, a, "Kofi");
  const q = { box: a.box, from: D0, to: D0 + 7 * DAY }, l = v<Seen>(await x.ask("cal.days", a.token, q)); assert.deepEqual(asked, [["c1", "2027-02-01", "2027-02-07"]]); assert.deepEqual(l.on, ["invoice_due", "leave", "task"]); assert.deepEqual(l.days.map((d) => d.kind), ["task", "invoice_due", "leave", "task"], "what can't be read is left out");
  assert.deepEqual([l.days[3]!.title, l.days[3]!.link, l.days[2]!.until - l.days[2]!.day], ["Two lines", "", DAY]);
  const his = { ...q, box: kofi.id }, w = v<Seen>(await x.ask("cal.days", kofi.token, his)); assert.deepEqual([w.on, w.days.map((d) => d.kind)], [["leave", "task"], ["task", "leave", "task"]], "days about money are for who runs the mail");
  says(await x.ask("run.links.set", kofi.token, { money: "all" }), "owner_only"); assert.deepEqual(v(await x.ask("run.links", a.token)), { here: true, on: ["invoice_due", "leave", "task"], away: false, money: "run" }); v(await x.ask("run.links.set", a.token, { money: "all" })); says(await x.ask("run.links.set", a.token, { money: "me" }), "asked_wrong");
  assert.deepEqual(v<Seen>(await x.ask("cal.days", kofi.token, his)).on, ["invoice_due", "leave", "task"]); answer = async () => { throw new Error("gone"); }; assert.deepEqual(v(await x.ask("cal.days", a.token, q)), { on: [], days: [], away: true }); assert.equal(v<{ away: boolean }>(await x.ask("run.links", a.token)).away, true);
  for (const bad of [{ from: D0, to: D0 }, { from: D0, to: D0 + 900 * DAY }, { from: D0, to: D0 - DAY }]) says(await x.ask("cal.days", a.token, { ...q, ...bad }), "asked_wrong"); assert.equal(asked.length, 6); assert.equal(x.broke.length, 0);
});

test("Without another service there are no days, the free plan has none, and the group's own app has no such call", async () => {
  const q = { from: D0, to: D0 + DAY }, x = home("sold", 1), a = await company(x, "c1", "bank.example"); assert.deepEqual(v(await x.ask("cal.days", a.token, { box: a.box, ...q })), { on: [], days: [], away: false }); assert.equal(v<{ here: boolean }>(await x.ask("run.links", a.token)).here, false);
  const f = home("sold", 0), b = await company(f, "c1", "bank.example"); says(await f.ask("cal.days", b.token, { box: b.box, ...q }), "not_in_plan"); const o = home("own"), c = await company(o, "c1", "bank.example"); says(await o.ask("cal.days", c.token, { box: c.box, ...q }), "not_there");
});
