import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { smallScreen } from "../src/chatapps.js";
import { readFileSync } from "node:fs";
import { CwApps } from "../src/cwapps.js";
import { LiveInbox } from "../src/inboxlive.js";

const words = (place: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${place}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>;
const EN = { ...words("fields"), ...words("shell"), ...words("office") };
const make = () => {
  let T = 29_600_000; const I = new LiveInbox(), v = new CwApps({ t: (k, o) => { const s = EN[k]; if (s === undefined) throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", money: (n) => `$${n}`, today: "2026-12-22", lang: () => "en", inbox: () => I, now: () => T, business: () => "Kivu Fresh Market", currency: () => "USD" });
  const c = I.open("chat", "Aline", "", "en", "Shoes", T).id!; I.fromCustomer(c, "Can you call me?", T); return { v, c, wait: (n: number): void => { T += n; }, tap: (x: string): string => { v.act(`of:cw:${x}`); return v.note?.text ?? ""; }, h: () => v.draw("cht_apps") };
};

test("a good app asks and answers in the chat, a phone number goes along only after a yes, and a bad one is stopped", () => {
  const { v, tap, h } = make(), put = (k: string, x: string): boolean => v.input(`of:cw:f:${k}`, x); tap("aptry:cost"); assert.equal(tap("apnext"), EN["cw_ap_answer"]); put("ap_kg", "3"); put("ap_area", EN["cw_ap_lake"]!); assert.ok(h().includes("Phone: not shared")); tap("apshare:phone"); assert.ok(h().includes("Phone: shared with this app")); assert.equal(tap("apnext"), ""); assert.ok(h().includes("By the lake · 3 kg · $500")); tap("apclose"); assert.ok(!h().includes("By the lake"));
  tap("apswitch:prize"); assert.equal(tap("aptry:prize"), EN["cw_ap_secret"]); assert.ok(!h().includes(EN["cw_ap_pin"]!) && h().includes("apallow:prize")); tap("apallow:prize"); assert.ok(!h().includes("apallow")); tap("apswitch:cost"); assert.ok(!h().includes("aptry:cost"));
});
test("in every language the PIN is noticed and the good app is not", () => {
  const dir = new URL("../../../web/office/i18n/", import.meta.url).pathname, bad: string[] = [];
  for (const f of readdirSync(dir)) { const lang = f.slice(0, -5), t = lang === "en" ? EN : (JSON.parse(readFileSync(dir + f, "utf8")) as { texts: Record<string, string> }).texts; if (smallScreen({ title: t["cw_ap_prize"], parts: [{ kind: "write", id: "a", label: t["cw_ap_pin"] }] }, lang) !== "secret") bad.push(`${lang} pin`); if (smallScreen({ title: t["cw_ap_cost"], parts: [{ kind: "choice", id: "a", label: t["gv_col_area"], options: [t["cw_ap_town"], t["cw_ap_lake"]] }, { kind: "number", id: "b", label: t["ln_kg"] }, { kind: "share", id: "c", label: t["cw_ap_call"], what: "phone" }] }, lang) !== null) bad.push(`${lang} good`); }
  assert.deepEqual(bad, []);
});
