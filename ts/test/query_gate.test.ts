/** Pages behind a password: the owner alone, a yes first, straight to the safe, and nothing of the login stays on the device. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { QyLink } from "../src/querylink.js";
import { qsWorld } from "../src/querysample.js";
import { qyDump } from "../src/queryload.js";
import { QueryView } from "../src/queryview.js";

const W = JSON.parse(readFileSync(new URL("../../../web/query/strings.en.json", import.meta.url), "utf8")) as Record<string, string>, T = 1_798_200_000;
const make = (): { v: QueryView; w: ReturnType<typeof qsWorld> } => { const w = qsWorld(T); return { w, v: new QueryView({ t: (k, g) => Object.entries(g ?? {}).reduce((s, [a, b]) => s.split(`{${a}}`).join(String(b)), W[k] ?? k), num: (n) => n.toLocaleString("en"), money: (n) => `$${n / 100}`, day: (d) => d, month: (m) => `M${m}`, land: (x) => x, tongue: (x) => x }, w) }; };

test("typed, agreed, used and ended, and the password is gone from the page", () => {
  const { v, w } = make(), site = w.live.sites.get(w.site)!; site.proven = true; v.act("go:setup"); assert.ok(v.draw().includes(W["qy_gt"]!));
  v.act("gtask"); assert.equal(v.note?.text, W["qy_gt_why"]); v.f["gtname"] = "ama"; v.f["gtpass"] = "rye 1:2"; v.f["gtfolder"] = "staff"; v.act("gtask"); assert.equal(v.note?.ok, false); v.f["gtfolder"] = "/staff/"; v.act("gtask");
  assert.ok(v.draw().includes(W["qy_gt_yes"]!)); assert.equal(site.gate ?? null, null, "nothing before the yes"); v.act("gtno"); v.act("gtyes"); assert.equal(site.gate ?? null, null, "a yes nobody was asked for does not count");
  v.act("gtask"); v.act("gtyes"); assert.deepEqual(site.gate, { folder: "/staff/", state: "on" }); assert.equal(v.f["gtpass"], ""); assert.ok(!JSON.stringify([w.live.changes, w.live.log, qyDump(w, "Ama")]).includes("rye 1:2"));
  assert.ok(!v.draw().includes('id="qin-gtpass"')); site.gate!.state = "key"; assert.ok(v.draw().includes('id="qin-gtpass"')); v.act("gtend"); assert.equal(site.gate, null); assert.deepEqual(w.live.changes.at(-1)!.data, { what: "gate", site: w.site });
  v.f["gtpass"] = "x"; v.act("go:home"); assert.equal(v.f["gtpass"], "");
});
test("only the owner, only an own website, and one below it", () => {
  const { v, w } = make(), q = w.live, s = q.sites.get(w.site)!; s.proven = false; const go = (by: string, id = w.site): string => { const r = q.connectGate(by, id, "a", "b", "/", true); return r.ok ? "ok" : r.why; };
  assert.equal(go("Ama"), "prove_first"); s.proven = true; assert.equal(go("Joel"), "only_owner"); q.sites.set(`new.${w.site}`, { id: `new.${w.site}`, address: `https://new.${w.site}/`, proven: false, client: null, google: null }); assert.equal(go("Ama", `new.${w.site}`), "ok"); q.online = false; assert.equal(go("Ama"), "offline");
  v.act("who:Joel"); v.act("go:setup"); assert.ok(!v.draw().includes(W["qy_gt"]!));
});
test("a login never waits on the device", async () => {
  let kept: string | null = null, up = true; const sent: string[] = [], base = qsWorld(T), screen = qyDump(base, "Ama"); screen.kept.sites.find((x) => x.id === base.site)!.proven = true;
  const l = new QyLink("Ama", async (c) => { sent.push(JSON.stringify(c)); if (!up) throw new Error("down"); return { state: "ok", changes: [], asks: c.asks.map((a) => ({ id: a.id, state: "accepted", why: null })), site: base.site, version: "1", screen }; }, { read: () => kept, write: (x) => { kept = x; } }, () => T, () => "v".repeat(20));
  await l.sync(); const q = l.world!.live; q.online = true; assert.ok(q.connectGate("Ama", base.site, "ama", "rye-secret", "/", true).ok); l.keep(); assert.ok(!kept!.includes("rye-secret")); up = false; assert.equal(await l.sync(), "offline"); assert.ok(sent.at(-1)!.includes("rye-secret")); assert.ok(!kept!.includes("rye-secret"));
  up = true; await l.sync(); assert.ok(!sent.at(-1)!.includes("rye-secret"), "not sent again by itself");
});
test("the lines a website's own server asks for: typed or pasted, agreed, and only their names stay", () => {
  const { v, w } = make(), q = w.live, site = q.sites.get(w.site)!; site.proven = true; const given: unknown[] = [], doors = (q as unknown as { doors: { connectGate?: (s: string, l: unknown) => boolean } }).doors, door = doors.connectGate; doors.connectGate = (s, l) => { given.push(l); return door?.(s, l) ?? true; }; v.act("go:setup"); const h = v.draw(); assert.ok(h.includes(W["qy_lnp_sub"]!)); assert.ok(!h.includes('data-qy="glask"'));
  for (const [n, x] of [["", "abc"], ["User-Agent", "Googlebot"], ["Cookie", "a=b"], ["My line", "x"], ["X-Shop", ""], ["X-Shop", "a\nb"]] as const) { v.f["glname"] = n; v.f["glval"] = x; v.act("gladd"); assert.equal(v.note?.text, W["qy_lnp_why"], n); }
  const end = Math.floor(Date.parse(w.today) / 1000) + 10 * 86_400, day = new Date(end * 1000).toISOString().slice(0, 10); v.f["glname"] = ""; v.f["glval"] = `Signature-Input: sig1=("@authority");expires=${end}`; v.act("gladd"); v.f["glname"] = "Signature"; v.f["glval"] = "sig1=:old=:"; v.act("gladd"); v.f["glname"] = "signature"; v.f["glval"] = "sig1=:rye-secret=:"; v.act("gladd"); assert.equal(v.f["glval"], "");
  v.act("glyes"); assert.equal(site.gate ?? null, null, "a yes nobody was asked for does not count"); assert.ok(!v.draw().includes("rye-secret")); v.act("glask"); assert.ok(v.draw().includes('data-qy="glyes"')); v.act("glno"); v.act("glask"); v.act("glyes");
  assert.deepEqual(site.gate, { folder: "/", state: "on", lines: ["Signature-Input", "signature"], until: day }); assert.deepEqual(given, [{ lines: [["Signature-Input", `sig1=("@authority");expires=${end}`], ["signature", "sig1=:rye-secret=:"]] }]); assert.ok(!JSON.stringify([q.changes, q.log, qyDump(w, "Ama")]).includes("rye-secret"));
  // Ten days left: it is on the list of what to do, and new ones can be typed; with forty days it is quiet; a no from the website is on the list again.
  const todo = (): boolean => { v.act("go:home"); const x = v.draw(); return x.includes(W["qy_lnp"]!.replace("{me}", W["me"] ?? "LynkQuery")) || x.includes("Signature-Input"); }; assert.ok(todo()); v.act("go:setup"); assert.ok(v.draw().includes('id="qin-glval"')); site.gate!.until = new Date(Date.parse(w.today) + 40 * 86_400_000).toISOString().slice(0, 10); assert.ok(!todo()); v.act("go:setup"); assert.ok(!v.draw().includes('id="qin-glval"')); site.gate!.state = "key"; assert.ok(todo());
  v.act("who:Joel"); assert.ok(!v.draw().includes("Signature-Input")); v.act("who:Ama"); v.act("go:setup"); v.act("gtend"); assert.equal(site.gate, null);
});
