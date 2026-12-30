/** Emails that become work in the sample: read by the same rules as real ones, kept only while the sample is open. */
import { readWork, type Work } from "../src/workread.js"; import { wallOf } from "../src/when.js"; import type { Answer } from "./door.js"; import { plainOf } from "./net.js"; import type { SampleDoor } from "./sample.js";
const FAMILY = ["bill", "booking", "invoice", "order", "task", "ticket"] as Work[], FRONT: Record<string, string> = { order: "SO-10", invoice: "INV-20", bill: "BILL-60", booking: "BK-30", ticket: "CASE-40", task: "TASK-50" };
export function sampleWorks(door?: SampleDoor): (name: string, a: Record<string, unknown>) => Answer | null {
  let n = 41; return (name, a) => { if (name !== "mail.work" && name !== "mail.work.make") return null; const m = door?.all.flatMap((c) => c.msgs).find((x) => x.id === a["id"]); if (!m) return { error: "message_unknown" };
    if (name === "mail.work.make") { const d = a["draft"] as { kind: string }, was = (m.made ?? []).find((x) => x.kind === d.kind); return { v: was ? { ...was, had: true } : { kind: d.kind, number: `${FRONT[d.kind]}${++n}`, link: "", at: Date.now(), who: "Ama Owusu", had: false } }; }
    return { v: { kinds: FAMILY, made: [...(m.made ?? [])], currency: "EUR", ...(a["kind"] ? read(a["kind"] as Work, m, String(a["zone"] ?? "UTC"), door!) : {}) } }; };
  function read(kind: Work, m: SampleDoor["all"][number]["msgs"][number], zone: string, d: SampleDoor): Record<string, unknown> { const subject = d.all.find((c) => c.msgs.includes(m))!.subject; return { ...readWork(kind, { subject, text: plainOf(m.html), from: { name: m.from.name, address: m.from.email } }, wallOf(m.at, zone), "EUR") }; }
}
