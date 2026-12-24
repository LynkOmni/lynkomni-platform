/** The services a move-in writes to, as doors for ts/src/golivelive.ts: LynkAcc's books and LynkCRM's records. Each keeps every record
 *  through its own service's ordinary rules and counts back only what that service really holds. */
import { parseAmount } from "./enterprise.js";
import type { GvDoor, GvTotals } from "./golivelive.js";
import type { LiveBooks } from "./acclive.js";
import type { Line } from "./books.js";
import type { LiveStock } from "./stocklive.js";
import type { LiveCRM } from "./crmlive.js";
import type { LiveLeads } from "./leadlive.js";
import type { LiveDeals } from "./deallive.js";

const GD_TYPE: Record<string, string> = { asset: "1500", liability: "2010", equity: "3000", income: "4000", expense: "6000" };
const GD_SIDE: Record<string, string> = { "1100": "open_invoices", "2000": "open_bills" };
/** LynkAcc: own accounts, customers and suppliers as master records, and one opening journal in which every open invoice and bill is
 *  its own line. The opening waits for `second`, the person who approved the move, like any other opening. */
export function gvBooksDoor(L: LiveBooks, o: { day: string; decimals: number; second: () => string }): GvDoor {
  const items: Record<string, { no: string; party: string; date: string; due: string; amount: number }[]> = { open_invoices: [], open_bills: [] }, code: Record<string, string> = {};
  const num = (s: string | undefined): number => parseAmount(s || "0", o.decimals) ?? NaN;
  const bal = (a: string, to: string): number => L.entries.filter((e) => e.date <= to).reduce((s, e) => s + e.lines.reduce((x, [b, d, c]) => x + (b === a || (L.own.find((w) => w.code === b)?.parent ?? "") === a ? d - c : 0), 0), 0);
  return {
    known: (k) => (k === "accounts" ? Object.keys(L.chart()) : []),
    load(kind, rows, _idOf, by) {
      const ids: Record<string, string> = {}, refused: { row: number; why: string }[] = [];
      if (kind === "opening_balances") {
        const lines: Line[] = [], parties: string[] = [], inv: ({ no: string; date: string; due: string } | null)[] = [];
        for (const r of rows) {
          const a = code[r["account"]!] ?? r["account"]!, d = num(r["debit"]), c = num(r["credit"]), side = GD_SIDE[a], own = side ? items[side]! : [];
          if (!side || !own.length) { lines.push([a, d, c]); parties.push(""); inv.push(null); continue; }
          for (const x of own) { lines.push(d ? [a, x.amount, 0] : [a, 0, x.amount]); parties.push(x.party); inv.push({ no: x.no, date: x.date, due: x.due || x.date }); }
        }
        const p = L.prepareOpening({ date: o.day, lines, by, parties, invoices: inv }), done = p.ok ? L.approvePending(p.id!, o.second()) : p;
        if (!done.ok) refused.push({ row: 0, why: done.why ?? "acl_why_state" }); else ids["*"] = done.id ?? p.id!;
        return { ids, refused };
      }
      rows.forEach((r, i) => {
        const no = (why: string): void => { refused.push({ row: i + 1, why }); };
        if (kind === "chart") {
          if (L.isAccount(r["code"]!)) { ids[r["code"]!] = code[r["code"]!] = r["code"]!; return; }
          const a = L.addAccount(r["name"]!, GD_TYPE[r["type"]!] ?? ""); if (a.ok) ids[r["code"]!] = code[r["code"]!] = a.id!; else no(a.why ?? "acl_why_account");
        } else if (kind === "customers" || kind === "suppliers") {
          const m = L.gl.setMaster(kind.slice(0, -1), r["ref"]!, { name: r["name"]!, owner: by }, { from: o.day, source: "file", by }); if (m.ok) ids[r["ref"]!] = r["ref"]!; else no("acl_why_state");
        } else {
          const who = L.gl.masterOn(kind === "open_invoices" ? "customer" : "supplier", r[kind === "open_invoices" ? "customer_ref" : "supplier_ref"]!, o.day);
          const num1 = r[kind === "open_invoices" ? "number" : "ref"]!; if (!who) { no("acl_why_party"); return; }
          items[kind]!.push({ no: num1, party: who.data["name"]!, date: r[kind === "open_invoices" ? "issued_on" : "received_on"]!, due: r["due_on"] ?? "", amount: num(r["amount"]) }); ids[num1] = num1;
        }
      });
      return { ids, refused };
    },
    totals(kind, list): GvTotals {
      if (kind === "chart") return { count: list.filter((x) => L.isAccount(x)).length, sums: {} };
      if (kind === "customers" || kind === "suppliers") return { count: list.filter((x) => L.gl.masterOn(kind.slice(0, -1), x, o.day)).length, sums: {} };
      const e = L.entries.filter((x) => x.kind === "opening");
      if (kind === "opening_balances") {
        // counted by account, so the many lines of customers and suppliers are each one balance again
        const by = new Map<string, number>(); for (const [a, d, c] of e.flatMap((x) => x.lines)) by.set(a, (by.get(a) ?? 0) + d - c);
        const v = [...by.values()]; return { count: by.size, sums: { debit: v.reduce((s, x) => s + Math.max(x, 0), 0), credit: v.reduce((s, x) => s + Math.max(-x, 0), 0) } };
      }
      const its = L.openItems(kind === "open_invoices" ? "customers" : "suppliers", o.day).items.filter((x) => list.includes(x.no));
      return { count: its.length, sums: { amount: its.reduce((s, x) => s + x.open, 0) } };
    },
    figure(month, m) {
      const [y, mo] = month.split("-").map(Number), to = new Date(Date.UTC(y!, mo!, 0)).toISOString().slice(0, 10), es = L.entries.filter((e) => e.date.slice(0, 7) === month && e.kind !== "opening" && L.inLedger(e)), ch = L.chart();
      const net = (t: string): number => es.reduce((s, e) => s + e.lines.reduce((x, [a, d, c]) => x + (ch[a]?.type === t ? d - c : 0), 0), 0) || 0;
      return m === "income" ? -net("income") || 0 : m === "costs" ? net("expense") : m === "profit" ? -net("income") - net("expense") || 0 : m === "bank" ? bal("1020", to) : m === "receivables" ? bal("1100", to) : m === "payables" ? -bal("2000", to) || 0 : null;
    },
  };
}

/** LynkStock's items and what is on hand on the first day, at its cost. The opening journal already holds their value in LynkAcc, so
 *  nothing is posted here; the move is refused when the two do not agree. */
export function gvStockDoor(S: LiveStock, o: { day: string; decimals: number; place: string }): GvDoor {
  return {
    load(kind, rows, _idOf, _by) {
      const ids: Record<string, string> = {}, refused: { row: number; why: string }[] = [];
      rows.forEach((r, i) => {
        if (kind === "stock_items") { const x = S.addItem(r["ref"]!, r["name"]!, r["unit"] ? { unit: r["unit"] } : {}); if (x.ok) ids[r["ref"]!] = x.id!; else refused.push({ row: i + 1, why: x.why ?? "st_why_sku" }); return; }
        const wh = r["place"] || o.place; if (!S.warehouses.some((w) => w.code === wh)) S.addWarehouse(wh, wh);
        const x = S.receive({ sku: r["product_ref"]!, wh, qty: parseAmount(r["quantity"]!, 0)! * 1000, unitCost: parseAmount(r["unit_cost"]!, o.decimals)!, ref: "opening", day: o.day }); if (x.ok) ids[`${r["product_ref"]!}@${wh}`] = `${r["product_ref"]!}@${wh}`; else refused.push({ row: i + 1, why: x.why ?? "st_why_qty" });
      });
      return { ids, refused };
    },
    totals(kind, list): GvTotals {
      if (kind === "stock_items") return { count: list.filter((x) => S.item(x)).length, sums: {} };
      const on = S.stockList().filter((x) => list.includes(`${x.sku}@${x.wh}`)); return { count: on.length, sums: { quantity: on.reduce((s, x) => s + x.onHand, 0) / 1000 } };
    },
  };
}

/** Where support cases are kept (LynkCRM's service desk), handed in. */
export interface GvCases { open(o: { contact: string; subject: string; opened: string; state: string }): { ok: boolean; id?: string; why?: string }; has(id: string): boolean }
export function gvCrmDoor(C: LiveCRM, leads: LiveLeads | null, deals: LiveDeals | null, cases: GvCases | null, o: { currency: string; decimals: number; pipeline: string; country: string; language: string }): GvDoor {
  return {
    load(kind, rows, idOf, by) {
      const ids: Record<string, string> = {}, refused: { row: number; why: string }[] = [], mine = (k: string, ref: string | undefined): string => (ref ? (k === kind ? ids[ref] : undefined) ?? idOf(k, ref) ?? "" : "");
      // an account whose parent comes later in the file waits for it
      let left = rows.map((r, i) => ({ r, i })), again = true;
      const one = (r: Record<string, string>): { ok: boolean; id?: string; why?: string } => {
        switch (kind) {
          case "accounts": return C.addAccount({ name: r["name"]!, country: r["country"] ?? "", industry: r["industry"] ?? "", parent: mine("accounts", r["parent_ref"]) || null, lifecycle: "customer" }, by);
          case "contacts": return C.addContact({ name: r["name"]!, email: r["email"] ?? "", phone: r["phone"] ?? "", title: r["title"] ?? "", accounts: r["account_ref"] ? [{ account: mine("accounts", r["account_ref"]), role: "" }] : [] }, by);
          case "leads": { const x = leads?.capture({ name: r["name"]!, company: r["company"] ?? "", email: r["email"] ?? "", phone: r["phone"] ?? "", source: r["source"] || "import", country: r["country"] || o.country, language: r["language"] || o.language }, by); return !x ? { ok: false, why: "crl_why_missing" } : x.ok && x.joined ? { ok: false, why: "gv_why_twice" } : x; }
          case "deals": return deals?.bringIn({ name: r["name"]!, account: mine("accounts", r["account_ref"]), pipeline: o.pipeline, amount: parseAmount(r["amount"]!, o.decimals)!, currency: o.currency, close: r["close_on"]!, stage: r["stage"]! }, by) ?? { ok: false, why: "crl_why_missing" };
          case "activities": return C.bringPast({ kind: "activity", contact: mine("contacts", r["contact_ref"]), at: r["date"]!, text: r["text"]! }, by);
          case "campaigns": return C.bringPast({ kind: "campaign", contact: null, at: r["sent_on"] ?? "", text: r["name"]!, n: Number(r["sent_to"] || 0) }, by);
          case "cases": return cases?.open({ contact: mine("contacts", r["contact_ref"]), subject: r["subject"]!, opened: r["opened_on"] ?? "", state: r["state"] ?? "" }) ?? { ok: false, why: "crl_why_missing" };
          case "consents": { const c = mine("contacts", r["contact_ref"]), a = r["answer"]!; if (a !== "yes" && a !== "no") return { ok: false, why: "gv_why_answer" }; const x = C.bringConsent(c, r["channel"]!, a === "yes", r["given_on"]!, by); return x.ok ? { ok: true, id: c } : x; }
          default: return { ok: false, why: "gv_why_kind" };
        }
      };
      while (left.length && again) {
        again = false; const wait: typeof left = [];
        for (const x of left) {
          if (kind === "accounts" && x.r["parent_ref"] && !mine("accounts", x.r["parent_ref"])) { wait.push(x); continue; }
          const res = one(x.r); again = true; if (res.ok) ids[x.r["ref"] ?? `${x.i + 1}`] = res.id!; else refused.push({ row: x.i + 1, why: res.why ?? "gv_why_details" });
        }
        left = wait;
      }
      refused.push(...left.map((x) => ({ row: x.i + 1, why: "crl_why_parent" })));
      return { ids, refused };
    },
    totals(kind, list): GvTotals {
      const n = (f: (id: string) => boolean): number => new Set(list.filter(f)).size;
      if (kind === "accounts") return { count: n((x) => !!C.account(x)), sums: {} };
      if (kind === "contacts") return { count: n((x) => !!C.contact(x)), sums: {} };
      if (kind === "leads") return { count: n((x) => leads!.leads.some((l) => String(l.n) === x)), sums: {} };
      if (kind === "deals") { const ds = deals!.deals.filter((d) => list.includes(String(d.n))); return { count: ds.length, sums: { amount: ds.reduce((s, d) => s + d.amount, 0) } }; }
      if (kind === "cases") return { count: n((x) => cases!.has(x)), sums: {} };
      if (kind === "consents") return { count: [...new Set(list)].reduce((s, x) => s + (C.contact(x)?.consents.length ?? 0), 0), sums: {} };
      const ps = C.past.filter((p) => list.includes(p.id)); return { count: ps.length, sums: kind === "campaigns" ? { sent_to: ps.reduce((s, p) => s + p.n, 0) } : {} };
    },
  };
}
