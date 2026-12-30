/** The office services in a browser (OFFICE UPDATE 66.2 to 66.6 and SERVICES UPDATE 67.5; section 4 step D5): LynkAcc at
 *  app.lynkomni.com/accounting, LynkInv at /invoicing, LynkCRM at /crm and LynkStat at /analytics. Every page is drawn from the
 *  real rules (books.ts, invoices.ts, crm.ts, stats.ts) with the shared page parts (pagekit.ts: list toolbar, record header with
 *  the same tabs, save bar); figures shown are computed, never typed, and the sample records are labelled Sample. Words live in
 *  web/office (prefix of_). No DOM here: pages return HTML strings and the host binds data-act and data-in.
 *  Rules kept on screen: the person who enters a bill never approves it; nothing posts on or before the lock date; an issued
 *  invoice never changes (credit note instead); an electronic payment counts only when the provider confirms; a bank match and
 *  a lead score are suggestions; an estimate is always labelled; a measure that divides by zero shows nothing; a branch role
 *  sees only its branch; groups below the minimum are hidden. */
import { flMinor } from "./fleetlive.js";
import { deliverOutput, OUTPUT_KINDS, screenDoc, withOutputs } from "./outputs.js";
import type { OutputKind } from "./outputs.js";
import { OFFICE_PAGES } from "./officepages.js";
import type { OfficeService } from "./officepages.js";
import type { NavRegister } from "./navigation.js";
import { listToolbarHtml, recordHeaderHtml, saveBarHtml } from "./pagekit.js";
import { noticeHtml } from "./errorbox.js";
import { BOOKS, CHART } from "./books.generated.js";
import { allocate, budgetVsActual, consolidate, depreciation, mayApprove, revalue, statements, stockCost, taxLine } from "./books.js";
import type { BooksRegister } from "./books.js";
import { INVOICES } from "./invoices.generated.js";
import { ageing, creditCheck, docAllowed, instalments, needsApproval, reminderDue, stages, totals, usage } from "./invoices.js";
import type { InvoicesRegister } from "./invoices.js";
import { CRM } from "./crm.generated.js";
import { fieldValueOk, kindsFor, maySee } from "./crm.js";
import { ENTERPRISE } from "./enterprise.generated.js";
import { keepValue, keptValue } from "./storage.js";
import { moveInCheck, flowSteps, parseAmount, roleProblems, splitCharges } from "./enterprise.js";
import type { EnterpriseRegister } from "./enterprise.js";
import type { CrmRegister } from "./crm.js";
import { STATS } from "./stats.generated.js";
import { ACC_PAGES, AccView } from "./accview.js";
import { chatPictureHtml, setChatPictures } from "./chatview.js";
import { CHAT } from "./chat.generated.js";
import type { IdentityPictures } from "./brand.js";
import { CRM_PAGES, CrmView } from "./crmview.js";
import { CRD_PAGES, CrdView } from "./crmdayview.js";
import { CLV_PAGES, ClvView } from "./crmlistview.js";
import { SLV_PAGES, SlvView } from "./stattableview.js";
import { SBV_PAGES, SbvView } from "./statboardview.js";
import { CRX_PAGES, CrxView } from "./crmreachview.js";
import { SALES_PAGES, SalesView } from "./salesview.js";
import { PIPE_PAGES, PipeView } from "./pipeview.js";
import { CONTRACT_PAGES, ContractView } from "./contractview.js";
import { INV_PAGES, InvView, ivMoney } from "./invview.js";
import { IVD_PAGES, IvdView } from "./invdocview.js";
import { IVC_PAGES, IvcView } from "./invcareview.js";
import { GL_PAGES, GlView } from "./glview.js";
import { BUY_PAGES, BuyView } from "./buyview.js";
import { GpView } from "./grouppayview.js";
import { MK_PAGES, MkView } from "./makingview.js";
import { SN_PAGES, SnView } from "./supplyview.js";
import { GC_PAGES, GcView } from "./groupview.js";
import { BF_PAGES, BfView } from "./bankfeedview.js";
import type { AdCtx } from "./accdayview.js";
import { AD_PAGES, AdView } from "./accdayview.js";
import { AK_PAGES, AkView } from "./accrepview.js";
import { ACC_PEOPLE } from "./accview.js";
import { CQ_PAGES, CqView } from "./accdeskview.js";
import { cqSamples } from "./accclients.js";
import type { CqClient } from "./accclients.js";
import { CD_PAGES, CdView } from "./cdpview.js";
import { VR_PAGES, VrView } from "./taxreturnview.js";
import { DR_PAGES, DrView } from "./dealroomview.js";
import { EI_PAGES, EiView } from "./einvview.js";
import { BN_PAGES, BnView } from "./billsinview.js";
import { EXP_PAGES, ExpView } from "./expview.js";
import { COM_PAGES, ComView } from "./comview.js";
import { RV_PAGES, RevView } from "./revview.js";
import { CS_PAGES, CsView } from "./successview.js";
import { SD_PAGES, SdView } from "./serviceview.js";
import { CU_PAGES, CuView } from "./communityview.js";
import { GV_PAGES, GvView } from "./goliveview.js";
import { AC_PAGES, AcView } from "./academyview.js";
import { RW_PAGES, RewardsView } from "./rewardsview.js";
import { KD_PAGES, KdView } from "./checkview.js";
import type { AccessGate } from "./permissions.js";
import { CC_PAGES, CcView } from "./ccview.js";
import { CW_PAGES } from "./cwview.js";
import { HF_PAGES, HfView } from "./foundview.js";
import { EB_PAGES, EbView } from "./essentialbulk.js";
import { BX_PAGES, BxView } from "./betview.js";
import { RC_PAGES, RecoveryView } from "./recoveryview.js";
import { MQ_PAGES, MoneyView } from "./moneyview.js";
import { CwScreens } from "./cwscreens.js";
import { cdRoad } from "./chatdoors.js";
import { FB_PAGES, FbView } from "./feedview.js";
import { AG_BUSINESS, AG_PAGES, AgView } from "./agentview.js";
import { RianDemo } from "./riandemo.js";
import type { RoCtx } from "./riandemo.js";
import type { RkRecords } from "./riantaskview.js";
import { RIAN_TASKS } from "./riantasks.generated.js";
import { ivAddDays } from "./invlive.js";
import { RD_PAGES, RdView } from "./readview.js";
import type { LivePay } from "./paylive.js";
import { FW_PAGES, FwView } from "./flowview.js";
import { GR_PAGES, GrView } from "./growview.js";
import { glCountryDefaults, glDecimals } from "./glcore.js";
import { GD_PAGES, GuardView } from "./guardview.js";
import { SCH_PAGES, SchoolView } from "./schoolview.js";
import { lkInvoicerFor } from "./propertylinks.js";
import { PropertyView, PRP_PAGES } from "./propertyview.js";
import { apMajorText } from "./aplive.js";
import { PlaceBook } from "./placebook.js";
import { mwCountry, mwTown } from "./mapworld.js";
import { TC_PAGES, TraceView } from "./traceview.js";
import { BO_PAGES, BookView } from "./bookview.js";
import { DriveView, DV_PAGES } from "./coachview.js";
import { AIR_PAGES, AirView, SEA_PAGES, SeaView } from "./seaairview.js";
import { GW_PAGES, GwView } from "./growthview.js";
import { DEV_PAGES, DpView } from "./devview.js";
import { OW_PAGES, OwView } from "./studioview.js";
import { XD_PAGES, XdView } from "./xcdesk.js";
import { CO_PAGES, CoView } from "./coview.js";
import { FC_PAGES, FcView } from "./forecastview.js";
import { BD_PAGES, BdView } from "./boardview.js";
import { SalesAreaView, SLA_PAGES } from "./salesareaview.js";
import { InvPlacesView, IPL_PAGES } from "./invplaces.js";
import { AskMapView, AAM_PAGES } from "./askmapview.js";
import { CF_PAGES, CfView } from "./cashview.js";
import { TS_PAGES, TsView } from "./trsview.js";
import { tsForecastFrom } from "./trslive.js";
import { PT_PAGES, PtView } from "./partnerview.js";
import type { LiveWorkforce } from "./workforcelive.js";
import { c360, c360Marketing, c360Service, c360Success, c360Usage } from "./c360.js";
import { PA_PAGES, PaView } from "./portalview.js";
import { SA_PAGES, SaView } from "./supplierview.js";
import { FR_PAGES, FrView } from "./fairview.js";
import { TL_PAGES, TillView } from "./tillview.js";
import { CardView, KP_PAGES } from "./cardview.js";
import { SK_PAGES, SkView } from "./supacctview.js";
import type { LivePortfolio } from "./portlive.js";
import { FA_PAGES, FixView } from "./fixview.js";
import { STOCK_PAGES, StockView } from "./stockview.js";
import { OUT_PAGES, OutsideView } from "./outview.js";
import { SOURCE_PAGES, SourceView } from "./sourceview.js";
import { cohorts, evaluate, freshness, goal, publicTable, whatIf } from "./stats.js";

type Tf = (key: string, vars?: Record<string, string | number>) => string;
export interface OfficeCtx {
  t: Tf; money: (minor: number) => string; icon: (id: string) => string; chip: (state: "queued" | "sent" | "accepted" | "confirmed" | "failed") => string;
  /** LynkAssist's and LynkSupport's pictures (brand.identity), for a page whose first part has no chat; the business's name beside its people's */ pictures?: IdentityPictures; business?: () => string;
  /** The host's own act that opens another service, or "" where this device has no such place (spaces). */ openAct?: (service: string) => string;
  nav: NavRegister; role: string; user: string; today: string; taxBp: () => number; online?: () => boolean;
  /** The page's own country code (examples in country fields). */
  country?: () => string;
  /** Draws an address outside LynkOmni: outLinkHtml in the person's own browser, outAddressHtml on a device (EXTERNAL LINKS). */
  out?: (href: string, label: string) => string;
  /** The reader's language, a redraw once a later answer is in, and the host's own question before the camera opens (LynkCheck's scanner, ts/src/scanview.ts). */
  lang?: () => string; /** Every language: its code and its own name; and the words of one, for a paper in the customer's language. */ langs?: () => [string, string][]; wordsIn?: (lang: string) => ((k: string, v?: Record<string, string | number>) => string) | null; redraw?: () => void; gate?: () => AccessGate;
  /** The business's plan (LynkCheck shows how many flows it has); the cloud checks it again. */
  tier?: () => string;
  /** Is the page in the dark theme? (a business's own look picks its dark palette; presentation only) */
  dark?: () => boolean;
  /** ADS UPDATE 79: the host's labelled ad slot for LynkStat Free (ts/src/ads.ts), or "" (no gap); drawn last on the overview. */
  ad?: () => string;
  /** LynkProj's portfolio as a door (acc_projects, crm_projects, iv_projects), drawn read-only by ts/src/portview.ts on the same engine. */
  projects?: (page: string, title: string) => string;
  /** LynkProj's portfolio engine, handed in so customer success opens onboarding projects in it (ts/src/successview.ts). */
  portfolio?: () => LivePortfolio | null;
  /** LynkHR's people, handed in so controlling reads head count by cost centre (ts/src/coview.ts). */
  workforce?: () => LiveWorkforce | null;
  /** What LynkAssist's chat needs from the page (ts/src/riandemo.ts): the reader's language, the ready answers, places to open and a redraw. */
  chat?: Omit<RoCtx, "t" | "icon" | "day" | "picture">;
  /** LynkHR's payroll runs, for LynkAcc's cash forecast. */
  payroll?: () => { runs: readonly { id: string; period: string; state: string; total: { net: number; tax: number; social: number; benefits: number } }[] } | null;
}
const OF_B = BOOKS as unknown as BooksRegister, OF_I = INVOICES as unknown as InvoicesRegister, OF_C = CRM as unknown as CrmRegister, OF_E = ENTERPRISE as unknown as EnterpriseRegister;
/** Minutes between UTC and the business's own time on that day, from its country (glcore.ts); 0 when the country is not known. */
const ofOffset = (country: string, day: string): number => {
  const tz = glCountryDefaults(country)?.time_zone, at = Date.parse(`${day}T12:00:00Z`);
  if (!tz || Number.isNaN(at)) return 0;
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at).map((x) => [x.type, Number(x.value)]));
  return Math.round((Date.UTC(p["year"]!, p["month"]! - 1, p["day"]!, p["hour"]!, p["minute"]!) - at) / 60_000);
};
const ofEsc = (s: string): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---- the sample business (labelled Sample on every page) -------------------------------------------------------------------------
interface Person { id: string; name: string; email?: string; phone?: string; created: string; owner: string; team: string; tags: string[]; consent: boolean }

export class OfficeView {
  people: Person[] = [
    { id: "LOCST-1001", name: "of_sample_customer_1", email: "amina@example.com", created: "2025-03-02", owner: "u-amina", team: "north", tags: ["of_tag_regular"], consent: true },
    { id: "LOCST-1002", name: "of_sample_customer_2", phone: "0788000222", created: "2025-07-19", owner: "u-jean", team: "south", tags: [], consent: false },
    { id: "LOCST-1003", name: "of_sample_customer_3", email: "office@example.org", created: "2026-01-11", owner: "u-amina", team: "north", tags: ["of_tag_organisation"], consent: true },
    { id: "LOCST-1004", name: "of_sample_customer_1", email: "AMINA@example.com ", created: "2026-10-30", owner: "u-jean", team: "south", tags: [], consent: false },
  ];
  query = "";
  record = ""; tab = "details";
  measure = "(sales - cost_of_sales) * 100 / sales"; whatif = { price: "10", cost: "0", staff: "0" };
  /** LynkAcc's working books and screens (ts/src/accview.ts): every LynkAcc figure comes from entries made there. */
  acc: AccView;
  /** LynkCRM's working customer master and screens (ts/src/crmview.ts); a customer's balance comes from LynkAcc's books. */
  crm: CrmView;
  /** One person, my day and the calendar, and what was said and done with a customer (ts/src/crmdayview.ts). */
  crd: CrdView;
  /** Lists a person arranges, kept lists and many at once (ts/src/crmlistview.ts). */
  clv: ClvView;
  slv: SlvView;
  sbv: SbvView;
  /** Writing and calling, buttons of several steps, the signature and business cards (ts/src/crmreachview.ts). */
  crx: CrxView;
  /** Leads, routing, deals and the pipeline board (ts/src/pipeview.ts) on LynkCRM's own records. */
  pipe: PipeView;
  /** Contracts (ts/src/contractview.ts on LynkFiles' engine), shown in LynkFiles, LynkCRM and LynkInv. */
  ct: ContractView;
  /** LynkInv's working invoices (ts/src/invview.ts on ts/src/invlive.ts), linked to LynkAcc's books. */
  inv: InvView;
  /** Order to cash (ts/src/salesview.ts): quotes to credit notes in LynkInv, stock in LynkStock, posting to the same books. */
  sales: SalesView;
  /** LynkAcc's enterprise core (ts/src/glview.ts): company, ledgers, dimensions, group chart, master records, the journal lifecycle and the audit chain. */
  gl: GlView;
  /** Buying and paying suppliers (ts/src/buyview.ts): suppliers, purchasing and supplier payments on LynkAcc's books and LynkStock. */
  buy: BuyView;
  /** One payment run across the companies of a group (ts/src/grouppayview.ts), each company on its own books. */
  gp: GpView;
  /** Manufacturing (ts/src/makingview.ts) on LynkStock's stock and LynkAcc's books. */
  mk: MkView;
  /** Supply plan, import costs, warehouse work, engineering changes and maintenance (ts/src/supplyview.ts) on the same stock, orders and books. */
  sn: SnView;
  /** Group accounts in several currencies (ts/src/groupview.ts), beside LynkAcc's own books. */
  gc: GcView;
  /** Finding, accounts and bank lines to sort out (ts/src/accdayview.ts) on LynkAcc's books. */
  ad: AdView;
  /** How invoices look, goods and services, many invoices at once (ts/src/invdocview.ts) on LynkInv's engine. */
  ivd: IvdView;
  /** One customer, messages and reminders, costs passed on, reports and proposals (ts/src/invcareview.ts) on LynkInv's engine. */
  ivc: IvcView;
  /** Periods side by side, own reports, key figures, one name, the year for each supplier (ts/src/accrepview.ts). */
  ak: AkView;
  /** Cheques, deposits, credit cards and an accountant's businesses (ts/src/accdeskview.ts). */
  cq: CqView; private cqMore: CqClient[] | null = null;
  /** Bank feeds (ts/src/bankfeedview.ts) on LynkAcc's bank accounts. */
  bf: BfView;
  /** Customer data under purpose limits (ts/src/cdpview.ts) on LynkCRM's contacts, LynkGrow's audience and its forms. */
  cd: CdView;
  /** Tax returns (ts/src/taxreturnview.ts): prepared from the books, reviewed, filed through the signed connection. */
  vr: VrView;
  /** The deal room and My deal work (ts/src/dealroomview.ts) on LynkCRM's deals. */
  dr: DrView;
  /** Government e-invoices (ts/src/einvview.ts) on LynkInv's issued documents. */
  ei: EiView;
  /** Bills received by e-invoice or photo (ts/src/billsinview.ts), on LynkAcc's suppliers and bills. */
  bn: BnView;
  /** LynkStock's items, warehouses, transfers, counts and stock value (ts/src/stockview.ts) on the same stock and books. */
  wh: StockView;
  /** Warehouses other companies run for the business (ts/src/outview.ts), on the same stock. */
  outv: OutsideView;
  sc: SourceView;
  /** Staff expenses (ts/src/expview.ts on LynkAcc's expense engine): claims, approvals, company cards, policy, spend and repaying. */
  exp: ExpView;
  /** Sales commission (ts/src/comview.ts on LynkCRM's commission engine): runs, statements, disputes, plans, quotas and credits. */
  com: ComView;
  /** Revenue under contracts (ts/src/revview.ts on LynkAcc's revenue engine): contracts, recognition and the doors. */
  rev: RevView;
  /** Customer success (ts/src/successview.ts on LynkCRM's success engine): health, onboarding, renewals, expansions and the doors. */
  cs: CsView;
  sd: SdView;
  /** The moderated community (ts/src/communityview.ts) on the service desk's knowledge and cases. */
  cu: CuView;
  /** Opening a new company or branch (ts/src/goliveview.ts): moving in, country rules, access, own fields, apps and the restore drill. */
  gv: GvView;
  /** LynkCheck's review desk and every check (ts/src/checkview.ts). */
  kd: KdView;
  /** LynkAcademy's desk and learning (ts/src/academyview.ts). */
  ac: AcView;
  /** LynkRewards: the shop's programme, points at the till and the members (ts/src/rewardsview.ts). */
  rw: RewardsView;
  /** LynkChat's contact centre (ts/src/ccview.ts on LynkChat's engine): the live board, the team inbox, people, queues and service levels. */
  cc: CcView;
  /** LynkGrow's How people find you (ts/src/foundview.ts): totals only. */
  readonly hf: HfView;
  /** LynkEssential's buying for many people (ts/src/essentialbulk.ts). */
  readonly eb: EbView;
  /** LynkBet's office pages (ts/src/betview.ts). */
  readonly bx: BxView; readonly rcv: RecoveryView; readonly mq: MoneyView;
  /** LynkChat's CHAT pages (ts/src/cwview.ts): links and codes, what was agreed, shared chats, safe chats and the look. */
  cw: CwScreens;
  /** LynkSurvey's global feedback programme (ts/src/feedview.ts on LynkSurvey's engine): results by place and language, surveys in many languages and closing the loop. */
  fb: FbView;
  /** LynkAssist's agents (ts/src/agentview.ts on LynkAssist's engine): scoped agents, runs, the evaluation, the kill switch and the log. */
  ag: AgView;
  /** LynkAssist's chat (ts/src/rianview.ts) on its sample. */
  ro: RianDemo | null;
  /** LynkAssist's suggestions, forecasts and unusual figures (ts/src/readview.ts) over the services' own engines, on the same agents. */
  rd: RdView;
  /** LynkFlow's builder (ts/src/flowview.ts on LynkFlow's engine): versions, simulation, approval, runs, dead letters and the log. */
  fw: FwView;
  /** LynkGrow's campaigns (ts/src/growview.ts on LynkGrow's engine): journeys, audience, consent, caps, email studio and results. */
  gr: GrView;
  gw: GwView;
  /** LynkGuard (ts/src/guardview.ts on LynkGuard's engines): what you protect, lending, the second tracker and the evidence pack. */
  gd: GuardView;
  /** LynkSchool (ts/src/schoolview.ts on LynkSchool's engine): the day, learners, the register, marks and report cards. */
  sch: SchoolView;
  /** LynkProperty (ts/src/propertyview.ts on LynkProperty's engines). */
  prp: PropertyView;
  /** LynkTrace (ts/src/traceview.ts on LynkTrace's engines): shipments, delivery times, details to check, carriers and shared views. */
  tc: TraceView;
  /** LynkBooking (ts/src/bookview.ts on LynkBooking's engines): the front desk, calendar, waiting list, prices, passes, reviews and setup. */
  bo: BookView;
  /** LynkMotion's safe driving and driving hours (ts/src/coachview.ts on LynkMotion's engines). */
  dv: DriveView;
  /** LynkPOS: the day at the tills, prices, offers, rules and a till to practise on (ts/src/tillview.ts). */
  tl: TillView;
  /** LynkVCard: the company's cards, budgets, payments, rules, regular payments and the card company's file (ts/src/cardview.ts). */
  kp: CardView;
  /** LynkMotion Sea and Air (section 7B, ts/src/seaairview.ts): voyages, flights and who is nearby. */
  sea: SeaView; air: AirView;
  /** LynkDev (ts/src/devview.ts on its own engine): apps, keys, requests, notices, limits and a business's connected apps. */
  dp: DpView;
  /** Own apps and spaces (ts/src/studioview.ts on ts/src/studiolive.ts). */
  ow: OwView;
  /** LynkExchange for the business (ts/src/xcdesk.ts on its own engine); a payment waits in xd.pending for the host's Confirm it's you card. */
  xd: XdView;
  co: CoView;
  fc: FcView;
  bd: BdView; sla: SalesAreaView; ipl: InvPlacesView; aam: AskMapView;
  cf: CfView;
  ts: TsView;
  pt: PtView;
  /** LynkInv's customer portal (ts/src/portalview.ts on the portal engine over LynkInv's records and its order engine). */
  pa: PaView;
  /** LynkStock's supplier portal (ts/src/supplierview.ts on the supplier portal engine over LynkStock's sourcing engine). */
  sa: SaView; sk: SkView; fr: FrView;
  fa: FixView;
  /** Where the business's places are: put in once, known to LynkCRM, LynkStock, LynkSurvey and LynkTrace alike (MAP). */
  readonly places = new PlaceBook((n) => this.fc.placeOfName(n), mwTown);
  constructor(private c: OfficeCtx) {
    this.acc = new AccView({ t: c.t, money: c.money, icon: c.icon, chip: c.chip, today: c.today, taxBp: c.taxBp, keep: { get: keptValue, set: keepValue }, ...(c.online ? { online: c.online } : {}), ...(c.country ? { country: c.country } : {}) });
    this.gl = new GlView({ rateOn: (from, to, day) => this.xd.X.rates.on(from, to, day), t: c.t, money: c.money, icon: c.icon, today: c.today, books: () => this.acc.books, group: { list: () => this.acc.otherCompanies(), open: (id) => this.acc.companyBooks(id), keep: (id, b) => this.acc.keepCompany(id, b) }, ...(c.country ? { country: c.country } : {}),
      ...(c.online ? { online: c.online } : {}), waiting: () => this.acc.sends.items.filter((i) => i.state === "queued").length,
      go: (page, f) => { if (f["from"]) this.acc.from = f["from"]; if (f["to"]) this.acc.to = f["to"]; this.glJump = page; } });
    this.sales = new SalesView({ t: c.t, money: c.money, icon: c.icon, today: c.today, books: () => this.acc.books, ...(c.country ? { country: c.country } : {}) });
    this.crm = new CrmView({ t: c.t, money: c.money, icon: c.icon, today: c.today, owedBy: (name) => this.acc.books.owedBy(name), sales: (name) => this.sales.sales.statusFor(name), ownFields: (id) => this.gv.ownFields("accounts", id), daily: (r, rs) => this.crd.sections(r, rs), change: (id) => this.crd.accountForm(id), dayNote: () => this.crd.noteHtml() + this.crx.noteHtml(), card: () => this.crx.noteHtml() + this.crx.cardHtml(), ...(c.country ? { country: c.country } : {}),
      facets: (cu) => c360({ marketing: c360Marketing(this.gr.X, (m) => this.gr.stamp(m)), service: c360Service(this.sd.X, () => c.today), success: c360Success(this.cs.X, () => c.today), usage: c360Usage(this.cs.X, () => c.today) }, cu) });
    this.crd = new CrdView({ t: c.t, icon: c.icon, today: () => c.today, crm: () => this.crm.crm, who: () => this.crm.who, people: () => this.crm.people(), staff: () => ACC_PEOPLE.map((p) => [p.id, c.t(p.name)] as [string, string]), langs: () => c.langs?.() ?? [["en", "English"]], locale: () => { const l = c.lang?.() ?? "en"; return l.startsWith("xx") ? "en" : l; }, openAccount: (id) => { this.crm.open = id; }, sample: () => { this.crm.act("of:crm:sample"); this.crm.takeJump(); }, deal: (id, who) => this.pipe.deals.visible(who).some((d) => d.id === id), reach: { person: (id) => this.crx.personHtml(id), press: (r) => this.crx.pressHtml(r), note: () => this.crx.noteHtml() } });
    this.pipe = new PipeView({ t: c.t, icon: c.icon, today: c.today, crm: () => this.crm.crm, currency: () => this.acc.books.gl.entity.currency, room: (d) => this.dr.room(d), written: (d) => { const D = this.crd.D; return { last: D.about([d.id]).reduce((m, e) => (e.day > m ? e.day : m), ""), next: D.open({ recs: [d.id] })[0]?.due ?? "" }; } });
    this.crx = new CrxView({ t: c.t, today: () => c.today, crm: () => this.crm.crm, day: () => this.crd.D, who: () => this.crm.who, people: () => this.crm.people(), name: (id) => { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? c.t(p.name) : id; }, mailbox: (who) => this.dr.X.conn(who, "email")?.state === "live", open: () => this.crm.sampleOn, toMailbox: () => { this.pipe.who = this.crm.who; }, openPerson: (id) => this.crd.show(id) });
    this.clv = new ClvView({ t: c.t, today: () => c.today, crm: () => this.crm.crm, day: () => this.crd.D, deals: () => this.pipe.deals, leads: () => this.pipe.leads, who: () => this.crm.who, people: () => this.crm.people(), staff: () => ACC_PEOPLE.map((p) => [p.id, c.t(p.name)] as [string, string]), currency: () => this.acc.books.gl.entity.currency,
      openAccount: (id) => { this.crm.open = id; }, openPerson: (id) => this.crd.show(id), openDeal: (id) => { this.pipe.who = this.crm.who; this.pipe.act(`of:pl:deal:${id}`); }, sample: () => { this.crm.act("of:crm:sample"); this.crm.takeJump(); },
      inUse: (id) => { const a = this.crm.crm.account(id); return !!a && (this.pipe.deals.deals.some((d) => d.account === id) || this.acc.books.owedBy(a.name) > 0 || ((x) => x.quotes.length + x.orders.length + x.invoices.length > 0)(this.sales.sales.statusFor(a.name))); } });
    this.slv = new SlvView({ t: c.t, today: () => c.today, who: () => this.crm.who, people: () => this.crm.people(), staff: () => ACC_PEOPLE.map((p) => [p.id, c.t(p.name), p.role] as [string, string, string]), locale: () => { const l = c.lang?.() ?? "en"; return l.startsWith("xx") ? "en" : l; } });
    this.sbv = new SbvView(this.slv, { redraw: () => c.redraw?.(), code: () => { const b = new Uint8Array(16); crypto.getRandomValues(b); return [...b].map((x) => x.toString(16).padStart(2, "0")).join(""); } });
    this.dr = new DrView({ t: c.t, icon: c.icon, today: c.today, pipe: () => this.pipe });
    this.ct = new ContractView({ t: c.t, icon: c.icon, today: c.today, chip: c.chip, currency: () => this.acc.books.gl.entity.currency });
    this.inv = new InvView({ t: c.t, icon: c.icon, chip: c.chip, today: c.today, books: () => this.acc.books, worth: (n, from, to) => this.xd.X.rates.worth(n, from, to), codes: () => this.sales.tax, lang: () => c.lang?.() ?? "en", ...(c.wordsIn ? { wordsIn: c.wordsIn } : {}), seen: (no) => this.pa.seen(no), toCustomer: (id) => this.ivc.show(id) });
    const made = (n: number): void => { this.inv.open = ""; this.inv.note = { ok: true, text: c.t("ivd_ok_many", { n }) }; };
    this.ivd = new IvdView({ t: c.t, today: () => c.today, inv: () => this.inv.L, codes: () => this.sales.tax, money: ivMoney, seller: () => this.inv.seller(), who: () => this.inv.who, people: () => this.inv.people(), toList: made, ...(c.wordsIn ? { wordsIn: c.wordsIn } : {}), ...(c.langs ? { langs: c.langs } : {}) });
    this.ivc = new IvcView({ t: c.t, today: () => c.today, inv: () => this.inv.L, books: () => this.acc.books, sales: () => this.sales.sales, money: ivMoney, seller: () => this.inv.seller(), who: () => this.inv.who, people: () => this.inv.people(), langs: () => c.langs?.() ?? [["en", "English"]], ...(c.wordsIn ? { wordsIn: c.wordsIn } : {}), acct: (x) => this.acc.acctName(x), openInvoice: (id) => { this.inv.open = id; }, toList: made });
    this.sales.sales.numbers = this.inv.L;                                   // one numbering for every invoice, whichever way it is made
    this.sales.sales.ledger = this.inv.L;
    this.buy = new BuyView({ t: c.t, money: c.money, icon: c.icon, chip: c.chip, today: c.today, books: () => this.acc.books, stock: () => this.sales.stock, company: () => this.acc.cur });                                    // and one list: an order's invoice is chased, planned and paid in LynkInv
    this.gp = new GpView({ t: c.t, icon: c.icon, chip: c.chip, today: c.today, now: () => this.acc.cur, companies: () => this.acc.groupCompanies(), books: (id) => this.acc.companyBooks(id), keep: (id, b) => this.acc.keepCompany(id, b), engine: (id, b) => this.buy.engineOf(id, b) });
    this.mk = new MkView({ t: c.t, money: c.money, icon: c.icon, today: c.today, books: () => this.acc.books, stock: () => this.sales.stock });
    this.sn = new SnView({ t: c.t, money: c.money, icon: c.icon, today: c.today, books: () => this.acc.books, stock: () => this.sales.stock, sales: () => this.sales.sales, proc: () => this.buy.proc, making: () => this.mk.X, fixed: () => this.fa.X });
    this.gc = new GcView({ t: c.t, icon: c.icon, today: c.today, books: () => this.acc.books }, this.acc.books.chart());
    this.vr = new VrView({ t: c.t, icon: c.icon, today: c.today, books: () => this.acc.books, tax: () => this.sales.tax, invoices: () => this.sales.sales.invoices, ...(c.country ? { country: c.country } : {}) });
    const books: AdCtx = { t: c.t, icon: c.icon, money: c.money, decimals: () => this.acc.decimals(), today: () => c.today, books: () => this.acc.books, acct: (x) => this.acc.acctName(x), kind: (x) => this.acc.kindWord(x), who: () => this.acc.who, setWho: (id) => { this.acc.input("of:acc:who", id); }, copy: (id) => this.acc.copyEntry(id), saved: () => this.acc.persist() };
    this.ad = new AdView(books);
    this.ak = new AkView({ ...books, seek: (o) => this.ad.seek(o), taxNo: (x) => this.acc.ap()?.sups.suppliers.find((y) => y.name === x)?.tax_id || null });
    this.cq = new CqView({ ...books, handle: () => "yaa.books", lang: () => c.lang?.() ?? "en", dir: () => (typeof document !== "undefined" && document.querySelector("#screen [dir=rtl], #screen[dir=rtl], html[dir=rtl]") ? "rtl" : "ltr"), plus: (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10), clients: () => [{ id: "here", name: this.acc.books.gl.entity.name || c.t("cq_this_business"), books: this.acc.books }, ...(this.cqMore ??= cqSamples(ACC_PEOPLE, this.acc.taxNow(), c.t))] });
    this.bf = new BfView({ t: c.t, icon: c.icon, today: c.today, books: () => this.acc.books, ...(c.country ? { country: c.country } : {}) });
    this.ei = new EiView({ t: c.t, icon: c.icon, chip: c.chip, today: c.today, inv: () => this.inv.L, sampleInvoices: () => this.inv.loadSample(), ...(c.country ? { country: c.country } : {}) });
    this.bn = new BnView({ t: c.t, icon: c.icon, today: c.today, books: () => this.acc.books, ap: () => this.buy.ap, sups: () => this.buy.sups, sampleBuying: () => { this.buy.act("of:bu:sample"); }, supplierBills: () => this.sa.A.receive() });
    this.acc.otherFiles = (key, name, bytes) => (key.startsWith("of:slv:") ? this.slv.fileIn(key, bytes, name) : key.startsWith("of:crx:") ? this.crx.fileIn(key, bytes, name) : key.startsWith("of:crd:") ? this.crd.fileIn(key, bytes, name) : key.startsWith("of:ivc:") ? this.ivc.fileIn(key, bytes) : key.startsWith("of:ivd:") ? this.ivd.fileIn(key, bytes) : key.startsWith("of:iv:") ? this.inv.fileIn(key, bytes, name) : key.startsWith("of:sa:") ? this.sa.fileIn(key, bytes, name) : this.bn.fileIn(key, bytes, name) || this.gv.fileIn(key, bytes, name) || this.rd.fileIn(key, bytes, name) || this.bo.fileIn(key, bytes) || this.prp.fileIn(key, bytes, name));
    mwCountry(() => c.country?.() ?? "");
    this.outv = new OutsideView({ t: c.t, money: c.money, icon: c.icon, today: c.today, currency: () => this.acc.books.gl.entity.currency, books: () => this.acc.books, stock: () => this.sales.stock });
    this.wh = new StockView({ places: this.places, t: c.t, money: c.money, icon: c.icon, today: c.today, books: () => this.acc.books, stock: () => this.sales.stock });
    this.sc = new SourceView({ t: c.t, money: c.money, icon: c.icon, today: c.today, sups: () => this.buy.sups });   // sourcing joins the supplier list
    this.exp = new ExpView({ t: c.t, money: c.money, icon: c.icon, chip: c.chip, today: c.today, books: () => this.acc.books });
    this.com = new ComView({ t: c.t, money: c.money, icon: c.icon, chip: c.chip, today: c.today, books: () => this.acc.books });
    this.rev = new RevView({ t: c.t, money: c.money, icon: c.icon, chip: c.chip, today: c.today, books: () => this.acc.books, inv: () => this.inv.L });
    this.cs = new CsView({ t: c.t, money: c.money, icon: c.icon, chip: c.chip, today: c.today, books: () => this.acc.books, revenue: () => this.rev.X, inv: () => this.inv.L, ...(c.portfolio ? { portfolio: c.portfolio } : {}) });
    this.sd = new SdView({ places: this.places, t: c.t, icon: c.icon, today: c.today });
    this.gv = new GvView({ t: c.t, icon: c.icon, today: c.today, own: () => ({ books: this.acc.books, crm: this.crm.crm, leads: this.pipe.leads, deals: this.pipe.deals, stock: this.sales.stock, service: this.sd.X }), ...(c.country ? { country: c.country } : {}) });
    this.cu = new CuView({ t: c.t, icon: c.icon, today: c.today, service: () => this.sd.X });
    if (c.pictures) setChatPictures(c.pictures); this.kd = new KdView({ t: c.t, icon: c.icon, now: () => Math.floor(Date.now() / 1000), day: (s) => new Date(s * 1000).toISOString().slice(0, 10), online: () => c.online?.() ?? true, lang: () => c.lang?.() ?? "en", redraw: () => c.redraw?.(), ...(c.gate ? { gate: c.gate } : {}), ...(c.country ? { country: c.country } : {}), ...(c.tier ? { tier: c.tier } : {}) });
    this.cc = new CcView({ t: c.t, icon: c.icon, today: c.today, chip: c.chip, lang: () => { const l = c.lang?.() ?? "en"; return l.startsWith("xx") ? "en" : l; }, online: () => c.online?.() ?? true, ...(c.business ? { business: c.business } : {}) });
    this.cw = new CwScreens({ person: (id) => this.cc.who2(id), sell: () => ({ road: cdRoad(this.pipe.leads, this.sales.sales), items: this.sales.sales.prices.map((p) => ({ sku: p.sku, what: this.sales.stock.item(p.sku)?.name ?? p.sku, price: p.price })), country: this.acc.books.gl.entity.jurisdiction || c.country?.() || "", by: this.sales.who }), assistant: () => ({ A: this.cc.assistant.A, who: this.cc.who }), currency: () => this.acc.books.gl.entity.currency, t: c.t, icon: c.icon, money: c.money, today: c.today, lang: () => { const l = c.lang?.() ?? "en"; return l.startsWith("xx") ? "en" : l; }, inbox: () => this.cc.X, now: () => this.cc.now, business: () => c.business?.() || "Kivu Fresh Market" });
    this.ac = new AcView({ t: c.t, icon: c.icon, today: c.today, lang: () => c.lang?.() ?? "en", online: () => c.online?.() ?? true, money: c.money, currency: () => this.acc.books.gl.entity.currency, ...(c.tier ? { tier: c.tier } : {}) });
    this.rw = new RewardsView({ t: c.t, icon: c.icon, today: c.today, lang: () => (c.lang?.() ?? "en").replace(/^xx.*/, "en"), money: (n, cur) => ivMoney(n, cur), currency: () => this.acc.books.gl.entity.currency, ...(c.tier ? { tier: c.tier } : {}) });
    this.fb = new FbView({ places: this.places, t: c.t, icon: c.icon, today: c.today });
    this.ag = new AgView({ t: c.t, icon: c.icon, today: c.today }); this.ro = c.chat ? new RianDemo({ t: c.t, icon: c.icon, day: c.today, picture: (place) => chatPictureHtml(CHAT, "assistant", place), records: () => this.chatRecords(), ...c.chat }) : null;
    this.rd = new RdView({ t: c.t, icon: c.icon, today: c.today, agents: () => this.ag.X, books: () => this.acc.books, billsIn: () => this.bn.X, inv: () => this.inv.L, contracts: () => this.ct.k, deals: () => this.pipe.deals, stock: () => this.sales.stock, ...(c.payroll ? { pay: () => { const p = c.payroll?.(); return p && "sheets" in p ? (p as unknown as LivePay) : null; } } : {}), ...(c.portfolio ? { projects: c.portfolio } : {}) });
    this.fw = new FwView({ t: c.t, icon: c.icon, today: c.today, money: c.money });
    this.hf = new HfView({ t: c.t, icon: c.icon, today: c.today, lang: () => (c.lang?.() ?? "en").replace(/^xx.*/, "en"), ...(c.tier ? { tier: c.tier } : {}) });
    this.mq = new MoneyView({ t: c.t, icon: c.icon, today: c.today, lang: () => (c.lang?.() ?? "en").replace(/^xx.*/, "en"), money: (n) => ivMoney(n, this.acc.books.gl.entity.currency), currency: () => this.acc.books.gl.entity.currency, decimals: () => glDecimals(this.acc.books.gl.entity.currency) ?? 2 });
    this.rcv = new RecoveryView({ t: c.t, icon: c.icon, today: c.today, lang: () => (c.lang?.() ?? "en").replace(/^xx.*/, "en"), money: (n) => ivMoney(n, this.acc.books.gl.entity.currency), currency: () => this.acc.books.gl.entity.currency, unit: () => 10 ** (glDecimals(this.acc.books.gl.entity.currency) ?? 2) * ((glDecimals(this.acc.books.gl.entity.currency) ?? 2) ? 1 : 100) });
    this.bx = new BxView({ t: c.t, icon: c.icon, today: c.today, lang: () => (c.lang?.() ?? "en").replace(/^xx.*/, "en"), decimals: () => glDecimals(this.acc.books.gl.entity.currency) ?? 2, money: (n) => ivMoney(n, this.acc.books.gl.entity.currency), role: () => "owner" });
    this.eb = new EbView({ t: c.t, icon: c.icon, today: c.today, lang: () => (c.lang?.() ?? "en").replace(/^xx.*/, "en"), currency: () => this.acc.books.gl.entity.currency, decimals: () => glDecimals(this.acc.books.gl.entity.currency) ?? 2, money: (n) => ivMoney(n, this.acc.books.gl.entity.currency), me: () => ({ id: "me", role: "owner" }) });
    this.gr = new GrView({ t: c.t, icon: c.icon, today: c.today, money: c.money });
    this.sch = new SchoolView({ places: this.places, invoicer: () => lkInvoicerFor(this.inv.L), t: c.t, icon: c.icon, today: c.today, share: (bp) => `${(bp / 100).toFixed(2).replace(/\.?0+$/, "")}%`, money: c.money, minor: (x) => flMinor(x, apMajorText(0, this.acc.books.gl.entity.currency).split(".")[1]?.length ?? 0), currency: () => this.acc.books.gl.entity.currency, offset: () => ofOffset(c.country?.() ?? "", c.today) });
    this.prp = new PropertyView({ invoicer: () => lkInvoicerFor(this.inv.L), t: c.t, icon: c.icon, today: c.today, share: (bp) => `${(bp / 100).toFixed(2).replace(/\.?0+$/, "")}%`, money: (n, cur) => (cur === this.acc.books.gl.entity.currency ? c.money(n) : `${apMajorText(n, cur)} ${cur}`), minor: (x, cur) => flMinor(x, apMajorText(0, cur).split(".")[1]?.length ?? 0), currency: () => this.acc.books.gl.entity.currency, country: () => c.country?.() ?? "", time: (t) => new Date((t + ofOffset(c.country?.() ?? "", c.today)) * 1000).toISOString().slice(0, 16).replace("T", " "), offset: () => ofOffset(c.country?.() ?? "", c.today) });
    this.gd = new GuardView({ t: c.t, icon: c.icon, today: c.today, offset: () => ofOffset(c.country?.() ?? "", c.today), health: (name) => { const M = this.dv.motion, q = M.units.filter((u) => u.name.trim().toLowerCase() === name.trim().toLowerCase()), h = q.length === 1 ? M.statusFor(q[0]!.id) : null; return h ? { service: h.service, unsafe: h.unsafe } : null; } });
    this.kp = new CardView({ t: c.t, icon: c.icon, today: c.today, money: (n, cur) => ivMoney(n, cur), currency: () => this.acc.books.gl.entity.currency });
    this.tl = new TillView({ t: c.t, icon: c.icon, today: c.today, lang: () => (c.lang?.() ?? "en").replace(/^xx.*/, "en"), money: (n, cur) => ivMoney(n, cur), currency: () => this.acc.books.gl.entity.currency });
    this.sea = new SeaView({ t: c.t, icon: c.icon, today: c.today, offset: () => ofOffset(c.country?.() ?? "", c.today) }); this.air = new AirView({ t: c.t, icon: c.icon, today: c.today, offset: () => ofOffset(c.country?.() ?? "", c.today) });
    this.dv = new DriveView({ t: c.t, icon: c.icon, today: c.today, offset: () => ofOffset(c.country?.() ?? "", c.today), books: () => this.acc.books, money: (n, cur) => (cur === this.acc.books.gl.entity.currency ? c.money(n) : `${apMajorText(n, cur)} ${cur}`), minor: (x, cur) => flMinor(x, apMajorText(0, cur).split(".")[1]?.length ?? 0) });
    this.tc = new TraceView({ places: this.places, t: c.t, out: (h, l) => c.out?.(h, l) ?? "", icon: c.icon, today: c.today, offset: () => ofOffset(c.country?.() ?? "", c.today), currency: () => this.acc.books.gl.entity.currency, money: (n, cur) => (cur === this.acc.books.gl.entity.currency ? c.money(n) : `${apMajorText(n, cur)} ${cur}`), minor: (x, cur) => Number(x) * 10 ** (apMajorText(0, cur).split(".")[1]?.length ?? 0) });
    this.bo = new BookView({ ...(c.online ? { online: c.online } : {}), locale: () => { const l = c.lang?.() ?? "en"; return l === "xx-rtl" ? "ar" : l; }, t: c.t, icon: c.icon, today: c.today, zone: () => glCountryDefaults(c.country?.() ?? "")?.time_zone ?? this.acc.books.gl.entity.time_zone, currency: () => this.acc.books.gl.entity.currency, money: (n, cur) => (cur === this.acc.books.gl.entity.currency ? c.money(n) : `${apMajorText(n, cur)} ${cur}`), minor: (x, cur) => flMinor(x, apMajorText(0, cur).split(".")[1]?.length ?? 0), unit: (cur) => 10 ** (apMajorText(0, cur).split(".")[1]?.length ?? 0) });
    this.gw = new GwView({ t: c.t, icon: c.icon, today: c.today, grow: () => this.gr.X });
    this.cd = new CdView({ t: c.t, icon: c.icon, today: c.today, crm: () => this.crm.crm, crmSample: () => { this.crm.act("of:crm:sample"); this.crm.takeJump(); }, grow: () => this.gr.X, forms: () => this.gw.X,
      mustKeep: (id) => ((this.crm.crm.contact(id)?.accounts ?? []).some((a) => this.sales.sales.statusFor(this.crm.crm.account(a.account)?.name ?? "").invoices.length) ? ["invoices"] : []) });
    this.ow = new OwView({ t: c.t, icon: c.icon, today: c.today, money: c.money ?? ((n) => String(n)), currency: () => this.acc.books.gl.entity.currency, ...(c.openAct ? { openAct: c.openAct } : {}), ...(c.online ? { online: c.online } : {}) });
    this.dp = new DpView({ t: c.t, icon: c.icon, today: c.today, money: c.money, currency: () => this.acc.books.gl.entity.currency });
    this.xd = new XdView({ t: c.t, icon: c.icon, today: c.today, currency: () => this.acc.books.gl.entity.currency, ...(c.online ? { online: c.online } : {}) });
    this.co = new CoView({ t: c.t, money: c.money, icon: c.icon, chip: c.chip, today: c.today, books: () => this.acc.books, procure: () => this.buy.proc, ...(c.workforce ? { workforce: c.workforce } : {}) });
    this.fc = new FcView({ t: c.t, money: c.money, icon: c.icon, chip: c.chip, today: c.today, crm: () => this.crm.crm, deals: () => this.pipe.deals, base: () => this.acc.books.gl.entity.currency, ...(c.country ? { country: c.country } : {}), commission: () => this.com.X, partners: () => this.pt.X, ...(c.workforce ? { workforce: c.workforce } : {}) });
    this.ipl = new InvPlacesView({ t: c.t, places: this.places, inv: () => this.inv.L, lang: () => (c.lang?.() ?? "en").replace(/^xx.*/, "en"), icon: c.icon, sample: () => this.inv.loadSample(), sampleOn: () => this.inv.sampleOn });
    this.aam = new AskMapView({ t: c.t, icon: c.icon, today: () => c.today, lang: () => (c.lang?.() ?? "en").replace(/^xx.*/, "en"), places: this.places, known: () => [...this.places.all(), ...this.fc.placed()].filter((x, i, l) => l.findIndex((y) => y.name === x.name) === i), stopped: () => this.ag.X.killed.has(AG_BUSINESS) });
    this.sla = new SalesAreaView({ t: c.t, money: c.money, icon: c.icon, places: this.places, currency: () => this.acc.books.gl.entity.currency, inv: () => this.inv.L });
    this.bd = new BdView({ t: c.t, money: c.money, icon: c.icon, chip: c.chip, today: c.today, books: () => this.acc.books, deals: () => this.pipe.deals, service: () => this.sd.X, success: () => this.cs.X, ...(c.workforce ? { workforce: c.workforce } : {}) });
    this.ts = new TsView({ t: c.t, money: c.money, icon: c.icon, chip: c.chip, today: c.today, books: () => this.acc.books });
    this.cf = new CfView({ t: c.t, money: c.money, icon: c.icon, chip: c.chip, today: c.today, books: () => this.acc.books, treasury: () => (this.ts.X.borrowings.length || this.ts.X.forwards.length || this.ts.X.investments.length || this.ts.X.exposures.length ? tsForecastFrom(this.ts.X) : null), ...(c.payroll ? { payroll: c.payroll } : {}) });
    this.pt = new PtView({ t: c.t, money: c.money, icon: c.icon, chip: c.chip, today: c.today, crm: () => this.crm.crm, deals: () => this.pipe.deals, books: () => this.acc.books });
    this.sa = new SaView({ t: c.t, money: c.money, icon: c.icon, today: c.today, src: () => this.sc.engine, sampleSourcing: () => { this.sc.act("of:sc:sample"); }, fair: () => this.fr });
    this.fr = new FrView({ t: c.t, icon: c.icon, today: c.today, src: () => this.sc.engine, sample: () => this.sa.sample(), sampleOn: () => this.sa.sampleOn });   // the questions about people and planet
    this.sk = new SkView({ t: c.t, money: c.money, icon: c.icon, today: c.today, src: () => this.sc.engine, acct: () => this.sa.A, now: () => this.sa.now(), sample: () => this.sa.sample(), sampleOn: () => this.sa.sampleOn, later: (n) => { this.sa.shift += n; } });
    this.pa = new PaView({ t: c.t, money: c.money, icon: c.icon, today: c.today, dark: () => c.dark?.() ?? false, lang: () => c.lang?.() ?? "en", rtl: () => typeof document !== "undefined" && getComputedStyle(document.documentElement).direction === "rtl", inv: () => this.inv.L, sales: () => this.sales.sales });
    this.fa = new FixView({ t: c.t, money: c.money, icon: c.icon, chip: c.chip, today: c.today, books: () => this.acc.books });
    this.acc.ap = () => (this.buy.sups.suppliers.length ? this.buy.ap : null);   // the supplier list switches on the supplier checks and payment runs
  }
  /** A page the office asks the host to open next (read once). */
  /** A page a LynkAcc dashboard figure or saved view asks to open. */
  private glJump: string | null = null;
  /** What LynkAssist's one-tap tasks read from this page's own records, once the business has any: invoices past their day (LynkInv), sales and costs by day (LynkAcc), stock
   *  with what each weekday sold (LynkStock), and prices beside what the stock cost. The rest stays a sample, and the page says so. */
  private chatRecords(): RkRecords {
    const L = this.inv.L, S = this.sales.stock, today = this.c.today, out: RkRecords = {};
    if (L.invoices.some((i) => i.issued)) out.invoices = L.queue(today).map((q) => ({ id: q.no, customer: L.customers.find((c) => c.id === q.customer)?.name ?? "", due: ivAddDays(today, -q.days), left: q.open, currency: q.currency, held: q.disputed ? "dispute" as const : null }));
    const B = this.acc.books;
    if (B.entries.length) {
      const chart = B.chart(), parent = new Map(B.own.map((o) => [o.code, o.parent])), sales = new Map<string, number>(), costs = new Map<string, number>(), sold = new Set<string>(RIAN_TASKS.week_summary.sales_accounts), from = ivAddDays(today, -14), cur = B.gl.entity.currency;
      for (const e of B.entries) if (e.date >= from && e.date < today && e.kind !== "adj_year_end" && B.inLedger(e)) for (const [code, debit, credit] of e.lines) {
        if (sold.has(parent.get(code) ?? code)) sales.set(e.date, (sales.get(e.date) ?? 0) + credit - debit); else if (chart[code]?.type === "expense") costs.set(e.date, (costs.get(e.date) ?? 0) + debit - credit);
      }
      const rows = (m: Map<string, number>): { day: string; amount: number; currency: string }[] => [...m].map(([day, amount]) => ({ day, amount, currency: cur })); out.sales = rows(sales); out.costs = rows(costs);
    }
    if (S.items.length) {
      const there = new Map<string, { qty: number; value: number }>(); for (const l of S.stockList()) { const h = there.get(l.sku) ?? { qty: 0, value: 0 }; there.set(l.sku, { qty: h.qty + l.onHand, value: h.value + l.value }); }
      out.items = S.items.map((i) => ({ id: i.sku, name: i.name, on_hand: there.get(i.sku)?.qty ?? 0 }));
      out.sold = S.moves.filter((m) => m.kind === "sale" || m.kind === "deliver").map((m) => ({ item: m.sku, day: m.day, quantity: Math.abs(m.qty) }));
      const prices = this.sales.sales.prices.filter((p) => p.price > 0), cur = this.acc.books.gl.entity.currency;
      if (prices.length) out.prices = prices.map((p) => { const h = there.get(p.sku); return { id: p.sku, name: S.items.find((i) => i.sku === p.sku)?.name ?? p.sku, currency: cur, price: p.price, cost: h && h.qty > 0 && h.value >= 0 ? Number((2000n * BigInt(h.value) + BigInt(h.qty)) / (2n * BigInt(h.qty))) : null }; });
    }
    return out;
  }
  takeJump(): string | null { const w = this.ow.jump; this.ow.jump = ""; if (w) return w; const g = this.glJump; this.glJump = null; const d = this.dp.jump; this.dp.jump = ""; return g ?? this.crx.takeJump() ?? this.clv.takeJump() ?? this.slv.takeJump() ?? this.sbv.takeJump() ?? this.crd.takeJump() ?? this.ivd.takeJump() ?? this.ivc.takeJump() ?? this.ad.takeJump() ?? this.ak.takeJump() ?? this.cq.takeJump() ?? this.tl.takeJump() ?? this.kp.takeJump() ?? this.xd.takeJump() ?? (d || null) ?? this.acc.takeJump() ?? this.crm.takeJump() ?? this.pipe.takeJump() ?? this.dr.takeJump() ?? this.inv.takeJump() ?? this.sales.takeJump() ?? this.buy.takeJump() ?? this.sk.takeJump() ?? this.sn.takeJump() ?? this.cu.takeJump() ?? this.gv.takeJump() ?? this.vr.takeJump() ?? this.gp.takeJump() ?? this.mk.takeJump() ?? this.gc.takeJump() ?? this.bf.takeJump() ?? this.cd.takeJump() ?? this.ei.takeJump() ?? this.bn.takeJump() ?? this.wh.takeJump() ?? this.sc.takeJump() ?? this.exp.takeJump() ?? this.com.takeJump() ?? this.rev.takeJump() ?? this.cs.takeJump() ?? this.sd.takeJump() ?? this.fa.takeJump() ?? this.co.takeJump() ?? this.fc.takeJump() ?? this.pt.takeJump() ?? this.bd.takeJump() ?? this.cf.takeJump() ?? this.ts.takeJump(); }

  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private sample(): string { return `<p class="of-sample">${this.c.icon("ui-info")}<span>${ofEsc(this.t("of_sample_note"))}</span></p>`; }
  private empty(word: string, next: string, act: string): string { return `<div class="of-empty"><p>${ofEsc(this.t(word))}</p><button class="secondary" data-act="${ofEsc(act)}">${ofEsc(this.t(next))}</button></div>`; }
  pages(s: OfficeService): readonly { id: string; slot: string }[] { return OFFICE_PAGES[s]; }
  title(page: string): string { return this.t(`of_page_${page}`); }
  /** The line under the address bar: the office services work fully in any signed-in browser. */
  browserNote(): string { return `<p class="note" role="note">${this.c.icon("ui-info")} ${ofEsc(this.t("of_works_in_browser"))}</p>`; }

  /** The shared outputs row (print, PDF, Word, Excel, CSV) under a page's result tables, for the pages whose own view has none yet;
   *  the file is built from the same figures on screen (outputs.ts screenDoc). */
  private outRow(page: string, html: string): string { return withOutputs(html, (k) => this.t(k), ofEsc, `of:out:${page}`); }
  draw(s: OfficeService, page: string): string {
    if (page === "acc_claims" && this.exp.X.policies.length) return this.exp.draw("exp_claims");   // once a business sets its expense policy, claims go through the expense engine
    if ((EXP_PAGES as readonly string[]).includes(page)) return this.exp.draw(page);
    if ((COM_PAGES as readonly string[]).includes(page)) return this.com.draw(page);
    if (page === "acc_projects" || page === "crm_projects" || page === "iv_projects") return this.c.projects ? this.c.projects(page, this.t(`of_page_${page}`)) : `<h1>${ofEsc(this.t(`of_page_${page}`))}</h1><div class="of-empty"><p class="note">${this.c.icon("ui-info")} ${ofEsc(this.t("of_projects_in_proj"))}</p></div>`;
    if ((RV_PAGES as readonly string[]).includes(page)) return this.rev.draw(page);
    if ((CS_PAGES as readonly string[]).includes(page)) return this.cs.draw(page);
    if ((SD_PAGES as readonly string[]).includes(page)) return this.sd.draw(page);
    if ((GV_PAGES as readonly string[]).includes(page)) { this.gv.page = page; return this.outRow(page, this.gv.draw(page)); }
    if ((RW_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.rw.draw(page));
    if ((AC_PAGES as readonly string[]).includes(page)) return page === "ac_learn" ? this.ac.draw(page) : this.outRow(page, this.ac.draw(page));
    if ((KD_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.kd.draw(page));
    if ((CU_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.cu.draw(page));
    if ((HF_PAGES as readonly string[]).includes(page)) return this.hf.draw(page);
    if ((EB_PAGES as readonly string[]).includes(page)) return this.eb.draw();
    if ((BX_PAGES as readonly string[]).includes(page)) return this.bx.draw(page);
    if ((MQ_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.mq.draw(page));
    if ((RC_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.rcv.draw());
    if ((CW_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.cw.draw(page));
    if ((CC_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.cc.draw(page));
    if ((FB_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.fb.draw(page));
    if ((RD_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.rd.draw(page));
    if (page === "ag_chat") return `<h1>${ofEsc(this.title(page))}</h1>${this.ro ? this.ro.html() : ""}`;
    if ((AG_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.ag.draw(page));
    if ((FW_PAGES as readonly string[]).includes(page)) return this.fw.draw(page);
    if ((GR_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.gr.draw(page));
    if ((SEA_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.sea.draw(page));
    if ((KP_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.kp.draw(page));
    if ((TL_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.tl.draw(page));
    if ((AIR_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.air.draw(page));
    if ((DV_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.dv.draw(page));
    if ((TC_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.tc.draw(page));
    if ((PRP_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.prp.draw(page));
    if ((SCH_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.sch.draw(page));
    if ((BO_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.bo.draw(page));
    if ((GD_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.gd.draw(page));
    if ((GW_PAGES as readonly string[]).includes(page)) return this.gw.draw(page);
    if ((OW_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.ow.draw(page));
    if ((DEV_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.dp.draw(page));
    if ((XD_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.xd.draw(page));
    if ((CO_PAGES as readonly string[]).includes(page)) return this.co.draw(page);
    if ((FC_PAGES as readonly string[]).includes(page)) return this.fc.draw(page);
    if ((IPL_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.ipl.draw());
    if ((AAM_PAGES as readonly string[]).includes(page)) return this.aam.draw();
    if ((SLA_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.sla.draw());
    if ((BD_PAGES as readonly string[]).includes(page)) return this.bd.draw(page);
    if ((CF_PAGES as readonly string[]).includes(page)) return this.cf.draw(page);
    if ((TS_PAGES as readonly string[]).includes(page)) return this.ts.draw(page);
    if ((PT_PAGES as readonly string[]).includes(page)) return this.pt.draw(page);
    if ((PA_PAGES as readonly string[]).includes(page)) return this.pa.draw(page);
    if ((SA_PAGES as readonly string[]).includes(page)) return this.sa.draw(page);
    if ((FR_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.fr.draw());
    if ((SK_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.sk.draw(page));
    if ((FA_PAGES as readonly string[]).includes(page)) return this.fa.draw(page);
    if ((ACC_PAGES as readonly string[]).includes(page)) return this.acc.draw(page);
    if ((CRM_PAGES as readonly string[]).includes(page)) return this.crm.draw(page);
    if ((CRD_PAGES as readonly string[]).includes(page)) return this.crd.draw(page);
    if ((CRX_PAGES as readonly string[]).includes(page)) return this.crx.draw(page);
    if ((CLV_PAGES as readonly string[]).includes(page)) return this.clv.draw(page);
    if ((SLV_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.slv.draw(page));
    if ((SBV_PAGES as readonly string[]).includes(page)) { const h = this.sbv.draw(page); return h.includes("sb-show") ? h : this.outRow(page, h); }
    if ((PIPE_PAGES as readonly string[]).includes(page)) return this.pipe.draw(page);
    if ((CONTRACT_PAGES as readonly string[]).includes(page)) return this.ct.draw(page);
    if ((EI_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.ei.draw(page));
    if ((INV_PAGES as readonly string[]).includes(page)) return this.inv.draw(page);
    if ((IVD_PAGES as readonly string[]).includes(page)) return page === "inv_items" ? this.outRow(page, this.ivd.draw(page)) : this.ivd.draw(page);
    if ((IVC_PAGES as readonly string[]).includes(page)) return ["inv_customer", "inv_costs", "inv_sales"].includes(page) ? this.outRow(page, this.ivc.draw(page)) : this.ivc.draw(page);
    if ((SALES_PAGES as readonly string[]).includes(page)) return this.sales.draw(page);
    if ((GL_PAGES as readonly string[]).includes(page)) return this.gl.draw(page);
    if ((BUY_PAGES as readonly string[]).includes(page)) return this.buy.draw(page);
    if (page === "ap_group_runs") return this.outRow(page, this.gp.draw());
    if ((MK_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.mk.draw(page));
    if ((SN_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.sn.draw(page));
    if ((GC_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.gc.draw(page));
    if ((DR_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.dr.draw(page));
    if ((CQ_PAGES as readonly string[]).includes(page)) return page === "acc_clients" ? this.outRow(page, this.cq.draw(page)) : this.cq.draw(page);
    if ((AK_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.ak.draw(page));
    if ((AD_PAGES as readonly string[]).includes(page)) return page === "acc_find" ? this.outRow(page, this.ad.draw(page)) : this.ad.draw(page);
    if ((BF_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.bf.draw(page));
    if ((CD_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.cd.draw(page));
    if ((VR_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.vr.draw(page));
    if ((BN_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.bn.draw(page));
    if ((OUT_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.outv.draw());
    if ((STOCK_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.wh.draw(page));
    if ((SOURCE_PAGES as readonly string[]).includes(page)) return this.outRow(page, this.sc.draw(page));
    switch (page) {
      case "acc_tax": return this.accTax();
      case "acc_currency": return this.accCurrency();
      case "acc_stock": return this.accStock();
      case "acc_groups": return this.accGroups();
      case "acc_entity": return this.accEntity();
      case "ent_flows": return this.entFlows();
      case "ent_roles": return this.entRoles();
      case "ent_entities": return this.entEntities();
      case "ent_movein": return this.entMoveIn();
      case "inv_documents": return this.invDocuments();
      case "inv_ways": return this.invWays();
      case "crm_cases": return this.crmCases();
      case "crm_fields": return this.crmFields();
      case "crm_teams": return this.crmTeams();
      case "stat_overview": return this.statOverview();
      case "stat_measures": return this.statMeasures();
      case "stat_whatif": return this.statWhatIf();
      case "stat_cohorts": return this.statCohorts();
      case "stat_public": return this.statPublic();
      default: return "";
    }
  }


  // ---- OFFICE UPDATE 66.2 to 66.6 in full (section 4 row 66.10): every page from the real rules, sample data labelled Sample ----
  entityKind = "business";
  private head(page: string): string { return `<h1>${ofEsc(this.title(page))}</h1>${this.sample()}`; }
  private rows(cells: readonly (readonly string[])[], head?: readonly string[]): string {
    const word = (h: string): string => { const [k = "", n] = h.split(":"); return n === undefined ? this.t(k) : this.t(k, { n: Number(n) }); };
    // with a header row each cell also carries its column's name, so a narrow screen can show every row as a small card (office.css)
    return `<table class="of-table${head ? " of-stack" : ""}">${head ? `<thead><tr>${head.map((h) => `<th>${ofEsc(word(h))}</th>`).join("")}</tr></thead>` : ""}<tbody>${cells.map((r) => `<tr>${r.map((c, i) => `<td${i > 0 && /^[-\d]/.test(c) ? ' class="of-num"' : ""}${head?.[i] ? ` data-label="${ofEsc(word(head[i]!))}"` : ""}>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  }
  private m(n: number): string { return ofEsc(this.c.money(n)); }
  private accTax(): string {
    const bp = this.c.taxBp();
    const line = taxLine(100000, [{ kind: "sales", rate_bp: bp }, { kind: "withholding", rate_bp: 300 }]);
    const rows = line.taxes.map((x) => [ofEsc(this.t(`of_tax_${x.kind}`)), ofEsc(`${(x.rate_bp / 100).toFixed(2)}%`), this.m(x.amount)]);
    return `${this.head("acc_tax")}${this.rows([[ofEsc(this.t("of_net")), "", this.m(line.net)], ...rows, [ofEsc(this.t("of_customer_pays")), "", this.m(line.to_pay)]], ["of_col_line", "of_col_rate", "of_col_amount"])}<p class="note">${ofEsc(this.t("of_tax_rule"))}</p>`;
  }
  private accCurrency(): string {
    const r = revalue([{ id: "LOINV-2001", foreign_minor: 10000, booked_minor: 1300000, side: "owed_to_us" }], 135, 1);
    return `${this.head("acc_currency")}${this.rows([["LOINV-2001", this.m(1300000), this.m(r.items[0]!.new_minor), this.m(r.gain)]], ["of_col_record", "of_col_booked", "of_col_today", "of_col_gain"])}<p class="note">${ofEsc(this.t("of_currency_rule"))}</p>`;
  }
  private accStock(): string {
    const moves = [{ kind: "in" as const, qty: 10000, unit_cost_minor: 1000 }, { kind: "in" as const, qty: 10000, unit_cost_minor: 1200 }, { kind: "out" as const, qty: 12000 }];
    const rows = ((OF_B as unknown as { stock: { methods: string[] } }).stock.methods).map((mth: string) => { const r = stockCost(moves, mth); return [ofEsc(this.t(`of_stock_${mth}`)), this.m(r.cogs), this.m(r.value)]; });
    return `${this.head("acc_stock")}${this.rows(rows, ["of_col_method", "of_col_cogs", "of_col_value"])}<p class="note">${ofEsc(this.t("of_stock_rule"))}</p>`;
  }
  private accGroups(): string {
    const split = allocate(300000, [5000, 3000, 2000]);
    const depts = ["of_dept_shop", "of_dept_kitchen", "of_dept_office"];
    const bva = budgetVsActual({ of_dept_shop: 160000, of_dept_kitchen: 80000, of_dept_office: 60000 }, { of_dept_shop: split[0]!, of_dept_kitchen: split[1]!, of_dept_office: split[2]! });
    const rows = depts.map((d) => { const x = bva.find((r) => r.key === d); return [ofEsc(this.t(d)), this.m(x?.budget ?? 0), this.m(x?.actual ?? 0), this.m(x?.diff ?? 0)]; });
    return `${this.head("acc_groups")}<p>${ofEsc(this.t("of_groups_split", { total: this.c.money(300000) }))}</p>${this.rows(rows, ["of_col_department", "of_col_budget", "of_col_actual", "of_col_difference"])}<p class="note">${ofEsc(this.t("of_groups_rule"))}</p>`;
  }
  private accEntity(): string {
    const kinds = Object.keys(OF_B.entity_tools as Record<string, string[]>);
    const tools = (OF_B.entity_tools as Record<string, string[]>)[this.entityKind] ?? [];
    return `${this.head("acc_entity")}<label class="of-field" for="ofEntity"><span>${ofEsc(this.t("of_entity_kind"))}</span><select id="ofEntity" data-in="of:entity">${kinds.map((k) => `<option value="${ofEsc(k)}"${k === this.entityKind ? " selected" : ""}>${ofEsc(this.t(`of_entity_${k}`))}</option>`).join("")}</select></label>
      <ul class="of-list">${tools.map((x) => `<li>${ofEsc(this.t(`of_tool_${x}`))}</li>`).join("")}</ul><p class="note">${ofEsc(this.t("of_entity_rule"))}</p>`;
  }
  private entFlows(): string {
    const flow = [{ role: "manager", from_minor: 0 }, { role: "accountant", from_minor: 500000 }, { role: "owner", from_minor: 2000000 }];
    const rows = [100000, 800000, 2500000].map((a) => [this.m(a), flowSteps(OF_E, flow, a).map((st) => ofEsc(this.t(`of_role_${st.role}`))).join(" → ")]);
    return `${this.head("ent_flows")}${this.rows(rows, ["of_col_amount", "of_col_steps"])}<p class="note">${ofEsc(this.t("of_flows_rule"))}</p>`;
  }
  private entRoles(): string {
    const ok = roleProblems(OF_E, { acc: ["view", "prepare"], inv: ["view"] });
    const bad = roleProblems(OF_E, { acc: ["view", "prepare", "approve"] });
    const line = (key: string, probs: readonly unknown[]): string[] => [ofEsc(this.t(key)), `${this.c.chip(probs.length ? "failed" : "confirmed")} ${ofEsc(this.t(probs.length ? "of_role_kept_apart" : "of_role_fine"))}`];
    return `${this.head("ent_roles")}${this.rows([line("of_role_sample_clerk", ok), line("of_role_sample_both", bad)], ["of_col_role", "of_col_check"])}<p class="note">${ofEsc(this.t("of_roles_rule"))}</p>`;
  }
  private entEntities(): string {
    const a = { id: "e1", tb: { "1000": 900000, "3000": -500000, "4000": -600000, "5000": 200000 }, num: 1, den: 1 };
    const b = { id: "e2", tb: { "1000": 300000, "3000": -200000, "4000": -150000, "5000": 50000 }, num: 1, den: 1 };
    const c = consolidate(OF_B, CHART, [a, b]) as { statements?: { profit: number }; profit?: number; combined?: Record<string, number> };
    const profit = (x: Record<string, number>): number => statements(CHART, x).profit;
    const charges = splitCharges(90000, { of_dept_shop: 5000, of_dept_kitchen: 3000, of_dept_office: 2000 });
    return `${this.head("ent_entities")}${this.rows([[ofEsc(this.t("of_entity_main")), this.m(profit(a.tb))], [ofEsc(this.t("of_entity_branch")), this.m(profit(b.tb))], [`<strong>${ofEsc(this.t("of_entity_group"))}</strong>`, this.m(c.combined ? profit(c.combined) : profit(a.tb) + profit(b.tb))]], ["of_col_entity", "of_col_profit"])}
      <h2>${ofEsc(this.t("of_charges"))}</h2>${this.rows(Object.entries(charges).map(([d, v]) => [ofEsc(this.t(d)), this.m(v)]), ["of_col_department", "of_col_amount"])}<p class="note">${ofEsc(this.t("of_entities_rule"))}</p>`;
  }
  private entMoveIn(): string {
    const r = moveInCheck(OF_E, "customers", ["ref", "name", "email"], [["C1", "of_sample_customer_1", "a@example.com"], ["C1", "of_sample_customer_2", ""], ["C3", "", ""]]) as { ok: boolean; count: number; errors: { row: number; column: string; issue: string }[] };
    const rows = r.errors.map((e) => [String(e.row), ofEsc(e.column), ofEsc(this.t(`of_issue_${e.issue}`))]);
    return `${this.head("ent_movein")}<p>${this.c.chip(r.ok ? "confirmed" : "failed")} ${ofEsc(this.t(r.ok ? "of_movein_ok" : "of_movein_errors", { n: r.errors.length, rows: r.count }))}</p>${this.rows(rows, ["of_col_row", "of_col_column", "of_col_problem"])}<p class="note">${ofEsc(this.t("of_movein_rule"))}</p>`;
  }
  private invDocuments(): string {
    const docs = Object.keys(OF_I.documents);
    const rows = docs.map((d) => { const ok = docAllowed(OF_I, d, null); return [ofEsc(this.t(`of_doc_${d}`)), `${this.c.chip(ok ? "confirmed" : "queued")} ${ofEsc(this.t(ok ? "of_doc_ready" : "of_doc_country"))}`]; });
    return `${this.head("inv_documents")}${this.rows(rows, ["of_col_document", "of_col_state"])}<p class="note">${ofEsc(this.t("of_documents_rule"))}</p>`;
  }

  private invWays(): string {
    const ins = instalments(OF_I, 300000, 3, this.c.today) as { date: string; amount: number }[];
    const st = stages(900000, [3000, 4000, 3000]);
    const use = usage(1500, [{ up_to: 1000, unit_minor: 100 }, { up_to: null, unit_minor: 80 }]);
    return `${this.head("inv_ways")}<h2>${ofEsc(this.t("of_way_instalments"))}</h2>${this.rows(ins.map((x) => [ofEsc(x.date), this.m(x.amount)]), ["of_col_date", "of_col_amount"])}
      <h2>${ofEsc(this.t("of_way_stages"))}</h2>${this.rows(st.map((v, i) => [ofEsc(this.t("of_stage_n", { n: i + 1 })), this.m(v)]), ["of_col_stage", "of_col_amount"])}
      <h2>${ofEsc(this.t("of_way_usage"))}</h2><p>${ofEsc(this.t("of_usage_line", { amount: this.c.money(use) }))}</p><p class="note">${ofEsc(this.t("of_ways_rule"))}</p>`;
  }
  private crmCases(): string {
    const pr = (OF_C.cases as { priorities: Record<string, number> }).priorities;
    const cases = [{ id: "LOCASE-1001", p: "high", age: 10 }, { id: "LOCASE-1002", p: "normal", age: 30 }, { id: "LOCASE-1003", p: "urgent", age: 1 }];
    const rows = cases.map((c) => { const late = c.age > (pr[c.p] ?? 24); return [ofEsc(c.id), ofEsc(this.t(`of_prio_${c.p}`)), ofEsc(this.t("of_hours", { n: pr[c.p] ?? 24 })), `${this.c.chip(late ? "failed" : "sent")} ${ofEsc(this.t(late ? "of_case_late" : "of_case_on_time"))}`]; });
    return `${this.head("crm_cases")}${this.rows(rows, ["of_col_case", "of_col_priority", "of_col_promise", "of_col_state"])}<p class="note">${ofEsc(this.t("of_cases_rule"))}</p>`;
  }
  private crmFields(): string {
    const fields: [string, string, unknown][] = [["of_field_birthday", "date", "2026-02-30"], ["of_field_size", "choice", "M"], ["of_field_deposit", "money", 12.5], ["of_field_members", "number", 4]];
    const rows = fields.map(([n, ty, v]) => [ofEsc(this.t(n)), ofEsc(this.t(`of_ftype_${ty}`)), ofEsc(String(v)), `${this.c.chip(fieldValueOk(ty, v) ? "confirmed" : "failed")} ${ofEsc(this.t(fieldValueOk(ty, v) ? "of_field_ok" : "of_field_bad"))}`]);
    const kinds = kindsFor(OF_C, this.entityKind) as string[], rels = (OF_C.relations as { kinds: string[] }).kinds;   // record kinds and relations for this kind of entity
    return `${this.head("crm_fields")}${this.rows(rows, ["of_col_field", "of_col_type", "of_col_value", "of_col_check"])}<p class="note">${ofEsc(this.t("of_fields_rule"))}</p>
      <h2>${ofEsc(this.t("of_record_kinds"))}</h2><ul class="of-list">${kinds.map((k) => `<li>${ofEsc(this.t(`of_kind_${k}`))}</li>`).join("")}</ul>
      <h2>${ofEsc(this.t("of_relations"))}</h2><ul class="of-list">${rels.filter((r) => r !== "guardian_of").map((r) => `<li>${ofEsc(this.t(`of_rel_${r}`))}</li>`).join("")}</ul><p class="note">${ofEsc(this.t("of_orgs_rule"))}</p>`;
  }
  private crmTeams(): string {
    const viewers = [{ key: "of_role_owner", v: { user: "u-owner", role: "owner", team: null } }, { key: "of_role_manager", v: { user: "u-mgr", role: "manager", team: "north" } }, { key: "of_role_staff", v: { user: "u-jean", role: "staff", team: "south" } }];
    const rows = viewers.map((x) => [ofEsc(this.t(x.key)), String(this.people.filter((p) => maySee(OF_C, x.v as never, { owner: p.owner, team: p.team })).length)]);
    return `${this.head("crm_teams")}${this.rows(rows, ["of_col_role", "of_col_sees"])}<p class="note">${ofEsc(this.t("of_teams_rule"))}</p>`;
  }

  // ---- LynkAcc -------------------------------------------------------------------------------------------------------------
  // ---- LynkInv -------------------------------------------------------------------------------------------------------------
  /** A typed amount in whole minor units, read exactly (enterprise parseAmount; never a float); 0 when it is not an amount. */



  /** Cash everywhere it applies (catalog/cash.v1.json invoice_in_person): the business records cash paid in person against the invoice.
   *  It needs no provider and no network, is never blocked, and joins the till's expected cash as PaymentRecorded cash_received;
   *  more than is owed becomes the customer's credit balance (account 2510), never income. */




  // ---- LynkCRM -------------------------------------------------------------------------------------------------------------


  // ---- LynkStat ------------------------------------------------------------------------------------------------------------
  private figures(): Record<string, number> {
    const st = this.acc.books.report();                                   // LynkStat reads LynkAcc's own books
    return { sales: st.income, cost_of_sales: st.cost_of_sales, expenses: st.expenses, refunds: 0, orders: this.inv.L.invoices.filter((v) => v.kind === "invoice" && v.no).length, customers: this.people.length,
      invoices_paid: this.inv.L.invoices.filter((v) => v.state === "paid").length, invoices_open: this.inv.L.invoices.filter((v) => v.kind === "invoice" && v.no && this.inv.L.open(v) > 0 && !["written_off", "void"].includes(v.state)).length };
  }
  private statOverview(): string {
    const f = this.figures(), fr = freshness(STATS, 600, 603, "live", ["till_1", "till_2", "web"], ["till_1", "web"]);
    const g = goal(f.sales!, 1000000, 6667);
    return `<h1>${ofEsc(this.title("stat_overview"))}</h1>${this.sample()}<div class="cards">${["sales", "cost_of_sales", "expenses", "invoices_open"].map((k) => `<div class="card"><span>${ofEsc(this.t(`of_fig_${k}`))}</span><strong>${ofEsc(k === "invoices_open" ? String(f[k]) : this.c.money(f[k]!))}</strong></div>`).join("")}</div>
      <p class="note">${ofEsc(this.t("of_updated_minutes", { n: fr.age_minutes }))}${fr.missing.length ? ` · ${ofEsc(this.t("of_missing_sources", { n: fr.missing.length }))}` : ""}</p>
      <h2>${ofEsc(this.t("of_goal_sales"))}</h2><div class="of-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, Math.floor((g.progress_bp ?? 0) / 100))}"><i style="inline-size:${Math.min(100, Math.floor((g.progress_bp ?? 0) / 100))}%"></i></div>
      <p class="note">${ofEsc(this.t("of_goal_progress", { n: Math.floor((g.progress_bp ?? 0) / 100) }))} · ${ofEsc(this.t(g.on_track ? "of_on_track" : "of_behind"))}</p>${this.c.ad?.() ?? ""}`;
  }
  private statMeasures(): string {
    let out = "";
    try { const v = evaluate(STATS, this.measure, this.figures()); out = v === null ? this.t("of_measure_nothing") : this.t("of_measure_value", { n: v }); }
    catch { out = this.t("of_measure_invalid"); }
    return `<h1>${ofEsc(this.title("stat_measures"))}</h1>${this.sample()}<label class="of-field" for="ofMeasure"><span>${ofEsc(this.t("of_formula"))}</span><input id="ofMeasure" data-in="of:measure" autocomplete="off" spellcheck="false" value="${ofEsc(this.measure)}" placeholder="${ofEsc(`${STATS.measures.figures[0]} - ${STATS.measures.figures[1]}`)}"></label>
      <p class="note">${ofEsc(this.t("of_formula_rule"))}</p><p role="status"><strong>${ofEsc(out)}</strong></p>
      <h2>${ofEsc(this.t("of_figures_you_can_use"))}</h2><div class="pk-chips" role="group" aria-label="${ofEsc(this.t("of_figures_you_can_use"))}">${STATS.measures.figures.map((x) => `<button class="pk-chip" data-act="of:addfig:${ofEsc(x)}">${ofEsc(this.t(`of_fig_${x}`))}</button>`).join("")}</div>`;
  }
  private statWhatIf(): string {
    const bp = (s: string): number => Math.round(Number(s || "0") * 100);
    const base = { units: 1000, price_minor: 2500, unit_cost_minor: 1400, staff_minor: 300000 };
    const r = whatIf(STATS, base, { price_bp: bp(this.whatif.price), cost_bp: bp(this.whatif.cost), staff_hours_bp: bp(this.whatif.staff) });
    const field = (k: "price" | "cost" | "staff"): string => `<label class="of-field" for="ofWi_${k}"><span>${ofEsc(this.t(`of_change_${k}`))}</span><input id="ofWi_${k}" data-in="of:whatif:${k}" inputmode="decimal" autocomplete="off" value="${ofEsc(this.whatif[k])}" placeholder="${ofEsc(this.t("of_grid_eg", { x: this.t("of_hint_percent") }))}"></label>`;
    return `<h1>${ofEsc(this.title("stat_whatif"))}</h1>${this.sample()}${field("price")}${field("cost")}${field("staff")}
      <p class="of-estimate">${ofEsc(this.t("of_estimate"))}</p><table class="of-table"><tbody><tr><td>${ofEsc(this.t("of_units"))}</td><td class="of-num">${r.units}</td></tr><tr><td>${ofEsc(this.t("of_fig_sales"))}</td><td class="of-num">${ofEsc(this.c.money(r.revenue))}</td></tr><tr class="of-total"><td>${ofEsc(this.t("of_profit"))}</td><td class="of-num">${ofEsc(this.c.money(r.profit))}</td></tr></tbody></table>
      <p class="note">${ofEsc(this.t("of_whatif_rule"))}</p>`;
  }
  private statCohorts(): string {
    const buys = [["a", "2026-06"], ["a", "2026-07"], ["b", "2026-06"], ["b", "2026-09"], ["c", "2026-07"], ["c", "2026-08"], ["d", "2026-07"], ["e", "2026-08"], ["e", "2026-09"]].map(([customer, month]) => ({ customer: customer!, month: month! }));
    const rows = cohorts(STATS, buys);
    const width = Math.max(0, ...rows.map((r) => r.back.length));
    return `<h1>${ofEsc(this.title("stat_cohorts"))}</h1>${this.sample()}<p class="note">${ofEsc(this.t("of_cohorts_rule"))}</p>
      ${this.rows(rows.map((r) => [ofEsc(r.month), String(r.size), ...Array.from({ length: width }, (_, i) => (i < r.back.length ? String(r.back[i]) : ""))]), ["of_first_month", "of_page_crm_list", ...Array.from({ length: width }, (_, i) => `of_month_n:${i + 1}`)])}`;
  }
  private statPublic(): string {
    const rows = publicTable(STATS, [{ group: "of_region_north", n: 42, value: 1250 }, { group: "of_region_south", n: 3, value: 90 }, { group: "of_region_east", n: 17, value: 610 }]);
    return `<h1>${ofEsc(this.title("stat_public"))}</h1>${this.sample()}<p class="note">${ofEsc(this.t("of_public_rule", { n: STATS.public.min_group }))}</p>
      ${this.rows(rows.map((r) => [ofEsc(this.t(r.group)), r.n === null ? ofEsc(this.t("of_hidden")) : String(r.n), r.value === null ? ofEsc(this.t("of_hidden")) : String(r.value)]), ["of_group", "of_people", "of_total"])}`;
  }

  // ---- acting ----------------------------------------------------------------------------------------------------------------
  /** Handles "of:..." acts; returns false for anything else so the host can act on it. */
  act(a: string): boolean {
    if (a.startsWith("rn:")) return this.ro?.act(a) ?? false;
    if (!a.startsWith("of:")) return false;
    if (a.startsWith("of:out:")) {                                   // of:out:<page>:<kind>
      const [, , page = "", kind = ""] = a.split(":");
      const d = screenDoc(`of:out:${page}`, this.t(`of_page_${page}`), [this.t("of_out_made", { date: this.c.today })]);
      if (d && (OUTPUT_KINDS as readonly string[]).includes(kind)) deliverOutput(d, kind as OutputKind);
      return true;
    }
    this.crx.clear();
    if (this.crd.act(a) || this.crx.act(a) || this.clv.act(a) || this.slv.act(a) || this.sbv.act(a) || this.ivd.act(a) || this.ivc.act(a) || this.ad.act(a) || this.ak.act(a) || this.cq.act(a) || this.sla.act(a) || this.ipl.act(a) || this.aam.act(a) || this.eb.act(a) || this.bx.act(a) || this.rcv.act(a) || this.mq.act(a) || this.tl.act(a) || this.kp.act(a) || this.hf.act(a) || this.fr.act(a) || this.ow.act(a) || this.outv.act(a) || this.gd.act(a) || this.prp.act(a) || this.sch.act(a) || this.tc.act(a) || this.bo.act(a) || this.dv.act(a) || (a.startsWith("of:vf:se:") && this.sea.act(a.slice(9).split(":"))) || (a.startsWith("of:vf:ai:") && this.air.act(a.slice(9).split(":"))) || this.rd.act(a) || this.acc.act(a) || this.crm.act(a) || this.pipe.act(a) || this.ct.act(a) || this.inv.act(a) || this.sales.act(a) || this.gl.act(a) || this.buy.act(a) || this.gp.act(a) || this.mk.act(a) || this.sn.act(a) || this.gc.act(a) || this.bf.act(a) || this.cd.act(a) || this.cu.act(a) || this.gv.act(a) || this.kd.act(a) || this.ac.act(a) || this.rw.act(a) || this.vr.act(a) || this.dr.act(a) || this.ei.act(a) || this.bn.act(a) || this.wh.act(a) || this.sc.act(a) || this.sa.act(a) || this.sk.act(a) || this.exp.act(a) || this.com.act(a) || this.rev.act(a) || this.cs.act(a) || this.sd.act(a) || this.cc.act(a) || this.cw.act(a) || this.fb.act(a) || this.ag.act(a) || this.fw.act(a) || this.gr.act(a) || this.gw.act(a) || this.dp.act(a) || this.xd.act(a) || this.pa.act(a) || this.fa.act(a) || this.co.act(a) || this.fc.act(a) || this.pt.act(a) || this.bd.act(a) || this.cf.act(a) || this.ts.act(a)) return true;
    const [, k = "", v = "", w = ""] = a.split(":");
    if (k === "tab") this.tab = v === "more" ? "details" : v;
    else if (k === "addfig" && (STATS.measures.figures as readonly string[]).includes(v)) this.measure = `${this.measure.trimEnd()} ${v}`.trim();   // a figure's code goes into the formula
    return true;
  }
  /** Typing in an office field; returns true when it was one. */
  input(key: string, value: string): boolean {
    if (key.startsWith("rn:")) return this.ro?.input(key, value) ?? false;
    if (!key.startsWith("of:")) return false;
    if (key === "of:crd:f:person") this.crx.clear();
    if (this.crd.input(key, value) || this.crx.input(key, value) || this.clv.input(key, value) || this.slv.input(key, value) || this.sbv.input(key, value) || this.ivd.input(key, value) || this.ivc.input(key, value) || this.ad.input(key, value) || this.ak.input(key, value) || this.cq.input(key, value) || this.sla.input(key, value) || this.ipl.input(key, value) || this.aam.input(key, value) || this.eb.input(key, value) || this.bx.input(key, value) || this.rcv.input(key, value) || this.mq.input(key, value) || this.tl.input(key, value) || this.kp.input(key, value) || this.fr.input(key, value) || this.ow.input(key, value) || this.outv.input(key, value) || this.gd.input(key, value) || this.prp.input(key, value) || this.sch.input(key, value) || this.tc.input(key, value) || this.bo.input(key, value) || this.dv.input(key, value) || (key.startsWith("of:vf:se:") && this.sea.input(key.slice(9), value)) || (key.startsWith("of:vf:ai:") && this.air.input(key.slice(9), value)) || this.rd.input(key, value) || this.acc.input(key, value) || this.crm.input(key, value) || this.pipe.input(key, value) || this.ct.input(key, value) || this.inv.input(key, value) || this.sales.input(key, value) || this.gl.input(key, value) || this.buy.input(key, value) || this.gp.input(key, value) || this.mk.input(key, value) || this.sn.input(key, value) || this.gc.input(key, value) || this.bf.input(key, value) || this.cd.input(key, value) || this.cu.input(key, value) || this.gv.input(key, value) || this.kd.input(key, value) || this.ac.input(key, value) || this.rw.input(key, value) || this.vr.input(key, value) || this.dr.input(key, value) || this.ei.input(key, value) || this.bn.input(key, value) || this.wh.input(key, value) || this.sc.input(key, value) || this.sk.input(key, value) || this.exp.input(key, value) || this.com.input(key, value) || this.rev.input(key, value) || this.cs.input(key, value) || this.sd.input(key, value) || this.cc.input(key, value) || this.cw.input(key, value) || this.fb.input(key, value) || this.ag.input(key, value) || this.fw.input(key, value) || this.gr.input(key, value) || this.gw.input(key, value) || this.dp.input(key, value) || this.xd.input(key, value) || this.pa.input(key, value) || this.sa.input(key, value) || this.fa.input(key, value) || this.co.input(key, value) || this.fc.input(key, value) || this.pt.input(key, value) || this.bd.input(key, value) || this.cf.input(key, value) || this.ts.input(key, value)) return true;
    const [, k = "", f = ""] = key.split(":");
    if (k === "entity") { this.entityKind = value; return true; }
    if (k === "measure") this.measure = value;
    else if (k === "whatif") (this.whatif as Record<string, string>)[f] = value;
    return true;
  }
  search(q: string): void { this.query = q; this.crm.query = q; }
  reset(): void { this.sla.reset(); this.ipl.reset(); this.aam.reset(); this.tl.reset(); this.kp.reset(); this.fr.reset(); this.record = ""; this.tab = "details"; this.query = ""; this.crm.query = ""; this.crm.open = ""; this.ct.open = 0; this.sd.reset(); this.cu.reset(); this.gv.reset(); this.kd.reset(); this.ac.reset(); this.rw.reset(); this.rcv.reset(); this.mq.reset(); this.cc.reset(); this.cw.reset(); this.gd.reset(); this.prp.reset(); this.sch.reset(); this.tc.reset(); this.bo.reset(); this.dv.reset(); this.sea.reset(); this.air.reset(); this.pa.reset(); this.sa.reset(); this.sk.reset(); this.ag.reset(); this.fw.reset(); this.ow.reset(); this.gr.reset(); this.gw.reset(); this.dp.reset(); this.xd.reset(); this.co.reset(); this.fc.reset(); this.pt.reset(); this.bd.reset(); this.cf.reset(); this.ts.reset(); }
}
