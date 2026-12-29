/** A made-up colleague who writes along: they come in after a moment, type a sentence of their own, and stay. */
import type { Answer } from "./door.js"; import type { SampleDoor } from "./sample.js"; import { apart } from "./net.js"; import { namedPictures } from "./pieces.js";
import { applied, moved, placed, rowOf, type Change, type Writer } from "../src/together.js";
interface Mate { id: string; name: string; address: string; ours: boolean } interface Kept { who: string; turn: string; op: Change }
interface Joint { row: string[]; ops: Kept[]; head: Record<string, unknown>; mates: { m: Mate; asked: number; said: number; at: number }[]; ours: boolean; pos: number }
const MATES: Mate[] = [{ id: "greta", name: "Greta Osei", address: "greta.osei@group.example", ours: false }, { id: "kofi", name: "Kofi Boateng", address: "kofi@group.example", ours: true }, { id: "lena", name: "Lena Hoffmann", address: "lena@group.example", ours: false }, { id: "tunde", name: "Tunde Adeyemi", address: "tunde@group.example", ours: false }];
const SAID: Record<string, string> = { greta: "We can deliver to all three shops on the same day.", kofi: "The new price is good until the end of March.", lena: "I add two pictures of the labels tomorrow.", tunde: "The van comes on Tuesday between 9 and 11." }, COMES = 500, SPEED = 16;
/** The email Kofi asks for help with in the preview: `#with=` and this name opens it. */
export const HELP = "kofi.offer";
export function sampleAlong(door?: SampleDoor): (name: string, a: Record<string, unknown>) => Answer | null {
  const all = new Map<string, Joint>(), v = (x: unknown = null): Answer => ({ v: structuredClone(x) }), no = (error: string): Answer => ({ error, detail: "" });
  const fresh = (html: string, ours: boolean): Joint => ({ row: rowOf(html), ops: [], head: {}, mates: [], ours, pos: -1 }), put = (j: Joint, who: string, op: Change, turn = ""): void => { j.row = applied(j.row, op); j.ops.push({ who, turn, op }); for (const m of j.mates) if (m.m.id !== who && m.at >= 0) m.at = placed(m.at, op); };
  const demo = (): Joint => { const j = fresh("<p>Dear Ms Rahman,</p><p>thank you for your visit on Monday. Here is our offer for the labels of your three new shops.</p>", false); j.head = { subject: "Our offer for the shelf labels", to: [{ name: "Nadia Rahman", address: "nadia@harbourfoods.example" }], cc: [], bcc: [] }; j.mates.push({ m: MATES[1]!, asked: Date.now() - COMES, said: 0, at: -1 }); return j; };
  /** Whoever is here types on, as many letters as the time allows. */
  const type = (j: Joint): void => { for (const m of j.mates) { const ago = Date.now() - m.asked - COMES; if (ago < 0) continue; if (m.at < 0) { put(j, m.m.id, [...(j.row.length ? [j.row.length] : []), "<p></p>"]); m.at = j.row.length - 1; } const want = Math.min(SAID[m.m.id]!.length, Math.floor(ago * SPEED / 1000)), more = SAID[m.m.id]!.slice(m.said, want); if (more) { const at = m.at; put(j, m.m.id, [...(at ? [at] : []), more]); m.at = at + more.length; m.said = want; } } };
  const people = (j: Joint): Writer[] => [{ person: "ama", name: "Ama Mensah", address: "ama@group.example", asked: !j.ours, here: true, pos: j.pos }, ...j.mates.map(({ m, asked, at }) => { const here = Date.now() - asked > COMES; return { person: m.id, name: m.name, address: m.address, asked: j.ours && !m.ours, here, pos: here ? at : -1 }; })];
  return (name, a) => {
    if (name !== "with" && !name.startsWith("with.")) return null; const at = String(a["at"] ?? `${String(a["box"])}.${String(a["id"])}`), d = door?.draft(at.slice(at.indexOf(".") + 1)); if (at === HELP && !all.has(at)) all.set(at, demo()); const j = all.get(at);
    switch (name) {
      case "with": return v({ most: 20, people: MATES });
      case "with.ask": { if (!d) return no("letter_unknown"); const x = j ?? fresh(namedPictures(apart(d.html).own), true); if (!j) { x.head = { subject: d.subject, to: d.to.map((e) => ({ name: "", address: e })), cc: d.cc.map((e) => ({ name: "", address: e })), bcc: d.bcc.map((e) => ({ name: "", address: e })) }; all.set(at, x); } for (const id of a["people"] as string[]) { const m = MATES.find((y) => y.id === id); if (m && !x.mates.some((y) => y.m.id === id)) x.mates.push({ m, asked: Date.now() + 700 * x.mates.length, said: 0, at: -1 }); } return v(); }
      case "with.out": if (j) j.mates = j.mates.filter((m) => m.m.id !== a["person"]); return v();
      case "with.open": { if (!j) return no("with_over"); if (at === HELP && j.mates[0]!.said) j.mates[0]!.asked = Date.now() - 60_000; const h = j.ours ? { name: "Ama Mensah", address: "ama@group.example" } : { name: "Kofi Boateng", address: "kofi@group.example" }; return v({ rev: j.ops.length, doc: j.row.join(""), letter: { ...j.head, files: [], from: h.address, name: h.name }, people: people(j), over: null, id: at.slice(at.indexOf(".") + 1), box: at.slice(0, at.indexOf(".")), ...h, ours: j.ours, me: "ama" }); }
      case "with.sync": {
        if (!j) return no("with_over"); type(j); const rev = Number(a["rev"]), before = j.ops.slice(rev).map((x) => x.op); let op = a["op"] as Change | undefined; if (op) { for (const o of before) op = moved(op, o, false); put(j, "ama", op, String(a["turn"])); } Object.assign(j.head, a["head"] ?? {}); j.pos = Number(a["pos"] ?? -1); return v({ rev: j.ops.length, ops: before, then: [], head: j.head, files: [], people: people(j), over: null });
      }
      case "with.leave": return v();
      default: return null;
    }
  };
}
