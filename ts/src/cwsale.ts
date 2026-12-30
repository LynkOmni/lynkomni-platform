/** LynkChat's page "From chat to sale" (part 3; catalog/chat-world.v1.json 40): what a customer asks for in a chat becomes a quote and an
 *  order, with nothing typed twice. It adds to ts/src/cwown.ts and uses only ts/src/chatsale.ts. With LynkInv's price list there, an item
 *  chosen from it goes to LynkCRM and LynkInv (sell, handed in); anything else stays an agreed card of the chat. Words live in web/office. */
import { ChatSale, saOwn } from "./chatsale.js";
import type { ChatSaleRow, SaQuote } from "./chatsale.js";
import type { CwRes } from "./chatreach.js";
import { CwOwn } from "./cwown.js";
import { cwEsc } from "./cwview.js";
import { emailCheck, emailFieldHtml } from "./emailfield.js";
import { EMAIL_DOMAINS } from "./phone.generated.js";

const CW_SALE_STATE: Record<SaQuote["state"], string> = { in_review: "so_q_in_review", ready: "cw_st_open", accepted: "bu_r_ordered", refused: "so_rejected", ended: "cw_why_ended" };

export class CwSale extends CwOwn {
  private own_: ChatSale | null = null; private joined_: ChatSale | null = null;
  private get cards_(): ChatSale { return (this.own_ ??= new ChatSale(this.c.inbox(), saOwn(this.A, "shop", (at) => ({ day: new Date((at + 7 * 1440) * 60_000).toISOString().slice(0, 10), zone: "UTC" })))); }
  private get joined(): ChatSale | null { const s = this.c.sell?.(); return s ? (this.joined_ ??= new ChatSale(this.c.inbox(), s.road)) : null; }
  private get sales(): [ChatSale, ChatSaleRow][] { return [this.joined_, this.own_].flatMap((s) => (s ? s.all.map((r) => [s, r] as [ChatSale, ChatSaleRow]) : [])).sort((a, b) => b[1].at - a[1].at); }
  protected override more(page: string): string { return page === "cht_sale" ? this.salePage() : super.more(page); }
  private salePage(): string {
    const chats = this.chats(); if (!chats.length && !this.sales.length) return `${this.top("cht_sale")}${this.section("cc_conversations", this.noChats())}`;
    const conv = chats.some(([id]) => id === this.f["salechat"]) ? this.f["salechat"]! : chats[0]?.[0] ?? "", c = this.c.inbox().conv(conv);
    if (c && this.f["salefor"] !== conv) { this.f["salefor"] = conv; this.f["salechat"] = conv; this.f["salename"] = /^gu-\d+$/.test(c.customer) ? "" : c.customer; }          // the name the chat already knows
    const items = this.c.sell?.()?.items ?? [], typed = !items.some((i) => i.sku === this.f["saleitem"]), pick = items.length ? this.select("saleitem", "of_item", [["", this.t("fb_reason_other")], ...items.map((i) => [i.sku, `${i.what} · ${this.c.money(i.price)}`] as [string, string])]) : "";
    const form = conv ? `<div class="acl-form">${this.select("salechat", "cc_console", chats)}${this.field("salename", "crl_f_name", "Aline")}${pick}${typed ? this.field("salewhat", "of_col_what", this.t("cw_hint_what")) + this.field("saleprice", "of_price", "45.00", "decimal") : ""}${this.field("salecount", "so_f_qty", "2", "numeric")}</div>${emailFieldHtml({ t: this.t }, { id: "cw_salemail", label: this.t("crl_f_email"), text: this.f["salemail"] ?? "", dataIn: "of:cw:f:salemail" })}<div class="acl-acts">${this.btn("sale", "so_new_quote", "primary")}</div>` : this.none();
    const rows = this.sales.map(([S, r], i) => {
      const q = S.look(r, this.c.now()), state = r.ended ? "refused" : q?.state ?? "in_review", open = !r.order && !r.ended && state === "ready";
      return [`<strong>${cwEsc(r.ask.name)}</strong><br><span class="note">${cwEsc(r.ask.items.map((x) => `${x.quantity} × ${x.what}`).join(", "))}</span>`, cwEsc(q ? this.c.money(q.total) : ""), `${cwEsc(this.t(CW_SALE_STATE[state]))}${/^SO-/.test(r.order) ? `<br><span class="note" dir="ltr">${cwEsc(r.order)}</span>` : ""}`, open ? `<span class="acl-acts">${this.btn(`saleyes:${i}:${q!.print}`, "cw_says_yes", "link")}${this.btn(`saleno:${i}`, "so_rejected", "link")}</span>` : ""];
    });
    return `${this.top("cht_sale")}${this.section("so_new_quote", form)}${this.section("so_quotes", rows.length ? this.table(["so_f_customer", "of_price", "of_col_state", "of_col_action"], rows, [1]) : this.none())}`;
  }
  /** A refusal from another service comes with that service's own words. */
  private heard(r: CwRes, ok: string): boolean { if (!r.ok && /_why_/.test(r.why ?? "")) { this.note = { ok: false, text: this.t(r.why!) }; return false; } return this.said(r, ok); }
  override act(a: string): boolean {
    const [, , k = "", v = "", w = ""] = a.split(":"); if (!a.startsWith("of:cw:") || !["sale", "saleyes", "saleno"].includes(k)) return super.act(a); this.note = null;
    const now = this.c.now(), f = this.f, no = (why: string): boolean => { this.said({ ok: false, why }, ""); return true; };
    if (k === "sale") {
      const s = this.c.sell?.(), item = s?.items.find((i) => i.sku === f["saleitem"]), what = item?.what ?? (f["salewhat"] ?? "").trim(), price = item?.price ?? this.amount("saleprice"), quantity = this.count("salecount"), name = (f["salename"] ?? "").trim(), email = (f["salemail"] ?? "").trim(), conv = f["salechat"] ?? "";
      if (!name || !what) return no("empty"); if (emailCheck(EMAIL_DOMAINS, email).state !== "ok") return no("email"); if (price < 0) return no("money"); if (quantity < 1) return no("whole");
      const S = item ? this.joined! : this.cards_, r = S.start(conv, { name, email, phone: "", lang: this.c.inbox().conv(conv)?.lang ?? "en", country: s?.country ?? "", currency: this.c.currency(), items: [{ sku: item?.sku ?? what, what, quantity, price }] }, s?.by ?? "shop", now);
      if (this.heard(r.ok ? S.quote(conv, s?.by ?? "shop", now) : r, "cw_sale_ready")) for (const x of ["salewhat", "saleprice", "salecount", "salemail"]) f[x] = ""; return true;
    }
    const x = this.sales[Number(v)]; if (!x) return no("missing"); const [S, r] = x; this.heard(k === "saleyes" ? S.yes(r.conv, w, now) : S.refuse(r.conv, now), k === "saleyes" ? "bu_r_ordered" : "fw_ok_saved"); return true;
  }
}
