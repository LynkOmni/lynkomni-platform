/** The help page of a business as its customers use it (SUPPORT, 2026-12-25): shop.lynkomni.com/{username}/help on a customer's own phone,
 *  tablet or computer. Drawn only by ts/src/ownpageview.ts on the working desk of ts/src/ownhelp.ts and the look of ts/src/ownlook.ts;
 *  a sample helper of the business answers a moment after the customer wrote. */
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, pageWaiting, panelChange, panelHtml, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { OwnHelpDesk, ohAsks } from "../../../ts/src/ownhelp.js";
import { OwnLooks, newOlMore } from "../../../ts/src/ownlook.js";
import { newOwpState, owpKeepTicks, owpMayHtml, owpTicksOf, ownPageAct, ownPageBack, ownPageHtml, ownPageInput, ownPageSay } from "../../../ts/src/ownpageview.js";
import type { OwpLook, OwpState } from "../../../ts/src/ownpageview.js";
import { sfiSave } from "../../../ts/src/supportfile.js";
import { CHAT } from "../../../ts/src/chat.generated.js";
import { mask } from "../../../ts/src/chat.js";
import { chatToEnd, prepareSend, setChatPictures } from "../../../ts/src/chatview.js";
import { ATTACHMENTS } from "../../../ts/src/attachments.generated.js";
import { attachLimitMb, judgeFile } from "../../../ts/src/attachments.js";
import type { AttachmentRegister } from "../../../ts/src/attachments.js";
import { visitorAct } from "../../../ts/src/supportvisit.js";
import { wireEmails } from "../../../ts/src/emailfield.js";
import { wireNotices } from "../../../ts/src/errorbox.js";
import { wireOutLinks } from "../../../ts/src/outlink.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";

declare const DATA: Build;
const STAGES = ["help_page", "help_page_search", "help_page_sections", "help_page_article", "a_table_in_an_article", "it_did_not_help", "how_long_it_takes", "an_answer_to_choose", "help_page_news", "a_checklist", "help_page_questions", "help_page_ticket", "help_page_rating", "help_page_low_rating", "own_tickets", "help_while_writing", "help_page_closed", "help_page_brand", "visitor", "visitor_answered", "choosing_a_time", "time_chosen", "no_time_free", "step_by_step", "all_steps_done", "a_person_comes", "letting_somebody_in", "with_somebody", "asked_to_look", "two_languages", "known_problem", "another_business", "signed_in_only", "website_pages_found", "without_internet"] as const;
type Stage = (typeof STAGES)[number];
const SIZES = { phone: { interface: "phone.touch", width: 390, height: 844, rig: 400 }, tablet: { interface: "tablet.touch", width: 768, height: 1000, rig: 820 }, web: { interface: "computer.pointer", width: 1200, height: 780, rig: 1240 } } as const;
let SIZE: keyof typeof SIZES = "phone";
const S: PanelState & { stage: Stage; ticks: number } = { online: true, fail: false, type: "shop", tier: "pro", country: "", realUser: false, practice: false, dark: false, lang: "en", stage: "help_page", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const WAIT = new PageWait();
setChatPictures(DATA.brand.identity);

/** Monday 4 January 2027 at the business, as a sample. */
const DAY = Math.floor(Date.UTC(2027, 0, 4) / 60_000), at = (h: number, m = 0): number => DAY + h * 60 + m;
const fmt = (x: number, o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat(C.locale(), { ...o, timeZone: "UTC" }).format(x * 60_000);
const look = (): OwpLook => ({ t, esc, lang: W.htmlLang(), rtl: W.dir() === "rtl", dir: W.dir() === "rtl" ? "rtl" : "ltr", num: (n) => new Intl.NumberFormat(C.locale()).format(n), reg: CHAT, when: (x) => fmt(x, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }), dayAt: (x) => fmt(x, { weekday: "long", day: "numeric", month: "short" }),
  chat: { t, icon: (id, cls) => icon(id, cls), chip: (s) => chip(s as UserState), clock: (x) => fmt(x, { hour: "numeric", minute: "2-digit" }), reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches } });
/** A sample logo, drawn here: a basket with two leaves. */
function sampleLogo(): string {
  const c = document.createElement("canvas"); c.width = c.height = 160; const g = c.getContext("2d")!, css = getComputedStyle(document.documentElement), col = (k: string, or: string): string => css.getPropertyValue(k).trim() || or;
  g.fillStyle = col("--on-brand", "white"); g.fillRect(0, 0, 160, 160); g.fillStyle = col("--status-confirmed-text", "green"); g.beginPath(); g.moveTo(24, 78); g.lineTo(136, 78); g.lineTo(118, 134); g.lineTo(42, 134); g.closePath(); g.fill(); g.beginPath(); g.ellipse(62, 52, 26, 12, -0.7, 0, 7); g.ellipse(100, 50, 28, 12, 0.6, 0, 7); g.fill(); return c.toDataURL("image/png");
}
/** A sample of the translation: only the sample's own sentences, taken from the words this page carries; in the real app LynkOmni's own engine answers. */
const SAID = ["sup_is_delivery_late", "ohv_article_hint"] as const, sampleRead = (text: string, from: string, to: string): string | undefined => { const k = SAID.find((x) => W.at(from, x) === text); return k && W.at(to, k); }, other = (): string => (W.htmlLang().startsWith("fr") ? "sw" : "fr");
function sample(): OwpState {
  const lang = W.htmlLang(), D = new OwnHelpDesk("pro", { id: "ama", name: "Ama", langs: [lang] }, { team: t("sud_d_general"), hours: t("ohv_hours"), offset: 0 }, (s) => mask(CHAT, s).text), T0 = at(8);
  D.addArticle("ama", { title: { [lang]: t("sup_is_order_wrong") }, text: { [lang]: t("ohv_article_hint") }, live: true }, T0); D.articles[0]!.files = [{ id: "f1", name: "guide.pdf", size: 240000, state: "safe" }]; D.setOnline("ama", true, T0);
  const ask = (customer: string, name: string, key: string, h: number, m: number): string => { const id = D.open({ customer, name, way: "help_page", text: t(key), lang, at: at(h, m), brand: "main" }).id!; D.assign(at(h, m)); return id; };
  const old = ask("jean", "Jean", "sup_is_order_wrong", 9, 0); D.say("ama", old, t("ohv_article_hint"), at(9, 5), 1); D.solve("ama", old, at(9, 20)); ask("jean", "Jean", "sup_is_delivery_late", 9, 30);
  const L = new OwnLooks("pro", [{ look: { brand: "main", name: "Kivu Fresh Market", colour: "#0F766E", welcome: { [lang]: t("sow_welcome_hint") }, footer: [], address: "", powered: true, assistant: "", team: "Fresh Care" }, more: newOlMore() }]), p = newOwpState(D, L, at(10)); p.two.door = sampleRead; p.account = (u) => (["mia.k", "grace.n", "kofi.a"].includes(u) ? u : ""); p.logos = new Map([["main", sampleLogo()]]); p.me = { id: "jean", name: "Jean" }; p.ticks = owpTicksOf("kivufreshmarket"); return p;
}
let P: OwpState;
const pageAddress = (): string => `shop.lynkomni.com/kivufreshmarket/help${P.article ? `/articles/${P.article}` : P.brand === "main" ? "" : `/${P.brand}`}`;
/** The place, ticket and message shown last: another one starts at its top. */
let SHOWN = "";
function draw(): void {
  const el = $("#screen"), body = el.querySelector(".tbody"), top = body ? body.scrollTop : 0, cal = P.D.hours[0]!.cal, phone = document.querySelector<HTMLElement>(".phone")!, z = SIZES[SIZE];
  P.online = S.online; ownPageBack(look(), P); P.mode = S.dark ? "dark" : "light"; P.hours = `${fmt(DAY + cal.open, { hour: "numeric", minute: "2-digit" })} – ${fmt(DAY + cal.close, { hour: "numeric", minute: "2-digit" })}`;
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  el.innerHTML = `<div class="urlbar">${icon("ui-lock")}<span class="u">${pageAddress()}</span></div><div class="tbody"><div class="twait" data-wait-area data-shape="form">${ownPageHtml(look(), P)}</div></div>`;
  const turned = S.turn ?? "upright"; phone.setAttribute("data-turn", SIZE === "phone" ? turned : "upright"); if (SIZE === "phone") phone.removeAttribute("data-size"); else phone.setAttribute("data-size", SIZE);
  applyLayout(el, SIZE === "phone" ? layoutFor(DEVICES, turnedShape(turned, z)) : layoutFor(DEVICES, z));
  const a = document.getElementById("address"); if (a) a.textContent = pageAddress();
  const now = `${P.brand}:${P.article}:${P.open}:${P.me ? 1 : 0}`, again = el.querySelector(".tbody"); if (again) again.scrollTop = now === SHOWN ? top : 0; SHOWN = now; chatToEnd(el);
  wireNotices(el); wireOutLinks(el, { t: () => t, icon: (id) => DATA.icons[id] ?? "" }); wireEmails(el, { t, onEmail: (_id, v) => { P.ask.email = v; } });
  pageWaiting(WAIT, S, el, t, draw);                                               // PLACEHOLDER UPDATE 83
}
/** The sample helper: a moment after the customer wrote, never while there is no internet. */
function helper(id: string): void {
  const p = P, go = (): void => { if (p !== P) return; if (!S.online) { window.setTimeout(go, 1000); return; } const T = p.D.find(id); if (!T || T.helper !== "ama") return; p.D.say("ama", id, t("ohv_ready_hint", { name: "Jean", number: T.ref }), p.now + 1, T.messages.length); if (!isTyping()) draw(); }; window.setTimeout(go, 2500);
}
const isTyping = (): boolean => !!document.activeElement?.closest("#screen")?.contains(document.activeElement) && document.activeElement!.matches("input, textarea") && (document.activeElement as HTMLInputElement).value !== "";
/** A state of the page, reached by what a customer does. */
function stage(k: Stage): void {
  if (S.stage === "without_internet" || k === "without_internet") { S.online = k !== "without_internet"; panel(); } S.stage = k; P = sample(); const L = look(), lang = W.htmlLang(), jean = P.D.tickets[1]!.id, w = P.looks.now.get("main")!;
  if (k === "help_page_search") { P.find = t("sup_is_order_wrong").split(" ").sort((x, y) => y.length - x.length)[0]!.slice(0, 16); ownPageAct(L, P, "owp:search"); }
  else if (k === "website_pages_found") { P.D.setPage("ama", "", t("sud_t_orders"), "https://shop.example/orders", t("sup_is_order_wrong"), at(8)); P.find = t("sup_is_order_wrong"); ownPageAct(L, P, "owp:search"); }
  else if (k === "known_problem") { P.D.setKnown("ama", "", { text: { [lang]: t("sup_is_delivery_late") }, main: P.D.tickets.find((x) => x.customer !== "jean")?.id ?? jean }, at(10)); }
  else if (k === "another_business") { P.D.tier = "max"; const T = P.D.tickets.find((x) => x.customer === "jean" && x.step === "with_helper")!; P.D.offer("ama", T.id, "goma", "Goma Repairs", at(10)); ownPageAct(L, P, `owp:open:${T.id}`); }
  else if (k === "signed_in_only") { P.D.setBasic("ama", "signed_in", true, at(10)); P.me = null; }
  else if (k === "help_page_sections" || k === "help_page_article" || k === "a_table_in_an_article" || k === "it_did_not_help") {
    const D = P.D, one = D.articles[0]!, steps = t("ohg_hint").split("\n").map((x, i) => `${i + 1}. ${x}`).join("\n"), c = D.setSection("ama", "", { [lang]: t("sud_t_orders") }, at(8)).id!; D.fileArticle("ama", one.id, c, at(8)); const up = D.setSection("ama", "", { [lang]: t("sud_d_general") }, at(8)).id!; D.setAbout("ama", up, { [lang]: t("sow_v_text") }, "", at(8)); D.setAbout("ama", c, { [lang]: t("sup_is_delivery_late") }, up, at(8)); D.setAlso("ama", one.id, [up], at(8)); D.setTop("ama", one.id, true, at(8)); D.addArticle("ama", { title: { [lang]: t("ohg_eg") }, text: { [lang]: steps }, live: true }, at(8));
    const n = D.addPicture("ama", one.id, "sample", { [lang]: t("sow_v_text") }, at(8)).n!; P.pics = new Map([["sample", sampleLogo()]]); D.setArticle("ama", one.id, { title: one.title, text: { [lang]: `## ${t("ohg_eg")}\n${steps}\n[[${n}]]\n[example.com](https://example.com)` } }, at(8)); if (k === "a_table_in_an_article") D.setArticle("ama", one.id, { title: one.title, text: { [lang]: [[t("sud_t_orders"), t("owp_yes"), t("owp_no")], [t("sup_is_delivery_late"), "2", "7"], [t("sup_is_order_wrong"), "1", "14"]].map((r) => `| ${r.join(" | ")} |`).join("\n") } }, at(9)); if (k !== "help_page_sections") ownPageAct(L, P, `owp:read:${one.id}`); if (k === "it_did_not_help") ownPageAct(L, P, `owp:no:${one.id}`);
  }
  else if (k === "how_long_it_takes") { for (let i = 0; i < 6; i += 1) { const id = P.D.open({ customer: `c${i}`, name: "Kofi", way: "chat", text: t("sup_is_order_wrong"), lang, at: at(9, i), brand: "main" }).id!; const x = P.D.find(id)!; x.helper = "ama"; x.step = "with_helper"; P.D.say("ama", id, t("ohv_article_hint"), at(9, 20 + 8 * i), 99); P.D.solve("ama", id, at(9, 21 + 8 * i)); } }
  else if (k === "help_page_news" || k === "a_checklist") {
    const D = P.D, id = D.addArticle("ama", { title: { [lang]: t("ohg_eg") }, text: { [lang]: t("ohg_hint").split("\n").map((x) => `- [ ] ${x}`).join("\n") }, live: true }, at(8)).id!; D.setNews("ama", id, true, at(8)); if (k === "a_checklist") { ownPageAct(L, P, `owp:read:${id}`); P.ticks[id] = [0]; }
  }
  else if (k === "help_page_questions") { w.more.questions = [{ id: "q1", ask: { [lang]: t("sud_t_orders") }, kind: "choice", choices: [t("sup_is_delivery_late"), t("sup_is_order_wrong")], must: true }, { id: "q2", ask: { [lang]: t("olv_q_hint") }, kind: "number", choices: [], must: false, after: { id: "q1", is: t("sup_is_delivery_late") } }]; P.text = t("sup_is_delivery_late"); ownPageAct(L, P, "owp:send"); }
  else if (k === "an_answer_to_choose") { P.D.say("ama", jean, `${t("sow_v_text")}\n( ) ${t("sup_is_delivery_late")}\n( ) ${t("sup_is_order_wrong")}`, at(9, 40), 99); ownPageAct(L, P, `owp:open:${jean}`); }
  else if (k === "help_page_ticket") { P.D.say("ama", jean, t("ohv_ready_hint", { name: "Jean", number: "2101" }), at(9, 40), 1); ownPageAct(L, P, `owp:open:${jean}`); }
  else if (k === "help_page_rating") ownPageAct(L, P, `owp:open:${P.D.tickets[0]!.id}`);
  else if (k === "help_page_low_rating") { P.D.setWhy("ama", "", t("sup_is_delivery_late"), at(8)); P.D.setWhy("ama", "", t("sup_is_order_wrong"), at(8)); ownPageAct(L, P, `owp:open:${P.D.tickets[0]!.id}`); ownPageAct(L, P, "owp:rate:2"); }
  else if (k === "without_internet") { P.online = false; ownPageInput(P, "owp:text", t("sup_is_order_wrong")); ownPageAct(L, P, "owp:send"); ownPageAct(L, P, `owp:open:${jean}`); ownPageSay(P, t("sup_is_order_wrong")); }
  else if (k === "two_languages") { P.D.say("ama", jean, W.at(other(), "ohv_article_hint"), at(9, 40), 1, undefined, other()); ownPageAct(L, P, `owp:open:${jean}`); }
  else if (k === "letting_somebody_in" || k === "with_somebody" || k === "asked_to_look") {
    ownPageAct(L, P, `owp:open:${jean}`); ownPageAct(L, P, "owp:mate"); ownPageInput(P, "owp:mate", "mia.k"); ownPageAct(L, P, "owp:letin");
    if (k === "asked_to_look") { P.open = ""; P.me = { id: "mia.k", name: "Mia" }; }
    else { P.D.comeIn("mia.k", jean, true, "Mia", at(9, 45)); P.D.write("mia.k", jean, t("sup_is_order_wrong"), at(9, 46)); P.now = at(10); if (k === "letting_somebody_in") { ownPageAct(L, P, "owp:mate"); ownPageInput(P, "owp:mate", "grace.n"); } }
  }
  else if (k === "own_tickets") { for (const m of [40, 45, 50]) { const id = P.D.open({ customer: "jean", name: "Jean", way: "help_page", text: t("sud_t_orders"), lang, at: at(9, m), brand: "main" }).id!; if (m !== 50) P.D.customerSolved("jean", id, at(9, m + 2)); } P.which = "solved"; }
  else if (k === "help_while_writing") P.text = t("sup_is_order_wrong");
  else if (k === "help_page_closed") { P.now = at(22); w.more.welcomes = { closed: { [lang]: t("olv_eg_closed") } }; w.more.footer = { ...w.more.footer, preset: 5, contact: "help@example.com" }; }
  else if (k === "help_page_brand") { const id = P.looks.addBrand("main", "Kivu Bakery").id; if (id) { const b = P.looks.now.get(id)!; b.look.colour = "#6D28D9"; b.look.welcome = { [lang]: t("sow_welcome_hint") }; P.brand = id; } }
  else if (k === "choosing_a_time" || k === "time_chosen" || k === "no_time_free") {
    if (k === "no_time_free") for (const h of P.D.people) h.off = true;                                 // nobody with the skill is there this week
    const id = P.D.open({ customer: "jean", name: "Jean", way: "help_page", text: t("sup_is_order_wrong"), lang, at: at(9, 58), brand: "main" }).id!; ownPageAct(L, P, `owp:open:${id}`); ownPageAct(L, P, "owp:time:pick"); if (k === "time_chosen") ownPageAct(L, P, (/owp:time:take-\d+/.exec(ownPageHtml(L, P)) ?? [""])[0]);
  }
  else if (k === "step_by_step" || k === "all_steps_done" || k === "a_person_comes") {
    const w2 = P.looks.now.get("main")!; w2.look.assistant = "Kivu Guide"; w2.more.tone = "warm"; const lines = t("ohg_hint").split("\n");
    P.D.setGuide("ama", "", { name: t("ohg_eg"), kind: "", words: [t("ohg_eg")], steps: [...lines, ...lines].map((x) => ({ text: { [lang]: x }, ask: ohAsks(x) })) }, at(8));
    if (k === "a_person_comes") P.D.setOnline("ama", false, at(9, 57)); const id = P.D.open({ customer: "jean", name: "Jean", way: "help_page", text: t("ohg_eg"), lang, at: at(9, 58), brand: "main" }).id!; ownPageAct(L, P, `owp:open:${id}`);
    for (let i = 0; i < (k === "all_steps_done" ? 4 : 1); i += 1) ownPageAct(L, P, `owp:gyes:${i}`); if (k === "a_person_comes") ownPageAct(L, P, "owp:gperson");
  }
  else if (k.startsWith("visitor")) { P.me = null; if (k === "visitor_answered") { P.ask.text = t("sup_is_delivery_late"); P.ask.email = { text: "name@example.com", valid: true }; visitorAct(P.ask, "sv:send"); } }
  draw();
}
function send(sure: boolean): void {
  const r = prepareSend(CHAT, t, P.draft); if (r.text === "") { document.getElementById("chIn")?.focus(); return; } if (r.found.length && !sure) P.warn = r.found; else if (ownPageSay(P, r.text).ok) { LOG.emit("CustomerWrote", { conversation: P.open }, "server"); helper(P.open); } draw();
}
/** A customer's own file: judged here by its bytes first, so what can never go says why at once, and seen by the helper only after the cloud's check. */
async function sendFile(f: File): Promise<void> {
  const p = P; if (!p.me || !p.open) return; const head = new Uint8Array(await f.slice(0, 64).arrayBuffer()), id = crypto.randomUUID(), ticket = p.open, R = ATTACHMENTS as unknown as AttachmentRegister, max = attachLimitMb(R, "person", p.D.tier), seen = judgeFile(R, f.name, head, f.size, max);
  if (seen.result === "refused") p.msg = { level: "error", text: seen.why === "too_big" ? t("ohv_f_big", { n: look().num(max) }) : t(seen.why === "empty" ? "ohv_f_empty" : "ohv_f_program"), fix: { label: t("ohv_f_add"), act: "ch:attach" } };
  else if (p.D.attach(p.me.id, ticket, { id, name: f.name, size: f.size }, p.now).ok) { const go = (): void => { if (!S.online) { window.setTimeout(go, 1000); return; } p.D.checked(ticket, id, seen.result, p.now); if (p === P && !isTyping()) draw(); }; window.setTimeout(go, 1200); }
  draw();
}
/** Files chosen before asking: judged at once, and sent with the question. */
const ASK: File[] = [];
async function askFile(f: File): Promise<void> {
  const p = P, R = ATTACHMENTS as unknown as AttachmentRegister, max = attachLimitMb(R, "person", p.D.tier), seen = judgeFile(R, f.name, new Uint8Array(await f.slice(0, 64).arrayBuffer()), f.size, max);
  if (seen.result === "refused") p.msg = { level: "error", text: seen.why === "too_big" ? t("ohv_f_big", { n: look().num(max) }) : t(seen.why === "empty" ? "ohv_f_empty" : "ohv_f_program"), fix: { label: t("ohv_f_add"), act: "owp:pickfile" } }; else { ASK.push(f); p.files.push({ name: f.name, size: f.size }); p.msg = null; } draw();
}
/** A choice is drawn once the press that left it is over, and the place stays. */
function drawSoon(): void { window.setTimeout(() => { const id = document.activeElement?.id ?? ""; draw(); if (id) document.getElementById(id)?.focus({ preventScroll: true }); }, 0); }
function act(a: string): void {
  if (a === "owp:pickfile") { document.getElementById("owpAskFile")?.click(); return; } if (a.startsWith("owp:unfile:")) ASK.splice(Number(a.slice(11)), 1);
  if (a.startsWith("owp:artfile:")) { const x = P.D.articles.flatMap((n) => n.files ?? []).find((n) => n.id === a.slice(12)); if (x) sfiSave(x.name, new Blob(["%PDF-1.7 sample"])); return; }      // SANDBOX: the cloud hands over the checked file
  if (a === "ch:attach") { document.getElementById("owpFile")?.click(); return; }
  if (a === "ch:send" || a === "ch:sendmasked") { send(a === "ch:sendmasked"); return; }
  if (a === "ch:edit") { P.warn = []; draw(); document.getElementById("chIn")?.focus(); return; }
  if (a.startsWith("ch:details:")) { const id = a.slice(11); P.details = P.details === id ? "" : id; draw(); return; }
  if (a === "ch:closedetails") { P.details = ""; draw(); return; }
  if (a === "owp:signin") { P.me = { id: "jean", name: "Jean" }; draw(); return; }                                                     // the one account sign-in, already done in this sample
  const had = P.D.tickets.length; if (visitorAct(P.ask, a) || ownPageAct(look(), P, a)) { if (P.D.tickets.length > had) { LOG.emit("CustomerAsked", { conversation: P.open }, "server"); helper(P.open); if (ASK.length) { P.files = []; const m = P.msg; void Promise.all(ASK.splice(0).map(sendFile)).then(() => { if (!P.msg) { P.msg = m; draw(); } }); } } draw(); }
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + `<div class="ctl-extra"><label for="cView">${esc(t("hlp_size"))}</label><select id="cView">${(["phone", "tablet", "web"] as const).map((z) => `<option value="${z}"${z === SIZE ? " selected" : ""}>${esc(t(z === "phone" ? "bd_crop_phone" : z === "web" ? "bd_crop_computer" : "hlp_tablet"))}</option>`).join("")}</select></div>` + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STAGES, (k) => stage((STAGES as readonly string[]).includes(k) ? (k as Stage) : "help_page"));
}
const fit = (): void => { fitToWidth($("#rig"), SIZE === "phone" ? (S.turn === "sideways" ? 800 : Number($("#rig").dataset["width"]) || 400) : SIZES[SIZE].rig); };
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; panel(); stage("help_page");
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("submit", (e) => { e.preventDefault(); act("owp:search"); });
  // typing is kept where the box is drawn from, and the page is never drawn again while a box is being typed in
  document.addEventListener("input", (e) => { const i = e.target as HTMLInputElement, k = i.dataset["in"] ?? ""; if (k === "sv:text") P.ask.text = i.value; else if (k === "chat") P.draft = i.value; else if (k.startsWith("owp:") && i.matches("input:not([type=file]), textarea")) { ownPageInput(P, k, i.value); if (k.startsWith("owp:step:")) owpKeepTicks("kivufreshmarket", P.ticks); if (k === "owp:text") { const el = document.getElementById("owpMay"), h = owpMayHtml(look(), P); if (el && el.innerHTML !== h) el.innerHTML = h; } } });
  document.addEventListener("change", (e) => { const i = e.target as HTMLInputElement, k = i.dataset?.["in"] ?? ""; if (k === "owp:file") { const f = i.files?.[0]; if (f) void sendFile(f); } else if (k === "owp:askfile") { const f = i.files?.[0]; if (f) void askFile(f); } else if ((k.startsWith("owp:q:") || k.startsWith("owp:a:") || k.startsWith("owp:time:")) && i.matches("select") && ownPageInput(P, k, i.value) === "chosen") drawSoon(); });
  $("#panel").addEventListener("change", (e) => {
    const el = e.target as HTMLSelectElement; if (el.id === "cView") { SIZE = el.value as keyof typeof SIZES; draw(); fit(); return; }
    const lang = S.lang; if (panelChange(el, S, DATA)) panel(); if (S.lang !== lang) stage(S.stage); else draw(); fit();
  });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); }, 400); fit();
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);

/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
