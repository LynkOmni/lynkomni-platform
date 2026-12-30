/** The website lynkomni.com (build section 5, step 1; catalog/site.v1.json), shown in a computer's browser or on a phone. Every page
 *  is drawn by the shared website part (ts/src/site.ts) from the registers: this file holds only the window, the panel and the
 *  address the visitor is on. Links move between pages inside the window; Open LynkOmni leaves for the app, which has its own emulators. */
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, pageWaiting, panelChange, panelHtml, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark } from "../../../ts/src/brand.js";
import { PAGE_RETRY, PageWait, TIMING, skeletonHtml } from "../../../ts/src/placeholder.js";
import { nameById, watchNames } from "../../../ts/src/names.js";
import { clearMySettings, freeSpace, keepValue, keptValue } from "../../../ts/src/storage.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";
import { buildFooter, mainFooterHtml, newsArt, FOOTER_EMAIL_ID } from "../../../ts/src/footer.js";
import { emailFieldHtml, wireEmails } from "../../../ts/src/emailfield.js";
import { outLinkHtml, wireOutLinks } from "../../../ts/src/outlink.js";
import { markFor } from "../../../ts/src/brand.js";
import { menuOrder } from "../../../ts/src/navigation.js";
import { LANGUAGE_FOLDERS, SITE_ORIGIN, addressIn, deviceHere, docsFrameHtml, link, pageFacts, productDemoHtml, shapeOf, siteHeaderHtml, siteMarkOf, contactOf, foundHtml, siteFindItems, writeAddress, sitePageHtml, titleOf, usd } from "../../../ts/src/site.js";
import type { SiteReal, DemoDevice, SiteData, SiteDevice, SiteLook } from "../../../ts/src/site.js";
import type { DemoVote } from "../../../ts/src/votedemo.js";
import { SiteFind } from "../../../ts/src/sitefind.js";
import type { SiteTools as SiteToolsT } from "../../../ts/src/sitetools.js";
import { LiveBlog } from "../../../ts/src/bloglive.js";
import type { InstallHost, installCardHtml as installCardT, installedHtml as installedT, switchCardHtml as switchCardT } from "../../../ts/src/noticeinstall.js";
import { qrSvg } from "../../../ts/src/qr.js";
import { LiteApp, PathWindow, deviceFacts, languageReady, lightMode, liteChoice, liteFiles } from "../../../ts/src/lite.js";
import type { LiteChoice } from "../../../ts/src/lite.js";
import { TemplateDesk, type TplKind } from "../../../ts/src/doctemplates.js";
import { deliverOutput, type OutputKind } from "../../../ts/src/outputs.js";
import { SiteChat, siteChatButton, siteChatPanel } from "../../../ts/src/sitechat.js";
import { chatToEnd, setChatPictures, type ChatLook } from "../../../ts/src/chatview.js";
import { CHAT } from "../../../ts/src/chat.generated.js";
import { wireSiteMotion } from "../../../ts/src/sitemotion.js";
import { BrowserTrail, HashWindow, MemoryWindow } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import type { docAbout as docAboutT, docAt as docAtT, docPage as docPageT } from "../../../ts/src/docslive.js";
import { late, lateReady, madeLater, wantLate, whenLate } from "../../../ts/src/later.js";
import type { OrbitSite, OrbitSiteLook } from "../../../ts/src/orbitsite.js";
import type { DocsView, docsKeep as docsKeepT, DocsHost } from "../../../ts/src/docsview.js";
import { blogAct, blogFacts, blogFactsFrom, blogInput, blogPageHtml, BL_STAFF, sampleBlog, tx } from "../../../ts/src/blogview.js";
import type { BlogPage } from "../../../ts/src/blogview.js";
import { LiveLetter } from "../../../ts/src/letterlive.js";
import { copyFieldHtml } from "../../../ts/src/copyfield.js";
import { IDEA_PATH, IdeaPage, IdeaPicture, ideaAt } from "../../../ts/src/ideaspage.js";
import type { IdeaPageLook } from "../../../ts/src/ideaspage.js";
import { NEWS_PATH, newsAct, newsFacts, newsHtml, newsPage, newsPick } from "../../../ts/src/letterpage.js";
import type { NewsPage } from "../../../ts/src/letterpage.js";
import { IdeasHost, ideasBoardHtml, ideasBoardTyped, ideasLinksHtml, ideasSheetHtml, ideasTyped } from "../../../ts/src/ideasview.js";
import type { BoardFilters } from "../../../ts/src/ideasview.js";

declare const DATA: Build & { site: SiteData; blogArt: { light: string; dark: string } };
const PAGES = ["/", "/search", "/tools/barcode-maker", "/tools/picture-resizer", "/tools/logo-maker", "/tools/shop-policy-maker", "/pricing", "/payments", "/pos", "/accounting", "/cards", "/motion", "/motion/land", "/blog", "/blog/lynkpos-sells-at-the-counter-and-online-in-one-place", "/blog/topics/run-the-office", "/blog/newsletter", "/blog/newsletter/choices", "/developers/docs/start", "/developers/docs/errors", "/developers/api/pos", "/feedback", "/about", "/names", "/solutions", "/solutions/merchants", "/how-it-works", "/faq", "/start", "/download", "/newsroom", "/investors", "/careers", "/contact", "/support", "/safety", "/trust", "/trust/security", "/trust/disclosure", "/enterprise", "/enterprise/integrations", "/partners", "/partners/accountants", "/agents", "/suppliers", "/ads", "/hardware", "/download/driver", "/brand", "/roadmap", "/developers/api", "/developers/docs", "/developers/sdks", "/marketplace", "/marketplace/delivery", "/solutions/schools", "/solutions/public-bodies", "/solutions/large-organisations", "/ads/policy", "/hardware/check", "/hardware/guides", "/hardware/order", "/tools/chat-button", "/tools/buy-button", "/verify", "/check", "/check/coverage", "/map/coverage", "/hardware/works-with", "/voting/demo", "/voting/directory", "/voting/oversight", "/voting/security", "/voting/transparency", "/voting/verify", "/availability", "/pricing/compare", "/pos/pricing", "/pos/features/devices", "/tools", "/tools/camera-planner", "/tools/loan-calculator", "/tools/margin-calculator", "/tools/qr-code-maker", "/industries", "/industries/restaurants", "/glossary", "/glossary/margin", "/templates", "/templates/invoice", "/templates/timesheet", "/gps", "/no-such-page"] as const;
const S: PanelState & { path: string; shown: "computer" | "phone"; menu: boolean; notified: string[]; device: DemoDevice; offline: boolean; trying: boolean; calc: number; group: string; ask: { q: string; asked: string; none?: boolean }; track: { q: string; asked: string; none?: boolean }; dev: SiteDevice; compare: string[]; yearly: boolean; cleared: number | null } =
  { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", path: "/", shown: "computer", menu: false, notified: [], device: "phone", offline: false, trying: false, calc: 2, group: "", ask: { q: "", asked: "" }, track: { q: "", asked: "" }, dev: deviceHere(window), compare: ["lynkacc", "lynkinv", "lynkcrm"], yearly: false, cleared: null };
const TOOL: { v: Record<string, string>; asked: Record<string, string> | null; copied?: string } = { v: {}, asked: null };   // the free tools: what is typed and what was last worked out, on this page only
const REAL: SiteReal = { text: "", asked: null, what: "", where: "", state: "", canSend: !document.documentElement.dataset["hosted"] };   // Is it real? and Report a fake: what is typed, on this page only
const TPLS = new TemplateDesk(), tplHere = (): TplKind => (DATA.site.templates ?? []).find((y) => y.path === S.path)?.id ?? "invoice";   // the free templates: what is typed, on this page only
/** The visitor's own country, language and light mode, remembered on this device (catalog/storage.v1.json site_choices), and the Lite web app. */
const SET = { open: false, choice: "auto" as LiteChoice, facts: deviceFacts(), missing: "" }, KEPT = "lynkomni.site.v1";
const APP = new LiteApp(() => redraw());
/** NOTICE: installing LynkOmni, or LynkOmni Lite where the device is weak; the steps are those of the browser it is opened in. */
const NOTE = madeLater(() => new (late<typeof InstallHost>("InstallHost"))({ redraw: () => redraw(), install: () => APP.install() })); let noteAsked = false;
const installCard = (): string => {
  if (!lateReady()) { if (!noteAsked) { noteAsked = true; whenLate(() => redraw()); wantLate(); } return ""; }                    // this page alone asks for the later part; its other cards are there already
  const why = light().on && light().why !== "choice" ? light().why : null, to = NOTE.dayWas(why !== null, light().on ? "lite" : "full");
  if (to && !(NOTE.c.said["install_card"] ?? []).length) return late<typeof switchCardT>("switchCardHtml")(to, t);
  if (APP.installed) return late<typeof installedT>("installedHtml")(t, "site:app");
  const o = NOTE.installNow(why, APP.canInstall, { opened: true }); return o ? late<typeof installCardT>("installCardHtml")(NOTE, o, t, { qr: o.way === "qr" ? qrSvg("https://lynkomni.com/download", t("nx_i_qr"), esc) : "" }) : "";
};
const PRACTICE: DemoVote = madeLater((): DemoVote => new (late<typeof DemoVote>("DemoVote"))());                           // the demo vote: worked out on this device, never kept or sent
const DEVICES_ORDER: DemoDevice[] = ["phone", "tablet", "computer"];
/** The full-screen copy of this page (web/emulators/dist/full/lynkomni-website.html, written by web/build.mjs): the website fills the browser it is opened in,
 *  phone or computer, with no frame or panel, and follows that browser's light or dark setting. */
const SITE_VIEW = document.documentElement.dataset["view"] === "site";
/** Search: what is typed stays here; the list of what can be found is made in the reader's language when the search page first opens. */
const FIND = { q: "", lang: "", at: null as SiteFind | null }, WRITE: Record<string, string> = {}, TOOLS_LATE = ["/tools/barcode-maker", "/tools/picture-resizer", "/tools/logo-maker", "/tools/shop-policy-maker"];
const TOOLS = madeLater(() => new (late<typeof SiteToolsT>("SiteTools"))(() => { if (S.path === "/tools/picture-resizer") redraw(); }, () => document.getElementById("screen") ?? document.body)), toolHere = (): boolean => lateReady() && TOOLS_LATE.includes(S.path);
function found(): string {
  if (!FIND.at || FIND.lang !== S.lang) {
    const q = FIND.q; FIND.q = ""; const P = blogPage(); FIND.q = q;    // the blog's page looks at this one, so nothing is asked while it is made
    FIND.lang = S.lang; FIND.at = new SiteFind(siteFindItems(DATA.site, lookNow(), blogs().published().map((p) => ({ path: `/blog/${p.slug}`, title: tx(P, p.title), about: tx(P, p.description) }))));
  }
  return foundHtml(lookNow(), FIND.q, FIND.at.find(FIND.q));
}
/** The published website (tools/publish_site.py): real addresses with the language as their first step, and never a sample post or idea. */
const HOSTED = document.documentElement.dataset["hosted"] === "path";
const folderOf = (lang: string): string => (lang === "en" ? "" : LANGUAGE_FOLDERS[lang] ?? lang.toLowerCase());
let FOLDER = "";                                                      // the language folder of the address now
const FOLDERS = Object.keys(DATA.i18n).map(folderOf).filter(Boolean), PATHS = new PathWindow(window, () => FOLDER, FOLDERS);
const siteShape = (): "phone" | "computer" => (window.innerWidth < 760 ? "phone" : "computer");
let STOP: (() => void) | null = null;
let DRAWN = "";                                                       // the page last drawn: a choice on it keeps what was already seen
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const WAIT = new PageWait();
/** The website sends nothing on its own: the log stays empty (Notify me keeps its consent and contact in the account, services/waitlist.py). */
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, () => "", t("no_events")); });
const NEWS = { text: "" };
const AD = { why: false, reported: false };
const redraw = (): void => { const at = $("#screen").scrollTop; draw(); $("#screen").scrollTop = at; };
const light = () => lightMode(SET.facts, SET.choice);
const keepSite = (): void => { keepValue(KEPT, JSON.stringify({ lang: S.lang, country: S.country, light: SET.choice, ...(lateReady() ? { code: DOCS.code } : CODE ? { code: CODE } : {}) })); };
/** The programming language a reader chose last time; the documentation opens in it. */
let CODE = "";
/** A new language: its words arrive first (the hosted copy fetches them once); when they cannot, the visitor keeps the one they have. */
async function speak(code: string): Promise<boolean> {
  const packs = DATA.i18n as Record<string, { native?: string; texts?: Record<string, string> }>, ok = await languageReady(code, packs, (DATA as unknown as { K?: string[] }).K ?? []);
  SET.missing = ok ? "" : packs[code]?.native ?? code; if (ok) { if (S.lang !== code) CB.restart(); S.lang = code; if (HOSTED) { FOLDER = folderOf(code); history.replaceState(history.state, "", PATHS.outside(S.path)); } }
  return ok;
}
const CB = new SiteChat();                                             // the website's chat: answered on this device, never sent or kept
setChatPictures(DATA.brand.identity);
const chatLook = (): ChatLook => ({ t, icon: (id, cls) => icon(id, cls), chip: () => "", clock: (at) => { try { return new Intl.DateTimeFormat(C.locale(), { hour: "numeric", minute: "2-digit" }).format(at); } catch { return ""; } }, reducedMotion: light().on || matchMedia("(prefers-reduced-motion: reduce)").matches });
const look = (): SiteLook => { const L = lookNow(); L.find = { q: FIND.q, html: S.path === "/search" && FIND.q ? found() : "" }; L.orbit = orbitNow(L); L.chat = { button: siteChatButton(CB, L, CHAT), panel: siteChatPanel(CB, L, chatLook(), CHAT, S.online) }; return L; };
/** The LynkSaver orbit: the visitor's own set of plans, in the later part of the page; until it is here the top bar shows still words. */
const ORBIT = madeLater(() => new (late<typeof OrbitSite>("OrbitSite"))(DATA.site.products, () => light().on));
const orbitLook = (L: SiteLook): OrbitSiteLook => ({ t: (k, v) => t(k, v), money: (c) => usd(c, L.locale), locale: L.locale, still: light().on, yearly: S.yearly, decimals: 2, label: (f) => serviceName(f), start: (label) => link("/start", label, "ws-primary"),
  ready: menuOrder((DATA.site.industries ?? []).map((x) => ({ id: x.id, label: t(`ws_ind_${x.id}`), families: x.families })), S.lang).map((x) => ({ id: x.id, name: x.label, families: x.families })), tier: (id) => t(`ws_tier_${id}`), mark: (f) => { const p = DATA.site.products.find((x) => x.family === f); return p ? siteMarkOf(L, p) : ""; } });
/** The product whose page this is, or whose document a template makes, when it has paid plans of its own to add. */
const orbitHere = (): string | undefined => DATA.site.products.find((p) => (p.page === S.path || p.family === DATA.site.templates?.find((x) => x.path === S.path)?.family) && p.tiers.includes("plus") && !p.soon)?.family;
/** The mixer stands far down the page and works out some eighty prices, so a press on Pricing never waits for it: the page shows first and the
 *  mixer takes its kept place right after. Back and Forward draw it at once, so the page stands where it stood. */
let MIX_SOON = false;
const MIX_WAIT = (): string => `<div class="ob-mixer">${skeletonHtml("table", t("loading"), 8)}</div>`, mixNow = (o: OrbitSiteLook): string => ORBIT.mixer(o, DATA.site.groups.map((g) => ({ id: g.id, name: t(`ws_g_${g.id}`), families: g.families })));
function mixSoon(): void { requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => { if (!MIX_SOON) return; MIX_SOON = false; const mix = $("#screen").querySelector(".ob-mixer"); if (mix && S.path === "/pricing" && lateReady()) { mix.outerHTML = mixNow(orbitLook(lookNow())); ORBIT.wire($("#screen")); } }))); }
const orbitNow = (L: SiteLook): SiteLook["orbit"] => { if (lateReady()) { const o = orbitLook(L); return { small: ORBIT.small(o), panel: ORBIT.panel(o), band: S.path === "/" ? ORBIT.band(o) : "", ...(S.path === "/pricing" ? { mix: MIX_SOON ? MIX_WAIT() : mixNow(o) } : {}), ...(orbitHere() ? { beside: `<div class="ob-besidebox">${ORBIT.beside(o, orbitHere()!)}</div>` } : {}) }; }
  return { small: `<span class="ob-small" data-due><span class="ob-mini" aria-hidden="true"></span><span class="ob-words" data-names="off"><small>LynkSaver</small><strong>${esc(t("sb_short_zero", { pct: new Intl.NumberFormat(L.locale, { style: "percent" }).format(.25) }))}</strong></span></span>`, panel: "", band: S.path === "/" ? `<div class="ob-large"><div class="ob-stage"></div><div class="ob-cap ob-wait"></div></div>` : "", ...(S.path === "/pricing" ? { mix: MIX_WAIT() } : {}), ...(orbitHere() ? { beside: `<div class="ob-besidebox"></div>` } : {}) }; };
const lookNow = (): SiteLook => ({ t, set: { open: SET.open, langs: SET.open ? W.options("", "").replace(/<option value="xx(-rtl)?">[^<]*<\/option>/g, "") : "", countries: SET.open ? C.options(t("sample_country")) : "", choice: SET.choice, state: light(), install: APP.canInstall, card: S.path === "/download" ? installCard() : "", installed: APP.installed, ready: APP.ready, missing: SET.missing }, lang: S.lang, dark: S.dark, country: C.pack().code, locale: C.locale(), icon, menu: S.menu, notified: S.notified,
  logo: brandMark(DATA.brand.places, "web-header", S.dark, "ws-brand", 120), emblem: markFor(DATA.brand.places, "web-showcase", S.dark, 96).svg,
  demo: { device: S.device, offline: S.offline, trying: S.trying }, calcTier: S.calc, group: S.group, ask: S.ask, ad: AD, real: REAL, track: S.track, dev: S.dev, ...(lateReady() ? { vote: PRACTICE.view } : {}), tool: TOOL, tools: (id) => (lateReady() ? TOOLS.html(id, t, C.locale()) : ""), write: WRITE, tpl: TPLS, currency: C.pack().currency, countryName: C.pack().name, compare: S.compare, yearly: S.yearly, yearlyMonths: DATA.site.yearlyMonths, cleared: S.cleared });
/** LynkBlog (catalog/blog.v1.json): the blog with its two sample posts, published through the engine from the English words, and the
 *  reader's own choices on its pages. */
const EN = (k: string): string => W.english(k);
let BLOGS: LiveBlog | null = null;       // made when the first blog page opens: checking the sample posts is work the home page never waits for
const blogs = (): LiveBlog => BLOGS ??= HOSTED ? new LiveBlog(BL_STAFF, blogFactsFrom(DATA.site)) : sampleBlog(blogFactsFrom(DATA.site), EN);
const BP: Omit<BlogPage, "L" | "art"> = { site: DATA.site, get blog() { return blogs(); }, en: EN, original: false, q: "", asked: null, voted: {}, sub: { choice: "weekly", topics: [], done: false, email: "", valid: false, consent: false, tried: false } };
/** LynkLetter: one sample letter from the newest post, and one sample reader whose private link opens the choices page. On the published website both come from the cloud. */
let NEWS_AT: NewsPage | null = null;
function letters(): NewsPage {
  if (NEWS_AT) return NEWS_AT; const now = Date.now(), day = 86_400_000, lt = new LiveLetter([{ id: "johnny", role: "writer" }, { id: "ana", role: "editor" }, { id: "grace", role: "owner" }], blogs().facts); lt.testList = ["ana"];
  if (!HOSTED) { lt.subscribe("me", ["blog", "product"], S.lang, 0, true, now - 9 * day); lt.confirm("me", now - 9 * day); const p = blogs().published()[0]; if (p) { const k = lt.create("johnny", now - 3 * day, { list: "blog", subject: p.title, preheader: EN("lb_lead"), blocks: p.blocks }).id!; lt.submit("johnny", now - 3 * day, k); lt.review("ana", now - 3 * day, k, true); lt.test("johnny", now - 3 * day, k, ["ana"]); lt.send("grace", now - 3 * day, k); } }
  return (NEWS_AT = newsPage(lt, HOSTED ? "" : "me", W.all().filter((x) => !x.code.startsWith("xx"))));
}
const isNews = (p: string): boolean => p === NEWS_PATH || p.startsWith(`${NEWS_PATH}/`);
const blogPage = (): BlogPage => Object.assign(BP, { L: look(), art: S.dark ? DATA.blogArt.dark : DATA.blogArt.light, out: (href: string, label: string) => outLinkHtml({ href, label, newTab: t("ol_new_tab") }) }) as BlogPage;
/** LynkFeedback (FEEDBACK UPDATE, catalog/ideas.v1.json): Suggest an improvement and Rate this service on every product page and the
 *  public ideas board on /feedback, through the one shared part; the visitor is a signed-in sample person. */
const IH = new IdeasHost("visitor", () => ({ service: IH.service, language: S.lang, country: C.pack().code }), HOSTED ? undefined : EN, Date.now());
const IPIC = new IdeaPicture(() => redraw()), IPAGE = new IdeaPage(IH); IH.pictureBox = () => IPIC.html(t); IH.picture = () => IPIC.take(); IH.ideaLink = (id, label) => link(`${IDEA_PATH}/${id}`, esc(label));
const ideaLook = (): IdeaPageLook => ({ t, icon, locale: C.locale(), serviceName, back: (label) => link(IDEA_PATH, esc(label)), share: (name, value) => copyFieldHtml(t, { name, value, shown: value.slice(8) }), post: (slug) => { const p = blogs().published().find((x) => x.slug === slug); return p ? link(`/blog/${slug}`, esc(p.title)) : ""; } });
const ideaPageHtml = (path: string): string | null => { const id = ideaAt(path), h = id ? IPAGE.html(id, ideaLook()) : null; return h ? `<section class="ws-sec"><div class="ws-wrap">${h}</div></section>` : null; };
const FB: BoardFilters = { view: "all", kind: "", service: "", status: "", sort: "most_voted", q: "" };
const services = (): { id: string; name: string }[] => [{ id: "lynkomni", name: "LynkOmni" }, ...DATA.site.products.map((p) => ({ id: p.family, name: p.name }))];
const serviceName = (f: string): string => f === "lynkomni" ? "LynkOmni" : DATA.site.products.find((p) => p.family === f)?.name ?? nameById(f) ?? f;
function feedbackPageHtml(): string {
  const sheet = IH.mode ? `<section class="ws-sec fk-open"><div class="ws-wrap"><div class="fk-sheetwrap">${ideasSheetHtml(IH, t, icon, serviceName)}</div></div></section>` : "";
  return `<section class="ws-hero fk-hero"><div class="ws-wrap"><div class="ws-herotext"><h1 class="ws-display">${esc(t("fk_board"))}</h1><p class="ws-lead">${esc(t("fk_lead"))}</p><div class="ws-ctas"><button type="button" class="ws-primary" data-act="fk:suggest:${esc(FB.service)}">${esc(t("fk_suggest"))}</button><button type="button" class="ws-ghost" data-act="fk:rate:${esc(FB.service)}">${esc(t("fk_rate"))}</button></div></div></div></section>${sheet}<section class="ws-sec"><div class="ws-wrap">${ideasBoardHtml(IH, FB, t, icon, services(), false)}</div></section>`;
}
/** A product page ends with its own Suggest an improvement and Rate this service. */
function productIdeas(): string { const here = DATA.site.products.find((p) => p.page === S.path); return here ? `<section class="ws-sec ws-ideas"><div class="ws-wrap">${ideasLinksHtml(t, icon, here.family)}</div></section>` : ""; }
/** The address the visitor sees: the main website carries the language as its first step (/fr/pricing); English has none. */
const address = (): string => addressIn(`${SITE_ORIGIN}${S.path}`, W.htmlLang() === "en" || S.lang.startsWith("xx") ? "en" : S.lang);
/** The footer changes only with the language, theme and country, so it is drawn once for each and kept (tap budget). */
const FOOT = { key: "", html: "", live: "" };
function footer(): string {
  const p = C.pack(), key = `${S.lang}|${S.dark}|${p.code}|${NEWS.text}`;
  if (FOOT.key === key) return FOOT.html;
  FOOT.key = key;
  return (FOOT.html = mainFooterHtml(buildFooter({ now: new Date(), lang: S.lang, words: (k) => t(k), pack: { code: p.code, name: p.name, currency: p.currency, tz: p.tz, languages: [], providers: p.providers, card_networks: p.card_networks, wallets: p.wallets } }),
    esc, (id) => DATA.icons[id] ?? "", (href, label) => outLinkHtml({ href, label, newTab: t("ol_new_tab") }), { light: markFor(DATA.brand.places, "web-footer", false, 160).svg, dark: markFor(DATA.brand.places, "web-footer", true, 160).svg },
    (label) => emailFieldHtml({ t }, { id: FOOTER_EMAIL_ID, label, text: NEWS.text }), newsArt(DATA), t("sb_zero", { pct: new Intl.NumberFormat(C.locale(), { style: "percent" }).format(.25) })));
}
/** LynkDoc (/developers/docs, its pages and /developers/api/(api)): drawn by ts/src/docsview.ts from the same registers as the APIs. */
// LynkDoc is this page's later part: nobody waits for it, or downloads it, before opening one of its pages.
const DOCS = madeLater(() => new (late<typeof DocsView>("DocsView"))()), docsAt = (p: string): string | null => (lateReady() ? late<typeof docAtT>("docAt")(p) : null);
// So is the practice vote with its security code: two pages use it, and nobody else downloads it.
const docsDue = (p: string): boolean => (p.startsWith("/developers/") || p === "/voting/demo" || p === "/voting/verify" || TOOLS_LATE.includes(p)) && !lateReady(); let docsSince = 0;
/** One of its pages opened before the part is here: a page published ahead stays as it is, otherwise its outline shows and the page follows by itself. */
function docsWait(el: HTMLElement): string | null {
  if (!docsSince) { docsSince = Date.now(); whenLate(draw); }
  wantLate(); if (!DRAWN && el.childElementCount) return null;
  const left = TIMING.SLOW_AFTER - (Date.now() - docsSince); if (left > 0) window.setTimeout(() => { if (docsDue(S.path)) draw(); }, left + 5);
  return `<div class="ws-sec" data-due><div class="ws-wrap">${skeletonHtml("text", t("loading"), 6)}${left > 0 ? "" : `<p class="ph-slow" role="status">${esc(t("ph_slow"))} <button type="button" class="ws-secondary" data-act="${PAGE_RETRY}">${esc(t("action_retry"))}</button></p>`}</div></div>`;
}
const docsHost = (): DocsHost => ({ t: (k, v) => t(k, v), lang: S.lang, act: "dx:", go: (id, label) => link(id.startsWith("api/") ? `/developers/${id}` : `/developers/docs/${id}`, esc(label)), help: `${link(`${NEWS_PATH}#developer`, esc(t("lb_nl_dev")))} · ${link("/support", esc(t("dc_help")))} · ${link("/contact", esc(t("ws_ct_nav")))}` });
DATA.site.docs = (path, w) => { const id = docsAt(path); if (!id) return null; const p = late<typeof docPageT>("docPage")(id, w); return { title: p.title, about: late<typeof docAboutT>("docAbout")(p) || w("ws_dc_lead") }; };
const docsHtml = (path: string): string | null => { const id = docsAt(path); return id || path === "/developers/docs" ? docsFrameHtml(DATA.site, look(), path, id ? DOCS.page(docsHost(), id) : DOCS.home(docsHost())) : null; };
function facts(): void {
  const f = S.path.startsWith("/blog") ? { ...pageFacts(DATA.site, S.path, S.lang, t), ...(isNews(S.path) ? newsFacts(blogPage(), letters(), S.path) : blogFacts(blogPage(), S.path)) } : pageFacts(DATA.site, S.path, S.lang, t);
  const here = DATA.site.products.find((p) => p.page === S.path);
  $("#facts").innerHTML = `${here?.placeholder ? `<p class="note">${esc(t("ws_placeholder_prices"))}</p>` : ""}<dl><dt>${esc(t("ws_f_title"))}</dt><dd>${esc(f.title)}</dd><dt>${esc(t("ws_f_desc"))}</dt><dd>${esc(f.description)}</dd>
    <dt>${esc(t("ws_f_address"))}</dt><dd><code>${esc(f.canonical)}</code></dd><dt>${esc(t("ws_f_langs"))}</dt><dd>${f.langs}</dd>
    <dt>${esc(t("ws_f_data"))}</dt><dd><pre>${esc(JSON.stringify(f.data, null, 1) ?? "")}</pre></dd></dl>`;
  $("#factsHead").textContent = t("ws_facts");
}
/** What of the very first page is still to be drawn: everything below its opening. */
let REST: (() => void) | null = null;
function draw(): void {
  const el = $("#screen"); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); if (light().on) el.setAttribute("data-mode", "lite"); else el.removeAttribute("data-mode");
  const due = docsDue(S.path) ? docsWait(el) : ""; if (due === null) return;
  STOP?.();                                                         // the content waits; the header stays
  const top = `${siteHeaderHtml(DATA.site, look())}<main id="main" class="ws-main" tabindex="-1" data-wait-area data-shape="${shapeOf(S.path)}">${due ? due : S.path === "/feedback" ? feedbackPageHtml() : S.path.startsWith("/feedback/") ? ideaPageHtml(S.path) ?? sitePageHtml(DATA.site, look(), S.path) : ((isNews(S.path) ? newsHtml(blogPage(), letters(), S.path) : S.path.startsWith("/blog") ? blogPageHtml(blogPage(), S.path) : docsHtml(S.path)) ?? sitePageHtml(DATA.site, look(), S.path) + productIdeas())}</main>`;
  // The footer stays where it is while only the header and the page change (speed budget: a tap never lays the footer out again);
  // a new language, theme or country draws everything.
  // The very first time, only what stands above the fold is drawn: the header and the page's opening. The rest of a long home page and its footer follow right after (REST), before the page calls itself ready.
  const opening = !el.firstElementChild && !HOSTED && S.path === "/" && !document.documentElement.dataset["shown"] ? top.indexOf("</section>", top.indexOf("<main ")) : -1, cut = opening < 0 ? 0 : opening + "</section>".length;
  REST = null;
  const page = el.querySelector<HTMLElement>(":scope > .ws-page"), live = page?.querySelector<HTMLElement>(":scope > footer.mainfoot"), liveKey = `${S.lang}|${S.dark}|${C.pack().code}`;
  if (page && live && FOOT.live === liveKey) {
    const tpl = document.createElement("template"); tpl.innerHTML = top;
    [...page.children].forEach((c) => { if (c !== live) c.remove(); });
    page.insertBefore(tpl.content, live);
  } else if (cut) { el.innerHTML = `<div class="ws-page">${top.slice(0, cut)}</main></div>`; REST = () => { el.querySelector("#main")!.insertAdjacentHTML("beforeend", top.slice(cut, -"</main>".length)); el.querySelector(".ws-page")!.insertAdjacentHTML("beforeend", footer()); FOOT.live = liveKey; REST = null; STOP?.(); wire(el, false); }; }
  else { el.innerHTML = `<div class="ws-page">${top}${footer()}</div>`; FOOT.live = liveKey; }
  const again = DRAWN === `${S.path}|${S.lang}|${S.dark}`; DRAWN = `${S.path}|${S.lang}|${S.dark}`;
  if (HOSTED && FOLDER) for (const a of el.querySelectorAll<HTMLAnchorElement>("a[href^='/']")) { const h = a.getAttribute("href") ?? "/"; if (PATHS.inside(h) === h) a.setAttribute("href", PATHS.outside(h)); }   // links to copy or open in a new tab keep the language
  wire(el, again);
  const win = $("#win"); win.dataset["device"] = S.shown; win.setAttribute("data-turn", S.shown === "phone" ? (S.turn ?? "upright") : "upright");
  applyLayout(el, layoutFor(DEVICES, SITE_VIEW ? { interface: S.shown === "phone" ? "phone.touch" : "computer.pointer", width: window.innerWidth, height: window.innerHeight }
    : S.shown === "phone" ? turnedShape(S.turn ?? "upright", { interface: "phone.touch", width: 390, height: 844 }) : { interface: "computer.pointer", width: 1280, height: 800 }));
  bar();
  $("#url").textContent = address(); const a = document.getElementById("address"); if (a) a.textContent = address();
  document.title = `${titleOf(DATA.site, S.path, t)} · LynkOmni Website`;
  facts();
  pageWaiting(WAIT, S, el, t, draw);
}
/** Movement, the email box and the links out, for everything that stands on the page now. */
function wire(el: HTMLElement, again: boolean): void {
  STOP = wireSiteMotion({ root: el, scroller: el, still: () => light().on, locale: () => C.locale(), again,
    onDemoTick: () => {                                               // the walkthrough moves to the next device; only it is redrawn
      if (S.trying) return;
      S.device = DEVICES_ORDER[(DEVICES_ORDER.indexOf(S.device) + 1) % DEVICES_ORDER.length] ?? "phone";
      const box = el.querySelector("[data-demo] > .ws-dev"); if (box) box.outerHTML = productDemoHtml(DATA.site, look(), S.path);
    } });
  wireEmails(el, { t, onEmail: (id, v) => { if (id === "blEmail") { BP.sub.email = v.text; BP.sub.valid = v.valid; } else if (id === "nlEmail") { letters().email = v.text; letters().valid = v.valid; } else NEWS.text = v.text; } });
  if (lateReady()) ORBIT.wire(el);
  wireOutLinks(el, { t: () => t, icon: (id) => DATA.icons[id] ?? "" });   // every link that leaves LynkOmni asks first (EXTERNAL LINKS)
}
/** Back and Forward (NAVIGATION UPDATE 102): every page has its own address and every move goes through the one shared
 *  history part. The full-screen copy runs on the real browser's history (the address after the #); the framed emulator on
 *  its own in-memory history with the browser bar's Back, Forward and Reload, Alt with the arrows and the mouse's buttons. */
let TRAIL: BrowserTrail;
function open(path: string, scroll: number): void {
  TOOL.v = {}; TOOL.asked = null; Object.assign(REAL, { text: "", asked: null, what: "", where: "", state: "" });
  S.path = path; S.menu = false; SET.open = false; CB.open = false; S.trying = false; S.offline = false; S.device = "phone"; S.cleared = null; MIX_SOON = path === "/pricing" && lateReady(); draw(); if (MIX_SOON) mixSoon();
  // Once the lists stand in the reader's alphabet (a watcher sorts them right after this): asking for focus or the scroll place makes the browser lay the page out, and it does that once now, not twice.
  queueMicrotask(() => { if (S.path !== path) return; $("#main")?.focus({ preventScroll: true }); restoreScroll(scroll); });
}
/** Back puts the page where it was: the place is set again while the page is still filling in (waiting parts, pictures), never past 1.5 s. */
let RESTORE = 0;
function restoreScroll(to: number): void {
  const el = $("#screen"), mine = ++RESTORE, until = performance.now() + 1500;
  const step = () => { if (mine !== RESTORE) return; el.scrollTop = to; if (Math.abs(el.scrollTop - to) > 1 && performance.now() < until) requestAnimationFrame(step); };
  step();
  el.addEventListener("wheel", () => { RESTORE += 1; }, { once: true, passive: true });   // the person scrolls: their place wins
}
function go(path: string): void {
  if (path === S.path && !S.menu && !SET.open && !CB.open) { $("#screen").scrollTop = 0; return; }
  if (TRAIL.go("page", path).did === "refused") return;
  open(path, 0);
}
/** A link to a page, or to one part of it ("/trust/security#notifications"). */
function goPart(to: string): void { const [path = "/", part] = to.split("#"); if (path === NEWS_PATH && part) newsPick(letters(), part); go(path || S.path); if (part) { const d = document.getElementById(part); if (d instanceof HTMLDetailsElement) d.open = true; } if (part) { const show = (): void => document.getElementById(part)?.scrollIntoView({ block: "start" }); queueMicrotask(show); setTimeout(show, 250); } }
/** The browser bar's buttons follow what Back and Forward can do; their names are in the visitor's language. */
function bar(): void {
  if (!TRAIL) return;
  const set = (id: string, word: string, on: boolean) => { const b = document.getElementById(id) as HTMLButtonElement | null; if (b) { b.disabled = !on; b.setAttribute("aria-label", t(word)); b.title = t(word); } };
  set("hBack", "ws_back", TRAIL.trail.canBack()); set("hFwd", "ws_forward", TRAIL.trail.canForward()); set("hReload", "ws_reload", true);
}
function act(a: string): void {
  if (toolHere()) { const r = TOOLS.act(a, t, { lang: S.lang, dir: W.dir(), locale: C.locale() }); if (r === "draw") redraw(); if (r) return; }
  if (a === "nc:switch:lite" || a === "nc:switch:full") { NOTE.desk.notNow("install_card"); act(`site:lite:${a.endsWith("lite") ? "on" : "off"}`); return; }
  if (a.startsWith("nc:") && lateReady()) { NOTE.actInstall(a.split(":")[1] ?? ""); return; }                                     // the install card (NOTICE)
  const [k = "", v = "", x = ""] = a.split(":");
  if (k === "nl") { if (newsAct(letters(), S.path, a, Date.now(), { lang: S.lang, tzMin: -new Date().getTimezoneOffset() })) { const keep = $("#screen").scrollTop; draw(); $("#screen").scrollTop = keep; } return; }
  if (k === "bl") { if (blogAct(blogPage(), S.path, a)) { const keep = $("#screen").scrollTop; draw(); $("#screen").scrollTop = keep; } return; }
  if (k === "fp") { const r = IPAGE.act(ideaAt(S.path) ?? "", a, Date.now()); if (r === "gone") go("/feedback"); else redraw(); return; }
  if (k === "fk" && v === "view") { FB.view = x === "next" ? "next" : "all"; redraw(); return; }
  if (k === "fk" && IPIC.act(v, x)) { redraw(); return; }
  if (k === "fk") { if (v === "send" && IH.title.trim()) { IH.act(a, Date.now()); if (IH.mode === "sent") IPIC.clear(); redraw(); return; } if (v === "close" || v === "notnow" || v === "skip") IPIC.clear(); IH.act(a, Date.now()); if ((v === "suggest" || v === "rate") && x) FB.service = x; if (S.path !== "/feedback" && IH.mode) { go("/feedback"); return; } const keep = $("#screen").scrollTop; draw(); $("#screen").scrollTop = keep; return; }
  if (k === "dx") { const keep = $("#screen").scrollTop, r = DOCS.act(docsHost(), docsAt(S.path), a.slice(3)); if (r?.file) late<typeof docsKeepT>("docsKeep")(r.file); draw(); $("#screen").scrollTop = keep; return; }
  if (k === "ob" && lateReady()) { const keep = $("#screen").scrollTop, what = ORBIT.act(a, orbitLook(lookNow())); if (what === "pricing") { go("/pricing"); return; } draw(); $("#screen").scrollTop = keep; document.querySelector<HTMLElement>(v === "close" ? "[data-act='ob:panel']" : `[data-act="${CSS.escape(a)}"]`)?.focus({ preventScroll: true }); return; }
  if (k === "support") { IH.close(); go("/support"); return; }
  if (k === "ad") { if (v === "why") AD.why = !AD.why; else if (v === "report") AD.reported = true; redraw(); return; }   // the sample ad on /ads: nothing is counted or sent
  if (k !== "site") return;
  if (v === "menu") { if (SET.open || CB.open) { SET.open = false; CB.open = false; TRAIL.closedPopup(); } S.menu = !S.menu; if (S.menu) TRAIL.openPopup("menu"); else TRAIL.closedPopup(); }
  else if (v === "try") S.trying = true;
  else if (v === "device" && (x === "phone" || x === "tablet" || x === "computer")) { S.device = x; S.trying = true; }
  else if (v === "offline") S.offline = !S.offline;
  else if (v === "calc") S.calc = x === "0" ? 0 : Number(x) || 2;
  else if (v === "group") S.group = x;
  else if (v === "ask") S.ask = { q: S.ask.q, asked: S.ask.q.trim().slice(0, 200), none: !S.ask.q.trim() };            // the product question box: answered on the page, never kept or sent
  else if (v === "track") S.track = { q: S.track.q, asked: S.track.q.trim().slice(0, 200), none: !S.track.q.trim() };   // the Track box: only the form of the number is checked here
  else if (v === "dev" && (x === "small" || x === "phone" || x === "tablet" || x === "large")) S.dev = { ...S.dev, size: x };   // Will It Work?: worked out here, never sent
  else if (v === "dev" && (x === "touch" || x === "keys" || x === "camera" || x === "sound")) S.dev = { ...S.dev, [x]: !S.dev[x] };
  else if (v === "cmp" && x) S.compare = S.compare.includes(x) ? S.compare.filter((f) => f !== x) : S.compare.length < 3 ? [...S.compare, x] : S.compare;   // Compare Products: at most three
  else if (v === "tpl") {
    const kind = tplHere();
    if (x === "out") { if (TPLS.doc) deliverOutput(TPLS.doc, (a.split(":")[3] ?? "print") as OutputKind); return; }
    if (x === "g") TPLS.press(kind, a.split(":").slice(3).join(":"));
    else { const nf = (n: number, places: number, exact: boolean): string => { try { return new Intl.NumberFormat(C.locale(), { minimumFractionDigits: exact ? places : 0, maximumFractionDigits: places }).format(n / 10 ** places); } catch { return String(n / 10 ** places); } };
      TPLS.make(kind, t, t(["delivery_note", "payslip", "timesheet"].includes(kind) ? `ws_tp_${kind}` : `ws_gl_${kind}`), { lang: S.lang, dir: W.dir(), fmt: nf, currency: C.pack().currency ?? "" }); }
  }
  else if (v === "real") {                                             // checked here and never sent; only Report a fake goes to the safety desk
    if (x === "check") REAL.asked = REAL.text.trim(); else if (x === "what") REAL.what = a.split(":")[3] ?? "";
    else REAL.state = REAL.what && REAL.where.trim() ? "sent" : "bad";
  }
  else if (v === "tool") { TOOL.asked = { ...TOOL.v }; }
  else if (v === "vote") {
    const redraw = (): void => { if (!S.path.startsWith("/voting/")) return; const at = $("#screen").scrollTop; draw(); $("#screen").scrollTop = at; };
    if (x === "pick") PRACTICE.pick(Number(a.split(":")[3])); else if (x === "again") PRACTICE.again(); else if (x === "relock") PRACTICE.relock();
    else { const work = x === "lock" ? PRACTICE.lock() : x === "device" ? PRACTICE.device() : x === "cast" ? PRACTICE.cast() : x === "count" ? PRACTICE.count() : x === "check" ? PRACTICE.verify(false) : x === "change" ? PRACTICE.verify(true) : null; if (work) PRACTICE.run(work, redraw); return; }
  }
  else if (v === "period") S.yearly = x === "year";
  else if (v === "clear") S.cleared = clearMySettings();                         // Clear my settings: only the visitor's own choices on this device
  else if (v === "app") return;                                                   // Open LynkOmni leaves the website for the app: its own emulators
  else if (v === "notify" && x && !S.notified.includes(x)) S.notified.push(x);   // told once: consent and contact live in the account (services/waitlist.py)
  else if (v === "chat") {                                                          // the website's chat: one pop-up at a time
    if (S.menu || SET.open) { S.menu = false; SET.open = false; TRAIL.closedPopup(); }
    CB.toggle(lookNow()); if (CB.open) TRAIL.openPopup("chat"); else TRAIL.closedPopup();
    redraw(); chatEnd(); document.querySelector<HTMLElement>(CB.open ? "#wsChat input" : ".ws-chatbtn")?.focus(); return;
  }
  else if (v === "cb") {
    if (x === "send" || x === "sendmasked") { if (!CB.send(DATA.site, lookNow(), CHAT, x === "sendmasked")) { document.getElementById("chIn")?.focus(); return; } } else if (x === "choice") CB.choose(lookNow(), a.split(":")[4] ?? ""); else if (x === "edit") CB.warning = [];
    redraw(); chatEnd(); document.getElementById("chIn")?.focus(); return;
  }
  else if (v === "globe") { if (S.menu || CB.open) { S.menu = false; CB.open = false; TRAIL.closedPopup(); } SET.open = !SET.open; SET.missing = ""; if (SET.open) TRAIL.openPopup("settings"); else TRAIL.closedPopup(); redraw(); document.querySelector<HTMLElement>(SET.open ? "#wsSet button" : ".ws-globe")?.focus(); return; }
  else if (v === "lite") { SET.choice = liteChoice(x); keepSite(); }
  else if (v === "install") { void APP.install(); return; }
  const keep = $("#screen").scrollTop; draw(); $("#screen").scrollTop = keep;       // a choice on the page keeps the place on it
}
const chatEnd = (): void => { const el = document.getElementById("wsChat"); if (el) chatToEnd(el); };
function fit(): void {
  if (SITE_VIEW) { document.documentElement.style.setProperty("--fit", "1"); return; }
  fitToWidth($("#rig"), S.shown === "phone" ? (S.turn === "sideways" ? 860 : 420) : 1280);
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + anyDeviceHtml(t);
  stateButtons($("#stateButtons"), PAGES, (k) => go(k));
  const lg = document.getElementById("log"); if (lg) lg.innerHTML = LOG.html(esc, () => "", t("no_events"));
}
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  if (SITE_VIEW) {
    S.shown = siteShape();
    try { S.dark = matchMedia("(prefers-color-scheme: dark)").matches; } catch { /* the light theme */ }
    addEventListener("resize", () => { const was = S.shown; S.shown = siteShape(); if (TRAIL) TRAIL.trail.device = S.shown === "phone" ? "phone" : "computer"; if (was !== S.shown && S.menu) TRAIL.closedPopup(); if (was !== S.shown) S.menu = false; draw(); });
  }
  { const f = /^\/([^/]+)/.exec(location.pathname)?.[1] ?? ""; if (HOSTED && FOLDERS.includes(f)) FOLDER = f; }
  TRAIL = new BrowserTrail(HISTORY_RULES, HOSTED ? PATHS : SITE_VIEW ? new HashWindow(window) : new MemoryWindow("/"), {
    show: (path, state) => open(path, typeof state["scroll"] === "number" ? state["scroll"] : 0),
    view: () => ({ scroll: $("#screen").scrollTop }),
    closePopup: () => { S.menu = false; SET.open = false; CB.open = false; const keep = $("#screen").scrollTop; draw(); $("#screen").scrollTop = keep; },
  }, { device: S.shown === "phone" ? "phone" : "computer", keys: !SITE_VIEW });
  S.path = TRAIL.trail.here.address;
  let kept: { lang?: string; country?: string; light?: string; code?: string } = {};
  try { kept = JSON.parse(keptValue(KEPT) ?? "{}") as typeof kept; } catch { /* unreadable: the usual start */ }
  CODE = typeof kept.code === "string" ? kept.code : ""; whenLate(() => { DOCS.input(docsHost(), "code", CODE); }); SET.choice = liteChoice(kept.light); if (kept.country && DATA.packs[kept.country]) S.country = kept.country;
  // the visitor's page first: the review panel beside it is drawn right after it, before the page calls itself ready, so its lists of countries and languages never hold up the first screen
  const beside = (): void => { REST?.(); panel(); $(".panel").style.visibility = ""; }, start = (): void => { $(".panel").style.visibility = "hidden"; draw(); fit(); if (document.documentElement.dataset["shown"]) beside(); else (window as Window & { __rest?: () => void }).__rest = beside; void APP.start(); void freeSpace().then((mb) => { if (mb === undefined) return; const was = light().on; SET.facts = { ...SET.facts, storage_mb: mb }; if (light().on !== was) redraw(); }); };
  // the published page speaks the language of its address; only the installed app opens in the language the person chose
  const byAddress = Object.keys(DATA.i18n).find((l) => folderOf(l) !== "" && folderOf(l) === FOLDER), mine = kept.lang && kept.lang in DATA.i18n ? kept.lang : "en";
  const own = HOSTED ? byAddress ?? (matchMedia("(display-mode: standalone)").matches ? mine : "en") : mine;
  if (own !== "en" && liteFiles()) void speak(own).then((ok) => { if (ok || !HOSTED) start(); });   // no words, no internet: the page as it was published stays
  else { S.lang = own; start(); }
  document.addEventListener("click", (e) => {
    if (HOSTED && (e.ctrlKey || e.metaKey || e.shiftKey)) return;      // a new tab is the browser's own business
    const g = (e.target as HTMLElement).closest<HTMLElement>("[data-go]");
    if (g) { e.preventDefault(); goPart(g.dataset["go"] ?? "/"); return; }
    const f = (e.target as HTMLElement).closest<HTMLAnchorElement>("footer.mainfoot a[href^='/']");   // the footer's own pages open on the website
    if (f) { e.preventDefault(); goPart(PATHS.inside(f.getAttribute("href") ?? "/")); return; }
    const h = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-hist]");
    if (h && !h.disabled) { const w = h.dataset["hist"]; if (w === "back") TRAIL.back(); else if (w === "forward") TRAIL.forward(); else { const keep = $("#screen").scrollTop; draw(); $("#screen").scrollTop = keep; } return; }
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? "");
  });
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement, k = el.dataset["in"] ?? ""; if (IPAGE.input(k, el.value) || (toolHere() && TOOLS.input(el, t))) return; if (k.startsWith("bl:")) blogInput(blogPage(), S.path, k, el.value); else if (k.startsWith("dx:") && el.tagName !== "SELECT") { if (DOCS.input(docsHost(), k.slice(3), el.value) === "found") $("#dxFound").innerHTML = DOCS.found(docsHost()); } else if (k === "site:ask") S.ask.q = el.value; else if (k === "chat") CB.draft = el.value; else if (k === "site:real:text") REAL.text = el.value; else if (k === "site:real:where") REAL.where = el.value; else if (k === "site:track") S.track.q = el.value; else if (k === "site:find") { FIND.q = el.value; const box = document.getElementById("wsFound"); if (box) box.innerHTML = found(); } else if (k.startsWith("site:write:")) { WRITE[k.slice(11)] = el.value.slice(0, 1500); const go = document.getElementById("wsWriteGo"); if (go) go.setAttribute("href", writeAddress(contactOf(DATA.site, "/enterprise"), t, WRITE, S.country === "XX" ? "" : C.pack().name)); } else if (k.startsWith("site:tpl:v:")) TPLS.v[k.slice(11)] = el.value; else if (k.startsWith("site:tpl:g:")) TPLS.grid(tplHere()).input(k.slice(11), el.value); else if (k.startsWith("site:tool:")) TOOL.v[k.slice(10)] = el.value; else if (k === "fk:q") { FB.q = el.value; ideasBoardTyped(document, IH, FB, t, icon, services()); } else if (k.startsWith("fk:")) { IH.input(k, el.value); ideasTyped(document, IH, k, t, icon, serviceName); } });
  document.addEventListener("change", (e) => { const el = e.target as HTMLInputElement, f = el.files?.[0]; if (el.dataset?.["file"] === "fk:pic" && f) IPIC.file(f); else if (el.dataset && toolHere()) TOOLS.change(el, t); });
  document.addEventListener("change", (e) => { const el = e.target as HTMLSelectElement, w = el.dataset?.["set"]; if (w === "country") { S.country = el.value; keepSite(); panel(); redraw(); } else if (w === "languages") void speak(el.value).then((ok) => { if (ok) { keepSite(); panel(); } redraw(); document.getElementById("wsSetLang")?.closest("label")?.querySelector("button")?.focus(); }); });
  document.addEventListener("change", (e) => { const el = e.target as HTMLSelectElement; if (el.tagName === "SELECT" && el.dataset?.["in"]?.startsWith("dx:") && DOCS.input(docsHost(), el.dataset["in"].slice(3), el.value) === "draw") { if (el.dataset["in"] === "dx:code") { CODE = el.value; keepSite(); } const keep = $("#screen").scrollTop; draw(); $("#screen").scrollTop = keep; } });
  document.addEventListener("change", (e) => { const el = e.target as HTMLSelectElement, k = el.dataset?.["in"] ?? ""; if (k === "nl:lang") { act(`nl:lang:${el.value}`); return; } if (k === "fk:svc" || k === "fk:kindof" || k === "fk:st" || k === "fk:sort") { if (k === "fk:svc") FB.service = el.value; else if (k === "fk:st") FB.status = el.value; else if (k === "fk:kindof") FB.kind = el.value; else FB.sort = el.value as BoardFilters["sort"]; const keep = $("#screen").scrollTop; draw(); $("#screen").scrollTop = keep; } });   // typing on the blog is kept without drawing again
  document.addEventListener("keydown", (e) => { const el = e.target as HTMLInputElement; if (e.key === "Enter" && (el.dataset?.["in"] === "bl:q" || el.dataset?.["in"] === "bl:ask")) { e.preventDefault(); act(el.dataset["in"] === "bl:q" ? "bl:search" : "bl:ask"); return; } if (e.key === "Enter" && el.dataset?.["in"] === "dx:ask") { e.preventDefault(); act("dx:ask"); return; } if (e.key === "Enter" && el.dataset?.["in"] === "chat") { e.preventDefault(); act("site:cb:send"); return; } if (e.key === "Enter" && (el.dataset?.["in"] === "site:ask" || el.dataset?.["in"] === "site:track")) { e.preventDefault(); act(el.dataset["in"]!); return; } });
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (el.dataset?.["obIn"] !== undefined && lateReady()) ORBIT.typed(el.id, el.value); });
  document.addEventListener("keydown", (e) => { const el = e.target as HTMLInputElement; if (e.key === "Enter" && el.dataset?.["obIn"] !== undefined) { e.preventDefault(); act(el.id === "obBudget" ? "ob:budget" : "ob:now"); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && lateReady() && ORBIT.open) { e.preventDefault(); act("ob:close"); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && SET.open) { e.preventDefault(); act("site:globe"); } else if (e.key === "Escape" && CB.open) { e.preventDefault(); act("site:chat"); } else if (e.key === "Escape" && S.menu) { e.preventDefault(); act("site:menu"); document.querySelector<HTMLElement>(".ws-menubtn")?.focus(); } });   // Escape closes the menu (102.6)
  $("#panel").addEventListener("change", (e) => { if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); draw(); fit(); });
  $("#cShown").addEventListener("change", (e) => { S.shown = (e.target as HTMLSelectElement).value === "phone" ? "phone" : "computer"; if (S.menu) TRAIL.closedPopup(); TRAIL.trail.device = S.shown; S.menu = false; draw(); fit(); });
}
main();
/** The orbit takes its kept place when the later part is here; nothing else is drawn again. */
whenLate(() => { const o = orbitNow(lookNow())!, el = $("#screen"), slot = el.querySelector(".ob-slot"), big = el.querySelector(".ob-large"); if (slot) slot.innerHTML = o.small; if (big && o.band) big.outerHTML = o.band; const mix = el.querySelector(".ob-mixer"), by = el.querySelector(".ob-besidebox"); if (mix && o.mix) mix.outerHTML = o.mix; if (by && o.beside) by.outerHTML = o.beside; ORBIT.wire(el); });
/** Every Lynk name on the website carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
/** The device's own on-screen keyboard on a phone (owner, 2026-11-27): the newsletter box types with the keyboard inside the screen. */
new DeviceKeyboard(() => (S.shown === "phone" && !SITE_VIEW ? document.getElementById("screen") : null), (k) => t(k));   // a real phone uses its own keyboard
