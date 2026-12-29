/** LynkChat's CHAT pages on screen (locked 25 December 2026; catalog/chat-world.v1.json): links and codes with guests who write without an
 *  account, what was agreed in a chat, shared chats around one thing, safe chats and the business's own look. Drawn only here, from
 *  LynkChat's own engines (ts/src/chatreach.ts, chatdeal.ts, chatgroup.ts, chattrust.ts, chatlook.ts), which need no other product; a
 *  guest's message lands in the same team inbox (ts/src/inboxlive.ts). Words live in web/office (prefix cw_). The host binds data-act and
 *  data-in (of:cw:...). */
import { CHAT_WORLD } from "./chatworld.generated.js";
import type { SaRoad } from "./chatsale.js";
import { LiveReach } from "./chatreach.js";
import type { CwPlan, RePlace } from "./chatreach.js";
import { Agreements, localTime } from "./chatdeal.js";
import { LiveShared } from "./chatgroup.js";
import type { ShAbout } from "./chatgroup.js";
import { scam } from "./chattrust.js";
import type { TrVerdict } from "./chattrust.js";
import { CW_PLANS, ChatUse, checkLook, readable } from "./chatlook.js";
import type { ChatLookSet } from "./chatlook.js";
import type { LiveInbox } from "./inboxlive.js";
import type { LiveChatAssist } from "./chatassist.js";
import { qrSvg } from "./qr.js";
import { noticeHtml } from "./errorbox.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface CwCtx { t: Tf; icon: (id: string) => string; money: (minor: number) => string; today: string; lang: () => string; inbox: () => LiveInbox; now: () => number; business: () => string; /** a team member's name */ person?: (id: string) => string; /** the business's own currency */ currency: () => string; /** the business's own assistant, and who works on it now */ assistant?: () => { A: LiveChatAssist; who: string }; /** LynkInv's price list and the way into LynkCRM and LynkInv, when the business has them */ sell?: () => { road: SaRoad; items: { sku: string; what: string; price: number }[]; country: string; by: string } | null }
export const CW_PAGES = ["cht_reach", "cht_deals", "cht_shared", "cht_safe", "cht_look", "cht_side", "cht_paths", "cht_news", "cht_day", "cht_ask", "cht_basket", "cht_offline", "cht_branches", "cht_about", "cht_devices", "cht_closing", "cht_movein", "cht_find", "cht_gift", "cht_mine", "cht_practice", "cht_coach", "cht_words", "cht_doing", "cht_strict", "cht_tools", "cht_card", "cht_own", "cht_simple", "cht_sale", "cht_calls", "cht_lines", "cht_figures", "cht_first", "cht_screens", "cht_advice", "cht_apps", "cht_bills", "cht_outside"] as const;
export const cwEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A real day of the calendar, written as 2026-12-31. */
const cwDay = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const CW_PLACE: Record<RePlace, string> = { window: "cw_at_window", receipt: "of_doc_receipt", parcel: "cw_at_parcel", menu: "cw_at_menu", vehicle: "ex_f_vehicle", website: "cw_at_website", stand: "cw_at_stand" };
const CW_ABOUT: Record<ShAbout, string> = { order: "bu_k_order", booking: "cw_ab_booking", trip: "cw_ab_trip", repair: "fa_mk_repair", school_trip: "cw_ab_school_trip", bill: "bu_f_bill" };
/** Why something was not done, in its own words; everything else cannot be done now. */
const CW_WHY: Record<string, string> = { email: "ld_why_email", plan: "cw_why_plan", empty: "sd_why_empty", money: "cw_why_money", full: "cw_why_full", reserved: "cw_why_reserved", copies: "cw_why_copies", colour: "cw_why_colour", ended: "cw_why_ended", your_turn_done: "cw_why_turn", number: "cw_why_number", terms: "cw_why_number", own: "so_why_own", unreached: "cw_why_next", missing: "cw_why_next", no_person: "cw_why_person", try_first: "cw_why_try", choice: "cw_why_choice", person: "cw_first_rule", short: "cw_why_short", exists: "cw_why_care", hours: "cw_why_hours", device: "cw_why_device", day: "iv_why_date", whole: "cs_why_amount", too_few_tests: "ca_why_too_few_tests", untested: "ca_why_untested", role: "sd_why_role", not_allowed: "cw_why_limit", owner_limit: "cw_why_limit", too_much: "cw_why_limit", changed: "cw_why_changed", yes: "cw_why_yes", too_old: "cw_why_changed", never_here: "cw_why_strict", person_only: "cw_why_only", other_words: "cw_why_words", stuck: "cw_why_stuck", too_late: "cw_why_late" };
/** The sample customer beside the business in the deals and shared chats (sample names, never translated). */
export const CW_CUSTOMER = "Aline";

export class CwView {
  note: { ok: boolean; text: string } | null = null; f: Record<string, string> = {}; plan: CwPlan = "plus"; verdict: TrVerdict | null = null;
  A = new Agreements(); S = new LiveShared("plus", () => `join-${++this.codes}`); use = new ChatUse("plus"); private codes = 0; private R: LiveReach | null = null; private paid = 0;
  constructor(protected c: CwCtx) {}
  protected t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  get reach(): LiveReach { return (this.R ??= new LiveReach(this.c.inbox(), "kivu.market", this.plan)); }
  reset(): void { this.note = null; }
  /** The contact centre started again with a new inbox: guests write into that one. */
  private fresh(): LiveReach { const old = this.reach, links = old.links, r = new LiveReach(this.c.inbox(), "kivu.market", this.plan); for (const l of links) r.addLink(l); this.R = r; return r; }

  // ---- parts ---------------------------------------------------------------------------------------------------------------------
  protected btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:cw:${cwEsc(act)}">${cwEsc(this.t(word))}</button>`; }
  protected field(key: string, label: string, hint: string, mode = ""): string { return `<label class="of-field" for="cw_${key}"><span>${cwEsc(this.t(label))}</span><input id="cw_${key}" data-in="of:cw:f:${key}" autocomplete="off"${mode ? ` inputmode="${mode}"` : ""} value="${cwEsc(this.f[key] ?? "")}" placeholder="${cwEsc(this.t("of_grid_eg", { x: hint }))}"></label>`; }
  protected select(key: string, label: string, opts: readonly [string, string][]): string { const v = this.f[key] ?? opts[0]![0]; return `<label class="of-field" for="cw_${key}"><span>${cwEsc(this.t(label))}</span><select id="cw_${key}" data-in="of:cw:f:${key}">${opts.map(([a, b]) => `<option value="${cwEsc(a)}"${a === v ? " selected" : ""}>${cwEsc(b)}</option>`).join("")}</select></label>`; }
  protected table(head: string[], rows: string[][], num: number[] = []): string { const h = head.map((x) => this.t(x)); return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack cw-table"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${cwEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${cwEsc(h[i])}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
  protected section(title: string, body: string, rule = ""): string { return `<section class="of-form"><h2>${cwEsc(this.t(title))}</h2>${rule ? `<p class="note">${cwEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  protected none(): string { return `<p class="note">${cwEsc(this.t("sd_none"))}</p>`; }
  protected top(page: string): string { const n = this.note; return `<h1>${cwEsc(this.t(`of_page_${page}`))}</h1>${n ? noticeHtml(this.t, n.ok ? { level: "success", text: n.text } : { level: "error", text: n.text, how: this.t("dp_fix") }) : ""}<p class="note">${cwEsc(this.t(`cw_rule_${page.slice(4)}`))}</p>`; }
  protected said(r: { ok: boolean; why?: string; like?: string }, word: string): boolean { this.note = r.ok ? { ok: true, text: this.t(word) } : { ok: false, text: this.t(CW_WHY[r.why ?? ""] ?? "sd_why_state", { name: r.like ?? "" }) }; return r.ok; }
  protected amount(key: string): number { const v = (this.f[key] ?? "").trim().replace(",", "."); return /^\d{1,9}(\.\d{1,2})?$/.test(v) ? Number(v.replace(/^(\d+)(?:\.(\d*))?$/, (_m, w: string, d = "") => `${w}${String(d).padEnd(2, "0")}`)) : -1; }

  // ---- pages ---------------------------------------------------------------------------------------------------------------------
  draw(page: string): string {
    switch (page) { case "cht_reach": return this.reachPage(); case "cht_deals": return this.dealsPage(); case "cht_shared": return this.sharedPage(); case "cht_safe": return this.safePage(); case "cht_look": return this.lookPage(); default: return this.more(page); }
  }
  /** The pages of ts/src/cwmore.ts. */
  protected more(_page: string): string { return ""; }
  private reachPage(): string {
    const R = this.reach, rows = R.links.map((l) => [`<span class="cw-qr">${qrSvg(R.link(l.id)!, this.t("cw_code_alt", { name: l.name }), cwEsc)}</span>`, `<strong>${cwEsc(l.name)}</strong><br><span class="note">${cwEsc(this.t(CW_PLACE[l.place]))}</span>`, cwEsc(this.t("cw_opened", { n: l.uses })), this.btn(`guest:${l.id}`, "cw_try_guest", "link")]), places = Object.entries(CW_PLACE).map(([k, w]) => [k, this.t(w)] as [string, string]);
    const add = `<div class="acl-form">${this.select("place", "sc_col_place", places)}${this.field("name", "crl_f_name", this.t("cw_hint_place"))}</div><div class="acl-acts">${this.btn("addlink", "cw_add_code", "primary")}</div>`;
    const u = this.use; return `${this.top("cht_reach")}${this.section("cw_codes", (rows.length ? this.table(["tx_f_code", "sc_col_place", "cw_col_use", "of_col_action"], rows) : this.none()) + add)}${this.section("dp_month", `<p><strong>${cwEsc(this.t("cw_use", { used: u.used, max: u.limit() }))}</strong></p>`, "cw_use_rule")}`;
  }
  private dealsPage(): string {
    const side = this.f["side"] ?? "shop", rows = [...this.A.all.values()].reverse().map((a) => {
      this.A.price(a.id, this.c.now()); const v = a.versions.at(-1)!, turn = a.state === "open" && v.by !== side, end = localTime(a.ends - 1, a.endsOn.zone).day;
      return [`<strong>${cwEsc(v.terms.what)}</strong><br><span class="note">${cwEsc(this.t("cw_versions", { n: a.versions.length }))}</span>`, cwEsc(this.c.money(v.terms.price)), cwEsc(end), cwEsc(this.t(a.state === "open" ? "cw_st_open" : a.state === "agreed" ? "of_agreed" : a.state === "refused" ? "sc_f_refused" : "cw_why_ended")), turn ? `<span class="acl-acts">${this.btn(`yes:${a.id}:${a.versions.length}`, "cw_yes", "link")}${this.btn(`counter:${a.id}`, "cw_counter", "link")}${this.btn(`refuse:${a.id}`, "cw_no", "link")}</span>` : ""];
    });
    const who = `<div class="acl-form">${this.select("side", "acl_working_as", [["shop", this.c.business()], ["customer", `${CW_CUSTOMER} · ${this.t("of_customer")}`]])}</div>`;
    const form = `<div class="acl-form">${this.field("what", "of_col_what", this.t("cw_hint_what"))}${this.field("price", "of_price", "45.00", "decimal")}${this.field("ends", "cw_f_ends", "2027-12-31", "numeric")}</div><div class="acl-acts">${this.btn("offer", "cw_offer", "primary")}</div>`;
    return `${this.top("cht_deals")}${who}${this.section("cw_new_offer", form)}${this.section("pt_col_offers", rows.length ? this.table(["of_col_what", "of_price", "cw_f_ends", "of_col_state", "of_col_action"], rows, [1]) : this.none())}`;
  }
  private sharedPage(): string {
    const S = this.S, abouts = CHAT_WORLD.shared.about.map((a) => [a, this.t(CW_ABOUT[a])] as [string, string]);
    const open = `<div class="acl-form">${this.select("about", "pa_col_ref", abouts)}${this.field("record", "crl_f_name", this.t("cw_hint_record"))}</div><div class="acl-acts">${this.btn("open", "cw_open_shared", "primary")}</div>`;
    const cards = [...S.chats.values()].reverse().map((c) => {
      const here = c.people.filter((p) => p.left === null), owed = S.owe(c.id), rows = here.map((p) => { const o = owed.find((x) => x.person === p.id)?.owes ?? 0, left = c.frozen ? S.stillOwed(c.id).find((x) => x.person === p.id)?.owes ?? 0 : o; return [cwEsc(p.name), cwEsc(this.c.money(o)), c.ended !== null ? "" : c.frozen ? (left ? this.btn(`paid:${c.id}:${p.id}`, "cw_pay_sample", "link") : cwEsc(this.t("of_state_paid"))) : `<span class="acl-acts">${this.btn(`add:${c.id}:${p.id}`, "cw_add_item", "link")}${p.id === c.opener ? "" : this.btn(`leave:${c.id}:${p.id}`, "cw_leaves", "link")}</span>`]; });
      const acts = c.ended !== null ? `<p class="note">${cwEsc(this.t("cw_ended"))}</p>` : `<div class="acl-acts">${c.frozen ? "" : this.btn(`join:${c.id}`, "cw_joins") + (owed.some((x) => x.owes) ? this.btn(`agree:${c.id}`, "cw_agree") : "")}${this.btn(`end:${c.id}`, "cw_end")}</div>`;
      return `<section class="of-form"><h2>${cwEsc(c.record)}</h2><p class="note">${cwEsc(this.t(CW_ABOUT[c.about]))} · ${cwEsc(this.t("cw_people", { n: here.length, max: CHAT_WORLD.shared.max_people }))}</p>${this.table(["gl_col_person", "of_col_amount", "of_col_action"], rows, [1])}${acts}</section>`;
    });
    return `${this.top("cht_shared")}${this.section("cw_open_shared", open)}${cards.join("")}`;
  }
  private safePage(): string {
    const v = this.verdict, out = v ? (v.warn ? noticeHtml(this.t, { level: "warning", text: this.t("cw_warn"), how: v.reasons.map((r) => this.t(`cw_r_${r}`)).join(" ") }) : noticeHtml(this.t, { level: "success", text: this.t("cw_fine") })) : "";
    const check = `<div class="acl-form">${this.field("msg", "gw_fld_message", this.t("cw_hint_message"))}</div><div class="acl-acts">${this.btn("check", "bi_check", "primary")}</div>${out}`;
    const levels = CHAT_WORLD.trust.sender_levels.map((l) => [cwEsc(this.t("cw_after_days", { n: l.after_days })), cwEsc(l.new_people_a_day === null ? this.t("so_no_limit") : l.new_people_a_day.toLocaleString(this.c.lang()))]);
    return `${this.top("cht_safe")}${this.section("cw_check_title", check)}${this.section("cw_first_title", this.table(["cw_col_age", "cw_col_people"], levels, [1]), "cw_first_rule")}`;
  }
  private set(): ChatLookSet { const f = this.f; return { name: (f["lname"] ?? this.c.business()).trim(), colours: { main: (f["colour"] ?? "#15803D").trim() }, ready: 0, welcome: [{ when: "always", text: f["welcome"] ?? this.t("cw_hint_welcome") }], footer: { kind: "contact", text: f["foot"] ?? this.c.business() }, poweredBy: (f["powered"] ?? "yes") === "yes", button: 0, before: ["name"], address: null }; }
  private lookPage(): string {
    const s = this.set(), r = readable(s.colours.main), fill = r?.fill ?? "#15803D", on = r?.words ?? "#FFFFFF", plans = CW_PLANS.map((p) => [p, p[0]!.toUpperCase() + p.slice(1)] as [string, string]);
    const form = `<div class="acl-form">${this.select("plan", "cm_col_plan", plans)}${this.field("lname", "crl_f_name", "Kivu Fresh Market")}${this.field("colour", "gw_colour_primary", "#15803D")}${this.field("welcome", "cw_f_welcome", this.t("cw_hint_welcome"))}${this.field("foot", "cw_f_footer", "Kivu Fresh Market")}${this.select("powered", "cw_f_powered", [["yes", this.t("acl_yes")], ["no", this.t("acl_no")]])}</div><div class="acl-acts">${this.btn("look", "acl_save", "primary")}</div>`;
    const show = `<div class="cw-look" data-names="off"><p class="cw-look-top" style="background:${cwEsc(fill)};color:${cwEsc(on)}">${cwEsc(s.name || this.c.business())}</p><p class="cw-look-say">${cwEsc(s.welcome[0]!.text)}</p><p class="cw-look-foot">${cwEsc(s.footer.text)}${s.poweredBy ? `<br>${cwEsc(this.t("cw_powered_line"))}` : ""}</p></div>${r?.moved ? `<p class="note">${cwEsc(this.t("cw_moved"))}</p>` : ""}`;
    return `${this.top("cht_look")}${this.section("cw_look_yours", form)}${this.section("cw_preview", show)}${this.section("cw_always", `<p>${cwEsc(this.t("cw_always_list"))}</p>`)}`;
  }

  // ---- actions -------------------------------------------------------------------------------------------------------------------
  act(a: string): boolean {
    if (!a.startsWith("of:cw:")) return false; const [, , k = "", v = "", w = ""] = a.split(":"), f = this.f, now = this.c.now(), side = f["side"] ?? "shop"; this.note = null;
    if (k === "addlink") { if (this.said(this.reach.addLink({ place: (f["place"] ?? "window") as RePlace, name: f["name"] ?? "" }), "cw_ok_code")) f["name"] = ""; }
    else if (k === "guest") { const i = this.reach.links.findIndex((l) => l.id === v), R = this.guestsFit() ? this.reach : this.fresh(), g = R.scan(R.links[i]?.id ?? "", `sample-${++this.codes}`, "en", now); if (this.said(g.ok ? R.guestWrite(g.guest!, "Are you open on Sunday? (sample)", now, "1") : g, "cw_ok_guest")) this.use.conversation(); }
    else if (k === "offer") { const p = this.amount("price"); if (p < 0) this.said({ ok: false, why: "number" }, ""); else if (!(f["what"] ?? "").trim()) this.said({ ok: false, why: "empty" }, ""); else if (!cwDay((f["ends"] ?? "").trim()) || f["ends"]!.trim() < this.c.today) this.said({ ok: false, why: "day" }, ""); else if (this.said(this.A.propose(side, side === "shop" ? "customer" : "shop", { what: f["what"]!.trim(), price: p, currency: this.c.currency(), quantity: 1, date: null, notes: "" }, { day: f["ends"]!.trim(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone }, now), "cw_ok_offer")) { f["what"] = ""; f["price"] = ""; } }
    else if (k === "yes") this.said(this.A.sayYes(v, side, Number(w), now), "cw_ok_agreed");
    else if (k === "refuse") this.said(this.A.refuse(v, side, now), "cw_ok_refused");
    else if (k === "counter") { const p = this.amount("price"), last = this.A.all.get(v)?.versions.at(-1); if (p < 0 || !last) this.said({ ok: false, why: "number" }, ""); else if (this.said(this.A.counter(v, side, { ...last.terms, price: p }, now), "cw_ok_offer")) f["price"] = ""; }
    else if (k === "open") { const rec = (f["record"] ?? "").trim(); if (!rec) this.said({ ok: false, why: "empty" }, ""); else if (this.said(this.S.open({ about: (f["about"] ?? "order") as ShAbout, record: rec, by: "p1", name: CW_CUSTOMER, currency: this.c.currency() }, now), "cw_ok_open")) f["record"] = ""; }
    else if (k === "join") { const c = this.S.chats.get(v)!, n = c.people.length + 1, code = this.S.invite(v, c.opener, now).code; this.said(code ? this.S.join(code, { id: `p${n}`, name: `${this.t("gl_col_person")} ${n}` }, true, now) : { ok: false }, "cw_ok_join"); }
    else if (k === "add") { const had = this.S.chats.get(v)?.items.find((i) => i.by === w)?.quantity ?? 0; this.said(this.S.order(v, w, "sample", had + 1, 1_250), "cw_ok_added"); }
    else if (k === "leave") this.said(this.S.leave(v, w, now), "cw_ok_left");
    else if (k === "agree") this.said(this.S.agree(v, this.S.chats.get(v)?.opener ?? ""), "cw_ok_order");
    else if (k === "paid") this.said(this.S.paid(v, w, this.S.stillOwed(v).find((x) => x.person === w)?.owes ?? 0, `sample-${++this.paid}`), "cw_ok_paid");
    else if (k === "end") this.said(this.S.end(v, this.S.chats.get(v)?.opener ?? "", now), "cw_ended");
    else if (k === "check") { const m = (f["msg"] ?? "").trim(); if (m) this.verdict = scam({ text: m, lang: this.c.lang(), from: "customer", senderDays: 30 }, { confirmed: false, shops: [this.c.business()] }); else { this.verdict = null; this.said({ ok: false, why: "empty" }, ""); } }
    else if (k === "look") { const r = checkLook(this.set(), (f["plan"] ?? "free") as CwPlan, [{ name: "Umoja Bank", business: "bank" }], "me"), p = r.problems[0]; this.said(p ? { ok: false, why: p.why, ...(p.like ? { like: p.like } : {}) } : { ok: true }, "cw_ok_look"); }
    else return false; return true;
  }
  /** Does the inbox the guests write to still stand (the contact centre may have loaded its sample since)? */
  private last: LiveInbox | null = null; private guestsFit(): boolean { const i = this.c.inbox(), same = this.last === null || this.last === i; this.last = i; return same; }
  input(key: string, value: string): boolean { if (!key.startsWith("of:cw:f:")) return false; this.f[key.slice(8)] = value; return true; }
}
