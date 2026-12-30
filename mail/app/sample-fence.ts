/** Access limits in the made-up mail: two limits, a device that asks, and the page people see when the mail is closed to them. */
import type { Answer } from "./door.js"; import type { FenceDevice, Fences, FenceWhy } from "../src/fences.js";
/** What the made-up company does with doubtful files. */
export const SAFE: { keep: boolean; who: string[] } = { keep: false, who: [] };
/** Which of the four pages the review shows. */
export const SHUT: { why: FenceWhy; asked: "" | "asked" | "on" | "no" } = { why: "hours", asked: "" };
/** Who is guarded by Attack mode in the made-up company. */
export const AIMS: { person: string; by: string; own: boolean; at: number; key: boolean }[] = [{ person: "lena", by: "ama", own: false, at: Date.now() - 12 * 86_400_000, key: true }, { person: "tomas", by: "ama", own: false, at: Date.now() - 86_400_000, key: false }];
export function sampleFence(names: () => { id: string; name: string }[]): (name: string, a: Record<string, unknown>) => Answer | null {
  const DAY = 86_400_000, now = Date.now(), office = { zone: "Africa/Douala", days: [1, 2, 3, 4, 5], from: 420, to: 1140 }; let rules: Fences = { on: true, owners: true, list: [{ id: "f1", name: "Shop computers", people: ["kofi"], countries: ["CM", "GH"], networks: ["203.0.113.0/24"], devices: false, hours: null }, { id: "f2", name: "Office hours", people: [], countries: [], networks: [], devices: true, hours: office }] };
  let devices: FenceDevice[] = [{ code: "d1", person: "kofi", device: "Chrome on Android", state: "asked", at: now - 2 * 3_600_000, by: "" }, { code: "d2", person: "ama", device: "Safari on iPhone", state: "on", at: now - 9 * DAY, by: "ama" }, { code: "d3", person: "kofi", device: "Edge on Windows", state: "on", at: now - 30 * DAY, by: "ama" }, { code: "d4", person: "kofi", device: "Firefox on Linux", state: "no", at: now - 12 * DAY, by: "ama" }];
  return (name, a) => { switch (name) {
    case "here": return { v: { why: SHUT.why, name: "Office hours", device: "Chrome on Android", hours: SHUT.why === "hours" ? office : null, asked: SHUT.asked } }; case "here.ask": SHUT.asked = "asked"; return { v: null };
    case "run.fences": return { v: structuredClone({ rules, devices: devices.map((d) => ({ ...d, name: names().find((p) => p.id === d.person)?.name ?? d.person })), country: true, here: { country: "CM", ip: "203.0.113.7" } }) };
    case "run.target": return { v: { list: AIMS.map((x) => ({ ...x })), hint: ["ama", "kofi"].filter((p) => !AIMS.some((x) => x.person === p)) } }; case "run.target.set": { const l = a["people"] as string[]; AIMS.splice(0, AIMS.length, ...l.map((person) => AIMS.find((x) => x.person === person) ?? { person, by: "ama", own: person === "ama", at: Date.now(), key: person !== "tomas" })); return { v: null }; }
    case "run.safe": return { v: structuredClone(SAFE) }; case "run.safe.set": Object.assign(SAFE, structuredClone(a["rule"])); return { v: null }; case "run.fences.set": rules = structuredClone(a["rules"] as Fences); return { v: null }; case "run.fences.device": { const d = devices.find((x) => x.code === a["code"]); if (!d) return { error: "fence_device_unknown" }; d.state = a["yes"] ? "on" : "no"; d.at = Date.now(); return { v: null }; } case "run.fences.forget": devices = devices.filter((x) => x.code !== a["code"]); return { v: null };
    case "run.fences.try": { const who = String(a["person"]), from = String(a["country"] ?? "CM"), on = new Date(Number(a["at"] ?? Date.now())), at = on.getHours() * 60 + on.getMinutes(); if (!rules.on || rules.owners && who === "ama") return { v: null };
      for (const f of rules.list) if (!f.people.length || f.people.includes(who)) { if (f.countries.length && !f.countries.includes(from)) return { v: { why: "country", name: f.name } }; if (f.hours && !(f.hours.days.includes(on.getDay()) && at >= f.hours.from && at < f.hours.to)) return { v: { why: "hours", name: f.name } }; } return { v: null }; }
    default: return null;
  } };
}
