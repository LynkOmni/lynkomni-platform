/** The sample a person's own account shows on its customer portal page (account.lynkomni.com/invoices) until the cloud sends theirs:
 *  made by the real portal engine (ts/src/portallive.ts) over LynkInv's real records, never typed by hand. `python3 tools/portal_register.py`
 *  does not touch it; `node tools/portal_sample.mjs` writes ts/src/portalsample.generated.ts from it after the TypeScript build, and
 *  ts/test/portal.test.ts fails while the two differ. Sample companies and figures, labelled Sample on the page. */
import { LiveInvoices } from "./invlive.js";
import { LivePortal } from "./portallive.js";
import type { PtView } from "./portallive.js";

export function ptSample(): { today: string; role: "buyer_admin"; views: PtView[] } {
  const clock = { day: "2026-10-15" };
  const L = new LiveInvoices([{ id: "u-owner", role: "owner" }], () => clock.day);
  const traders = L.addCustomer({ name: "Northwind Traders", currency: "USD", terms: "net_30" }).id!;
  const retail = L.addCustomer({ name: "Northwind Retail", currency: "USD", terms: "net_30" }).id!;
  const bill = (c: string, text: string, unit: number, more: [string, number][] = []): void => { const d = L.draft({ customer: c, lines: [{ text, qty: 1000, unit, tax_bp: 0 }, ...more.map(([x, u]) => ({ text: x, qty: 1000, unit: u, tax_bp: 0 }))] }, "u-owner").id!; L.issue(d, "u-owner"); };
  bill(traders, "Consulting", 120_000);
  clock.day = "2026-12-01";
  bill(traders, "Licences", 30_000, [["Support", 15_000]]); bill(retail, "Training", 30_000);
  L.creditNote("INV-1002", 5_000, "Returned licence", "u-owner");
  const P = new LivePortal(L);
  const me = P.invite("u-owner", "acct-sample", [traders, retail], "buyer_admin").id!; P.join(me, "acct-sample");
  const sent = P.pay(me, retail, [{ no: "INV-1003", amount: 10_000 }], "mobile").id!; void sent;
  return { today: clock.day, role: "buyer_admin", views: [traders, retail].map((c) => P.view(me, c) as PtView) };
}
