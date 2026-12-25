/** The review desk for Continue with LynkOmni (build sections 11 and 12; identity/elsewhere_more.py desk, look, reported and pause are the reference), a part of
 *  LynkOmni's Control Center, drawn only here: the apps that wait for a look with exactly what they registered, the ones people reported, and the stop
 *  button. An app that asks for the email address takes two people; a no is written with its reason and someone else looks next; whoever stopped an app
 *  never lifts it. Nobody who signed in or reported is ever shown. Words si_ and cp_ (the page's own pack). Acts are sid:<what>:<app>. */
import { CONTROL } from "./control.generated.js";
import { ELSEWHERE } from "./elsewhere.generated.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";

export type SiBlock = "name" | "address" | "owner";
export interface SiApp { id: string; name: string; company: string; addresses: string[]; purpose: string; needs: string[]; wants: string[]; blocks: SiBlock[]; /** Who said what about exactly these settings. */ looks: { by: string; yes: boolean; note: string }[]; reports: number; stopped: { by: string; why: string } | null }
export interface SiLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; person: (id: string) => string }
export interface SiView { open: string; why: string; msg: Notice | null }
export const newSiView = (): SiView => ({ open: "", why: "", msg: null });
const SI_FACT: Readonly<Record<string, string>> = { name: "si_f_name", username: "si_f_username", picture: "si_f_picture", country: "cc_s_country", email: "si_f_email", language: "cc_s_language", adult: "si_f_adult", identity_checked: "si_f_checked", adult_checked: "si_f_checked", real_person: "si_f_checked" };
const SI_BLOCK: Readonly<Record<SiBlock, string>> = { name: "si_b_name", address: "si_b_address", owner: "si_b_owner" };
export const siMay = (role: string): boolean => (CONTROL.parts.apps as readonly string[]).includes(role);

export class SignInDesk {
  constructor(public apps: SiApp[]) {}
  need(a: SiApp): number { return a.needs.includes("email") || a.wants.includes("email") ? 2 : 1; }
  looked(a: SiApp): boolean { return a.looks.length >= this.need(a) && a.looks.every((x) => x.yes); }
  /** Waits for a look: not enough yeses on exactly these settings, and no no among them. */
  waiting(): SiApp[] { return this.apps.filter((a) => !a.stopped && !this.looked(a) && a.looks.every((x) => x.yes)); }
  /** The most reports first; urgent from three. Nothing stops by itself. */
  reported(): SiApp[] { return this.apps.filter((a) => a.reports > 0 && !a.stopped).sort((x, y) => y.reports - x.reports); }
  urgent(a: SiApp): boolean { return a.reports >= ELSEWHERE.limits.report_people; }
  /** "" when it is kept, else why not. */
  look(me: string, id: string, yes: boolean, note: string): "" | "gone" | "mine" | "why" | SiBlock {
    const a = this.waiting().find((x) => x.id === id); if (!a) return "gone";
    if (a.looks.some((x) => x.by === me)) return "mine";
    if (!yes && !note.trim()) return "why";
    if (yes && a.blocks.length) return a.blocks[0]!;
    a.looks.push({ by: me, yes, note: note.trim() }); return "";
  }
  stop(me: string, id: string, on: boolean, why: string): "" | "gone" | "mine" | "why" {
    const a = this.apps.find((x) => x.id === id); if (!a || on === !!a.stopped) return "gone";
    if (!why.trim()) return "why"; if (!on && a.stopped!.by === me) return "mine";
    a.stopped = on ? { by: me, why: why.trim() } : null; if (!on) a.reports = 0; return "";
  }
}

export function signInDeskHtml(D: SignInDesk, L: SiLook, st: SiView, me: string): string {
  const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.lang).format(n), btn = (act: string, word: string, cls = "btn ghost"): string => `<button type="button" class="${cls}" data-act="sid:${esc(act)}">${esc(t(word))}</button>`;
  const facts = (xs: string[]): string => [...new Set(xs.map((f) => t(SI_FACT[f]!)))].join(" · "), head = (a: SiApp): string => `<h3 data-names="off">${esc(a.name)}</h3><p class="cc-meta"><span data-names="off">${esc(t("si_by", { name: a.company }))}</span></p>`;
  const why = (a: SiApp): string => `<label class="field" for="si_why"><span>${esc(t("crv_reason"))}</span><input id="si_why" data-in="sid:why" data-app="${esc(a.id)}" value="${esc(st.why)}" placeholder="${esc(t("si_hint"))}" autocomplete="off"></label>`;
  const line = (w: string, v: string): string => v ? `<li class="si-line"><span>${esc(t(w))}</span><strong data-names="off">${v}</strong></li>` : "";
  const open = (a: SiApp): string => {
    const mine = a.looks.some((x) => x.by === me), two = D.need(a) > 1;
    return `<ul class="cc-rows">${line("si_why_asks", esc(a.purpose))}${line("si_addr", a.addresses.map((u) => `<bdi dir="ltr">${esc(u)}</bdi>`).join("<br>"))}${line("si_needs", esc(facts(a.needs)))}${line("si_wants", esc(facts(a.wants)))}</ul>
    ${a.blocks.map((b) => noticeHtml(t, { level: "warning", text: t(SI_BLOCK[b]), how: t("si_b_how") })).join("")}${two ? `<p class="cc-small">${esc(t("si_two"))} ${esc(t("si_looks", { n: num(a.looks.length), of: num(D.need(a)) }))}</p>` : ""}
    ${mine ? `<p>${esc(t("si_mine"))}</p>` : `<div class="cc-form">${why(a)}</div><div class="cc-acts">${a.blocks.length ? "" : btn(`yes:${a.id}`, "si_yes", "btn")}${btn(`no:${a.id}`, "si_no")}</div>`}`;
  };
  const wait = D.waiting(), rep = D.reported(), off = D.apps.filter((a) => a.stopped), none = `<p class="cc-empty">${esc(t("cc_none"))}</p>`;
  const card = (a: SiApp, part: string, body: string, more = ""): string => { const k = `${part}/${a.id}`; return `<section class="cc-block">${head(a)}${more}${st.open === k ? body : `<div class="cc-acts">${btn(`open:${k}`, "si_open")}</div>`}</section>`; };
  return `${st.msg ? `<div class="cc-msg">${noticeHtml(t, st.msg)}</div>` : ""}
    <h2>${esc(t("si_wait"))}</h2>${wait.length ? `<div class="cc-list-gap">${wait.map((a) => card(a, "wait", open(a))).join("")}</div>` : none}
    <h2>${esc(t("si_reports"))}</h2>${rep.length ? `<div class="cc-list-gap">${rep.map((a) => card(a, "rep", `<div class="cc-form">${why(a)}</div><div class="cc-acts">${btn(`stop:${a.id}`, "si_stop", "btn")}</div>`, `<p class="cc-meta"><strong>${esc(t("si_reported", { n: num(a.reports) }))}</strong>${D.urgent(a) ? `<span class="cc-chip">${esc(t("cp_look"))}</span>` : ""}</p>`)).join("")}</div>` : none}
    ${off.length ? `<h2>${esc(t("si_off"))}</h2><div class="cc-list-gap">${off.map((a) => card(a, "off", a.stopped!.by === me ? `<p>${esc(t("aq_other"))}</p>` : `<div class="cc-form">${why(a)}</div><div class="cc-acts">${btn(`start:${a.id}`, "si_start", "btn")}</div>`, `<p class="cc-meta"><span>${esc(t("si_stopped", { name: L.person(a.stopped!.by) }))}</span></p><p>${esc(a.stopped!.why)}</p>`)).join("")}</div>` : ""}
    <p class="cc-small">${esc(t("si_rule"))}</p>`;
}
export const signInDeskInput = (st: SiView, k: string, v: string): boolean => k === "sid:why" && ((st.why = v), true);
export function signInDeskAct(D: SignInDesk, st: SiView, t: SiLook["t"], me: string, online: boolean, act: string, done: (type: string, app: string) => void): boolean {
  const [a, w = "", id = ""] = act.split(":"); if (a !== "sid") return false; st.msg = null;
  if (w === "open") { st.open = id; st.why = ""; return true; }
  if (!online) { st.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  const r = w === "yes" || w === "no" ? D.look(me, id, w === "yes", st.why) : w === "stop" || w === "start" ? D.stop(me, id, w === "stop", st.why) : null; if (r === null) return false;
  if (r === "") { st.open = ""; st.why = ""; st.msg = { level: "success", text: t("cc_ok") }; done(w === "yes" || w === "no" ? "dev.sign_in.looked" : "dev.sign_in.paused", id); }
  else st.msg = r === "why" ? { level: "error", text: t("si_need_why"), fix: { label: t("crv_reason"), focus: "si_why" } } : r === "mine" ? { level: "info", text: t(w === "start" ? "aq_other" : "si_mine") } : r === "gone" ? { level: "info", text: t("crv_known") } : { level: "error", text: t(SI_BLOCK[r]), how: t("si_b_how") };
  return true;
}
/** Made-up apps, as everything in an emulator. */
export const siSample = (purpose: string, why: string): SiApp[] => {
  const app = (id: string, name: string, needs: string[], wants: string[], more: Partial<SiApp> = {}): SiApp => ({ id, name, company: `${name} Ltd`, addresses: [`${id}.example.com/back`], purpose, needs, wants, blocks: [], looks: [], reports: 0, stopped: null, ...more });
  return [app("rota", "Rota Board", ["name"], ["language"]), app("night-bus", "Night Bus", ["name", "email"], ["country"], { looks: [{ by: "ivy", yes: true, note: "" }] }), app("lynk-omni-pay", "Lynk-Omni Pay", ["name"], ["picture"], { blocks: ["name", "owner"] }),
    app("prize-club", "Prize Club", ["name"], ["email"], { looks: [{ by: "ivy", yes: true, note: "" }, { by: "max", yes: true, note: "" }], reports: 4 }), app("garden", "Garden Tips", ["name"], [], { looks: [{ by: "max", yes: true, note: "" }], reports: 1 }), app("fast-gifts", "Fast Gifts", ["name"], [], { looks: [{ by: "ivy", yes: true, note: "" }], stopped: { by: "ivy", why } })];
};
