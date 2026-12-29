/** The plan of the made-up company. The prices are made up too; the real ones come from LynkOmni. */
import type { Answer } from "./door.js"; import type { SampleDoor } from "./sample.js"; import type { PlanPrices, PlanSaid, PlanWish } from "../src/plans.js";
const DAY = 86_400_000, PRICES: PlanPrices = { month: [0, 700, 2300, 9100], boxes: [1, 2, 4, 6], extra_box: [null, 310, 640, 1700], most_boxes: [1, 8, null, null], domains: [0, 1, 2, 9], extra_domain: [null, 230, 170, 110], most_domains: [0, 4, null, null], year_months: 10, trial_tier: 2 };
export function samplePlan(door: SampleDoor | undefined, now = Date.now()): (name: string, a: Record<string, unknown>) => Answer | null {
  let p: PlanSaid = { tier: 1, period: "month", boxes: 4, domains: 1, until: now + 19 * DAY, trial: false, late: false, tried: true, next: null, n: 3 }, waits: PlanWish | null = null; const open = [["ama", "Ama Mensah", "ama@group.example"], ["sales", "Sales", "sales@group.example"], ["kofi", "Kofi Boateng", "kofi@group.example"]].map(([id, name, address]) => ({ id: id!, name: name!, address: address! })); let keeps = ["ama"];
  const seen = (): object => { const waiting = open.length > p.boxes ? [...open.filter((b) => keeps.includes(b.id)), ...open.filter((b) => !keeps.includes(b.id))].slice(p.boxes).map((b) => b.id) : []; return structuredClone({ plan: p, prices: PRICES, have: { boxes: 3, domains: p.tier ? 1 : 0 }, waiting, open, here: true, grow: { most: p.tier ? 200 : 40, sent: 12, left: 28, again: now + DAY, held: false } }); }, v = (x: unknown): Answer => ({ v: x });
  let ends = 0; const bye = (): Answer => v({ here: true, address: "ama@group.example", days: 7, at: ends, phase: ends ? "wait" : "", case: false, boxes: 3, people: 6, paid: p.tier > 0 });
  return (name, a) => { switch (name) {
    case "bye": return bye(); case "bye.ask": if (a["address"] !== "ama@group.example") return { error: "bye_address" }; ends ||= now + 7 * DAY; return bye(); case "bye.stop": ends = 0; return bye();
    case "plan": if (door?.planFree) { door.planFree = false; p = { ...p, tier: 0, boxes: 1, domains: 0, until: 0, tried: false, next: null, n: p.n + 1 }; } if (waits) { p = { ...p, ...waits, trial: false, until: now + (waits.period === "year" ? 365 : 30) * DAY, next: null, n: p.n + 1 }; waits = null; } return v(seen());
    case "plan.try": p = { ...p, tier: 2, boxes: 4, domains: 2, trial: true, tried: true, until: now + 14 * DAY, n: p.n + 1 }; return v(seen());
    case "plan.choose": keeps = a["boxes"] as string[]; return v(seen());
    case "plan.change": { const w = a as unknown as PlanWish; if (w.tier === p.tier && w.boxes === p.boxes && w.domains === p.domains && w.period === p.period) { p = { ...p, next: null, n: p.n + 1 }; return v(seen()); } if (w.tier < p.tier) { p = { ...p, next: { ...w }, n: p.n + 1 }; return v({ later: p.until, ...seen() }); } waits = { ...w }; return v({ pay: "https://pay.example/plan", cents: 1210 }); }
    default: return null;
  } };
}
