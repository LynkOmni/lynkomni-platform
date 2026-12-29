/** LynkSupport as a business's own help desk on screen (SUPPORT, owner locked 2026-12-25; claude/lynkomni-support-chat-plans.md): "Your
 *  look" with a live preview, the plan with the month's use and what changes on another plan, and the page the business's customers see,
 *  also without an account. Drawn only here from ts/src/supportplan.ts. The LynkSupport name and pictures never stand on it: a business's
 *  desk always shows the business. What says "Assistant, not a person" and who is behind the page is never switched off. No price is
 *  written here (services/billing.py only). Words: prefix sow_. Acts are sow:<what>:<id>. */
import { SUPPORT_PLANS } from "./supportplans.generated.js";
import { spHas, spLimit, spLook, spMonth, spMove } from "./supportplan.js";
import type { SpBad, SpLimit, SpLook, SpTier } from "./supportplan.js";
import { newSvState, visitorHtml } from "./supportvisit.js";
import type { SvState } from "./supportvisit.js";
import { caDomain } from "./cart.js";
import { copyFieldHtml } from "./copyfield.js";
import { emailFieldHtml } from "./emailfield.js";
import { OwnLooks, newOlMore, olCheck } from "./ownlook.js";
import type { OlMore, OlNow } from "./ownlook.js";
import { uploadHtml } from "./placeholder.js";
import { avatarHtml } from "./avatar.js";
import { markedPictureHtml, pictureProblemsHtml, pictureRulesHtml } from "./brandview.js";
import type { PicProblem } from "./brandview.js";
import { OLV_PARTS, olvAct, olvBadHtml, olvCodeHtml, olvInput, olvLineHtml, olvMailHtml, olvPartHtml, olvPreviewHtml, olvToneHtml } from "./ownlookview.js";
import type { OlvShow } from "./ownlookview.js";
import type { OlvState } from "./ownlookview.js";
import { sortedOptions } from "./menuorder.js";
import { noticeHtml } from "./errorbox.js";
import type { Mode } from "./branding.js";

type SowT = (k: string, v?: Record<string, string | number>) => string;
export interface SowView { t: SowT; esc: (s: string) => string; lang: string; /** Whole numbers in the reader's digits. */ num: (n: number) => string; /** Read from right to left. */ rtl?: boolean; /** A day as this person reads it. */ day?: (iso: string) => string }
/** The desk its helpers work on (ts/src/ownhelpview.ts), handed in by the host: its pages and their words. */
export interface SowDesk { tabs: readonly { id: SowTab; label: string }[]; html: (id: SowTab) => string; /** The help page itself, working, as its customers meet it (ts/src/ownpageview.ts). */ page?: () => string }
export type SowTab = "work" | "setup" | "report" | "look" | "plan" | "page";
/** A business's own web address for one brand's help page, as the cloud says it is: the record to add, and on only while that record is found. */
export interface SowSite { host: string; name: string; value: string; on: boolean; /** Looked for, and not there yet. */ asked: boolean }
/** The business's own address on the emails about its tickets (Pro), as the cloud says it is: the records to add, and on only while all are found. */
export interface SowMail { address: string; records: readonly { type: string; name: string; value: string }[]; on: boolean; asked: boolean }
export type SowMailWhy = "" | "address" | "taken" | "limit";
/** An address of the business's own domain, in small letters: never LynkOmni's and never one of a free email service (core/own_look.py mail_address). */
export function sowMailAddress(x: string): string | null { const m = /^([a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?)@([a-z0-9.-]+)$/.exec(x.trim().toLowerCase()), host = m && !m[1]!.includes("..") ? caDomain(m[2]!) : null; return host && !(SUPPORT_PLANS.look.parts.mail.free_mail as readonly string[]).includes(host) ? `${m![1]}@${host}` : null; }
/** The logo of one brand's page: what customers see, and a picture that was chosen but breaks a rule. */
export interface SowLogo { src: string; /** The file's own name. */ name: string; problems: PicProblem[]; held: string; /** Waiting for its check. */ wait: boolean }
export type SowSiteWhy = "" | "host" | "taken" | "limit";
export interface SowState { /** The own address of each brand, what is typed, why it cannot be, and what the host must ask the cloud now. */ sites: Map<string, SowSite>; siteText: string; siteWhy: SowSiteWhy; siteAsk: { what: "ask" | "check" | "drop"; brand: string; host: string } | null; /** The own email address of each brand, the same way. */ mails: Map<string, SowMail>; mailText: string; mailWhy: SowMailWhy; mailAsk: { what: "ask" | "check" | "drop"; brand: string; address: string } | null; logos: Map<string, SowLogo>; /** Who is looking, what the people of the desk are called, and whether what was just saved waits for another person. */ me: string; names: Map<string, string>; waits: boolean; /** How wide the preview is drawn. */ wide: "phone" | "tablet" | "computer"; /** Which picture of the foot is being changed: 0, 1 or 2. */ foot: number; /** The name typed for a look to keep, and why it cannot be kept. */ lookName: string; lookWhy: string; /** The days of Pro to try: until when, or null when they were never used; `trialAsk`: the host asks the cloud now. */ trial: string | null; trialAsk: boolean; /** This person is an owner. */ owner: boolean; tab: SowTab; tier: SpTier; other: SpTier | ""; used: Partial<Record<SpLimit, number>>; open: number; proven: string[];
  now: SpLook; saved: SpLook; /** The rest of the look being changed, what customers see now, what is planned and what can be undone. */ more: OlvState; looks: OwnLooks; /** Now, in minutes since 1970, and the opening hours in the reader's words. */ clock: number; hours: string; /** The business itself, whose name is always said under every brand. */ business: string; page: string; /** Changes of the other brands that are not saved yet, the name of a new brand, and whether this one is about to leave. */ drafts: Map<string, { now: SpLook; more: OlMore }>; brandName: string | null; brandGone: boolean; brandMsg: "" | "empty" | "limit" | "same"; /** The business asks its customers not to write private details. */ warn: boolean; mode: Mode; tried: boolean; done: boolean; online: boolean; ask: SvState }
export const newSowState = (tier: SpTier, look: SpLook, more: OlMore = newOlMore()): SowState => ({ sites: new Map(), siteText: "", siteWhy: "", siteAsk: null, mails: new Map(), mailText: "", mailWhy: "", mailAsk: null, logos: new Map(), me: "", names: new Map(), waits: false, wide: "phone", foot: 0, lookName: "", lookWhy: "", trial: null, trialAsk: false, owner: true, tab: "look", tier, other: "", used: {}, open: 0, proven: [], now: structuredClone(look), saved: structuredClone(look), more: { tier, part: "main", more: structuredClone(more), tried: false, day: "", planned: "" }, looks: new OwnLooks(tier, [{ look, more }]), clock: 0, hours: "", business: look.name, page: "https://shop.lynkomni.com/", drafts: new Map(), brandName: null, brandGone: false, brandMsg: "", warn: false, mode: "light", tried: false, done: false, online: true, ask: newSvState() });
/** What customers see of this brand now. */
const sowSeen = (st: SowState): { look: SpLook; more: OlMore } => st.looks.now.get(st.now.brand)!;
const sowBack = (st: SowState): void => { const x = sowSeen(st); st.now = structuredClone(x.look); st.saved = structuredClone(x.look); st.more.more = structuredClone(x.more); };

const SOW_LIMITS: readonly SpLimit[] = ["helpers", "tickets_a_month", "assistant_solves_a_month", "teams", "ready_answers", "articles", "brands", "history_months"];
const sowBtn = (L: SowView, act: string, key: string, cls = "", more = ""): string => `<button type="button"${cls ? ` class="${cls}"` : ""} data-act="${L.esc(act)}"${more}>${L.esc(L.t(key))}</button>`;
const sowBad: Readonly<Record<SpBad, string>> = { name_empty: "sow_e_name", name_taken: "sow_e_taken", colour: "sow_e_colour", colour_plan: "sow_e_plan", assistant_plan: "sow_e_plan", team_plan: "sow_e_plan", powered_plan: "sow_e_plan", address_plan: "sow_e_plan", welcome_empty: "sow_e_welcome", footer_plan: "sow_e_plan" };
const sowPlace: Readonly<Record<SpBad, string>> = { name_empty: "sowName", name_taken: "sowName", colour: "sowCode", colour_plan: "sowCode", assistant_plan: "sowAssist", team_plan: "sowTeam", powered_plan: "sowPowered", address_plan: "sowAddress", welcome_empty: "sowWelcome", footer_plan: "sowName" };
const sowLabel: Readonly<Record<string, string>> = { sowName: "sow_name", sowCode: "sow_code", sowAssist: "sow_assist", sowTeam: "sow_team", sowPowered: "sow_powered", sowAddress: "sow_addr", sowWelcome: "sow_welcome" };
const sowAt = (L: SowView, st: SowState, from: string): string => (["free", "plus", "pro", "max"].indexOf(st.tier) >= ["free", "plus", "pro", "max"].indexOf(from) ? "" : `<span class="sow-from">${L.esc(L.t("sow_from", { plan: L.t(`pv_${from}`) }))}</span>`);
const sowFrom = (L: SowView, st: SowState, feature: string): string => (spHas(st.tier, feature) ? "" : `<span class="sow-from">${L.esc(L.t("sow_from", { plan: L.t(`pv_${(SUPPORT_PLANS.features as Readonly<Record<string, SpTier>>)[feature]!}`) }))}</span>`);
function sowBox(L: SowView, id: string, box: string, label: string, value: string, hint: string, o: { off?: boolean; from?: string; ltr?: boolean; long?: boolean } = {}): string {
  const off = o.off ? ` disabled data-why="${L.esc(L.t("sow_e_plan"))}"` : "", box2 = o.long ? `<textarea class="sow-long" id="${id}" rows="2" data-in="sow:${box}" data-draft="support:own" placeholder="${L.esc(hint)}"${off}>${L.esc(value)}</textarea>` : "";
  if (box2) return `<label class="sup-field" for="${id}"><span>${L.esc(L.t(label))} ${o.from ?? ""}</span>${box2}</label>`;
  return `<label class="sup-field" for="${id}"><span>${L.esc(L.t(label))} ${o.from ?? ""}</span><input id="${id}" data-in="sow:${box}" value="${L.esc(value)}" placeholder="${L.esc(hint)}" autocomplete="off"${o.ltr ? ' dir="ltr"' : ""}${off}></label>`;
}
/** The business's brands: each has its own name, page, words and look. Another one comes with the plan that holds more than one. */
function sowBrandHtml(L: SowView, st: SowState): string {
  const all = [...st.looks.now.values()], max = spLimit(st.tier, "brands"), from = (["plus", "pro", "max"] as const).find((x) => (spLimit(x, "brands") ?? 99) > 1)!, off = max === 1;
  return `<section class="sup-card">${all.length > 1 ? `<label class="sup-field" for="sowBrand"><span>${L.esc(L.t("ohv_brand"))}</span><select id="sowBrand" data-in="sow:brand">${sortedOptions(all.map((w) => ({ value: w.look.brand, label: w.look.name })), L.lang).rest.map((o) => `<option value="${L.esc(o.value)}"${o.value === st.now.brand ? " selected" : ""}>${L.esc(o.label)}</option>`).join("")}</select></label>` : ""}
    ${st.brandMsg ? noticeHtml(L.t, st.brandMsg === "limit" ? { level: "info", text: L.t("ohv_full", { n: L.num(max ?? 0) }), fix: { label: L.t("ohv_see_plan"), act: "sow:tab:plan" } } : { level: "error", text: L.t(st.brandMsg === "same" ? "ohv_same" : "sow_e_name"), fix: { label: L.t("sow_name"), focus: "sowBrandName" } }) : ""}
    ${st.brandName !== null ? `<label class="sup-field" for="sowBrandName"><span>${L.esc(L.t("sow_name"))}</span><input id="sowBrandName" data-in="sow:brandname" value="${L.esc(st.brandName)}" placeholder="Kivu Bakery" autocomplete="off"></label><div class="sup-btns">${sowBtn(L, "sow:addbrand:yes", "ohv_brand_add", "sup-primary")}${sowBtn(L, "sow:addbrand:no", "sul_stay")}</div>`
      : st.brandGone ? `${noticeHtml(L.t, { level: "warning", text: L.t("ohv_sure", { name: sowSeen(st).look.name }), fix: { label: L.t("olv_remove"), act: "sow:dropbrand:yes" } })}<div class="sup-btns">${sowBtn(L, "sow:dropbrand:no", "sul_stay")}</div>`
      : `<div class="sup-btns">${sowBtn(L, "sow:addbrand", "ohv_brand_add", "", off ? ` disabled data-why="${L.esc(L.t("sow_e_plan"))}"` : "")}${all.length > 1 ? sowBtn(L, "sow:dropbrand", "olv_remove") : ""}</div>${off ? `<p><span class="sow-from">${L.esc(L.t("sow_from", { plan: L.t(`pv_${from}`) }))}</span></p>` : ""}`}</section>`;
}
function sowBrandGo(st: SowState, to: string): void {
  if (!st.looks.now.has(to)) return; if (st.looks.now.has(st.now.brand)) st.drafts.set(st.now.brand, { now: st.now, more: st.more.more }); const d = st.drafts.get(to); st.now = { ...st.now, brand: to }; sowBack(st); if (d) { st.now = d.now; st.more.more = d.more; } st.tried = false; st.done = false; st.more.planned = "";
}
/** One record for the business's web host: the kind to choose there, and the two texts to take over exactly, each with the copy icon. */
const sowRecord = (L: SowView, r: { type: string; name: string; value: string }, title = ""): string => { const line = (key: string, value: string): string => `<div class="lo-copyline"><span>${L.esc(L.t(key))}</span>${copyFieldHtml(L.t, { name: L.t(key), value })}</div>`; return `<div class="lo-copylines">${title ? `<h3>${L.esc(title)}</h3>` : ""}<p>${L.esc(L.t("ows_type"))}: <strong data-names="off">${L.esc(r.type)}</strong></p>${line("ohv_name", r.name)}${line("ows_value", r.value)}</div>`; };
/** The business's own web address for this brand's page. Customers use LynkOmni's address until the record is found, and again when it is gone. */
function sowSiteHtml(L: SowView, st: SowState): string {
  const { t, esc } = L, D = st.sites.get(st.now.brand), can = spHas(st.tier, "own_address"), max = spLimit(st.tier, "own_addresses");
  const why = st.siteWhy === "limit" ? noticeHtml(t, { level: "info", text: t("ohv_full", { n: L.num(max ?? 0) }), fix: { label: t("ohv_see_plan"), act: "sow:tab:plan" } }) : st.siteWhy ? noticeHtml(t, { level: "error", text: t(st.siteWhy === "taken" ? "ohv_same" : "ows_e_host"), fix: { label: t("sow_addr"), focus: "sowAddress" } }) : "";
  return `<section class="sup-card"><h2>${esc(t("sow_addr"))}</h2>${!D ? `${sowBox(L, "sowAddress", "site", "gw_slug", st.siteText, "help.example.com", { off: !can, from: sowFrom(L, st, "own_address"), ltr: true })}${why}${can ? `<div class="sup-btns">${sowBtn(L, "sow:site:ask", "sow_save")}</div>` : ""}`
    : D.on ? `${noticeHtml(t, { level: "success", text: t("ows_on") })}${copyFieldHtml(t, { name: t("sow_addr"), value: `https://${D.host}`, shown: D.host })}<div class="sup-btns">${sowBtn(L, "sow:site:drop", "olv_remove", "", ` aria-label="${esc(t("olv_remove"))}: ${esc(D.host)}"`)}</div>`
    : `<p>${esc(t("ows_how"))}</p>${sowRecord(L, { type: "TXT", name: D.name, value: D.value })}${D.asked ? noticeHtml(t, { level: "info", text: t("ows_not") }) : ""}<div class="sup-btns">${sowBtn(L, "sow:site:check", "ows_check", "sup-primary")}${sowBtn(L, "sow:site:drop", "olv_remove", "", ` aria-label="${esc(t("olv_remove"))}: ${esc(D.host)}"`)}</div>`}</section>`;
}
function sowMailHtml(L: SowView, st: SowState): string {
  const { t, esc } = L, D = st.mails.get(st.now.brand), can = !sowAt(L, st, SUPPORT_PLANS.look.parts.mail.from), max = spLimit(st.tier, "own_addresses"), drop = D ? sowBtn(L, "sow:mail:drop", "olv_remove", "", ` aria-label="${esc(t("olv_remove"))}: ${esc(D.address)}"`) : "";
  const why = st.mailWhy === "limit" ? noticeHtml(t, { level: "info", text: t("ohv_full", { n: L.num(max ?? 0) }), fix: { label: t("ohv_see_plan"), act: "sow:tab:plan" } }) : st.mailWhy ? noticeHtml(t, { level: "error", text: t(st.mailWhy === "taken" ? "ohv_same" : "olm_bad"), fix: { label: t("olv_mail"), focus: "sowMail" } }) : "";
  return `<section class="sup-card"><h2>${esc(t("olm_title"))}</h2>${!can ? `<p>${esc(t("olm_rule"))} ${sowAt(L, st, SUPPORT_PLANS.look.parts.mail.from)}</p>` : !D ? `<p>${esc(t("olm_rule"))}</p>${emailFieldHtml({ t }, { id: "sowMail", label: t("olv_mail"), text: st.mailText, dataIn: "sow:mail" })}${why}<div class="sup-btns">${sowBtn(L, "sow:mail:ask", "sow_save")}</div>`
    : D.on ? `${noticeHtml(t, { level: "success", text: t("olm_on") })}${copyFieldHtml(t, { name: t("olm_title"), value: D.address })}<div class="sup-btns">${drop}</div>`
    : `<p>${esc(t("olm_how"))}</p>${D.records.map((r, i) => sowRecord(L, r, L.num(i + 1))).join("")}${D.asked ? noticeHtml(t, { level: "info", text: t("olm_not") }) : ""}<div class="sup-btns">${sowBtn(L, "sow:mail:check", "ows_check", "sup-primary")}${drop}</div>`}</section>`;
}
/** The cloud's answer about an own email address. */
export function supportMail(st: SowState, brand: string, r: SowMail | SowMailWhy | null): void { st.mailAsk = null; if (typeof r === "string") { st.mailWhy = r; return; } st.mailWhy = ""; st.mailText = ""; if (r) st.mails.set(brand, r); else st.mails.delete(brand); }
/** Another person reads new words first (Max): the owner's switch. */
function sowSecondHtml(L: SowView, st: SowState): string {
  const { t, esc } = L, may = st.tier === "max";
  return `<section class="sup-card"><label class="sow-tick" for="sowSecond"><input type="checkbox" id="sowSecond" data-in="sow:second"${st.looks.second && may ? " checked" : ""}${may && st.owner ? "" : ` disabled data-why="${esc(t(may ? "fd_ask_manager" : "sow_e_plan"))}"`}><span>${esc(t("olv_two_people"))} ${sowAt(L, st, SUPPORT_PLANS.look.parts.second.from)}</span></label></section>`;
}
/** A change that waits for another person: they say yes or no, the one who made it can only take it back. */
function sowWaitsHtml(L: SowView, st: SowState): string {
  const { t, esc } = L, a = st.looks.asks.get(st.now.brand); if (!a) return ""; const own = a.by === st.me, said = [...new Set([...Object.values(a.whole.look.welcome), ...Object.values(a.whole.more.words).flatMap((w) => Object.values(w ?? {})), ...Object.values(a.whole.more.welcomes).flatMap((w) => Object.values(w ?? {})), ...Object.values(a.whole.more.chat.words), ...Object.values(a.whole.more.chat.hello ?? {})].filter((x) => x.trim()))];
  return `<section class="sup-card"><h2>${esc(t("ohx_waiting"))}</h2><p dir="auto"><strong>${esc(st.names.get(a.by) ?? "")}</strong></p><ul class="sup-list" data-order="fixed" data-why="numbered">${said.map((x) => `<li class="sup-row sup-k"><span dir="auto">${esc(x)}</span></li>`).join("")}</ul><div class="sup-btns">${own ? sowBtn(L, "sow:words:no", "sul_stay") : `${sowBtn(L, "sow:words:yes", "ohv_approve", "sup-primary")}${sowBtn(L, "sow:words:no", "ohv_refuse")}`}</div></section>`;
}
/** Which picture is being changed: the logo, or in the part of the chat button its own small one (Pro). */
export const sowPicKey = (st: SowState): string => (st.more.part === "chat" ? `${st.now.brand}:icon` : st.more.part === "assistant" ? `${st.now.brand}:assistant` : st.more.part === "footer" ? `${st.now.brand}:foot${st.foot + 1}` : st.now.brand);
const SOW_FEET = SUPPORT_PLANS.look.parts.foot_pictures;
const sowShows = (st: SowState, m: OlMore): OlvShow[] => Array.from({ length: SOW_FEET.max }, (_, i) => ({ src: sowIcon(st, `foot${i + 1}`), shows: m.footer.shows?.[i] ?? "" })).filter((x) => x.src);
const sowIcon = (st: SowState, what = "icon"): string => (st.tier === "pro" || st.tier === "max" ? st.logos.get(`${st.now.brand}:${what}`)?.src ?? "" : "");
/** The looks this business saved under a name: use one again, or keep the one on screen. */
function sowLooksHtml(L: SowView, st: SowState): string {
  const { t, esc } = L, may = st.tier === "pro" || st.tier === "max", w = st.lookWhy, others = [...st.looks.now.values()].filter((x) => x.look.brand !== st.now.brand).sort((a, b) => a.look.name.localeCompare(b.look.name, L.lang));
  return `<p>${esc(t("olv_look_rule"))}${st.tier === "max" ? ` ${esc(t("olv_look_shared"))}` : ""}</p>${st.looks.ownFor(st.now.brand).map((x) => `<div class="olv-own"><i class="olv-swatch" style="background:${esc(x.whole.look.colour)}"></i><strong dir="auto">${esc(x.name)}</strong><div class="sup-btns"><button type="button" data-act="sow:uselook:${x.id}" aria-label="${esc(t("olv_look_use"))}: ${esc(x.name)}">${esc(t("olv_look_use"))}</button><button type="button" data-act="sow:droplook:${x.id}" aria-label="${esc(t("olv_remove"))}: ${esc(x.name)}">${esc(t("olv_remove"))}</button></div></div>`).join("")}
    ${w ? noticeHtml(t, { level: "error", text: t(w === "same" ? "ohv_same" : w === "empty" ? "sud_empty" : "sow_e_plan"), fix: { label: t("olv_look_name"), focus: "sowLookName" } }) : ""}${sowBox(L, "sowLookName", "lookname", "olv_look_name", st.lookName, "Kivu 2027", { off: !may, from: sowAt(L, st, SUPPORT_PLANS.look.parts.own.from) })}<div class="sup-btns"><button type="button" data-act="sow:keeplook"${may ? "" : ` disabled data-why="${esc(t("sow_e_plan"))}"`}>${esc(t("sow_save"))}</button></div>${others.length ? `<fieldset class="sow-set"><legend>${esc(t("olv_like"))}</legend>${others.map((x) => `<div class="olv-own"><i class="olv-swatch" style="background:${esc(x.look.colour)}"></i><strong dir="auto">${esc(x.look.name)}</strong><div class="sup-btns"><button type="button" data-act="sow:likebrand:${esc(x.look.brand)}" aria-label="${esc(t("olv_look_use"))}: ${esc(x.look.name)}">${esc(t("olv_look_use"))}</button></div></div>`).join("")}</fieldset>` : ""}`;
}
/** The logo of this brand's page, with the rules before a picture is chosen and every fault at once after. It shows to customers after its check. */
function sowLogoHtml(L: SowView, st: SowState): string {
  const { t, esc } = L, robot = st.more.part === "assistant", foot = st.more.part === "footer", icon = robot || foot || st.more.part === "chat", title = robot ? "olv_p_assistant" : foot ? "olv_shows" : icon ? "olv_icon" : "bd_logo", x = st.logos.get(sowPicKey(st)), name = st.now.name || st.business, says = st.more.more.footer.shows?.[st.foot] ?? "";
  if (icon && st.tier !== "pro" && st.tier !== "max") return `<section class="sup-card"><h2>${esc(t(title))}</h2><p>${sowAt(L, st, SUPPORT_PLANS.look.parts.own.from)}</p></section>`;
  return `<section class="sup-card"><h2>${esc(t(title))}</h2>${foot ? `<div class="sup-btns" role="group" aria-label="${esc(t(title))}">${Array.from({ length: SOW_FEET.max }, (_, i) => `<button type="button" data-act="sow:foot:${i}" aria-pressed="${i === st.foot}">${esc(t("olv_pic"))} ${esc(L.num(i + 1))}</button>`).join("")}</div>` : ""}${x?.src ? `<div class="sow-logo">${avatarHtml({ name, src: x.src, size: "l", shape: "square" })}</div>${x.wait ? `${uploadHtml(x.name, st.online ? 100 : 0, st.online ? "sent" : "queued", t)}<p>${esc(t("bd_me_wait"))}</p>` : ""}` : ""}${x?.problems.length ? `${markedPictureHtml(t, x.held, x.problems)}${pictureProblemsHtml(t, x.problems, "sow:logo", "sowLogo")}` : ""}${pictureRulesHtml(t, "logo")}
    <input type="file" id="sowLogo" class="ohv-file" data-in="sow:logofile" accept="image/png,image/jpeg,image/webp" tabindex="-1" aria-hidden="true"><div class="sup-btns">${sowBtn(L, "sow:logo:pick", x?.src ? "bd_change" : "bd_add")}${x?.src ? sowBtn(L, "sow:logo:drop", "bd_remove") : ""}${x?.src && !icon ? sowBtn(L, "sow:logo:colour", "bd_from_logo") : ""}</div>${foot && x?.src ? `${says.trim() ? "" : noticeHtml(t, { level: "warning", text: t("olv_e_shows"), fix: { label: t("olv_show_what"), focus: "olv_shows0" } })}${sowBox(L, "olv_shows0", "shows", "olv_show_what", says, t("olv_show_hint"))}<div class="sup-btns">${sowBtn(L, "sow:save", "sow_save")}</div>` : ""}</section>`;
}
/** The cloud's answer about an own address. */
export function supportSite(st: SowState, brand: string, r: SowSite | SowSiteWhy | null): void { st.siteAsk = null; if (typeof r === "string") { st.siteWhy = r; return; } st.siteWhy = ""; st.siteText = ""; if (r) st.sites.set(brand, r); else st.sites.delete(brand); }
function sowLookHtml(L: SowView, st: SowState): string {
  const n = st.now, V = st.more; V.tier = st.tier; V.trial = (id) => st.looks.trial(n.brand, id); const r = spLook(st.tier, n, st.proven), code = spHas(st.tier, "any_colour"), W = n.welcome[L.lang] ?? n.welcome["en"] ?? "", seen = sowSeen(st);
  const bad = st.tried ? r.bad.map((b) => noticeHtml(L.t, { level: "error", text: L.t(sowBad[b]), field: sowPlace[b], fix: V.part === "main" ? { label: L.t(sowLabel[sowPlace[b]]!), focus: sowPlace[b] } : { label: L.t("olv_p_main"), act: "olv:part:main" } })).join("") + olvBadHtml(L, V) : "";
  const same = JSON.stringify([n, V.more]) === JSON.stringify([seen.look, seen.more]), part = OLV_PARTS.map((x) => ({ value: x, label: L.t(`olv_p_${x}`) }));
  const assist = sowBox(L, "sowAssist", "assist", "sow_assist", n.assistant, "Kivu Guide", { off: !spHas(st.tier, "assistant_name"), from: sowFrom(L, st, "assistant_name") });
  const main = `${sowBox(L, "sowName", "name", "sow_name", n.name, "Kivu Fresh Market")}
    <fieldset class="sow-set"><legend>${L.esc(L.t("sow_colour"))}</legend><div class="sow-colours">${SUPPORT_PLANS.look.ready_colours.map((c, i) => `<button type="button" class="sow-dot" style="background:${c}" data-act="sow:colour:${c}" aria-pressed="${n.colour.toUpperCase() === c}" aria-label="${L.esc(L.t("sow_colour"))} ${L.esc(L.num(i + 1))}"></button>`).join("")}</div></fieldset>
    ${sowBox(L, "sowCode", "code", "sow_code", n.colour, "#0F766E", { off: !code, from: sowFrom(L, st, "any_colour"), ltr: true })}${r.moved ? noticeHtml(L.t, { level: "info", text: L.t("sow_moved") }) : ""}
    ${sowBox(L, "sowWelcome", "welcome", "sow_welcome", W, L.t("sow_welcome_hint"), { long: true })}
    ${sowBox(L, "sowAssist", "assist", "sow_assist", n.assistant, "Kivu Guide", { off: !spHas(st.tier, "assistant_name"), from: sowFrom(L, st, "assistant_name") })}
    ${sowBox(L, "sowTeam", "team", "sow_team", n.team ?? "", "Fresh Care", { off: !spHas(st.tier, "own_team_name"), from: sowFrom(L, st, "own_team_name") })}
    <label class="sow-tick" for="sowPowered"><input type="checkbox" id="sowPowered" data-in="sow:powered"${n.powered ? " checked" : ""}${spHas(st.tier, "remove_powered_by") ? "" : ` disabled data-why="${L.esc(L.t("sow_e_plan"))}"`}><span>${L.esc(L.t("sow_powered"))} ${sowFrom(L, st, "remove_powered_by")}</span></label>`;
  return `${st.done && same ? noticeHtml(L.t, { level: "success", text: L.t("sow_saved") }) : ""}${bad}${st.waits ? noticeHtml(L.t, { level: "success", text: L.t("ohx_waits") }) : ""}${sowBrandHtml(L, st)}${sowWaitsHtml(L, st)}<label class="sup-field" for="olvPart"><span>${L.esc(L.t("olv_part"))}</span><select id="olvPart" data-in="olv:part">${sortedOptions(part, L.lang).rest.map((o) => `<option value="${o.value}"${o.value === V.part ? " selected" : ""}>${L.esc(o.label)}</option>`).join("")}</select></label>
    <section class="sup-card"><h2>${L.esc(L.t(`olv_p_${V.part}`))}</h2>${V.part === "main" ? main : V.part === "looks" ? sowLooksHtml(L, st) : V.part === "assistant" ? assist + olvToneHtml(L, V) : olvPartHtml(L, V, n)}${V.part === "code" ? olvCodeHtml(L, n, V.more, st.page, st.logos.get(n.brand)?.src) + `<div class="sup-btns">${sowBtn(L, "sow:print:code", "olv_print")}${(["poster", "labels"] as const).map((x) => sowBtn(L, `sow:print:${x}`, `olv_${x}`, "", st.tier === "max" ? "" : ` disabled data-why="${L.esc(L.t("sow_e_plan"))}"`)).join("")} ${sowAt(L, st, SUPPORT_PLANS.look.parts.poster_from)}</div>` : ""}<div class="sup-btns">${V.part === "looks" ? "" : sowBtn(L, "sow:save", "sow_save", "sup-primary")}${st.looks.canUndo(n.brand) ? sowBtn(L, "sow:undo", "sow_undo") : ""}</div></section>${V.part === "chat" ? olvLineHtml(L, n, V.more, st.page) : ""}${V.part === "main" ? sowLogoHtml(L, st) + sowSiteHtml(L, st) + sowMailHtml(L, st) : V.part === "chat" || V.part === "assistant" || V.part === "footer" ? sowLogoHtml(L, st) : V.part === "words" ? sowSecondHtml(L, st) : ""}
    <section class="sup-card"><label class="sup-field" for="olvDay"><span>${L.esc(L.t("olv_plan"))}</span><input type="text" dir="ltr" autocomplete="off" id="olvDay" data-in="olv:day" value="${L.esc(V.day)}" placeholder="2027-12-25"></label>${V.planned === "bad" ? noticeHtml(L.t, { level: "error", text: L.t("olv_e_time"), fix: { label: L.t("olv_plan"), focus: "olvDay" } }) : V.planned ? noticeHtml(L.t, { level: "success", text: L.t("olv_planned", { date: L.day ? L.day(V.planned) : V.planned }) }) : ""}<div class="sup-btns">${sowBtn(L, "sow:plan", "olv_plan_b")}</div></section>
    <section class="sup-card"><h2>${L.esc(L.t("sow_preview"))}</h2><div class="sup-btns" role="group" aria-label="${L.esc(L.t("sow_preview"))}">${(["light", "dark"] as const).map((m) => sowBtn(L, `sow:mode:${m}`, `sow_${m}`, "", ` aria-pressed="${st.mode === m}"`)).join("")}</div><div class="sup-btns" role="group" aria-label="${L.esc(L.t("olv_size"))}">${(["phone", "tablet", "computer"] as const).map((x) => sowBtn(L, `sow:wide:${x}`, `olv_on_${x}`, "", ` aria-pressed="${st.wide === x}"`)).join("")}</div><div class="olv-room"><div class="olv-screen olv-on-${st.wide}"${st.wide === "phone" ? "" : ` tabindex="0" role="group" aria-label="${L.esc(L.t("sow_preview"))}"`}>${olvPreviewHtml(L, n, V.more, st.mode, st.business, st.hours, sowMoment(V), st.logos.get(n.brand)?.src, sowIcon(st), sowIcon(st, "assistant"), sowShows(st, V.more))}</div></div><h3>${L.esc(L.t("olv_mail"))}</h3>${olvMailHtml(L, V, n, st.mode, st.business, st.logos.get(n.brand)?.src)}</section>`;
}
function sowPlanHtml(L: SowView, st: SowState): string {
  const { t, esc, num } = L, M = spMonth(st.tier, st.used.tickets_a_month ?? 0), mx = (tier: SpTier, id: SpLimit): string => { const v = spLimit(tier, id); return v === null ? t("sow_nolimit") : num(v); };
  const row = (id: SpLimit): string => { const have = st.used[id], may = spLimit(st.tier, id); return `<div class="sow-row"><dt>${esc(t(`sow_l_${id}`))}</dt><dd>${have === undefined ? esc(mx(st.tier, id)) : may === null ? `${esc(num(have))} · ${esc(t("sow_nolimit"))}` : esc(`${num(have)} / ${num(may)}`)}</dd></div>`; };
  const move = st.other ? spMove(st.tier, st.other, st.used, st.open) : null;
  return `<section class="sup-card"><h2>${esc(t(`pv_${st.tier}`))}</h2>${M.state === "ok" ? "" : noticeHtml(t, { level: M.state === "soon" ? "info" : "warning", text: t(M.state === "soon" ? "sow_soon" : "sow_over"), ...(M.state === "over" ? { how: t("sow_over_how") } : {}) })}<dl class="sow-rows">${SOW_LIMITS.map(row).join("")}</dl>${spLimit(st.tier, "history_months") === null ? "" : `<p>${esc(t("sow_history", { n: num(spLimit(st.tier, "history_months")!) }))}</p>`}</section>
    ${st.trial ? `<section class="sup-card"><h2>${esc(t("pv_pro"))}</h2><p>${esc(t("sow_until", { day: L.day ? L.day(st.trial) : st.trial }))}</p><p>${esc(t("sow_trial_rule"))}</p></section>` : st.trial === null && st.owner && (st.tier === "free" || st.tier === "plus") ? `<section class="sup-card"><h2>${esc(t("sow_trial", { n: num(SUPPORT_PLANS.trial.days) }))}</h2><p>${esc(t("sow_trial_rule"))}</p><p>${esc(t("sow_over_how"))}</p><div class="sup-btns">${sowBtn(L, "sow:trial", "sow_trial_go", "sup-primary")}</div></section>` : ""}
    <section class="sup-card"><h2>${esc(t("sow_always"))}</h2><p>${esc(t("sow_always_list"))}</p></section>
    <section class="sup-card"><label class="sup-field" for="sowOther"><span>${esc(t("sow_try"))}</span><select id="sowOther" data-in="sow:other">${[["", t("sow_choose")] as const, ...(["free", "plus", "pro", "max"] as const).filter((x) => x !== st.tier).map((x) => [x, t(`pv_${x}`)] as const)].map(([v, w]) => `<option value="${v}"${v === st.other ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></label>
      ${move ? `<dl class="sow-rows">${SOW_LIMITS.map((id) => `<div class="sow-row"><dt>${esc(t(`sow_l_${id}`))}</dt><dd>${esc(mx(st.other as SpTier, id))}</dd></div>`).join("")}</dl>${move.over.length ? noticeHtml(t, { level: "warning", text: `${t("sow_move_over")} ${move.over.map((o) => t(`sow_l_${o.id}`)).join(", ")}`, how: t("sow_move_rule") }) : noticeHtml(t, { level: "success", text: t("sow_move_ok") })}` : ""}</section>`;
}
/** The preview shows the welcome that was made last, as the customer it is for would meet it. */
const sowMoment = (V: OlvState): OlNow => { const g = V.part === "greets" ? V.more.greets.at(-1) : undefined; return !g ? { open: true, back: false } : { open: g.open !== "closed", back: g.who === "back", page: g.page.replaceAll("*", ""), ...(g.days[0] ? { day: g.days[0] } : {}) }; };
/** The business's own help page as a customer meets it, with or without an account. */
function sowPageHtml(L: SowView, st: SowState): string {
  const x = sowSeen(st); return `${olvPreviewHtml(L, x.look, x.more, st.mode, st.business, st.hours, undefined, st.logos.get(st.now.brand)?.src, sowIcon(st), sowIcon(st, "assistant"), sowShows(st, x.more))}${st.warn ? noticeHtml(L.t, { level: "info", text: L.t("ohx_warn_text") }) : ""}${visitorHtml(L, st.ask)}`;
}
export function supportOwnHtml(L: SowView, st: SowState, desk?: SowDesk): string {
  const tab = (id: SowTab, label: string): string => `<button type="button" class="sow-tab" data-act="sow:tab:${id}" aria-current="${st.tab === id}">${L.esc(L.t(label))}</button>`, own = desk?.tabs.some((x) => x.id === st.tab), set = !desk || desk.tabs.some((x) => x.id === "setup");
  return `<nav class="sow-tabs" data-order="fixed" data-why="most_used" aria-label="${L.esc(L.t("sow_heading"))}">${(desk?.tabs ?? []).map((x) => tab(x.id, x.label)).join("")}${set ? tab("look", "sow_tab_look") + tab("plan", "sow_tab_plan") : ""}${tab("page", "sow_tab_page")}</nav>${st.online ? "" : noticeHtml(L.t, { level: "info", text: L.t("sow_offline") })}${own ? desk!.html(st.tab) : st.tab === "plan" ? sowPlanHtml(L, st) : st.tab === "page" ? desk?.page?.() ?? sowPageHtml(L, st) : sowLookHtml(L, st)}`;
}
/** A press in the rest of Your look: null when it is not one; `listen` asks the host to play that set of tones. */
export function supportLookAct(L: SowView, st: SowState, act: string): { listen?: number } | null { const r = olvAct(L, st.more, st.now, act); if (!r) return null; st.done = false; if (r.look) st.now = r.look; if (r.keep) st.looks.keepVersion(st.now.brand, r.keep.id, r.keep.version); return r; }
/** Typing and choosing in the rest of Your look. */
export const supportLookInput = (L: SowView, st: SowState, box: string, value: string, on = false): "typed" | "chosen" | "" => { const r = olvInput(L, st.more, box, value, on); if (r) st.done = false; return r; };
/** One press. True: draw again. */
export function supportOwnAct(st: SowState, act: string): boolean {
  const [area, what = "", a = ""] = act.split(":"); if (area !== "sow") return false;
  if (what === "site") {
    const host = caDomain(st.siteText); st.siteWhy = ""; if (a === "ask" && !host) { st.siteWhy = "host"; return true; } const max = spLimit(st.tier, "own_addresses"); if (a === "ask" && max !== null && st.sites.size >= max) { st.siteWhy = "limit"; return true; }
    st.siteAsk = { what: a as "ask" | "check" | "drop", brand: st.now.brand, host: host ?? "" }; return true;
  }
  if (what === "mail") {
    const address = sowMailAddress(st.mailText); st.mailWhy = ""; if (a === "ask" && !address) { st.mailWhy = "address"; return true; } const max = spLimit(st.tier, "own_addresses"); if (a === "ask" && max !== null && st.mails.size >= max) { st.mailWhy = "limit"; return true; }
    st.mailAsk = { what: a as "ask" | "check" | "drop", brand: st.now.brand, address: address ?? "" }; return true;
  }
  if (what === "tab") { st.tab = a as SowTab; return true; }
  if (what === "trial") { st.trialAsk = true; return true; }
  if (what === "mode") { st.mode = a as Mode; return true; }
  if (what === "colour") { st.now.colour = a; st.done = false; return true; }
  if (what === "addbrand") {
    st.brandMsg = ""; if (a !== "yes") { st.brandName = a === "no" ? null : ""; return true; } st.looks.tier = st.tier;
    const r = st.looks.addBrand(st.now.brand, st.brandName ?? ""); if (r.ok) { st.brandName = null; sowBrandGo(st, r.id!); } else st.brandMsg = r.why!; return true;
  }
  if (what === "wide") { st.wide = a as SowState["wide"]; return true; }
  if (what === "likebrand") { st.looks.tier = st.tier; if (st.looks.copy(a, st.now.brand)) { sowBack(st); st.drafts.delete(st.now.brand); st.done = true; } return true; }
  if (what === "foot") { st.foot = Number(a) || 0; return true; }
  if (what === "dropbrand") { st.brandGone = a === ""; if (a === "yes") { const b = st.now.brand; if (st.looks.removeBrand(b)) { st.drafts.delete(b); st.mails.delete(b); st.logos.delete(b); st.logos.delete(`${b}:icon`); st.logos.delete(`${b}:assistant`); for (let i = 1; i <= SOW_FEET.max; i++) st.logos.delete(`${b}:foot${i}`); sowBrandGo(st, [...st.looks.now.keys()][0]!); } } return true; }
  if (what === "keeplook") { st.looks.tier = st.tier; const r = st.looks.keepLook({ look: st.now, more: st.more.more }, st.lookName); st.lookWhy = r.ok ? "" : r.why!; if (r.why === "look") { st.tried = true; st.lookWhy = ""; } if (r.ok) { st.lookName = ""; st.done = false; } return true; }
  if (what === "uselook") { st.looks.tier = st.tier; if (st.looks.useLook(a, st.now.brand)) { sowBack(st); st.tried = false; st.done = true; } return true; }
  if (what === "droplook") { st.looks.dropLook(a); return true; }
  if (what === "words") { if (st.looks.agree(st.now.brand, st.me, a === "yes", st.clock)) { sowBack(st); st.waits = false; st.tried = false; st.done = a === "yes"; } return true; }
  if (what === "undo") { if (st.looks.undo(st.now.brand)) { sowBack(st); st.tried = false; st.done = true; } return true; }
  if (what === "save" || what === "plan") {
    st.tried = true; st.more.tier = st.looks.tier = st.tier; st.more.planned = ""; if (spLook(st.tier, st.now, st.proven).bad.length || olCheck(st.tier, st.more.more).length) return true;
    const seen = sowSeen(st), whole = { look: st.now, more: st.more.more }; st.tried = false; st.waits = false;
    if (what === "plan") { const day = /^\d{4}-\d\d-\d\d$/.test(st.more.day) ? Date.parse(`${st.more.day}T00:00:00Z`) / 60_000 : 0; if (st.looks.needsSecond(whole) && day > st.clock && day - st.clock <= SUPPORT_PLANS.look.parts.plan_ahead_days * 1440) { st.waits = st.looks.askSecond(whole, st.me, day); return true; } st.more.planned = st.looks.plan(whole, day, st.clock).ok ? st.more.day : "bad"; return true; }
    if (JSON.stringify([whole.look, whole.more]) !== JSON.stringify([seen.look, seen.more])) { if (st.looks.needsSecond(whole)) { st.waits = st.looks.askSecond(whole, st.me); st.done = false; return true; } st.looks.save(whole); sowBack(st); } st.done = true; return true;
  }
  return false;
}
/** Typing and choosing; "chosen" draws again. */
export function supportOwnInput(st: SowState, lang: string, box: string, value: string, on = false): "typed" | "chosen" | "" {
  const [area, k] = box.split(":"), n = st.now; if (area !== "sow") return "";
  if (k === "other") { st.other = value as SpTier | ""; return "chosen"; }
  if (k === "brand") { sowBrandGo(st, value); return "chosen"; } if (k === "brandname") { st.brandName = value; return "typed"; }
  if (k === "mail") { st.mailText = value; return "typed"; }
  if (k === "lookname") { st.lookName = value; return "typed"; }
  if (k === "second") { st.looks.tier = st.tier; if (st.owner) st.looks.setSecond(on); return "chosen"; }
  if (k === "powered") { n.powered = on; st.done = false; return "chosen"; }
  st.done = false;
  if (k === "name") n.name = value; else if (k === "shows") { const f = st.more.more.footer, x = f.shows ??= []; while (x.length <= st.foot) x.push(""); x[st.foot] = value; } else if (k === "code") n.colour = value.trim(); else if (k === "welcome") n.welcome[lang] = value; else if (k === "footer") n.footer = value.trim() ? [value] : []; else if (k === "assist") n.assistant = value; else if (k === "team") n.team = value; else if (k === "site") { st.siteText = value; return "typed"; } else return "";
  return "typed";
}
