/** Company sign-in in the made-up company: a page of accounts that answers, and a list that has added two people. Nothing leaves the page. */
import type { Answer } from "./door.js"; import type { ScimSeen, SsoSeen } from "../src/sso.js";
export function sampleSso(note: (call: string, a: Record<string, unknown>) => void): (name: string, a: Record<string, unknown>) => Answer | null {
  const DAY = 86_400_000, now = Date.now(), who = [{ person: "kofi", name: "Kofi Boateng", at: now - 2 * DAY }, { person: "lena", name: "Lena Fischer", at: now - 5 * DAY }]; let r: SsoSeen = { on: true, issuer: "https://accounts.group.example", client: "group-mail", only: false, trusts: false, secret: true, at: now - 6 * DAY, used: 2 }, l: ScimSeen = { on: false, made: 0, used: 0, most: 0, added: 0, people: 0, full: 0 }; const seen = (): SsoSeen => ({ ...r, used: who.length }), v = (x: unknown = null): Answer => ({ v: structuredClone(x) });
  return (name, a) => { switch (name) {
    case "in.look": { const at = String(a["name"]); return v({ company: at.endsWith("@group.example") && r.on, only: r.on && r.only }); } case "in.company": return v({ to: "" });
    case "up.house": return v({ to: "" }); case "in.arrive": return v({ next: "up", place: "00", ticket: "sample", name: "Ama Mensah", ending: "mail.example", address: "" });
    case "up.look": { const n = String(a["name"]), why = /ama\.?mensah$/.test(n) ? "taken" : /support|admin|billing|help/.test(n) ? "official" : /lynk/.test(n) ? "brand" : ""; return v({ free: !why, why, like: why ? ["mensah.ama", "a.mensah", "ama.mensah42"] : [] }); } case "up.make": return /ama\.?mensah$/.test(String(a["name"])) ? { error: "address_taken" } : v({ next: "in", setup: false }); case "me.company": return v({ to: "about:blank" });
    case "run.sso": return v({ rules: seen(), who, list: l, back: "https://mail.example/", scim: "https://mail.example/api/scim/v2", here: false });
    case "run.sso.try": return /^https:\/\/[^/\s]+\.[^/\s]+/.test(String(a["issuer"])) ? v() : { error: "sso_issuer" };
    case "run.sso.save": if (a["on"] && !/^https:\/\/[^/\s]+\.[^/\s]+/.test(String(a["issuer"]))) return { error: "sso_issuer" }; r = { ...r, on: a["on"] === true, issuer: String(a["issuer"]), client: String(a["client"]), only: a["only"] === true, trusts: a["trusts"] === true, secret: true, at: Date.now() }; note(name, a); return v(seen());
    case "run.sso.forget": { const i = who.findIndex((x) => x.person === a["person"]); if (i >= 0) who.splice(i, 1); note(name, a); return v(); }
    case "run.sso.list.key": l = { on: true, made: Date.now(), used: 0, most: Number(a["most"]), added: l.added, people: l.people, full: 0 }; note(name, {}); return v({ key: `sample.${"4f7c".repeat(16)}` }); case "run.sso.list.most": l = { ...l, most: Number(a["most"]), full: 0 }; note(name, {}); return v(); case "run.sso.list.off": l = { ...l, on: false }; note(name, {}); return v();
    default: return null;
  } };
}
