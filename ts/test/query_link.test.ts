/** The page of a device against the real door of the cloud (services/query_door.py, run by tests/query_door_lines.py): what is done on the
 *  device arrives once, the page comes back from the business's own records, and without a connection everything stays and waits. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import test, { after } from "node:test";
import { fileURLToPath } from "node:url";
import { QyLink } from "../src/querylink.js";
import type { QyCall, QyReply } from "../src/querylink.js";
import { qyDump, qyWorld } from "../src/queryload.js";
import type { QyScreen } from "../src/queryload.js";
import { QueryView } from "../src/queryview.js";
import type { QsWorld } from "../src/querysample.js";

const ROOT = new URL("../../../", import.meta.url), read = (p: string): unknown => JSON.parse(readFileSync(new URL(p, ROOT), "utf8")), W = read("web/query/strings.en.json") as Record<string, string>, C = read("web/querychecks/strings.en.json") as Record<string, string>;
const cloud = spawn("python3", ["-W", "ignore", fileURLToPath(new URL("tests/query_door_lines.py", ROOT))], { stdio: ["pipe", "pipe", "inherit"] }), lines = createInterface({ input: cloud.stdout })[Symbol.asyncIterator]();
after(() => cloud.kill());
let T = 1798156800; const say = async (x: unknown): Promise<unknown> => { cloud.stdin.write(`${JSON.stringify(x)}\n`); return JSON.parse((await lines.next()).value as string); };
const tick = async (n: number): Promise<void> => { T = ((await say({ tick: n })) as { now: number }).now; };
const store = (): { v: string | null; read(): string | null; write(v: string | null): void } => ({ v: null, read() { return this.v; }, write(v) { this.v = v; } });
let n = 0; const random = (): string => `visit${String(++n).padStart(15, "0")}`;
type Net = { on: boolean; lose: number; calls: QyCall[] };
const device = (me: string, role: string, keep = store(), net: Net = { on: true, lose: 0, calls: [] }, id = `phone-${me}`) => {
  const post = async (body: QyCall): Promise<unknown> => { if (!net.on) throw new Error("no connection"); net.calls.push(body); const r = await say({ me, role, device: id, body }); if (net.lose-- > 0) throw new Error("the answer was lost"); return r; };
  return { link: new QyLink(me, post, keep, () => T, random), keep, net };
};
const view = (w: QsWorld, link: QyLink): QueryView => { const v = new QueryView({ t: (x, y = {}) => { const s = W[x] ?? C[x]; assert.ok(s !== undefined, x); return s.replace(/\{(\w+)\}/g, (_, k: string) => String(y[k])); }, num: String, money: (x) => `$${x}`, day: (d) => d, chip: (s) => s, since: () => link.at, open: (s) => void link.sync(s) }, w); v.fresh(w); return v; };

test("what a device keeps is what the cloud sent, and opens as the same page", () => {
  const V = read("contract/vectors/query-screen.v1.json") as { now: number; cases: Record<string, QyScreen> };
  for (const [k, x] of Object.entries(V.cases)) { const w = qyWorld(structuredClone(x), () => V.now), back = qyDump(w, x.kept.who); assert.deepEqual(JSON.parse(JSON.stringify(back)), { kept: { ...x.kept, words: Object.fromEntries(Object.entries(x.kept.words).filter(([, l]) => l.length)) }, world: x.world }, k); }
});
test("from nothing to the first figures: website, proof, counter, words and the first check", async () => {
  const { link, keep } = device("Ama", "owner"); assert.equal(link.open(), null); assert.equal(await link.sync(), "fresh"); const v = view(link.world!, link), q = () => link.world!.live;
  assert.ok(v.draw().includes(W["qy_site_label"]!)); assert.ok(!v.draw().includes(W["qy_not_shared"]!)); v.f["site"] = "ama-cafe.example"; v.act("site"); assert.equal(v.page, "home"); assert.equal(await link.sync(), "fresh"); v.fresh(link.world!);
  assert.equal(link.world!.site, "ama-cafe.example"); const mark = q().sites.get("ama-cafe.example")!.mark!; assert.ok(v.draw().includes(mark));
  v.act("prove"); assert.equal(await link.sync(), "fresh"); v.fresh(link.world!); assert.ok(v.draw().includes(W["qy_sh_wait"]!)); await say({ line: `<meta name="lynkquery" content="${mark}">` }); await tick(10); await link.sync(); v.fresh(link.world!); assert.equal(q().sites.get("ama-cafe.example")!.proven, true);
  v.act("counter:on"); v.f["follow"] = "rye bread\nbirthday cake"; v.act("follow"); v.act("check"); assert.equal(await link.sync(), "fresh"); v.fresh(link.world!); assert.equal(link.world!.report.running, true); await tick(120); assert.equal(await link.sync(), "fresh"); v.fresh(link.world!);
  assert.ok(link.world!.health !== null); assert.ok(q().sites.get("ama-cafe.example")!.key); assert.deepEqual(q().followed("ama-cafe.example"), ["rye bread", "birthday cake"]); const h = v.draw(); assert.ok(h.includes("Done: 4 of 5")); assert.ok(h.includes(W["qy_three"]!)); assert.equal((h.match(/<ol class="qv-three">.*?<\/ol>/s)![0].match(/<li>/g) ?? []).length, 3, "three things, from the faults found, with no made-up money");
  assert.equal(await link.sync(), "same", "nothing new is not sent again"); assert.ok(keep.v);
  v.act("logkey"); assert.equal(await link.sync(), "fresh"); assert.ok(link.key.length > 20); assert.ok(!keep.v!.includes(link.key), "a key shown once is never kept");
});
test("without a connection everything opens, waits, and arrives once even when the answer is lost", async () => {
  const keep = store(), one = device("Keza", "staff", keep); await one.link.sync(); one.net.on = false; let v = view(one.link.world!, one.link); v.f["follow"] = "mandazi"; v.act("follow"); assert.equal(await one.link.sync(), "offline"); assert.ok(v.draw().includes("Figures of 20"));
  const two = device("Keza", "staff", keep); two.net.on = false; const w = two.link.open()!; v = view(w, two.link); assert.deepEqual(w.live.followed(w.site), ["rye bread", "birthday cake", "mandazi"], "the page opens with the work that waits"); assert.equal(two.link.waits, 1);
  v.act("check"); assert.equal(two.link.waits, 2); two.net.on = true; two.net.lose = 1; assert.equal(await two.link.sync(), "offline"); assert.equal(two.link.waits, 2); assert.equal(await two.link.sync(), "fresh"); assert.equal(two.link.waits, 0); assert.equal(two.net.calls[0]!.changes[0]!.seq, two.net.calls[1]!.changes[0]!.seq);
  const said = two.link.world!.live.log.filter((x) => x.who === "Keza" && x.what === "follow"); assert.equal(said.length, 1, "counted once");
  v.fresh(two.link.world!); v.f["follow"] = "scones"; v.act("follow"); assert.ok(two.link.world!.live.changes.at(-1)!.seq > 1, "numbers go on, never from the start"); await two.link.sync(); assert.ok(two.link.world!.live.followed(w.site).includes("scones"));
  assert.equal(device("Joel", "manager", keep).link.open(), null, "another person on this device never sees it"); assert.equal(keep.v, null);
});
test("work done while a round is on its way is never lost, and what the cloud refuses is said with its reason", async () => {
  const { link } = device("Joel", "manager"); await link.sync(); const v = view(link.world!, link), live = link.world!.live; v.f["follow"] = "bagels"; v.act("follow"); const going = link.sync(); v.f["follow"] = "pretzels"; v.act("follow"); assert.equal(await link.sync(), "waits"); assert.equal(await going, "fresh"); assert.ok(["bagels", "pretzels"].every((x) => link.world!.live.followed(link.world!.site).includes(x)));
  assert.notEqual(link.world!.live, live); link.world!.live.changes.push({ seq: ++link.world!.live.lastSeq, at: T, kind: "counter", data: { site: link.world!.site, on: false }, state: "queued", why: null }); await link.sync(); v.fresh(link.world!); const h = v.draw(); assert.ok(h.includes(W["qy_not_taken"]!)); assert.ok(h.includes(W["qy_why_not_allowed"]!)); v.act("seen"); assert.ok(!v.draw().includes(W["qy_not_taken"]!));
});
test("somebody who may no longer look keeps nothing, and a strange answer changes nothing", async () => {
  const keep = store(), a = device("Keza", "staff", keep); await a.link.sync(); assert.ok(keep.v); const b = device("Keza", "gone", keep); b.link.open(); assert.equal(await b.link.sync(), "closed"); assert.equal(keep.v, null); assert.equal(b.link.world, null);
  for (const x of [null, "<html>", { state: "ok" }, { state: "ok", changes: 1, asks: [] }] as unknown[]) { const l = new QyLink("Ama", async () => x as QyReply, store(), () => T, random); assert.equal(await l.sync(), "offline"); assert.equal(l.world, null); }
  const broken = store(); broken.v = "{not"; const l = new QyLink("Ama", async () => null, broken, () => T, random); assert.equal(l.open(), null); assert.equal(broken.v, null);
});
test("another website opens on its own figures", async () => {
  const { link } = device("Ama", "owner", store(), { on: true, lose: 0, calls: [] }, "laptop"); await link.sync(); const v = view(link.world!, link); v.f["site"] = "good-oven.example"; v.act("site"); await link.sync(); assert.equal(link.world!.site, "ama-cafe.example"); v.fresh(link.world!); v.page = "home"; assert.ok(v.draw().includes('data-qy="open:good-oven.example"')); assert.equal(await link.sync("good-oven.example"), "fresh"); assert.equal(link.world!.site, "good-oven.example"); v.fresh(link.world!); assert.equal(link.world!.health, null); assert.ok(v.draw().includes(W["qy_no_data"]!));
});
