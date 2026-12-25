/** Passes and certificates (Continue with LynkOmni, point 39; engine identity/elsewhere_cards.py, rules catalog/sign-in-elsewhere.v1.json "cards"): a ticket, a
 *  membership or a certificate kept on the person's own phone. Drawn only here: the person's page and what they see when someone asks, and the business's
 *  page to give, cancel and check them. Closed for real users until the security review; a page never says a pass is real before the cloud does.
 *  Words live in web/passes (prefix ps_), styles in web/shell/waysin.css (ps-). Clicks carry data-act="ps:...", boxes data-in="ps:...". */
import { ELSEWHERE } from "./elsewhere.generated.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";
import { qrSvg } from "./qr.js";

export type PsKind = "certificate" | "membership" | "ticket";
export const PS_KINDS = Object.keys(ELSEWHERE.cards.kinds).sort() as PsKind[];
const PS_WORDS: Readonly<Record<string, string>> = { certificate: "ps_certificate", membership: "ps_membership", ticket: "ps_ticket", member_of: "ps_f_member_of", level: "ps_f_level", member_since: "ps_f_member_since", event: "ps_f_event", place: "ps_f_place", starts: "ps_f_starts", seat: "ps_f_seat", course: "ps_f_course", issuer: "ps_f_issuer", result: "ps_f_result", awarded: "ps_f_awarded", on: "ps_h_on", off: "ps_h_off", cancelled: "ps_h_cancelled" };
export const psFacts = (k: PsKind): readonly string[] => ELSEWHERE.cards.kinds[k].facts;
export interface PsLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number) => string; /** A day, or a day and a time, the reader's way. */ date: (iso: string) => string; btn: { primary: string; secondary: string } }
export interface PsPass { id: string; kind: PsKind; /** What it is called: the event, the club, the course. */ title: string; facts: Record<string, string>; /** Since when it is on a phone of theirs, one for each phone. */ on: string[]; cancelled: boolean }
/** Someone asks: what they need, and what they only wish for. */
export interface PsAsk { who: string; kind: PsKind; needs: readonly string[]; wants: readonly string[] }

const psBtn = (L: PsLook, act: string, word: string, kind: "primary" | "secondary" = "secondary", extra = ""): string => `<button type="button" class="${L.btn[kind]}" data-act="ps:${L.esc(act)}"${extra}>${L.esc(L.t(word))}</button>`;
const psQr = (L: PsLook, link: string): string => `<div class="ps-qr">${qrSvg(link, L.t("ps_scan"), L.esc)}</div>`;
const psSay = (L: PsLook, m: Notice | null): string => (m ? noticeHtml(L.t, m) : "");
const PS_DATES: readonly string[] = ["starts", "member_since", "awarded"];
const psVal = (L: PsLook, f: string, v: string | undefined): string => (v ? (PS_DATES.includes(f) ? L.date(v) : v) : "");
const psLines = (L: PsLook, facts: Record<string, string>, keys: readonly string[]): string => `<dl class="ps-facts">${keys.map((f) => `<div><dt>${L.esc(L.t(PS_WORDS[f]!))}</dt><dd data-names="off"><bdi>${L.esc(psVal(L, f, facts[f]))}</bdi></dd></div>`).join("")}</dl>`;
const psSampleBox = (L: PsLook, inner: string): string => `<div class="wy-codes"><span class="wy-sample">${L.esc(L.t("ps_sample"))}</span><div class="wy-links">${inner}</div></div>`;

// ---------------------------------------------------------------- the person
/** The person's own page and its state. `offer` is the pass being added, `ask` the question being answered. */
export class PassWallet {
  offer = ""; ask: PsAsk | null = null; more = new Set<string>(); told: Notice | null = null;
  constructor(public passes: PsPass[], public code: string, private readonly sampleAsk: PsAsk) {}
  /** The review panel's way in: the sample ticket is on the phone and someone asks. */
  open(when: string): void { const p = this.passes[0]; if (p && !p.on.length) p.on = [when]; this.more.clear(); this.told = null; this.ask = this.sampleAsk; }
  one(id: string): PsPass | undefined { return this.passes.find((p) => p.id === id); }
  /** The pass that answers the question: on a phone and not cancelled. */
  fits(): PsPass | undefined { return this.passes.find((p) => p.kind === this.ask?.kind && p.on.length > 0 && !p.cancelled); }
  /** What goes to whoever asks: all they need, and of the rest only what the person ticked. */
  tells(): string[] { return this.ask ? psFacts(this.ask.kind).filter((f) => this.ask!.needs.includes(f) || (this.ask!.wants.includes(f) && this.more.has(f))) : []; }
  /** Null when the click was not this page's; else the event the cloud wrote, or "" for none. */
  act(k: string, t: PsLook["t"], when: string, online: boolean): string | null {
    const [what = "", id = "", n = "0"] = k.split(":"), p = this.one(id); this.told = null;
    if (what === "pick") { if (this.more.has(id)) this.more.delete(id); else this.more.add(id); return ""; }
    if (what === "no") { this.ask = null; return ""; }
    if (what === "shut") { this.offer = ""; return ""; }
    if (!["add", "added", "off", "asked", "yes"].includes(what)) return null;
    if (!online) { this.told = { level: "error", text: t("offline"), how: t("fd_go_online") }; return ""; }
    if (what === "asked") { this.offer = ""; this.more.clear(); this.ask = this.sampleAsk; return ""; }
    if (what === "yes") { const q = this.ask; if (!q || !this.fits()) return ""; this.ask = null; this.told = { level: "success", text: t("ps_shown", { name: q.who }) }; return "pass.shown"; }
    if (!p || p.cancelled) return "";
    if (what === "add") { this.offer = p.id; return ""; }
    if (what === "added") { this.offer = ""; p.on = [...p.on, when]; this.told = { level: "success", text: t("ps_added") }; return "pass.added"; }
    p.on = p.on.filter((_, i) => i !== Number(n)); this.told = { level: "success", text: t("ps_taken") }; return "pass.taken_off";
  }
}
export function passWalletHtml(w: PassWallet, L: PsLook): string {
  const { t, esc } = L, max = ELSEWHERE.cards.wallets;
  const add = (p: PsPass): string => w.offer !== p.id ? "" : `<div class="ps-add"><p>${esc(t("ps_scan"))}</p>${psQr(L, `https://account.lynkomni.com/passes?add=${p.id}`)}<p class="wy-code" dir="ltr">${esc(w.code)}</p><p class="wy-sub">${esc(t("ps_once", { n: L.num(ELSEWHERE.cards.offer_s / 60) }))}</p>${psSampleBox(L, psBtn(L, `added:${p.id}`, "ps_s_added", "primary", " data-wait"))}<div class="wy-links">${psBtn(L, "shut", "ps_not_now")}</div></div>`;
  const card = (p: PsPass): string => `<li class="wy-card ps-pass${p.cancelled ? " ps-over" : ""}"><p class="ps-kind">${esc(t(PS_WORDS[p.kind]!))}</p><h2 data-names="off"><bdi>${esc(p.title)}</bdi></h2>${psLines(L, p.facts, psFacts(p.kind).slice(1))}
    ${p.cancelled ? `<p><strong>${esc(t("ps_ended"))}</strong></p>` : `${p.on.map((d, i) => `<div class="ps-row"><span>${esc(t("ps_on", { when: d }))}</span>${psBtn(L, `off:${p.id}:${i}`, "ps_take_off")}</div>`).join("")}${add(p)}${w.offer === p.id || p.on.length >= max ? "" : `<div class="wy-links">${psBtn(L, `add:${p.id}`, "ps_add", p.on.length ? "secondary" : "primary")}</div>`}`}</li>`;
  return `<div class="wy"><p class="wy-note">${esc(t("ps_intro"))}</p>${psSay(L, w.told)}${w.passes.some((p) => p.on.length) ? psSampleBox(L, psBtn(L, "asked", "ps_s_asks")) : ""}${w.passes.length ? `<ul class="ps-grid">${w.passes.map(card).join("")}</ul>` : `<p class="wy-note">${esc(t("ps_empty"))}</p>`}</div>`;
}
/** Before anything is told: who asks, each fact with its own value, and No as easy as Yes. What is only wished for starts off. */
export function passAskHtml(w: PassWallet, L: PsLook): string {
  const { t, esc } = L, q = w.ask; if (!q) return ""; const p = w.fits(), what = (f: string): string => `<span class="wy-main"><span class="wy-nm">${esc(t(PS_WORDS[f]!))}</span><span class="wy-sub" data-names="off"><bdi>${esc(psVal(L, f, p?.facts[f]))}</bdi></span></span>`;
  const body = p ? `<h2>${esc(t("ps_sees", { name: q.who }))}</h2><ul class="wy-rows">${q.needs.map((f) => `<li>${what(f)}</li>`).join("")}${q.wants.map((f) => `<li><label class="wy-check wy-el"><input type="checkbox" data-act="ps:pick:${esc(f)}"${w.more.has(f) ? " checked" : ""}>${what(f)}</label><span class="wy-sub">${esc(t("ps_optional"))}</span></li>`).join("")}</ul><p class="wy-note">${esc(t("ps_never"))}</p>` : psSay(L, { level: "warning", text: t("ps_missing") });
  return `<div class="wy-auth-wrap"><div class="wy wy-auth"><h1 data-names="off">${esc(t("ps_asks", { name: q.who }))}</h1><p class="wy-note">${esc(t(PS_WORDS[q.kind]!))}${p ? ` · <span data-names="off">${esc(p.title)}</span>` : ""}</p>${body}<div class="wy-btns">${psBtn(L, "no", "ps_not_now")}${p ? psBtn(L, "yes", "ps_do_show", "primary", " data-wait") : ""}</div></div></div>`;
}

// ---------------------------------------------------------------- the business
export interface PsOut { ref: string; kind: PsKind; title: string; phones: number }
export interface PsChange { what: "on" | "off" | "cancelled"; name: string; thing: string; when: string }
export class PassDesk {
  gives = new Set<PsKind>(); open = ""; why = ""; told: Notice | null = null; changes: PsChange[] = [];
  /** A check at the door: chosen, then waiting for the customer, then what the cloud said. */
  kind: PsKind = "ticket"; need = new Set<string>(["event", "seat"]); step: "choose" | "wait" | "real" | "no" = "choose"; got: Record<string, string> = {};
  constructor(public out: PsOut[], private readonly sample: Readonly<Record<PsKind, Record<string, string>>>, gives: readonly PsKind[] = []) { gives.forEach((k) => this.gives.add(k)); }
  act(k: string, t: PsLook["t"], me: { name: string; leads: boolean }, when: string, online: boolean): string | null {
    const [what = "", id = ""] = k.split(":"), log = (w: PsChange["what"], thing: string): void => { this.changes = [{ what: w, name: me.name, thing, when }, ...this.changes]; }; this.told = null;
    if (what === "open") { this.open = this.open === id ? "" : id; this.why = ""; return ""; }
    if (what === "need") { if (this.need.has(id)) this.need.delete(id); else this.need.add(id); return ""; }
    if (what === "again") { this.step = "choose"; this.got = {}; return ""; }
    if (!["give", "cancel", "ask", "real", "no"].includes(what)) return null;
    if (!online) { this.told = { level: "error", text: t("offline"), how: t("fd_go_online") }; return ""; }
    if (what === "ask") { if (this.need.size) { this.step = "wait"; return "pass.asked"; } this.told = { level: "error", text: t("ps_b_one"), how: t("ps_b_need") }; return ""; }
    if (what === "real" || what === "no") { if (this.step !== "wait") return ""; this.step = what; this.got = what === "real" ? Object.fromEntries(psFacts(this.kind).filter((f) => this.need.has(f)).map((f) => [f, this.sample[this.kind][f]!])) : {}; return "pass.checked"; }
    if (!me.leads) return "";
    if (what === "give") { const g = id as PsKind, on = !this.gives.has(g); if (on) this.gives.add(g); else this.gives.delete(g); log(on ? "on" : "off", t(PS_WORDS[g]!)); return on ? "pass.kind_on" : "pass.kind_off"; }
    const x = this.out.find((o) => o.ref === id); if (!x) return "";
    if (!this.why.trim()) { this.told = { level: "error", text: t("ps_b_need_why"), fix: { label: t("ps_b_reason"), focus: "psWhy" } }; return ""; }
    this.out = this.out.filter((o) => o !== x); this.open = ""; this.why = ""; log("cancelled", x.title); this.told = { level: "success", text: t("ps_b_cancelled") }; return "pass.cancelled";
  }
  /** True when the page is drawn again. */
  input(k: string, v: string): boolean { if (k === "why") { this.why = v; return false; } if (k === "kind") { this.kind = v as PsKind; this.need = new Set(psFacts(this.kind).slice(0, 1)); return true; } return false; }
}
export function passDeskHtml(d: PassDesk, L: PsLook, leads: boolean): string {
  const { t, esc } = L, dis = leads ? "" : " disabled", sec = (id: string, item: string, word: string, body: string): string => `<section class="wy-card" data-item="${item}" aria-labelledby="${id}"><h3 id="${id}">${esc(t(word))}</h3>${body}</section>`;
  const give = sec("psGive", "give", "ps_b_give", `${PS_KINDS.map((k) => `<label class="wy-check"><input type="checkbox" data-act="ps:give:${k}"${d.gives.has(k) ? " checked" : ""}${dis}><span>${esc(t(PS_WORDS[k]!))}</span></label>`).join("")}<p class="wy-sub">${esc(t("ps_b_off"))}</p>`);
  const row = (o: PsOut): string => `<li><span class="wy-main"><span class="wy-nm" data-names="off">${esc(o.title)}</span><span class="wy-sub">${esc(t(PS_WORDS[o.kind]!))} · ${esc(t("ps_b_phones", { n: L.num(o.phones) }))}</span></span>${leads ? psBtn(L, `open:${o.ref}`, "ps_b_cancel", "secondary", ` aria-expanded="${d.open === o.ref}"`) : ""}${d.open === o.ref && leads ? `<div class="wy-field ps-why"><label for="psWhy">${esc(t("ps_b_reason"))}</label><input class="text" id="psWhy" data-in="ps:why" maxlength="200" autocomplete="off" placeholder="${esc(t("ps_b_hint"))}" value="${esc(d.why)}"><div class="wy-links">${psBtn(L, `cancel:${o.ref}`, "ps_b_cancel", "primary", " data-wait")}</div></div>` : ""}</li>`;
  const out = sec("psOut", "out", "ps_b_out", `${d.out.length ? `<ul class="wy-rows">${d.out.map(row).join("")}</ul>` : `<p class="wy-note">${esc(t("ps_none"))}</p>`}<p class="wy-sub">${esc(t("ps_b_who"))}</p>`);
  const choose = `<div class="wy-field"><label for="psKind">${esc(t("ps_b_kind"))}</label><select id="psKind" data-in="ps:kind">${PS_KINDS.map((k) => `<option value="${k}"${k === d.kind ? " selected" : ""}>${esc(t(PS_WORDS[k]!))}</option>`).join("")}</select></div><fieldset class="ps-set"><legend>${esc(t("ps_b_need"))}</legend>${psFacts(d.kind).map((f) => `<label class="wy-check"><input type="checkbox" data-act="ps:need:${f}"${d.need.has(f) ? " checked" : ""}><span>${esc(t(PS_WORDS[f]!))}</span></label>`).join("")}</fieldset><div class="wy-links">${psBtn(L, "ask", "ps_b_ask", "primary", " data-wait")}</div>`;
  const wait = `<p>${esc(t("ps_b_hold"))}</p>${psQr(L, "https://account.lynkomni.com/passes/show?ask=sample")}<p role="status">${esc(t("ps_b_wait"))}</p>${psSampleBox(L, psBtn(L, "real", "ps_s_shows") + psBtn(L, "no", "ps_s_bad"))}<div class="wy-links">${psBtn(L, "again", "ps_not_now")}</div>`;
  const said = `${psSay(L, d.step === "real" ? { level: "success", text: t("ps_b_real") } : { level: "error", text: t("ps_b_no"), how: t("ps_b_no_why") })}${d.step === "real" ? psLines(L, d.got, Object.keys(d.got)) : ""}<div class="wy-links">${psBtn(L, "again", "ps_b_again", "primary")}</div>`;
  const past = sec("psPast", "history", "ps_h_title", d.changes.length ? `<ul class="wy-rows">${d.changes.map((c) => `<li><span class="wy-main"><span data-names="off">${esc(t(PS_WORDS[c.what]!, { name: c.name, what: c.thing }))}</span><span class="wy-sub">${esc(c.when)}</span></span></li>`).join("")}</ul>` : `<p class="wy-note">${esc(t("ps_none"))}</p>`);
  return `<div class="wy"><h2>${esc(t("ps_b_title"))}</h2><p class="wy-note">${esc(t("ps_b_intro"))}</p>${leads ? "" : `<p class="wy-note"><strong>${esc(t("ps_b_lead"))}</strong></p>`}${psSay(L, d.told)}<div class="ps-two">${sec("psCheck", "check", "ps_b_check", d.step === "choose" ? choose : d.step === "wait" ? wait : said)}<div class="ps-col">${give}${out}${past}</div></div></div>`;
}
/** Made up, as everything in an emulator. */
const PS_SAMPLE: Record<PsKind, Record<string, string>> = { ticket: { event: "Lake Concert", place: "Lake Hall", starts: "2027-02-01 19:00", seat: "C14" }, membership: { member_of: "Book Club", level: "Gold", member_since: "2025-03-04" }, certificate: { course: "Food Safety", issuer: "Safe Kitchen", result: "92 / 100", awarded: "2026-12-01" } };
export const psWallet = (): PassWallet => new PassWallet([{ id: "tk1", kind: "ticket", title: "Lake Concert", facts: PS_SAMPLE.ticket, on: [], cancelled: false }, { id: "mb1", kind: "membership", title: "Book Club", facts: PS_SAMPLE.membership, on: [], cancelled: false }, { id: "ct1", kind: "certificate", title: "Food Safety", facts: PS_SAMPLE.certificate, on: [], cancelled: false }, { id: "tk0", kind: "ticket", title: "Garden Party", facts: { event: "Garden Party", place: "Lake Hall", starts: "2027-01-09 15:00", seat: "A02" }, on: [], cancelled: true }], "482 615", { who: "Lake Hall", kind: "ticket", needs: ["event", "seat"], wants: ["starts"] });
export const psDesk = (): PassDesk => new PassDesk([{ ref: "tk1", kind: "ticket", title: "Lake Concert C14", phones: 1 }, { ref: "tk2", kind: "ticket", title: "Lake Concert C15", phones: 2 }, { ref: "mb1", kind: "membership", title: "Book Club 0042", phones: 1 }], PS_SAMPLE, ["ticket", "membership"]);
