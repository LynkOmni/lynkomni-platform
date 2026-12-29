/** LynkAPI's front door as a developer sees it (build section 11; services/dev_safe.py is the cloud's twin): which checks one request passed,
 *  which addresses an app never answers, and what is not safe yet about its live keys. It tells and blocks only what a person asked for. */
import { DEVELOPERS } from "./developers.generated.js";
import { devNetwork } from "./devlive.js";
import type { DevDone, DevReq, LiveDev } from "./devlive.js";

export const DV_STEPS = ["key", "network", "scope", "yes", "repeat", "limit", "answer"] as const;
export type DvStep = (typeof DV_STEPS)[number];
/** Where each refusal stands; every other one comes from the service that answered. */
const DV_AT: Record<string, DvStep> = { no_key: "key", bad_key: "key", key_ended: "key", key_stopped: "key", agent_only: "key", app_stopped: "key", address_blocked: "network", wrong_network: "network", unknown_api: "scope", unknown_scope: "scope", version_ended: "scope", scope_missing: "scope", no_consent: "yes", plan_needed: "yes", repeat_key_needed: "repeat", repeat_key_changed: "repeat", repeat_running: "repeat", too_fast: "limit", day_used_up: "limit", cap_reached: "limit" };
/** The checks of one request in the order they were made. A business's yes is asked for live keys only, a repeat key only for a change. */
export function dvSteps(r: Pick<DevReq, "code" | "env" | "method" | "again">): { step: DvStep; state: "passed" | "stopped" | "not_reached" }[] {
  const at: DvStep = r.code ? DV_AT[r.code] ?? "answer" : r.again ? "repeat" : "answer", l = DV_STEPS.filter((s) => (s !== "yes" || r.env === "live") && (s !== "repeat" || r.method !== "GET"));
  const order = r.code === "too_fast" ? ["key", "network", "limit", ...l.filter((s) => !["key", "network", "limit"].includes(s))] as DvStep[] : l, i = order.indexOf(at);   // too fast is looked at before the permission
  return order.map((step, n) => ({ step, state: n > i ? "not_reached" : n === i && r.code ? "stopped" : "passed" }));
}

export type DvRisk = "networks" | "idle" | "many";
export class DevSafe {
  constructor(private readonly X: LiveDev) {}
  /** Addresses no key of this app answers, whatever the key's own list says. Only who may touch live keys changes them. */
  block(id: string, who: string, networks: readonly string[]): DevDone {
    const a = this.X.app(id), l = networks.map((n) => n.trim()).filter(Boolean); if (!a || !["owner"].includes(this.X.role(a, who) ?? "")) return { ok: false, why: "rights" };
    if (!l.length || l.some((n) => !devNetwork(n))) return { ok: false, why: "network" }; const all = [...new Set([...a.blocked, ...l])]; if (all.length > DEVELOPERS.networks.blocked) return { ok: false, why: "many" };
    a.blocked = all; this.X.watcher.did(a, who, "blocked", "made", [...new Set(l)].join(", ")); return { ok: true };
  }
  unblock(id: string, who: string, network: string): DevDone { const a = this.X.app(id); if (!a || this.X.role(a, who) !== "owner") return { ok: false, why: "rights" }; if (!a.blocked.includes(network)) return { ok: false, why: "gone" }; a.blocked = a.blocked.filter((n) => n !== network); this.X.watcher.did(a, who, "blocked", "deleted", network); return { ok: true }; }
  /** What is not safe yet about the live keys that work: open to every address, not used for long, or used from many addresses in one day. */
  look(id: string): { key: string; risk: DvRisk; n: number }[] {
    const a = this.X.app(id), t = this.X.now(), S = DEVELOPERS.health.safe, out: { key: string; risk: DvRisk; n: number }[] = []; if (!a) return out;
    for (const k of a.keys.filter((x) => x.env === "live" && this.X.works(x) && !a.agents.some((g) => g.id === x.id))) {
      const from = new Set(this.X.log.filter((r) => r.key === k.id && r.at > t - 86400 && r.status < 400 && r.address).map((r) => r.address)).size;
      if (from >= S.addresses) out.push({ key: k.id, risk: "many", n: from }); if (!this.X.nets(a, k).length) out.push({ key: k.id, risk: "networks", n: 0 }); if (t - (k.used ?? k.at) > S.idle_days * 86400) out.push({ key: k.id, risk: "idle", n: S.idle_days });
    }
    return out;
  }
}
