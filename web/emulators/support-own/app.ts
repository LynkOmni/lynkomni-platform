/** LynkSupport as a business's own help desk (SUPPORT, 2026-12-25): app.lynkomni.com/support-desk on a person's own phone. Its tickets, set-up
 *  and report come from the working engine ts/src/ownhelp.ts and are drawn only by ts/src/ownhelpview.ts; Your look, the plan and the page
 *  customers see come from ts/src/supportplan.ts and are drawn only by ts/src/supportownview.ts. */
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, pageWaiting, panelChange, panelHtml, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { pfFix, pfRead } from "../../../ts/src/picturefile.js";
import type { PfRead } from "../../../ts/src/picturefile.js";
import { brandMark } from "../../../ts/src/brand.js";
import type { SpLook, SpTier } from "../../../ts/src/supportplan.js";
import { supportMail, supportSite, newSowState, supportLookAct, supportLookInput, supportOwnAct, sowPicKey, supportOwnHtml, supportOwnInput } from "../../../ts/src/supportownview.js";
import type { SowTab, SowView } from "../../../ts/src/supportownview.js";
import { SUPPORT_PLANS } from "../../../ts/src/supportplans.generated.js";
import { alertRing } from "../../../ts/src/alertcard.js";
import { SOUNDS } from "../../../ts/src/sounds.generated.js";
import { loadPrefs } from "../../../ts/src/soundprefs.js";
import { OwnHelpDesk, ohAsks, ohStrict } from "../../../ts/src/ownhelp.js";
import { oatAdd } from "../../../ts/src/ownarticle.js";
import { newOhvState, ohvKeep, ownDeskAct, ownDeskActs, ownDeskArticleFile, ownDeskBack, ownDeskFile, ownDeskHtml, ownDeskInput, ownDeskKey, ownDeskMove, ownDeskSay, ownDeskTabs } from "../../../ts/src/ownhelpview.js";
import type { OhvLook } from "../../../ts/src/ownhelpview.js";
import { otcFoundHtml } from "../../../ts/src/owntouchview.js";
import { newOwpState, owpMayHtml, ownPageAct, ownPageHtml, ownPageInput, ownPageSay } from "../../../ts/src/ownpageview.js";
import type { OwpLook, OwpState } from "../../../ts/src/ownpageview.js";
import { CHAT } from "../../../ts/src/chat.generated.js";
import { mask } from "../../../ts/src/chat.js";
import { ATTACHMENTS } from "../../../ts/src/attachments.generated.js";
import { attachLimitMb, judgeFile } from "../../../ts/src/attachments.js";
import type { AttachmentRegister } from "../../../ts/src/attachments.js";
import { chatToEnd, prepareSend, setChatPictures } from "../../../ts/src/chatview.js";
import { visitorAct } from "../../../ts/src/supportvisit.js";
import { olForms, olLogoColour, olNearest } from "../../../ts/src/ownlook.js";
import { olvPrintHtml } from "../../../ts/src/ownlookview.js";
import { printPage } from "../../../ts/src/outputs.js";
import { wireEmails } from "../../../ts/src/emailfield.js";
import { wireNotices } from "../../../ts/src/errorbox.js";
import { wireOutLinks } from "../../../ts/src/outlink.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";

declare const DATA: Build;
const STAGES = ["desk", "bringing_things_over", "a_file_with_faults", "old_tickets", "two_languages", "without_internet", "a_time_was_chosen", "step_by_step_help", "new_step_by_step", "a_path_with_branches", "own_statuses", "after_the_steps", "how_it_speaks", "ticket_open", "writing_an_article", "an_article_customers_read", "articles_to_approve", "an_article_from_a_ticket", "missing_articles", "labels_on_a_ticket", "a_field_to_fill", "own_ticket_fields", "a_rule_with_conditions", "on_a_break", "telling_a_colleague", "taking_words_out", "what_happens_now", "several_forms", "choosing_a_form", "email_as_a_way_in", "a_ticket_by_email", "put_aside", "merging_two", "changing_a_ticket", "several_at_once", "for_somebody", "ready_forms", "starting_from_a_ready_form", "a_form_to_send", "a_form_was_sent", "fields_after_an_answer", "a_rule_as_it_was", "off_shift_by_itself", "for_the_whole_desk", "a_wrong_network", "forgetting_a_customer", "a_known_problem", "steps_for_the_helper", "a_contract_by_number", "kinds_of_record", "a_record", "what_a_ticket_is_about", "handing_to_another_business", "no_such_desk", "waiting_for_their_yes", "articles_to_read_again", "an_article_for_helpers", "a_text_used_in_many", "articles_beside_a_ticket", "saying_what_is_wrong", "pinned_messages", "changing_a_note", "an_answer_to_take_back", "links_to_other_programs", "a_link", "sent_on_by_a_colleague", "an_email_came_back", "solved_ones_like_it", "finding_an_action", "copying_a_view", "several_steps_with_one_press", "one_press_on_a_ticket", "tickets_one_follows", "following_a_ticket", "times_after_the_first_answer", "ready_answers_of_ones_own", "a_list_under_headings", "after_sending", "who_did_what", "ticket_late", "someone_wrote", "passing_on", "linking", "answer_them_all", "answer_by_language", "the_board", "a_promise_of_ones_own", "kept_from_someone", "somebody_is_ill", "two_problems_in_one", "first_time_falls", "asked_by_a_team", "asking_for_a_yes", "asked_for_a_yes", "reading_a_solved_one", "files_on_a_ticket", "a_picture_large", "an_answer_with_signs", "a_file_on_its_way", "a_held_file", "a_program_refused", "helpers_view", "people", "opening_hours", "ready_answers", "help_articles", "automatic_work", "over_the_limit", "change_a_person", "still_used", "about_to_remove", "waits_for_a_yes", "report", "own_report", "own_report_form", "days_and_advice", "plan_without_reports", "trying_changes", "a_copy_tried", "a_copy_went_live", "own_roles", "company_sign_in", "stricter_rules", "second_person", "why_you_open_it", "finding_tickets", "a_view_for_the_team", "asking_an_expert", "outside_partners", "asking_a_partner", "what_a_partner_sees", "what_your_lead_wrote", "times_by_customer", "a_contract", "look_free", "look_plus", "look_logo", "look_logo_refused", "look_ready", "look_colours", "look_words", "look_welcomes", "look_two_versions", "look_footer", "look_button", "look_letters", "look_sounds", "look_layout", "look_saved_looks", "look_dark_and_feet", "look_own_icon", "look_own_email", "look_own_email_on", "look_poster", "look_assistant", "look_foot_pictures", "look_own_rating", "look_own_order", "look_like_another", "look_words_wait", "look_words_to_read", "look_questions", "look_rating", "look_code", "own_web_address", "own_web_address_on", "look_mistakes", "look_planned", "two_brands", "name_taken", "unreadable_colour", "plan_free", "plan_trying_pro", "plan_near_limit", "plan_over", "plan_moving_down", "customer_page", "help_page_search", "help_page_questions", "help_page_ticket", "help_page_form", "help_page_known_problem", "help_page_signed_in_only", "help_page_another_business", "help_page_article_files", "help_page_long_article", "help_page_no_files", "help_page_rating", "visitor_answered", "visitor_account", "sections_in_sections", "old_addresses", "rules_in_their_order", "report_of_one_channel", "silence_ends_a_ticket", "a_rule_asks_a_team", "an_article_that_did_not_help", "website_pages", "a_website_page", "in_short", "writing_in_short", "where_a_team_is_used", "not_a_real_question", "taken_out"] as const;
type Stage = (typeof STAGES)[number];
const S: PanelState & { stage: Stage; ticks: number } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", stage: "desk", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const WAIT = new PageWait();
const sample = (): SpLook => ({ brand: "main", name: "Kivu Fresh Market", colour: "#0F766E", welcome: { [W.htmlLang()]: t("sow_welcome_hint") }, footer: [], address: "", powered: true, assistant: "" });
let V = newSowState("free", { brand: "main", name: "Kivu Fresh Market", colour: "#0F766E", welcome: {}, footer: [], address: "", powered: true, assistant: "" });

/** The desk's working day (samples). Its clock is Monday 4 January 2027, and every step below is made by the engine itself. */
const DAY = Math.floor(Date.UTC(2027, 0, 4) / 60_000), NAME = "Kivu Fresh Market";
const at = (h: number, m = 0): number => DAY + h * 60 + m;
setChatPictures(DATA.brand.identity);
const fmt = (x: number, o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat(C.locale(), { ...o, timeZone: "UTC" }).format(x * 60_000);
const olook = (): OhvLook => ({ countries: DATA.packOrder.filter((x) => /^[A-Z]{2}$/.test(x)), t, esc, lang: W.htmlLang(), dir: W.dir(), reg: CHAT, business: NAME, num: (n) => new Intl.NumberFormat(C.locale()).format(n), when: (x) => fmt(x, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }),
  chat: { t, icon: (id, cls) => icon(id, cls), chip: (s) => chip(s as UserState), clock: (x) => fmt(x, { hour: "numeric", minute: "2-digit" }), reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches } });
/** A sample of the translation: only the sample's own sentences, taken from the words this page carries; in the real app LynkOmni's own engine answers. */
const SAID = ["sup_is_delivery_late", "ohv_article_hint"] as const, sampleRead = (text: string, from: string, to: string): string | undefined => { const k = SAID.find((x) => W.at(from, x) === text); return k && W.at(to, k); }, other = (): string => (W.htmlLang().startsWith("fr") ? "sw" : "fr");
function working(tier: SpTier, me = "ama"): ReturnType<typeof newOhvState> {
  const lang = W.htmlLang(), D = new OwnHelpDesk(tier, { id: "ama", name: "Ama", langs: [lang] }, { team: t("sud_d_general"), hours: t("ohv_hours"), offset: 0 }, (s) => mask(CHAT, s).text), T0 = at(8);
  const pay = D.addTeam("ama", { name: t("sud_d_payments") }, T0).id ?? "t1"; D.addPerson("ama", { id: "ben", name: "Ben", role: "helper", teams: ["t1", pay].filter((x, i, l) => l.indexOf(x) === i), langs: [lang] }, T0);
  D.addKind("ama", { name: t("sud_t_orders"), team: "t1", words: [t("sup_is_delivery_late"), t("sup_is_order_wrong")] }, T0); D.addReady("ama", { title: t("sup_is_delivery_late"), text: { [lang]: t("ohv_ready_hint", { name: "{name}", number: "{number}" }) } }, T0);
  D.addArticle("ama", { title: { [lang]: t("sup_is_order_wrong") }, text: { [lang]: t("ohv_article_hint") }, live: true }, T0); for (const a of D.articles) { a.live = true; delete a.wait; } D.addRule("ama", { when: "late", words: [], then: "tell_lead", value: "" }, T0);
  D.setOnline(me === "ben" ? "ama" : "ben", false, T0); D.setOnline(me, true, T0);
  const ask = (name: string, key: string, h: number, m = 0): string => D.open({ customer: name.toLowerCase(), name, way: "chat", text: t(key), lang, at: at(h, m) }).id!;
  const old = ask("Grace", "sup_is_order_wrong", 9); D.assign(at(9)); D.say(me, old, t("ohv_article_hint"), at(9, 5), 1); D.solve(me, old, at(9, 20)); D.rate("grace", old, 5);
  ask("Jean", "sup_is_delivery_late", 9, 30); D.assign(at(9, 31)); ask("Kofi", "sup_is_order_wrong", 9, 50); const O2 = newOhvState(D, me, at(10)); O2.two.door = sampleRead; O2.other = (u) => (u === "goma.repairs" ? { to: "goma", name: "Goma Repairs" } : null); O2.move.account = (u) => (["lea.m", "zoe_9", "kofi.a"].includes(u) ? u : ""); O2.move.here = () => D.people.map((p) => p.id);
  O2.mail = { addresses: [{ brand: NAME, address: "kivu.fresh+help@in.lynkomni.com" }], days: 30, aside: [{ id: 2, from: "jean@example.com", subject: t("sup_is_order_wrong"), text: "", why: "automatic", at: olook().when(at(9, 40)) }, { id: 1, from: "news@example.org", subject: "", text: "Example News", why: "list", at: olook().when(at(8, 15)) }] }; return O2;
}
let O = working("plus");
/** A sample of six weeks at a desk on this plan: more questions on Mondays, refunds that another team solves, a language nobody speaks and evenings. */
function busy(tier: SpTier): ReturnType<typeof newOhvState> {
  const st = working(tier), D = st.D, T0 = at(8); if (D.person("ben")) D.setOnline("ben", true, T0 - 60 * 1440); const pay = D.teams.find((x) => x.id !== "t1")?.id ?? "t1", lang = W.htmlLang(), money = D.addKind("ama", { name: t("sud_d_payments"), team: "t1", words: ["refund"] }, T0).id!, days = 42, seen = D.tickets.splice(0);
  for (let d = days; d > 0; d--) { const day = T0 - d * 1440, week = ((Math.floor(day / 1440) + 3) % 7) + 1; for (let i = 0; i < (week === 7 ? 0 : week === 1 ? 14 : 5 + (d % 4)); i++) { const m = day + 60 + i * 37 + (i % 6 === 5 ? 540 : 0), who = `c${d}-${i}`, q = i % 3 === 0; const id = D.open({ customer: who, name: "Kofi", way: i % 4 === 1 ? "email" : "chat", text: t(q ? "sud_d_payments" : "sup_is_delivery_late"), lang: i % 7 === 6 ? "pt" : lang, at: m, brand: "main", kind: q ? money : D.kinds[0]!.id, origin: who }).id!; D.assign(m); const h = D.find(id)!.helper; if (!h) continue; let by = h; if (q && pay !== "t1") { D.pass(h, id, pay, t("sud_t_orders"), m + 1); D.assign(m + 1); by = D.find(id)!.helper ?? ""; } if (by) { D.say(by, id, t("ohv_article_hint"), m + 9, 9); D.solve(by, id, m + 25); D.rate(who, id, i % 5 === 4 ? 3 : 5); } } D.close(day + 1430); }
  D.tickets.push(...seen); D.setReport("ama", "", { name: t("ohv_team"), split: "team", figures: ["tickets", "in_time", "stars"], every: tier === "max" ? "week" : "", to: tier === "max" ? ["ama"] : [] }, st.now); return st;
}
const DESK_WORDS: Readonly<Record<string, string>> = { work: "ohv_work", setup: "ohv_setup", report: "ohv_report" };
const deskTabs = (): { id: SowTab; label: string }[] => ownDeskTabs(O).map((id) => ({ id, label: DESK_WORDS[id]! }));

/** The help page as its customers use it, on the very desk above; a sample customer or somebody without an account. */
let P: OwpState | null = null;
const plook = (): OwpLook => ({ ...sview(), ...olook(), dayAt: (x) => fmt(x, { weekday: "long", day: "numeric", month: "short" }) });
function helpPage(): OwpState { if (!P || P.D !== O.D || P.looks !== V.looks) { P = newOwpState(O.D, V.looks, O.now); P.me = { id: "jean", name: "Jean" }; P.account = (u) => (["mia.k", "grace.n"].includes(u) ? u : ""); } if (!V.looks.now.has(P.brand)) P.brand = "main"; Object.assign(P, { now: O.now, mode: V.mode, online: S.online, hours: V.hours, ask: V.ask, pics: new Map([...O.pics].filter(([k]) => !UNSEEN.has(k))), logos: new Map([...V.logos].filter(([, x]) => !x.wait).map(([k, x]) => [k, x.src])) }); return P; }
const pagePath = (brand = P?.brand ?? "main"): string => `/kivufreshmarket/help${brand === "main" ? "" : `/${brand}`}`;
const pageAddress = (): string => { const own = V.sites.get(P?.brand ?? "main"), more = P?.article ? `/articles/${P.article}` : ""; return own?.on ? `${own.host}${more}` : `shop.lynkomni.com${more ? `/kivufreshmarket/help${more}` : pagePath()}`; };
function pageTab(): string {
  const p = helpPage(), way = (act: string, label: string, on: boolean): string => `<button type="button" class="ohv-day" data-act="${act}" aria-pressed="${on}" dir="auto">${esc(label)}</button>`, brands = [...V.looks.now.values()];
  return `<section class="sup-card"><p><strong>${esc(t("owp_as"))}</strong></p><div class="ohv-days ohr-wide" role="group" aria-label="${esc(t("owp_as"))}">${way("pg:me:1", "Jean", p.me !== null)}${way("pg:me:0", t("owp_visitor"), p.me === null)}</div>${brands.length > 1 ? `<div class="ohv-days ohr-wide" role="group" aria-label="${esc(t("ohv_brand"))}">${brands.map((b) => way(`pg:brand:${b.look.brand}`, b.look.name, b.look.brand === p.brand)).join("")}</div>` : ""}<div class="ohv-days ohr-wide" role="group">${way("sow:mode:light", t("sow_light"), V.mode === "light")}${way("sow:mode:dark", t("sow_dark"), V.mode === "dark")}</div></section>${ownPageHtml(plook(), p)}`;
}

/** A sample logo, drawn here: a basket with two leaves. */
/** The same drawing as a file, so that a sample picture really opens. */
function samplePicture(): Blob { const b = atob(sampleLogo().split(",")[1]!); return new Blob([Uint8Array.from(b, (x) => x.charCodeAt(0))], { type: "image/png" }); }
function sampleLogo(): string {
  const c = document.createElement("canvas"); c.width = c.height = 160; const g = c.getContext("2d")!, css = getComputedStyle(document.documentElement), col = (k: string, or: string): string => css.getPropertyValue(k).trim() || or;
  g.fillStyle = col("--on-brand", "white"); g.fillRect(0, 0, 160, 160); g.fillStyle = col("--status-confirmed-text", "green"); g.beginPath(); g.moveTo(24, 78); g.lineTo(136, 78); g.lineTo(118, 134); g.lineTo(42, 134); g.closePath(); g.fill(); g.beginPath(); g.ellipse(62, 52, 26, 12, -0.7, 0, 7); g.ellipse(100, 50, 28, 12, 0.6, 0, 7); g.fill(); return c.toDataURL("image/png");
}
/** A sample badge, drawn here: a round seal with a tick. */
function sampleBadge(): string {
  const c = document.createElement("canvas"); c.width = c.height = 160; const g = c.getContext("2d")!, css = getComputedStyle(document.documentElement), col = (k: string, or: string): string => css.getPropertyValue(k).trim() || or;
  g.fillStyle = col("--on-brand", "white"); g.fillRect(0, 0, 160, 160); g.fillStyle = col("--status-accepted-text", "navy"); g.beginPath(); g.arc(80, 80, 60, 0, 7); g.fill(); g.strokeStyle = col("--on-brand", "white"); g.lineWidth = 12; g.lineCap = g.lineJoin = "round"; g.beginPath(); g.moveTo(54, 82); g.lineTo(73, 101); g.lineTo(108, 62); g.stroke(); return c.toDataURL("image/png");
}
/** A chosen logo: checked on the device by every rule; the cloud's scan comes a moment later (a sample of it here), and customers see it only after that. */
let PIC: PfRead | null = null;
function logoCame(r: PfRead): void {
  const b = sowPicKey(V), had = V.logos.get(b); PIC = r; if (r.problems.length) { V.logos.set(b, { src: had?.src ?? "", wait: false, problems: r.problems, held: r.src, name: r.name }); draw(); return; }
  const v = V; v.logos.set(b, { src: r.src, wait: true, problems: [], held: "", name: r.name }); draw(); const go = (): void => { if (!S.online) { window.setTimeout(go, 1000); return; } const x = v.logos.get(b); if (x?.src === r.src) { x.wait = false; if (V === v) drawSoon(); } }; window.setTimeout(go, 1500);
}
/** The colour that stands out in the logo becomes the main colour: exactly on Plus and up, the nearest ready one on Free. Read on this device only. */
function logoColour(): void {
  const src = V.logos.get(V.now.brand)?.src, im = new Image(); if (!src) return; im.onload = () => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d", { willReadFrequently: true }); if (!x) return; x.drawImage(im, 0, 0, 64, 64); const got = olLogoColour(x.getImageData(0, 0, 64, 64).data); if (got) supportOwnAct(V, `sow:colour:${V.tier === "free" ? olNearest(got) : got}`); draw(); }; im.src = src;
}
/** A picture for an article: every rule on the device first, then the cloud's scan (a sample of it here); customers see it only after that. */
const UNSEEN = new Set<string>(); let ARTPIC: PfRead | null = null;
function articlePic(r: PfRead): void {
  ARTPIC = r; O.badPic = r.problems; if (r.problems.length) { draw(); return; } putPic(r.src, "", O.shows.trim()); draw();
}
function putPic(src: string, id: string, shows: string): void {
  const st = O, key = id || crypto.randomUUID(), x = st.D.addPicture(st.me, st.edit, key, { [W.htmlLang()]: shows }, st.now); if (!x.ok) { st.msg = { level: "info", text: t("ohv_full", { n: olook().num(x.limit ?? 0) }) }; return; }
  st.pics.set(key, src); UNSEEN.add(key); st.shows = ""; st.f["text"] = oatAdd(st.f["text"] ?? "", "picture", "", x.n); st.msg = { level: "info", text: t("bd_me_wait") }; const go = (): void => { if (!S.online) { window.setTimeout(go, 1000); return; } UNSEEN.delete(key); }; window.setTimeout(go, 1500);
}
function logoAct(a: string): void {
  if (a === "colour") { logoColour(); return; }
  if (a === "pick") document.getElementById("sowLogo")?.click(); else if (a === "drop") { V.logos.delete(sowPicKey(V)); draw(); }
  else if (a === "ask" && PIC) { const b = sowPicKey(V); V.logos.set(b, { src: V.logos.get(b)?.src ?? "", wait: true, problems: [], held: "", name: PIC.name }); draw(); } else if (PIC) pfFix("logo", a, PIC, [], logoCame);
}
/** What the page's parts are drawn with. */
const sview = (): SowView => { const num = new Intl.NumberFormat(C.locale()); return { t, esc, lang: W.htmlLang(), num: (n) => num.format(n), rtl: W.dir() === "rtl", day: (x) => fmt(Date.parse(`${x}T00:00:00Z`) / 60_000, { day: "numeric", month: "long", year: "numeric" }) }; };
function page(): string {
  const cal = O.D.hours[0]!.cal; V.clock = O.now; V.warn = O.D.strict.warn; V.looks.tick(O.now); V.hours = `${fmt(DAY + cal.open, { hour: "numeric", minute: "2-digit" })} – ${fmt(DAY + cal.close, { hour: "numeric", minute: "2-digit" })}`; V.page = `https://shop.lynkomni.com${pagePath(V.now.brand)}`; const own = V.sites.get(V.now.brand); if (own?.on) V.page = "https:" + `//${own.host}/`;
  V.online = S.online; O.online = S.online; V.me = O.me; V.names = new Map(O.D.people.map((p) => [p.id, p.name])); V.clock = O.now; O.brands = [...V.looks.now.values()].map((w) => ({ id: w.look.brand, name: w.look.name, ...(w.look.team ? { team: w.look.team } : {}), forms: (l: string) => olForms(w.more, l, t("olv_q")) })); const logo = brandMark(DATA.brand.places, "web-header", S.dark, "tlogo", 96);
  return `<div class="urlbar">${icon("ui-lock")}<span class="u">${V.tab === "page" ? pageAddress() : "app.lynkomni.com/support-desk"}</span></div><div class="tbody">
    <div class="thead">${logo}</div><h1>${esc(t("sow_heading"))}</h1>
    <div class="twait" data-wait-area data-shape="form">${supportOwnHtml(sview(), V, { tabs: deskTabs(), html: (id) => ownDeskHtml(olook(), O, id as "work" | "setup" | "report"), page: pageTab })}</div>${appShortFooter(C)}</div>`;
}
/** The page, ticket and message shown last: another one, or a new message, starts at its top. */
let SHOWN = "";
function draw(): void {
  O.online = S.online; ownDeskBack(olook(), O, Date.now());
  const el = $("#screen"), body = el.querySelector(".tbody"), top = body ? body.scrollTop : 0;
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = page();
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned);   // TURN UPDATE 76.8
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  const a = document.getElementById("address"); if (a) a.textContent = V.tab === "page" ? pageAddress() : "app.lynkomni.com/support-desk";
  const again = el.querySelector(".tbody"); const now = `${V.tab}:${V.tab === "page" ? P?.open : O.open}:${O.msg ? "said" : ""}`; if (again) again.scrollTop = now === SHOWN || !O.msg && now === SHOWN.replace("said", "") ? top : 0; SHOWN = now; chatToEnd(el);
  wireNotices(el); wireOutLinks(el, { t: () => t, icon: (id) => DATA.icons[id] ?? "" }); wireEmails(el, { t, onEmail: (id, v) => { if (id === "sowMail") V.mailText = v.text; else if (id === "ohbMail") { if (O.h.ask) O.h.ask.email = v; } else V.ask.email = v; } });
  pageWaiting(WAIT, S, el, t, draw);                                               // PLACEHOLDER UPDATE 83
}
/** A state of the page for review, made by the engine's own steps. */
function stage(k: Stage): void {
  if (S.stage === "without_internet" || k === "without_internet") { S.online = k !== "without_internet"; panel(); } S.stage = k; const tier: SpTier = k === "look_free" || k === "plan_free" ? "free" : k === "plan_moving_down" ? "max" : "plus"; V = newSowState(tier, sample()); O = working(tier, k === "helpers_view" ? "ben" : "ama");
  V.used = { helpers: 2, tickets_a_month: 41, assistant_solves_a_month: 12, teams: 1, ready_answers: 8, articles: 6, brands: 1 };
  if (k.startsWith("look") || k === "name_taken" || k === "unreadable_colour") {
    if (k === "name_taken") { V.now.name = "LynkSupport"; supportOwnAct(V, "sow:save"); }
    if (k === "unreadable_colour") V.now.colour = "#FFF59D";
    if (k === "look_plus") { V.now.powered = false; V.now.assistant = "Kivu Guide"; supportOwnAct(V, "sow:save"); }
    if (k === "look_logo") { V.logos.set("main", { src: sampleLogo(), wait: false, problems: [], held: "", name: "logo.png" }); V.now.team = "Fresh Care"; supportOwnAct(V, "sow:save"); }
    if (k === "look_logo_refused") { const c = document.createElement("canvas"); c.width = 60; c.height = 40; c.toBlob((b) => { if (b && S.stage === k) pfRead("logo", b, "logo.png", [], logoCame); }); }
    if (!["look_free", "look_plus", "look_logo", "look_logo_refused"].includes(k)) lookStage(k);
  } else if (k.startsWith("own_web_address")) { V.tab = "look"; V.tier = V.looks.tier = V.more.tier = "pro"; V.siteText = "help.example.com"; for (const x of k === "own_web_address" ? ["ask", "check"] : ["ask", "check", "check"]) { supportOwnAct(V, `sow:site:${x}`); siteCloud(); } } else if (k === "two_brands") { V.tier = "pro"; O = working("pro"); supportOwnAct(V, "sow:addbrand"); supportOwnInput(V, W.htmlLang(), "sow:brandname", "Kivu Bakery"); supportOwnAct(V, "sow:addbrand:yes"); }
  else if (deskStage(k)) { /* one of the desk's own pages */ } else V.tab = k.startsWith("plan") ? "plan" : "page";
  if (k.startsWith("help_page")) helpStage(k); else if (k.startsWith("visitor")) helpPage().me = null;
  if (k === "plan_trying_pro") { V.tier = V.looks.tier = "free"; supportOwnAct(V, "sow:trial"); trialCloud(); }
  if (k === "plan_near_limit") Object.assign(V.used, { helpers: 5, tickets_a_month: 1720 });
  if (k === "plan_over") Object.assign(V.used, { helpers: 5, tickets_a_month: 2140 });
  if (k === "plan_moving_down") { Object.assign(V.used, { helpers: 80, tickets_a_month: 2500, teams: 12, brands: 3 }); V.open = 900; V.other = "plus"; }
  if (k === "visitor_answered" || k === "visitor_account") { V.ask.text = k === "visitor_account" ? "LOCASE-2101-7710-0042" : t("sup_text_hint"); V.ask.email = { text: "name@example.com", valid: true }; visitorAct(V.ask, "sv:send"); }
  draw();
}
/** A sample of articles: one with a piece of text used in many and a file, and one for the helpers only. */
function libraryOf(o: ReturnType<typeof newOhvState>): { D: OwnHelpDesk; lang: string } {
  const D = o.D, lang = W.htmlLang().split("-")[0]!, a = D.articles[0]!; D.setBlock("ama", "", t("ohv_hours"), { [lang]: V.hours || "08:00 – 18:00" }, at(8)); a.text = { [lang]: `${Object.values(a.text)[0]!}\n\n${t("ohv_hours")}: {{${t("ohv_hours")}}}` };
  a.files = [{ id: "f1", name: "guide.pdf", size: 240000, state: "safe" }]; o.files.set("f1", new Blob(["%PDF-1.7 sample"], { type: "application/pdf" })); const b = D.addArticle("ama", { title: { [lang]: t("sup_is_order_wrong") }, text: { [lang]: t("ohg_hint") }, live: true }, at(8)).id!; D.showArticle("ama", b, true, at(8)); D.setReaders("ama", b, "team", at(8)); D.setCheck("ama", b, 6, at(8)); return { D, lang };
}
/** A help page with questions of its own, which a helper can also send in a ticket. */
function formLook(): void {
  V.looks.tier = "pro"; const lang = W.htmlLang(), w = structuredClone(V.looks.now.get("main")!); w.more.questions = [{ id: "q1", ask: { [lang]: t("sud_t_orders") }, kind: "choice", choices: [t("sup_is_delivery_late"), t("sup_is_order_wrong")], must: true }, { id: "q2", ask: { [lang]: t("olv_q_hint") }, kind: "number", choices: [], must: false, after: { id: "q1", is: t("sup_is_order_wrong") } }]; V.looks.save(w); V.more.more = structuredClone(w.more);
}
/** The help page's own pages, each reached by what a customer does. */
function helpStage(k: Stage): void {
  const p = helpPage(), L = plook(), lang = W.htmlLang(); V.tab = "page";
  if (k === "help_page_search") { p.find = t("sup_is_order_wrong").split(" ").sort((x, y) => y.length - x.length)[0]!.slice(0, 16); ownPageAct(L, p, "owp:search"); }
  else if (k === "help_page_questions") { V.tier = O.D.tier = "pro"; V.looks.tier = "pro"; const w = structuredClone(V.looks.now.get("main")!); w.more.questions = [{ id: "q1", ask: { [lang]: t("sud_t_orders") }, kind: "choice", choices: [t("sup_is_delivery_late"), t("sup_is_order_wrong")], must: true }, { id: "q2", ask: { [lang]: t("olv_q_hint") }, kind: "number", choices: [], must: false, after: { id: "q1", is: t("sup_is_delivery_late") } }]; V.looks.save(w); V.more.more = structuredClone(w.more); p.text = t("sup_is_delivery_late"); ownPageAct(L, p, "owp:send"); }
  else if (k === "help_page_ticket") { const id = O.D.tickets.find((x) => x.customer === "jean")!.id; ownDeskAct(olook(), O, `ohv:open:${id}`); ownDeskSay(olook(), O, t("ohv_ready_hint", { name: "Jean", number: "2101" })); O.open = ""; ownPageAct(L, p, `owp:open:${id}`); }
  else if (k === "help_page_form") { V.tier = O.D.tier = "pro"; V.looks.tier = "pro"; formLook(); draw(); const id = O.D.tickets.find((x) => x.customer === "jean")!.id; ownDeskAct(olook(), O, `ohv:open:${id}`); ownDeskAct(olook(), O, "ohb:form:_all"); O.open = ""; ownPageAct(L, p, `owp:open:${id}`); ownPageInput(p, "owp:a:q1", t("sup_is_order_wrong")); }
  else if (k === "help_page_known_problem") { const j = O.D.tickets.find((x) => x.customer === "kofi")!.id; O.D.tier = V.tier = "pro"; O.D.setKnown("ama", "", { text: { [lang]: t("sup_is_delivery_late") }, main: j }, O.now); }
  else if (k === "help_page_another_business") { O.D.tier = V.tier = "max"; const id = O.D.tickets.find((x) => x.customer === "jean")!.id; O.D.offer("ama", id, "goma", "Goma Repairs", O.now); ownPageAct(L, p, `owp:open:${id}`); }
  else if (k === "help_page_long_article") { const { D } = libraryOf(O), h = t("ohg_hint").split("\n"); D.articles[0]!.text = { [lang]: [t("sud_t_orders"), t("sup_is_delivery_late"), t("ohv_hours")].map((x, i) => `## ${x}\n${h[i % h.length]}`).join("\n\n") }; D.setReaders("ama", D.articles[1]!.id, "", at(8)); p.article = D.articles[0]!.id; }
  else if (k === "help_page_no_files") { O.D.setBasic("ama", "files", "none", O.now); }
  else if (k === "help_page_article_files") { const { D } = libraryOf(O); p.article = D.articles[0]!.id; }
  else if (k === "help_page_signed_in_only") { O.D.setBasic("ama", "signed_in", true, O.now); p.me = null; }
  else if (k === "help_page_rating") { const g = O.D.tickets.find((x) => x.customer === "grace")!; g.stars = null; p.me = { id: "grace", name: "Grace" }; ownPageAct(L, p, `owp:open:${g.id}`); }
}
/** Every part of Your look, filled in the way a person fills it. */
function lookStage(k: Stage): void {
  const L = sview(), say = (box: string, x: string): void => { supportLookInput(L, V, `olv:${box}`, x); }, part = (x: string): void => say("part", x), press = (a: string): void => { supportLookAct(L, V, a); };
  if (k === "look_layout") { V.tier = V.looks.tier = V.more.tier = "pro"; part("layout"); press("olv:layout:3"); }
  else if (k === "look_saved_looks") { V.tier = V.looks.tier = V.more.tier = "max"; part("ready"); press("olv:ready:4"); part("looks"); for (const n of [t("ohr_month"), t("ohr_week")]) { V.lookName = n; supportOwnAct(V, "sow:keeplook"); V.now.colour = "#B45309"; } V.lookName = t("ohr_month"); supportOwnAct(V, "sow:keeplook"); }
  else if (k === "look_dark_and_feet") { V.tier = V.looks.tier = V.more.tier = "max"; V.mode = "dark"; part("colours"); say("dark_main", "#B45309"); say("dark_button", "#1D4ED8"); part("footer"); press("olv:footer:7"); say("contact", "help@example.com"); say("links", "https://example.com/returns"); supportLookInput(L, V, "olv:columns", "", true); press("olv:foot"); say("fpage0", "/shop*"); say("fpreset0", "1"); }
  else if (k === "look_own_icon") { V.tier = V.looks.tier = V.more.tier = "pro"; part("chat"); press("olv:chat:3"); press("olv:size:large"); V.logos.set(sowPicKey(V), { src: sampleLogo(), wait: false, problems: [], held: "", name: "icon.png" }); }
  else if (k === "look_own_email" || k === "look_own_email_on") { V.tier = V.looks.tier = V.more.tier = "pro"; V.mailText = "help@kivufresh.example"; for (const x of ["ask", "check", ...(k === "look_own_email_on" ? ["check"] : [])]) { supportOwnAct(V, `sow:mail:${x}`); mailCloud(); } }
  else if (k === "look_ready") { part("ready"); press("olv:ready:3"); }
  else if (k === "look_colours") { V.tier = "pro"; part("colours"); say("second", "#1D4ED8"); say("message", "#B45309"); }
  else if (k === "look_welcomes" || k === "look_two_versions") {
    V.tier = k === "look_welcomes" ? "pro" : "max"; V.looks.tier = V.tier; V.more.tier = V.tier; part("greets"); press("olv:greet"); say("gpage0", "/prices"); say("gwords0", t("olv_btn_hint"));
    if (k === "look_welcomes") { press("olv:greet"); say("gpage1", "/shop*"); say("gwho1", "back"); say("gwords1", t("sow_welcome_hint")); }
    else { say("gsecond0", t("sow_welcome_hint")); V.looks.save({ look: V.now, more: V.more.more }); for (let i = 0; i < 260; i++) { const g = { id: "g1", version: i % 2 ? "b" as const : "a" as const }; V.looks.saw(V.now.brand, g, `v${i}`); if (i % 2 ? i % 6 === 1 : i % 20 === 0) V.looks.asked(V.now.brand, g, `v${i}`); } }
  }
  else if (k === "look_words") { part("words"); say("w_waiting", t("ohv_ready_hint", { name: "Jean", number: "2101" })); }
  else if (k === "look_footer") { part("footer"); press("olv:footer:7"); say("contact", "help@example.com"); say("links", "https://example.com/returns\nhttps://example.com/delivery"); }
  else if (k === "look_poster") { V.tier = V.looks.tier = V.more.tier = "max"; V.logos.set("main", { src: sampleLogo(), wait: false, problems: [], held: "", name: "logo.png" }); part("code"); press("olv:code:framed"); }
  else if (k === "look_assistant") { V.tier = V.looks.tier = V.more.tier = "pro"; part("assistant"); V.now.assistant = "Kivu Guide"; V.logos.set(sowPicKey(V), { src: sampleLogo(), wait: false, problems: [], held: "", name: "guide.png" }); }
  else if (k === "look_foot_pictures") { V.tier = V.looks.tier = V.more.tier = "pro"; part("footer"); press("olv:footer:7"); say("contact", "help@example.com"); say("links", "https://example.com/returns"); for (const [i, src] of [sampleLogo(), sampleBadge()].entries()) { V.foot = i; V.logos.set(sowPicKey(V), { src, wait: false, problems: [], held: "", name: `badge-${i + 1}.png` }); supportOwnInput(V, W.htmlLang(), "sow:shows", i ? t("olv_show_hint") : "Kivu Fresh Market"); } }
  else if (k === "look_own_order") { V.tier = V.looks.tier = V.more.tier = "pro"; part("layout"); press("olv:layout:3"); press("olv:move:tickets-0"); V.wide = "tablet"; }
  else if (k === "look_like_another") { V.tier = V.looks.tier = V.more.tier = "pro"; V.looks.addBrand("main", "Kivu Bakery"); const b = V.looks.now.get("b2"); if (b) b.look.colour = "#B45309"; part("looks"); V.wide = "computer"; }
  else if (k === "look_own_rating") { V.tier = V.looks.tier = V.more.tier = "max"; part("rating"); press("olv:style:own"); say("marks", ["olv_m_bad", "olv_m_ok", "olv_m_good"].map((x) => t(x)).join("\n")); }
  else if (k === "look_words_wait" || k === "look_words_to_read") { V.tier = V.looks.tier = V.more.tier = "max"; part("words"); V.looks.setSecond(true); V.me = k === "look_words_wait" ? O.me : "lea"; say("w_waiting", t("ohv_ready_hint", { name: "Jean", number: "2101" })); if (k !== "look_words_wait") O.D.addPerson("ama", { id: "lea", name: "Lea", role: "lead", teams: ["t1"], langs: [W.htmlLang()] }, O.now); supportOwnAct(V, "sow:save"); if (k !== "look_words_wait") V.waits = false; }
  else if (k === "look_button") { V.tier = "pro"; part("chat"); press("olv:chat:3"); press("olv:size:large"); say("btnwords", t("olv_btn_hint")); say("hello", t("sow_welcome_hint")); }
  else if (k === "look_letters") { part("letters"); press("olv:letters:1"); }
  else if (k === "look_sounds") part("sounds");
  else if (k === "look_questions" || k === "look_mistakes") { V.tier = "pro"; part("questions"); press("olv:ask"); say("ask0", t("sud_t_orders")); say("kind0", "choice"); say("choices0", `${t("sup_is_delivery_late")}\n${t("sup_is_order_wrong")}`); press("olv:ask"); say("ask1", t("olv_q_hint")); say("kind1", "number"); say("after1", JSON.stringify(["q1", t("sup_is_delivery_late")])); if (k === "look_mistakes") { press("olv:ask"); say("links", "example.com"); press("olv:footer:6"); supportOwnAct(V, "sow:save"); } }
  else if (k === "look_rating") { V.tier = "pro"; part("rating"); press("olv:style:faces"); say("rask", t("olv_r_hint")); }
  else if (k === "look_code") { V.tier = "pro"; part("code"); press("olv:code:framed"); }
  else if (k === "look_planned") { V.now.colour = "#1D4ED8"; say("day", "2027-02-01"); V.clock = O.now; supportOwnAct(V, "sow:plan"); }
}
/** The pages of the working desk, each reached by the presses a person makes. */
function deskStage(k: Stage): boolean {
  const L = olook(), jean = O.D.tickets.find((x) => x.customer === "jean")!.id, press = (...a: string[]): void => a.forEach((x) => { ownDeskAct(L, O, x); }), part = (x: string): void => { V.tab = "setup"; ownDeskInput(L, O, "ohv:part", x); };
  if (k === "desk" || k === "helpers_view") V.tab = "work";
  else if (k === "ticket_open") { V.tab = "work"; press(`ohv:open:${jean}`); }
  else if (k === "ticket_late") { V.tab = "work"; O.now = at(13, 45); O.D.tick(O.now); press(`ohv:open:${jean}`); }
  else if (k === "someone_wrote") { V.tab = "work"; press(`ohv:open:${jean}`); O.D.write("jean", jean, t("sup_is_order_wrong"), at(10)); O.draft = t("sup_s_resolved"); ownDeskSay(L, O, O.draft); }
  else if (k === "email_as_a_way_in") { V.tab = "setup"; O.part = "mail"; }
  else if (k === "a_path_with_branches") {
    const D = O.D, lang = W.htmlLang(), [first = "", second = ""] = t("ohg_hint").split("\n"), q = second, S = (x: string, more = {}): { text: Record<string, string>; ask: boolean } => ({ text: { [lang]: x }, ask: ohAsks(x), ...more });
    const id = D.setGuide("ama", "", { name: t("ohg_eg"), kind: "", words: [t("ohg_eg")], steps: [S(q, { no: 2 }), S(t("sud_hint_answer"), { next: 4 }), S(first), S(q)] }, at(8)).id!; V.tab = "setup"; O.part = "guides"; press(`ohv:edit:${id}`);
  }
  else if (k === "own_statuses") { const D = O.D, a = D.setMark("ama", "", t("sud_d_payments"), at(8)).id!; D.setMark("ama", "", t("sud_t_orders"), at(8)); V.tab = "work"; D.mark("ama", jean, a, at(9, 50)); press(`ohv:open:${jean}`); }
  else if (k === "a_ticket_by_email") { O = working("plus"); V.tab = "work"; const id = O.D.open({ customer: "mail-1", name: "Eva", way: "email", text: t("sup_is_order_wrong"), lang: W.htmlLang(), at: at(9, 50) }).id!; O.D.find(id)!.mail = { sure: false }; O.D.assign(at(9, 51)); press(`ohv:open:${id}`); }
  else if (k === "put_aside" || k === "merging_two" || k === "changing_a_ticket") {
    V.tab = "work"; if (k === "merging_two") { O.D.open({ customer: "jean", name: "Jean", way: "chat", text: t("sup_is_order_wrong"), lang: W.htmlLang(), at: at(9, 55) }); O.D.assign(at(9, 56)); } press(`ohv:open:${jean}`); if (k !== "changing_a_ticket") ownDeskSay(L, O, t("sud_hint_answer"));
    press(k === "put_aside" ? "ohb:tool:aside" : k === "merging_two" ? "ohb:tool:merge" : "ohb:tool:set", ...(k === "changing_a_ticket" ? ["ohb:urgent"] : [])); O.msg = null;
  }
  else if (k === "several_at_once") { O = busy("pro"); V.tier = "pro"; V.tab = "work"; press("ohv:view:find", "ohb:several", ...O.D.matches(O.me, { step: "open" }, O.now).slice(0, 3).map((x) => `ohb:pick:${x}`), "ohb:what:pass"); }
  else if (k === "ready_forms" || k === "starting_from_a_ready_form") {
    O = working("pro"); V.tier = "pro"; const D = O.D, s = D.setStart("ama", "", { name: t("ohg_eg"), text: `${t("sup_is_order_wrong")}. ${t("olv_q_hint")}`, kind: D.kinds[0]?.id ?? "", urgent: true }, at(8)).id!; D.setStart("ama", "", { name: t("sup_is_delivery_late"), text: t("sup_is_delivery_late"), kind: "", urgent: false }, at(8));
    if (k === "ready_forms") { part("starts"); press(`ohv:edit:${s}`); } else { V.tab = "work"; press("ohb:for"); ownDeskInput(L, O, "ohv:hb_start", s); }
  }
  else if (k === "a_form_to_send" || k === "a_form_was_sent") { O = working("pro"); V.tier = "pro"; V.tab = "work"; formLook(); draw(); const j = O.D.tickets.find((x) => x.customer === "jean")!.id; press(`ohv:open:${j}`, "ohb:tool:form"); if (k === "a_form_was_sent") press("ohb:form:_all"); }
  else if (k === "fields_after_an_answer") { O = working("pro"); V.tier = "pro"; const D = O.D, a = D.setField("ama", "", { name: t("sud_t_orders"), kind: "choice", choices: [t("sup_is_delivery_late"), t("sup_is_order_wrong")], must: true }, at(8)).id!, b = D.setField("ama", "", { name: t("ohd_number"), kind: "number", choices: [], must: false, after: { id: a, is: t("sup_is_order_wrong") } }, at(8)).id!; part("fields"); press(`ohv:edit:${b}`); }
  else if (k === "a_rule_as_it_was") { O = working("pro"); V.tier = "pro"; const D = O.D, r = D.addRule("ama", { when: "opened", words: [t("sud_t_orders")], then: "urgent", value: "" }, at(7)).id!; D.setRule("ama", r, { when: "late", words: [], then: "tell_lead", value: "" }, at(8)); part("rules"); press(`ohv:edit:${r}`); }
  else if (k === "for_the_whole_desk" || k === "a_wrong_network" || k === "forgetting_a_customer") {
    O = working("max"); V.tier = "max"; const D = O.D; D.setBasic("ama", "words", ["Kivu Fresh", "Zola"], at(8)); D.setBasic("ama", "nets", ["203.0.113.0/24"], at(8)); part("basics");
    if (k === "a_wrong_network") { ownDeskInput(L, O, "ohv:u_nets", "203.0.113.0/24\n203.0.113.300"); press("ohv:u:nets"); } if (k === "forgetting_a_customer") { ownDeskInput(L, O, "ohv:u_who", "grace"); press("ohv:u:sure"); }
  }
  else if (k === "a_known_problem") { O = working("pro"); V.tier = "pro"; const D = O.D, j = D.tickets.find((x) => x.customer === "jean")!.id, n = D.setKnown("ama", "", { text: { [W.htmlLang()]: t("sup_is_delivery_late") }, main: j }, at(9, 40)).id!; part("known"); press(`ohv:edit:${n}`); }
  else if (k === "steps_for_the_helper") { O = working("pro"); V.tier = "pro"; V.tab = "work"; const D = O.D, j = D.tickets.find((x) => x.customer === "jean")!, q = D.kinds.find((x) => x.id === j.kind) ?? D.kinds[0]!; j.kind = q.id; D.setKind("ama", q.id, { name: q.name, team: q.team, words: [...q.words], plan: t("ohg_hint").split("\n") }, at(8)); press(`ohv:open:${j.id}`); D.stepDone("ama", j.id, 0, at(9, 50)); }
  else if (k === "kinds_of_record" || k === "a_record" || k === "what_a_ticket_is_about") {
    O = working("max"); V.tier = "max"; const D = O.D, s = D.setSort("ama", "", { name: t("ohg_eg"), fields: [{ name: t("ohd_day"), kind: "day" }, { name: t("ohv_team"), kind: "choice", choices: ["Kivu", "Goma"] }] }, at(8)).id!, [d, c] = D.sorts[0]!.fields.map((x) => x.id), e = D.setThing("ama", "", { sort: s, name: `${t("ohg_eg")} 12`, said: { [d!]: "2026-05-04", [c!]: "Goma" } }, at(8)).id!;
    if (k === "kinds_of_record") { part("sorts"); press(`ohv:edit:${s}`); } else if (k === "a_record") { part("things"); press(`ohv:edit:${e}`); }
    else { V.tab = "work"; const [j, z] = ["jean", "kofi"].map((u) => D.tickets.find((x) => x.customer === u)!); D.assign(at(9, 55)); D.about("ama", j!.id, e, at(9, 56)); D.about("ama", z!.id, e, at(9, 57)); press(`ohv:open:${j!.id}`); }
  }
  else if (k === "handing_to_another_business" || k === "no_such_desk" || k === "waiting_for_their_yes") { O = working("max"); V.tier = "max"; V.tab = "work"; press(`ohv:open:${O.D.tickets.find((x) => x.customer === "jean")!.id}`, "ohv:handto"); ownDeskInput(L, O, "ohv:handle", k === "no_such_desk" ? "goma.repair" : "goma.repairs"); if (k !== "handing_to_another_business") press("ohv:offer"); }
  else if (["articles_to_read_again", "an_article_for_helpers", "a_text_used_in_many", "articles_beside_a_ticket", "saying_what_is_wrong"].includes(k)) {
    O = working("pro"); V.tier = "pro"; const { D, lang } = libraryOf(O);
    if (k === "a_text_used_in_many") { part("blocks"); press(`ohv:edit:${D.blocks[0]!.id}`); } else if (k === "articles_to_read_again") { D.flag("ben", D.articles[0]!.id, t("sul_note_hint"), at(9, 30)); part("articles"); } else if (k === "an_article_for_helpers") { part("articles"); press(`ohv:edit:${D.articles.at(-1)!.id}`); }
    else { V.tab = "work"; const j = D.tickets.find((x) => x.customer === "kofi")!; j.lang = lang; D.assign(at(9, 55)); press(`ohv:open:${j.id}`); if (k === "saying_what_is_wrong") press(`ohv:flag:${D.articles[0]!.id}`); }
  }
  else if (["pinned_messages", "changing_a_note", "an_answer_to_take_back", "links_to_other_programs", "a_link", "sent_on_by_a_colleague", "an_email_came_back", "solved_ones_like_it", "finding_an_action", "copying_a_view"].includes(k)) {
    O = working("pro"); V.tier = "pro"; V.tab = "work"; const D = O.D, j = D.tickets.find((x) => x.customer === "jean")!; const link = D.setLink("ama", "", t("sud_t_orders"), "https://shop.example/orders?ticket={number}", at(8)).id!;
    if (k === "a_link") { part("links"); press(`ohv:edit:${link}`); return true; }
    if (k === "copying_a_view") { const v = D.setView("ama", "", { name: t("ohw_late"), find: { late: true }, team: false, show: [] }, at(9)).id!; press(`ohv:viewedit:${v}`, "ohv:viewcopy"); return true; }
    if (k === "sent_on_by_a_colleague") { j.text = j.messages[0]!.text = `${t("sup_is_delivery_late")}\nFrom: Zola <zola@example.com>`; D.mailMark(j.id, true); j.name = "Ben"; }
    if (k === "an_email_came_back") { D.mailMark(j.id, true); D.say("ama", j.id, t("ohv_ready_hint", { name: "Jean", number: "2101" }), at(9, 50), 9); D.mailBack(j.id, at(9, 52)); }
    if (k === "solved_ones_like_it") { const z = D.open({ customer: "zola", name: "Zola", way: "chat", text: j.text, lang: j.lang, at: at(8, 10) }).id!; D.assign(at(8, 10)); const y = D.find(z)!; Object.assign(y, { helper: "ama", step: "with_helper", kind: j.kind }); D.say("ama", z, t("ohv_article_hint"), at(8, 20), 9); D.solve("ama", z, at(8, 21)); }
    if (k === "pinned_messages" || k === "changing_a_note") { D.note("ama", j.id, t("sud_note_hint"), at(9, 40)); D.pin("ama", j.id, 0, true, at(9, 41)); }
    if (k === "an_answer_to_take_back") D.setBasic("ama", "undo", 30, at(8));
    press(`ohv:open:${j.id}`); if (k === "changing_a_note") press(`ohv:noteedit:${j.messages.findIndex((m) => m.from === "note")}`); if (k === "pinned_messages") O.details = `${j.id}-0`; if (k === "an_answer_to_take_back") { ownDeskSay(L, O, t("ohv_article_hint")); laterSend(); } if (k === "finding_an_action") { O.acts = ownDeskActs(L, O); O.actWords = t("ohv_hours").slice(0, 3); }
  }
  else if (["several_steps_with_one_press", "one_press_on_a_ticket", "tickets_one_follows", "following_a_ticket", "times_after_the_first_answer", "ready_answers_of_ones_own", "a_list_under_headings"].includes(k)) {
    O = k === "tickets_one_follows" || k === "following_a_ticket" || k === "a_list_under_headings" ? busy("pro") : working("pro"); V.tier = "pro"; V.tab = "work"; const D = O.D;
    if (k === "a_list_under_headings") { press("ohv:view:find"); ownDeskInput(L, O, "ohv:find_group", "helper"); return true; }
    if (k === "times_after_the_first_answer") { D.setAgain("ama", D.teams[0]!.id, 60, 480, at(8)); part("teams"); press(`ohv:edit:${D.teams[0]!.id}`); return true; }
    if (k === "tickets_one_follows" || k === "following_a_ticket") { const f = ["Eva", "Tom"].map((c) => { const y = D.find(D.open({ customer: c.toLowerCase(), name: c, way: "chat", text: t("sup_is_order_wrong"), lang: W.htmlLang(), at: at(9) }).id!)!; Object.assign(y, { helper: "ben", step: "with_helper" }); D.say("ben", y.id, t("sud_hint_answer"), at(9, 10), 9); D.follow("ama", y.id, true, at(9, 11)); return y; }); D.setAgain("ama", f[0]!.team, 60, 0, at(9, 12)); D.write("eva", f[0]!.id, t("sud_side_hint"), at(9, 40)); if (k === "following_a_ticket") press(`ohv:open:${f[0]!.id}`); return true; }
    const j = D.tickets.find((x) => x.customer === "jean")!, label = D.setLabel("ama", "", t("sud_t_orders"), at(8)).id!, q = D.setQuick("ama", "", { name: t("sud_refund"), does: [{ then: "label", value: label }, { then: "urgent", value: "" }, { then: "note", value: t("sud_note_hint") }, { then: "wait", value: "" }] }, at(8)).id!;
    if (k === "several_steps_with_one_press") { part("quicks"); press(`ohv:edit:${q}`); return true; }
    press(`ohv:open:${j.id}`); if (k === "one_press_on_a_ticket") press(`ohv:quick:${q}`); else { ownDeskInput(L, O, "ohv:own_title", t("sup_is_delivery_late")); O.draft = t("ohv_article_hint"); press("ohv:ownkeep"); }
  }
  else if (k === "a_contract_by_number") { O = working("max"); V.tier = "max"; const D = O.D, x = D.setTime("ama", "", { what: "customer", who: "jean", name: "Jean", answer: 60, solve: 480, from: "2027-01-01", to: "2027-12-31", hours: "", most: 20 }, at(8)).id!; part("times"); press(`ohv:edit:${x}`); }
  else if (k === "off_shift_by_itself") { O = working("pro"); V.tier = "pro"; O.D.setBreak("ama", "", t("ohf_eg_break"), at(8)); part("breaks"); O.D.setIdle("ama", 15, at(8)); O.D.goneQuiet(O.me, O.now); O.msg = { level: "info", text: t("ohn_idle"), fix: { label: t("sul_on"), act: "ohv:here:1" } }; }
  else if (k === "for_somebody") { V.tab = "work"; press("ohb:for"); }
  else if (k === "after_sending") { part("ready"); press("ohv:add"); O.f["mthen"] = "solve"; }
  else if (k === "who_did_what") { O = working("max"); V.tier = "max"; V.tab = "report"; }
  else if (k === "passing_on") { V.tab = "work"; press(`ohv:open:${jean}`, "ohv:tool:pass"); }
  else if (k === "a_time_was_chosen") { O = working("plus"); V.tab = "work"; const x = O.D.tickets.find((y) => y.customer === "kofi")!, free = O.D.freeTimes("kofi", x.id, O.now); O.D.chooseTime("kofi", x.id, free[4]!, O.now); }
  else if (k === "step_by_step_help" || k === "new_step_by_step" || k === "after_the_steps") {
    O = working("plus"); V.tab = "work"; const D = O.D, lang = W.htmlLang(), steps = t("ohg_hint").split("\n").flatMap((x) => [x, x]).map((x) => ({ text: { [lang]: x }, ask: ohAsks(x) })); D.setGuide("ama", "", { name: t("ohg_eg"), kind: "", words: [t("ohg_eg")], steps }, at(8));
    for (const c of ["Zoe", "Tom", "Eva"]) { const id = D.open({ customer: c.toLowerCase(), name: c, way: "chat", text: t("ohg_eg"), lang, at: at(9, 55) }).id!; D.guideAnswer(c.toLowerCase(), id, true, 0, at(9, 56)); if (c === "Zoe") for (let i = 1; i < 5; i += 1) D.guideAnswer("zoe", id, true, i, at(9, 57)); else D.guideAnswer(c.toLowerCase(), id, false, 1, at(9, 58)); }
    D.assign(at(9, 59)); if (k === "after_the_steps") press(`ohv:open:${D.tickets.find((x) => x.customer === "tom")!.id}`); else { V.tab = "setup"; O.part = "guides"; if (k === "new_step_by_step") press("ohv:add"); }
  }
  else if (k === "how_it_speaks") { V.tier = V.looks.tier = V.more.tier = "pro"; V.tab = "look"; V.more.part = "assistant"; V.now.assistant = "Kivu Guide"; V.more.more.tone = "warm"; }
  else if (k === "a_promise_of_ones_own" || k === "kept_from_someone") { O = working("pro"); V.tier = "pro"; V.tab = "work"; press(`ohv:open:${O.D.tickets.find((x) => x.customer === "jean")!.id}`, k === "kept_from_someone" ? "ohv:apart:ben" : "ohv:word"); }
  else if (k === "somebody_is_ill") { O = working("pro"); V.tier = "pro"; V.tab = "setup"; O.D.setOnline("ben", true, O.now); O.D.assign(O.now); ownDeskInput(L, O, "ohv:part", "people"); }
  else if (k === "two_problems_in_one") { O = working("pro"); V.tier = "pro"; V.tab = "work"; const id = O.D.tickets.find((x) => x.customer === "jean")!.id; press(`ohv:open:${id}`, "ohv:tool:split"); ownDeskInput(L, O, "ohv:why", t("sud_d_payments")); press("ohv:split", "ohv:tool:split"); }
  else if (k === "first_time_falls") {
    O = busy("max"); V.tier = "max"; V.tab = "report"; const D = O.D;
    for (let i = 0; i < 24; i++) { const m = O.now - 300 + i, who = `f${i}`, id = D.open({ customer: who, name: "Kofi", way: "chat", text: t("sup_is_delivery_late"), lang: W.htmlLang(), at: m, brand: "main", kind: D.kinds[0]!.id, origin: who, country: "CM" }).id!, T = D.find(id)!; Object.assign(T, { helper: "ama", step: "solved", answered: m, solved: m }); if (i % 3 === 0) T.steps.push({ at: m, by: who, what: "opened_again" }); }
  }
  else if (k === "the_board") { O = busy("pro"); V.tier = "pro"; V.tab = "work"; press("ohv:view:board"); }
  else if (k === "answer_by_language") {
    O = working("max"); V.tier = "max"; V.tab = "work"; const j = O.D.tickets.find((x) => x.customer === "jean")!, kofi = O.D.tickets.find((x) => x.customer === "kofi")!; Object.assign(j, { country: "RW" }); Object.assign(kofi, { lang: W.htmlLang().startsWith("sw") ? "fr" : "sw", country: "KE" });
    press(`ohv:open:${j.id}`, "ohv:tool:tie", `ohv:choose:${kofi.id}`, "ohv:tie", "ohv:land"); ownDeskInput(L, O, "ohv:all", t("sup_i_resolved"));
  }
  else if (k === "linking" || k === "answer_them_all") { O = working("pro"); V.tier = "pro"; V.tab = "work"; const j = O.D.tickets.find((x) => x.customer === "jean")!.id, kofi = O.D.tickets.find((x) => x.customer === "kofi")!.id; press(`ohv:open:${j}`, "ohv:tool:tie", `ohv:choose:${kofi}`); if (k === "answer_them_all") { press("ohv:tie"); ownDeskInput(L, O, "ohv:all", t("sup_i_resolved")); press("ohv:all"); } }
  else if (k === "asking_for_a_yes" || k === "asked_for_a_yes") { O = working("max"); V.tier = "max"; V.tab = "work"; const j = O.D.tickets.find((x) => x.customer === "jean")!.id; if (k === "asking_for_a_yes") press(`ohv:open:${j}`, "ohv:tool:yes"); else { O.D.askYes("ama", j, "ben", t("sud_side_hint"), at(10)); O.me = "ben"; O.D.setOnline("ben", true, at(10)); press(`ohv:open:${j}`); } }
  else if (k === "asked_by_a_team") { O = working("max"); V.tier = "max"; V.tab = "work"; const j = O.D.tickets.find((x) => x.customer === "jean")!.id, pay = O.D.teams[1]!.id; O.D.ask("ama", j, pay, t("sud_side_hint"), at(10)); O.me = "ben"; O.D.setOnline("ben", true, at(10)); press(`ohv:open:${j}`); }
  else if (k === "reading_a_solved_one") { O = working("max"); V.tier = "max"; V.tab = "work"; const g = O.D.tickets.find((x) => x.customer === "grace")!.id; O.D.addPerson("ama", { id: "lea", name: "Lea", role: "lead", teams: ["t1"], langs: [W.htmlLang()] }, at(10)); O.me = "lea"; press(`ohv:open:${g}`); }
  else if (k === "finding_tickets" || k === "a_view_for_the_team") {
    O = busy("pro"); V.tier = "pro"; V.tab = "work"; press("ohv:view:find"); if (k !== "finding_tickets") { ownDeskInput(L, O, "ohv:find_step", "solved"); ownDeskInput(L, O, "ohv:viewname", t("sup_s_resolved")); press("ohv:viewteam", "ohv:viewshow:team", "ohv:viewshow:helper", "ohv:viewshow:lang", "ohv:viewsave"); }
  }
  else if (k === "asking_an_expert") { O = working("pro"); V.tier = "pro"; V.tab = "work"; const j = O.D.tickets.find((x) => x.customer === "jean")!.id; press(`ohv:open:${j}`, "ohv:tool:ask"); ownDeskInput(L, O, "ohv:to", "person:ben"); }
  else if (k === "outside_partners" || k === "asking_a_partner" || k === "what_a_partner_sees") {
    O = working("max"); V.tier = "max"; const D = O.D, j = D.tickets.find((x) => x.customer === "jean")!.id; D.addPartner("ama", { id: "lea", name: "Lea", firm: "Kivu Repairs" }, at(9)); if (k === "outside_partners") { part("partners"); press("ohv:add"); return true; }
    V.tab = "work"; press(`ohv:open:${j}`, "ohv:tool:ask"); ownDeskInput(L, O, "ohv:to", "person:lea"); press("ohv:letread"); if (k === "what_a_partner_sees") { ownDeskInput(L, O, "ohv:why", t("sud_side_hint")); press("ohv:ask"); O.me = "lea"; O.open = ""; O.msg = null; }
  }
  else if (k === "what_your_lead_wrote") { O = working("pro"); V.tier = "pro"; V.tab = "work"; const D = O.D, g = D.tickets.find((x) => x.customer === "grace")!; D.addPerson("ama", { id: "lea", name: "Lea", role: "lead", teams: ["t1"], langs: [W.htmlLang()] }, at(10)); if (g.stars === null) D.rate("grace", g.id, 2); D.review("lea", g.id, false, t("sud_review_hint")); if (g.helper) O.me = g.helper; press(`ohv:open:${g.id}`); }
  else if (k === "times_by_customer" || k === "a_contract") {
    O = working("max"); V.tier = "max"; const D = O.D, always = D.addHours("ama", `${t("ohv_hours")} 2`, { offset: 0, days: [1, 2, 3, 4, 5, 6, 7], open: 0, close: 1440, holidays: [] }, at(9)).id!; D.setTime("ama", "", { what: "country", who: "RW", name: "RW", answer: 60, solve: 480 }, at(9)); const c = D.setTime("ama", "", { what: "customer", who: "jean", name: "Jean", answer: 30, solve: 240, from: "2027-01-01", to: "2027-12-31", hours: always }, at(9)).id!; part("times"); if (k === "a_contract") press(`ohv:edit:${c}`);
  }
  else if (k === "about_to_remove") { part("people"); press("ohv:gone:ama"); }
  else if (k === "waits_for_a_yes") { O = working("max"); V.tier = "max"; O.D.addPerson("ama", { id: "lea", name: "Lea", role: "lead", teams: ["t1"], langs: [W.htmlLang()] }, at(10)); O.me = "lea"; part("ready"); }
  else if (k === "files_on_a_ticket" || k === "a_program_refused") { V.tab = "work"; press(`ohv:open:${jean}`); const pdf = new TextEncoder().encode("%PDF-1.7 sample"); ownDeskFile(L, O, "f1", { name: "invoice-2101.pdf", size: 48_200, head: pdf, blob: new Blob([pdf]) }); O.D.checked(jean, "f1", "safe", at(10)); O.D.attach("jean", jean, { id: "f2", name: "photo.jpg", size: 2_340_000 }, at(10));
    if (k === "a_program_refused") ownDeskFile(L, O, "f3", { name: "setup.exe", size: 900_000, head: new Uint8Array([0x4d, 0x5a, 0x90, 0]), blob: new Blob([]) }); }
  else if (k === "without_internet") { O = working("plus"); V.tier = "plus"; V.tab = "work"; O.online = false; press(`ohv:open:${jean}`); const id = O.D.tickets.find((x) => x.customer === "jean")!.id; press(`ohv:open:${id}`); ownDeskSay(L, O, t("ohv_article_hint")); press("ohv:solve"); }
  else if (k === "bringing_things_over" || k === "a_file_with_faults" || k === "old_tickets") {
    O = working("pro"); V.tier = "pro"; part("move"); const q = (x: string): string => `"${x.replace(/"/g, '""')}"`;
    if (k === "bringing_things_over") { press("ohv:mvkind:people"); ownDeskMove(O, "helpers.csv", "Name,Username,Group\nLea,lea.m,\nZoe,zoe_9,\nMax,max.k,\n", 60); press("ohv:mvgo"); }
    else {
      press("ohv:mvkind:tickets"); ownDeskMove(O, "tickets.csv", ["Id,Subject,Description,Requester,Status,Created", `2101,${q(t("sup_is_delivery_late"))},${q(`${t("sup_is_delivery_late")}. help@example.com`)},Jean,Closed,2026-11-02`, `2102,${q(t("sup_is_order_wrong"))},${q(t("sup_is_order_wrong"))},Grace,Solved,2026-11-31`, `2103,${q(t("sup_is_order_wrong"))},${q(t("sup_is_order_wrong"))},Kofi,Open,2026-11-20`, "2104,,,Ana,Open,2026-11-21", `2101,${q(t("sup_is_delivery_late"))},${q(t("sup_is_delivery_late"))},Jean,Closed,2026-11-02`].join("\n"), 600);
      if (k === "old_tickets") { press("ohv:mvgo"); V.tab = "work"; press("ohv:view:find"); ownDeskInput(L, O, "ohv:find_words", t("sup_is_delivery_late").split(" ")[0]!); }
    }
  }
  else if (k === "two_languages") {
    O = working("plus"); V.tier = "plus"; V.tab = "work"; const D = O.D, id = D.open({ customer: "luc", name: "Luc", way: "chat", text: W.at(other(), "sup_is_delivery_late"), lang: other(), at: at(9, 55) }).id!; D.assign(at(9, 55)); Object.assign(D.find(id)!, { helper: O.me, step: "with_helper" });
    press(`ohv:open:${id}`); ownDeskSay(L, O, t("ohv_article_hint"));
  }
  else if (k === "a_picture_large" || k === "an_answer_with_signs") {
    V.tab = "work"; press(`ohv:open:${jean}`); if (k === "an_answer_with_signs") { ownDeskSay(L, O, `**${t("ohg_eg")}**\n${t("ohg_hint").split("\n").map((x, i) => `${i + 1}. ${x}`).join("\n")}\n[example.com](https://example.com)`); press("ohv:put:list"); }
    else { O.D.attach("jean", jean, { id: "f7", name: "box.png", size: 184_000 }, at(10)); O.D.checked(jean, "f7", "safe", at(10)); O.files.set("f7", samplePicture()); O.see = { id: "f7", src: sampleLogo() }; }
  }
  else if (k === "a_file_on_its_way") { V.tab = "work"; press(`ohv:open:${jean}`); const pdf = new TextEncoder().encode("%PDF-1.7 sample"); ownDeskFile(L, O, "f1", { name: "invoice-2101.pdf", size: 48_200, head: pdf, blob: new Blob([pdf]) }); }
  else if (k === "a_held_file") { V.tab = "work"; O.D.attach("jean", jean, { id: "f2", name: "photo.jpg", size: 2_340_000 }, at(10)); O.D.checked(jean, "f2", "held", at(10)); O.files.set("f2", new Blob(["%PDF-1.7 sample"])); press(`ohv:open:${jean}`); }
  else if (k === "change_a_person") { part("people"); press("ohv:edit:ben"); }
  else if (k === "still_used") { part("teams"); press("ohv:gone:t1", "ohv:remove:t1"); }
  else if (k === "people") part("people");
  else if (k === "opening_hours") { part("hours"); press("ohv:add"); }
  else if (k === "writing_an_article" || k === "an_article_customers_read" || k === "articles_to_approve" || k === "an_article_from_a_ticket" || k === "missing_articles") {
    O = working(k === "articles_to_approve" ? "max" : "pro"); const D = O.D; V.tier = D.tier; const lang2 = W.htmlLang(), one = D.articles[0]!, steps = t("ohg_hint").split("\n").map((x, i) => `${i + 1}. ${x}`).join("\n");
    if (k === "articles_to_approve") { D.addPerson("ama", { id: "lea", name: "Lea", role: "owner", teams: ["t1"], langs: [lang2] }, at(9)); D.addArticle("lea", { title: { [lang2]: t("ohg_eg") }, text: { [lang2]: steps }, live: true }, at(9, 5)); D.setArticle("lea", one.id, { title: one.title, text: { [lang2]: steps } }, at(9, 6)); part("articles"); }
    else if (k === "missing_articles") { for (let i = 0; i < 4; i += 1) { D.open({ customer: `c${i}`, name: "Kofi", way: "chat", text: t("sup_is_delivery_late"), lang: lang2, at: at(9, 40 + i) }); } V.tab = "report"; }
    else if (k === "an_article_from_a_ticket") { V.tab = "work"; press(`ohv:open:${D.tickets.find((x) => x.customer === "grace")!.id}`, "ohv:fromticket"); O.f["name"] = t("ohg_eg"); if (O.tab) { V.tab = O.tab; O.tab = ""; } }
    else {
      const c = D.setSection("ama", "", { [lang2]: t("sud_t_orders") }, at(9)).id!; D.fileArticle("ama", one.id, c, at(9)); const n = D.addPicture("ama", one.id, "sample", { [lang2]: t("sud_t_orders") }, at(9)).n!; O.pics.set("sample", sampleLogo());
      D.setArticle("ama", one.id, { title: { [lang2]: t("sud_d_payments") }, text: { [lang2]: `## ${t("ohg_eg")}\n${steps}\n[[${n}]]\n[example.com](https://example.com)` } }, at(9, 1)); if (k === "writing_an_article") { part("articles"); press(`ohv:edit:${one.id}`, "ohv:seetext"); } else { V.tab = "page"; helpPage().article = one.id; }
    }
  }
  else if (k === "silence_ends_a_ticket") { O = working("pro"); V.tier = "pro"; const r = O.D.addRule("ama", { when: "quiet", words: [], then: "solve", value: "", only: { hours: 72 } }, at(8)).id!; part("rules"); press(`ohv:edit:${r}`); }
  else if (k === "website_pages" || k === "a_website_page") { O = working("pro"); V.tier = "pro"; for (const [n, u, a] of [["sud_t_orders", "orders", "sup_is_order_wrong"], ["sud_d_payments", "payments", "sup_is_delivery_late"]] as const) O.D.setPage("ama", "", t(n), `https://shop.example/${u}`, t(a), at(8)); part("pages"); if (k === "a_website_page") press("ohv:add"); }
  else if (k === "in_short" || k === "writing_in_short") { O = working("pro"); V.tier = "pro"; V.tab = "work"; const x = O.D.tickets.find((y) => y.helper === "ama" && y.solved === null)!; O.D.setShort("ama", x.id, t("sud_side_hint"), at(10)); press(`ohv:open:${x.id}`); if (k === "writing_in_short") press("ohv:shorton"); }
  else if (k === "where_a_team_is_used") { O = working("pro"); V.tier = "pro"; const D = O.D, m = D.teams[0]!.id; D.addKind("ama", { name: t("sup_is_delivery_late"), team: m, words: [t("sup_is_delivery_late")] }, at(8)); D.addRule("ama", { when: "opened", words: [t("sup_is_order_wrong")], then: "team", value: m }, at(8)); part("teams"); press(`ohv:edit:${m}`); }
  else if (k === "not_a_real_question" || k === "taken_out") { O = working("pro"); V.tier = "pro"; V.tab = "work"; const D = O.D, id = D.open({ customer: "win", name: "Win", way: "help_page", text: t("sup_is_order_wrong"), lang: S.lang, at: at(9, 59), brand: "main" }).id!; if (k === "taken_out") D.binTicket("ama", id, at(10)); else press(`ohv:open:${id}`, "ohb:tool:bin"); }
  else if (k === "a_rule_asks_a_team") { O = working("pro"); V.tier = "pro"; const D = O.D, m = D.teams[1]?.id ?? D.addTeam("ama", { name: t("sud_t_orders"), hours: D.hours[0]!.id }, at(8)).id!, r = D.addRule("ama", { when: "opened", words: [t("sup_is_delivery_late")], then: "ask_team", value: `${m}\n${t("sud_side_hint")}`, only: { any: "1", way: "email" } }, at(8)).id!; part("rules"); press(`ohv:edit:${r}`); }
  else if (k === "an_article_that_did_not_help") { O = working("pro"); V.tier = "pro"; const D = O.D, a = D.articles.find((x) => x.live)?.id ?? D.addArticle("ama", { title: { [S.lang]: t("sup_is_wrong_item") }, text: { [S.lang]: t("sud_x_fix") }, live: true }, at(8)).id!; for (let i = 0; i < 6; i += 1) D.helped(a, i === 0); part("articles"); }
  else if (k === "sections_in_sections" || k === "old_addresses" || k === "rules_in_their_order") {
    O = working("pro"); V.tier = "pro"; const D = O.D, l = W.htmlLang(), one = D.articles[0]!;
    if (k === "rules_in_their_order") { D.addRule("ama", { when: "opened", words: [t("sud_t_orders")], then: "urgent", value: "" }, at(8)); D.addRule("ama", { when: "opened", words: [t("sup_is_order_wrong")], then: "urgent", value: "" }, at(8)); part("rules"); }
    else if (k === "old_addresses") { D.setOlds("ama", one.id, ["https://old-help.example/hc/articles/12-late"], at(9)); for (let i = 0; i < 12; i += 1) D.openedArticle(one.id); part("articles"); press(`ohv:edit:${one.id}`); O.f["aolds"] = `${O.f["aolds"]}\nold help`; press("ohv:save"); }
    else { const up = D.setSection("ama", "", { [l]: t("sud_d_general") }, at(8)).id!, c = D.setSection("ama", "", { [l]: t("sud_t_orders") }, at(8)).id!; D.setAbout("ama", c, { [l]: t("sup_is_delivery_late") }, up, at(8)); D.fileArticle("ama", one.id, c, at(8)); D.setTop("ama", one.id, true, at(8)); part("sections"); press(`ohv:edit:${c}`); }
  }
  else if (k === "on_a_break" || k === "telling_a_colleague" || k === "taking_words_out") {
    O = working("pro"); V.tier = "pro"; const D = O.D, j = D.tickets.find((x) => x.customer === "jean")!.id; D.setBreak("ama", "", t("ohf_eg_break"), at(9)); V.tab = "work"; if (!D.person("ben")!.teams.includes("t1")) D.setPerson("ama", "ben", { name: "Ben", teams: [...D.person("ben")!.teams, "t1"], langs: [W.htmlLang()] }, at(9));
    if (k === "on_a_break") { D.note("ben", j, t("sud_note_hint"), at(9, 40), ["ama"]); press(`ohv:break:${D.breaks[0]!.id}`); } else { press(`ohv:open:${j}`, k === "telling_a_colleague" ? "ohv:name:ben" : "ohv:tool:hide"); if (k === "telling_a_colleague") O.note = t("sud_note_hint"); }
  }
  else if (k === "a_rule_with_conditions") { O = working("pro"); V.tier = "pro"; O.D.setLabel("ama", "", t("sud_d_payments"), at(9)); part("rules"); press("ohv:add"); ownDeskInput(L, O, "ohv:when", "quiet"); ownDeskInput(L, O, "ohv:o_way", "chat"); ownDeskInput(L, O, "ohv:then", "label"); }
  else if (k === "report_of_one_channel") { O = busy("max"); V.tier = "max"; V.tab = "report"; O.last = 7; O.of = { way: O.D.tickets.find((x) => x.answered !== null)!.way }; }
  else if (k === "what_happens_now") { O = busy("pro"); V.tier = "pro"; V.tab = "report"; O.last = 30; }
  else if (k === "several_forms" || k === "choosing_a_form") {
    V.tier = V.looks.tier = V.more.tier = "pro"; const m = V.more.more, lang2 = W.htmlLang(); m.forms = [{ id: "f1", name: { [lang2]: t("ohg_eg") } }, { id: "f2", name: { [lang2]: t("sud_d_payments") } }]; m.questions = [{ id: "q1", ask: { [lang2]: t("olv_q_hint") }, kind: "text", choices: [], must: true, form: "f1" }]; V.tab = "look"; V.more.part = "questions";
    if (k === "choosing_a_form") { supportOwnAct(V, "sow:save"); V.tab = "page"; const p = helpPage(); p.said["_form"] = "f1"; }
  }
  else if (k === "labels_on_a_ticket" || k === "a_field_to_fill" || k === "own_ticket_fields") {
    O = working("pro"); V.tier = "pro"; const D = O.D; D.setLabel("ama", "", t("sup_is_delivery_late"), at(9)); const l = D.setLabel("ama", "", t("sud_d_payments"), at(9)).id!; D.setField("ama", "", { name: t("sud_t_orders"), kind: "text", choices: [], must: true }, at(9)); D.setField("ama", "", { name: t("ohd_day"), kind: "day", choices: [], must: false }, at(9)); D.setField("ama", "", { name: t("ohv_team"), kind: "choice", choices: ["Kivu", "Goma"], must: false }, at(9));
    if (k === "own_ticket_fields") { part("fields"); press("ohv:add"); ownDeskInput(L, O, "ohv:fkind", "choice"); } else { V.tab = "work"; const j = D.tickets.find((x) => x.customer === "jean")!.id; press(`ohv:open:${j}`); D.label("ama", j, l, true, at(10)); if (k === "a_field_to_fill") { ownDeskSay(L, O, t("sup_s_resolved")); press("ohv:solve"); } }
  }
  else if (k === "ready_answers") { part("ready"); press("ohv:add"); }
  else if (k === "help_articles") part("articles");
  else if (k === "automatic_work") { part("rules"); press("ohv:add"); ownDeskInput(L, O, "ohv:words", t("sup_is_delivery_late")); }
  else if (k === "over_the_limit") { O = working("free"); V.tier = "free"; part("teams"); press("ohv:add"); O.f["name"] = t("sud_d_payments"); press("ohv:save"); }
  else if (["own_roles", "company_sign_in", "stricter_rules", "second_person", "why_you_open_it"].includes(k)) {
    O = working("max"); V.tier = "max"; const D = O.D, x = ohStrict({ look_reason: true, second_person: true, no_assistant: true, warn: true, keep_days: 365 }), j = D.tickets.find((y) => y.customer === "jean")!.id; D.addPerson("ama", { id: "lea", name: "Lea", role: "lead", teams: ["t1"], langs: [W.htmlLang()] }, at(8));
    if (k === "own_roles") { part("roles"); const r = D.setOwnRole("ama", "", { name: t("ohv_report"), rights: ["reports", "take_data"] }, at(9)).id!; press(`ohv:edit:${r}`); }
    else if (k === "company_sign_in") { D.setSignIn("ama", { domain: "kivu.example", only: true, team: "t1" }, at(9)); D.signInAnswer(true, at(9, 5)); part("signin"); }
    else if (k === "stricter_rules") { part("strict"); press("ohv:set:clinic"); }
    else if (k === "second_person") { D.setStrict("ama", x, at(9)); D.askData("ama", at(9)); D.setStrict("ama", ohStrict({ second_person: true }), at(9, 10)); O.me = "lea"; part("strict"); }
    else { D.setStrict("ama", x, at(9)); O.me = "lea"; V.tab = "work"; press(`ohv:open:${j}`); }
  }
  else if (k === "trying_changes" || k === "a_copy_tried" || k === "a_copy_went_live") {
    O = busy("max"); V.tier = "max"; V.tab = "setup"; const D = O.D, money = D.kinds.find((x) => x.name === t("sud_d_payments"))!, pay = D.teams.find((x) => x.id !== "t1")!.id; part("kinds"); press("ohv:trystart");
    if (k !== "trying_changes") { D.tryStep("ama", "setKind", [money.id, { name: money.name, team: pay, words: [...money.words] }], O.now); D.tryStep("ama", "addHours", [`${t("ohv_hours")} 2`, { offset: 0, days: [1, 2, 3, 4, 5], open: 1080, close: 1440, holidays: [] }], O.now); press("ohv:tryrun"); if (k === "a_copy_went_live") press("ohv:golive"); }
  }
  else if (k === "report") V.tab = "report";
  else if (k.startsWith("own_report") || k === "days_and_advice" || k === "plan_without_reports") { O = busy(k === "plan_without_reports" ? "plus" : "max"); V.tier = O.D.tier; V.tab = "report"; O.last = 30; if (k === "own_report_form") press("ohv:repnew", "ohv:fig:stars"); if (k === "own_report_form") { O.every = "week"; O.f["rname"] = t("ohv_team"); } if (k === "own_report") press(`ohv:rep:${O.D.reports[0]!.id}`); }
  else return false;
  return true;
}
/** An answer: what masking found is shown first, then the engine keeps it, or holds it when someone else wrote meanwhile. */
function send(sure: boolean): void {
  if (V.tab === "page" && P) { const r = prepareSend(CHAT, t, P.draft); if (r.text === "") { document.getElementById("chIn")?.focus(); return; } if (r.found.length && !sure) P.warn = r.found; else if (ownPageSay(P, r.text).ok) LOG.emit("CustomerWrote", { conversation: P.open }, "server"); draw(); return; }
  const r = prepareSend(CHAT, t, O.draft); if (r.text === "") { document.getElementById("chIn")?.focus(); return; } if (r.found.length && !sure) O.warn = r.found; else if (ownDeskSay(olook(), O, r.text)) LOG.emit("ConversationReplied", { conversation: O.open }, "server"); draw(); laterSend(); }
/** An answer that can still be taken back goes by itself when its seconds are over; while somebody types, the screen is drawn a moment later. */
function laterSend(): void { const next = Math.min(...O.wait.list.filter((x) => x.until && !x.why).map((x) => x.until!)); if (Number.isFinite(next)) window.setTimeout(() => { if (!O.wait.list.some((x) => x.until && !x.why)) return; if (document.activeElement?.matches("#screen textarea, #screen input")) { if (ownDeskBack(olook(), O, Date.now())) drawSoon(); } else draw(); laterSend(); }, Math.max(0, next - Date.now()) + 60); }
/** Every action that can be pressed now, by the words on its button, and the pages of the set-up. */
function actsNow(): { label: string; act: string }[] {
  const here = [...document.querySelectorAll<HTMLButtonElement>("#screen .tbody button[data-act]:not([disabled])")].filter((b) => !b.closest(".ohv-talk .ch-msgs, .sup-list, .lk-keyboard") && !/^(ohv:actions|ohv:run|ch:details)/.test(b.dataset["act"]!)).map((b) => ({ label: (b.getAttribute("aria-label") ?? b.textContent ?? "").trim().replace(/\s+/g, " "), act: b.dataset["act"]! })).filter((x) => x.label && x.label.length <= 60);
  return [...here, ...ownDeskActs(olook(), O)];
}
/** Plays one set of tones, only because the person asked to hear it, at their own volume. */
function listen(i: number): void { alertRing((SUPPORT_PLANS.look.parts.sounds[i] ?? []) as [number, number][], (SOUNDS.volume_gain as Readonly<Record<string, number>>)[loadPrefs().volume] ?? 0.06); }
/** A change made by leaving a box is drawn once the press that left it is over, so that press is never lost, and the place typed in stays. */
let DOWN = false, WAITS = false;
function drawSoon(): void {
  if (DOWN) { WAITS = true; return; }
  window.setTimeout(() => { WAITS = false; const a = document.activeElement as HTMLElement | null, id = a?.id ?? "", go = a?.dataset?.["act"]; draw(); const again = id ? document.getElementById(id) : go ? $("#screen").querySelector<HTMLElement>(`[data-act="${CSS.escape(go)}"]`) : null; again?.focus({ preventScroll: true }); }, 0);
}
/** Files a customer chose before asking: judged at once, and sent with the question. */
const ASK: File[] = [];
async function askFile(f: File): Promise<void> {
  const p = P; if (!p) return; const R = ATTACHMENTS as unknown as AttachmentRegister, max = attachLimitMb(R, "staff", p.D.tier), r = judgeFile(R, f.name, new Uint8Array(await f.slice(0, 64).arrayBuffer()), f.size, max);
  if (r.result === "refused") p.msg = { level: "error", text: r.why === "too_big" ? t("ohv_f_big", { n: max }) : t(r.why === "empty" ? "ohv_f_empty" : "ohv_f_program"), fix: { label: t("ohv_f_add"), act: "owp:pickfile" } }; else { ASK.push(f); p.files.push({ name: f.name, size: f.size }); p.msg = null; } draw();
}
/** A customer's own file on their ticket: judged by its bytes here, seen by the helper only after the check. */
async function customerFile(f: File): Promise<void> {
  const p = P; if (!p?.me || !p.open) return; const head = new Uint8Array(await f.slice(0, 64).arrayBuffer()), id = crypto.randomUUID(), h = newOhvState(p.D, p.me.id, p.now), ticket = p.open, R = ATTACHMENTS as unknown as AttachmentRegister; h.open = ticket;
  if (ownDeskFile(olook(), h, id, { name: f.name, size: f.size, head, blob: f })) { O.files.set(id, f); const go = (): void => { if (!S.online) { window.setTimeout(go, 1000); return; } p.D.checked(ticket, id, judgeFile(R, f.name, head, f.size, attachLimitMb(R, "staff", p.D.tier)).result, p.now); draw(); }; window.setTimeout(go, 1200); }
  p.msg = h.msg; draw();
}
/** A chosen file goes on its way; the cloud's answer comes a moment later (a sample of it here), and never while there is no internet. */
async function sendFile(f: File): Promise<void> {
  const head = new Uint8Array(await f.slice(0, 64).arrayBuffer()), id = crypto.randomUUID(), at0 = O, t0 = O.open, R = ATTACHMENTS as unknown as AttachmentRegister;
  if (ownDeskFile(olook(), O, id, { name: f.name, size: f.size, head, blob: f })) { const go = (): void => { if (!S.online) { window.setTimeout(go, 1000); return; } at0.D.checked(t0, id, judgeFile(R, f.name, head, f.size, attachLimitMb(R, "staff", at0.D.tier)).result, at0.now); draw(); }; window.setTimeout(go, 1200); }
  draw();
}
/** A file that goes with an article: judged as every file is, and seen by nobody before the cloud's check. */
async function articleFile(f: File): Promise<void> {
  const head = new Uint8Array(await f.slice(0, 64).arrayBuffer()), id = crypto.randomUUID(), o = O, a = O.edit, R = ATTACHMENTS as unknown as AttachmentRegister;
  if (!ownDeskArticleFile(olook(), o, id, { name: f.name, size: f.size, blob: f })) { draw(); return; } const go = (): void => { if (!S.online) { window.setTimeout(go, 1000); return; } o.D.articleFileChecked(a, id, judgeFile(R, f.name, head, f.size, attachLimitMb(R, "staff", o.D.tier)).result); draw(); }; window.setTimeout(go, 1200); draw();
}
/** The cloud's answers about an own web address, as a sample: a record to add, not found at the first look and found at the second. */
function siteCloud(): void {
  const q = V.siteAsk; if (!q) return; const D = V.sites.get(q.brand);
  if (q.what === "drop") supportSite(V, q.brand, null); else if (q.what === "check" && D) supportSite(V, q.brand, { ...D, on: D.asked, asked: true });
  else if (q.what === "ask") supportSite(V, q.brand, [...V.sites.values()].some((x) => x.host === q.host) ? "taken" : { host: q.host, name: `_lynkomni-help.${q.host}`, value: crypto.randomUUID().replaceAll("-", ""), on: false, asked: false });
}
/** The cloud's answer about an own email address, as a sample: the first look finds a record missing, the second finds them all. */
function mailCloud(): void {
  const q = V.mailAsk; if (!q) return; const D = V.mails.get(q.brand), host = q.address.split("@")[1] ?? "";
  if (q.what === "drop") supportMail(V, q.brand, null); else if (q.what === "check" && D) supportMail(V, q.brand, { ...D, on: D.asked, asked: true });
  else if (q.what === "ask") supportMail(V, q.brand, { address: q.address, records: [{ type: "TXT", name: host, value: "v=spf1 include:sample.example ~all" }, { type: "TXT", name: `lynk._domainkey.${host}`, value: "v=DKIM1; k=rsa; p=SAMPLE" }, { type: "TXT", name: `_dmarc.${host}`, value: "v=DMARC1; p=quarantine" }], on: false, asked: false });
}
/** The cloud's answer to the days of Pro, as a sample. */
function trialCloud(): void { if (!V.trialAsk) return; V.trialAsk = false; V.trial = new Date((O.now + SUPPORT_PLANS.trial.days * 1440) * 60_000).toISOString().slice(0, 10); V.tier = V.looks.tier = V.more.tier = O.D.tier = "pro"; }
function act(a: string): void {
  if (V.tab === "page" && P) {
    if (a.startsWith("pg:me:")) { P.me = a.endsWith("1") ? { id: "jean", name: "Jean" } : null; P.open = ""; P.msg = null; draw(); return; } if (a.startsWith("pg:brand:")) { P.brand = a.slice(9); P.open = ""; P.msg = null; draw(); return; }
    if (a === "owp:signin") { act("pg:me:1"); return; } if (a === "ch:edit") { P.warn = []; draw(); document.getElementById("chIn")?.focus(); return; }
    if (a.startsWith("ch:details:")) { const id = a.slice(11); P.details = P.details === id ? "" : id; draw(); return; } if (a === "ch:closedetails") { P.details = ""; draw(); return; }
    if (a.startsWith("owp:artfile:")) { const id = a.slice(12), b = O.files.get(id), n = O.D.articles.flatMap((x) => x.files ?? []).find((x) => x.id === id)?.name; if (b && n) ohvKeep(n, b); return; }
    if (a === "owp:pickfile") { document.getElementById("owpAskFile")?.click(); return; } if (a.startsWith("owp:unfile:")) ASK.splice(Number(a.slice(11)), 1);
    const before = P.open; if (ownPageAct(plook(), P, a)) { if (a === "owp:send" && P.open && P.open !== before) { P.files = []; const m = P.msg; void Promise.all(ASK.splice(0).map(customerFile)).then(() => { if (P && !P.msg) { P.msg = m; draw(); } }); } draw(); return; }
  }
  if (a === "ch:attach" && V.tab === "page") { document.getElementById("owpFile")?.click(); return; }
  if (a === "ch:attach") { document.getElementById("ohvFile")?.click(); return; }
  if (a === "ch:send" || a === "ch:sendmasked") { send(a === "ch:sendmasked"); return; }
  if (a === "ch:edit") { O.warn = []; draw(); document.getElementById("chIn")?.focus(); return; }
  if (a.startsWith("ch:details:")) { const id = a.slice(11); O.details = O.details === id ? "" : id; draw(); return; }
  if (a === "ch:closedetails") { O.details = ""; draw(); return; }
  const look = supportLookAct(sview(), V, a); if (look) { if (look.listen !== undefined) listen(look.listen); draw(); return; }
  if (a.startsWith("sow:print:")) { printPage(olvPrintHtml(sview(), V.now, V.more.more, V.page, V.logos.get(V.now.brand)?.src ?? "", a.slice(10) as "code" | "poster" | "labels")); return; }
  if (a.startsWith("ohv:see:")) { const id = a.slice(8), b = O.files.get(id), st = O; if (b) { const r = new FileReader(); r.onload = () => { st.see = { id, src: String(r.result) }; if (O === st) draw(); }; r.readAsDataURL(b); } return; }
  if (a === "ohv:actions:1") { const all = actsNow(); O.acts = all; O.actWords = ""; draw(); document.getElementById("otcFind")?.focus(); return; }
  if (a.startsWith("ohv:run:")) { const go = a.slice(8); O.acts = null; O.actWords = ""; if (go.startsWith("ohv:to:")) V.tab = "setup"; draw(); act(go); return; }
  if (a === "ohv:writer") { const x = O.D.sentOn(O.me, O.open); if (x) { const r = O.D.forWriter(O.me, O.open, `mail-${x.address}`, x.name || x.address, O.now); if (r.ok) O.msg = { level: "success", text: t("sow_saved") }; } draw(); return; }          // SANDBOX: in the cloud services/own_help_mail.py for_writer keeps the address in the vault
  if (a === "ohv:artfile") { document.getElementById("olbFile")?.click(); return; }
  if (a === "ohv:pic") { if (!O.shows.trim()) { O.msg = { level: "error", text: t("sud_empty"), fix: { label: t("olv_show_what"), focus: "ohdShows" } }; draw(); } else document.getElementById("ohdPic")?.click(); return; }
  if (a.startsWith("ohd:pic:")) { const how = a.slice(8); if (how === "ask" && ARTPIC) { O.badPic = []; putPic(ARTPIC.src, "", O.shows.trim()); draw(); } else if (ARTPIC) pfFix("article_photo", how, ARTPIC, [], articlePic); return; }
  if (a.startsWith("sow:logo:")) { logoAct(a.slice(9)); return; }
  if (a.startsWith("ohm:make:") && O.mail) {                                        // SANDBOX: the cloud makes the ticket (services/own_help_mail.py make_ticket)
    const x = O.mail.aside.find((y) => y.id === Number(a.slice(9))); if (!x) return;
    O.mail.aside = O.mail.aside.filter((y) => y !== x); const id = O.D.open({ customer: `mail-${x.id}`, name: "", way: "email", text: x.subject || x.text, lang: W.htmlLang(), at: O.now }).id!; O.D.find(id)!.mail = { sure: true }; O.D.assign(O.now); V.tab = "work"; ownDeskAct(olook(), O, `ohv:open:${id}`); draw(); return;
  }
  if (visitorAct(V.ask, a) || supportOwnAct(V, a) || ownDeskAct(olook(), O, a)) { siteCloud(); mailCloud(); trialCloud(); if (O.tab) { V.tab = O.tab; O.tab = ""; } draw(); }
}
/** When this device was last touched: only a moment in memory, never kept or sent. */
let TOUCHED = Date.now();
/** Nobody touched the desk for the business's own time: the helper goes off shift, and says so when they are back. */
function quiet(): void { TOUCHED = Date.now(); if (!O.D.goneQuiet(O.me, O.now).ok) return; O.D.assign(O.now); O.msg = { level: "info", text: t("ohn_idle"), fix: { label: t("sul_on"), act: "ohv:here:1" } }; draw(); }
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STAGES, (k) => stage((STAGES as readonly string[]).includes(k) ? (k as Stage) : "desk"));
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; panel(); stage("desk");
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => {                                         // one key for what is done often, never while somebody types
    if (V.tab !== "work" || e.ctrlKey || e.metaKey || e.altKey || !(e.target as HTMLElement).closest("#screen, body") || (e.target as HTMLElement).matches("input, textarea, select, [contenteditable]")) return; const a = ownDeskKey(O, e.key); if (!a) return;
    if (a.startsWith("#")) { const el = document.querySelector<HTMLElement>(`#screen ${a}`); if (el) { e.preventDefault(); el.focus(); } } else { const b = document.querySelector<HTMLButtonElement>(`#screen [data-act="${a}"]`); if (b && !b.disabled) { e.preventDefault(); b.click(); } }
  });
  document.addEventListener("submit", (e) => { e.preventDefault(); act(V.tab === "page" ? "owp:search" : "ohv:seek"); });
  // typing is kept where the box is drawn from, and the page is never drawn again while a box is being typed in
  document.addEventListener("input", (e) => { const i = e.target as HTMLInputElement; if (i.dataset["in"] === "sv:text") V.ask.text = i.value; else if (i.dataset["in"] === "chat") { if (V.tab === "page" && P) P.draft = i.value; else O.draft = i.value; } else if ((i.dataset["in"] ?? "").startsWith("owp:") && i.matches("input:not([type=checkbox]), textarea") && P) { ownPageInput(P, i.dataset["in"]!, i.value); if (i.dataset["in"] === "owp:text") { const el = document.getElementById("owpMay"), h = owpMayHtml(plook(), P); if (el && el.innerHTML !== h) el.innerHTML = h; } } else if ((i.dataset["in"] ?? "").startsWith("ohv:") && i.matches("input:not([type=checkbox]), textarea")) { ownDeskInput(olook(), O, i.dataset["in"]!, i.value); if (i.id === "otcFind") { const el = document.getElementById("otcFound"); if (el) el.innerHTML = otcFoundHtml(olook(), O.acts ?? [], O.actWords); } } else if ((i.dataset["in"] ?? "").startsWith("olv:") && i.matches("input:not([type=checkbox]), textarea")) supportLookInput(sview(), V, i.dataset["in"]!, i.value); else if (i.matches("input:not([type=checkbox]), textarea")) supportOwnInput(V, W.htmlLang(), i.dataset["in"] ?? "", i.value); });
  document.addEventListener("change", (e) => { const i = e.target as HTMLInputElement, k = i.dataset?.["in"] ?? ""; if (k === "owp:file") { const f = i.files?.[0]; if (f) void customerFile(f); return; } if (k === "owp:askfile") { const f = i.files?.[0]; if (f) void askFile(f); return; } if (k === "ohv:movefile") { const f = i.files?.[0], st = O; if (f) void f.text().then((x) => { ownDeskMove(st, f.name, x, f.size); if (st === O) draw(); }); return; } if (k === "ohv:artfile") { const f = i.files?.[0]; if (f) void articleFile(f); return; } if (k === "ohv:file") { const f = i.files?.[0]; if (f) void sendFile(f); return; } if (k === "ohv:picfile") { const f = i.files?.[0]; if (f) pfRead("article_photo", f, f.name, [], articlePic); return; } if (k === "sow:logofile") { const f = i.files?.[0]; if (f) pfRead("logo", f, f.name, [], logoCame); return; } if (k.startsWith("owp:")) { if (P && ownPageInput(P, k, i.value) === "chosen") drawSoon(); return; } if (k.startsWith("ohv:")) { if (i.matches("select, input[type=checkbox]") ? ownDeskInput(olook(), O, k, i.value) === "chosen" : k === "ohv:words" || k === "ohv:sfields") drawSoon(); return; }
    if (k.startsWith("olv:")) { supportLookInput(sview(), V, k, i.value, i.checked); if (i.matches("select, input[type=checkbox]")) draw(); else if (k !== "olv:day") drawSoon(); return; } if (i.matches("select, input[type=checkbox]") ? supportOwnInput(V, W.htmlLang(), k, i.value, i.checked) === "chosen" : /^sow:(name|code|welcome|assist|team)$/.test(k)) drawSoon(); });
  document.addEventListener("pointerdown", () => { DOWN = true; TOUCHED = Date.now(); }, true); document.addEventListener("keydown", () => { TOUCHED = Date.now(); }, true); for (const e of ["pointerup", "pointercancel"]) document.addEventListener(e, () => { DOWN = false; if (WAITS) drawSoon(); }, true);
  $("#panel").addEventListener("change", (e) => {
    const lang = S.lang; if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel();
    if (S.lang !== lang) stage(S.stage); else draw();                               // the sample is made again in the new language
    fitToWidth($("#rig"), S.turn === "sideways" ? 800 : Number($("#rig").dataset["width"]) || 400);
  });
  window.setInterval(() => { if (O.D.idle && V.tab !== "page" && !DOWN && Date.now() - TOUCHED >= O.D.idle * 60_000) quiet(); }, 5000);
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 400);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);

/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
