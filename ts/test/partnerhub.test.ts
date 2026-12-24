import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HubConnections, find, formOk, partsOf, requestMessage } from "../src/partnerhub.js";
import type { HubProvider, HubData } from "../src/partnerhub.js";
import { HUB_RULES } from "../src/partnerhub.generated.js";

const root = new URL("../../..", import.meta.url).pathname;
const V = JSON.parse(readFileSync(`${root}/contract/vectors/partnerhub.v1.json`, "utf8"));
const P: Record<string, HubProvider> = {
  pawapay: { id: "pawapay", name: "pawaPay", slots: ["momo_mtn"], countries: 20, route: "apply", sandbox: "self_serve", cost: "paid", signup: null, docs: "", connector: "pawapay", keys: ["api_token"], ask: [], ways: ["api"], auth: "bearer_secret" },
  wave: { id: "wave", name: "Wave", slots: ["momo_mtn"], countries: 2, route: "apply", sandbox: "on_request", cost: "paid", signup: null, docs: "", connector: null, keys: [], ask: [], ways: ["api", "webhooks"], auth: "bearer_secret" },
};

test("the connection steps agree with services/partner_connections.py (PROVIDER DIRECTORY UPDATE 105)", () => {
  for (const s of V.scripts) {
    const hub = new HubConnections(HUB_RULES, (id) => P[id], () => 1_800_000_000, () => false, (_s, c) => (c === "KP" ? "sanctions" : null));
    let id = 0;
    s.steps.forEach((st: Record<string, unknown>, i: number) => {
      const e = s.expect[i], who = [st.staff as string, st.role as string] as const;
      let r: Record<string, unknown>;
      if (st.op === "start") { r = hub.start(...who, st.provider as string, st.slot as string, st.country as string); if (r.connection) id = r.connection as number; delete r.connection; }
      else if (st.op === "add_keys") r = hub.addKeys(...who, id, st.env as "test" | "live", Object.fromEntries((st.keys as string[]).map((k) => [k, (st.empty as string[] | undefined)?.includes(k) ? "" : (st.values as Record<string, string> | undefined)?.[k] ?? "sample-value"])));
      else if (st.op === "test") r = hub.test(...who, id, (st.env as "test" | "live") ?? "test", { ok: st.ok as boolean, detail: st.ok ? "ok" : "provider_said_no" });
      else if (st.op === "add_provider") r = hub.addProvider(...who, st.name as string, st.docs as string, st.slot as string, st.country as string);
      else if (st.op === "choose_way") r = hub.chooseWay(...who, id, st.way as string, st.auth as string | undefined);
      else if (st.op === "contract") r = hub.contract(...who, id, st.ref as string);
      else if (st.op === "approve") r = hub.approve(...who, id);
      else r = hub.unplug(...who, id, st.reason as string);
      assert.deepEqual(r, e.result, `${s.name} step ${i} ${st.op}`);
      assert.deepEqual(id ? hub.view(id) : null, e.view, `${s.name} view ${i}`);
      assert.deepEqual(id ? hub.auditOf(id).map((a) => a.action) : [], e.audit, `${s.name} audit ${i}`);
    });
    assert.ok(!JSON.stringify(hub).includes("sample-value"), "a key never stays on the screen");
  }
});

test("find: providers widest first, else the authority, else the gap's reason; the parts follow the connection", () => {
  const data: HubData = { providers: Object.values(P), authorities: ["Rwanda Revenue Authority"], tally: {}, sections: [],
    slots: [{ id: "momo_mtn", name: "MTN Mobile Money", who_pays: "user", needs: [], cells: { "0.1": "RWUG", "G:sanctions": "KP", A0: "BE" } }] };
  const f = find(data, "momo_mtn", "rw");
  assert.equal(f.kind, "providers"); assert.deepEqual(f.kind === "providers" ? f.providers.map((p) => p.id) : [], ["pawapay", "wave"]);
  assert.deepEqual(find(data, "momo_mtn", "KP"), { kind: "gap", reason: "sanctions" });
  assert.deepEqual(find(data, "momo_mtn", "BE"), { kind: "authority", name: "Rwanda Revenue Authority" });
  assert.deepEqual(find(data, "momo_mtn", "FR"), { kind: "none" });
  assert.equal(partsOf(undefined).find, "now");
});

test("the ready request message is word for word the reference's", () => {
  for (const m of V.messages) {
    const p = { ...P.pawapay!, name: m.provider.name, ask: m.provider.ask };
    assert.deepEqual(requestMessage(p, { id: "", name: m.slot.name, who_pays: "", needs: m.slot.needs, cells: {} }, m.country), m.expect);
  }
});

test("a typed value has the same form in both languages", () => { for (const f of V.forms) assert.equal(formOk(HUB_RULES, f.kind, f.value), f.ok, `${f.kind} ${f.value}`); });
