/** Proof of sending in the made-up mail: every email that was sent has its record, one link works, and stopping it works too. */
import type { Answer } from "./door.js"; import type { SampleDoor } from "./sample.js"; import type { ProofSeen, SentStep } from "../src/sealed.js"; import { plainOf } from "./net.js";
const four = (s: string): string => { let h = 2166136261, out = ""; for (let k = 0; k < 8; k++) { for (const c of s + k) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; out += h.toString(16).padStart(8, "0"); } return out; };
export function sampleProof(door?: SampleDoor): (name: string, a: Record<string, unknown>) => Answer | null {
  const links = new Map<string, { address: string; ends: number }>(); const of = (id: string): (ProofSeen & { hidden: { name: string; address: string }[] }) | null => {
    const c = door?.all.find((x) => x.msgs.some((m) => m.id === id)), m = c?.msgs.find((x) => x.id === id); if (!c || !m) return null; const names = (l: { name: string; email: string }[]): { name: string; address: string }[] => l.map((w) => ({ name: w.name, address: w.email })), to = names(m.to), cc = names(m.cc);
    const steps: SentStep[] = [...to, ...cc].flatMap((p, k): SentStep[] => { const here = p.address.endsWith("@group.example"); if (k && !here) return [{ address: p.address, what: "refused", code: 552, words: "5.2.2 Mailbox full", at: m.at + 3000, line: true }]; return [{ address: p.address, what: "there", code: here ? 0 : 250, words: here ? "" : "2.0.0 OK, queued as 4XkT2p", at: m.at + 3000, line: !p.address.includes("press.example") }, ...(here ? [{ address: p.address, what: "seen" as const, code: 0, words: "", at: m.at + 20 * 60_000 }] : [])]; });
    return { mid: `${four(id).slice(0, 24)}@group.example`, from: { name: m.from.name, address: m.from.email }, subject: c.subject, to, cc, hidden: [], print: four(`${plainOf(m.html)}${id}`), files: m.files.map((f) => ({ name: f.name, size: f.size })), at: m.at, number: 4188 + Number(id.replace(/\D/g, "").slice(0, 3)), seal: four(`seal${id}`), steps, whole: true };
  };
  return (name, a) => { const id = String(a["id"] ?? ""); switch (name) {
    case "proof.see": { const p = of(id); return p ? { v: { ...p, link: links.get(id) ?? null } } : { error: "proof_none" }; }
    case "proof.link": { const l = links.get(id) ?? { address: `https://mail.example/#proof=${four(id).slice(0, 32)}`, ends: Date.now() + 365 * 86_400_000 }; links.set(id, l); return { v: l }; }
    case "proof.unlink": links.delete(id); return { v: null };
    case "proof.open": { if (a["link"] === "over") return { error: "link_unknown" }; const c = door?.all.find((x) => x.subject === "Our offer for the new hall") ?? door?.all.find((x) => x.place === "sent"), p = c ? of(c.msgs[0]!.id) : null; return p ? { v: { ...p, hidden: 1, ...(a["link"] === "broken" ? { whole: false } : {}) } } : { error: "link_unknown" }; }
    default: return null;
  } };
}
