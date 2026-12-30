/** LynkChat's CHAT pages for people (part 2; catalog/chat-world.v1.json 7, 8, 20, 32, 67 and 72): moving in from another tool, finding a
 *  business by need, gifts, and one's own messages. They add to ts/src/cwcare.ts and use only LynkChat's own engines (ts/src/chatreach.ts,
 *  chatdeal.ts, chattrust.ts). Words live in web/office (prefix cw_). */
import { CHAT_WORLD } from "./chatworld.generated.js";
import { findBusiness } from "./chatreach.js";
import type { ReBusiness } from "./chatreach.js";
import { ChatCards, catchUp } from "./chatdeal.js";
import { trTakeBack } from "./chattrust.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { cwEsc } from "./cwview.js";
import { CwCare } from "./cwcare.js";

const CW_REACH_ACTS = ["listin", "seek", "give", "pickgift", "undo"], CW_STAFF = "staff";
/** What the sample businesses do, each a word of its own, and the sample businesses (sample names, never translated). */
const CW_NEEDS = ["fa_mk_repair", "cw_ab_trip", "cw_ab_booking"] as const;
const CW_NEAR: readonly (Omit<ReBusiness, "does"> & { does: readonly (typeof CW_NEEDS)[number][] })[] = [
  { id: "Lake Shop", does: ["fa_mk_repair", "cw_ab_booking"], metres: 900, open: false, opensIn: 45, replyMinutes: 3, advert: true },
  { id: "Hill Store", does: ["fa_mk_repair", "cw_ab_trip"], metres: 2_400, open: true, opensIn: null, replyMinutes: 12 },
  { id: "Market Corner", does: ["fa_mk_repair", "cw_ab_booking"], metres: 1_600, open: true, opensIn: null, replyMinutes: 6 },
  { id: "North Gate", does: ["cw_ab_trip"], metres: 45_000, open: true, opensIn: null, replyMinutes: 1 },
];

export class CwReach extends CwCare {
  people: { ref: string; name: string; offers: false }[] = []; found: ReturnType<typeof findBusiness> | null = null; private gifts = new ChatCards();
  gift: { what: string; price: number; choices: Record<string, string[]>; picked: Record<string, string>; place: string } | null = null;
  protected override more(page: string): string { switch (page) { case "cht_movein": return this.moveinPage(); case "cht_find": return this.findPage(); case "cht_gift": return this.giftPage(); case "cht_mine": return this.minePage(); default: return super.more(page); } }

  // ---- 7. moving in -------------------------------------------------------------------------------------------------------------------
  private moveinPage(): string {
    const box = `<label class="of-field cw-listbox" for="cw_list"><span>${cwEsc(this.t("cw_f_list"))}</span><textarea id="cw_list" class="cw-list" rows="5" dir="auto" data-in="of:cw:f:list" placeholder="${cwEsc(this.t("of_grid_eg", { x: "Aline, aline@example.com" }))}">${cwEsc(this.f["list"] ?? "")}</textarea></label><div class="acl-acts">${this.btn("listin", "cw_bring", "primary")}</div>`;
    return `${this.top("cht_movein")}${this.section("cw_bring", box)}${this.people.length ? this.section("cc_people", this.table(["gl_col_person", "pt_col_offers"], this.people.map((p) => [cwEsc(p.name), cwEsc(this.t("cw_no_yes"))]))) : ""}`;
  }
  /** A line is a name and an email address. The address itself is not kept here: only its reference. */
  private lines(): { ref: string; name: string }[] { return (this.f["list"] ?? "").split("\n").map((x) => x.trim()).filter(Boolean).map((x) => { const m = /^(.*?)[,;\t]\s*(\S+@\S+\.\S+)$/.exec(x); return m ? { name: m[1]!.trim(), ref: `vault:${shaHex(sha256(shaUtf8(m[2]!.toLowerCase()))).slice(0, 24)}` } : { name: x, ref: "" }; }); }

  // ---- 8 and 72. find a business -------------------------------------------------------------------------------------------------------
  private findPage(): string {
    const row = (b: ReBusiness): string[] => [cwEsc(b.id), cwEsc(this.t("cw_metres", { n: b.metres.toLocaleString(this.c.lang()) })), cwEsc(b.open ? this.t("acl_open_now") : this.t("cw_open_in", { n: b.opensIn ?? 0 })), cwEsc(b.replyMinutes === null ? "" : this.t("cw_answers_in", { n: b.replyMinutes }))], head = ["of_dept_shop", "sc_col_place", "ca_hint_title", "dp_answer"], r = this.found;
    const form = `<div class="acl-form">${this.select("need", "cw_f_need", CW_NEEDS.map((n) => [n, this.t(n)] as [string, string]))}</div><div class="acl-acts">${this.btn("seek", "sk_find_go", "primary")}</div>`;
    return `${this.top("cht_find")}<p class="of-sample">${this.c.icon("ui-info")}<span>${cwEsc(this.t("of_sample_note"))}</span></p>${this.section("cw_f_need", form)}${r ? this.section("of_page_cht_find", r.found.length ? this.table(head, r.found.map(row)) : this.none()) : ""}${r?.adverts.length ? this.section("cw_advert", this.table(head, r.adverts.map(row))) : ""}`;
  }

  // ---- 20. gifts -------------------------------------------------------------------------------------------------------------------------
  private giftPage(): string {
    const g = this.gift; if (!g) return `${this.top("cht_gift")}${this.section("of_page_cht_gift", `<div class="acl-form">${this.field("gwhat", "of_item", this.t("cw_hint_what"))}${this.field("gprice", "of_price", "45.00", "decimal")}${this.field("gsizes", "of_field_size", "S, M, L")}${this.field("gcolours", "cw_f_colours", "1, 2, 3")}</div><div class="acl-acts">${this.btn("give", "cw_give", "primary")}</div>`)}`;
    const s = this.gifts.gift({ what: g.what, choices: g.choices, price: g.price, currency: this.c.currency() }, g.picked, g.place), label: Record<string, string> = { size: "of_field_size", colour: "cw_f_colours" };
    const they = `<p><strong>${cwEsc(s.receiver.what)}</strong></p>${s.ok ? `<p>${cwEsc(this.t("cw_chosen"))}</p>` : `<div class="acl-form">${Object.entries(s.receiver.choices).map(([k, v]) => this.select(`pick_${k}`, label[k]!, v.map((x) => [x, x] as [string, string]))).join("")}${this.field("gplace", "cw_gift_place", this.t("cw_at_stand"))}</div><div class="acl-acts">${this.btn("pickgift", "rd_choose", "primary")}</div>`}`;
    return `${this.top("cht_gift")}${this.section("cw_they_see", they)}${this.section("cw_you_see", `<p><strong>${cwEsc(s.buyer.what)}</strong> · ${cwEsc(this.c.money(s.buyer.price))}</p><p>${cwEsc(this.t(s.buyer.ready ? "cw_chosen" : "cw_not_yet"))}</p>`)}`;
  }

  // ---- 32 and 67. my messages --------------------------------------------------------------------------------------------------------------
  private minePage(): string {
    const names = this.chats(), I = this.c.inbox(), now = this.c.now(); if (!names.length) return `${this.top("cht_mine")}${this.section("cc_conversations", this.noChats())}`;
    const conv = names.some(([id]) => id === this.f["mconv"]) ? this.f["mconv"]! : names[0]![0], all = I.of(conv).filter((m) => m.kind === "public"), c = catchUp(all.map((m) => ({ id: m.id, fromMe: !m.fromCustomer, text: m.text, at: m.at })), Math.max(0, ...all.filter((m) => !m.fromCustomer).map((m) => m.at))), asked = all.filter((m) => c.questions.includes(m.id) || c.questions.includes(m.text));
    const missed = `<p><strong>${cwEsc(this.t("of_messages"))}: ${cwEsc(c.count)}</strong></p>${asked.length ? this.table(["pl_col_question"], asked.map((m) => [cwEsc(m.text)])) : ""}`, own = all.filter((m) => !m.fromCustomer), rows = own.map((m) => [cwEsc(m.text), m.text !== this.t("cw_removed") && now - m.at <= CHAT_WORLD.trust.take_back_minutes ? this.btn(`undo:${m.id}`, "dp_take_back", "link") : ""]);
    return `${this.top("cht_mine")}<div class="acl-form">${this.select("mconv", "cc_console", names)}</div>${this.section("cw_missed", missed)}${this.section("of_page_cht_mine", rows.length ? this.table(["gw_fld_message", "of_col_action"], rows) : this.none())}`;
  }

  override act(a: string): boolean {
    if (!a.startsWith("of:cw:")) return false; const [, , k = "", v = ""] = a.split(":"); if (!CW_REACH_ACTS.includes(k)) return super.act(a);
    const f = this.f, text = (n: string): string => (f[n] ?? "").trim(), no = (why: string): true => { this.said({ ok: false, why }, ""); return true; }; this.note = null;
    if (k === "listin") { const rows = this.lines(); if (!rows.length) return no("empty"); const had = new Set(this.people.map((p) => p.ref)), r = this.reach.bring(rows), fresh = r.kept.filter((p) => !had.has(p.ref)); this.people.push(...fresh); f["list"] = ""; this.note = { ok: fresh.length > 0, text: this.t("cw_ok_bring", { n: fresh.length, m: r.doubles + r.kept.length - fresh.length, k: r.bad }) }; }
    else if (k === "seek") this.found = findBusiness(f["need"] ?? CW_NEEDS[0], CW_NEAR);
    else if (k === "give") { const list = (n: string): string[] => [...new Set(text(n).split(",").map((x) => x.trim()).filter(Boolean))], p = this.amount("gprice"), size = list("gsizes"), colour = list("gcolours"); if (!text("gwhat")) return no("empty"); if (p < 0) return no("number"); this.gift = { what: text("gwhat"), price: p, choices: { ...(size.length ? { size } : {}), ...(colour.length ? { colour } : {}) }, picked: {}, place: "" }; }
    else if (k === "pickgift") { const g = this.gift; if (!g) return no("missing"); if (!text("gplace")) return no("empty"); for (const [c, all] of Object.entries(g.choices)) g.picked[c] = all.includes(f[`pick_${c}`] ?? "") ? f[`pick_${c}`]! : all[0]!; g.place = text("gplace"); f["gplace"] = ""; this.said({ ok: true }, "cw_chosen"); }
    else { const m = this.c.inbox().messages.find((x) => x.id === v); if (!m || m.fromCustomer) return no("missing"); if (this.said(trTakeBack({ id: m.id, by: CW_STAFF, kind: "text", text: m.text, at: m.at }, CW_STAFF, this.c.now()), "cw_removed")) m.text = this.t("cw_removed"); }
    return true;
  }
}
