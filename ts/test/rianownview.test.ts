import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
import { RnOwnDoor } from "../src/rianowndoor.js"; import { RnOwnSample, RnOwnView } from "../src/rianownview.js"; import type { RnOwnPlace, RnOwnState } from "../src/rianownview.js";
const W = JSON.parse(readFileSync(fileURLToPath(new URL("../../../web/rian/strings.en.json", import.meta.url)), "utf8")) as Record<string, string>;
const make = (limit: number | null): { v: RnOwnView; p: RnOwnSample; kept: [string, string][] } => {
  const kept: [string, string][] = [], p = new RnOwnSample(() => limit, "Till 1", ["c1"]);
  return { p, kept, v: new RnOwnView({ t: (k) => { assert.ok(k in W, k); return W[k]!; }, icon: () => "", place: p, people: () => [{ id: "o1", name: "Grace" }, { id: "c1", name: "<b>Aline" }], keep: (n, x) => kept.push([n, x]) }) };
};
test("a device is let in for named people, once, and shut out only after a second tap", () => {
  const { v, p, kept } = make(3); assert.ok(/Till 1/.test(v.html("")) && /&lt;b&gt;Aline/.test(v.html("")) && !/<b>Aline/.test(v.html("")));
  v.act("add:device"); v.act("show"); assert.ok(/data-act="rn:own:show"/.test(v.html(""))); assert.equal(p.state().devices.length, 1);   // no name, nobody chosen
  v.input("name", "Tablet/2"); v.act("show"); assert.equal(p.state().devices.length, 1); v.act("who:o1"); v.act("show"); assert.equal(p.state().devices.length, 2);
  assert.ok(/<svg class="qr-code"/.test(v.html(""))); v.act("file"); assert.equal(kept[0]![0], "Tablet2.txt"); v.act("close");
  v.act("sure:d1"); assert.equal(p.state().devices.length, 2); v.act("remove:d1"); assert.deepEqual(p.state().devices.map((d) => d.name), ["Tablet/2"]);
});
test("another computer only within the plan, and hours only as real times", () => {
  const { v, p } = make(2); v.act("add:computer"); v.input("name", "Office PC"); v.act("show"); v.act("close"); assert.equal(p.state().used, 2);
  v.act("add:computer"); v.input("name", "Third"); v.act("show"); assert.equal(p.state().used, 2); assert.ok(v.html("").includes(W["rn_own_full"]!)); v.act("close");
  v.input("from", "25:00"); v.act("hours"); assert.deepEqual(p.state().hours, ["19:00", "07:00"]); assert.ok(v.html("").includes(W["rn_own_bad"]!));
  v.input("from", "20:30"); v.act("hours"); assert.deepEqual(p.state().hours, ["20:30", "07:00"]); v.input("from", ""); v.input("to", ""); v.act("hours"); assert.equal(p.state().hours, null);
  v.act("on"); assert.ok(!/rn:own:add/.test(v.html(""))); assert.equal(p.state().on, false);
});
test("an optional part is downloaded only on a tap, with its size shown, and goes only after a second tap", () => {
  const { v, p } = make(3), eye = p.state().extras![0]!, near = p.state().extras![1]!, is = (m: string): string => p.state().extras!.find((x) => x.model === m)!.state;
  assert.equal(eye.state, "none"); assert.ok(v.html("").includes(W["rn_own_eye"]!) && v.html("").includes(W["rn_own_near"]!)); assert.match(v.html(""), /<li><span>1[.,]8 GB<\/span>/); assert.match(v.html(""), /137 MB/);
  v.act(`get:${near.model}`); assert.equal(is(near.model), "ready"); assert.ok(!v.html("").includes(`rn:own:get:${near.model}`)); v.act(`sure:${near.model}`); assert.equal(is(near.model), "ready"); assert.ok(v.html("").includes(W["rn_own_near_no"]!) && !v.html("").includes(W["rn_own_blind"]!)); v.act(`unload:${near.model}`); assert.equal(is(near.model), "none");
  v.act(`get:${eye.model}`); v.act(`sure:${eye.model}`); assert.ok(v.html("").includes(W["rn_own_blind"]!)); v.act(`unload:${eye.model}`); assert.equal(is(eye.model), "none");
  const e = { model: "m", size: 2_400_000_000, left: 600_000_000, state: "coming" as const, busy: true }, asked: string[] = [], place = { ...p, state: () => ({ ...p.state(), extras: [e, { ...e, model: "n", busy: false }] }), extra: (m: string, w: string) => { asked.push(`${w} ${m}`); return w !== "get"; } };
  const o = new RnOwnView({ t: (k) => W[k]!, icon: () => "", place: place as never, people: () => [], lang: () => "de" }); assert.match(o.html(""), /<span>600 MB<\/span><div class="rn-row"><progress max="100" value="75"/);
  o.act("halt:m"); o.act("get:n"); assert.deepEqual(asked, ["stop m", "get n"]); assert.equal(o.html("").split(W["rn_own_room"]!).length, 2);                                 // said once, at its own row
});
test("on a real shop computer the page shows only what the program said, also when it answers later or not at all", async () => {
  const asked: object[] = [], state = { on: true, weak: false, used: 1, devices: [{ key: "k1", name: "Till 9", people: ["c1"] }], computers: [], hours: ["19:00", "07:00"] }; let answer: Record<string, unknown> | null = { ok: true, state }, drawn = 0;
  const d = new RnOwnDoor(async (b) => { asked.push(b); return answer; }, "eve", () => { drawn++; }), v = new RnOwnView({ t: (k) => W[k]!, icon: () => "", place: d, people: () => [{ id: "c1", name: "Aline" }], changed: () => { drawn++; } }), wait = () => new Promise((r) => setTimeout(r, 5));
  assert.ok(!v.html("").includes("Till 9")); assert.equal(await d.refresh(), true); assert.ok(v.html("").includes("Till 9")); assert.equal(drawn, 1);
  v.act("add:device"); v.input("name", "Tablet"); v.act("who:c1"); answer = { ok: true, ticket: "LR1|x", state }; v.act("show"); assert.ok(!/qr-code/.test(v.html(""))); await wait(); assert.ok(/qr-code/.test(v.html(""))); assert.deepEqual(asked.at(-1), { person: "eve", do: "device", args: { name: "Tablet", people: ["c1"] } });
  v.act("add:computer"); v.input("name", "PC"); answer = { ok: false, why: "plan", state }; v.act("show"); await wait(); assert.ok(v.html("").includes(W["rn_own_full"]!)); answer = null; assert.equal(await d.refresh(), false); assert.ok(v.html("").includes("Till 9"));
});

test("a computer too weak for a chat model still lets devices in and offers the small parts that fit, nothing else", () => {
  const sample = new RnOwnSample(() => 3, "Till", ["c1"]), full = sample.state(), weak = (extras: RnOwnState["extras"]): string => new RnOwnView({ t: (k) => W[k] ?? k, icon: () => "", people: () => [{ id: "c1", name: "Ama" }], place: { ...({} as RnOwnPlace), state: () => ({ ...full, weak: true, extras }) } as RnOwnPlace }).html("");
  const some = weak(full.extras!.slice(1)); for (const w of ["rn_own_weak", "rn_own_on", "rn_own_devices", "rn_own_near"]) assert.ok(some.includes(W[w]!), w); for (const w of ["rn_own_help", "rn_own_hours", "rn_own_eye"]) assert.ok(!some.includes(W[w]!), w);
  assert.ok(!weak([]).includes(W["rn_own_on"]!)); assert.ok(weak([]).includes(W["rn_own_weak"]!));
});
test("the app on the shop's computer reads the records for the phones' questions, and goes on when one fails", async () => {
  const said: { do: string; args: Record<string, unknown> }[] = [], asks: unknown[] = [{ id: 1, role: "cashier", branch: "", person: "c1", question: "Rice?" }, null, { id: 2, role: "owner", branch: "", person: "o1", question: "bad" }, "off"]; let rests = 0;
  const d = new RnOwnDoor(async (b) => { said.push(b); if (b.do === "tell") return { ok: true }; const ask = asks.shift(); return ask === "off" ? null : { ok: true, ask }; }, "o1", () => undefined);
  await d.serve((a) => { if (a.question === "bad") throw new Error("x"); return [{ name: a.role, text: a.question }]; }, () => !asks.length && rests > 0, async () => { rests++; });
  assert.deepEqual(said.filter((x) => x.do === "tell").map((x) => x.args), [{ id: 1, rows: [{ name: "cashier", text: "Rice?" }] }, { id: 2, rows: [] }]); assert.equal(rests, 1);
});
