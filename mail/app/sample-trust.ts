/** Made-up answers about a trusted person: on the security page, and on the page behind their link. */
import type { Answer } from "./door.js";
import type { SampleDoor } from "./sample.js";
import type { Trusted, TrustPage } from "../src/trust.js";
const DAY = 86_400_000, CODE = "246810";
export function sampleTrust(door?: SampleDoor): (name: string, a: Record<string, unknown>) => Answer | null {
  let trust: Trusted | null = null, state: TrustPage["state"] = "invited", opens = 0; const v = (x: unknown): Answer => ({ v: x ?? null }), no = (error: string): Answer => ({ error, detail: "" }), people = [["Kofi Boateng", "kofi@group.example"], ["Lena Fischer", "lena@group.example"], ["Yaw Darko", "yaw@group.example"]].map(([name, address]) => ({ name: name!, address: address! }));
  const page = (now: boolean): TrustPage => ({ from: { name: "Ama Mensah", address: "ama@group.example" }, to: "nadia@harbourfoods.example", name: "Nadia Osei", days: 7, state, opens, now });
  return (name, a) => {
    switch (name) {
      case "me.trust": return v({ trust: trust && door?.knocked && !door.knocked.open ? { ...trust, state: "asked", opens: door.knocked.opens } : trust, able: true, days: [3, 7, 14, 30], outside: true, people });
      case "me.trust.set": trust = { address: String(a["address"]), name: String(a["name"]), days: Number(a["days"]), state: trust?.state ?? "invited", asked: 0, opens: 0 }; return v(trust); case "me.trust.again": return v(null); case "me.trust.drop": trust = null; if (door) door.knocked = null; return v(null); case "me.trust.stop": if (door) door.knocked = null; if (trust) trust = { ...trust, state: "ready" }; return v({ stopped: true });
    }
    if (!name.startsWith("trust.")) return null; const k = String(a["link"]); if (k === "over") return no("link_over"); if (name === "trust.look") { state = k === "now" ? "asked" : k as TrustPage["state"]; opens = Date.now() + (k === "now" ? -DAY : 7 * DAY); return v(page(k === "now")); }
    if (name === "trust.yes") { state = "ready"; return v(page(false)); } if (name === "trust.code") return v(null); if (a["digits"] !== CODE) return no("code_wrong"); if (name === "trust.ask") { state = "asked"; opens = Date.now() + 7 * DAY; return v(page(false)); }
    return v({ how: "new", login: "trusted-nadia", address: "https://mail.example.test/#first=00.x" });
  };
}
