/** LynkSupport as a business's own help desk on screen (SUPPORT, owner locked 2026-12-25; claude/lynkomni-support-chat-plans.md): "Your
 *  look" with a live preview, the plan with the month's use and what changes on another plan, and the page the business's customers see,
 *  also without an account. Drawn only here from ts/src/supportplan.ts. The LynkSupport name and pictures never stand on it: a business's
 *  desk always shows the business. What says "Assistant, not a person" and who is behind the page is never switched off. No price is
 *  written here (services/billing.py only). Words: prefix sow_. Acts are sow:<what>:<id>. */
import { SUPPORT_PLANS } from "./supportplans.generated.js";
import { spHas, spLimit, spLook, spMonth, spMove, spPage } from "./supportplan.js";
import type { SpBad, SpLimit, SpLook, SpTier } from "./supportplan.js";
import { scVisitor } from "./supportcare.js";
import { avatarHtml } from "./brandview.js";
import { emailFieldHtml } from "./emailfield.js";
import type { EmailValue } from "./emailfield.js";
import { noticeHtml } from "./errorbox.js";
import type { Mode, Palette } from "./branding.js";

type SowT = (k: string, v?: Record<string, string | number>) => string;
export interface SowView { t: SowT; esc: (s: string) => string; lang: string; /** Whole numbers in the reader's digits. */ num: (n: number) => string }
export interface SowState { tab: "look" | "plan" | "page"; tier: SpTier; other: SpTier | ""; used: Partial<Record<SpLimit, number>>; open: number; proven: string[];
  now: SpLook; saved: SpLook; past: SpLook[]; mode: Mode; tried: boolean; done: boolean; online: boolean; ask: { text: string; email: EmailValue; tried: boolean; answer: "" | "general" | "sign_in" | "urgent" } }
export const newSowState = (tier: SpTier, look: SpLook): SowState => ({ tab: "look", tier, other: "", used: {}, open: 0, proven: [], now: structuredClone(look), saved: structuredClone(look), past: [], mode: "light", tried: false, done: false, online: true, ask: { text: "", email: { text: "", valid: false }, tried: false, answer: "" } });

const SOW_LIMITS: readonly SpLimit[] = ["helpers", "tickets_a_month", "assistant_solves_a_month", "teams", "ready_answers", "articles", "brands", "history_months"];
const sowBtn = (L: SowView, act: string, key: string, cls = "", more = ""): string => `<button type="button"${cls ? ` class="${cls}"` : ""} data-act="${L.esc(act)}"${more}>${L.esc(L.t(key))}</button>`;
const sowBad: Readonly<Record<SpBad, string>> = { name_empty: "sow_e_name", name_taken: "sow_e_taken", colour: "sow_e_colour", colour_plan: "sow_e_plan", assistant_plan: "sow_e_plan", powered_plan: "sow_e_plan", address_plan: "sow_e_plan", welcome_empty: "sow_e_welcome", footer_plan: "sow_e_plan" };
const sowPlace: Readonly<Record<SpBad, string>> = { name_empty: "sowName", name_taken: "sowName", colour: "sowCode", colour_plan: "sowCode", assistant_plan: "sowAssist", powered_plan: "sowPowered", address_plan: "sowAddress", welcome_empty: "sowWelcome", footer_plan: "sowFooter" };
const sowLabel: Readonly<Record<string, string>> = { sowName: "sow_name", sowCode: "sow_code", sowAssist: "sow_assist", sowPowered: "sow_powered", sowAddress: "sow_addr", sowWelcome: "sow_welcome", sowFooter: "sow_footer" };
const sowFrom = (L: SowView, st: SowState, feature: string): string => (spHas(st.tier, feature) ? "" : `<span class="sow-from">${L.esc(L.t("sow_from", { plan: L.t(`pv_${(SUPPORT_PLANS.features as Readonly<Record<string, SpTier>>)[feature]!}`) }))}</span>`);
function sowBox(L: SowView, id: string, box: string, label: string, value: string, hint: string, o: { off?: boolean; from?: string; ltr?: boolean; long?: boolean } = {}): string {
  const off = o.off ? ` disabled data-why="${L.esc(L.t("sow_e_plan"))}"` : "", box2 = o.long ? `<textarea class="sow-long" id="${id}" rows="2" data-in="sow:${box}" data-draft="support:own" placeholder="${L.esc(hint)}"${off}>${L.esc(value)}</textarea>` : "";
  if (box2) return `<label class="sup-field" for="${id}"><span>${L.esc(L.t(label))} ${o.from ?? ""}</span>${box2}</label>`;
  return `<label class="sup-field" for="${id}"><span>${L.esc(L.t(label))} ${o.from ?? ""}</span><input id="${id}" data-in="sow:${box}" value="${L.esc(value)}" placeholder="${L.esc(hint)}" autocomplete="off"${o.ltr ? ' dir="ltr"' : ""}${off}></label>`;
}
/** What the customer sees first: the business's name, its colours made readable, its words; and what nobody can switch off. */
export function sowPreviewHtml(L: SowView, look: SpLook, p: Palette | null, mode: Mode, business: string): string {
  const g = spPage([look], look.brand, L.lang, business)!, m = p?.[mode], vars = m ? `--sow-fill:${m.fill};--sow-on:${m.on_fill};` : "";
  return `<div class="sow-pv" style="${vars}" data-names="off"><div class="sow-bar"><span class="sow-logo">${avatarHtml({ name: g.title || business, size: "s", shape: "square", kind: "business" } as Parameters<typeof avatarHtml>[0])}</span><strong dir="auto">${L.esc(g.title || business)}</strong></div>
    <p class="sow-says" dir="auto">${L.esc(g.welcome)}</p><p class="sow-who">${g.assistant ? `<strong dir="auto">${L.esc(g.assistant)}</strong> · ` : ""}${L.esc(L.t("sow_np"))}</p>
    ${g.footer.map((f) => `<p class="sow-foot" dir="auto">${L.esc(f)}</p>`).join("")}<p class="sow-foot">${L.esc(L.t("sow_behind", { name: business }))}</p>${g.powered ? `<p class="sow-foot">${L.esc(L.t("sow_powered_by"))}</p>` : ""}</div>`;
}
function sowLookHtml(L: SowView, st: SowState): string {
  const n = st.now, r = spLook(st.tier, n, st.proven), code = spHas(st.tier, "any_colour"), W = n.welcome[L.lang] ?? n.welcome["en"] ?? "", max = spLimit(st.tier, "footer_links");
  const bad = st.tried ? r.bad.map((b) => noticeHtml(L.t, { level: "error", text: L.t(sowBad[b]), field: sowPlace[b], fix: { label: L.t(sowLabel[sowPlace[b]]!), focus: sowPlace[b] } })).join("") : "";
  const same = JSON.stringify(st.now) === JSON.stringify(st.saved);
  return `<section class="sup-card"><h2>${L.esc(L.t("sow_tab_look"))}</h2>${st.done && same ? noticeHtml(L.t, { level: "success", text: L.t("sow_saved") }) : ""}${bad}
    ${sowBox(L, "sowName", "name", "sow_name", n.name, "Kivu Fresh Market")}
    <fieldset class="sow-set"><legend>${L.esc(L.t("sow_colour"))}</legend><div class="sow-colours">${SUPPORT_PLANS.look.ready_colours.map((c, i) => `<button type="button" class="sow-dot" style="background:${c}" data-act="sow:colour:${c}" aria-pressed="${n.colour.toUpperCase() === c}" aria-label="${L.esc(L.t("sow_colour"))} ${L.esc(L.num(i + 1))}"></button>`).join("")}</div></fieldset>
    ${sowBox(L, "sowCode", "code", "sow_code", n.colour, "#0F766E", { off: !code, from: sowFrom(L, st, "any_colour"), ltr: true })}${r.moved ? noticeHtml(L.t, { level: "info", text: L.t("sow_moved") }) : ""}
    ${sowBox(L, "sowWelcome", "welcome", "sow_welcome", W, L.t("sow_welcome_hint"), { long: true })}
    ${sowBox(L, "sowFooter", "footer", "sow_footer", n.footer[0] ?? "", L.t("sow_footer_hint"), { long: true, off: max === 0, from: max === 0 ? `<span class="sow-from">${L.esc(L.t("sow_from", { plan: L.t("pv_plus") }))}</span>` : "" })}
    ${sowBox(L, "sowAssist", "assist", "sow_assist", n.assistant, "Kivu Guide", { off: !spHas(st.tier, "assistant_name"), from: sowFrom(L, st, "assistant_name") })}
    ${sowBox(L, "sowAddress", "address", "sow_addr", n.address, "help.example.com", { off: !spHas(st.tier, "own_address"), from: sowFrom(L, st, "own_address"), ltr: true })}
    <label class="sow-tick" for="sowPowered"><input type="checkbox" id="sowPowered" data-in="sow:powered"${n.powered ? " checked" : ""}${spHas(st.tier, "remove_powered_by") ? "" : ` disabled data-why="${L.esc(L.t("sow_e_plan"))}"`}><span>${L.esc(L.t("sow_powered"))} ${sowFrom(L, st, "remove_powered_by")}</span></label>
    <div class="sup-btns">${sowBtn(L, "sow:save", "sow_save", "sup-primary")}${st.past.length ? sowBtn(L, "sow:undo", "sow_undo") : ""}</div></section>
    <section class="sup-card"><h2>${L.esc(L.t("sow_preview"))}</h2><div class="sup-btns" role="group" aria-label="${L.esc(L.t("sow_preview"))}">${(["light", "dark"] as const).map((m) => sowBtn(L, `sow:mode:${m}`, `sow_${m}`, "", ` aria-pressed="${st.mode === m}"`)).join("")}</div>${sowPreviewHtml(L, n, r.colours, st.mode, st.saved.name)}</section>`;
}
function sowPlanHtml(L: SowView, st: SowState): string {
  const { t, esc, num } = L, M = spMonth(st.tier, st.used.tickets_a_month ?? 0), mx = (tier: SpTier, id: SpLimit): string => { const v = spLimit(tier, id); return v === null ? t("sow_nolimit") : num(v); };
  const row = (id: SpLimit): string => { const have = st.used[id], may = spLimit(st.tier, id); return `<div class="sow-row"><dt>${esc(t(`sow_l_${id}`))}</dt><dd>${have === undefined ? esc(mx(st.tier, id)) : may === null ? `${esc(num(have))} · ${esc(t("sow_nolimit"))}` : esc(`${num(have)} / ${num(may)}`)}</dd></div>`; };
  const move = st.other ? spMove(st.tier, st.other, st.used, st.open) : null;
  return `<section class="sup-card"><h2>${esc(t(`pv_${st.tier}`))}</h2>${M.state === "ok" ? "" : noticeHtml(t, { level: M.state === "soon" ? "info" : "warning", text: t(M.state === "soon" ? "sow_soon" : "sow_over"), ...(M.state === "over" ? { how: t("sow_over_how") } : {}) })}<dl class="sow-rows">${SOW_LIMITS.map(row).join("")}</dl></section>
    <section class="sup-card"><h2>${esc(t("sow_always"))}</h2><p>${esc(t("sow_always_list"))}</p></section>
    <section class="sup-card"><label class="sup-field" for="sowOther"><span>${esc(t("sow_try"))}</span><select id="sowOther" data-in="sow:other">${[["", t("sow_choose")] as const, ...(["free", "plus", "pro", "max"] as const).filter((x) => x !== st.tier).map((x) => [x, t(`pv_${x}`)] as const)].map(([v, w]) => `<option value="${v}"${v === st.other ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></label>
      ${move ? `<dl class="sow-rows">${SOW_LIMITS.map((id) => `<div class="sow-row"><dt>${esc(t(`sow_l_${id}`))}</dt><dd>${esc(mx(st.other as SpTier, id))}</dd></div>`).join("")}</dl>${move.over.length ? noticeHtml(t, { level: "warning", text: `${t("sow_move_over")} ${move.over.map((o) => t(`sow_l_${o.id}`)).join(", ")}`, how: t("sow_move_rule") }) : noticeHtml(t, { level: "success", text: t("sow_move_ok") })}` : ""}</section>`;
}
/** The business's own help page as a customer meets it, with or without an account. */
function sowPageHtml(L: SowView, st: SowState): string {
  const { t, esc } = L, r = spLook(st.tier, st.saved, st.proven), A = st.ask;
  const said = A.answer === "" ? "" : noticeHtml(t, A.answer === "general" ? { level: "success", text: t("sow_v_ok") } : A.answer === "urgent" ? { level: "warning", text: t("sow_v_urgent"), how: t("sow_v_ok") } : { level: "info", text: t("sow_v_sign") });
  return `${sowPreviewHtml(L, st.saved, r.colours, st.mode, st.saved.name)}<section class="sup-card">${said}
    <label class="sup-field" for="sowText"><span>${esc(t("sow_v_text"))}</span><textarea id="sowText" rows="3" data-in="sow:text" data-draft="support:visitor" placeholder="${esc(t("sup_text_hint"))}">${esc(A.text)}</textarea></label>
    ${A.tried && A.text.trim() === "" ? noticeHtml(t, { level: "error", text: t("sup_text_missing"), fix: { label: t("sow_v_text"), focus: "sowText" } }) : ""}
    ${emailFieldHtml({ t }, { id: "sowEmail", label: t("sow_v_email"), text: A.email.text, submitted: A.tried, dataIn: "sow:email" })}
    <div class="sup-btns">${sowBtn(L, "sow:send", "sup_start", "sup-primary")}</div></section>`;
}
export function supportOwnHtml(L: SowView, st: SowState): string {
  const tab = (id: SowState["tab"]): string => `<button type="button" class="sow-tab" data-act="sow:tab:${id}" aria-current="${st.tab === id}">${L.esc(L.t(`sow_tab_${id}`))}</button>`;
  return `<nav class="sow-tabs" aria-label="${L.esc(L.t("sow_heading"))}">${tab("look")}${tab("plan")}${tab("page")}</nav>${st.online ? "" : noticeHtml(L.t, { level: "info", text: L.t("sow_offline") })}${st.tab === "look" ? sowLookHtml(L, st) : st.tab === "plan" ? sowPlanHtml(L, st) : sowPageHtml(L, st)}`;
}
/** One press. True: draw again. */
export function supportOwnAct(st: SowState, act: string): boolean {
  const [area, what = "", a = ""] = act.split(":"); if (area !== "sow") return false;
  if (what === "tab") { st.tab = a as SowState["tab"]; return true; }
  if (what === "mode") { st.mode = a as Mode; return true; }
  if (what === "colour") { st.now.colour = a; st.done = false; return true; }
  if (what === "undo") { const p = st.past.pop(); if (p) { st.now = structuredClone(p); st.saved = p; st.tried = false; st.done = true; } return true; }
  if (what === "save") {
    st.tried = true; if (spLook(st.tier, st.now, st.proven).bad.length) return true;
    if (JSON.stringify(st.now) !== JSON.stringify(st.saved)) { st.past.push(st.saved); st.saved = structuredClone(st.now); } st.tried = false; st.done = true; return true;
  }
  if (what === "send") { const A = st.ask; A.tried = true; A.answer = ""; if (A.text.trim() === "" || !A.email.valid) return true; A.answer = scVisitor(A.email.text, A.text, "general"); A.text = ""; A.tried = false; return true; }
  return false;
}
/** Typing and choosing; "chosen" draws again. */
export function supportOwnInput(st: SowState, lang: string, box: string, value: string, on = false): "typed" | "chosen" | "" {
  const [area, k] = box.split(":"), n = st.now; if (area !== "sow") return "";
  if (k === "other") { st.other = value as SpTier | ""; return "chosen"; }
  if (k === "powered") { n.powered = on; st.done = false; return "chosen"; }
  if (k === "text") { st.ask.text = value; return "typed"; }
  if (k === "email") return "typed";
  st.done = false;
  if (k === "name") n.name = value; else if (k === "code") n.colour = value.trim(); else if (k === "welcome") n.welcome[lang] = value; else if (k === "footer") n.footer = value.trim() ? [value] : []; else if (k === "assist") n.assistant = value; else if (k === "address") n.address = value.trim(); else return "";
  return "typed";
}
