/** The help with writing in the sample: prepared answers to the made-up emails, so every screen of it can be tried. No machine writes here, and it says so. */
import type { Answer } from "./door.js";
import { plainOf } from "./net.js";
import type { SampleDoor } from "./sample.js";
export const FRENCH = { subject: "Livraison de mardi", html: "<p>Bonjour Ama,</p><p>La livraison de mardi est prête : 40 rouleaux de vinyle blanc et 12 boîtes d'étiquettes. Le camion part de notre entrepôt à 7 h 30 et arrive chez vous avant midi.</p><p>Pouvez-vous nous dire qui signe le bon de livraison ?</p><p>Cordialement,<br>Claire Martin</p>" };
const ENGLISH = { subject: "Tuesday's delivery", text: "Hello Ama,\n\nTuesday's delivery is ready: 40 rolls of white vinyl and 12 boxes of labels. The truck leaves our warehouse at 7:30 and reaches you before noon.\n\nCan you tell us who signs the delivery note?\n\nKind regards,\nClaire Martin" };
const SHORT: Record<string, string[]> = {
  "Shelf labels for the new shops": ["Nadia needs about 4,000 shelf labels in two sizes for three shops that open in March.", "You said eight working days, and she agreed.", "The small ones should be 38 mm wide instead of 40.", "Still open: she waits for your yes by Thursday, then orders the same day."],
  "Friday's plan": ["The room is booked from 9 to 12. Bring your own adapter.", "The 24 pictures are in the shared folder. Lena likes number 7 best for the cover.", "Still open: Kofi waits for the final prices from you before Friday."],
  "Lease for the second floor": ["Two points of the lease must change: the notice period (clause 9) and who pays for the lift (clause 14).", "You agreed to both, and Greta sent them the new wording.", "Still open: they promised an answer by Monday."] };
export function sampleSmart(door?: SampleDoor): (name: string, a: Record<string, unknown>) => Answer | null {
  const st = { ready: true, company: true, mine: true, talk: true, voice: true, hears: true, past: 365, together: true, paper: true, sees: true, cases: 1, used: 3, most: 50 as number | null, again: 0 }, v = (x: unknown = null): Answer => ({ v: structuredClone(x) }), find = (id: string): ReturnType<SampleDoor["one"]> | undefined => door?.all.find((c) => c.msgs.some((m) => m.id === id));
  return (name, a) => {
    switch (name) {
      case "smart": { const d = new Date(); st.again = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1); return v(st); } case "smart.set": st.mine = !!a["on"]; return v(); case "run.smart.set": st.company = !!a["on"]; return null;
      case "smart.short": { const c = door?.all.find((x) => door.thread(x.id) === a["thread"]); st.used++; return v({ points: SHORT[c?.subject ?? ""] ?? (c?.msgs ?? []).map((m) => `${m.from.name.split(" ")[0]}: ${plainOf(m.html).split(/(?<=[.?!])\s/)[1] ?? plainOf(m.html).slice(0, 120)}`).slice(0, 5), check: [], cut: false, count: c?.msgs.length ?? 0 }); }
      case "smart.words": { const c = find(String(a["id"])); st.used++; if (c?.subject === FRENCH.subject && a["to"] === "en") return v({ ...ENGLISH, from: "fr", check: [] }); return { error: "smart_later" }; }
      case "voice.words": st.used++; return v({ text: "Hello Ama, it is Zoe. The film is ready, and I have put the new music under it. Please look at it before Thursday, then we can still change something. Bye!" });
      case "smart.speak": { st.used++; const text = String(a["text"]), figures = text.match(/\d[\d.,:]*\d|\d/g) ?? []; return a["to"] === "fr" ? v({ text: `Bonjour Claire,\n\nMerci pour votre message. Voici ma réponse${figures.length ? `, avec ces chiffres : ${figures.join(", ")}` : ""}.\n\nCordialement,\nAma`, note: "Cette réponse a été traduite par un ordinateur. Le texte original se trouve ci-dessous.", check: [] }) : { error: "smart_later" }; }
      case "smart.write": {
        const told = String(a["told"] ?? "").trim(), text = String(a["text"] ?? ""), to = find(String(a["id"] ?? ""))?.msgs.at(-1)?.from.name.split(" ")[0], tone = a["tone"], bye = tone === "formal" ? "Yours sincerely," : tone === "friendly" ? "All the best," : "Kind regards,", me = door?.me.name.split(" ")[0] ?? ""; st.used++;
        if (a["how"] === "shorter") return v({ text: text.split(/(?<=[.?!])\s+/).filter((_s, i, l) => i < Math.max(1, Math.ceil(l.length / 2))).join(" "), check: [] }); if (a["how"] === "correct") return v({ text: text.replace(/\bteh\b/g, "the").replace(/\brecieve/g, "receive").replace(/(^|[.?!]\s+)(\p{Ll})/gu, (_m, p: string, c: string) => p + c.toUpperCase()), check: [] }); if (a["how"] === "tone") return v({ text: `${tone === "formal" ? "Dear all,\n\n" : tone === "friendly" ? "Hi there,\n\n" : ""}${text}\n\n${bye}\n${me}`, check: [] });
        const wish = told ? `${told[0]!.toUpperCase()}${told.slice(1).replace(/[.\s]*$/, "")}.` : "Thank you for your email. I have read it and will come back to you about the points that are still open."; return v({ text: `Dear ${to ?? "..."},\n\n${wish}\n\n${bye}\n${me}`, check: /friday/i.test(told) ? ["14:00"].filter((x) => !told.includes(x)) : [] });
      }
      default: return null;
    }
  };
}

