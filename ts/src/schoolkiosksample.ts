/** The sample school of LynkKiosk's gate and library (build section 13, row 80.15): made-up people and books, on the real rules. */
import { LiveFamilies } from "./schoolfamilies.js";
import { LiveSchool } from "./schoollive.js";
import type { ScRole } from "./schoollive.js";
import { LiveSchoolCare } from "./schoolcare.js";
import { LiveSchoolKiosk } from "./schoolkiosk.js";
import { SchoolKioskView } from "./schoolkioskview.js";

export interface KgSample { gate: SchoolKioskView; library: SchoolKioskView; learner: string; card: string; pass: () => string; name: (id: string) => string }
export function kgSample(now: () => number, pick: (below: number) => number, t: (k: string) => string, emit: LiveSchoolKiosk["emit"]): KgSample {
  let ago = 14; const day = (n: number): string => new Date(now() + n * 86_400_000).toISOString().slice(0, 10), STAFF: [string, ScRole][] = [["ama", "head"], ["omar", "office"], ["tia", "teacher"]];
  const E = new LiveSchool(STAFF.map(([id, role]) => ({ id, name: id, role })), () => day(-ago), () => Math.floor(now() / 1000)); E.addTerm("ama", "1", day(-60), day(90));
  const cls = E.addClass("omar", "4A", "tia", [{ subject: "A", teacher: "tia" }]).id!, kid = (n: string): string => { const l = E.enrol("omar", { name: n, adult: false, cls, since: day(-60) }).id!; E.addGuardian("omar", l, "Nadia", "home", ""); return l; }, zoe = kid("Zoe"), sam = kid("Sam");
  const care = new LiveSchoolCare(E), fam = new LiveFamilies(E, () => Array.from({ length: 8 }, () => "23456789ABCDEFGHJKMNPQRSTVWXYZ"[pick(30)]).join("").replace(/(.{4})/, "$1-")), K = new LiveSchoolKiosk(care, fam, now, pick, String(pick(2 ** 31)), emit);
  care.name("Nadia", zoe, "Marta"); const card = fam.issue("omar", zoe, day(60)).code!; K.open("tia", "library");
  for (const [i, k] of (["kg_book_1", "kg_book_2", "kg_book_3"] as const).entries()) K.addBook("tia", `BK-${1001 + i}`, t(k));
  ago = 15; K.open("tia", "library"); K.borrow(zoe, "BK-1003"); ago = 3; K.open("tia", "library"); K.borrow(zoe, "BK-1002"); ago = 0; K.open("omar", "gate"); K.open("tia", "library");
  return { gate: new SchoolKioskView(K, "gate"), library: new SchoolKioskView(K, "library"), learner: zoe, card, pass: () => K.pass("Nadia", zoe, "Marta").code!, name: (id) => (id === sam ? "Sam" : E.learner(id)?.name ?? id) };
}
