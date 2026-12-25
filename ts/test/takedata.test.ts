import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TD_LABELS, TD_PARTS, TakeData, takeDataHtml, tdAddressProblem, tdChoiceProblem, tdFile, tdNewer, tdPartsProblem, tdSettings } from "../src/takedata.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/my-data.v1.json", import.meta.url), "utf8")) as { languages?: string[]; choices: { key: string; value: unknown; expect: string | null }[]; newer: { old: { at: number; device: string } | null; at: number; device: string; expect: boolean }[]; addresses: { label: string; text: string; held: number; expect: string | null }[]; parts: { parts: string[]; expect: string | null }[] };
const W = Object.assign({}, ...["fields", "shell", "emulators/account-site"].map((p) => JSON.parse(readFileSync(new URL(`../../../web/${p}/strings.en.json`, import.meta.url), "utf-8")))) as Record<string, string>;
const t = (k: string, v: Record<string, string | number> = {}): string => (W[k] ?? `MISSING:${k}`).replace(/\{(\w+)\}/g, (_m, x: string) => String(v[x] ?? ""));
const html = (D: TakeData, soon: string | null = null): string => { const h = takeDataHtml(D, { t, icon: () => "", prefix: "td:", soon, held: "" }); assert.ok(!h.includes("MISSING:"), h.match(/MISSING:\w+/)?.[0]); return h; };

test("the device and the reference agree on choices, the later change, addresses and parts", () => {
  for (const c of V.choices) assert.equal(tdChoiceProblem(c.key, c.value, V.languages ?? ["en", "fr", "sw"]), c.expect, JSON.stringify(c)); for (const c of V.newer) assert.equal(tdNewer(c.old, c.at, c.device), c.expect, JSON.stringify(c));
  for (const c of V.addresses) assert.equal(tdAddressProblem(c.label, c.text, c.held), c.expect, JSON.stringify(c)); for (const c of V.parts) assert.equal(tdPartsProblem(c.parts), c.expect);
});
test("the file opens again and gives its settings back, and a changed file gives nothing", async () => {
  const rows = { settings: { choices: { language: "sw", theme: "dark" }, keep_days: { messages: 30 } }, profile: { display_name: "<b>Grace</b>" } };
  const f = await tdFile(rows, ["settings", "profile"], (p) => p, "en", "ltr", "2026-12-24T12:00:00Z"), text = Buffer.from(f).toString("latin1");
  assert.deepEqual(await tdSettings(f), rows.settings); assert.ok(text.includes("read-me.html") && text.includes("list.json") && text.includes("&lt;b&gt;Grace") && !text.includes("data/orders.json"));
  const at = text.indexOf('"language": "sw"'); assert.ok(at > 0); const bad = f.slice(); bad[at + 13] = 116; assert.equal(await tdSettings(bad), null);
  assert.equal(await tdSettings(new Uint8Array(3)), null); assert.equal(await tdSettings(await tdFile(rows, ["profile"], (p) => p, "en", "ltr", "x")), null);
});
test("nothing is made without a part or offline, and a copy counts only on the storage's own answer", () => {
  const D = new TakeData(); html(D); assert.equal(D.act("make", false), ""); assert.equal(D.told?.word, "pd_err_online"); html(D); assert.equal(D.act("make", true), "make");
  assert.equal(D.act("send", true), ""); D.act("connect", true); html(D); assert.equal(D.act("send", true), ""); D.answer("file", true); assert.equal(D.copy, ""); D.answer("consent", true); html(D);
  assert.equal(D.act("send", true), "send"); D.copy = "sent"; html(D); D.answer("file", false); assert.equal(D.copy, "failed"); html(D); D.act("disconnect", true); assert.equal(D.storage, "none");
  for (const p of TD_PARTS) D.act(`part:${p}`, true); assert.equal(D.act("make", true), ""); assert.match(html(D), /disabled data-why/); assert.match(html(D, "SOON"), /SOON/);
});
test("saved addresses: kept once, never a card number, and full says so", () => {
  const D = new TakeData(); D.typed = " "; D.act("addradd", true); assert.equal(D.told?.word, "pd_err_empty"); D.typed = "4111 1111 1111 1111"; D.act("addradd", true); assert.equal(D.told?.word, "pd_err_secret"); assert.equal(D.addresses.length, 0); html(D);
  for (let i = 0; i < 40; i++) { D.typed = `${i} <i>Market Street`; D.act("addradd", true); } const n = D.addresses.length; assert.ok(n < 40); assert.match(html(D), new RegExp(`${n} addresses`)); assert.ok(!html(D).includes("<i>"));
  D.typed = "0 <I>market street"; D.act("addradd", true); assert.equal(D.addresses.length, n); D.act(`addrdrop:${D.addresses[0]!.id}`, true); assert.equal(D.addresses.length, n - 1); assert.equal(TD_LABELS.length, 3);
});
