/** LynkChat's page "Phone lines" (catalog/chat-world.v1.json 37): who takes calls, who waits and in which place, a call back that keeps the
 *  place, and a request to write in the chat when nobody can answer. It adds to ts/src/cwmoney.ts and uses only ts/src/chatlines.ts. No phone rings: real calls come through the
 *  licensed partner (ledger svc_call_partner), and the page says so. A caller is shown by the name of their chat, never by a number. */
import { ALWAYS } from "./bizcal.js";
import type { BizCalendar } from "./bizcal.js";
import { PhoneLines } from "./chatlines.js";
import type { LineCall, LinePerson } from "./chatlines.js";
import { CHAT_WORLD } from "./chatworld.generated.js";
import { CwMoney } from "./cwmoney.js";
import { cwEsc } from "./cwview.js";

const PL_ACTS = ["plin", "pllater", "plshop", "plon", "plaway", "planswer", "plend", "plready", "plback", "plmsg", "plnone", "pladd"], PL_SAMPLE = ["Ama", "Ben"] as const;
const PL_GO: Readonly<Record<string, string>> = { closed: "cw_ln_closed", nobody: "cw_ln_nobody", full: "cw_ln_full" }, PL_BAD: Readonly<Record<string, string>> = { empty: "sd_why_empty", most: "cw_ln_why_most", busy: "cw_ln_busy" };
const PL_SHUT: BizCalendar = { ...ALWAYS, id: "shut", days: [] };

export class CwLines extends CwMoney {
  phones = new PhoneLines(); private skip = 0; private shut = false; private nth = 0;
  private at(): number { return this.c.now() * 60 + this.skip; }
  private ready(): PhoneLines { const D = this.phones; if (!D.lines.size) { D.line("main", this.t("of_page_so_orders"), ALWAYS, PL_SAMPLE, 5); D.line("urgent", this.t("of_prio_urgent"), ALWAYS, PL_SAMPLE, 5, true); D.sign("Ama", true, this.at()); } return D; }
  protected override more(page: string): string { return page === "cht_lines" ? this.linesPage() : super.more(page); }
  private personRow(who: string, p: LinePerson | undefined): string[] {
    const c = p?.call ? this.phones.call(p.call) : undefined, notes = !!p?.on && !c && p.rest > this.at(), say = !p?.on ? "cc_status_away" : c?.state === "talking" ? "cw_ln_talks" : c ? "cw_ln_rings_me" : notes ? "cw_ln_notes" : "cw_ln_ready";
    return [`<bdi>${cwEsc(who)}</bdi>`, cwEsc(this.t(say)), `<div class="acl-acts">${!p?.on ? this.btn(`plon:${who}`, "cw_ln_start") : `${notes ? this.btn(`plready:${who}`, "cw_ln_done", "primary") : ""}${c ? "" : this.btn(`plaway:${who}`, "cc_go_away")}`}</div>`];
  }
  private callRow(c: LineCall): string[] {
    const D = this.phones, name = `<bdi>${cwEsc(this.chats().find(([id]) => id === c.who)?.[1] ?? this.t("of_customer"))}</bdi>`, wait = D.about(c.id), note = (s: string): string => `<br><span class="note">${cwEsc(s)}</span>`;
    const state = c.state === "ringing" ? this.t("cw_ln_rings", { name: c.to! }) : c.state === "talking" ? this.t("cw_ln_with", { name: c.to! }) : this.t("cw_ln_place", { n: D.place(c.id) });
    const acts = c.state === "ringing" ? this.btn(`planswer:${c.id}`, "cw_ln_answer", "primary") : c.state === "talking" ? this.btn(`plend:${c.id}`, "cw_cl_end", "primary") + (c.back ? this.btn(`plnone:${c.id}`, "cw_ln_none") : "") : (c.back ? "" : this.btn(`plback:${c.id}`, "cw_cl_back")) + this.btn(`plmsg:${c.id}`, "cw_cl_write");
    return [name, cwEsc(D.lines.get(c.line)!.name), `<strong>${cwEsc(state)}</strong>${c.back ? note(this.t("cw_ln_keeps")) : c.state === "waiting" && wait ? note(this.t("cw_ln_about", { n: wait })) : ""}`, `<div class="acl-acts">${acts}</div>`];
  }
  private linesPage(): string {
    const D = this.ready(), team = [...new Set([...D.lines.values()].flatMap((l) => l.people))], live = [...D.calls.filter((c) => c.state === "talking" || c.state === "ringing"), ...D.waiting()], top = `${this.top("cht_lines")}<p class="of-sample">${this.c.icon("ui-info")}<span>${cwEsc(this.t("cw_cl_soon"))}</span></p>`;
    const sample = this.chats().length ? `<div class="acl-acts">${[...D.lines].map(([id, l]) => `<button class="secondary" data-act="of:cw:plin:${cwEsc(id)}">${cwEsc(this.t("cw_ln_in", { line: l.name }))}</button>`).join("")}${this.btn("pllater", "cw_ln_later")}${this.btn("plshop", this.shut ? "cw_ln_open" : "cw_ln_shut")}</div>` : this.none();
    const day = [...D.lines].map(([id, l]) => { const r = D.report(id, 0, this.at() + 1); return [cwEsc(l.name), ...[r.answered, r.in_time, r.write, r.left, r.not_reached].map(String), `<span dir="ltr">${Math.floor(r.longest_wait / 60)}:${String(r.longest_wait % 60).padStart(2, "0")}</span>`]; });
    const add = `<div class="acl-form">${this.field("plname", "crl_f_name", this.t("cw_ln_eg"))}${this.field("plmost", "cw_ln_most", "5", "numeric")}${this.select("plfirst", "cw_ln_first", [["no", this.t("acl_no")], ["yes", this.t("acl_yes")]])}</div><div class="acl-acts">${this.btn("pladd", "cw_ln_add", "primary")}</div>`;
    return `${top}${this.section("fc_col_now", (live.length ? this.table(["of_customer", "of_col_line", "of_col_state", "of_col_action"], live.map((c) => this.callRow(c))) : this.none()) + sample)}${this.section("cw_ln_who", this.table(["gl_col_person", "of_col_state", "of_col_action"], team.map((w) => this.personRow(w, D.people.get(w)))))}${this.section("bo_today", this.table(["of_col_line", "sc_col_response", "cw_ln_fast", "cw_ln_asked", "cw_ln_hung", "cw_ln_not_reached", "cc_col_longest"], day, [1, 2, 3, 4, 5, 6]))}${this.section("cw_ln_add", add)}`;
  }
  override act(a: string): boolean {
    const [, , k = "", v = ""] = a.split(":"); if (!a.startsWith("of:cw:") || !PL_ACTS.includes(k)) return super.act(a); this.note = null; const D = this.ready(), now = this.at(), f = this.f;
    const tell = (why: string): boolean => { if (why) this.note = { ok: false, text: this.t(PL_BAD[why] ?? "sd_why_state") }; D.tick(now); return true; };
    if (k === "plin") { const names = this.chats(); if (!names.length) return true; const r = D.come(v, names[this.nth % names.length]![0], `sample-${++this.nth}`, now); if (r.go === "write") this.note = { ok: true, text: `${this.t(PL_GO[r.why ?? ""] ?? "cw_ln_nobody")} ${this.t("cw_ln_write")}` }; D.tick(now); return true; }
    if (k === "pllater") { this.skip += CHAT_WORLD.team.lines.ring_s; D.tick(this.at()); return true; }
    if (k === "plshop") { this.shut = !this.shut; for (const l of D.lines.values()) l.cal = this.shut ? PL_SHUT : ALWAYS; return true; }
    if (k === "plon" || k === "plaway") return tell(D.sign(v, k === "plon", now));
    if (k === "planswer") return tell(D.answer(v, D.call(v)?.to ?? "", now)); if (k === "plend") return tell(D.end(v, now)); if (k === "plready") return tell(D.ready(v, now));
    if (k === "plback") return tell(D.askBack(v)); if (k === "plmsg") return tell(D.message(v, now)); if (k === "plnone") return tell(D.noReply(v, now));
    const most = (f["plmost"] ?? "").trim() || "5", why = D.line(`line-${D.lines.size + 1}`, f["plname"] ?? "", this.shut ? PL_SHUT : ALWAYS, PL_SAMPLE, /^\d{1,3}$/.test(most) ? Number(most) : 0, f["plfirst"] === "yes");
    if (!why) { this.note = { ok: true, text: this.t("fw_ok_saved") }; f["plname"] = f["plmost"] = ""; return true; } return tell(why);
  }
}
