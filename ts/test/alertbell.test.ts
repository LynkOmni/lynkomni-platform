import { test } from "node:test";
import assert from "node:assert/strict";
import { banner, bell, lockScreen, type Line } from "../src/notify.js";
const t = (k: string, v?: Record<string, string | number>): string => (({ ntf_prio_critical: "Urgent", ntf_al_sos: "SOS", ntf_al_please_check: "Please check" }) as Record<string, string>)[k] ?? `${k}${v ? JSON.stringify(v) : ""}`;
const icon = (): string => "";
const line = (kind: string, more: Partial<Line> = {}): Line => ({ nid: "n1", kind, title: "Van 2 was moved", at: 1, ...more });

test("LIVE ALERTS: the bell and the banner carry the alert's own word, and seeing it does not take the word away", () => {
  const list = (l: Line): string => bell([l], { filter: "all", lastOpened: 0, areas: [] }, t, icon, String);
  assert.match(list(line("protection_alert")), /class="nalert p-critical">Urgent</);
  assert.match(list(line("protection_alert", { read: true, seen: true, acknowledged: true })), /class="nalert p-critical">Urgent</);
  assert.match(banner(line("cold_goods_alert"), t, icon), /nbanner p-high live"[^>]*><span class="nalert p-high">Please check</);
  assert.doesNotMatch(banner(line("payout_failed"), t, icon), /nalert|live/);   // an app message keeps its own look
});
test("LIVE ALERTS: a locked phone shows only the level and the service, whatever the person chose", () => {
  for (const mode of ["neutral", "full", "none"] as const) assert.equal(lockScreen("LynkSentry", mode, "Paul needs help at Gate 2", t, "duress_alert"), "SOS · LynkSentry");
  assert.equal(lockScreen("LynkPOS", "full", "Sale failed", t, "sale_failed"), "Sale failed");
});
