/** LynkChat's CHAT pages for one's own chat and for basic phones (part 2; catalog/chat-world.v1.json 4, 25, 50, 63, 71 and 74): pictures
 *  that stay covered, very little data, tidying up, sharing a place for a set time, and ordering with pictures, colours and numbers. They
 *  add to ts/src/cwguard.ts and use only LynkChat's own engines (ts/src/chatreach.ts, chattrust.ts). Words live in web/office (prefix cw_). */
import { CHAT_WORLD } from "./chatworld.generated.js";
import { LiveReach } from "./chatreach.js";
import type { ReSay } from "./chatreach.js";
import { picture, place, tidy } from "./chattrust.js";
import { localTime } from "./chatdeal.js";
import { cwEsc } from "./cwview.js";
import { CwGuard } from "./cwguard.js";

const CW_OWN_ACTS = ["uncover", "tidy", "tidyyes", "tidyno", "share", "unshare", "press", "phonesay", "wrong"], CW_PHONE = "vault:sample-phone", CW_DAY = 1440;
const CW_WHERE: Record<string, string> = { delivery: "of_sample_item_1", meeting: "dr_meeting", shared_trip: "cw_ab_trip" };
const CW_KIND: Record<string, string> = { photo: "pt_pk_photo", video: "cw_k_video", voice: "cw_k_voice", bill: "bu_f_bill" };
const CW_WRONG = ["not_arrived", "broken", "wrong_item"] as const;
const CW_WRONG_WORD: Record<(typeof CW_WRONG)[number], string> = { not_arrived: "cw_w_not_arrived", broken: "cw_w_broken", wrong_item: "cw_w_wrong_item" };
interface CwMedia { id: string; from: string; kind: string; at: number; kb: number; answeredBefore: boolean; flagged: boolean; kept?: boolean }

export class CwOwn extends CwGuard {
  private media_: CwMedia[] | null = null; seen = new Set<string>(); where: { reason: string; ends: number } | null = null; private sure_ = false;
  /** The labelled samples: from someone known, from a stranger, one LynkOmni's check marked, an old video and a bill, which always stays. */
  get media(): CwMedia[] { const now = this.c.now(); return (this.media_ ??= [{ id: "p1", from: "Lake Shop", kind: "photo", at: now - 60, kb: 840, answeredBefore: true, flagged: false }, { id: "p2", from: "North Gate", kind: "photo", at: now - 90, kb: 1_200, answeredBefore: false, flagged: false }, { id: "p3", from: "Hill Store", kind: "photo", at: now - 200 * CW_DAY, kb: 950, answeredBefore: true, flagged: true }, { id: "p4", from: "Lake Shop", kind: "video", at: now - 400 * CW_DAY, kb: 18_400, answeredBefore: true, flagged: false }, { id: "p5", from: "Lake Shop", kind: "bill", at: now - 400 * CW_DAY, kb: 120, answeredBefore: true, flagged: false }]); }
  private phone_: LiveReach | null = null; private rings = 0; said_: (ReSay & { order?: string }) | null = null; lastOrder = "";
  private get line(): LiveReach { return (this.phone_ ??= new LiveReach(this.c.inbox(), this.c.business(), this.plan, () => [...this.goods].map(([n, g]) => ({ id: n, name: n, price: g.price, currency: this.c.currency(), per: "" })))); }
  protected override more(page: string): string { switch (page) { case "cht_own": return this.ownPage(); case "cht_simple": return this.simplePage(); default: return super.more(page); } }
  private clock(at: number): string { const l = localTime(at, Intl.DateTimeFormat().resolvedOptions().timeZone); return `${String(Math.floor(l.minute / 60)).padStart(2, "0")}:${String(l.minute % 60).padStart(2, "0")}`; }

  // ---- 4, 63, 71 and 74 ----------------------------------------------------------------------------------------------------------------
  private old(): { ids: string[]; kb: number } { return tidy(this.media.map((m) => ({ ...m, kept: m.kind === "bill" })), this.c.now() - 180 * CW_DAY); }
  private ownPage(): string {
    const num = (n: number): string => n.toLocaleString(this.c.lang()), light = (this.f["light"] ?? "no") === "yes", go = this.old();
    const rows = this.media.map((m) => { const line = this.reach.light({ text: "", file: { kind: m.kind, kb: m.kb } }).waiting!, open = this.seen.has(m.id), file = m.kind === "bill" ? "shown" : picture({ answeredBefore: m.answeredBefore, flagged: m.flagged, opened: open }), waits = light && !open; return [cwEsc(m.from), cwEsc(this.t(CW_KIND[line.kind]!)), cwEsc(`${num(line.kb)} KB`), file === "covered" || waits ? cwEsc(this.t("cw_covered")) : cwEsc(this.t("acl_dispute_open")), file === "covered" || waits ? this.btn(`uncover:${m.id}`, "sc_show", "link") : ""]; });
    const clean = go.ids.length ? this.sure_ ? `<p role="status"><strong>${cwEsc(this.t("cw_tidy_what", { n: go.ids.length, m: num(go.kb) }))}</strong></p><div class="acl-acts">${this.btn("tidyyes", "acl_yes", "primary")}${this.btn("tidyno", "acl_no")}</div>` : `<div class="acl-acts">${this.btn("tidy", "cw_tidy")}</div>` : this.none();
    const w = this.where && this.where.ends > this.c.now() ? this.where : null, share = w ? `<p role="status"><strong>${cwEsc(this.t("cw_shared_until", { time: this.clock(w.ends) }))}</strong></p><div class="acl-acts">${this.btn("unshare", "ag_stop", "primary")}</div>` : `<div class="acl-form">${this.select("wreason", "of_credit_reason", CHAT_WORLD.trust.place_reasons.map((r) => [r, this.t(CW_WHERE[r]!)] as [string, string]))}${this.select("wtime", "sn_f_minutes", CHAT_WORLD.trust.place_minutes.map((n) => [String(n), num(n)] as [string, string]))}</div><div class="acl-acts">${this.btn("share", "cw_share_place", "primary")}</div>`;
    return `${this.top("cht_own")}<p class="of-sample">${this.c.icon("ui-info")}<span>${cwEsc(this.t("of_sample_note"))}</span></p>${this.section("cw_pictures", `<div class="acl-form">${this.select("light", "cw_light", [["no", this.t("acl_no")], ["yes", this.t("acl_yes")]])}</div>${this.table(["acl_f_from", "of_col_type", "of_field_size", "of_col_state", "of_col_action"], rows, [2])}`)}${this.section("cw_tidy", clean, "cw_tidy_rule")}${this.section("cw_share_place", share)}`;
  }

  // ---- 25 and 50 -----------------------------------------------------------------------------------------------------------------------
  private simplePage(): string {
    const s = this.said_, S = CHAT_WORLD.reach.phone_steps, step = this.line.calls.get(CW_PHONE)?.step, money = (k: string): string => this.c.money(Number(s!.vars[k] ?? 0));
    const says = !s ? "" : this.t(s.say, { ...s.vars, ...("price" in s.vars ? { price: money("price") } : {}), ...("total" in s.vars ? { total: money("total") } : {}) }), keys = s?.choices.map((c) => `<button class="cw-press cw-c${cwEsc(c.key)}" data-act="of:cw:press:${cwEsc(c.key)}"><span class="cw-digit">${cwEsc(c.key)}</span><span>${cwEsc(c.label === "yes" || c.label === "no" ? this.t(`acl_${c.label}`) : c.label)}</span></button>`).join("") ?? "";
    const type = s && !s.choices.length && !s.order ? `<div class="acl-form">${this.field("phsay", "dp_answer", step === S[2] ? "2" : "Lake Road", step === S[2] ? "numeric" : "")}</div><div class="acl-acts">${this.btn("phonesay", "of_send_open", "primary")}</div>` : "";
    const phone = !this.goods.size ? this.itemForm() : `<div class="cw-phone">${s ? `<p role="status"><strong>${cwEsc(says)}</strong></p>${keys ? `<div class="cw-presses">${keys}</div>` : ""}${type}` : ""}<div class="acl-acts">${s && !s.order && step !== S[1] ? this.btn("press:0", "cw_back") : ""}${!s || s.order ? this.btn("press:", "cw_ring", "primary") : ""}</div></div>`;
    const wrong = this.lastOrder ? this.section("cw_wrong_title", `<div class="acl-acts">${CW_WRONG.map((x) => this.btn(`wrong:${x}`, CW_WRONG_WORD[x])).join("")}</div>`) : "";
    const I = this.c.inbox(), guests = I.convs.filter((c) => /^gu-\d+$/.test(c.customer)).map((c) => { const g = this.reach.seenBy(c.id); return [cwEsc(this.who(c)[0]), cwEsc(this.t(g.contact === null ? "of_hidden" : "acl_yes"))]; });
    return `${this.top("cht_simple")}${this.section(this.goods.size ? "of_page_cht_simple" : "cw_new_item", phone)}${wrong}${this.section("cw_seen_title", guests.length ? this.table(["of_customer", "of_field_phone"], guests) : this.none())}`;
  }

  override act(a: string): boolean {
    if (!a.startsWith("of:cw:")) return false; const [, , k = "", v = ""] = a.split(":"); if (!CW_OWN_ACTS.includes(k)) return super.act(a);
    const f = this.f, now = this.c.now(), no = (why: string): true => { this.said({ ok: false, why }, ""); return true; }; this.note = null;
    if (k === "uncover") this.seen.add(v);
    else if (k === "tidy") this.sure_ = true;
    else if (k === "tidyno") this.sure_ = false;
    else if (k === "tidyyes") { if (!this.sure_) return no("missing"); this.sure_ = false; const go = this.old(); this.media_ = this.media.filter((m) => !go.ids.includes(m.id)); this.note = { ok: true, text: this.t("cw_tidy_what", { n: go.ids.length, m: go.kb.toLocaleString(this.c.lang()) }) }; }
    else if (k === "share") { const reason = f["wreason"] ?? CHAT_WORLD.trust.place_reasons[0], r = place(reason, Number(f["wtime"] ?? CHAT_WORLD.trust.place_minutes[0]), now); if (!r.ok) return no(r.why ?? ""); this.where = { reason, ends: r.ends! }; }
    else if (k === "unshare") { this.where = null; this.said({ ok: true }, "ag_state_stopped"); }
    else if (k === "press" || k === "phonesay") { const say = k === "press" ? v : (f["phsay"] ?? "").trim(); if (k === "phonesay" && !say) return no("empty"); const was = this.line.calls.get(CW_PHONE)?.step; this.said_ = this.line.phone(CW_PHONE, "voice", say, now, `ring-${++this.rings}`); f["phsay"] = ""; if (this.said_.order) this.lastOrder = this.said_.order; else if (k === "phonesay" && was === "quantity" && this.line.calls.get(CW_PHONE)?.step === was) return no("whole"); }
    else { const r = this.line.problem(CW_PHONE, this.lastOrder, v as (typeof CW_WRONG)[number], "care", now, `wrong-${v}`); this.said(r, "cw_ok_wrong"); }
    return true;
  }
}
