/** The sample My work page (account.lynkomni.com/work) until the person's work connects them: made by the real engines, never typed.
 *  `node tools/work_sample.mjs` writes ts/src/worksample.generated.ts after the TypeScript build; ts/test/mywork.test.ts fails while the
 *  two differ. Sample business, people and days; the page moves every day by whole weeks to stay ahead of today. */
import { LiveWorkforce } from "./workforcelive.js";
import { LivePay } from "./paylive.js";
import { mwView, type MwView } from "./workdoor.js";

export function mwSample(): { today: string; view: MwView } {
  const today = "2026-06-01", w = new LiveWorkforce(() => today), ok = (r: { ok: boolean; why?: string; id?: string }): string => { if (!r.ok) throw new Error(r.why); return r.id ?? ""; };
  w.users = [{ id: "owner", role: "owner" }, { id: "hr", role: "hr" }];
  ok(w.addUnit({ id: "SHOP", name: "Corner Pharmacy", kind: "company", parent: null }, "owner"));
  ok(w.addPosition({ id: "MGR", title: "Shop manager", unit: "SHOP", reportsTo: null, budget: 0, currency: "EUR" }, "owner"));
  w.courses.push({ id: "FIRE", name: "Fire safety", months: 12 });
  for (const n of [1, 2, 3]) ok(w.addPosition({ id: `S${n}`, title: "Sales assistant", unit: "SHOP", reportsTo: "MGR", budget: 0, currency: "EUR", courses: ["FIRE"] }, "owner"));
  ok(w.setPolicy({ id: "P", country: "IE", week: ["mon", "tue", "wed", "thu", "fri", "sat"], holidays: ["2026-06-05"], kinds: { annual: { perYear: 48, accrual: "upfront", carryCap: 0, waitingMonths: 0 }, sick: { perYear: null, accrual: "upfront", carryCap: 0, waitingMonths: 0 }, study: { perYear: 10, accrual: "upfront", carryCap: 0, waitingMonths: 0 } } }, "hr"));
  const hire = (name: string, pos: string): string => ok(w.hire({ ref: name.toUpperCase(), name, kind: "permanent", day: "2026-01-02", position: pos, country: "IE", reason: "Sample" }, "hr"));
  const boss = hire("Jean", "MGR"), me = hire("Grace", "S1"), ama = hire("Ama", "S2"), leo = hire("Leo", "S3"), pay = new LivePay(w); void leo;
  for (const s of ["contract_signed", "documents", "equipment", "accounts"]) w.joiningStep(me, s, "hr");
  const plan = (p: string, day: string, start: number, end: number): string => ok(pay.planShift({ person: p, day, start, end, breakMinutes: 30 }, boss));
  plan(me, "2026-06-02", 480, 960); plan(me, "2026-06-03", 480, 960); plan(me, "2026-06-06", 600, 1080);
  ok(pay.postOpenShift({ day: "2026-06-04", start: 540, end: 1020, breakMinutes: 30 }, boss));
  ok(pay.askSwap(plan(ama, "2026-06-08", 480, 960), me, ama));
  ok(w.requestLeave({ person: me, kind: "annual", from: "2026-07-06", to: "2026-07-11" }, me)); ok(w.decideLeave(w.leave[0]!.id, true, boss));
  const v = mwView(w, pay, me, "Corner Pharmacy")!; return { today, view: { ...v, colleagues: v.colleagues.map((c, i) => ({ ...c, id: `c${i + 1}` })) } };   // staff ids are drawn at random
}
