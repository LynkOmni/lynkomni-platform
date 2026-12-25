/** Suggested connections on screen (owner, locked 2026-12-16; catalog/suggest.v1.json, master blueprint section 113).
 *  The only part that draws a suggestion: the quiet card, the "What else works with this?" panel, the "Works well with" step on a
 *  service's first open, the line a basic phone or Lite shows, and the owner's control centre. Every decision comes from the rules in
 *  ts/src/suggest.ts (the port of core/suggest.py); nothing here invents a figure: the gain is the count of the person's own work the
 *  host passes in. A card never takes focus, No is as large as Yes, and there is no countdown, pre-ticked box or guilt wording.
 *  Words: cx_ in web/suggest. Styles: web/shell/suggest.css. */
import { SUGGEST } from "./suggest.generated.js";
import { sgAdvise, sgCandidates, sgChoose, sgLinksFor, sgPick } from "./suggest.js";
import type { SgCard, SgChoice, SgCtx, SgState } from "./suggest.js";

export type SgT = (k: string, v?: Record<string, string | number>) => string;
export interface SgLook {
  t: SgT;
  /** The Lynk name of a product family (from the catalog); never translated. */
  name: (family: string) => string;
  /** "Already in your plan" or the real price line from billing, or nothing. */
  price?: (family: string) => string | null;
  icon?: (id: string) => string;
  lite?: boolean;
  online: boolean;
  /** "Sample" when the figures are sample data (an emulator), never on a real account. */
  sample?: boolean;
}
export interface SgSeen { to: string; from: string; choice: SgChoice | "shown" | "sent"; at: number }

/** The words picked by state at run time, written out so every page that carries this part carries them (no raw word names). */
export const CX_STATE_WORDS = ["cx_adv_yes", "cx_adv_not_yet", "cx_adv_on", "cx_c_try", "cx_c_not_now", "cx_c_never", "cx_c_remind_later", "cx_c_sent", "cx_preview_note", "cx_practice_note", "cx_offline", "cx_sent", "cx_tried"] as const;
const sgEsc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** One person's (or one business's) suggestions: their choices, what was shown and the owner's switches. The cloud keeps this on the
 *  account; a device holds only this copy. */
export class SuggestHost {
  state: SgState = {};
  seen: SgSeen[] = [];
  shownToday = 0;
  shownWeek = 0;
  personOff = false;
  managersSee = true;
  review = false;
  offServices = new Set<string>();
  on = new Set<string>();
  /** The open card per place, with what the person opened on it (Why, Preview, LynkAssist). */
  open: Record<string, { card: SgCard; why: boolean; preview: boolean; ask: boolean; note: string }> = {};
  firstDone = new Set<string>();
  constructor(public today: number, on: readonly string[] = [], public kind: string | null = null) { on.forEach((f) => this.on.add(f)); }

  ctx(moment: string, role: string, extra: Partial<SgCtx> = {}): SgCtx {
    const off_roles = this.managersSee ? [] : ["manager"];
    return { moment, role, shown_today: this.shownToday, shown_week: this.shownWeek, today: this.today, person_off: this.personOff, off_roles, kind: this.kind, ...extra };
  }
  /** The one card for this place and moment, kept until the person answers it, or null. Counting it as shown happens once. */
  card(place: string, service: string, moment: string, role: string, counts: Record<string, number>, inPlan: readonly string[] = [], extra: Partial<SgCtx> = {}): SgCard | null {
    const had = this.open[place];
    if (had && had.card.from === service) return had.card;
    const st: SgState = { ...this.state, off_services: [...this.offServices] };
    const { card } = sgPick(service, this.ctx(moment, role, extra), [...this.on], counts, inPlan, st);
    if (!card) return null;
    this.open[place] = { card, why: false, preview: false, ask: false, note: "" };
    if (moment !== "asked") { this.shownToday += 1; this.shownWeek += 1; }
    this.seen.unshift({ to: card.to, from: service, choice: "shown", at: this.today });
    return card;
  }
  /** Staff do not see cards; they may send one to the owner in one tap. */
  sendToOwner(from: string, to: string): void { this.seen.unshift({ to, from, choice: "sent", at: this.today }); }
  /** sg:<choice>:<place> from a card, sg:first:<family> and the owner's switches. True when the action was the card's. */
  act(a: string, online: boolean): boolean {
    if (!a.startsWith("sg:")) return false;
    const [, k = "", v = "", w = ""] = a.split(":");
    if (k === "show") { this.personOff = !this.personOff; return true; }
    if (k === "managers") { this.managersSee = !this.managersSee; return true; }
    if (k === "review") { this.review = !this.review; return true; }
    if (k === "svc") { if (this.offServices.has(v)) this.offServices.delete(v); else this.offServices.add(v); return true; }
    if (k === "first") { if (online) this.on.add(w); this.firstDone.add(v); return true; }
    if (k === "firstdone") { this.firstDone.add(v); return true; }
    const o = this.open[v];
    if (!o) return true;
    if (k === "why") { o.why = !o.why; return true; }
    if (k === "ask") { o.ask = !o.ask; return true; }
    if (k === "preview" || k === "practice") { o.note = online ? (k === "preview" ? "cx_preview_note" : "cx_practice_note") : "cx_offline"; o.preview = online; return true; }
    if (k === "send") { this.sendToOwner(o.card.from, o.card.to); o.note = "cx_sent"; return true; }
    if (k === "try") {
      if (!online) { o.note = "cx_offline"; return true; }
      this.state = sgChoose(this.state, o.card.to, "try", this.today);
      this.on.add(o.card.to);
      this.seen.unshift({ to: o.card.to, from: o.card.from, choice: "try", at: this.today });
      o.note = "cx_tried"; return true;
    }
    if (k === "not_now" || k === "never" || k === "remind_later") {
      this.state = sgChoose(this.state, o.card.to, k as SgChoice, this.today, k === "remind_later" ? 7 : null);
      this.seen.unshift({ to: o.card.to, from: o.card.from, choice: k as SgChoice, at: this.today });
      delete this.open[v]; return true;
    }
    if (k === "close") { delete this.open[v]; return true; }
    return true;
  }
}

const btn = (cls: string, act: string, label: string): string => `<button type="button" class="sg-b ${cls}" data-act="${sgEsc(act)}">${sgEsc(label)}</button>`;

/** The quiet card: what the other service adds, the gain in the person's own numbers, in-plan or the real price, and the choices.
 *  Every button is the same size; "Try it" is only coloured. Staff get only "Send to the owner". */
export function sgCardHtml(host: SuggestHost, place: string, look: SgLook, counts: Record<string, number>, staff = false): string {
  const o = host.open[place];
  if (!o) return "";
  const { card } = o, t = look.t, other = look.name(card.to), lite = !!look.lite;
  const price = card.in_plan ? t("cx_in_plan") : look.price?.(card.to) ?? "";
  const chips = lite ? "" : `${card.in_plan ? `<span class="sg-chip">${sgEsc(t("cx_in_plan"))}</span>` : price ? `<span class="sg-chip">${sgEsc(price)}</span>` : ""}${card.journey ? `<span class="sg-chip">${sgEsc(t("cx_journey"))}</span>` : ""}${look.sample ? `<span class="sg-chip">${sgEsc(t("cx_sample"))}</span>` : ""}`;
  const advice = sgAdvise(card.from, card.to, [...host.on], counts);
  const said = o.note ? `<p class="sg-note" role="status">${sgEsc(t(o.note, { service: other }))}</p>` : "";
  const why = o.why ? `<p class="sg-why">${sgEsc(t("cx_why_text", { n: card.value, service: other }))}</p>` : "";
  const ask = o.ask ? `<p class="sg-ask">${sgEsc(t(`cx_adv_${advice}`, { service: other, n: card.value }))}</p>` : "";
  const tried = host.on.has(card.to);
  const actions = staff ? btn("primary", `sg:send:${place}`, t("cx_send"))
    : tried ? btn("secondary", `sg:close:${place}`, t("cx_done"))
    : [btn("primary", `sg:try:${place}`, t("cx_try")), btn("secondary", `sg:preview:${place}`, t("cx_preview")), btn("secondary", `sg:practice:${place}`, t("cx_practice")),
       btn("secondary", `sg:not_now:${place}`, t("cx_not_now")), btn("secondary", `sg:remind_later:${place}`, t("cx_remind")), btn("secondary", `sg:never:${place}`, t("cx_never"))].join("");
  const more = staff ? "" : `<div class="sg-more">${btn("link", `sg:why:${place}`, t("cx_why"))}${btn("link", `sg:ask:${place}`, t("cx_ask"))}</div>`;
  const gain = card.value > 0 ? `<p class="sg-gain">${sgEsc(t("cx_gain", { n: card.value, service: other }))}</p>` : "";
  return `<section class="sg-card${lite ? " sg-lite" : ""}" aria-label="${sgEsc(t("cx_title"))}" data-sg="${sgEsc(card.to)}"><p class="sg-head">${!lite && look.icon ? `<span class="sg-ic" aria-hidden="true">${look.icon("ui-grid")}</span>` : ""}<span>${sgEsc(t("cx_head", { service: other }))}</span></p>
    ${gain}${chips ? `<p class="sg-chips">${chips}</p>` : ""}${why}${ask}${said}<div class="sg-row">${actions}</div>${more}</section>`;
}

/** The one short line a basic phone or a text-only screen shows after a finished task. */
export function sgLine(card: SgCard, look: SgLook): string {
  return look.t("cx_gain", { n: card.value, service: look.name(card.to) });
}

/** "What else works with this?": every product the service connects to, joined or not, with LynkAssist's honest answer. */
export function sgPanelHtml(host: SuggestHost, service: string, look: SgLook, counts: Record<string, number>): string {
  const t = look.t, others = [...new Set(sgLinksFor(service).map((l) => l.other))];
  if (!others.length) return "";
  const rows = others.map((o) => {
    const adv = sgAdvise(service, o, [...host.on], counts);
    const state = host.on.has(o) ? t("cx_on") : t("cx_off_link");
    return `<li><span class="sg-name">${sgEsc(look.name(o))}</span><span class="sg-state">${sgEsc(state)}</span><span class="sg-adv">${sgEsc(t(`cx_adv_${adv}`, { service: look.name(o), n: Math.max(0, ...sgLinksFor(service).filter((l) => l.other === o).map((l) => counts[l.id] ?? 0)) }))}</span></li>`;
  }).join("");
  return `<section class="sg-panel" aria-label="${sgEsc(t("cx_panel"))}"><h2>${sgEsc(t("cx_panel"))}</h2><ul class="sg-list">${rows}</ul></section>`;
}

/** "Works well with" on a service's first open: asked once, nothing ticked beforehand, never asked again. */
export function sgFirstHtml(host: SuggestHost, service: string, look: SgLook, counts: Record<string, number>): string {
  if (host.firstDone.has(service) || host.personOff || host.offServices.has(service)) return "";
  const t = look.t, others = sgCandidates(service, [...host.on], counts, [], "first_open", host.kind).map((c) => c.to).filter((o) => !(host.state.never ?? []).includes(o)).slice(0, 4);
  if (!others.length) return "";
  return `<section class="sg-card sg-first" aria-label="${sgEsc(t("cx_first"))}"><p class="sg-head"><span>${sgEsc(t("cx_first"))}</span></p><p class="sg-gain">${sgEsc(t("cx_first_note"))}</p>
    <div class="sg-row">${others.map((o) => btn("secondary", `sg:first:${service}:${o}`, look.name(o))).join("")}${btn("secondary", `sg:firstdone:${service}`, t("cx_not_now"))}</div></section>`;
}

/** The owner's control centre: the switches (all suggestions, managers, each service, the year in review) and what was suggested,
 *  with each person's choice. Totals for staff reports hide groups under report_min_group; this page shows one business's own list. */
export function sgCentreHtml(host: SuggestHost, services: readonly string[], look: SgLook): string {
  const t = look.t;
  const sw = (on: boolean, act: string, label: string, item = ""): string => `<li${item ? ` data-item="${item}"` : ""}><span>${sgEsc(label)}</span><button type="button" class="sg-switch${on ? " on" : ""}" role="switch" aria-checked="${on}" aria-label="${sgEsc(label)}" data-act="${sgEsc(act)}">${sgEsc(t(on ? "cx_yes" : "cx_no"))}</button></li>`;
  const hist = host.seen.filter((s) => s.choice !== "shown").map((s) => `<li>${sgEsc(t("cx_choice", { service: look.name(s.to), choice: t(`cx_c_${s.choice}`) }))}</li>`).join("");
  return `<p class="note">${sgEsc(t("cx_quiet", { day: SUGGEST.caps.per_day, week: SUGGEST.caps.per_week }))}</p>
    <ul class="sg-switches">${sw(!host.personOff, "sg:show", t("cx_show"), "show")}${sw(host.managersSee, "sg:managers", t("cx_managers"), "managers")}${sw(host.review, "sg:review", t("cx_review"), "review")}</ul>
    <p class="note">${sgEsc(t("cx_review_note"))}</p>
    <h2>${sgEsc(t("cx_by_service"))}</h2><ul class="sg-switches" data-item="services">${services.map((f) => sw(!host.offServices.has(f), `sg:svc:${f}`, look.name(f))).join("")}</ul>
    <h2>${sgEsc(t("cx_history"))}</h2><div data-item="history">${hist ? `<ul class="sg-list">${hist}</ul>` : `<p class="note">${sgEsc(t("cx_none"))}</p>`}</div>`;
}
