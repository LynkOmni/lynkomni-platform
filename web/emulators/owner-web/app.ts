/** The owner's Business app in a browser on a laptop (42 J build section 3; 44 C web rule; 45 D automation control panel).
 *  Today at a glance, sales, registered devices, staff and shifts with cash differences, agent commissions matched to partner
 *  statements, the automation control panel and history at app.lynkomni.com/business/automations ("Why did this happen?" and an
 *  off switch for each), and data sharing with suppliers (one consent each, withdrawable). Selling is not here: the till needs a
 *  registered device, so "New sale" explains that instead of opening a till in the browser. */
import type { sampleAdverts } from "../../../ts/src/adpagesview.js";
import type { studioFile } from "../../../ts/src/adstudio.js";
import type { AdPages, AdpHost, AdpLook } from "../../../ts/src/adpagesview.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import type { UserState } from "../../../ts/src/pos.js";
import { homeCards, webRule } from "../../../ts/src/business.js";
import { matchStatement } from "../../../ts/src/agent.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, newId, panelChange, panelHtml, stateButtons, appMainFooter, pageWaiting, randomBelow } from "../../../ts/src/emulator.js";
import { hardwareNoneHtml, turnFixedHtml } from "../../../ts/src/devicenote.js";
import { emailFieldHtml, wireEmails } from "../../../ts/src/emailfield.js";
import { outLinkHtml, wireOutLinks } from "../../../ts/src/outlink.js";
import { chatWords } from "../../../ts/src/chatlinks.js";
import { RnOwnSample, RnOwnView } from "../../../ts/src/rianownview.js";
import type { RnHost } from "../../../ts/src/rianview.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { eyeMoneyHtml } from "../../../ts/src/eye.js";
import { FOOTER_EMAIL_ID } from "../../../ts/src/footer.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark } from "../../../ts/src/brand.js";
import type { practiceShop } from "../../../ts/src/hwlive.js";
import type { practicePrinting, printingAct, printingFile, printingHtml, printingInput, printingOpened } from "../../../ts/src/printview.js";
import type { dvState, hardwareAct, hardwarePageHtml } from "../../../ts/src/hwview.js";
import { panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import { buildPack } from "../../../ts/src/assist.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DeviceMode, deviceChoiceHtml } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { firstColumnHtml, launcherGroupsHtml, orderedMenuHtml } from "../../../ts/src/appshell.js";
import { ideasLinksHtml, ideasService } from "../../../ts/src/ideasview.js";
import { menuNoticeAct, menuNoticeHtml, setMenuViewer } from "../../../ts/src/menuorder.js";
setMenuViewer({ id: "owner", recent: true });   // MENU ORDER: the owner's own pins and recent items on their own computer
import type { BarLook } from "../../../ts/src/appshell.js";
import { NAV } from "../../../ts/src/navigation.generated.js";
import type { InvView } from "../../../ts/src/invview.js";
import { XD_STATES, OFFICE_PAGES, OFFICE_PATHS, OFFICE_SERVICES, WORK_PAGES, WORK_PATHS, WORK_SERVICES } from "../../../ts/src/officepages.js";
import type { OfficeService, WorkService } from "../../../ts/src/officepages.js";
import type { OfficeView } from "../../../ts/src/officeview.js";
import type { WorkView } from "../../../ts/src/workview.js";
import type { pfInvoicerFor } from "../../../ts/src/portlive.js";
import { late, lateReady, madeLater, whenLate } from "../../../ts/src/later.js";
import { skeletonHtml } from "../../../ts/src/placeholder.js";
import { nameById, watchNames, namePair, iconOf, nameLabel } from "../../../ts/src/names.js";
import { mayShow, slotHtml, whyHtml } from "../../../ts/src/ads.js";
import { NAME_INFO_KEYS } from "../../../ts/src/nameinfo.js";
import { Tracking } from "../../../ts/src/tracking.js";
import { REGISTER } from "../../../ts/src/tracking.generated.js";
import { towerHtml, exceptionsHtml, scanHtml, extraStepsHtml } from "../../../ts/src/trackview.js";
import { trackRequestsHtml, trackTakeHtml } from "../../../ts/src/tracklinks.js";
import type { AskRow, DeskLook } from "../../../ts/src/tracklinks.js";
import type { TowerLook } from "../../../ts/src/trackview.js";
import { SHARED_PAGES, sampleShared, sharedPage, sharedAct, sharedInput, plansLimitsHtml } from "../../../ts/src/sharedview.js";
import type { PlansPage, PpLook, PpProduct } from "../../../ts/src/planspage.js";
import type { saverDoor } from "../../../ts/src/saverdoor.js";
import type { SaverTool, SxLook } from "../../../ts/src/savertoolview.js";
import type { SharedLook, SharedPage, ConsentLink } from "../../../ts/src/sharedview.js";
import { LeaveGuard, ScreenTrail, wireBrowserBar } from "../../../ts/src/history.js";
import { OwnRoles } from "../../../ts/src/ownroles.js";
import { ACCESS_KINDS, AccessGate, BASE_ROLES, accessState, permissionsPageHtml, pmRoleChange, teamRolesHtml } from "../../../ts/src/permissions.js";
import type { Access, AccessState, PmPerson } from "../../../ts/src/permissions.js";
import { stepUpHtml, stepUpOpen, waysAct, waysInput, waysStart, waysTyped } from "../../../ts/src/waysview.js";
import type { WaysLook } from "../../../ts/src/waysview.js";
import { codeFieldHtml, wireCodes } from "../../../ts/src/codefield.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { passDeskHtml, psDesk } from "../../../ts/src/passview.js";
import type { PsLook } from "../../../ts/src/passview.js";
import { WorkApps, waSample, workAppsHtml } from "../../../ts/src/workapps.js";
import { countryNamer, type FieldPack } from "../../../ts/src/fields.js";
import { SuggestHost, sgCardHtml, sgCentreHtml, sgFirstHtml, sgPanelHtml } from "../../../ts/src/suggestview.js";
import type { SgLook } from "../../../ts/src/suggestview.js";
import { sgLinksFor } from "../../../ts/src/suggest.js";
const SIDE_W = 200;   // px of room the 220 px sidebar gives its brand place (side-menu: logo from 140 px)

interface Auto { id: string; level: string; assist: string | null; trigger: string; min_tier: string | null; default: string }
declare const DATA: Build & { saverPlans: PpProduct[]; automations: Auto[]; autoSystem: { days: number; maxPerDay: number; afterHours: number }; planLimits: Record<string, Record<string, Record<string, number | null>>>; consentLinks: ConsentLink[]; launcher: { family: string; name: string; app: string }[]; taxBp: Record<string, number>; sgFamilies: Record<string, { name: string; from_cents: number }> };
type Page = "today" | "sales" | "devices" | "staff" | "commissions" | "automations" | "sharing" | "tracking" | SharedPage | "plans" | "saver_tool" | "suggestions" | "adverts" | "work_apps" | "passes";
const PAGES: Page[] = ["today", "sales", "devices", "staff", "commissions", "automations", "sharing", "tracking", ...SHARED_PAGES, "plans", "saver_tool", "suggestions", "adverts", "work_apps", "passes"];
const PATH: Record<Page, string> = { today: "/business", sales: "/pos/sales", devices: "/business/devices", staff: "/business/team", commissions: "/business/agent-earnings", automations: "/business/automations", sharing: "/business/settings/data-sharing", tracking: "/tracking",
  calendar: "/business/calendar", contacts: "/business/contacts", recycle_bin: "/business/recycle-bin", audit: "/business/audit", consents: "/business/settings/consents", test_copy: "/business/settings/test-copy", plans: "/business/plans",
  role_inbox: "/business/team-inbox", broadcast: "/business/urgent-messages", message_results: "/business/message-results", email_in: "/business/settings/forward-by-email", message_wording: "/business/settings/message-wording", saver_tool: "/business/settings/saver", suggestions: "/business/settings/suggestions", adverts: "/business/adverts", work_apps: "/business/settings/work-apps", passes: "/business/settings/passes" };
const TIERS = ["free", "plus", "pro", "max"] as const;
const S: PanelState & { page: Page; off: Set<string>; why: string; sharing: Set<string>; notice: string; launcher: boolean; place: string; office: string } =
  { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", page: "today", off: new Set(), why: "", sharing: new Set(), notice: "", launcher: false, place: "", office: "" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const key = (id: string): string => id.replace(/-/g, "_");
const H = 3_600_000, now = Date.now();
const SALES = [[8, 4500, "cash_received"], [7, 12000, "confirmed"], [5, 3200, "cash_received"], [3, 9800, "pending_confirmation"], [2, 1500, "failed"], [1, 6700, "confirmed"]] as const;
const HISTORY = [["day-close-prepare", 20], ["cash-difference-flag", 26], ["low-stock-reorder", 50], ["receipt-delivery", 70], ["staff-pin-lock", 95], ["sync-retry", 130]] as const;
const ours = { r1: 120, r2: 75, r3: 40 };
const reported = [{ request_id: "r1", commission: 120 }, { request_id: "r2", commission: 70 }];

function today(): string {
  const total = SALES.filter((s) => s[2] !== "failed").reduce((a, s) => a + s[1], 0);
  const cards = homeCards("owner", false, 2, 1, 1, 3);
  const val: Record<string, string> = { today_sales: C.money(total), today_profit: C.money(Math.round(total * 0.22)), new_sale: "", stock_alerts: `${t("low_stock")} · ${t("negative_stock")}`, chats: "3", insight: t("best_seller", { name: t("p_bread") }), pending_sync: t("pending_items", { n: 2 }) };
  return `<h1>${esc(t("home"))}</h1><div class="cards">${cards.map((c) => c === "new_sale" ? `<button class="card action" data-act="newsale">${icon("ui-cart")}<strong>${esc(t("new_sale"))}</strong></button>` : `<div class="card"><span>${esc(t(c))}</span><strong>${c === "today_sales" || c === "today_profit" ? eyeMoneyHtml(t, { id: c, value: val[c] ?? "", name: t(c) }) : esc(val[c] ?? "")}</strong></div>`).join("")}</div>
    ${sgHome()}${S.notice ? `<p class="notice" role="status">${icon("ui-info")}${esc(S.notice)}</p>` : ""}<p class="note">${esc(t("laptop_note"))}</p>`;
}
// ---- Suggested connections (owner, locked 2026-12-16; blueprint section 113): only through ts/src/suggestview.ts ----------------
/** The owner's own services are on; the gain on each card comes from this view's own sample figures (labelled Sample): its sales for
 *  LynkPOS's links and its automation runs for the others. Nothing is invented and nothing reaches an advert. */
const SG = new SuggestHost(Math.floor(now / 86_400_000), MINE_ON(), "business");
function MINE_ON(): string[] { return ["lynkpos", "lynkvcard", "lynkstock", "lynkchat", "lynkacc", "lynkinv", "lynkcrm", "lynkstat", "lynkhr", "lynkproject", "lynkfiles", "lynksurvey", "lynkassist", "lynkflow", "lynkgrow", "lynkguard", "lynktrace", "lynkmotion_land", "lynkmotion_sea", "lynkmotion_air", "lynkbooking", "lynkdev", "lynkschool", "lynkproperty", "lynkexchange", "lynkcheck", "lynkacademy", "lynkrewards", "lynkessential", "lynkbet"]; }
/** Counts of this view's own sample work behind a link (labelled Sample on the card): its sales could have earned loyalty points,
 *  and its team of three could check in with LynkAttend. Every other link counts nothing here, so it is never suggested. */
const sgCounts = (): Record<string, number> => Object.fromEntries(sgLinksFor("lynkpos").filter((l) => l.other === "lynkrewards").map((l) => [l.id, SALES.length] as [string, number])
  .concat(sgLinksFor("lynkhr").filter((l) => l.other === "lynkattend").map((l) => [l.id, PM_PEOPLE.length] as [string, number])));
const usd = (cents: number): string => C.money(cents, "USD");
const sgLook = (): SgLook => ({ t, icon, online: S.online, sample: true, name: (f) => DATA.sgFamilies[f]?.name ?? f,
  price: (f) => { const c = DATA.sgFamilies[f]?.from_cents; return c ? t("cx_from", { price: usd(c) }) : null; } });
function sgHome(): string {
  if (!SG.open["home"]) for (const f of MINE_ON()) if (SG.card("home", f, "home", "owner", sgCounts())) break;
  return sgCardHtml(SG, "home", sgLook(), sgCounts());
}
/** In a service's own pages: "Works well with" on its first open, a card after a save, and "What else works with this?" below. */
function sgRoom(svc: string, inner: string): string {
  const after = SG.open[`after:${svc}`] ? sgCardHtml(SG, `after:${svc}`, sgLook(), sgCounts()) : "";
  return `${sgFirstHtml(SG, svc, sgLook(), sgCounts())}${after}${inner}${sgPanelHtml(SG, svc, sgLook(), sgCounts())}`;
}
/** The business's own adverts (build section 12, blueprint 93.6): samples here, services/ad_sales.py in real use. */
const adpHost: AdpHost = { me: "u-owner", org: "sample-shop", at: () => Math.floor(Date.now() / 60_000), online: () => S.online, later: (fn) => { window.setTimeout(() => { fn(); draw(); }, 700); }, home: () => S.country, sample: true, products: () => ([["Rice 1 kg", 1500, 24], ["Bread", 1000, 12], ["Milk 500 ml", 600, 20], ["Soap bar", 500, 15], ["Water 1.5 L", 700, 0]] as const).map(([name, price, left], i) => ({ id: `p${i}`, name, price: C.money(price, C.pack().currency), left, cents: price })), countries: () => Object.fromEntries(DATA.packOrder.map((c) => [c, { index: 100, blocked: [], allowed: [], on: true }])), log: (type, payload) => { LOG.emit(type, payload, "server"); } };
let ADP: AdPages | null = null;
const adp = (): AdPages => (ADP ??= late<typeof sampleAdverts>("sampleAdverts")(adpHost, S.lang, { bread: t("adp_x_bread"), beds: t("adp_x_beds"), why: t("adp_x_why") }));
const adpBody = (): string => { if (lateReady()) return adp().html(adpLook()); whenLate(() => draw()); return skeletonHtml("list", t("loading")); };   // LynkAds is a later part: 740 KB nobody waits for before the first screen
const adpLook = (): AdpLook => ({ t, esc, icon, lang: S.lang, locale: C.locale(), btn: { primary: "primary", secondary: "secondary" }, money: (c) => usd(c), day: (d) => new Intl.DateTimeFormat(C.locale(), { day: "numeric", month: "short", timeZone: "UTC" }).format(d * 86_400_000),
  country: countryNamer(C.locale(), DATA.packs as unknown as Record<string, FieldPack>, t("sample_country")), language: DATA.i18n[S.lang]?.native ?? S.lang });
function advertsPage(): string { if (!lateReady()) { whenLate(() => draw()); return `<h1>${esc(t("adp_title"))}</h1>${skeletonHtml("list", t("loading"))}`; } return `<h1>${esc(t("adp_title"))}</h1>${adpBody()}`; }
function sgPage(): string { return `<h1>${esc(t("cx_title"))}</h1>${sgCentreHtml(SG, MINE_ON(), sgLook())}`; }
function sales(): string {
  const word = (st: string): UserState => (st === "confirmed" ? "confirmed" : st === "failed" ? "failed" : st === "cash_received" ? "accepted" : "sent");
  return `<h1>${esc(t("sales"))}</h1><table><thead><tr><th>${esc(t("receipt"))}</th><th>${esc(t("total"))}</th><th>${esc(t("pay"))}</th></tr></thead><tbody>${SALES.map((s, i) => `<tr><td>TB-${i + 101} · ${esc(C.clock(now - s[0] * H))}</td><td>${esc(C.money(s[1]))}</td><td>${s[2] === "cash_received" ? esc(t("cash")) : chip(word(s[2]))}</td></tr>`).join("")}</tbody></table><p class="note">${esc(t("not_proof"))}</p>`;
}
/** All hardware of the business (DRIVER UPDATE D26), on practice hardware here. */
const dqDecimals = (): number => new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2;
const HWL = madeLater(() => late<typeof practiceShop>("practiceShop")(() => Math.floor(Date.now() / 1000))), HWS = madeLater(() => late<typeof dvState>("dvState")()), PRT = madeLater(() => { const A = late<typeof practicePrinting>("practicePrinting")(() => Math.floor(Date.now() / 1000), "owner"); late<typeof printingOpened>("printingOpened")(A, location.search); return A; });   // made when the Hardware page opens, never before the first screen
const hwPart = (draw1: () => string): string => { if (lateReady()) return draw1(); whenLate(() => draw()); return skeletonHtml("list", t("loading")); };
function devices(): string {
  const list = [["device_kind_handheld", true, 1], ["device_kind_tablet", true, 3], ["device_kind_phone", false, 50]] as const;
  return `<h1>${esc(t("devices"))}</h1><p class="note">${esc(t("needs_registered_device"))}</p><ul class="rows">${list.map(([k, active, h]) => `<li><span>${icon("ui-lock")}${esc(t(k))}</span><span>${esc(t("last_seen", { when: C.clock(now - h * H) }))}</span><span>${active ? chip("confirmed") : chip("failed")}</span>${active ? `<button class="secondary" data-act="revoke">${esc(t("revoke"))}</button>` : ""}</li>`).join("")}</ul>
    <p class="note">${esc(t("sell"))}: ${esc(webRule("sell", false) === "registered_device" ? t("needs_registered_device") : "")}</p>
    <h2 class="dv-top">${esc(t("dv_title"))}</h2>${hwPart(() => late<typeof hardwarePageHtml>("hardwarePageHtml")(HWL, HWS, { t, icon, when: (x) => C.clock(x * 1000), role: "owner", primary: "primary", secondary: "secondary", n: (x) => String(x) }) + late<typeof printingHtml>("printingHtml")(PRT, { t, icon, when: (x) => C.clock(x * 1000), role: "owner", primary: "primary", secondary: "secondary", n: (x) => String(x), me: "owner", day: (x) => C.date(x * 1000), money: (x) => C.money(x), decimals: dqDecimals(), team: (x) => t(`dv_p_${x}`) }))}`;
}
// ---- PERMISSIONS UPDATE (section 109): this computer's access and the team's roles ------------------------------------------
/** The owner's own computer: what this browser lets LynkOmni use, with Ask now through LynkOmni's card first. The team's roles use
 *  the one base role system; a change passes the step-up card (staff_role_change), is kept as an audit line and the person is told. */
const PM_STATES: Partial<Record<Access, AccessState>> = {};
let pmLoaded = false;
const PM = { done: "", open: null as string | null, roles: {} as Record<string, string>, pending: null as { id: string; role: string } | null };
/** The organisation's own roles (ts/src/ownroles.ts), for the Max plan with an Enterprise agreement: a sample one to start from. */
const OR = new OwnRoles((id) => pmPeople().filter((p) => p.role === id).length);
const orIds = (): string[] => OR.roles.map((x) => x.id), orWord = (r: string): string => OR.roles.find((x) => x.id === r)?.name ?? t(`pm_role_${r}`);
const PM_PEOPLE: PmPerson[] = [{ id: "o1", name: "Grace", role: "owner" }, { id: "m1", name: "Eric", role: "manager" }, { id: "c1", name: "Aline", role: "staff" }];
const pmPeople = (): PmPerson[] => PM_PEOPLE.map((p) => ({ ...p, role: PM.roles[p.id] ?? p.role }));
const PM_AREAS = ["acc", "inv", "crm", "stat"] as const;
let WY_SEED = 7;
const WY = waysStart(Math.floor(Date.now() / 1000), (k) => { WY_SEED = (WY_SEED * 1103515245 + 12345) % 2147483648; return Math.floor((WY_SEED / 2147483648) * k); });
const WY_TYPED: Record<string, string> = {};
const wyLook = (): WaysLook => ({ lang: S.lang, t, icon, when: (x) => C.clock(x * 1000), num: (n) => String(n), btn: { primary: "primary", secondary: "secondary" },
  phoneField: () => "", emailField: () => "", codeField: (id, label) => codeFieldHtml({ t, lang: S.lang }, { id, label, value: WY_TYPED[id] ?? "" }) });
function pmLoad(): void {
  if (pmLoaded) return;
  pmLoaded = true;
  void Promise.all(ACCESS_KINDS.map(async (k) => { PM_STATES[k] = await accessState(k); })).then(() => { if (S.page === "staff") draw(); });
}
/** LynkAssist on this very computer for the shop's own devices: sample data, with the real page and the plan's real limit. */
let OWN_PLACE: RnOwnSample | null = null;
function ownShop(): NonNullable<RnHost["shop"]> {
  const place = (OWN_PLACE ??= new RnOwnSample(() => null, t("rn_own_hint"), ["c1"]));
  const v = new RnOwnView({ t, icon, place, people: () => PM_PEOPLE.map((p) => ({ id: p.id, name: p.name })), lang: () => S.lang });
  return { title: v.title, html: (c) => v.html(c), act: (a) => v.act(a), input: (n, x) => v.input(n, x), leave: () => v.leave(), used: () => place.state().used };
}
const PM_GATE = new AccessGate({ root: () => document.getElementById("screen"), t: () => t, device: "own", where: "desktop", icon });
async function pmAsk(kind: Access): Promise<void> { const d = await PM_GATE.need(kind); PM_STATES[kind] = d === "use" ? "allowed" : await accessState(kind); draw(); }
function pmTeam(): string {
  pmLoad();
  WY.now = Math.floor(Date.now() / 1000); WY.online = S.online;
  const step = (PM.pending || OR.pending) && WY.step?.action === "staff_role_change" ? stepUpHtml(wyLook(), WY) : "";
  return `<div class="pm-two">${permissionsPageHtml(t, PM_STATES)}<div>${PM.done ? noticeHtml(t, { level: "success", text: PM.done }) : ""}${teamRolesHtml(t, pmPeople(), pmPeople()[0]!, PM.open, PM_AREAS, OR.roles)}${OR.html(t, PM_AREAS, true, S.tier === "max", { primary: "primary", secondary: "secondary" })}${step}</div></div>`;
}
/** Passes for customers (ts/src/passview.ts): closed for real users until the security review; here everything is a sample. */
const PD = psDesk();
/** The language numbers and dates are written in; the two test languages are not real ones, so they use English. */
const fmtLang = (): string => S.lang.startsWith("xx") ? "en" : S.lang;
const psLook = (): PsLook => ({ t, esc, num: (n) => new Intl.NumberFormat(fmtLang()).format(n), date: (iso) => { try { return new Intl.DateTimeFormat(fmtLang(), { dateStyle: "medium", ...(iso.length > 10 ? { timeStyle: "short" as const } : {}) }).format(new Date(iso.replace(" ", "T"))); } catch { return iso; } }, btn: { primary: "primary", secondary: "secondary" } });
const psPage = (): string => passDeskHtml(PD, psLook(), true);
function psAct(k: string): void { const e = PD.act(k, t, { name: pmPeople()[0]!.name, leads: true }, C.date(Date.now()), S.online); if (e === null) return; if (e) LOG.emit(e, { by: pmPeople()[0]!.id }, "server"); draw(); }
const WA = new WorkApps(waSample(), 3);
/** Work apps (ts/src/workapps.ts): every change waits for the step-up card, then the cloud writes it down. */
function waPage(): string {
  WY.now = Math.floor(Date.now() / 1000); WY.online = S.online; const name = countryNamer(S.lang, DATA.packs as unknown as Record<string, FieldPack>, t("sample_country"));
  return `${workAppsHtml(WA, { t, owner: S.online, country: name, countries: DATA.packOrder.filter((c) => c !== "XX"), num: (n) => new Intl.NumberFormat(fmtLang()).format(n), notice: (level, text) => noticeHtml(t, level === "error" ? { level, text, how: t("fd_type_again") } : { level, text }) })}${WA.wait && WY.step?.action === "work_apps" ? stepUpHtml(wyLook(), WY) : ""}`;
}
function waAct(k: string): void { if (WA.act(k, t)) { if (WA.wait) stepUpOpen(WY, "work_apps", "go:workapps"); draw(); } }
function pmChange(k: string, value: string): void {
  if (!k.startsWith("role:")) return;
  const who = pmPeople().find((p) => p.id === k.slice(5)), me = pmPeople()[0]!;
  if (!who || (!BASE_ROLES.includes(value) && !orIds().includes(value)) || pmRoleChange(me.id, me.role, who.id, who.role, value, orIds())) { draw(); return; }
  if (!S.online) { PM.done = ""; draw(); return; }                                  // offline the page already says to go online; a role change asks the cloud
  PM.pending = { id: who.id, role: value }; PM.done = "";
  stepUpOpen(WY, "staff_role_change", "go:pmrole");
  draw();
}
/** A payment abroad waits for the shared Confirm it's you card (ts/src/xcdesk.ts). */
const xdWaits = (): boolean => lateReady() && !!OV.xd.pending && WY.step?.action === "exchange_money";
function wyAct(a: string): void {
  const r = waysAct(WY, a, randomBelow);   // codes come from the crypto source (code scanning rule)
  if (r.go === "pmrole" && OR.pending) { const p = OR.pending; OR.done(); LOG.emit(p.do === "build" ? "role.built" : "role.dropped", { role: p.do === "build" ? p.role.id : p.id, by: pmPeople()[0]!.id }, "server"); }
  if (r.go === "pmrole" && PM.pending) {
    const p = PM.pending, me = pmPeople()[0]!, who = pmPeople().find((x) => x.id === p.id);
    PM.pending = null;
    if (who && !pmRoleChange(me.id, me.role, who.id, who.role, p.role, orIds())) {
      PM.roles[p.id] = p.role;
      LOG.emit("role.set", { person: p.id, role: p.role, by: me.id }, "server");      // the audit line, written by the cloud
      PM.done = t("pm_role_changed", { name: who.name, role: orWord(p.role) });
    }
  }
  if (r.go === "exchange" && S.online && lateReady()) { WY.step = null; OV.xd.passed(); }   // LynkExchange for the business: what waited for the card goes on
  if (r.go === "workapps") { const x = WA.proved(t, pmPeople()[0]!.name, C.date(Date.now())); if (x) LOG.emit(x.event, { app: x.app, by: pmPeople()[0]!.id }, "server"); }
  if (!WY.step) { { { PM.pending = null; OR.pending = null; } if (lateReady()) OV.xd.pending = null; } WA.wait = null; }
  draw();
}
function staff(): string {
  return `<h1>${esc(t("staff_shifts"))}</h1><ul class="rows"><li><span>${esc(t("sample_staff_1"))}</span><span>${esc(t("day_end"))}</span><span>${esc(t("difference"))}: ${esc(C.money(-500))}</span><em>${esc(t("difference_flagged"))}</em></li>
    <li><span>${esc(t("sample_staff_2"))}</span><span>${esc(t("handover"))}</span><span>${esc(t("no_difference"))}</span></li></ul>${pmTeam()}`;
}
function commissions(): string {
  const m = matchStatement(ours, reported);
  return `<h1>${esc(t("agent_commissions"))}</h1><p>${esc(t("statement_matched", { n: m.matched }))} · ${esc(C.money(m.total))}</p>${noticeHtml(t, { level: "warning", text: t("statement_mismatch", { n: m.mismatches.length }) })}
    <ul class="rows">${Object.entries(ours).map(([id, c]) => { const r = reported.find((x) => x.request_id === id); return `<li><span>${esc(t("partner_a"))} · ${esc(id.toUpperCase())}</span><span>${esc(C.money(c))}</span><span>${r ? esc(C.money(r.commission)) : "—"}</span>${r && r.commission === c ? chip("confirmed") : chip("failed")}</li>`; }).join("")}</ul><p class="note">${esc(t("float_read_live"))}</p>`;
}
// ---- the automation system (CONNECT UPDATE 71.2, section 4 row 71.9; services/flow.py is the rule): sample state, labelled Sample ----
const SY = DATA.autoSystem;
const DRAFT_IDS = DATA.automations.filter((a) => a.level === "draft").slice(0, 2).map((a) => a.id);
const AU: { open: string; tried: Set<string>; digest: Set<string>; paused: string; drafts: { id: string; automation: string; step: number }[] } =
  { open: "", tried: new Set(), digest: new Set(), paused: DATA.automations.find((a) => a.level === "auto")?.id ?? "", drafts: DRAFT_IDS.map((a, i) => ({ id: `d${i + 1}`, automation: a, step: 0 })) };
const CHAIN = ["au_role_manager", "au_role_owner"];
/** A steady sample count for "would have started", so the screen never shows a made-up number twice differently. */
const wouldStart = (id: string): number => [...id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 97, 7) + 3;
function autoSystemHtml(): string {
  const paused = AU.paused ? `<p class="notice au-paused" role="status">${icon("ui-warning")}<span>${esc(t("au_paused", { name: t(`auto_${key(AU.paused)}`) }))}</span><button class="secondary" data-act="au:resume">${esc(t("au_resume"))}</button></p>` : "";
  const waiting = AU.drafts.filter((d) => d.step < CHAIN.length);
  const drafts = waiting.length ? `<h2>${esc(t("au_waiting"))}</h2><p class="note">${esc(t("au_escalate", { hours: SY.afterHours }))}</p><ul class="rows">${waiting.map((d) => `<li><span>${esc(t(`auto_${key(d.automation)}`))} · ${esc(t("au_sample"))}</span><span>${esc(t("au_step", { n: d.step + 1, total: CHAIN.length, role: t(CHAIN[d.step]!) }))}</span><button class="primary" data-act="au:approve:${d.id}">${esc(t("au_approve"))}</button></li>`).join("")}</ul>${waiting.length > 1 ? `<p><button class="secondary" data-act="au:all">${esc(t("au_approve_all"))}</button></p>` : ""}` : "";
  return paused + drafts;
}
function autoDetail(a: Auto): string {
  if (AU.open !== a.id) return "";
  const tried = AU.tried.has(a.id) ? `<p class="note" role="status">${esc(t("au_would", { n: wouldStart(a.id) }))} · ${esc(t("au_sample"))}</p>` : "";
  const digest = a.level === "inform" ? `<label class="au-check"><input type="checkbox" data-act="au:digest:${a.id}"${AU.digest.has(a.id) ? " checked" : ""}> <span>${esc(t("au_digest"))}</span></label>` : "";
  return `<div class="au-more"><p>${esc(t("au_owner", { name: t("au_role_owner") }))} · ${esc(t("au_limit", { n: SY.maxPerDay }))}</p><p><button class="link" data-act="au:try:${a.id}">${esc(t("au_try", { days: SY.days }))}</button></p>${tried}${digest}</div>`;
}
function auAct(a: string): boolean {
  if (!a.startsWith("au:")) return false;
  const [, k = "", v = ""] = a.split(":");
  if (k === "resume") AU.paused = "";
  if (k === "approve") { const d = AU.drafts.find((x) => x.id === v); if (d) d.step += 1; }
  if (k === "all") AU.drafts.forEach((d) => { if (d.step < CHAIN.length) d.step += 1; });
  if (k === "open") AU.open = AU.open === v ? "" : v;
  if (k === "try") AU.tried.add(v);
  if (k === "digest") { if (AU.digest.has(v)) AU.digest.delete(v); else AU.digest.add(v); }
  return true;
}
function automations(): string {
  return `<h1>${esc(t("automations"))}</h1><p class="note">${esc(t("automations_intro"))}</p>${autoSystemHtml()}<ul class="autos">${DATA.automations.map((a) => { const on = !S.off.has(a.id) && a.default === "on" && AU.paused !== a.id;
    return `<li><div><strong>${esc(t(`auto_${key(a.id)}`))}</strong><span class="lvl">${esc(t(`level_${a.level}`))}${a.assist ? ` · ${esc(t("assist_suggestion"))}` : ""}</span>${autoDetail(a)}</div><button class="secondary au-set" aria-expanded="${AU.open === a.id}" data-act="au:open:${a.id}">${esc(t("au_settings"))}</button><button class="switch${on ? " on" : ""}" role="switch" aria-checked="${on}" data-act="toggle:${a.id}">${esc(t(on ? "on" : "off"))}</button></li>`; }).join("")}</ul>
    <h2>${esc(t("automation_history"))}</h2><ul class="rows">${HISTORY.filter(([id]) => !S.off.has(id)).map(([id, min]) => `<li><span>${esc(t(`auto_${key(id)}`))}</span><span>${esc(t("ran_at", { when: C.clock(now - min * 60000) }))}</span><button class="link" data-act="why:${id}">${esc(t("why_happened"))}</button>${S.why === id ? `<p class="why">${esc(t(`why_${key(id)}`))}</p>` : ""}</li>`).join("")}</ul>`;
}
function sharing(): string {
  const sup = [["s1", "supplier_1"], ["s2", "supplier_2"]] as const;
  return `<h1>${esc(t("data_sharing"))}</h1><p class="note">${esc(t("data_sharing_body"))}</p><ul class="rows">${sup.map(([id, w]) => `<li><span>${esc(t(w))}</span>${S.sharing.has(id) ? `${chip("confirmed")}<button class="secondary" data-act="unshare:${id}">${esc(t("stop_sharing"))}</button>` : `<button class="primary" data-act="share:${id}">${esc(t("share"))}</button>`}</li>`).join("")}</ul><p>${esc(t("sharing_with", { n: S.sharing.size }))}</p>`;
}
// ---- the control tower (TRACKING UPDATE 72.4, section 4 row 72.9): sample items run through the real engine (ts/src/tracking.ts) ----
const ME = "m-sample", MIN = 60, T_NOW = Math.floor(now / 1000);
const TRK = new Tracking(REGISTER);
const TRK_NAMES: Record<string, string> = {};
const TRK_PRACTICE = new Set<string>();
function trkSample(): void {
  const at = (minAgo: number): number => T_NOW - minAgo * MIN;
  const e = (type: string, minAgo: number, id: string, payload: Record<string, unknown>): void => { TRK.apply({ type, payload, at: at(minAgo), id: `${id}-${type}` }, ME); };
  // three deliveries: on time, late, and one where the rider marked delivered after the partner had reported a failure (two endings clash)
  e("DeliveryRequested", 6, "d1", { delivery_id: "d1", order_id: "o9", own_rider: true, price: 0, currency: C.pack().currency });
  e("DeliveryRequested", 90, "d2", { delivery_id: "d2", order_id: "o8", own_rider: true, price: 0, currency: C.pack().currency }); e("DeliveryPickedUp", 85, "d2", { delivery_id: "d2" });
  e("DeliveryRequested", 50, "d3", { delivery_id: "d3", order_id: "o7", own_rider: true, price: 0, currency: C.pack().currency }); e("DeliveryFailed", 20, "d3", { delivery_id: "d3", reason_code: "timeout" }); e("DeliveryDelivered", 10, "d3", { delivery_id: "d3", proof: "code" });
  // kitchen orders: one about to miss its promise, one ready and waiting for the customer, one practice order that is never raised
  e("OrderSentToKitchen", 9, "o1", { order_id: "o1", table_id: "t1", lines: [{ line_no: 0 }] });
  e("OrderSentToKitchen", 20, "o2", { order_id: "o2", table_id: "t2", lines: [{ line_no: 0 }] }); e("KitchenItemReady", 15, "o2", { order_id: "o2", line_no: 0 }); e("KitchenItemReady", 12, "o2b", { order_id: "o2", line_no: 0 });
  e("OrderSentToKitchen", 2, "o3", { order_id: "o3", table_id: "t3", lines: [{ line_no: 0 }], practice: true });
  e("TicketIssued", 30, "k1", { ticket_id: "k1", section: "A" });
  Object.assign(TRK_NAMES, { d1: "DLV-1041", d2: "DLV-1038", d3: "DLV-1036", o1: "ORD-2207", o2: "ORD-2204", o3: "ORD-2209", k1: "A-7KQ2MD" });
  TRK_PRACTICE.add("o3");
}
trkSample();
const TS: { item: string; step: string; proof: string; result: { ok: boolean; event: string | null; why: string[] } | null; extra: { id: string; label: string }[]; draft: string } =
  { item: "delivery|d1", step: "on_the_way", proof: "", result: null, extra: [], draft: "" };
const towerLook = (): TowerLook => ({ t, esc, icon, chip, time: (x) => C.clock(Date.parse(x)), name: (_k, r) => TRK_NAMES[r] ?? r });
/** What customers asked from their tracking link, and which requests this business takes (ts/src/tracklinks.ts; the cloud keeps
 *  both: services/track_links.py). The owner is signed in here, so the switches can be changed. Sample requests. */
const TK: { take: Record<string, boolean>; rows: AskRow[] } = { take: { new_time: true, pickup: true },
  rows: [{ id: "a1", kind: "order", record: "o1", action: "new_time", choice: "1:afternoon" }, { id: "a2", kind: "delivery", record: "d1", action: "place", choice: "sample" }, { id: "a3", kind: "order", record: "o2", action: "problem", choice: "missing" }] };
const deskLook = (): DeskLook => ({ ...towerLook(), btn: { primary: "primary", secondary: "secondary" }, mayChange: true, online: S.online, point: (id) => id, place: () => t("tl_place_hint"),
  day: (n) => { const d = new Date((T_NOW + n * 86400) * 1000); try { return new Intl.DateTimeFormat(C.locale(), { timeZone: C.pack().tz, weekday: "long", day: "numeric", month: "long" }).format(d); } catch { return d.toISOString().slice(0, 10); } } });
function tlkAct(a: string): boolean {
  if (!a.startsWith("tlk:")) return false;
  const [, k = "", v = "", yes = ""] = a.split(":");
  if (k === "answer" && S.online && TK.rows.some((r) => r.id === v)) { TK.rows = TK.rows.filter((r) => r.id !== v); LOG.emit("TrackingRequestAnswered", { ask_id: v, agreed: yes === "yes" }, "server"); }
  if (k === "take") TK.take = { ...TK.take, [v]: !TK.take[v] };
  return true;
}
function tracking(): string {
  const o = towerLook(), active = TRK.active(ME, T_NOW);
  const items = active.map((v) => ({ kind: v.kind, record: v.record ?? "" })).filter((x) => x.record);
  const kind = TS.item.split("|")[0] ?? "delivery";
  const steps = Object.keys(REGISTER.kinds.find((k) => k.id === kind)?.scan ?? {});
  if (!steps.includes(TS.step)) TS.step = steps[0] ?? "";
  return `<h1>${esc(t("trk_tower"))}</h1>${exceptionsHtml(TRK.exceptions(ME, T_NOW), o)}${trackRequestsHtml(TK.rows, deskLook())}${towerHtml(TRK.tower(ME, T_NOW), o, TRK_PRACTICE)}
    ${scanHtml(items, steps, o, TS)}${extraStepsHtml("order", TS.extra, REGISTER.engine?.extra_steps_max ?? 5, o, TS.draft)}${trackTakeHtml(TK.take, deskLook())}`;
}
function trkAct(a: string): boolean {
  if (!a.startsWith("trk:")) return false;
  const [, k = "", v = ""] = a.split(":");
  if (k === "scan") { const [kind = "", rec = ""] = TS.item.split("|"); TS.result = TRK.scan(kind, rec, TS.step, TS.proof || null); if (TS.result.ok && TS.result.event) LOG.emit(TS.result.event, { [REGISTER.kinds.find((x) => x.id === kind)?.key ?? "id"]: rec, ...(TS.proof ? { proof: TS.proof } : {}) }, "device"); }
  if (k === "add" && TS.draft.trim()) { const id = `own_${TS.extra.length + 1}`; TS.extra = [...TS.extra, { id, label: TS.draft.trim() }]; TRK.setExtraSteps(ME, "order", TS.extra); TS.draft = ""; }
  if (k === "drop") { TS.extra = TS.extra.filter((x) => x.id !== v); TRK.setExtraSteps(ME, "order", TS.extra); }
  if (k === "pick") { TS.step = v; TS.result = null; setTimeout(() => document.getElementById("trkStep")?.focus(), 0); }   // a fix: mark the earlier step first
  return true;
}
function trkInput(key: string, value: string): boolean {
  if (!key.startsWith("trk:")) return false;
  const k = key.slice(4);
  if (k === "item") { TS.item = value; TS.result = null; } else if (k === "step") { TS.step = value; TS.result = null; } else if (k === "proof") { TS.proof = value; TS.result = null; } else if (k === "extra") TS.draft = value;
  return true;
}
// ---- the parts every service shares (CONNECT UPDATE 71.3, section 4 row 71.9 step 2b): drawn by ts/src/sharedview.ts ----
const SHV = sampleShared(Math.floor(now / 1000));
const shvLook = (): SharedLook => ({ t, esc, icon, name: (f) => nameOf(f), date: (secs) => C.date(secs * 1000), btn: { primary: "primary", secondary: "secondary" },
  toggle: (on, act, label, why) => `<button class="switch${on ? " on" : ""}" role="switch" aria-checked="${on}" aria-label="${esc(label)}" data-act="${esc(act)}"${why ? ` disabled data-why="${esc(why)}"` : ""}>${esc(t(on ? "on" : "off"))}</button>` });
const shvBuilt = (section: string): boolean => section === "4" || ["1", "2", "3", "3A", "3B"].includes(section);
function sharedOwner(id: SharedPage): string {
  return `<h1>${esc(t(LABEL[id]))}</h1>${sharedPage(id, SHV, shvLook(), { links: DATA.consentLinks, built: shvBuilt })}`;
}
/** LynkSaver (SAVER 9c and 10.6): the business's plans, a later part of the page; until it is here the page shows its waiting shape. */
const PLP: PlansPage = madeLater<PlansPage>((): PlansPage => new (late<typeof PlansPage>("PlansPage"))(DATA.saverPlans, "2026-11-25",
  [["2026-08-03", "lynkpos", "pro"], ["2026-08-20", "lynkinv", "plus"], ["2026-09-12", "lynkacc", "plus"], ["2026-10-01", "lynkcrm", "plus"]], () => DSH.pictures, [{ id: "lake", name: "Lake Bakery", held: [["2026-11-03", "lynkpos", "plus"], ["2026-11-03", "lynkstock", "plus"]], proven: true }, { id: "hill", name: "Hill Tailors", held: [["2026-11-12", "lynkinv", "plus"]], proven: false }], { wanted: [{ plan: "lynkhr", tier: "plus", by: "ama.k" }], branches: ["Kimironko", "Nyamirambo", "Huye"], clients: [{ name: "Lake Bakery", count: 2, price: 1620, saved: 180, next: "2026-12-03" }, { name: "Hill Tailors", count: 1, price: 700, saved: 0, next: "2026-12-12" }] }));
let asAccountant = false;
const plpLook = (): PpLook => ({ t: (k, v) => t(k, v), money: usd, locale: C.locale(), online: S.online, still: DSH.pictures, may: !asAccountant, today: "2026-11-25", label: (f) => nameOf(f), tier: (x) => t(`card_${x}`), mark: (f) => { const id = iconOf(nameOf(f)); return id ? icon(id) : ""; }, esc, btn: "primary", ghost: "secondary" });
/** What a tap on LynkSaver does; only the payment provider's own answer changes a plan that costs money now. */
function plpAct(a: string): boolean {
  if (!lateReady() || !/^(ob|pl):/.test(a)) return false; const r = PLP.act(a, plpLook()); if (!r) return false;
  if (r === "page") { S.place = ""; S.office = ""; S.page = "plans"; } draw();
  if (r === "wait") setTimeout(() => { PLP.answer(S.online); draw(); }, 1400);
  document.querySelector<HTMLElement>(`#screen [data-act="${CSS.escape(a)}"]`)?.focus({ preventScroll: true }); return true;
}
/** Home and every service's first page show the small orbit; the large one is only on the Plans page. */
const plpSmall = (): string => S.page === "plans" && !S.place ? "" : `<span class="ob-slot">${lateReady() ? PLP.small(plpLook()) : ""}</span>`;
whenLate(() => { const slot = document.querySelector("#screen .ob-slot"); if (slot && !slot.innerHTML) { slot.innerHTML = PLP.small(plpLook()); PLP.wire($("#screen")); } });
function plansOwner(): string {
  if (!lateReady()) { whenLate(() => draw()); return `<h1>${esc(t("sv_plans_limits"))}</h1>${skeletonHtml("list", t("loading"))}`; }
  const rows = Object.entries(DATA.planLimits).map(([family, tiers]) => { const tier = PLP.clock.plans[family]?.tier ?? "free";
    return { family, tier, limits: Object.entries(tiers[tier] ?? {}).map(([key, limit]) => ({ key, limit, used: key === "customers" ? 37 : 12 })) }; });
  return `<h1>${esc(t("sv_plans_limits"))}</h1>${PLP.page(plpLook())}${plansLimitsHtml(rows, shvLook())}`;
}
/** LynkSaver for the business's own customers (SAVER everywhere, part 4): sample goods, sample sales and one discount that is on. */
let SX_MADE: SaverTool | null = null;
function sxt(): SaverTool {
  const cur = C.pack().currency; if (SX_MADE?.currency === cur) return SX_MADE;
  const g: [string, string, number, number][] = [["rice", t("p_rice"), 1800, 1350], ["beans", t("p_beans"), 2000, 1500], ["oil", t("p_oil"), 3500, 2800], ["sugar", t("p_sugar"), 1900, 1450], ["soap", t("p_soap"), 800, 500], ["water", t("p_water"), 1000, 600]];
  SX_MADE = new (late<typeof SaverTool>("SaverTool"))(g.map(([id, name, price, cost]) => { const group = id === "soap" ? "home" : id === "water" ? "drinks" : "food"; return { id, name, price, cost, group, groupName: t(`cat_${group}`) }; }), ["lynkpos.sale", "lynkcheckout.basket", "market.basket", "lynkinv.contracts", "lynkstock.orders"], "max", [["rice", "oil", "sugar"], ["soap"], ["rice", "beans", "oil", "sugar", "soap"], ["water", "soap"], ["beans", "oil", "water"], ["oil"]], cur).sample("2026-09-20", t("sx_name_hint"), t("sx_rd_pair"));
  OV.inv.L.saver = late<typeof saverDoor>("saverDoor")(() => SX_MADE!.E, "lynkinv.contracts");
  OV.sales.sales.saver = late<typeof saverDoor>("saverDoor")(() => SX_MADE!.E, "lynkstock.orders");          // the same rules price a client's subscriptions in LynkInv
  SX_MADE.branches = [{ id: "one", name: t("ppl_sv_place_a") }, { id: "two", name: t("ppl_sv_place_b") }];
  SX_MADE.shops = [{ id: "lake", name: "Lake Bakery" }, { id: "hill", name: "Hill Tailors" }];
  return SX_MADE;
}
const sxLook = (): SxLook => ({ t: (k, v) => t(k, v), money: (n) => C.money(n), locale: C.locale(), today: "2026-11-25", may: true, label: (f) => (f === "market" ? nameById(f)! : nameOf(f)), esc, per: 10 ** (new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2), btn: "primary", ghost: "secondary" });
function saverToolOwner(): string { if (!lateReady()) { whenLate(() => draw()); return `<h1>${esc(t("sx_title"))}</h1>${skeletonHtml("list", t("loading"))}`; } return `<h1>${esc(t("sx_title"))}</h1>${sxt().page(sxLook())}`; }
const LABEL: Record<Page, string> = { today: "home", sales: "sales", devices: "devices", staff: "staff_shifts", commissions: "agent_commissions", automations: "automations", sharing: "data_sharing", tracking: "trk_tower",
  calendar: "sv_calendar", contacts: "sv_contacts", recycle_bin: "sv_recycle_bin", audit: "sv_audit", consents: "sv_consents", test_copy: "sv_test_copy", plans: "sv_plans_limits",
  role_inbox: "sv_role_inbox", broadcast: "sv_broadcast", message_results: "sv_message_results", email_in: "sv_email_in", message_wording: "sv_message_wording", saver_tool: "sx_title", suggestions: "cx_title", adverts: "adp_title", work_apps: "pm_wa_title", passes: "ps_b_title" };
const DSH = panelShell({
  st: S, t, icon, clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.page, title: t(LABEL[S.page]), path: PATH[S.page] }),
  entries: (): Entry[] => [{ id: "new", kind: "action", title: t("new_sale"), act: "newsale" }, ...PAGES.map((p): Entry => ({ id: p, kind: p === "sales" || p === "commissions" ? "report" : "setting", title: t(LABEL[p]), act: `go:${p}` })),
    ...DATA.automations.map((a): Entry => ({ id: a.id, kind: "setting", title: t(`auto_${key(a.id)}`), act: "go:automations" }))],
  account: () => sampleAccount(t, "owner", ["owner", "manager"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => act(a), redraw: () => draw(),
});
// ---- the office services in the browser (section 4 step D5): LynkAcc, LynkInv, LynkCRM and LynkStat from ts/src/officeview.ts ---
// ADS UPDATE 79 (section 4 row 79.10): one labelled card on LynkStat Free; off until the country's legal sign-off; a paid plan shows none
const AD = { on: false, why: false, reported: false };
const adSlot = (): string => !mayShow("dashboard_card", { screen: "dashboard", country_on: AD.on, ad_free: S.tier !== "free" }) ? ""
  : slotHtml("dashboard_card", { id: "sample-ad", text: t("ad_sample_text"), sample: true }, { t, esc, icon }) + (AD.why ? whyHtml({ t, esc, icon }) : "") + (AD.reported ? `<p class="ad-why" role="status">${esc(t("ad_reported"))}</p>` : "");
// the office views are made from the later part the first time they are used (ts/src/later.ts): the first screen never waits for them
const OV: OfficeView = madeLater<OfficeView>((): OfficeView => new (late<typeof OfficeView>("OfficeView"))({ lang: () => S.lang, chatWords: (x) => chatWords(x, t("ol_new_tab")), out: (href, label) => `<p>${outLinkHtml({ href, label, newTab: t("ol_new_tab") })}</p>`, projects: (page, title) => WV.port.door(page, title), portfolio: () => WV.port.P, workforce: () => WV.wf.E, payroll: () => WV.pay.P, staffShifts: (name) => { const e = WV.wf.E.staff.find((x) => x.name === name), l = e ? WV.pay.P.shifts.filter((x) => x.person === e.id) : []; return l.length ? l : null; }, openAct: (f) => (MINE_ON().includes(f) ? `place:${f}` : ""), t, money: (n) => C.money(n), icon, chip, nav: NAV, role: "owner", user: "u-owner", pictures: DATA.brand.identity, today: "2026-11-20", taxBp: () => DATA.taxBp[S.country] ?? 0, dark: () => S.dark, country: () => S.country, ad: adSlot, online: () => S.online,
  chat: { number: (n) => new Intl.NumberFormat(C.locale()).format(n), dayText: (d) => new Intl.DateTimeFormat(C.locale(), { dateStyle: "medium", timeZone: "UTC" }).format(new Date(d)), lang: () => S.lang, langName: () => DATA.i18n[S.lang]?.native ?? S.lang, country: () => S.country, online: () => S.online, redraw: () => rnDraw(), run: (a) => act(a), shop: () => ownShop(), ready: () => buildPack({ ...DATA.i18n["en"]?.texts, ...DATA.i18n[S.lang]?.texts }), currency: () => C.pack().currency, locale: () => C.locale() }, langs: W.all, say: W.at, redraw: () => draw(), gate: () => PM_GATE, tier: () => S.tier }));
// ---- LynkHR, LynkProj and LynkFiles in the browser (build section 4B step 4): ts/src/workview.ts on the real rules of hr.ts, project.ts and files.ts
const WV: WorkView = madeLater<WorkView>((): WorkView => new (late<typeof WorkView>("WorkView"))({ country: () => S.country, invoicer: () => late<typeof pfInvoicerFor>("pfInvoicerFor")(OV.inv.L), t, money: (n) => C.money(n), icon, chip, nav: NAV, today: "2026-11-25", dealPlans: () => OV.pipe.deals.plans(OV.pipe.who), contracts: () => OV.ct.draw("fl_contracts"), contractBook: () => OV.ct, books: () => OV.acc.books, expenses: (page) => OV.exp.draw(page), commission: (page) => OV.com.draw(page), success: (page) => OV.cs.draw(page), revenue: (page) => OV.rev.draw(page), capital: (page) => OV.fa.draw(page), controlling: (page) => OV.co.draw(page), assist: (page) => OV.rd.draw(page), forecast: (page) => OV.fc.draw(page) }));
const work = (): WorkService | null => (WORK_SERVICES as readonly string[]).includes(S.place) ? (S.place as WorkService) : null;
const office = (): OfficeService | null => (OFFICE_SERVICES as readonly string[]).includes(S.place) ? (S.place as OfficeService) : null;
function page(): string { const o = office(), w0 = work(); if ((o || w0) && !lateReady()) { whenLate(() => draw()); return `<div class="of-room">${skeletonHtml("list", t("loading"))}</div>`; }   // the later part is still arriving
  if (o === "lynkexchange" && xdWaits()) { WY.now = Math.floor(Date.now() / 1000); WY.online = S.online; return `<div class="of-room"><div class="xd-step">${stepUpHtml(wyLook(), WY)}</div></div>`; }
  if (o) return `<div class="of-room">${sgRoom(o, OV.draw(o, S.office || OV.pages(o)[0]!.id))}</div>`; const w = work(); if (w) return `<div class="of-room">${sgRoom(w, WV.draw(w, S.office || WV.pages(w)[0]!.id))}</div>`; return S.place ? placePage() : (SHARED_PAGES as readonly string[]).includes(S.page) ? sharedOwner(S.page as SharedPage) : S.page === "plans" ? plansOwner() : ({ today, sales, devices, staff, commissions, automations, sharing, tracking, saver_tool: saverToolOwner, suggestions: sgPage, adverts: advertsPage, work_apps: waPage, passes: psPage } as Record<string, () => string>)[S.page]!(); }

// ---- the app shell on a computer: the two-level side bar (INTERFACE UPDATE 73.3, ts/src/appshell.ts) ---------------------------
const look: BarLook = { t, icon: (id) => icon(id) };
/** Where each first-column place goes in this view. Track joins in section 7 with the "Track" home; pins come with the person's own choices. */
const RAIL: Record<string, string> = { home: "go:today", inbox: "dsh:bell", track: "go:tracking", all_services: "launcher", emulators: "go:devices", automations: "go:automations", settings: "go:sharing", help: "dsh:help" };
const RAIL_CURRENT: Partial<Record<Page, string>> = { today: "home", tracking: "track", devices: "emulators", automations: "automations", sharing: "settings" };
/** This view's pages in the register's fixed order: Overview, the lists, Automations, Settings. */
const SLOT: Record<Page, string> = { today: "overview", sales: "list", devices: "list", staff: "list", commissions: "list", automations: "automations", sharing: "settings", tracking: "list",
  calendar: "list", contacts: "list", recycle_bin: "settings", audit: "reports", consents: "settings", test_copy: "settings", plans: "settings",
  role_inbox: "list", broadcast: "list", message_results: "reports", email_in: "settings", message_wording: "settings", saver_tool: "settings", suggestions: "settings", adverts: "list", work_apps: "settings", passes: "settings" };
const MINE = MINE_ON();
const nameOf = (f: string): string => DATA.launcher.find((x) => x.family === f)?.name ?? (f === "own_apps" ? t("of_page_ow_use") : f);
const appOf = (f: string): string => DATA.launcher.find((x) => x.family === f)?.app ?? "";
/** The page's own address, as the browser bar shows it (from the address registers): the office or work page, the service, else the owner's page. */
const pageUrl = (): string => office() ? `app.lynkomni.com${OFFICE_PATHS[office()!]}` : work() ? `app.lynkomni.com${WORK_PATHS[work()!]}` : S.place ? appOf(S.place) : `app.lynkomni.com${PATH[S.page]}`;
function sideBar(): string {
  const first = firstColumnHtml(NAV, look, { current: S.place ? "all_services" : RAIL_CURRENT[S.page] ?? "", hidden: [], act: "rail", lang: S.lang });
  const logo = `<div class="menu-logo">${brandMark(DATA.brand.places, "side-menu", S.dark, "logo", SIDE_W)}</div>`;
  const o = office();
  const menu = o ? orderedMenuHtml(NAV, look, { lang: S.lang, items: (lateReady() ? OV.menuPages(o, S.office || OFFICE_PAGES[o][0]!.id) : OFFICE_PAGES[o]).map((p) => ({ id: p.id, slot: p.slot, label: t(`of_page_${p.id}`) })), current: S.office || OFFICE_PAGES[o][0]!.id, act: "office", label: nameOf(o), top: logo })
    : work() ? orderedMenuHtml(NAV, look, { lang: S.lang, items: WORK_PAGES[work()!].map((p) => ({ id: p.id, slot: p.slot, label: t(`wk_page_${p.id}`) })), current: S.office || WORK_PAGES[work()!][0]!.id, act: "office", label: nameOf(work()!), top: logo })
    : orderedMenuHtml(NAV, look, { lang: S.lang, items: [...PAGES.map((p) => ({ id: p as string, slot: SLOT[p], label: t(LABEL[p]) })), { id: "own_apps", slot: "list", label: t("of_page_ow_use") }], current: S.place ? "" : S.page, act: "go", label: "LynkOmni", top: logo });
  const svc = o ?? work() ?? (S.place || "");
  return first + menu.replace(/<\/nav>$/, `${lateReady() ? `<button type="button" class="ob-side" data-act="go:plans">${PLP.line(plpLook())}</button>` : ""}${ideasLinksHtml(t, (id) => icon(id), ideasService(svc).service)}</nav>`);   // FEEDBACK UPDATE: every service's menu ends with Suggest an improvement and Rate this service
}
/** A service opened from All services: its address and name; its screens on a computer come with its own build section. */
function placePage(): string {
  return `<h1>${esc(nameOf(S.place))}</h1><p class="note">${esc(appOf(S.place))}</p>${lateReady() ? PLP.offer(plpLook(), S.place) : ""}<p><button class="secondary" data-act="go:today">${esc(t("nv_home"))}</button></p>`;
}
function launcherOverlay(): string {
  if (!S.launcher) return "";
  return `<div class="dsh-scrim launch-scrim" data-act="launcher"><div class="launch" role="dialog" aria-modal="true" aria-label="${esc(t("nv_all_services"))}" data-stop="1"><h2>${esc(t("nv_all_services"))}</h2>
    ${launcherGroupsHtml(NAV, look, { mine: MINE, name: (f) => namePair(nameOf(f), t).main, plain: (f) => { const a = lateReady() ? PLP.adds(plpLook(), f) : null; return `${namePair(nameOf(f), t).sub ?? ""}${a === null ? "" : ` · +${usd(a)}`}`; }, productIcon: () => "ui-grid", act: "place", families: DATA.launcher.map((x) => x.family) })}
    <button class="secondary" data-act="launcher">${esc(t("nv_back"))}</button></div></div>`;
}
/** The owner's computer view is the all-in-one without touch (catalog/devices.v1.json): mouse and keyboard. */
const DM = new DeviceMode(DEVICES, "all-in-one-pos", "non_touch");
const WAIT = new PageWait();
/** The footer's newsletter email (section 4C point 1): drawn by the shared email part, its text kept across redraws. */
const NEWS = { text: "" };
const newsBox = (label: string): string => emailFieldHtml({ t }, { id: FOOTER_EMAIL_ID, label, text: NEWS.text });
const newsWire = (root: ParentNode): void => wireEmails(root, { t, onEmail: (id, v) => { if (id === FOOTER_EMAIL_ID) NEWS.text = v.text; } });
/** A press on a page redraws it: it stays where it was, with the same button in focus, unless it went to another page or has something
 *  new to say, which stands at the top. */
let shownAt = "";
const saidOn = (el: HTMLElement): string => [...el.querySelectorAll(".main .lf-msg")].map((x) => x.textContent ?? "").join("\n");
function draw(): void {
  const el = $("#screen"), was = el.querySelector<HTMLElement>(".main"), top = was?.scrollTop ?? 0, said = saidOn(el), on = el.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset["act"] ?? "" : ""; DM.apply(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); el.classList.toggle("lowlit", DSH.pictures); applyRoot(el, W);
  el.innerHTML = `<div class="bar"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>${navButtons()}<span class="url">${icon("ui-lock")}${esc(pageUrl())}</span></div>
    <div class="app">${sideBar()}<main class="main"><div class="mhead">${plpSmall()}${DSH.bar()}</div>${S.online ? "" : noticeHtml(t, { level: "warning", text: t("state_offline_title"), how: t("fd_go_online") })}${!lateReady() && (office() || work()) ? "" : office() ? OV.browserNote() : work() ? WV.note() : S.page === "plans" && !S.place ? "" : `<p class="viewonly" role="note">${icon("ui-info")}${esc(t("view_only_computer"))}</p>`}${S.page === "today" && !office() && !work() ? menuNoticeHtml(t, true) : ""}<div data-wait-area data-wrap>${page()}</div>${appMainFooter(W, C, DATA, (href, label) => outLinkHtml({ href, label, newTab: t("ol_new_tab") }), newsBox)}</main></div>${launcherOverlay()}${DSH.overlay()}${lateReady() ? PLP.panelHtml(plpLook()) : ""}`;
  if (lateReady()) PLP.wire(el);
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
  newsWire(el);
  wireOutLinks(el, { t: () => t, icon: (id) => DATA.icons[id] ?? "" });   // every link that leaves LynkOmni asks first (EXTERNAL LINKS)
  wireNotices(el);                                                     // section 4C point 2: the field each message is about
  wireCodes(el, { t, lang: S.lang });
  pageWaiting(WAIT, { online: S.online, firstOpen: S.firstOpen }, el, t, draw);   // PLACEHOLDER UPDATE 83: a browser page is online
  const here = `${pageUrl()}|${S.office}`, now = saidOn(el);
  if (here === shownAt && (!now || now === said)) { const m = el.querySelector<HTMLElement>(".main"); if (m && top) m.scrollTop = top; if (on) el.querySelector<HTMLElement>(`[data-act="${CSS.escape(on)}"]`)?.focus({ preventScroll: true }); }
  if (lateReady() && office() && !el.contains(document.activeElement?.closest("input, textarea") ?? null)) OV.settle(el);
  shownAt = here;
  TRAIL?.seen(); BAR?.();
}
/** Redraws while typing and puts the cursor back where it was, so a field never loses its place. */
function keepFocus(id: string): void { const el = document.getElementById(id) as HTMLInputElement | null; const pos = el?.selectionStart ?? null; draw(); const again = document.getElementById(id) as HTMLInputElement | null; if (again) { again.focus(); if (pos !== null && again.type !== "date") again.setSelectionRange(pos, pos); } }
/** LynkAssist's chat asks for a redraw while it writes: the box the person types in keeps its place. */
function rnDraw(): void { const id = (document.activeElement as HTMLElement | null)?.id ?? ""; if (id.startsWith("rn-")) keepFocus(id); else draw(); }
/** Taps of this page itself: the office and work parts are never built for them, so the first tap answers at once. */
const OWN_ACTS = new Set(["go", "newsale", "toggle", "why", "share", "unshare", "revoke", "place"]);
function act(a: string): void {
  if (a.startsWith("ad:why:")) { AD.why = !AD.why; draw(); return; }
  if (a.startsWith("ad:report:")) { AD.reported = true; draw(); return; }
  const [k = "", v = ""] = a.split(":");
  if (lateReady() && a.startsWith("sx:") && sxt().act(a, sxLook())) { draw(); document.querySelector<HTMLElement>(`#screen [data-act="${CSS.escape(a)}"]`)?.focus({ preventScroll: true }); return; }
  if (plpAct(a)) return;                                             // LynkSaver: the orbit, its panel and the Plans page
  if (a === "adp:support") { DSH.act("dsh:help"); return; }
  if (S.page === "adverts" && a.startsWith("adp:") && lateReady() && adp().act(a, t, usd, S.lang)) { draw(); return; }
  if (menuNoticeAct(a)) { draw(); return; }                          // MENU ORDER: the one-time "Menus are now A to Z" notice
  if (SG.act(a, S.online)) { draw(); return; }                       // a suggestion card's choice, a first-open pick or the owner's switches
  if (trkAct(a) || tlkAct(a) || auAct(a) || sharedAct(SHV, a)) { draw(); return; }
  if (/^(dv|dq):/.test(a) && lateReady() && (late<typeof hardwareAct>("hardwareAct")(HWL, HWS, a, "owner") || late<typeof printingAct>("printingAct")(PRT, a, "owner", "owner", { t, decimals: dqDecimals() }))) { draw(); return; }
  if (k === "rail") { const to = RAIL[v]; if (to) { if (to.startsWith("dsh:")) { if (DSH.act(to)) return; } else act(to); } return; }
  if (a === "launcher") { S.launcher = !S.launcher; draw(); return; }
  if (k === "office") { S.office = v; if (lateReady()) OV.reset(); draw(); return; }
  if (!OWN_ACTS.has(k) && lateReady() && WV.act(a)) { sgAfter(a); draw(); return; }
  if (!OWN_ACTS.has(k) && lateReady() && OV.act(a)) { if (OV.xd.pending) stepUpOpen(WY, "exchange_money", "go:exchange"); sgAfter(a); if (k === "of" && a.startsWith("of:go:")) { S.office = a.slice(6); OV.reset(); } const j = OV.takeJump(); if (j) S.office = j; draw(); return; }
  if (k === "place") { S.launcher = false; S.office = ""; if (lateReady()) OV.reset(); const page = (Object.keys(PATH) as Page[]).find((p) => appOf(v) === `app.lynkomni.com${PATH[p]}`); if (page) { S.place = ""; S.page = page; } else S.place = v; draw(); return; }
  if (k === "go" && v === "own_apps") { S.place = "own_apps"; S.office = ""; draw(); return; }   // the business's own apps and spaces
  if (k === "go") { S.place = ""; S.page = PAGES.includes(v as Page) ? (v as Page) : "today"; S.why = ""; S.notice = ""; }
  if (k === "newsale") S.notice = t("needs_registered_device");
  if (k === "toggle") { const on = !S.off.has(v); if (on) S.off.add(v); else S.off.delete(v); }
  if (k === "why") S.why = S.why === v ? "" : v;
  if (!S.online && (k === "share" || k === "unshare" || k === "revoke")) { S.notice = t("fd_go_online"); draw(); return; }   // a browser page asks the cloud; offline it says how to fix it
  if (k === "share") { S.sharing.add(v); LOG.emit("DataSharingConsentGiven", { supplier: v, consent: "LOCNS-…" }, "server"); }
  if (k === "unshare") { S.sharing.delete(v); LOG.emit("DataSharingConsentWithdrawn", { supplier: v }, "server"); }
  if (k === "revoke") LOG.emit("DeviceRevoked", { device_id: newId(), reason: "staff_left" }, "server");
  draw();
}
/** After a save, post, issue or approval in a service, the calm moment for one suggestion from that service. */
function sgAfter(a: string): void { const svc = office() ?? work(); if (svc && /:(save|post|issue|approve|add|send)/.test(a)) SG.card(`after:${svc}`, svc, "after_save", "owner", sgCounts()); }
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "plan", "firstopen", "country", "dark", "lang"], S, W, C, { tiers: TIERS }) + deviceChoiceHtml(DM, t) + turnFixedHtml(t, "turn_fixed_laptop") + hardwareNoneHtml(t) + `<label><input type="checkbox" data-ctl="ads"${AD.on ? " checked" : ""}> <span>${esc(t("ad_sponsored"))} · ${esc(t("ad_sample"))}</span></label>`;
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  const OFFICE_STATES = OFFICE_SERVICES.flatMap((svc) => OFFICE_PAGES[svc].map((p) => p.id));
  const WORK_STATES = WORK_SERVICES.flatMap((svc) => WORK_PAGES[svc].map((p) => p.id));        // every LynkHR, LynkProj and LynkFiles page too        // every office page, so every check visits it
  stateButtons($("#stateButtons"), [...PAGES, "plans-accountant", "own-roles", "own-role-form", "why", "new-sale", "sg-open", "sg-first", ...Object.keys(XD_STATES).map((x) => `xd:${x}`), ...["tl_day", "tl_try", "tl_pay", "tl_items", "tl_offers", "tl_rules", "tl_tables"].map((x) => `tl:${x}`), ...["kp_cards", "kp_asks", "kp_pays", "kp_rules", "kp_plans", "kp_file"].map((x) => `kp:${x}`), ...OFFICE_STATES, ...WORK_STATES, ...["pj_portfolio", "pj_plan", "pj_resources", "pj_money", "pj_billing", "acc_projects", "crm_projects", "iv_projects", "hr_projects"].map((x) => `po:${x}`), ...["ow_spaces", "ow_use", "ow_record", "ow_build", "ow_people"].map((x) => `ow:${x}`), ...["cht_assistant", "cht_inbox", "cht_board"].map((x) => `ca:${x}`), ...["gr_campaigns", "gr_journey", "gr_audience", "gr_email", "gr_results", "gr_test"].map((x) => `gr:${x}`), ...["pj_intake", "pj_scenarios", "pj_sprints", "pj_risk"].map((x) => `dm:${x}`), ...["crm_success", "crm_renewals", "iv_subscriptions", "acc_subscriptions", "pj_onboarding"].map((x) => `cs:${x}`), "co:acc_cycles", "co:acc_costing", "fcm:map", "gp:ap_group_runs", "mk:mk_orders", "mk:mk_boms", "mk:mk_quality", "mk:mk_costs", "wh:recall", "ou:sample", ...["sch_today", "sch_learners", "sch_register", "sch_marks", "sch_cards", "sch_admit", "sch_fees", "sch_times", "sch_exams", "sch_bank", "sch_health", "sch_gate", "sch_bus", "sch_meals", "sch_records", "sch_returns"].map((x) => `sch:${x}`), ...["prp_today", "prp_places", "prp_leases", "prp_rent", "prp_deposits", "prp_owners", "prp_repairs", "prp_upkeep", "prp_apply", "prp_costs", "prp_group", "prp_ahead", "prp_all"].map((x) => `prp:${x}`), "sn:st_plan", "sn:st_landed", "sn:st_floor", "sn:mk_changes", "sn:st_care", "gc:gc_structure", "gc:gc_between", "gc:gc_accounts", "bf:acc_feeds", "cd:crm_same_person", "cd:crm_data_use", "cd:crm_privacy", "cu:crm_community", "gv:go_plan", "gv1:go_plan", "gv:go_country", "gv:go_access", "gv:go_shape", "gv1:go_shape", "gv:go_apps", "gv1:go_apps", "gv:go_restore", "gv:crm_move_in", "gv:crm_packs", ...["ac_courses", "ac_build", "ac_give", "ac_mark", "ac_live", "ac_people", "ac_figures", "ac_sell", "ac_learn", "quiz", "talk", "code", "done", "draft"].map((x) => `ac:${x}`), "hf:gr_found", "hf1:gr_found", "hf2:gr_found", "eb:es_many", ...["bx_day", "bx_list", "bx_statements", "bx_shops", "bx_rules"].map((x) => `bx:${x}`), "rw:rw_programme", "rw:rw_till", "rw:rw_members", "rw:rw_offers", "rw:rw_results", "rc:iv_failed", "mq:mq_payments", "mq:mq_disputes", "mq:mq_payouts", "mq:mq_sending", "kd:ck_desk", "kd1:ck_desk", "kd:ck_scan", "kd1:ck_scan", "kd:ck_inspect", "kd:ck_flows", "kd1:ck_flows", "kd2:ck_flows", "kd3:ck_flows", "kd:ck_yesno", "kd:ck_owners", "kd1:ck_owners", "kd:ck_links", "kd1:ck_links", "kd:ck_figures", "kd:ck_trust", "kd1:ck_trust", "kd:ck_helpers", "kd1:ck_helpers", "kd1:ck_inspect", "vr:acc_returns", "vr1:acc_returns", "dr:crm_mywork", "dr1:crm_deals", "ei:inv_einvoice", "bn:ap_bills_in", "bn1:ap_bills_in", "sk:st_catalogues", "sk:st_supplier_bills", "sk:st_auctions", "sk:st_portal_supplier", "ts:acc_investments", "rd:ag_suggest", "rd:ag_outlook", "rd:acc_assist", "ag:ag_runs", "inv_record", "crm_record", "crm_lead", "crm_deal", "fl_contract", "acc_send"], function onState(k: string): void {
    if (!lateReady()) { whenLate(() => onState(k)); return; }   // the review buttons that open office pages wait for the later part
    asAccountant = k === "plans-accountant"; if (asAccountant) { S.place = ""; S.office = ""; S.page = "plans"; draw(); return; }   // LynkSaver: an accountant sees the clients and changes nothing
    if (k.startsWith("own-role")) { S.page = "staff"; S.tier = "max"; panel(); OR.roles = [{ id: "own:s1", name: t("or_name_eg"), base: "manager", perms: { inv: ["view", "approve"], crm: ["view"] } }]; PM.roles = { c1: "own:s1" }; PM.open = "c1"; OR.form = null; OR.used = ""; if (k === "own-role-form") { OR.act("or:new", true); OR.input("or:p:acc:prepare", "", true); OR.input("or:p:acc:approve", "", true); OR.act("or:save", true); } draw(); return; }
    OV.reset();
    const svc = OFFICE_SERVICES.find((x) => OFFICE_PAGES[x].some((p) => p.id === k));
    if (svc) { S.place = svc; S.office = k; draw(); return; }
    const wsv = WORK_SERVICES.find((x) => WORK_PAGES[x].some((p) => p.id === k));
    if (["fl_review", "fl_search", "fl_templates", "fl_bulk"].includes(k) && !WV.agree.sampleOn) WV.act("wk:ag:sample");   // the agreements sample loaded, so every check visits these pages with data
    if (wsv) { S.place = wsv; S.office = k; draw(); return; }
    if (/^hf\d?:/.test(k)) { OV.act("of:hf:sample"); OV.act(`of:hf:plan:${k.startsWith("hf2") ? "free" : k.startsWith("hf1") ? "pro" : "max"}`); OV.act(`of:hf:period:${k.startsWith("hf1") ? "week" : "month"}`); S.place = "lynkgrow"; S.office = "gr_found"; draw(); return; }   // How people find you: the highest plan, a week on LynkGrow Pro and the free total
    if (k.startsWith("gr:")) { if (!OV.gr.sampleOn) OV.act("of:gr:sample"); const pg = k.slice(3), all = OV.gr.X.campaigns; if (pg === "gr_journey" && all[2]?.state === "in_review") OV.gr.X.sendBack(all[2].id, "grace", "Sample"); OV.gr.open = (pg === "gr_journey" ? all[2] : pg === "gr_test" ? all[3] : all[0])?.id ?? ""; S.place = "lynkgrow"; S.office = pg === "gr_test" ? "gr_results" : pg; draw(); return; }   // the campaigns sample: a newsletter sent at each person's best time, and a draft to change
    if (k.startsWith("ow:")) { if (!OV.ow.sampleOn) OV.act("of:ow:sample"); const pg = k.slice(3), first = OV.ow.X.rows.find((r) => r.table === "jobs"); if (pg === "ow_record" && first) OV.act(`of:ow:open:${first.id}`); OV.takeJump(); S.place = "own_apps"; S.office = pg === "ow_record" ? "ow_use" : pg; draw(); return; }   // own apps and spaces with their sample: an app in use, a record open, a plan waiting for a yes
    if (k.startsWith("ca:")) { if (!OV.cc.sampleOn) OV.act("of:cc:sample"); const pg = k.slice(3), one = [...OV.cc.assistant.A.tracks.values()].find((x) => x.reason === "person_topic"); if (pg === "cht_inbox" && one) OV.act(`of:cc:open:${one.conv}`); S.place = "lynkchat"; S.office = pg; draw(); return; }   // the contact centre sample with its assistant; the inbox opens a conversation it passed on
    if (k === "fcm:map") { OV.act("of:fc:sample"); if (!OV.fc.X.models.some((m) => m.state === "planning")) OV.fc.X.newModel(t("fc_hint_model"), OV.fc.who); if (!OV.fc.picked.length) OV.fc.picked = OV.fc.X.crm.liveAccounts().filter((a) => a.name === "Halden Retail").map((a) => a.id); S.place = "lynkcrm"; S.office = "crm_territories"; draw(); return; }   // the customer map with a model in planning and one customer chosen
    if (k.startsWith("xd:")) { OV.act("of:xd:sample"); OV.xd.show(k.slice(3)); if (OV.xd.pending) stepUpOpen(WY, "exchange_money", "go:exchange"); else WY.step = null; S.place = "lynkexchange"; S.office = XD_STATES[k.slice(3)]!; draw(); return; }   // LynkExchange with its sample partners, one screen for each step
    if (k.startsWith("gp:")) { if (!OV.gp.sampleOn) OV.act("of:gp:sample"); S.place = "lynkacc"; S.office = k.slice(3); draw(); return; }   // the group payment run sample: Ireland sent, the US part waiting for approval
    if (k === "ou:sample") { if (!OV.outv.sampleOn) OV.act("of:ou:sample"); OV.outv.open = "PORT"; OV.input("of:ou:f:billed", "20"); OV.act("of:ou:bill:PORT"); S.place = "lynkacc"; S.office = "st_outside"; draw(); return; }   // a warehouse another company runs: what they say beside what we have
    if (k.startsWith("sch:")) { if (!OV.sch.sampleOn) OV.act("of:sch:sample"); const pg = k.slice(4), E = OV.sch.E, first = E.learners[0]?.id ?? ""; OV.sch.open = pg === "sch_learners" || pg === "sch_cards" ? first : pg === "sch_fees" ? OV.sch.more.F.bills[1]?.family ?? "" : pg === "sch_exams" ? OV.sch.more.T.exams[0]?.id ?? "" : ""; if (pg === "sch_gate") OV.act("of:sch:gate:roll"); if (pg === "sch_health") OV.act("of:sch:care:look"); S.place = "lynkschool"; S.office = pg; draw(); return; }   // the sample school: a register, marks, a court's limit and report cards; two pages open the first learner
    if (k.startsWith("prp:")) { if (!OV.prp.sampleOn) OV.act("of:prp:sample"); const pg = k.slice(4), H = OV.prp.H, of = (n: string): string => H.leases.find((x) => x.tenants.includes(n))?.id ?? ""; OV.prp.open = pg === "prp_leases" ? of("Nadia") : pg === "prp_rent" ? of("Tom") : pg === "prp_deposits" ? of("Karl") : pg === "prp_repairs" ? OV.prp.K.jobs[1]?.id ?? "" : pg === "prp_upkeep" ? OV.prp.K.meters[0]?.id ?? "" : ""; S.place = "lynkproperty"; S.office = pg; draw(); return; }   // the sample place: a building with homes and a shop
    if (k === "wh:recall") { if (!OV.wh.sampleOn) OV.act("of:wh:sample"); OV.wh.who = "u-owner"; OV.input("of:wh:f:trace", "L2"); OV.input("of:wh:f:rcwhy:MED-1", t("of_hint_reason")); OV.act("of:wh:recall:MED-1"); S.place = "lynkacc"; S.office = "st_value"; draw(); return; }   // a recalled lot: held everywhere, and where every unit is
    if (k.startsWith("sn:")) { if (!OV.sn.sampleOn) OV.act("of:sn:sample"); OV.sn.who = "u-owner"; S.place = "lynkacc"; S.office = k.slice(3); draw(); return; }   // the supply sample, with its own stock and books
    if (k.startsWith("mk:")) { if (!OV.mk.sampleOn) OV.act("of:mk:sample"); S.place = "lynkacc"; S.office = k.slice(3); draw(); return; }   // the manufacturing sample: a closed order, one in work, failed units and variances
    if (k.startsWith("gc:")) { if (!OV.gc.sampleOn) OV.act("of:gc:sample"); if (k === "gc:gc_accounts") OV.gc.finishSample(); S.place = "lynkacc"; S.office = k.slice(3); draw(); return; }   // the group sample: two companies in other currencies and their consolidated statements
    if (k.startsWith("rd:")) { if (!OV.rd.sampleOn) OV.act("of:rd:sample"); const page = k.slice(3); S.place = page.startsWith("acc") ? "lynkacc" : page.startsWith("crm") ? "lynkcrm" : "lynkassist"; S.office = page; draw(); return; }   // LynkAssist's suggestions on its own sample
    if (k === "ag:ag_runs") { if (!OV.ag.sampleOn) OV.act("of:ag:sample"); S.place = "lynkassist"; S.office = "ag_runs"; draw(); return; }   // the agents sample with a plan waiting for Johnny
    if (k.startsWith("gv:") || k.startsWith("gv1:")) { OV.act("of:gv:sample"); if (k.startsWith("gv1:")) OV.gv.finishSample(); const g = k.split(":")[1]!; S.place = g.startsWith("crm_") ? "lynkcrm" : "lynkacc"; S.office = g; draw(); return; }   // the new branch sample: rehearsed and waiting for approval; gv1 shows it moved, with own fields live and an app allowed
    if (k.startsWith("cd:")) { OV.act("of:cd:sample"); S.place = "lynkcrm"; S.office = k.slice(3); draw(); return; }   // customer data with its sample people, audience, request and country rule
    if (/^kd1?:ck_(scan|inspect)$/.test(k)) { const p = k.slice(k.indexOf(":") + 1); if (p === "ck_scan") OV.act(k.startsWith("kd1:") ? "of:kd:scan:try:used" : "of:kd:scan:try:name"); else { OV.act("of:kd:ins:sample"); if (k.startsWith("kd1:")) OV.act("of:kd:ins:open:i1"); } S.place = "lynkcheck"; S.office = p; draw(); return; }   // LynkCheck's scanner with an answer, and an inspection open
    if (/^kd[123]?:ck_flows$/.test(k)) { if (!OV.kd.sampleOn) OV.act("of:kd:sample"); OV.input("of:kd:who", "u-owner"); if (k.startsWith("kd3:")) { for (const n of ["money", "drives", "homes"]) if (!OV.kd.flows.html().includes(`need:${n}" checked`)) OV.act(`of:kd:flow:need:${n}`); OV.act("of:kd:flow:helped"); } else if (!k.startsWith("kd:")) OV.act(k.startsWith("kd1:") ? "of:kd:flow:change:f1" : "of:kd:flow:try:f1"); S.place = "lynkcheck"; S.office = "ck_flows"; draw(); return; }   // LynkCheck's flows: the list, the builder open (kd1) and a flow tried on a sample person (kd2), and LynkAssist's draft (kd3)
    if (k === "kd:ck_yesno") { if (!OV.kd.sampleOn) OV.act("of:kd:sample"); OV.input("of:kd:who", "u-owner"); if (!OV.kd.yn.asks.length) { OV.kd.yn.input("q", "work"); OV.kd.yn.act("owner", "ask"); OV.kd.yn.yes(OV.kd.yn.asks[0]!.code); OV.kd.yn.act("owner", "ask"); } S.place = "lynkcheck"; S.office = "ck_yesno"; draw(); return; }   // a question answered with yes and one still waiting
    if (/^kd1?:ck_helpers$/.test(k)) { if (!OV.kd.sampleOn) OV.act("of:kd:sample"); OV.input("of:kd:who", "u-owner"); if (k.startsWith("kd1:")) { OV.act("of:kd:hh:make"); OV.act(`of:kd:hh:open:${OV.kd.helpers.H.list[0]?.id ?? ""}`); } S.place = "lynkcheck"; S.office = "ck_helpers"; draw(); return; }   // software helpers; kd1: with one's record open
    if (/^kd1?:ck_(owners|links|figures)$/.test(k)) { if (!OV.kd.sampleOn) OV.act("of:kd:sample"); OV.input("of:kd:who", "u-owner"); const p = k.slice(k.indexOf(":") + 1); if (p === "ck_owners") OV.act(k.startsWith("kd1:") ? "of:kd:in:samplebad" : "of:kd:in:sample"); if (p === "ck_links") S.tier = k.startsWith("kd1:") ? "pro" : "plus"; S.place = "lynkcheck"; S.office = p; draw(); return; }   // who is in control (kd1: a row that needs fixing), connected checks (kd1: on Pro) and the figures
    if (/^kd1?:ck_trust$/.test(k)) { if (!OV.kd.sampleOn) OV.act("of:kd:sample"); OV.input("of:kd:who", k.startsWith("kd1:") ? "amina" : "u-owner"); OV.kd.trust.T.shown.add("registry"); S.place = "lynkcheck"; S.office = "ck_trust"; draw(); return; }   // the trust page with one check shown; kd1: a person who may not change it
    if (k.startsWith("kd:") || k.startsWith("kd1:")) { if (!OV.kd.sampleOn) OV.act("of:kd:sample"); if (k.startsWith("kd1:")) { OV.act("of:kd:open:k2"); OV.act("of:kd:explain:k2"); } S.place = "lynkcheck"; S.office = "ck_desk"; draw(); return; }   // LynkCheck's sample: one doubtful case, one that needs two people and one dispute; kd1 opens the second with LynkAssist's explanation
    if (k.startsWith("kp:")) {   // LynkVCard's sample: a question to the holder, a receipt that fits two payments, rules tried on the past, a file with one difference
      if (!OV.kp.sampleOn) OV.act("of:kp:sample"); S.place = "lynkvcard"; S.office = k.slice(3); if (S.office === "kp_rules") { OV.input("of:kp:f:rc", "k1"); OV.draw("lynkvcard", "kp_rules"); OV.input("of:kp:f:each", "50"); OV.act("of:kp:try"); } if (S.office === "kp_file") { OV.act("of:kp:samplefile"); OV.act("of:kp:check"); } draw(); return; }
    if (k.startsWith("tl:")) {   // LynkPOS's sample: the day with a short drawer, a basket that asks for an age and one half paid, prices, offers, a stopped item, and tips shared
      if (!OV.tl.sampleOn) OV.act("of:tl:sample"); const g = k.slice(3), f = (w: string, x: string): void => { OV.input(`of:tl:f:${w}`, x); }; S.place = "lynkpos"; S.office = g === "tl_pay" ? "tl_try" : g; OV.act("of:tl:new");
      if (S.office === "tl_try") { for (const x of ["BREAD", "BREAD", "BREAD", "WINE"]) { f("sku", x); OV.act("of:tl:add"); } if (g === "tl_pay") { OV.act("of:tl:age:id_seen"); f("way", "card"); f("pay", "5"); OV.act("of:tl:pay"); } }
      if (g === "tl_rules") OV.act("of:tl:seen:MILK"); if (g === "tl_tables") { for (const [i, [n, m]] of [["Amina", "480"], ["Ben", "240"]].entries()) { OV.input(`of:tl:grid:ti:${i}:name`, n!); OV.input(`of:tl:grid:ti:${i}:minutes`, m!); } f("tip", "701"); OV.act("of:tl:tips"); } draw(); return;
    }
    if (k.startsWith("bx:")) { S.place = "lynkbet"; S.office = k.slice(3); draw(); return; }   // LynkBet's office pages
    if (k === "eb:es_many") { if (!OV.eb.sampleOn) OV.act("of:eb:sample"); S.place = "lynkessential"; S.office = "es_many"; draw(); return; }   // LynkEssential: a list waiting for approval
    if (k.startsWith("mq:")) { if (!OV.mq.sampleOn) OV.act("of:mq:sample"); S.place = "lynkacc"; S.office = k.slice(3); if (k === "mq:mq_sending") { OV.input("of:mq:who", "jean"); OV.act("of:mq:prepare"); OV.input("of:mq:who", "marie"); } if (k === "mq:mq_payouts") OV.act("of:mq:compare"); if (k === "mq:mq_payments") OV.act(`of:mq:open:${[...OV.mq.live.pays.values()].find((p) => p.ref === "R-32")!.id}`); draw(); return; }   // LynkMPay: a small hotel with a shop
    if (k === "rc:iv_failed") { if (!OV.rcv.sampleOn) OV.act("of:rc:sample"); S.place = "lynkinv"; S.office = "iv_failed"; draw(); return; }   // LynkRecover: nine customers, some brought back, some to call
    if (k.startsWith("rw:")) {   // LynkRewards' sample: the programme, a member at the till with a voucher, a full card and a refund, and the members
      if (!OV.rw.sampleOn) OV.act("of:rw:sample"); S.place = "lynkrewards"; S.office = k.slice(3); if (k === "rw:rw_till") { OV.input("of:rw:f:who", "amina"); OV.draw("lynkrewards", "rw_till"); } draw(); return;
    }
    if (k.startsWith("ac:")) {   // LynkAcademy's sample: a late learner, work to mark, and the learner's own quiz, talk, program and certificate
      if (!OV.ac.sampleOn) OV.act("of:ac:sample"); const x = k.slice(3), id = (n: number): string => OV.ac.X.courses[n]!.id, go = (...a: string[]): void => a.forEach((y) => OV.act(`of:ac:l:${y}`)); OV.input("of:ac:who", "marie"); S.office = x.startsWith("ac_") ? x : x === "draft" ? "ac_build" : "ac_learn"; S.place = "lynkacademy";
      if (x === "draft") { OV.input("of:ac:who", "rita"); OV.act(`of:ac:revise:${id(0)}`); OV.act("of:ac:draft"); } if (x === "ac_learn") OV.input("of:ac:who", "amina"); if (x === "quiz") { OV.input("of:ac:who", "ben"); go(`look:${id(0)}`, `lesson:${id(0)}.l3`); OV.input("of:ac:who", "amina"); go(`open:${id(0)}`, `lesson:${id(0)}.l2`, "finish", `lesson:${id(0)}.l3`, "sit"); }
      if (x === "talk") { OV.input("of:ac:who", "hugo"); go(`open:${id(1)}`, `lesson:${id(1)}.l1`); } if (x === "code") { OV.input("of:ac:who", "hugo"); go(`open:${id(2)}`, `lesson:${id(2)}.l1`, "finish", `lesson:${id(2)}.l2`); OV.input("of:ac:l:f:code", "n = int(input())\nprint(n * 2)"); go("run"); } if (x === "done") { OV.input("of:ac:who", "eli"); go(`look:${id(0)}`); OV.input("of:ac:l:f:ask", t("ac_s_q3")); go("help"); } draw(); return; }
    if (k.startsWith("cu:")) { if (!OV.cu.sampleOn) OV.act("of:cu:sample"); S.place = "lynkcrm"; S.office = k.slice(3); draw(); return; }   // the community sample: one answer waiting for a moderator and one report to settle
    if (k.startsWith("vr:") || k.startsWith("vr1:")) { if (!OV.vr.sampleOn) OV.act("of:vr:sample"); if (k.startsWith("vr1:")) OV.act("of:vr:boxes:TAX-1"); else OV.act("of:vr:close"); S.place = "lynkacc"; S.office = k.split(":")[1]!; draw(); return; }   // the tax return sample: last month prepared, one sale to code; vr1 opens its boxes
    if (k.startsWith("dr:") || k.startsWith("dr1:")) { OV.act("of:dr:sample"); OV.takeJump(); OV.pipe.who = "u-amina"; OV.pipe.dealOpen = k.startsWith("dr1:") ? 1 : 0; S.place = "lynkcrm"; S.office = k.split(":")[1]!; draw(); return; }   // a person's deal work with its sample calendar; dr1 opens the deal room
    if (k.startsWith("bf:")) { if (!OV.bf.sampleOn) OV.act("of:bf:sample"); S.place = "lynkacc"; S.office = k.slice(3); draw(); return; }   // the bank feed sample: consent given by the sample bank, ready to bring lines in
    if (k.startsWith("ei:")) { if (!OV.ei.sampleOn) OV.act("of:ei:sample"); S.place = "lynkinv"; S.office = k.slice(3); draw(); return; }   // the e-invoice sample: a made-up country, one e-invoice in each state
    if (k.startsWith("sk:")) { OV.act("of:sk:sample"); S.place = "lynkacc"; S.office = k.slice(3); draw(); return; }   // the supplier account with its sample, on both sides
    if (k.startsWith("bn:") || k.startsWith("bn1:")) { if (!OV.bn.sampleOn) OV.act("of:bn:sample"); const one = k.startsWith("bn1:"), first = OV.bn.X.waiting().slice(-1)[0]; OV.act(one && first ? `of:bn:open:${first.id}` : "of:bn:back"); S.place = "lynkacc"; S.office = k.slice(one ? 4 : 3); draw(); return; }   // bills received: the sample list, and one photographed bill open to check
    if (k.startsWith("co:")) { if (!OV.co.sampleOn) OV.act("of:co:sample"); const c = OV.co.X.cycles.find((x) => x.kind === "reciprocal"); if (k === "co:acc_cycles" && c) { OV.co.open = c.id; OV.act(`of:co:plan:${c.id}`); } S.place = "lynkacc"; S.office = k.slice(3); draw(); return; }   // the controlling sample with its reciprocal cycle run on the plan, and product costing with its variances
    if (k.startsWith("ts:")) { if (!OV.ts.sampleOn) OV.act("of:ts:sample"); const fv = OV.ts.X.investments.find((v) => v.cls !== "amortised_cost"); if (fv) OV.ts.open = fv.id; S.place = "lynkacc"; S.office = k.slice(3); draw(); return; }   // the treasury sample with the bond at fair value open
    if (k.startsWith("cs:")) { const pg = k.slice(3), svc = pg.startsWith("pj_") ? "lynkproject" : pg.startsWith("acc_") ? "lynkacc" : pg.startsWith("crm_") ? "lynkcrm" : "lynkinv"; if (!OV.cs.sampleOn) OV.act("of:cs:sample"); S.place = svc; S.office = pg; draw(); return; }   // the success sample loaded, so every check visits each page with data
    if (k.startsWith("dm:")) { const pg = k.slice(3); if (!WV.demand.Dm.requests.length) WV.act("wk:dm:sample"); S.place = "lynkproject"; S.office = pg; draw(); return; }   // the demand sample loaded on the portfolio sample, so every check visits each page with data
    if (k.startsWith("po:")) { const pg = k.slice(3), svc = pg.startsWith("pj_") ? "lynkproject" : pg.startsWith("acc_") ? "lynkacc" : pg.startsWith("crm_") ? "lynkcrm" : pg.startsWith("iv_") ? "lynkinv" : "lynkhr"; if (!WV.port.sampleOn) WV.act("wk:po:sample"); S.place = svc; S.office = pg; draw(); return; }   // the portfolio sample loaded, so every check visits each page with data
    if (k === "inv_record") { S.place = "lynkinv"; S.office = "inv_list"; OV.act("of:iv:sample"); OV.takeJump(); const IV: InvView = OV.inv, first = IV.L.invoices[0]; if (first) OV.act(`of:iv:open:${first.id}`); draw(); return; }   // the sample invoice's own page, so every check visits it
    if (k === "acc_send") { S.place = "lynkacc"; S.office = "acc_reconcile"; OV.act("of:acc:sendopen:acc_reconcile"); OV.act("of:acc:sendway:chat"); draw(); return; }   // the send panel open, so every check visits it
    if (k === "crm_lead" || k === "crm_deal") { S.place = "lynkcrm"; S.office = k === "crm_lead" ? "crm_leads" : "crm_deals"; OV.act("of:pl:sample"); OV.takeJump(); if (k === "crm_deal") OV.act(`of:pl:deal:${OV.pipe.deals.deal(1)!.id}`); draw(); return; }   // sample leads and the deal room, so every check visits them
    if (k === "fl_contract") { S.place = "lynkfiles"; S.office = "fl_contracts"; OV.act("of:ct:sample"); OV.act("of:ct:open:1"); draw(); return; }   // the sample contract's room, so every check visits it
    if (k === "crm_record") { S.place = "lynkcrm"; S.office = "crm_list"; OV.act("of:crm:sample"); OV.takeJump(); const top = OV.crm.crm.tree()[0]; if (top) OV.act(`of:crm:open:${top.a.id}`); draw(); return; }
    if (k === "sg-first") { SG.firstDone.clear(); S.place = "lynkacc"; S.office = ""; draw(); return; }   // the "Works well with" step and the panel, so every check visits them
    S.place = ""; S.office = "";
    if (k === "sg-open") { S.page = "today"; SG.shownToday = 0; SG.shownWeek = 0; SG.state = {}; delete SG.open["home"]; sgHome(); SG.act("sg:why:home", true); SG.act("sg:ask:home", true); SG.act("sg:preview:home", S.online); draw(); return; }   // a card with Why, LynkAssist and the preview open
    if (k === "why") { S.page = "automations"; S.why = "cash-difference-flag"; } else if (k === "new-sale") { S.page = "today"; S.notice = t("needs_registered_device"); } else { S.page = k as Page; S.why = ""; S.notice = ""; } draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; panel(); draw(); startTrail();
  document.addEventListener("click", (e) => { const tg = e.target as HTMLElement;
    const pmB = tg.closest<HTMLElement>("[data-pm]"), pm = pmB?.dataset["pm"] ?? "";                        // PERMISSIONS UPDATE: Ask now and What they may do
    const pmK = ACCESS_KINDS.find((x) => `ask:${x}` === pm);
    if (pmK && !pmB?.closest(".pm-ask")) { void pmAsk(pmK); return; }
    const waK = tg.closest<HTMLElement>("[data-wa]")?.dataset["wa"]; if (waK) { waAct(waK); return; }
    if (pm.startsWith("rights:")) { const id = pm.slice(7); PM.open = PM.open === id ? null : id; draw(); return; }
    const b = tg.closest<HTMLElement>("[data-act]"); if (!b) return; const a = b.dataset["act"] ?? "";
    if (a.startsWith("ps:")) { if (b.tagName !== "INPUT") psAct(a.slice(3)); return; }
    if (a.startsWith("wy:")) { wyAct(a); return; }
    if (a.startsWith("or:")) { if (OR.act(a, true) === "ask") { if (S.online) { PM.done = ""; stepUpOpen(WY, "staff_role_change", "go:pmrole"); } else OR.pending = null; } draw(); return; }
    if (b.classList.contains("dsh-scrim") && tg.closest("[data-stop]")) return; if (!DSH.act(a)) act(a); });
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement;
    if ((el.dataset["in"] ?? "").startsWith("dq:")) { if (el.tagName !== "SELECT" && lateReady()) late<typeof printingInput>("printingInput")(PRT, el.dataset["in"] ?? "", el.value); return; }
    if (el.dataset["waIn"]) { if (el.type !== "checkbox" && el.tagName !== "SELECT") WA.input(el.dataset["waIn"], el.value, el.checked); return; }
    if ((el.dataset["in"] ?? "").startsWith("pl:")) { if (PLP.input(el.dataset["in"] ?? "", el.value)) draw(); return; }
    if ((el.dataset["in"] ?? "").startsWith("sx:")) { if (sxt().input(el.dataset["in"] ?? "", el.type === "checkbox" ? String(el.checked) : el.value) && el.type === "search") keepFocus(el.id); return; }
    if ((el.dataset["in"] ?? "").startsWith("ps:")) { if (el.tagName !== "SELECT") PD.input((el.dataset["in"] ?? "").slice(3), el.value); return; }
    if ((el.dataset["in"] ?? "").startsWith("wy:")) { WY_TYPED[el.id] = el.value; waysInput(WY, el.dataset["in"] ?? "", el.value, el.checked); waysTyped(document, WY, el.dataset["in"] ?? "", t); return; }
    if (el.dataset["in"] === "or:name") { OR.input("or:name", el.value); return; }
    if (el.id === "ofSearch" && lateReady()) { OV.search(el.value); keepFocus(el.id); return; }
    const k = el.dataset["in"] ?? ""; if (k.startsWith("adp:")) { if (el.tagName !== "SELECT" && adp().input(k, el.value) === "redraw") draw(); else { adp().left(document, { t }); if (/^adp:stu_(x|y|zoom)$/.test(k)) adp().desk.moved(document, esc); } return; } if (k.startsWith("shv:")) { if (sharedInput(SHV, k, el.value)) draw(); return; } if (trkInput(k, el.value)) { keepFocus(el.id); return; } if (lateReady() && WV.input(k, el.value)) { keepFocus(el.id); return; } if (OV.input(k, el.value)) { keepFocus(el.id); return; } DSH.input(el); });
  document.addEventListener("change", (e) => { const el = e.target as HTMLSelectElement;
    if ((el.dataset["in"] ?? "").startsWith("dq:")) { if (lateReady() && late<typeof printingInput>("printingInput")(PRT, el.dataset["in"] ?? "", el.value)) draw(); return; }
    if ((el.dataset["in"] ?? "").startsWith("pl:")) { if (PLP.input(el.dataset["in"] ?? "", el.value)) draw(); return; }
    if (el.dataset["in"]?.startsWith("sx:")) { const c = el as unknown as HTMLInputElement; if (sxt().input(el.dataset["in"], c.type === "checkbox" ? String(c.checked) : el.value)) draw(); return; }
    if (el.dataset["pmIn"]) { pmChange(el.dataset["pmIn"], el.value); return; }
    if ((el.dataset["in"] ?? "").startsWith("or:")) { OR.input(el.dataset["in"] ?? "", el.value, (el as unknown as HTMLInputElement).checked); if (el.dataset["in"] !== "or:name") draw(); return; }
    if ((el.dataset["file"] ?? "").startsWith("dq:")) { const x = (el as unknown as HTMLInputElement).files?.[0]; if (x && lateReady()) late<typeof printingFile>("printingFile")(PRT, el.dataset["file"] ?? "", x, draw); return; }
    if ((el.dataset["file"] ?? "").startsWith("adp:")) { late<typeof studioFile>("studioFile")(el as unknown as HTMLInputElement, adp().desk, () => draw()); return; }
    if (el.dataset["act"]?.startsWith("ps:")) { psAct(el.dataset["act"].slice(3)); return; }
    if (el.dataset["in"]?.startsWith("ps:")) { if (PD.input(el.dataset["in"].slice(3), el.value)) draw(); return; }
    if (el.dataset["waIn"]) { if (WA.input(el.dataset["waIn"], el.value, (el as unknown as HTMLInputElement).checked)) draw(); return; }
    if ((el.dataset["file"] ?? "").startsWith("of:")) { const inp = el as unknown as HTMLInputElement, f = inp.files?.[0]; if (f && inp.dataset["file"] === "of:cw:g:file") { void OV.cw.tried.take(f).then(() => draw()); return; } if (f && inp.dataset["file"] === "of:cc:file") { void OV.cc.take(f).then(() => draw()); return; } if (f && inp.dataset["file"] === "of:ac:std") { void f.arrayBuffer().then((b) => OV.ac.file("of:ac:std", f.name, new Uint8Array(b))).then(() => draw()); return; } if (f && inp.dataset["file"]!.startsWith("of:hb:")) { OV.dp.hb.file(inp.dataset["file"]!, f, f.name, draw); return; } if (f && inp.dataset["file"]!.startsWith("of:kd:")) { void f.arrayBuffer().then((b) => { OV.kd.file(inp.dataset["file"]!, new Uint8Array(b), f.name); draw(); }); return; } if (f) void f.arrayBuffer().then((b) => OV.acc.fileIn(inp.dataset["file"] ?? "", f.name, new Uint8Array(b))).then(() => draw()); return; }   // a statement or cashbook file for LynkAcc
    if (el.tagName === "SELECT" && (el.dataset["in"] ?? "").startsWith("adp:")) { if (adp().input(el.dataset["in"] ?? "", el.value) === "redraw") draw(); return; }
    if (el.tagName === "SELECT" && (el.dataset["in"] ?? "").startsWith("shv:")) { if (sharedInput(SHV, el.dataset["in"] ?? "", el.value)) draw(); return; } if (el.closest("#screen") && el.tagName === "SELECT" && (trkInput(el.dataset["in"] ?? "", el.value) || (lateReady() && (WV.input(el.dataset["in"] ?? "", el.value) || OV.input(el.dataset["in"] ?? "", el.value))))) draw(); });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing && (ev.target as HTMLElement).id === "rn-text") { ev.preventDefault(); act("rn:send"); return; } DSH.key(ev); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  $("#panel").addEventListener("change", (e) => { const el = e.target as HTMLInputElement; if (el.dataset["ctl"] === "version") { DM.version = el.value === "touch" ? "touch" : "non_touch"; panel(); draw(); return; } if (el.dataset["ctl"] === "ads") { AD.on = el.checked; AD.why = false; AD.reported = false; draw(); return; } if (panelChange(e.target as HTMLSelectElement, S, DATA, { tiers: TIERS })) panel(); draw(); });
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 1180);
}
/** Back and Forward (NAVIGATION UPDATE 102): every page of the owner's view has its address, the shared history part watches
 *  after each draw, and the browser bar's Back, Forward and Reload, Alt with the arrows and the mouse's buttons work. */
const PLACE_KEYS = ["page", "place", "office"] as const;
type Place = { [K in (typeof PLACE_KEYS)[number]]: (typeof S)[K] };
let TRAIL: ScreenTrail<Place> | null = null;
let BAR: (() => void) | null = null;
const navButtons = (): string => `<span class="navbtns">${(["back", "forward", "reload"] as const).map((w) => `<button type="button" class="navb${w === "forward" ? " fwd" : ""}" id="${w === "back" ? "hBack" : w === "forward" ? "hFwd" : "hReload"}" data-hist="${w}" aria-label="${esc(t(`key_${w}`))}" title="${esc(t(`key_${w}`))}"${w === "back" && !TRAIL?.canBack() ? " disabled" : w === "forward" && !TRAIL?.canForward() ? " disabled" : ""}>${icon(w === "reload" ? "ui-sync" : "ui-arrow-left")}</button>`).join("")}</span>`;
function startTrail(): void {
  TRAIL = new ScreenTrail<Place>(HISTORY_RULES, {
    address: () => pageUrl().replace(/^(https?:\/\/)?[^/]+/, "") || "/",   // the same address the browser bar shows
    snapshot: () => Object.fromEntries(PLACE_KEYS.map((k) => [k, S[k]])) as Place,
    restore: (c) => { Object.assign(S, c); S.launcher = false; draw(); },
    view: () => ({ scroll: document.querySelector<HTMLElement>("#screen .main")?.scrollTop ?? 0 }),
    putView: (v) => { requestAnimationFrame(() => { const m = document.querySelector<HTMLElement>("#screen .main"); if (m) m.scrollTop = typeof v["scroll"] === "number" ? v["scroll"] : 0; }); },
    popup: () => (S.launcher ? "launcher" : null),
    closePopup: () => { S.launcher = false; draw(); },
  }, { device: "computer", keys: true, guard: new LeaveGuard(HISTORY_RULES, () => document.getElementById("screen"), (k) => t(k)) });
  BAR = wireBrowserBar(document, { back: () => TRAIL?.back(), forward: () => TRAIL?.forward(), reload: () => draw(), canBack: () => TRAIL?.canBack() ?? false, canForward: () => TRAIL?.canForward() ?? false });
  BAR();
}

main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
void NAME_INFO_KEYS;   // this page carries the one-line descriptions, so search and the name notes say what each product does
