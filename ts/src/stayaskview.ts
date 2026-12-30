/** What guests of a hotel or a home wait for from the house (LynkBooking section 8; blueprint 64.12.12), on the day page of BookView: something is wrong in a room, and ten rooms or more at one
 *  price. The house sees which room and until when; who asks is a name only where it needs one. Nothing is sent before the whole price was shown. Words bo_sr_ (web/office); what is wrong and
 *  what a group is for are the guests' own words bc_st_ (web/bookcust), named here so that the page carries them. */
import { bkDay } from "./booklive.js";
import type { BookView } from "./bookview.js";
import { skPrice } from "./stayask.js";
import type { SkGroup, SkPick, SkPrice } from "./stayask.js";
import { STAYS } from "./stays.generated.js";

const SKA_WRONG = { not_clean: "bc_st_i_not_clean", broken: "bc_st_i_broken", loud: "bc_st_i_loud", not_as_shown: "bc_st_i_not_as_shown", unsafe: "bc_st_i_unsafe" } as const;
const SKA_KIND = { wedding: "bc_st_gk_wedding", meeting: "bc_st_gk_meeting", sport: "bc_st_gk_sport", school: "bc_st_gk_school", tour: "bc_st_gk_tour", other: "bc_st_gk_other" } as const;
const skaEsc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export class StayAskView {
  private seen: { id: string; each: number; rooms: SkPick[]; p: SkPrice } | null = null;
  constructor(private v: BookView) {}
  private t = (k: string, x?: Record<string, string | number>): string => this.v.t(k, x);
  /** Nothing when nobody waits. */
  html(): string {
    const v = this.v, X = v.more, wrongs = X.wrongs.filter((w) => w.state !== "fixed"), groups = X.groups.filter((g) => ["asked", "offered", "first"].includes(g.state) && g.date >= v.day0); if (!wrongs.length && !groups.length) return "";
    return v.section(this.t("bo_sr_title"), `<ul class="rows">${wrongs.map((w) => { const kind = SKA_WRONG[w.kind as keyof typeof SKA_WRONG]; return `<li><span><strong>${skaEsc(kind ? this.t(kind) : "")}</strong><br><span class="note"><span data-names="off">${skaEsc(w.rooms.join(", "))}</span> · ${skaEsc(w.go ? this.t("bo_sr_go") : this.t("bo_sr_until", { time: v.when(w.t + STAYS.wrong.answer_s) }))}</span>${w.word ? `<br><span class="note" data-names="off">${skaEsc(w.word)}</span>` : ""}</span></li>${w.state === "sent" ? `<li class="acl-form">${v.field(`srw_${w.order}`, "pt_reply", this.t("bo_sr_eg_word"))}<span class="acl-acts">${v.btn(`srword:${w.order}`, "of_send_open", "primary")}</span></li>` : ""}`; }).join("")}${groups.map((g) => this.group(g)).join("")}</ul>`);
  }
  private group(g: SkGroup): string {
    const v = this.v, B = v.booking, cur = g.currency || B.service(g.free[0]?.service ?? "")?.currency || "", m = (n: number): string => v.money(n, cur), S = this.seen?.id === g.id ? this.seen : null, facts = [`${g.date} – ${bkDay(g.date, g.nights)}`, `${this.t("bc_st_rooms")}: ${v.digits(g.rooms)}`, `${this.t("bc_st_g_people")}: ${v.digits(g.people)}`, this.t(SKA_KIND[g.kind as keyof typeof SKA_KIND] ?? "bc_st_gk_other"), ...(g.meals ? [this.t("bc_st_g_meals")] : []), ...(g.hall ? [this.t("bc_st_g_hall")] : [])].join(" · ");
    const head = `<li><span><strong data-names="off">${skaEsc(g.customer)}</strong><br><span class="note">${skaEsc(facts)}</span>${g.state === "asked" ? "" : `<br><span class="note">${skaEsc(`${this.t("bo_total")}: ${m(g.total)} · ${this.t("bo_paid")}: ${m(g.paid)}`)}</span>`}</span></li>`; if (g.state !== "asked") return head;
    const told = S ? `<p><strong>${skaEsc(S.p.due ? this.t("bo_sr_total", { total: m(S.p.total), first: m(S.p.first), date: S.p.due }) : this.t("bo_sr_total_now", { total: m(S.p.total) }))}</strong></p>` : "";
    return `${head}<li><div class="acl-form">${v.field(`sre_${g.id}`, "bo_sr_each", "80")}${g.free.map((f) => `<label class="of-field" for="bo_srn_${skaEsc(g.id)}_${skaEsc(f.service)}"><span>${skaEsc(this.t("bo_sr_free", { name: B.service(f.service)?.name ?? "", n: v.digits(f.n) }))}</span><input id="bo_srn_${skaEsc(g.id)}_${skaEsc(f.service)}" data-in="of:bo:f:srn_${skaEsc(g.id)}_${skaEsc(f.service)}" autocomplete="off" inputmode="numeric" value="${skaEsc(v.f[`srn_${g.id}_${f.service}`] ?? "")}" placeholder="${skaEsc(this.t("of_grid_eg", { x: "0" }))}"></label>`).join("")}</div>${told}${v.acts(S ? v.btn(`sroffer:${g.id}`, "bo_sr_offer", "primary") : v.btn(`srsee:${g.id}`, "bo_sr_see", "primary"), v.btn(`srno:${g.id}`, "bo_sr_no"))}</li>`;
  }
  act(k: string, x: string[]): boolean {
    if (!k.startsWith("sr")) return false; const v = this.v, X = v.more, id = x[0] ?? "";
    if (k === "srword") { const i = `srw_${id}`; if (v.said(X.answerWrong(id, v.f[i] ?? "", v.who), "acl_ok_kept")) delete v.f[i]; return true; }
    if (k === "srno") { v.said(X.groupNo(id, v.who)); this.seen = null; return true; }
    const g = X.groups.find((y) => y.id === id); if (!g) return true;
    const each = v.minor(v.f[`sre_${id}`] ?? "") ?? 0, typed = g.free.map((f) => ({ service: f.service, n: Number((v.f[`srn_${id}_${f.service}`] ?? "").trim() || 0) })), rooms = typed.filter((r) => r.n > 0), p = typed.some((r) => !Number.isInteger(r.n) || r.n < 0) ? "number" : skPrice(v.booking, X.houses.get(g.place), g, each, rooms);
    if (typeof p === "string") { this.seen = null; v.said({ ok: false, why: p }); return true; } if (rooms.some((r) => r.n > (g.free.find((f) => f.service === r.service)?.n ?? 0))) { v.said({ ok: false, why: "full" }); return true; } const S = this.seen, same = k === "sroffer" && S?.id === id && S.each === each && S.p.total === p.total && JSON.stringify(S.rooms) === JSON.stringify(rooms);
    if (!same) { this.seen = { id, each, rooms, p }; v.note = null; return true; } this.seen = null; v.said(X.groupOffer(id, each, rooms, p.total, v.who)); return true;
  }
}
