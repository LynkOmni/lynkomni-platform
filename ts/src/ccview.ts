/** LynkChat's contact centre on screen (enterprise step 7a; catalog/service.v1.json contact_centre; Johnny's CHT-01): the live board
 *  (queues, waiting, offered, the longest wait, at risk and missed, everyone's status and load), the team inbox with every service
 *  level in words, offers to accept or let go, the collision guard, one answer per customer message, notes, saved replies in the
 *  customer's language, states and transfers; people with one status across channels and their capacity; queues with their
 *  conditions, groups and way of sharing; and the service levels with their report. Pages are drawn only here, from LynkChat's
 *  engine (ts/src/inboxlive.ts), which works on its own with no other LynkOmni product. Words live in web/office (prefix cc_, and
 *  the shared service words sd_). The host binds data-act (of:cc:...) and data-in (of:cc:...). */
import { CHAT_WORLD } from "./chatworld.generated.js";
import { CkWork } from "./ccwork.js";
import type { CkOrders } from "./ccwork.js";
import { bizZone } from "./bizcal.js";
import { CC_METRICS, IN_ASSISTANT, LiveInbox } from "./inboxlive.js";
import { cfFits, findInInbox } from "./chatfind.js";
import { CA_PAIRS, caTokens } from "./chatplain.js";
import { caMatch } from "./chatassist.js";
import { owAsk } from "./chatown.js";
import { LaterDesk } from "./chatlater.js";
import { KNOWN, KnownDesk } from "./chatknown.js";
import type { KpNotice } from "./chatknown.js";
import { COVER } from "./cover.generated.js";
import { CoverDesk, MANNERS, MN_LINE, cvKind, mnAskHtml, mnMineHtml } from "./chatcover.js";
import { CaPart } from "./caview.js";
import { CHAT } from "./chat.generated.js";
import { detailsHtml, messageHtml } from "./chatview.js";
import { crLang, crRead } from "./chatread.js";
import type { CrDoor } from "./chatread.js";
import type { ChatLook, ChatMsg, ThreadView } from "./chatview.js";
import type { CcPriority, CcState, CcTarget, Conversation, InChannel, InMessage } from "./inboxlive.js";
import { SERVICE } from "./service.generated.js";
import { DK_LISTS, DK_ORDERS, dkBackWhy, dkFixWhy, dkInList, dkJoinWhy, dkOrder, dkPlain } from "./chatdesk.js";
import type { DkConv, DkList, DkOrder } from "./chatdesk.js";
import { noticeHtml } from "./errorbox.js";
import { chatBytes, chatFileHtml, chatSign, chatSignsHtml, readChatFile } from "./chatfiles.js";
import type { ChatFile, ChatFileIn, PictureAgain } from "./chatfiles.js";
import { uploadHtml } from "./placeholder.js";
import { PageMap } from "./pagemap.js";
import type { LocPlace } from "./location.js";
import { chatAsk, chatFits, chatMark, chatSlips, chatStyled } from "./chatstyle.js";
import { deliverOutput, OUTPUT_KINDS } from "./outputs.js";
import type { OutDoc } from "./outputs.js";
import { rwFits, rwKept } from "./chatreword.js";
import type { RwHow } from "./chatreword.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface CcCtx { /** LynkRian's shorter or friendlier version of an answer (services/contact_centre.py reword), or null when it kept not everything. Without it the page shows an example. */ reword?: (text: string, how: RwHow, lang: string) => string | null; /** The orders of a customer the business knows, from their own service; null for a visitor. */ orders?: (customer: string, name: string) => CkOrders | null; /** LynkHR's shifts of a person of the team, by name. */ shifts?: (name: string) => { day: string; start: number; end: number }[] | null; t: Tf; icon: (id: string) => string; today: string; chip?: ChatLook["chip"]; /** the business's name beside its people's names */ business?: () => string; /** The name the business gave a link or a printed code. */ linkName?: (id: string) => string; /** The name a visitor without an account gave. */ guest?: (customer: string) => string; /** The customer's time zone, when LynkCRM knows it; and the business's own, from its profile. */ zone?: (customer: string) => string; ownZone?: () => string; /** Draws the web addresses in a message as links that leave through the notice; without it they stay words. */ words?: (text: string) => string; /** the reader's language, and whether this device is online */ lang?: () => string; online?: () => boolean; /** LynkOmni's own translation engine (services/chat_world.py read_in) */ read?: CrDoor; /** LynkInv, when the business has it: a draft bill for a customer by name; why is a word of its own */ bill?: (name: string, what: string, amount: string, by: string) => { ok: boolean; why?: string } }
export const CC_PAGES = ["cht_board", "cht_inbox", "cht_assistant", "cht_people", "cht_queues", "cht_levels", "cht_later"] as const;
const CCV = SERVICE.contact_centre;
const CC_FIX = { fix_minutes: CHAT.edit.window_minutes };
const CC_LISTS: Readonly<Record<DkList, string>> = { all: "of_filter_all", mine: "cc_l_mine", nobody: "cc_l_nobody", ours: "cc_l_ours", late: "cc_l_late" };
/** The same key as it is printed on some keyboards. */
const CC_ENTER: Readonly<Record<string, string>> = { de: "Strg + Enter", fr: "Ctrl + Entrée", it: "Ctrl + Invio" };
const CC_SHOWS = ["all", "customer", "notes"] as const;
const ccEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The acts of the shared chat part inside the console, and the sample business when the host gives no name. */
const CC_CH = "of:cc:ch", CC_BUSINESS = "Kivu Fresh Market";
/** The sample's customer organisations: key and name (sample names, never translated). */
const CC_ZONES: Readonly<Record<string, string>> = { contoso: "America/New_York", fabrikam: "Africa/Kigali" };
const CC_ORGS: [string, string][] = [["contoso", "Contoso"], ["fabrikam", "Fabrikam"]];
/** Who you can work as (the sample is labelled Sample); a person's name is never translated. */
const CC_SEATS: readonly { id: string; role: "agent" | "lead" | "observer"; name: string; groups: string[]; langs: string[] }[] = [
  { id: "ana", role: "agent", name: "of_sample_staff_1", groups: ["en"], langs: ["en", "fr"] }, { id: "ben", role: "agent", name: "of_sample_staff_2", groups: ["en"], langs: ["en"] },
  { id: "max", role: "lead", name: "wk_sample_staff_3", groups: ["fr"], langs: ["fr", "en"] }, { id: "kim", role: "observer", name: "wk_sample_staff_4", groups: ["en"], langs: ["en"] },
];
const CC_GROUPS = ["en", "fr"] as const;
/** The sample's translations, written by hand; in the real app LynkOmni's own engine answers (services/chat_world.py read_in). */
const CC_READS: Readonly<Record<string, string>> = {
  "fr>en>Je ne trouve pas mon reçu (exemple).": "I cannot find my receipt (sample).", "sw>en>Habari, nahitaji msaada na ankara yangu (mfano).": "Hello, I need help with my invoice (sample).", "fr>en>Quelles sont vos heures d'ouverture ? (exemple)": "What are your opening hours? (sample)",
  "en>fr>Our invoice shows the wrong number of seats (sample).": "Notre facture indique un mauvais nombre de places (exemple).", "en>fr>The export to a spreadsheet stopped working (sample).": "L'export vers un tableur ne marche plus (exemple).", "en>fr>Can I change my delivery day? (sample)": "Puis-je changer mon jour de livraison ? (exemple)", "en>fr>We cannot sign in at all (sample).": "Nous ne pouvons plus nous connecter (exemple).",
};
/** Reasons said in their own words; every other refusal says it cannot be done now. */
/** Reasons LynkCRM's service pages already say in the same words. */
const SD_SAME = new Set(["empty", "placeholder", "someone_else", "role"]);
const CC_WHY = new Set(["way_files", "assigned_to_other", "answered_meanwhile", "observer", "note", "not_offered", "too_late", "custom", "closed", "solve_first", "exists", "group", "limit", "pins", "lead"]);
/** What a covered message may hold, in words the pages already have. */
const CC_VEIL: Readonly<Record<string, string>> = { threat: "ag_harm_threat", hate: "ag_harm_hate", sexual: "ag_harm_sexual", abuse: "pt_rr_abuse" };
const ccMin = (day: string, h: number, m = 0): number => Date.parse(`${day}T00:00:00Z`) / 60_000 + h * 60 + m;
/** A real day, written as 2026-12-31, as whole days since 1970. */
const ccDay = (d: string): number | null => { const x = d.trim(), t = /^\d{4}-\d{2}-\d{2}$/.test(x) ? Date.parse(`${x}T00:00:00Z`) : NaN; return Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== x ? null : t / 86_400_000; };
const ccHhmm = (min: number): string => new Date(min * 60_000).toISOString().slice(0, 16).replace("T", " ");

/** The keys of the inbox on a computer: each presses the button that does the same. Single letters rest while somebody types, while a
 *  window is open and when they are switched off. */
export function ccKeys(doc: Document): void {
  doc.addEventListener("keydown", (e) => {
    const at = e.target as HTMLElement, press = (act: string, begins = ""): boolean => { const b = doc.querySelector<HTMLElement>(`[data-act${begins}="of:cc:${act}"]`); if (b) { e.preventDefault(); b.click(); } return !!b; };
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && at.id === "ccText") { press("fixsend") || press("send"); return; }
    const part = doc.querySelector<HTMLElement>("[data-cc-keys]");
    if (!part || !part.offsetParent || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || at.closest?.("input, textarea, select, [contenteditable], [role=dialog]")) return;
    const box = (id: string): void => { const el = doc.getElementById(id); if (el) { e.preventDefault(); el.scrollIntoView({ block: "center" }); el.focus({ preventScroll: true }); } }, k = e.key.toLowerCase();
    if (k === "r") box("ccText"); else if (k === "f") box("ccFind"); else if (k === "n") press("next") || press("open:", "^"); else if (k === "t") press("take"); else if (k === "s") press("state:solved");
  });
}
if (typeof document !== "undefined" && typeof document.addEventListener === "function") ccKeys(document);

export class CcView {
  who = "ana"; note: { ok: boolean; text: string } | null = null; sampleOn = false; open = ""; held = false; seenId = "";
  f: Record<string, string> = {};
  now = 0;
  private E: LiveInbox | null = null;
  constructor(private c: CcCtx) { this.now = ccMin(c.today, 10); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  get X(): LiveInbox {
    if (!this.E) {
      this.E = new LiveInbox(); this.cover = new CoverDesk(); const E = this.E, D = this.cover;
      E.guard = { may: (c, text, at) => D.may(c, text, at), heard: (c, m) => { if (D.heard(c, m) === "lead") this.leadTakes(c, m.at); this.known.heard(c, m); } };
      this.known = new KnownDesk(E, (text, lang) => !!this.ca?.A.live?.words[lang]?.person.some((a) => caMatch(a, caTokens(text, lang), lang) === 10000));
      for (const s of CC_SEATS) this.E.addAgent({ id: s.id, name: s.id, role: s.role, groups: s.groups, langs: s.langs });
      this.E.addQueue("max", { id: "q_fr", name: "fr", langs: ["fr"], primary: ["fr"], fallback: ["en"] });
    }
    return this.E;
  }
  private desk: { I: LiveInbox; d: LaterDesk } | null = null; private making = ""; private showing = false;
  /** The list the reader looks at, its order, the chats chosen for one step together, and answers begun and not yet sent, one for each chat and person. */
  private list: DkList = "all"; private sort: DkOrder = "due"; private only: (typeof CC_SHOWS)[number] = "all"; private picked = new Set<string>(); private begun = new Map<string, string>(); private fixing = "";
  /** Answers that go out later, chats put aside and tasks (ts/src/chatlater.ts), on this same inbox. */
  get later(): LaterDesk { const I = this.X; if (this.desk?.I !== I) this.desk = { I, d: new LaterDesk(I) }; return this.desk.d; }
  /** One answer for a problem many customers write about (ts/src/chatknown.ts). */
  private known!: KnownDesk;
  /** Where a chat cannot be paused, a lead takes it over when one is free; otherwise it stays, and the board shows it. */
  private leadTakes(c: Conversation, at: number): void { if (c.assignee) this.X.toLead(c.id, c.assignee, this.t("cc_cv_lead"), at); }
  private cover = new CoverDesk();                                             // hurtful messages, covered until the reader opens them (ts/src/chatcover.ts)
  /** A message as this person sees it: covered or not. */
  private shown(m: InMessage): string { const v = this.veil(m); return v.covered ? this.t("cc_cv_text", { kind: this.t(CC_VEIL[v.kind] ?? "ag_harm_threat") }) : m.text; }
  private veil(m: InMessage, text = m.text): { kind: string; covered: boolean } { return m.fromCustomer ? this.cover.look(this.who, m.id, m.text, text) : { kind: "", covered: false }; }
  /** An answer's photos and files, the message it answers, and the words a lead is about to hide. */
  private kept = new Map<string, ChatFile>(); private going: ChatFile[] = []; private replyTo = ""; private adding: "" | "files" | "signs" = ""; private hiding = ""; private bad = ""; private fileNo = 0; private copying = false;
  private jump = ""; private asked = false; private srFix = ""; private srDrop = ""; private keysOff = false; private ca: CaPart | null = null; private more = ""; private originals = new Set<string>();
  /** The assistant that answers first (ts/src/caview.ts), on this same inbox. */
  get assistant(): CaPart {
    void this.X;
    return (this.ca ??= new CaPart({ t: this.c.t, inbox: () => this.X, who: () => this.who, now: () => this.now, langs: () => [["en", "en"], ["fr", "fr"]], say: (n) => { this.note = n; } }));
  }
  /** Opens another chat, or none: an answer that was begun stays with its own chat and its own writer. */
  private goTo(conv: string): void { const f = this.f, text = (f["text"] ?? "").trim(); if (this.open && !this.fixing) { if (text) this.begun.set(`${this.who}|${this.open}`, f["text"]!); else this.begun.delete(`${this.who}|${this.open}`); } this.fixing = ""; this.only = "all"; if (conv !== this.open) { this.going = []; this.replyTo = ""; this.adding = ""; this.bad = ""; this.hiding = ""; this.copying = false; f["way"] = ""; } this.open = conv; f["text"] = conv ? this.begun.get(`${this.who}|${conv}`) ?? "" : ""; f["saved"] = ""; }
  private facts(c: Conversation): DkConv { const r = this.X.reply(c, this.now); return { id: c.id, seq: c.seq, last: c.last, due: r ? r.due ?? 0 : null, priority: c.priority, assignee: c.assignee, open: c.state !== "solved" && c.state !== "closed", ours: this.X.unanswered(c.id).length > 0, late: r?.state === "missed" }; }
  private team(): [string, string][] { return this.X.agents.filter((a) => !a.gone && a.role !== "observer").map((a) => [a.id, this.who2(a.id)] as [string, string]); }
  title(page: string): string { return this.t(`of_page_${page}`); }
  reset(): void { this.note = null; this.rw = null; this.held = false; }

  // ---- parts -------------------------------------------------------------------------------------------------------------------
  /** A team member's name, the assistant's included. */
  who2(id: string | null): string { if (id === IN_ASSISTANT) return this.t("ca_name"); const s = CC_SEATS.find((p) => p.id === id); return s ? this.t(s.name) : id ?? ""; }
  /** A label as people read it: the link a visitor came by is shown by its own name, never by its number. */
  private tagWord(x: string): string { return x.startsWith("link:") ? this.c.linkName?.(x.slice(5)) || x.slice(5) : x; }
  /** Who the chat is with: a visitor by the name they gave, or a number; anyone else by the name of their organisation. */
  /** What the chat is about, when the customer or the business gave it a name. */
  private aboutOf(c: Conversation): string { return c.subject ? `<br><span class="note"><bdi>${ccEsc(c.subject)}</bdi></span>` : ""; }
  private nameOf(c: Conversation | undefined): string { return !c ? "" : c.customer.startsWith("gu-") ? this.c.guest?.(c.customer) || `${this.t("of_customer")} ${c.seq + 1}` : this.orgName(c.org); }
  private orgName(org: string): string { return CC_ORGS.find(([k]) => k === org)?.[1] ?? org; }
  private top(page: string): string {
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
    const who = `<label class="of-field acl-who" for="ccWho"><span>${ccEsc(this.t("acl_working_as"))}</span><select id="ccWho" data-in="of:cc:who">${CC_SEATS.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${ccEsc(`${this.who2(p.id)} · ${this.t(`cc_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
    const clock = `<p class="note">${ccEsc(this.t("sd_now", { time: ccHhmm(this.now) }))}</p><div class="acl-acts">${this.btn("tick:1", "cc_minute_later")}${this.btn("tick:10", "cc_ten_later")}${this.btn("tick:60", "sd_hour_later")}</div>`;
    return `<h1>${ccEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${ccEsc(this.t("cc_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div>${clock}${n}<p class="note">${ccEsc(this.t(`cc_rule_${page}`, { n: SERVICE.contact_centre.idle_minutes }))}</p>`;
  }
  private btn(act: string, word: string, cls = "secondary", vars?: Record<string, string | number>): string { return `<button class="${cls}" data-act="of:cc:${ccEsc(act)}">${ccEsc(this.t(word, vars))}</button>`; }
  private area(id: string, key: string, label: string, hint: string): string { return `<label class="of-field acl-wide" for="${id}"><span>${ccEsc(this.t(label))}</span><textarea id="${id}" class="of-note" rows="3" maxlength="${CHAT_WORLD.team.later.task_max}" data-in="of:cc:f:${key}" data-draft placeholder="${ccEsc(this.t("of_grid_eg", { x: this.t(hint) }))}">${ccEsc(this.f[key] ?? "")}</textarea></label>`; }
  private field(id: string, key: string, label: string, hint: string): string {
    return `<label class="of-field" for="${id}"><span>${ccEsc(this.t(label))}</span><input id="${id}" data-in="of:cc:f:${key}" autocomplete="off" value="${ccEsc(this.f[key] ?? "")}" placeholder="${ccEsc(this.t("of_grid_eg", { x: /^\d/.test(hint) ? hint : this.t(hint) }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.f[key] ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${ccEsc(this.t(label))}</span><select id="${id}" data-in="of:cc:f:${key}">${opts.map(([a, b]) => `<option value="${ccEsc(a)}"${a === v ? " selected" : ""}>${ccEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap${h.length >= 3 ? " acl-wrap acl-wide" : ""}"><table class="of-table${h.length >= 3 ? " of-stack" : ""}"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${ccEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${ccEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private section(title: string, body: string, rule?: string): string { return `<section class="of-form"><h2>${ccEsc(this.t(title))}</h2>${rule ? `<p class="note">${ccEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private none(): string { return `<p class="note">${ccEsc(this.t("sd_none"))}</p>`; }
  private said(r: { ok: boolean; why?: string }, okWord: string, vars: Record<string, string | number> = {}): boolean {
    const why = r.why ?? "";
    this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(this.whyWord(why)) }; return r.ok;
  }
  private saidLater(r: { ok: boolean; why?: string }): boolean { if (!r.ok) this.note = { ok: false, text: ["past", "far", "one"].includes(r.why ?? "") ? this.t(`cc_lt_${r.why}`, { n: CHAT_WORLD.team.later.days_max }) : r.why === "assigned_to_other" ? this.t("cc_lw_other") : this.t(r.why === "role" ? "cc_why_observer" : this.whyWord(r.why ?? "")) }; return r.ok; }
  private whyWord(why: string): string { return SD_SAME.has(why) ? `sd_why_${why}` : CC_WHY.has(why) ? `cc_why_${why}` : "sd_why_state"; }
  private empty(page: string): string {
    return `${this.top(page)}<div class="of-empty"><p>${ccEsc(this.t("cc_no_conversations"))}</p><p class="note">${ccEsc(this.t("cc_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
  }
  /** A service level in words: met, missed, at risk or on time with its due time, or paused; never a colour alone. */
  private level(s: CcTarget | null): string {
    if (!s) return `<span class="note">${ccEsc(this.t("cc_not_started"))}</span>`;
    return `<strong>${ccEsc(this.t(`sd_sla_${s.state}`))}</strong><br><span class="note">${ccEsc(this.t("sd_used", { used: s.elapsed, target: s.target }))}${s.due !== null ? ` · ${ccEsc(this.t("sd_due", { time: ccHhmm(s.due + this.later.offset(s.due)) }))}` : ""}</span>`;
  }
  private with(c: Conversation): string {
    if (c.offered) return this.t("cc_offered_to", { name: this.who2(c.offered.to) });
    return c.assignee ? this.who2(c.assignee) : this.t("sd_unassigned");
  }
  private chans(): [string, string][] { return (SERVICE.channels as readonly InChannel[]).map((ch) => [ch, this.t(`sd_ch_${ch}`)] as [string, string]); }

  /** Working hours, several people at once, proposed labels, orders and the big screen (ts/src/ccwork.ts). */
  private work = new CkWork({ t: (k, v) => this.t(k, v), esc: ccEsc, X: () => this.X, who: () => this.who, now: () => this.now, f: this.f, lang: () => this.c.lang?.() ?? "en", zone: () => this.c.ownZone?.() ?? "", title: () => this.title("cht_board"), name: (id) => this.who2(id), at: (m) => this.at(m), group: (n) => this.t(`cc_group_${n}`),
    btn: (a, w, c, v) => this.btn(a, w, c, v), table: (h, r, n) => this.table(h, r, n), section: (t, b, r) => this.section(t, b, r), select: (i, k, l, o) => this.select(i, k, l, o), field: (i, k, l, h) => this.field(i, k, l, h),
    orders: (c) => (c.customer && !c.customer.startsWith("gu-") ? this.c.orders?.(c.customer, this.nameOf(c)) ?? (this.sampleOn && c.org === "contoso" ? { from: "LynkInv", rows: [{ no: "SO-1002", state: this.t("so_o_confirmed") }, { no: "SO-1001", state: this.t("so_o_delivered") }] } : null) : null), shifts: (n) => this.c.shifts?.(n) ?? null });
  // ---- pages -------------------------------------------------------------------------------------------------------------------
  draw(page: string): string {
    if (this.X.convs.length) this.later.tick(this.now);
    if (!this.X.convs.length && page !== "cht_levels" && page !== "cht_queues" && page !== "cht_assistant") return this.empty(page);
    switch (page) {
      case "cht_board": return this.boardPage();
      case "cht_inbox": return this.inboxPage();
      case "cht_assistant": return `${this.top("cht_assistant")}${this.assistant.page()}${this.X.convs.length ? "" : `<div class="acl-acts">${this.btn("sample", "wf_load_sample")}</div>`}`;
      case "cht_people": return this.peoplePage();
      case "cht_queues": return this.queuesPage();
      case "cht_later": return this.laterPage();
      case "cht_levels": return this.levelsPage();
      default: return "";
    }
  }
  private boardPage(): string {
    if (this.work.big) return this.work.bigHtml();
    const b = this.X.board(this.now);
    const qs = b.queues.map((q) => [ccEsc(q.id === "standard" ? this.t("cc_queue_standard") : this.t(`cc_group_${q.name}`)), ccEsc(String(q.waiting)), ccEsc(String(q.offered)), ccEsc(this.t("sd_minutes", { n: q.longest })), ccEsc(String(q.atRisk)), ccEsc(String(q.missed))]);
    const ps = b.agents.map((a) => [ccEsc(this.who2(a.id)), `<strong>${ccEsc(a.custom ?? this.t(`cc_status_${a.status}`))}</strong>`, ccEsc(this.t("cc_load", { load: a.load, capacity: a.capacity }))]);
    const stuck = this.X.nobody(this.now).map((s) => { const c = this.X.conv(s.conv)!; return [`<strong>${ccEsc(this.t(`sd_ch_${c.channel}`))}</strong><br><span class="note">${ccEsc(this.nameOf(c))} · ${ccEsc(c.lang)}</span>`, ccEsc(this.t(`cc_nobody_${s.why}`)), `<span class="acl-acts">${this.btn(`open:${c.id}`, "sd_open", "link")}</span>`]; });
    const nobody = stuck.length ? this.section("cc_nobody", this.table(["sd_col_channel", "gr_col_reason", "of_col_action"], stuck), "cc_nobody_rule") : "";
    return `${this.top("cht_board")}<p>${ccEsc(this.t("cc_totals", { open: b.open, solved: b.solved }))}</p>${nobody}${this.lookList()}${this.knownPart()}${this.section("cc_queues", this.table(["cc_col_queue", "cc_col_waiting", "cc_col_offered", "cc_col_longest", "sd_sla_at_risk", "sd_sla_missed"], qs, [1, 2, 3, 4, 5]))}${this.section("cc_people", this.table(["sd_col_agent", "cc_col_status", "cc_col_load"], ps))}<div class="acl-acts">${this.btn("route", "cc_route", "primary")}${this.work.bigButton()}</div>`;
  }
  private inboxPage(): string {
    const X = this.X;
    const row = (c: Conversation): string[] => [
      `<strong>${ccEsc(this.t(`sd_ch_${c.channel}`))}</strong><br><span class="note">${ccEsc(this.nameOf(c))} · ${ccEsc(c.lang)}</span>${this.aboutOf(c)}${c.tags.length ? `<br><span class="note"><bdi>${c.tags.map((x) => ccEsc(this.tagWord(x))).join("</bdi> · <bdi>")}</bdi></span>` : ""}${this.begun.has(`${this.who}|${c.id}`) && this.open !== c.id ? `<br><span class="note">${ccEsc(this.t("cc_started"))}</span>` : ""}`,
      ccEsc(this.t(`sd_prio_${c.priority}`)), X.reply(c, this.now) ? this.level(X.reply(c, this.now)) : `<span class="note">${ccEsc(this.t("cc_nothing_due"))}</span>`,
      `${this.stateOf(c)}<br><span class="note">${ccEsc(this.with(c))}</span>`,
      `<span class="acl-acts">${this.btn(`open:${c.id}`, "sd_open", "link")}${this.canWrite() && c.state !== "solved" && c.state !== "closed" ? `<button class="secondary" aria-pressed="${this.picked.has(c.id)}" data-act="of:cc:pick:${ccEsc(c.id)}">${ccEsc(this.t(this.picked.has(c.id) ? "cc_picked" : "cc_pick"))}</button>` : ""}</span>`];
    const head = ["sd_col_channel", "of_col_priority", "cc_col_reply", "of_col_state", "of_col_action"];
    const all = X.convs.filter((c) => c.state !== "solved" && c.state !== "closed" && this.later.until(c.id, this.now) === null).map((c) => this.facts(c)), seen = dkOrder(all.filter((c) => dkInList(this.list, c, this.who)), this.sort), open = seen.map((x) => row(X.conv(x.id)!)); this.shownIds = seen.map((x) => x.id);
    const lists = `<div class="acl-form">${this.pick1("ccList", "list", "cc_f_which", DK_LISTS.map((l) => [l, `${this.t(CC_LISTS[l])} (${all.filter((c) => dkInList(l, c, this.who)).length})`] as [string, string]), this.list)}${this.pick1("ccSort", "sort", "cc_f_sort", DK_ORDERS.map((o) => [o, this.t(`cc_s_${o}`)] as [string, string]), this.sort)}</div>${this.many()}`;
    const done = X.convs.filter((c) => (c.state === "solved" || c.state === "closed") && !c.joined).map(row);
    const saved = X.savedFor(this.who).map((s) => [ccEsc(s.title), ccEsc(s.text), ccEsc(Object.keys(s.variants).join(", ")), ccEsc(this.t(s.owner === null ? "cc_sr_team" : "cc_sr_me")), ccEsc(String(s.uses)), X.maySave(this.who, s.id) ? (this.srDrop === s.id ? `<p>${ccEsc(this.t("cc_sr_sure"))}</p><span class="acl-acts">${this.btn("srgo", "gl_delete_record", "primary")}${this.btn("srno", "of_cancel", "link")}</span>` : `<span class="acl-acts">${this.btn(`srfix:${s.id}`, "bu_change")}${this.btn(`srdrop:${s.id}`, "gl_delete_record")}</span>`) : ccEsc(this.t("cc_sr_lead"))]);
    const long = (id: string, key: string, label: string): string => this.long(id, key, label, "sd_hint_saved_text");
    const fix = this.srFix ? `<div class="of-form"><div class="acl-form">${this.field("ccSrT", "srt", "sd_f_saved_title", "sd_hint_saved_title")}${long("ccSrX", "srx", "sd_f_saved_text")}${long("ccSrF", "srf", "cc_f_saved_fr")}</div><div class="acl-acts">${this.btn("srkeep", "acl_save", "primary")}${this.btn("srno", "of_cancel", "link")}</div></div>` : "";
    const add = `${this.srGrid().html(this.c.t, ccEsc, "of:cc:grid", this.srWhy)}<div class="acl-acts">${this.btn("addsaved", "acl_save", "primary")}</div>`;   // several saved replies at once, typed or pasted
    return `${this.top("cht_inbox")}${this.work.told()}${this.namedPart()}${this.open ? this.console(this.open) : ""}${this.finder()}${this.section("cc_conversations", lists + (open.length ? this.table(head, open) : this.none()))}${this.asideList()}${done.length ? this.section("cc_state_solved", this.table(head, done)) : ""}${this.section("sd_saved", (saved.length ? this.table(["sd_col_title", "sd_col_text", "cc_col_languages", "cc_sr_for", "cc_col_uses", "of_col_action"], saved, [4]) : this.none()) + fix + add, "cc_saved_rule")}${this.startPart()}${this.keysPart()}${this.coverPart()}`;
  }
  private shownIds: string[] = [];
  /** A chooser that works at once, without a button. */
  private pick1(id: string, key: string, label: string, opts: readonly [string, string][], v: string): string {
    return `<label class="of-field" for="${id}"><span>${ccEsc(this.t(label))}</span><select id="${id}" data-in="of:cc:${key}">${opts.map(([a, b]) => `<option value="${ccEsc(a)}"${a === v ? " selected" : ""}>${ccEsc(b)}</option>`).join("")}</select></label>`;
  }
  /** One step for every chosen chat: who has it, how urgent, a label, or its state. */
  private many(): string {
    if (!this.canWrite() || !this.shownIds.length) return "";
    const n = this.picked.size, steps: [string, string][] = [...this.team().map(([id, name]) => [`give-${id}`, this.t("cc_do_give", { name })] as [string, string]), ...CCV.priorities.map((p) => [`prio-${p}`, `${this.t("of_col_priority")}: ${this.t(`sd_prio_${p}`)}`] as [string, string]), ...(["pending", "on_hold", "solved"] as const).map((s) => [`state-${s}`, this.t(`cc_to_${s}`)] as [string, string]), ["label", this.t("cc_label_add")]];
    return `<div class="acl-acts">${this.btn("pickall", "acl_choose_all")}${n ? this.btn("picknone", "cc_pick_none") : ""}</div>${n ? `<div class="cc-many"><p role="status"><strong>${ccEsc(this.t("dp_chosen", { n }))}</strong></p><div class="acl-form">${this.select("ccDo", "do", "sch_note_do", steps)}${this.f["do"] === "label" ? this.field("ccDoLabel", "dolabel", "cw_label", "cc_label_eg") : ""}</div><div class="acl-acts">${this.btn("domany", "cc_do_all", "primary")}</div></div>` : ""}`;
  }
  private doMany(): void {
    const [k = "", v = ""] = (this.f["do"] || `give-${this.team()[0]?.[0] ?? ""}`).split("-"), X = this.X; let n = 0, m = 0, why = "";
    for (const id of [...this.picked]) {
      const r = k === "give" ? X.giveTo(id, v, this.who, this.now) : k === "prio" ? X.setPriority(id, v as CcPriority, this.who, this.now) : k === "label" ? X.addLabel(id, this.f["dolabel"] ?? "", this.who) : X.setState(id, v as CcState, this.who, this.now);
      if (r.ok) { n++; this.picked.delete(id); } else { m++; why = r.why ?? ""; }                     // what could not be done stays chosen
    }
    const text = this.t("cc_ok_many", { n, m }); this.note = m ? { ok: false, text: `${text} ${this.deskWhy(why)}` } : { ok: true, text }; if (!m) this.f["dolabel"] = "";
  }
  private deskWhy(why: string): string { return why === "label" ? this.t("cc_why_label", { n: CCV.desk.label_chars, m: CCV.desk.labels_max }) : why === "too_late" ? this.t("ch_fix_late", { n: CC_FIX.fix_minutes }) : why === "answered" ? this.t("ch_fix_answered") : this.t(this.whyWord(why)); }
  /** Who has this chat, how urgent it is, and its labels. */
  private carry(c: Conversation): string {
    const may = this.canWrite(), live = c.state !== "solved" && c.state !== "closed";
    const labels = `${c.tags.length ? `<p>${c.tags.map((t, i) => `<bdi>${ccEsc(this.tagWord(t))}</bdi>${may ? ` <button class="link" data-act="of:cc:unlabel:${i}" aria-label="${ccEsc(`${this.t("of_grid_remove_short")}: ${t}`)}">${ccEsc(this.t("of_grid_remove_short"))}</button>` : ""}`).join(" · ")}</p>` : ""}`;
    if (!may) return labels;
    const props = this.work.proposed(c);
    return `${live ? `<div class="acl-form">${this.pick1("ccHas", "has", "cc_has", [...(c.assignee && c.assignee !== IN_ASSISTANT ? [] : [["", this.with(c)] as [string, string]]), ...this.team()], c.assignee ?? "")}${this.pick1("ccPrio", "prio", "of_col_priority", CCV.priorities.map((p) => [p, this.t(`sd_prio_${p}`)] as [string, string]), c.priority)}</div>${c.assignee === this.who ? "" : `<div class="acl-acts">${this.btn("take", "cc_take")}</div>`}` : ""}${labels}${props}<div class="acl-form">${this.field("ccLabel", "label", "cc_label_add", "cc_label_eg")}</div><div class="acl-acts">${this.btn("label", "cc_label_add")}</div>`;
  }
  /** Saved replies are added several at once in the shared editable table (typed or pasted from a spreadsheet); each row is
   *  checked by the inbox's own rules on Save and a row with a problem stays with its reason. */
  private sr = new DataGrid("sr", [], 0); srWhy: (string | null)[] = [];
  private srCols(): GridCol[] {
    return [{ key: "title", label: "sd_f_saved_title", kind: "text", hint: "sd_hint_saved_title" }, { key: "text", label: "sd_f_saved_text", kind: "text", hint: "sd_hint_saved_text" },
      { key: "fr", label: "cc_f_saved_fr", kind: "text" },
      { key: "then", label: "cc_f_then", kind: "choice", options: [["", this.t("cc_then_keep")], ["pending", this.t("cc_state_pending")], ["solved", this.t("cc_state_solved")]] },
      { key: "for", label: "cc_sr_for", kind: "choice", options: [["", this.t("cc_sr_me")], ...(this.X.agent(this.who)?.role === "lead" ? [["team", this.t("cc_sr_team")] as [string, string]] : [])] }];
  }
  private srGrid(): DataGrid {
    const g = new DataGrid("sr", this.srCols(), 0);
    g.rows = this.sr.rows.length ? this.sr.rows : [{ title: "", text: "", fr: "", then: "" }, { title: "", text: "", fr: "", then: "" }];
    (g as unknown as { pasted: string }).pasted = (this.sr as unknown as { pasted: string }).pasted ?? "";
    this.sr = g; return g;
  }
  private saveSaved(): void {
    const g = this.srGrid(), rows = g.filled(), keep: Record<string, string>[] = [], why: string[] = [];
    if (!rows.length) { this.said({ ok: false, why: "empty" }, ""); return; }
    let good = 0;
    for (const r of rows) {
      const fr = (r["fr"] ?? "").trim(), res = this.X.addSaved((r["title"] ?? "").trim(), (r["text"] ?? "").trim(), { owner: r["for"] === "team" && this.X.agent(this.who)?.role === "lead" ? null : this.who, state: (r["then"] || null) as CcState | null, variants: fr ? { fr } : {} });
      if (res.ok) good++; else { keep.push(r); why.push(this.whyWord(res.why ?? "empty")); }
    }
    g.rows = keep; if (!keep.length) g.reset(2); this.srWhy = why;
    this.note = why.length ? { ok: false, text: `${good ? `${this.t("acl_rows_saved", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: why.length })}` } : { ok: true, text: this.t("acl_rows_saved", { n: good }) };
  }
  private get reads(): CrDoor | undefined { return this.c.read ?? (this.sampleOn ? (text, from, to) => CC_READS[`${from}>${to}>${text}`] : undefined); }
  private look(): ChatLook { return { t: this.t, icon: (id) => this.c.icon(id), chip: this.c.chip ?? (() => ""), clock: (at) => ccHhmm(at + this.later.offset(at)), words: (x) => chatStyled(x, this.c.words ?? ccEsc) }; }
  private threadView(id: string, msgs: ChatMsg[]): ThreadView { return { id, kind: "customer_business", title: this.t("cc_console"), side: "internal", msgs, online: true, teamView: true, reader: "business", draft: "", draftHint: "", act: CC_CH }; }
  /** One message for the shared chat part (CHAT IDENTITY 119): the reader's own on their side, a colleague as 'Name · Business', the business's own assistant marked as not a person. */
  private chatMsg(m: InMessage): ChatMsg {
    const X = this.X, business = this.c.business?.() || CC_BUSINESS, helper = m.author === IN_ASSISTANT, mine = !m.fromCustomer && m.author === this.who;
    const lang = this.c.lang?.() ?? "en", from = X.conv(m.conv)?.lang ?? lang, got = m.fromCustomer ? crRead(m.text, from, lang, this.reads, { original: this.originals.has(m.id), online: this.c.online?.() ?? true }) : null, name = crLang(from, lang);
    const sure = got?.state === "translated" || got?.state === "original";
    const read = !got || got.state === "own" ? "" : sure ? `<span class="cc-read"><span class="ch-note">${ccEsc(`${got.state === "original" ? "" : `${this.t("cw_translation")} · `}${name}`)}</span><button class="secondary" data-act="of:cc:orig:${ccEsc(m.id)}">${ccEsc(this.t(got.state === "original" ? "cw_translation" : "show_original"))}</button></span>` : `<span class="ch-note">${ccEsc(this.t(got.state === "failed" ? "could_not_translate" : "will_translate_online"))}</span>`;
    const v = this.veil(m, got?.text), eye = v.kind ? `<span class="cc-read"><button class="secondary" data-act="of:cc:${v.covered ? "show" : "hide"}:${ccEsc(m.id)}">${ccEsc(this.t(v.covered ? "cc_cv_show" : "cc_cv_hide"))}</button>${this.canCall(m.conv) ? `<button class="secondary" data-act="of:cc:tolead">${ccEsc(this.t("cc_cv_lead"))}</button>` : ""}${this.canWrite() ? `<button class="secondary" data-act="of:cc:nothurt:${ccEsc(m.id)}">${ccEsc(this.t("ch_rude_not"))}</button>` : ""}</span>` : "";
    const note = m.fromCustomer ? `${this.t("sd_from_customer")} · ${m.answeredBy ? this.t("cc_answered_by", { name: this.who2(X.messages.find((x) => x.id === m.answeredBy)?.author ?? "") }) : this.t("cc_not_answered")}` : m.kind === "note" ? this.t("sd_note_only_team") : "";
    const pin = (X.pins.get(m.conv) ?? []).some((p) => p.msg === m.id) ? "" : `<button class="secondary" data-act="of:cc:pin:${ccEsc(m.id)}">${ccEsc(this.t("cc_pin"))}</button>`, live = !["solved", "closed"].includes(X.conv(m.conv)?.state ?? ""), reply = this.canWrite() && live && m.kind === "public" ? `<button class="secondary" data-act="of:cc:reply:${ccEsc(m.id)}">${ccEsc(this.t("cc_reply"))}</button>` : "", part = X.agent(this.who)?.role === "lead" && m.text ? `<button class="secondary" data-act="of:cc:part:${ccEsc(m.id)}">${ccEsc(this.t("cc_hide"))}</button>` : "", files = m.files?.length ? `<span class="cc-files">${m.files.map((x) => this.fileHtml(this.kept.get(x.id) ?? { ...x, src: "", ratio: "" })).join("")}</span>` : "", use = `<button class="secondary" data-act="of:cc:use:${ccEsc(m.id)}">${ccEsc(this.t(this.c.bill ? "cc_task_or_bill" : "cc_task_make"))}</button>`;
    const own = X.said(m, this.who), fix = dkFixWhy(own, "x", this.now, CC_FIX) === "", back = dkBackWhy(own, this.now, CC_FIX) === "";
    if (m.removed) return { id: m.id, author: helper ? "assistant" : "business", out: mine, text: this.t("ch_removed"), at: m.at, state: "accepted", removed: true, times: { sent: m.at }, from: { name: this.who2(m.author), business, ownAssistant: helper } };
    const change = fix || back ? `${fix ? `<button class="secondary" data-act="of:cc:fix:${ccEsc(m.id)}">${ccEsc(this.t("ch_fix"))}</button>` : ""}${back ? `<button class="secondary" data-act="of:cc:back1:${ccEsc(m.id)}">${ccEsc(this.t("ch_take_back"))}</button>` : ""}` : "";
    return { id: m.id, author: m.fromCustomer ? "customer" : helper ? "assistant" : "business", out: mine, text: v.covered ? this.t("cc_cv_text", { kind: this.t(CC_VEIL[v.kind] ?? "ag_harm_threat") }) : got?.text ?? m.text, at: m.at, state: "accepted", edited: !!m.edited, ...(m.replyTo ? { replyTo: m.replyTo } : {}), times: { sent: m.at, ...(m.edited ? { edited: m.edited } : {}) },
      ...(m.fromCustomer ? {} : { from: { name: this.who2(m.author), business, ownAssistant: helper } }), noteHtml: `${files}${v.covered ? "" : read}${eye}${note ? `<span class="ch-note">${ccEsc(note)}</span>` : ""}${v.covered ? "" : `<span class="cc-read">${reply}${change}${pin}${use}${part}</span>`}` };
  }
  /** May this person ask a lead to take the chat over? */
  private canCall(conv: string): boolean { const c = this.X.conv(conv); return this.X.agent(this.who)?.role === "agent" && !!c && c.state !== "solved" && c.state !== "closed"; }
  /** The covering: what it does, each person's own choice, and the business's own words (a lead's to change). */
  private coverPart(): string {
    const on = this.cover.on(this.who); this.f["cover"] ??= this.cover.own.join("\n"); this.f["mnauto"] ??= this.cover.auto ? "yes" : "no"; this.f["mnn"] ??= String(this.cover.warnings); this.f["mnmin"] ??= String(this.cover.pause);
    return this.section("cc_cv_title", `<div class="acl-acts">${this.btn(on ? "cvoff" : "cvon", on ? "cc_cv_off" : "cc_cv_on")}</div>${this.X.agent(this.who)?.role === "lead" ? `<div class="acl-form">${this.select("ccMnAuto", "mnauto", "cc_mn_auto", [["yes", this.t("acl_yes")], ["no", this.t("acl_no")]])}${this.select("ccMnN", "mnn", "cc_mn_f_n", [...MANNERS.warnings].sort().map((n) => [String(n), String(n)] as [string, string]))}${this.select("ccMnMin", "mnmin", "cc_mn_f_min", MANNERS.pause_minutes.map((n) => [String(n), String(n)] as [string, string]))}${this.area("ccCover", "cover", "cc_cv_own", "cc_cv_own_eg")}</div><div class="acl-acts">${this.btn("cvwords", "acl_save", "primary")}</div>` : ""}`, "cc_cv_rule");
  }
  /** What the team keeps at the top of this chat; the customer never sees it. */
  private pinned(conv: string): string {
    const ps = this.X.pins.get(conv) ?? []; if (!ps.length) return "";
    return `<div class="of-sample cc-pins"><div><strong>${ccEsc(this.t("cc_pinned"))}</strong>${ps.map((p) => { const m = this.X.of(conv).find((x) => x.id === p.msg)!; return `<p><bdi>${ccEsc(this.shown(m))}</bdi><br><small>${ccEsc(this.who2(p.by))} · ${ccEsc(ccHhmm(p.at))}</small></p><div class="acl-acts">${this.btn(`unpin:${p.msg}`, "cc_unpin", "link")}</div>`; }).join("")}</div></div>`;
  }
  /** Find a chat: words, a customer, a month, a channel, a state. A result opens the chat at the message. */
  private finder(): string {
    const f = this.f, X = this.X, lang = this.c.lang?.() ?? "en", q = (f["find"] ?? "").trim(), any = q || f["findch"] || f["findst"];
    const form = `<div class="acl-form">${this.field("ccFind", "find", "cw_search", "cw_search_eg")}${this.select("ccFindCh", "findch", "sd_col_channel", [["", this.t("cc_any")], ...this.chans()])}${this.select("ccFindSt", "findst", "of_col_state", [["", this.t("cc_any")], ...(["open", "pending", "on_hold", "solved", "closed"] as const).map((s) => [s, this.t(`cc_state_${s}`)] as [string, string])])}</div><div class="acl-acts">${this.btn("find", "sk_find_go", "primary")}${this.asked ? this.btn("findoff", "cc_find_off") : ""}</div>`;
    let out = "";
    if (this.asked && any) {
      const w = owAsk(q, lang), all = findInInbox(X, this.who, { ...w, channel: f["findch"] ?? "", state: f["findst"] ?? "", lang }, (o) => this.orgName(o)), most = CHAT_WORLD.team.find.max, pairs = CA_PAIRS.test(lang), day = new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
      const line = (text: string): string => {                                  // the words that were asked for stand out, and a long message starts near the first of them
        const ps = text.split(/(\s+)/), hit = ps.map((p) => !pairs && [...caTokens(p, lang)].some((x) => w.words.some((y) => cfFits(y, x, false)))), first = Math.max(0, hit.indexOf(true) - 8), part = ps.slice(first, first + 40);
        return `${first ? "… " : ""}${part.map((p, i) => hit[first + i] ? `<mark>${ccEsc(p)}</mark>` : ccEsc(pairs ? p.slice(0, 160) : p)).join("")}${first + 40 < ps.length ? " …" : ""}`;
      };
      out = all.length ? `<ul class="of-list cc-found" role="list">${all.slice(0, most).map((h) => { const c = X.conv(h.conv)!, m = X.staffView(h.conv).find((x) => x.id === h.msg)!; return `<li><p><strong><bdi>${ccEsc(this.nameOf(c))}</bdi></strong> · ${ccEsc(this.t(`sd_ch_${c.channel}`))} · ${ccEsc(this.t(`cc_state_${c.state}`))} · ${ccEsc(day.format(new Date(h.at * 60_000)))}</p><p dir="auto">${m.kind === "note" ? `<span class="note">${ccEsc(this.t("sd_note_only_team"))}</span> ` : ""}${line(this.shown(m))}</p>${h.n > 1 ? `<p class="note">${ccEsc(this.t("cc_find_in", { n: h.n }))}</p>` : ""}<div class="acl-acts">${this.btn(`hit:${h.conv}:${h.msg}`, "sd_open", "link")}</div></li>`; }).join("")}</ul>${all.length > most ? `<p class="note">${ccEsc(this.t("cc_find_many", { n: most }))}</p>` : ""}` : `<p class="note">${ccEsc(this.t("of_no_match"))}</p>`;
    }
    return this.section("cw_search", `${form}<div role="status">${out}</div>${this.ownLists(!!(this.asked && any))}`, "cc_find_rule");
  }
  /** Searches a person kept under a name of their own; nobody else sees them. */
  private ownLists(asked: boolean): string {
    const mine = this.X.listsFor(this.who), rows = mine.map((l) => [`<strong><bdi>${ccEsc(l.name)}</bdi></strong>`, `<span class="acl-acts">${this.btn(`mylist:${l.id}`, "sd_open", "link")}${this.btn(`nolist:${l.id}`, "of_grid_remove_short", "link")}</span>`]);
    const keep = asked ? `<div class="acl-form">${this.field("ccListName", "listname", "cc_list_name", "cc_list_eg")}</div><div class="acl-acts">${this.btn("keeplist", "cc_list_save")}</div>` : "";
    return keep || rows.length ? `<h3>${ccEsc(this.t("cc_list_title"))}</h3><p class="note">${ccEsc(this.t("cc_list_rule"))}</p>${rows.length ? this.table(["ca_f_title", "of_col_action"], rows) : ""}${keep}` : "";
  }
  private bytes = (n: number): string => chatBytes(n, this.c.lang?.() ?? "en");
  private fileHtml(f: Pick<ChatFile, "kind" | "name" | "size" | "src" | "ratio">): string { return chatFileHtml(f, { photo: this.t("cc_photo_word"), bytes: this.bytes, esc: ccEsc }); }
  /** A photo or a file for the answer, looked at on the device first (ts/src/chatfiles.ts). It goes with the next answer. */
  async take(f: ChatFileIn, again?: PictureAgain): Promise<void> {
    const at = this.open; this.bad = ""; if (this.going.length >= CCV.desk.files_max) { this.bad = this.t("cc_why_files", { n: CCV.desk.files_max }); return; }
    const r = await readChatFile(`cc-f${++this.fileNo}`, f, "staff", again); if (at !== this.open) return;
    if ("file" in r) { this.going.push(r.file); this.adding = ""; } else this.bad = r.why === "too_big" ? this.t("cc_big", { n: r.most }) : this.t("cc_refused");
  }
  /** What goes with the answer: the message it is about, its photos and files, and the ways to add one. */
  private withAnswer(c: Conversation): string {
    const q = this.X.of(c.id).find((m) => m.id === this.replyTo && !m.removed), pick = (word: string, accept: string): string => `<label class="secondary oc-pick"><span>${ccEsc(this.t(word))}</span><input type="file"${accept ? ` accept="${accept}"` : ""} data-file="of:cc:file"></label>`;
    return `${q ? `<div class="of-sample"><div><p><strong>${ccEsc(this.t("ch_reply_to"))}</strong> <bdi>${ccEsc([...(this.shown(q) || this.t("cc_photo_word"))].slice(0, 120).join(""))}</bdi></p><div class="acl-acts">${this.btn("noreply", "of_cancel", "link")}</div></div></div>` : ""}${this.bad ? noticeHtml(this.t, { level: "error", text: this.bad, how: this.t("cc_other") }) : ""}${this.going.map((f, i) => `<div class="oc-box oc-chosen">${f.kind === "photo" ? this.fileHtml(f) : uploadHtml(f.name, 0, "queued", this.t)}${this.btn(`nofile:${i}`, "of_grid_remove_short")}</div>`).join("")}${this.adding === "files" ? `<div class="oc-box" role="group" aria-label="${ccEsc(this.t("ch_attach"))}"><div class="acl-acts">${pick("cc_photo", "image/png,image/jpeg,image/webp")}${pick("cc_file", "")}${this.btn("signs", "cc_signs")}</div><p class="note">${ccEsc(this.t("cc_place_off"))}</p></div>` : ""}${this.adding === "signs" ? chatSignsHtml(this.t, ccEsc, "cc_", "of:cc:sign") : ""}`;
  }
  /** Another chat of the same customer goes into this one. */
  private joinPart(c: Conversation): string {
    if (!this.canWrite() || c.state === "solved" || c.state === "closed" || !c.customer) return "";
    const day = (at: number): string => this.at(at), others = this.X.convs.filter((x) => dkJoinWhy(c, x) === "").map((x) => [x.id, `${this.t(`sd_ch_${x.channel}`)} · ${day(x.last)} · ${this.t(`cc_state_${x.state}`)}`] as [string, string]);
    return others.length ? `<div class="acl-form">${this.select("ccJoin", "join", "cc_join_title", others)}</div><p class="note">${ccEsc(this.t("cc_join_note"))}</p><div class="acl-acts">${this.btn("join", "cc_join")}</div>` : "";
  }
  /** A lead hides a sensitive part of one message for good. */
  private hidePart(c: Conversation): string {
    const m = this.X.of(c.id).find((x) => x.id === this.hiding); if (!m || this.X.agent(this.who)?.role !== "lead") return ""; const now = this.showing; this.showing = false;
    return `<section class="of-form"${now ? " data-ch-show" : ""}><h2>${ccEsc(this.t("cc_hide"))}</h2><p><bdi>${ccEsc(m.text)}</bdi></p><div class="acl-form">${this.field("ccPart", "part", "cc_hide_part", "4821")}${this.select("ccPartWhy", "partwhy", "gr_col_reason", CCV.desk.hide_reasons.map((x) => [x, this.t(`cc_h_${x}`)] as [string, string]))}</div><div class="acl-acts">${this.btn("hidepart", "cc_hide", "primary")}${this.btn("nopart", "of_cancel", "link")}</div></section>`;
  }
  /** One chat as a paper of its own: what the team sees, notes marked. */
  private copyDoc(c: Conversation): OutDoc {
    const rows = this.X.staffView(c.id).map((m) => [this.at(m.at), m.fromCustomer ? this.nameOf(c) : this.who2(m.author), [m.kind === "note" ? this.t("sd_note_only_team") : "", m.removed ? this.t("ch_removed") : dkPlain(this.shown(m)), ...(m.files ?? []).map((x) => x.name)].filter(Boolean).join(" · ")]), lang = this.c.lang?.() ?? "en";
    return { title: this.nameOf(c), about: [`${this.t(`sd_ch_${c.channel}`)} · ${this.t(`cc_state_${c.state}`)}`], sections: [{ heading: this.t("cc_console"), table: { head: [this.t("sd_col_when"), this.t("acl_f_from"), this.t("gw_fld_message")], rows } }], lang, dir: (typeof document !== "undefined" ? document.querySelector<HTMLElement>("[dir=rtl]") : null) ? "rtl" : "ltr", file: `${this.nameOf(c)} ${this.at(c.opened, false)}` };
  }
  /** What fits while a person writes: saved replies after "/", colleagues after "@". Drawn again on each letter without touching the box. */
  private asks(before: string): string {
    const q = this.fixing ? null : chatAsk(before); if (!q) return "";
    const all = q.sign === "/" ? this.X.savedFor(this.who).map((s) => ({ id: s.id, name: s.title, more: s.text })) : this.X.agents.filter((a) => !a.gone && a.id !== this.who).map((a) => ({ id: a.id, name: this.who2(a.id) }));
    const fit = chatFits<{ id: string; name: string; more?: string }>(all, q.words); if (!all.length || (!fit.length && !q.words)) return "";
    return fit.length ? `<div class="acl-acts" role="group" aria-label="${ccEsc(this.t(q.sign === "/" ? "sd_saved" : "of_col_who"))}">${fit.map((x) => `<button class="secondary" data-act="of:cc:ask:${ccEsc(x.id)}"><bdi>${ccEsc(x.name)}</bdi></button>`).join("")}</div>${q.sign === "@" ? `<p class="note">${ccEsc(this.t("cc_ask_note"))}</p>` : ""}` : `<p class="note">${ccEsc(this.t("cc_ask_none"))}</p>`;
  }
  /** The state in words: the business's own name first, with the state behind it. */
  private stateOf(c: Conversation): string { const own = this.X.states.find((s) => s.id === c.own), s = ccEsc(this.t(`cc_state_${c.state}`)); return own ? `<bdi>${ccEsc(own.name)}</bdi> (${s})` : s; }
  /** The clock where the customer is, when it is known, and whether it is night there. The place itself is not shown. */
  private theirTime(c: Conversation): string {
    const zone = this.c.zone?.(c.customer) || (this.sampleOn ? CC_ZONES[c.org] : "") || ""; if (!zone) return "";
    try {
      const f = (o: Intl.DateTimeFormatOptions, l: string): string => new Intl.DateTimeFormat(l, { ...o, timeZone: zone }).format(new Date(this.now * 60_000)), h = Number(f({ hour: "2-digit", hourCycle: "h23" }, "en"));
      return `<p class="note">${ccEsc(this.t("cc_time", { time: f({ weekday: "short", hour: "2-digit", minute: "2-digit" }, this.c.lang?.() ?? "en") }))}${h < 7 || h >= 21 ? ` ${ccEsc(this.t("cc_time_night"))}` : ""}</p>`;
    } catch { return ""; }
  }
  /** Where a customer is, while they share it: only who answers this chat sees it, and it is gone here the moment the time is over or the customer stops. */
  private places = new Map<string, { at: LocPlace; ends: number; over: boolean }>(); private placeMap: PageMap | null = null;
  private placeOf(conv: string): { at: LocPlace; ends: number; over: boolean } | undefined { const p = this.places.get(conv); if (p && !p.over && this.now >= p.ends) { p.over = true; p.at = [0, 0]; } return p; }
  /** The customer's own device tells it, and tells when it stopped (ends 0). */
  shares(conv: string, at: LocPlace, ends: number): void { const p = this.places.get(conv); if (ends <= this.now) { if (p) { p.over = true; p.at = [0, 0]; } return; } this.places.set(conv, { at, ends, over: false }); }
  private theirPlace(c: Conversation): string {
    const p = this.placeOf(c.id); if (!p || (c.assignee !== this.who && this.X.agent(this.who)?.role !== "lead")) return "";
    if (p.over) return `<p class="note">${ccEsc(this.t("cc_pl_over"))}</p>`;
    this.placeMap ??= new PageMap((k, v) => this.t(k, v), "ccPlace", () => { const o = this.X.conv(this.open), q = o && this.placeOf(o.id); return !o || !q || q.over ? null : { label: this.t("cc_pl_title"), act: "of:cc:spot", items: [{ id: "c1", at: q.at, text: this.nameOf(o), name: this.nameOf(o), on: false }] }; });
    return `<h3>${ccEsc(this.t("cc_pl_title"))}</h3><p class="note">${ccEsc(this.t("cc_pl_rule", { time: this.at(p.ends) }))}</p>${this.placeMap.html()}`;
  }
  /** What this customer wrote about before, newest first, with the way there. */
  private earlier(c: Conversation): string {
    const old = this.X.convs.filter((x) => x.id !== c.id && c.customer && x.customer === c.customer && !x.joined).sort((a, b) => b.last - a.last).slice(0, 5); if (!old.length) return "";
    return `<h3>${ccEsc(this.t("cc_earlier"))}</h3>${this.table(["sd_col_when", "gw_fld_message", "of_col_state", "of_col_action"], old.map((x) => { const m = this.X.of(x.id).find((y) => y.fromCustomer && !y.removed); return [ccEsc(this.at(x.last)), `<bdi>${ccEsc(m ? [...dkPlain(this.shown(m))].slice(0, 80).join("") : "")}</bdi>`, this.stateOf(x), this.btn(`open:${x.id}`, "sd_open", "link")]; }))}`;
  }
  /** The way the answer goes out: only ways this customer has used themself. */
  private way(c: Conversation): string { const w = this.X.ways(c.id); return w.length < 2 ? "" : this.select("ccWay", "way", "cc_way", w.map((x) => [x, this.t(`sd_ch_${x}`)] as [string, string]).sort((a) => (a[0] === c.channel ? -1 : 0))); }
  /** A word written twice, or a name that is nearly right: said under the box, mended with one press. */
  private look1(text: string): ReturnType<typeof chatSlips> { const c = this.X.conv(this.open); return c ? chatSlips(text, [this.nameOf(c), this.c.business?.() || CC_BUSINESS, ...this.X.agents.map((a) => this.who2(a.id))], c.lang) : []; }
  private slips(text: string): string { return this.look1(text).slice(0, 3).map((s) => `<div class="cc-slip"><span>${ccEsc(this.t(s.kind === "twice" ? "cc_look_twice" : "cc_look_name", { word: s.kind === "twice" ? s.was : s.put }))}</span><button class="secondary" data-act="of:cc:mend:${s.at}">${ccEsc(this.t("cc_look_fix"))}</button></div>`).join(""); }
  /** The business writes first, to somebody who wrote to it before. */
  private startPart(): string {
    if (!this.canWrite()) return ""; const X = this.X, seen = new Map<string, Conversation>(); for (const c of X.convs) if (c.customer && X.of(c.id).some((m) => m.fromCustomer)) seen.set(c.customer, c); if (!seen.size) return "";
    const to = seen.get(this.f["stwho"] ?? "") ?? [...seen.values()][0]!, ways = X.ways(to.id).filter((w) => w !== "phone");
    return this.section("cc_start", `<div class="acl-form">${this.select("ccStWho", "stwho", "of_customer", [...seen.values()].map((c) => [c.customer, this.nameOf(c)] as [string, string]))}${this.select("ccStWay", "stway", "cc_way", ways.map((w) => [w, this.t(`sd_ch_${w}`)] as [string, string]))}${this.long("ccStText", "sttext", "cc_start_first", "sd_hint_answer")}</div><div class="acl-acts">${this.btn("start", "cc_start", "primary")}</div>`, "cc_start_rule");
  }
  private long(id: string, key: string, label: string, hint: string): string { return `<label class="of-field cc-box" for="${id}"><span>${ccEsc(this.t(label))}</span><textarea id="${id}" class="of-note" rows="3" maxlength="4000" data-in="of:cc:f:${key}" data-draft placeholder="${ccEsc(this.t("of_grid_eg", { x: this.t(hint) }))}">${ccEsc(this.f[key] ?? "")}</textarea></label>`; }
  /** The business's own names for the states, and its opening days. Only a lead changes them. */
  private ownStates(): string {
    const X = this.X, lead = X.agent(this.who)?.role === "lead", rows = X.states.map((s) => [`<bdi>${ccEsc(s.name)}</bdi>`, ccEsc(this.t(`cc_state_${s.base}`)), lead ? this.btn(`stdrop:${s.id}`, "gl_delete_record") : ""]);
    return this.section("cc_st_own", `${rows.length ? this.table(["cc_st_name", "cc_st_base", ...(lead ? ["of_col_action"] : [])], rows.map((r) => (lead ? r : r.slice(0, 2)))) : ""}${lead ? `<div class="acl-form">${this.field("ccStN", "stname", "cc_st_name", "cc_st_eg")}${this.select("ccStB", "stbase", "cc_st_base", (["open", "pending", "on_hold", "solved"] as const).map((s) => [s, this.t(`cc_state_${s}`)] as [string, string]))}</div><div class="acl-acts">${this.btn("stadd", "acl_save", "primary")}</div>` : `<p class="note">${ccEsc(this.t("cc_sr_lead"))}</p>`}`, "cc_st_own_rule");
  }
  private days: number[] | null = null; private shut: string[] | null = null;
  private hoursPart(): string {
    const cal = this.X.calendars[0]!, lead = this.X.agent(this.who)?.role === "lead", lang = this.c.lang?.() ?? "en", zone = this.c.ownZone?.() ?? "", two = (n: number): string => `${String(Math.floor(n / 60) % 24).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
    const name = (d: number, long = false): string => new Intl.DateTimeFormat(lang, { weekday: long ? "long" : "short", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, d))), day = (h: string): string => new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${h}T00:00:00Z`));
    const days = this.days ?? cal.days, shut = this.shut ?? cal.holidays, always = cal.open === 0 && cal.close === 1440 && cal.days.length === 7, clock = (id: string, key: string, label: string, v: string): string => `<label class="of-field" for="${id}"><span>${ccEsc(this.t(label))}</span><input type="time" id="${id}" placeholder="08:00" data-in="of:cc:f:${key}" value="${ccEsc(this.f[key] ?? v)}"></label>`;
    const now = `<p><strong>${always ? ccEsc(this.t("cc_hrs_always")) : `${ccEsc(cal.days.map((d) => name(d)).join(", "))} · <span dir="ltr">${two(cal.open)}\u2013${cal.close === 1440 ? "24:00" : two(cal.close)}</span>`}</strong></p>`;
    const list = `${shut.length ? `<ul class="cc-shut" data-order="fixed" data-why="time_size">${shut.map((h, i) => `<li>${ccEsc(day(h))}${lead ? ` ${this.btn(`shutno:${i}`, "of_grid_remove_short", "link")}` : ""}</li>`).join("")}</ul>` : ""}`;
    const form = `<div class="acl-acts" role="group" aria-label="${ccEsc(this.t("cc_hrs"))}">${[1, 2, 3, 4, 5, 6, 7].map((d) => `<button class="secondary" aria-pressed="${days.includes(d)}" data-act="of:cc:day:${d}">${ccEsc(name(d, true))}</button>`).join("")}</div><div class="acl-form">${clock("ccHo", "hopen", "cc_hrs_open", always ? "08:00" : two(cal.open))}${clock("ccHc", "hclose", "cc_hrs_close", always ? "18:00" : cal.close === 1440 ? "00:00" : two(cal.close))}<label class="of-field" for="ccHd"><span>${ccEsc(this.t("bo_closed_on"))}</span><input type="date" id="ccHd" placeholder="2027-12-31" data-in="of:cc:f:shut" value="${ccEsc(this.f["shut"] ?? "")}"></label></div><div class="acl-acts">${this.btn("shutadd", "cc_hrs_add")}</div>`;
    return this.section("cc_hrs", `${now}${lead ? form : ""}${list ? `${lead ? "" : `<p>${ccEsc(this.t("bo_closed_on"))}</p>`}${list}` : ""}${zone ? `<p class="note">${ccEsc(this.t("cc_hrs_zone", { zone }))}</p>` : ""}${lead ? `<div class="acl-acts">${this.btn("hours", "acl_save", "primary")}${always ? "" : this.btn("hoursall", "cc_hrs_always")}</div>` : `<p class="note">${ccEsc(this.t("cc_sr_lead"))}</p>`}`, "cc_hrs_rule");
  }
  private hoursAct(k: string, v: string): void {
    const X = this.X, f = this.f, cal = X.calendars[0]!; if (X.agent(this.who)?.role !== "lead") { this.said({ ok: false, why: "role" }, ""); return; }
    const mins = (x: string): number => { const m = /^(\d{2}):(\d{2})$/.exec(x); return m ? Number(m[1]) * 60 + Number(m[2]) : -1; }, always = cal.open === 0 && cal.close === 1440;
    if (k === "day") { const d = Number(v), was = this.days ?? [...cal.days]; this.days = (was.includes(d) ? was.filter((x) => x !== d) : [...was, d]).sort((a, b) => a - b); }
    else if (k === "shutadd") { const day = f["shut"] ?? ""; if (ccDay(day) === null) { this.note = { ok: false, text: this.t("cc_why_holidays") }; return; } this.shut = [...new Set([...(this.shut ?? cal.holidays), day])].sort(); f["shut"] = ""; }
    else if (k === "shutno") this.shut = [...(this.shut ?? cal.holidays)].filter((_, i) => i !== Number(v));
    else {
      const own = this.c.ownZone?.() ?? "", z = own ? bizZone(own, this.now) : { offset: cal.offset, changes: cal.changes ?? [] }, all = k === "hoursall", close = mins(f["hclose"] ?? (always ? "18:00" : ccHhmm(cal.close % 1440).slice(11)));
      const r = X.setHours(this.who, { ...z, days: all ? [1, 2, 3, 4, 5, 6, 7] : (this.days ?? cal.days), open: all ? 0 : mins(f["hopen"] ?? (always ? "08:00" : ccHhmm(cal.open).slice(11))), close: all || close === 0 ? 1440 : close, holidays: this.shut ?? cal.holidays });
      this.note = r.ok ? { ok: true, text: this.t("fw_ok_saved") } : { ok: false, text: this.t(["days", "hours", "holidays"].includes(r.why ?? "") ? `cc_why_${r.why}` : "sd_why_state") }; if (r.ok) { this.days = this.shut = null; delete f["hopen"]; delete f["hclose"]; }
    }
  }
  /** The box as it stands on the screen: its words and what is chosen in it. */
  private boxNow(): { text: string; a: number; b: number } {
    const el = typeof document !== "undefined" ? (document.getElementById("ccText") as HTMLTextAreaElement | null) : null, text = this.f["text"] ?? "", same = el && el.value === text;
    return { text, a: same ? el.selectionStart ?? text.length : text.length, b: same ? el.selectionEnd ?? text.length : text.length };
  }
  private boxSet(x: { text: string; a: number; b: number }): void {
    this.f["text"] = x.text; if (typeof document === "undefined") return;
    setTimeout(() => { const el = document.getElementById("ccText") as HTMLTextAreaElement | null; if (el) { el.focus?.(); el.setSelectionRange?.(x.a, x.b); } }, 0);
  }
  /** A saved reply or a colleague's name takes the place of what was typed after the sign. */
  private asked1(id: string): void {
    const x = this.boxNow(), before = x.text.slice(0, x.a), q = chatAsk(before); if (!q) return;
    const s = q.sign === "/" ? this.X.savedFor(this.who).find((r) => r.id === id) : undefined, lang = this.X.conv(this.open)?.lang ?? "", put = q.sign === "/" ? (s ? s.variants[lang] || s.text : "") : `@${this.who2(id)} `; if (!put) return;
    const head = before.slice(0, before.length - q.words.length - 1) + put; if (s) s.uses += 1; this.boxSet({ text: head + x.text.slice(x.a), a: head.length, b: head.length });
  }
  /** Notes that name this person and wait to be read. */
  private namedPart(): string {
    const rows = this.X.namedFor(this.who).map((n) => [`<strong><bdi>${ccEsc(this.who2(n.by))}</bdi></strong> · ${ccEsc(this.nameOf(this.X.conv(n.conv)))}<br><span class="note">${ccEsc(this.at(n.at))}</span>`, `<button class="secondary" data-act="of:cc:hit:${ccEsc(n.conv)}:${ccEsc(n.msg)}">${ccEsc(this.t("acl_open_item"))}</button>`]);
    return rows.length ? this.section("cc_named", this.table(["of_col_who", "of_col_action"], rows)) : "";
  }
  /** The keys for the common steps; each has its button too, and they can be switched off. */
  private keysPart(): string {
    const rows: [string, string][] = [[CC_ENTER[this.c.lang?.() ?? "en"] ?? "Ctrl + Enter", "sd_send_answer"], ["R", "cc_key_write"], ["N", "cc_next"], ["T", "cc_take"], ["S", "cc_to_solved"], ["F", "cw_search"]];
    return `<div class="cc-keys"${this.keysOff ? "" : " data-cc-keys"}>${this.section("cc_keys", `<dl class="cc-key">${rows.map(([k, w]) => `<div><dt><kbd>${k}</kbd></dt><dd>${ccEsc(this.t(w))}</dd></div>`).join("")}</dl><div class="acl-acts">${this.btn("keys", this.keysOff ? "dp_turn_on" : "dp_turn_off")}</div>`, "cc_keys_rule")}</div>`;
  }
  private console(id: string): string {
    const X = this.X, c = X.conv(id); if (!c) return "";
    X.look(c.id, this.who, this.now); this.seenId = X.of(c.id).at(-1)?.id ?? "";   // what is on the screen is what the person has read
    const here = this.jump; this.jump = "";                                   // the message a search opened the chat at, for this one drawing
    const list = this.withLines(c.id, X.staffView(c.id).filter((m) => this.only === "all" || (this.only === "customer" ? m.fromCustomer : m.kind === "note")).map((m) => this.chatMsg(m))), look = this.look(), view = this.threadView(c.id, list), more = list.find((m) => m.id === this.more);
    const msgs = `<div class="ch-msgs" role="log" aria-label="${ccEsc(this.t("cc_console"))}">${list.map((m) => { const x = messageHtml(CHAT, look, m, view, m.replyTo ? list.find((q) => q.id === m.replyTo) : undefined); return x && m.id === here ? `<div class="ch-here" data-ch-here data-kb-close>${x}</div>` : x; }).join("")}</div>${more ? detailsHtml(CHAT, look, more, CC_CH) : ""}`;
    const manners = this.mannersHtml(c);
    const others = X.others(c.id, this.who, this.now);
    const guard = others.length ? noticeHtml(this.t, { level: "warning", text: this.t("sd_someone_else", { name: others.map((o) => this.who2(o)).join(", ") }), how: this.t("sd_someone_else_how") }) : "";
    const offer = c.offered?.to === this.who ? `${noticeHtml(this.t, { level: "info", text: this.t("cc_offered_you", { n: CCV.offer_minutes }) })}<div class="acl-acts">${this.btn("accept", "cc_accept", "primary")}${this.btn("decline", "cc_decline")}</div>` : "";
    const mine = X.savedFor(this.who);
    const saved = mine.length ? this.select("ccSaved", "saved", "sd_f_saved", [["", this.t("sd_saved_none")], ...mine.map((s) => [s.id, s.title] as [string, string])]) : "";
    const now = this.fixing ? X.of(c.id).find((m) => m.id === this.fixing) : undefined, box = `<label class="of-field cc-box" for="ccText"><span>${ccEsc(this.t(now ? "ch_fix" : "sd_f_answer"))}</span><textarea id="ccText" class="of-note" rows="4" maxlength="4000" lang="${ccEsc(c.lang)}" spellcheck="true" data-in="of:cc:f:text" data-draft placeholder="${ccEsc(this.t("of_grid_eg", { x: this.t("sd_hint_answer") }))}">${ccEsc(this.f["text"] ?? "")}</textarea></label><div class="cc-asks" id="ccAsks" aria-live="polite">${this.asks(this.f["text"] ?? "") || this.slips(this.f["text"] ?? "")}</div>`, marks = `<div class="acl-acts cc-marks" role="group" aria-label="${ccEsc(this.t("cc_marks"))}">${this.btn("mark:bold", "cc_m_bold")}${this.btn("mark:list", "cc_m_list")}${this.btn("mark:steps", "cc_m_steps")}</div>`, again = this.rewordPart(c);
    const write = now ? `${marks}<div class="acl-form">${box}</div>${again}<div class="acl-acts">${this.btn("fixsend", "ch_fix_send", "primary")}${this.btn("fixoff", "of_cancel", "link")}</div>` : `${this.withAnswer(c)}<div class="acl-form">${saved}${this.way(c)}</div>${marks}<div class="acl-form">${box}</div><p class="note">${ccEsc(this.t("cc_ask_hint"))}</p>${again}<div class="acl-acts">${this.btn("send", "sd_send_answer", "primary")}<button class="secondary" aria-expanded="${this.adding !== ""}" data-act="of:cc:attach">${ccEsc(this.t("ch_attach"))}</button>${this.held ? this.btn("sendany", "sd_send_anyway") : ""}${this.btn("addnote", "sd_add_note")}</div>${c.channel === "phone" ? "" : `<p class="note">${ccEsc(this.t("cw_will_tell"))}</p>`}`;
    const states = `<div class="acl-acts">${(["open", "pending", "on_hold", "solved"] as const).filter((s) => s !== c.state).map((s) => this.btn(`state:${s}`, `cc_to_${s}`)).join("")}${X.states.filter((s) => s.id !== c.own).map((s) => `<button class="secondary" data-act="of:cc:own:${ccEsc(s.id)}"><bdi>${ccEsc(s.name)}</bdi></button>`).join("")}</div>`;
    const transfer = `<div class="acl-form">${this.select("ccTo", "to", "cc_f_transfer", CC_GROUPS.map((g) => [g, this.t(`cc_group_${g}`)] as [string, string]))}${this.field("ccWhy", "why", "cc_f_transfer_note", "cc_hint_transfer_note")}</div><div class="acl-acts">${this.btn("transfer", "cc_transfer")}</div>`;
    const clocks = CC_METRICS.map((m) => `<p><span class="note">${ccEsc(this.t(`cc_metric_${m}`))}</span><br>${this.level(X.sla(c.id, m, this.now))}</p>`).join("");
    const live = c.state === "solved" || c.state === "closed";
    return this.section("cc_console", `<p><strong>${ccEsc(this.t(`sd_ch_${c.channel}`))}</strong> · ${ccEsc(this.nameOf(c))} · ${this.stateOf(c)} · ${ccEsc(this.with(c))}${this.aboutOf(c)}</p>${this.theirTime(c)}${this.theirPlace(c)}${c.follows ? `<p class="note">${ccEsc(this.t("cc_follows"))}</p>` : ""}${this.carry(c)}${this.joinPart(c)}${clocks}${this.work.orders(c)}${this.earlier(c)}${this.pinned(c.id)}<div class="acl-form">${this.pick1("ccOnly", "only", "sc_show", [["all", this.t("of_filter_all")], ["customer", this.t("cc_only_customer")], ["notes", this.t("sd_vf_notes")]], this.only)}</div>${msgs}${this.hidePart(c)}${manners}${this.useForm(c)}${c.state === "closed" || c.state === "solved" ? "" : this.assistant.beside(c.id)}${guard}${offer}${c.state === "closed" ? "" : write}${live ? "" : this.laterForm(c.id)}${c.state === "closed" ? "" : states}${live ? "" : transfer}${this.copying ? `<div class="acl-acts" role="group" aria-label="${ccEsc(this.t("cc_copy"))}">${OUTPUT_KINDS.map((k) => this.btn(`copy:${k}`, `of_out_${k}`)).join("")}</div>` : ""}<div class="acl-acts"><button class="secondary" aria-expanded="${this.copying}" data-act="of:cc:copying">${ccEsc(this.t("cc_copy"))}</button>${this.btn("next", "cc_next")}${this.btn("close", "cc_close_console", "link")}</div>`, "cc_console_rule") + this.tryPart(c);
  }
  // ---- a shorter or friendlier answer: a suggestion beside the person's own words (ts/src/chatreword.ts) ---
  private rw: { conv: string; how: RwHow; was: string; now: string; eg: boolean } | null = null;
  private reword(how: RwHow): void {
    const c = this.X.conv(this.open)!, was = (this.f["text"] ?? "").trim(), names = [...this.X.agents.map((a) => a.name ?? ""), this.nameOf(c)];
    if (!this.c.reword) { this.rw = { conv: c.id, how, was: this.t("cc_rw_eg_was"), now: this.t(`cc_rw_eg_${how}`), eg: true }; return; }
    const now = rwFits(was) ? this.c.reword(was, how, c.lang) : null; this.rw = { conv: c.id, how, was, now: now && !rwKept(was, now, how, c.lang, names) ? now : "", eg: false };
  }
  private rewordPart(c: Conversation): string {
    const r = this.rw?.conv === c.id ? this.rw : null, asks = `<div class="acl-acts">${this.btn("rw:shorter", "cc_rw_shorter")}${this.btn("rw:friendlier", "cc_rw_friendlier")}</div>`; if (!r) return asks;
    if (!r.now) return `${asks}${noticeHtml(this.t, { level: "info", text: this.t("cc_rw_kept") })}`;
    const lang = r.eg ? "" : ` lang="${ccEsc(c.lang)}"`, line = (word: string, x: string): string => `<p><strong>${ccEsc(this.t(word))}</strong> <bdi${lang}>${ccEsc(x)}</bdi></p>`;
    return `${asks}<section class="of-form" aria-live="polite">${line("cs_col_before", r.was)}${line("cs_col_after", r.now)}<p class="note">${ccEsc(this.t(r.eg ? "cc_rw_eg" : "cc_rw_say"))}</p><div class="acl-acts">${r.eg ? this.btn("rwoff", "cc_rw_mine") : `${this.btn("rwuse", "cc_rw_use", "primary")}${this.btn("rwoff", "cc_rw_mine")}`}</div></section>`;
  }
  // ---- one answer for a shared problem ---------------------------------------------------------------------------------------------------
  private knownPart(): string {
    const K = this.known, lead = this.X.agent(this.who)?.role === "lead", rush = K.rush(this.now).map((r) => noticeHtml(this.t, { level: "info", text: this.t("cc_kp_rush", { word: r.word, n: r.customers }) })).join("");
    const state = (x: KpNotice): string => (x.fixed ? this.t("cc_kp_fixed", { n: x.told.length }) : x.until > this.now ? this.t("cc_kp_on", { time: this.at(x.until), n: x.told.length }) : x.told.length ? this.t("cc_kp_off", { n: x.told.length }) : this.t("of_state_draft"));
    const acts = (x: KpNotice): string => (!lead || x.fixed ? "" : `<span class="acl-acts">${x.until > this.now ? this.btn(`kpoff:${x.id}`, "dp_turn_off") : this.btn(`kpon:${x.id}`, "dp_turn_on", "primary")}${x.told.length ? this.btn(`kpfix:${x.id}`, "cc_kp_fix") : ""}</span>`);
    const rows = [...K.list].reverse().map((x) => [`<strong><bdi>${ccEsc(x.title)}</bdi></strong>${Object.entries(x.texts).map(([l, v]) => `<br><span class="note">${ccEsc(l)}</span> <bdi lang="${ccEsc(l)}">${ccEsc(v.say)}</bdi>`).join("")}`, ccEsc(state(x)), acts(x)]);
    const form = this.canWrite() ? `<div class="acl-form">${this.field("ccKpT", "kpt", "ca_f_title", "ca_hint_title")}${this.select("ccKpL", "kpl", "cc_f_language", [["en", "en"], ["fr", "fr"]])}${this.field("ccKpA", "kpa", "ca_f_ask", "ca_hint_ask")}${this.area("ccKpS", "kps", "cc_kp_f_say", "cc_kp_say_eg")}${this.area("ccKpD", "kpd", "cc_kp_f_done", "cc_kp_done_eg")}</div><div class="acl-acts">${this.btn("kpsave", "acl_save", "primary")}</div>` : "";
    const hours = lead && K.list.some((x) => !x.fixed && x.until <= this.now) ? `<div class="acl-form">${this.select("ccKpH", "kph", "cc_kp_f_hours", KNOWN.hours.map((n) => [String(n), String(n)] as [string, string]))}</div>` : "";
    return this.section("cc_kp_title", `${rush}${rows.length ? this.table(["ca_f_title", "of_col_state", "of_col_action"], rows) : ""}${hours}${form}`, "cc_kp_rule");
  }
  private knownAct(k: string, id: string): void {
    const f = this.f, K = this.known, why = (w = ""): string => this.t(w === "own" ? "ca_why_own" : w === "harmful" ? "ca_r_harmful" : w === "role" || w === "empty" || w === "placeholder" ? `sd_why_${w}` : "sd_why_state");
    const r: { ok: boolean; why?: string; told?: number } = k === "kpsave" ? K.save({ title: f["kpt"] ?? "", lang: f["kpl"] || "en", ask: (f["kpa"] ?? "").split(";"), say: f["kps"] ?? "", done: f["kpd"] ?? "" }, this.who) : k === "kpon" ? K.start(id, this.who, Number(f["kph"] || KNOWN.hours[0]), this.now) : k === "kpoff" ? K.stop(id, this.who) : K.fix(id, this.who, this.now);
    this.note = r.ok ? { ok: true, text: k === "kpfix" ? this.t("cc_kp_fixed", { n: r.told ?? 0 }) : this.t("fw_ok_saved") } : { ok: false, text: why(r.why) };
    if (r.ok && k === "kpsave") for (const x of ["kpa", "kps", "kpd"]) f[x] = "";                    // the subject stays, so the next language joins it
  }
  // ---- hurtful messages: the customer is reminded, and what comes next ----------------------------------------------------------------
  /** The chat's own lines, each under the message it is about: the team and the customer read the same ones. */
  private withLines(conv: string, list: ChatMsg[], pre = ""): ChatMsg[] {
    const ls = this.cover.lines.filter((l) => l.conv === conv); if (!ls.length) return list;
    const line = (l: (typeof ls)[number], i: number): ChatMsg => ({ id: `${conv}-mn${i}`, author: "system", out: false, text: "", at: l.at, state: "accepted", line: { kind: MN_LINE[l.step], values: { n: l.n, time: this.at(l.until) } } });
    return list.flatMap((m) => [m, ...ls.map((l, i) => [l, i] as const).filter(([l]) => `${pre}${l.after}` === m.id).map(([l, i]) => line(l, i))]);
  }
  private whyLook(w: { why: string; until: number }): string { return w.why === "says" ? this.t("cc_mn_says") : w.why === "ended" ? this.t("ch_line_team_ended") : w.why === "paused" ? this.t("ch_line_paused", { time: this.at(w.until) }) : this.t("cc_cv_text", { kind: this.t(CC_VEIL["threat"]!) }); }
  /** In the open chat: a reminder by hand for words the check did not know, and a lead's own ways on. */
  private mannersHtml(c: Conversation): string {
    if (c.state === "closed") return "";
    const lead = this.X.agent(this.who)?.role === "lead", s = this.cover.has(c.customer), w = this.cover.todo([c], this.now)[0], last = this.lastOf(c.id);
    const warn = this.canWrite() && last && !s?.ended && !s?.hits.some((h) => h.msg === last.id) ? this.btn("warn", "cc_mn_warn") : "", acts = lead && (s?.hits.length || s?.ended) ? `${s.ended || this.now < s.until ? this.btn("mnopen", "cc_mn_open", "primary") : ""}${s.ended ? "" : this.btn("mnend", "cc_mn_end")}` : "";
    return `${w ? noticeHtml(this.t, { level: "warning", text: this.whyLook(w) }) : ""}${warn || acts ? `<div class="acl-acts">${warn}${acts}</div>` : ""}`;
  }
  private canWrite(): boolean { const r = this.X.agent(this.who)?.role; return r === "agent" || r === "lead"; }
  private lastOf(conv: string): InMessage | undefined { return this.X.of(conv).filter((m) => m.fromCustomer).at(-1); }
  /** On the board, for the leads: chats that a person should look at. */
  private lookList(): string {
    const all = this.X.agent(this.who)?.role === "lead" ? this.cover.todo(this.X.convs.filter((c) => c.state !== "closed"), this.now) : []; if (!all.length) return "";
    return this.section("cc_mn_list", this.table(["sd_col_channel", "gr_col_reason", "of_col_action"], all.map((x) => { const c = this.X.conv(x.conv)!; return [`<strong>${ccEsc(this.t(`sd_ch_${c.channel}`))}</strong><br><span class="note">${ccEsc(this.nameOf(c))}</span>`, ccEsc(this.whyLook(x)), `<span class="acl-acts">${this.btn(`open:${c.id}`, "sd_open", "link")}</span>`]; })));
  }
  /** The sample only: the same chat as the customer sees it, to try the reminders. The question before sending is their own device's. */
  private asking = false; private trying = false;
  private tryPart(c: Conversation): string {
    if (!this.sampleOn || c.state === "closed" || !(MANNERS.pause_channels as readonly string[]).includes(c.channel)) return "";
    if (!this.trying) return `<div class="acl-acts">${this.btn("try:open", "cc_mn_try")}</div>`;
    const s = this.cover.has(c.customer), look = this.look(), list = this.withLines(c.id, this.X.customerView(c.id).map((m): ChatMsg => ({ id: `try-${m.id}`, author: m.fromCustomer ? "customer" : m.author === IN_ASSISTANT ? "assistant" : "business", out: m.fromCustomer, text: m.text, at: m.at, state: "accepted", ...(m.fromCustomer ? {} : { from: { name: this.who2(m.author), business: this.c.business?.() || CC_BUSINESS, ownAssistant: m.author === IN_ASSISTANT } }) })), "try-");
    const view = this.threadView(c.id, list), wait = this.cover.may(c, "", this.now);
    return this.section("cc_mn_try", `<div class="ch-msgs">${list.map((m) => messageHtml(CHAT, look, m, view)).join("")}</div>${this.asking ? mnAskHtml(this.t, "of:cc:try") : ""}${wait ? "" : `<div class="acl-form">${this.field("ccTry", "try", "gw_fld_message", "cw_hint_message")}</div><div class="acl-acts">${this.btn("try:send", "ch_send", "primary")}</div>`}${mnMineHtml(this.t, s, "of:cc:try")}`, "cc_mn_rule");
  }
  private tryAct(v: string): void {
    const c = this.X.conv(this.open), text = (this.f["try"] ?? "").trim(); if (!c) return;
    if (v === "mistake") { this.cover.asks(c.customer); return; }
    if (v === "open") { this.trying = true; return; }
    if (v === "edit") { this.asking = false; return; }
    if (!text) { this.said({ ok: false, why: "empty" }, ""); return; }
    if (v === "send" && cvKind(text, this.cover.own)) { this.asking = true; return; }
    this.asking = false; const r = this.X.fromCustomer(c.id, text, this.now); if (r.ok) { this.f["try"] = ""; this.now += 1; }
  }
  // ---- later, put aside, and what is made from a message ---------------------------------------------------------------------------
  /** A minute as the reader writes it, on the business's own clock. */
  private at(min: number, long = true): string { return new Intl.DateTimeFormat(this.c.lang?.() ?? "en", { weekday: "short", day: "numeric", month: "short", ...(long ? { hour: "2-digit", minute: "2-digit" } : {}), timeZone: "UTC" }).format(new Date((min + this.later.offset(min)) * 60_000)); }
  /** The times to choose from: soon, tomorrow, in a few days, or any other day and time. */
  private whens(): [string, string][] {
    const o = this.later.offset(this.now), day = Math.floor((this.now + o) / 1440), nine = (d: number): number => (day + d) * 1440 + 540 - o;
    return [...[this.now + 60, this.now + 180, nine(1), nine(2), nine(7)].map((m) => [String(m), this.at(m)] as [string, string]), ["other", this.t("cc_other_time")]];
  }
  /** What was chosen, as a minute; -1 when a day or a time is not a real one. */
  private chosen(): number {
    const v = this.f["when"] ?? ""; if (v !== "other") { const list = this.whens(); return Number(list.some(([m]) => m === v) ? v : list[0]![0]); }
    const d = (this.f["wday"] ?? "").trim(), h = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec((this.f["wtime"] ?? "").trim()), day = ccDay(d); if (day === null || !h) return -1; const m = day * 1440 + Number(h[1]) * 60 + Number(h[2]); return m - this.later.offset(m);
  }
  private laterForm(conv: string): string {
    const x = this.later.waiting(conv), wait = x ? `<div class="of-sample"><div><p><strong>${ccEsc(this.t("cc_later_wait", { when: this.at(x.due) }))}</strong><br><bdi>${ccEsc(x.text)}</bdi></p><div class="acl-acts">${this.btn(`nolater:${x.id}`, "cc_later_no")}</div></div></div>` : "", other = this.f["when"] === "other" ? this.field("ccWday", "wday", "sc_f_day", "2027-12-31") + this.field("ccWtime", "wtime", "dr_f_time", "09:00") : "";
    return `${wait}<div class="acl-form">${this.select("ccWhen", "when", "sd_col_when", this.whens())}${other}</div><div class="acl-acts">${x ? "" : this.btn("later", "cc_later_send")}${this.btn("aside", "cc_aside")}</div>`;
  }
  /** A task for someone of the team, or a draft bill in LynkInv, from one message of this chat. */
  private useForm(c: Conversation): string {
    const m = this.X.of(c.id).find((x) => x.id === this.making); if (!m) return ""; const team = this.X.agents.filter((a) => !a.gone && a.role !== "observer").map((a) => [a.id, this.who2(a.id)] as [string, string]);
    const bill = this.c.bill ? `<div class="acl-form">${this.area("ccBwhat", "bwhat", "of_col_what", "cw_hint_what")}${this.field("ccBsum", "bsum", "of_col_amount", "45.00")}</div><div class="acl-acts">${this.btn("makebill", "cc_bill_make", "primary")}</div>` : "";
    const now = this.showing; this.showing = false;
    return `<section class="of-form"${now ? " data-ch-show" : ""}><h2>${ccEsc(this.t(bill ? "cc_task_or_bill" : "cc_task_make"))}</h2><p><bdi>${ccEsc(m.text)}</bdi></p><div class="acl-form">${this.area("ccTtext", "ttext", "gl_col_task", "cc_hint_task")}${this.select("ccTwho", "twho", "gl_col_person", team)}${this.field("ccTday", "tday", "sc_f_day", "2027-12-31")}</div><div class="acl-acts">${this.btn("maketask", "cc_task_make", "primary")}</div>${bill}<div class="acl-acts">${this.btn("nouse", "of_cancel", "link")}</div></section>`;
  }
  private asideList(): string {
    const rows = this.X.convs.flatMap((c) => { const u = this.later.until(c.id, this.now); return u === null ? [] : [[`<strong>${ccEsc(this.nameOf(c))}</strong><br><span class="note">${ccEsc(this.t(`sd_ch_${c.channel}`))}</span>`, ccEsc(this.at(u)), `<span class="acl-acts">${this.btn(`open:${c.id}`, "sd_open", "link")}${this.btn(`unaside:${c.id}`, "cc_aside_back", "link")}</span>`]]; });
    return rows.length ? this.section("cc_aside", this.table(["of_customer", "sd_col_when", "of_col_action"], rows), "cc_aside_rule") : "";
  }
  private laterPage(): string {
    const L = this.later, name = (conv: string): string => `<bdi>${ccEsc(this.nameOf(this.X.conv(conv)))}</bdi>`, open = (conv: string): string => this.btn(`open:${conv}`, "sd_open", "link");
    const out = L.items.filter((x) => x.why !== "taken_back").reverse().sort((a, b) => Number(b.state === "waiting") - Number(a.state === "waiting") || a.due - b.due).map((x) => [name(x.conv), `<bdi>${ccEsc(x.text)}</bdi><br><span class="note">${ccEsc(this.who2(x.by))}</span>`, x.state === "waiting" ? ccEsc(this.at(x.due)) : `<strong>${ccEsc(this.t(x.state === "sent" ? "pa_ok_delivered" : `cc_lw_${x.why === "left" ? "other" : x.why}`))}</strong>`, x.state === "waiting" ? this.btn(`nolater:${x.id}`, "cc_later_no", "link") : open(x.conv)]);
    const today = Math.floor((this.now + L.offset(this.now)) / 1440), tasks = L.open().map((t) => [`<bdi>${ccEsc(t.text)}</bdi><br><span class="note">${name(t.conv)}</span>`, ccEsc(this.who2(t.who)), `${ccEsc(this.at(t.day * 1440 - L.offset(t.day * 1440), false))}${t.day < today ? `<br><strong>${ccEsc(this.t("dl_overdue"))}</strong>` : ""}`, `<span class="acl-acts">${this.btn(`task:${t.id}`, "of_done", "link")}${open(t.conv)}</span>`]);
    return `${this.top("cht_later")}${this.open ? this.console(this.open) : ""}${this.section("cc_later_title", out.length ? this.table(["of_customer", "sd_col_text", "sd_col_when", "of_col_action"], out) : this.none(), "cc_later_rule")}${this.section("dr_tasks", tasks.length ? this.table(["gl_col_task", "gl_col_person", "sc_f_day", "of_col_action"], tasks) : this.none())}${this.asideList()}<div class="acl-acts">${this.btn("tick:1440", "fb_day_later")}</div>`;
  }
  private peoplePage(): string {
    const X = this.X, me = X.agent(this.who)!;
    const statuses = (CCV.statuses as readonly string[]).filter((s) => s !== me.status || me.custom).map((s) => this.btn(`status:${s}`, `cc_go_${s}`)).join("") + X.customStatuses.filter((s) => s !== me.custom).map((s, i) => this.btn(`custom:${i}`, "cc_go_custom", "secondary", { name: s })).join("");
    const ps = X.agents.filter((a) => !a.gone).map((a) => [ccEsc(this.who2(a.id)), ccEsc(this.t(`cc_role_${a.role}`)), ccEsc(a.groups.map((g) => this.t(`cc_group_${g}`)).join(", ")), `<strong>${ccEsc(a.custom ?? this.t(`cc_status_${a.status}`))}</strong>`,
      ccEsc((SERVICE.channels as readonly InChannel[]).map((ch) => `${this.t(`sd_ch_${ch}`)} ${a.capacity[ch]}`).join(" · ")), ...(me.role === "lead" ? [a.id === me.id ? "" : `<span class="acl-acts">${this.btn(`leave:${a.id}`, "cc_leave", "link")}</span>`] : [])]);
    const add = me.role === "lead" ? this.section("cc_custom", `<div class="acl-form">${this.field("ccCs", "custom", "cc_f_custom", "cc_hint_custom")}</div><div class="acl-acts">${this.btn("addcustom", "cc_add_custom", "primary")}</div>`, "cc_custom_rule") : "";
    return `${this.top("cht_people")}${this.section("cc_my_status", `<p>${ccEsc(this.t("cc_you_are", { status: me.custom ?? this.t(`cc_status_${me.status}`) }))}</p><div class="acl-acts">${statuses}</div>`, "cc_status_rule")}${this.work.told()}${this.section("cc_people", this.table(["sd_col_agent", "cc_col_role", "cc_col_groups", "cc_col_status", "cc_col_capacity", ...(me.role === "lead" ? ["of_col_action"] : [])], ps))}${this.work.people()}${add}`;
  }
  private queuesPage(): string {
    const X = this.X;
    const rows = X.queues.map((q) => [ccEsc(this.t(`cc_group_${q.name}`)),
      ccEsc([...q.channels.map((ch) => this.t(`sd_ch_${ch}`)), ...q.langs, ...q.tags, ...q.priorities.map((p) => this.t(`sd_prio_${p}`))].join(", ") || this.t("cc_any")),
      ccEsc(`${q.primary.map((g) => this.t(`cc_group_${g}`)).join(", ")}${q.fallback.length ? ` → ${q.fallback.map((g) => this.t(`cc_group_${g}`)).join(", ")}` : ""}`),
      ccEsc(this.t(`cc_mode_${q.mode}`))]);
    const me = X.agent(this.who)!;
    const groups = CC_GROUPS.map((g) => [g, this.t(`cc_group_${g}`)] as [string, string]);
    const add = me.role === "lead" ? this.section("cc_add_queue", `<div class="acl-form">${this.select("ccQg", "qgroup", "cc_f_group", groups)}${this.select("ccQc", "qch", "sd_col_channel", [["", this.t("cc_any")], ...this.chans()])}${this.select("ccQl", "qlang", "cc_f_language", [["", this.t("cc_any")], ["en", "en"], ["fr", "fr"]])}${this.select("ccQf", "qfall", "cc_f_fallback", [["", this.t("sd_saved_none")], ...groups])}${this.select("ccQm", "qmode", "cc_f_mode", (CCV.assignment as readonly string[]).map((m) => [m, this.t(`cc_mode_${m}`)] as [string, string]))}</div><div class="acl-acts">${this.btn("addqueue", "cc_add_queue", "primary")}</div>`) : "";
    return `${this.top("cht_queues")}${this.section("cc_queues", rows.length ? this.table(["cc_col_queue", "cc_col_when", "cc_col_groups", "cc_col_mode"], rows) : this.none(), "cc_queues_rule")}${add}${this.work.labelWords()}`;
  }
  private levelsPage(): string {
    const X = this.X, r = X.report(this.now);
    const targets = (CCV.priorities as readonly CcPriority[]).map((p) => [ccEsc(this.t(`sd_prio_${p}`)), ...CC_METRICS.map((m) => ccEsc(this.t("sd_minutes", { n: X.targets[p][m] })))]);
    const rep = CC_METRICS.map((m) => [ccEsc(this.t(`cc_metric_${m}`)), ccEsc(String(r[m].met)), ccEsc(String(r[m].missed)), ccEsc(String(r[m].running))]);
    return `${this.top("cht_levels")}${this.section("sd_targets", this.table(["of_col_priority", ...CC_METRICS.map((m) => `cc_metric_${m}`)], targets, [1, 2, 3, 4]), "cc_targets_rule")}${this.hoursPart()}${this.ownStates()}${this.section("sd_sla_report", this.table(["sd_col_target", "sd_sla_met", "sd_sla_missed", "sd_col_running"], rep, [1, 2, 3]))}`;
  }

  // ---- the sample: conversations on every channel the contact centre takes -----------------------------------------------------
  private loadSample(): void {
    this.E = null; this.ca = null; const X = this.X, d = this.c.today;
    for (const s of CC_SEATS) X.setStatus(s.id, s.role === "observer" ? "offline" : "online", ccMin(d, 9));
    X.addCustomStatus("max", this.t("cc_sample_meeting"));
    this.assistant.sample("ana", "max", ccMin(d, 8));
    const mk = (ch: InChannel, org: string, lang: string, h: number, mi: number, p: CcPriority, text: string): string => {
      const at = ccMin(d, h, mi); const id = X.open(ch, `c-${org}`, org, lang, "", at, { priority: p }).id!; X.fromCustomer(id, text, at); return id;
    };
    const a = mk("email", "contoso", "en", 9, 0, "normal", "Our invoice shows the wrong number of seats (sample).");
    const rude = mk("chat", "fabrikam", "en", 9, 40, "high", "The export to a spreadsheet stopped working (sample)."); X.fromCustomer(rude, "Answer me, you idiot! (sample)", ccMin(d, 9, 41));
    mk("in_app", "contoso", "fr", 9, 45, "normal", "Je ne trouve pas mon reçu (exemple).");
    const near = mk("text", "fabrikam", "en", 9, 50, "low", "Can I change my delivery day? (sample)");
    X.route(ccMin(d, 9, 50));
    for (const c of X.convs) if (c.offered) X.accept(c.id, c.offered.to, ccMin(d, 9, 50));
    X.write(a, X.conv(a)!.assignee ?? "ana", "public", "Thank you. We are checking the seats now (sample).", ccMin(d, 9, 55));
    X.addSaved(this.t("sd_hint_saved_title"), "Hello, your refund is on its way (sample).", { state: "pending", variants: { fr: "Bonjour, votre remboursement est en route (exemple)." } });
    mk("email", "fabrikam", "sw", 9, 56, "normal", "Habari, nahitaji msaada na ankara yangu (mfano).");   // a language nobody here has: the board says so
    mk("chat", "contoso", "en", 9, 58, "urgent", "We cannot sign in at all (sample).");
    // a problem many customers wrote about: written by one person, switched on by another
    this.known.save({ title: "Late deliveries (sample)", lang: "en", ask: ["delivery late"], say: "Deliveries are late today. We are working on it (sample).", done: "Deliveries are back to normal. Thank you for waiting (sample)." }, "ana");
    this.known.start("kp1", "max", 4, ccMin(d, 9)); mk("in_app", "fabrikam", "en", 9, 57, "normal", "My delivery is late (sample).");
    // what the assistant did this morning: two settled, one went to a person at the customer's wish, one was a refund
    const first = (ch: InChannel, org: string, lang: string, mi: number, text: string): string => { const id = mk(ch, org, lang, 9, mi, "normal", text); this.assistant.A.handle(id, ccMin(d, 9, mi)); return id; };
    const A = this.assistant.A;
    A.helped(first("chat", "fabrikam", "en", 10, "What are your opening hours? (sample)"), true, ccMin(d, 9, 12)); A.helped(first("in_app", "contoso", "fr", 15, "Quelles sont vos heures d'ouverture ? (exemple)"), true, ccMin(d, 9, 16));
    A.helped(first("email", "contoso", "en", 20, "Can I change my delivery day? (sample)"), false, ccMin(d, 9, 30)); first("text", "fabrikam", "en", 52, "I want a refund and to change my delivery day (sample)");
    this.now = ccMin(d, 10); this.sampleOn = true; this.shares(near, [-1_283_600, 36_823_000], ccMin(d, 11));      // this customer shares where they are for an hour
  }

  // ---- actions -----------------------------------------------------------------------------------------------------------------
  act(a: string): boolean {
    if (!a.startsWith("of:cc:")) return false;
    const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", X = this.X, f = this.f;
    this.note = null;
    if (k === "sample") this.loadSample();
    else if (k === "tick") { this.now += Number(v); this.assistant.A.tick(this.now); this.work.fromHr(); const r = X.tick(this.now); this.note = { ok: true, text: this.t("cc_ok_tick", { away: r.away, routed: r.routed }) }; }
    else if (k === "ck") { const x = this.work.act(parts.slice(3).join(":"), this.open); if (x) this.note = x.r.ok ? { ok: true, text: this.t(x.ok, x.vars) } : { ok: false, text: x.text ?? (x.r.why === "label" ? this.deskWhy("label") : this.t(x.r.why === "hours" ? "cc_why_hours" : this.whyWord(x.r.why ?? ""))) }; }
    else if (k === "route") this.note = { ok: true, text: this.t("cc_ok_routed", { n: X.route(this.now) }) };
    else if (k === "ch") this.more = v === "details" ? parts.slice(4).join(":") : "";
    else if (k === "pin" && this.open) { const r = X.pin(this.open, parts.slice(3).join(":"), this.who, this.now, CHAT_WORLD.team.pins_max); if (!r.ok) this.note = { ok: false, text: this.t(this.whyWord(r.why ?? "")) }; }
    else if (k === "unpin" && this.open) X.unpin(this.open, parts.slice(3).join(":"));
    else if (k === "orig") { const id = parts.slice(3).join(":"); if (!this.originals.delete(id)) this.originals.add(id); }
    else if (k === "show" || k === "hide") this.cover.show(this.who, parts.slice(3).join(":"), k === "show");
    else if (k === "cvon" || k === "cvoff") this.cover.set(this.who, k === "cvon");
    else if (k === "cvwords" && X.agent(this.who)?.role === "lead") { const why = this.cover.keep(f["cover"] ?? ""); this.note = why ? { ok: false, text: this.t("cc_cv_bad", { n: COVER.own_max, low: COVER.own_chars[0], high: COVER.own_chars[1] }) } : { ok: true, text: this.t("fw_ok_saved") }; if (!why) { delete f["cover"]; this.cover.auto = f["mnauto"] !== "no"; this.cover.warnings = Number(f["mnn"] ?? 2); this.cover.pause = Number(f["mnmin"] ?? 15); } }
    else if (k === "kpsave" || k === "kpon" || k === "kpoff" || k === "kpfix") this.knownAct(k, v);
    else if (k === "try") this.tryAct(v);
    else if (k === "nothurt" && this.canWrite()) { const c = X.conv(this.open); if (c) this.cover.wrong(c, parts.slice(3).join(":"), this.now); }
    else if (k === "warn" && this.canWrite()) { const c = X.conv(this.open), m = this.lastOf(this.open); if (c && m && this.cover.heard(c, m, this.who, this.now) === "lead") this.leadTakes(c, this.now); }
    else if ((k === "mnend" || k === "mnopen") && X.agent(this.who)?.role === "lead") { const c = X.conv(this.open); if (c) this.cover.end(c, X.of(c.id).at(-1)?.id ?? "", this.now, k === "mnend"); }
    else if (k === "tolead") { const r = X.toLead(this.open, this.who, this.t("cc_cv_lead"), this.now); if (this.said(r, "cc_ok_transferred")) this.goTo(""); }
    else if (k === "later") { const r = this.later.plan(this.open, this.who, f["text"] ?? "", this.chosen(), this.now), asked = this.chosen(); if (this.saidLater(r)) { this.note = { ok: true, text: this.t(r.at === asked ? "cc_later_wait" : "cc_later_night", { when: this.at(r.at!) }) }; f["text"] = ""; } }
    else if (k === "aside") { const r = this.later.aside(this.open, this.who, this.chosen(), this.now); if (this.saidLater(r)) { this.note = { ok: true, text: this.t("cc_aside_ok", { when: this.at(r.at!) }) }; this.goTo(""); } }
    else if (k === "unaside") this.later.back(v);
    else if (k === "nolater") this.later.stop(v);
    else if (k === "use") { this.making = v; this.showing = true; const m = X.of(this.open).find((x) => x.id === v); f["ttext"] = f["bwhat"] = m?.text.slice(0, CHAT_WORLD.team.later.task_max) ?? ""; f["bsum"] = ""; f["twho"] = this.who; f["tday"] = new Date((this.now + this.later.offset(this.now) + 1440) * 60_000).toISOString().slice(0, 10); }
    else if (k === "nouse") this.making = "";
    else if (k === "maketask") { if (this.saidLater(this.later.task(this.open, this.making, this.who, f["twho"] || this.who, f["ttext"] ?? "", ccDay(f["tday"] ?? "") ?? -1, this.now))) { this.note = { ok: true, text: this.t("fw_ok_saved") }; this.making = ""; } }
    else if (k === "makebill" && this.c.bill) { const r = this.c.bill(this.nameOf(X.conv(this.open)), (f["bwhat"] ?? "").trim(), f["bsum"] ?? "", this.who); this.note = r.ok ? { ok: true, text: this.t("cc_bill_ok") } : { ok: false, text: this.t(r.why ?? "sd_why_state") }; if (r.ok) this.making = ""; }
    else if (k === "task") this.later.finish(v, this.who);
    else if (k === "rw" && (v === "shorter" || v === "friendlier")) this.reword(v); else if (k === "rwoff") this.rw = null;
    else if (k === "rwuse") { if (this.rw?.now && !this.rw.eg) f["text"] = this.rw.now; this.rw = null; }
    else if (k === "attach") this.adding = this.adding ? "" : "files"; else if (k === "signs") this.adding = "signs";
    else if (k === "sign") { const x = chatSign(v), was = f["text"] ?? ""; if (x) f["text"] = `${was}${was && !/\s$/.test(was) ? " " : ""}${x}`; }
    else if (k === "nofile") { this.going.splice(Number(v), 1); this.bad = ""; }
    else if (k === "reply") { this.replyTo = parts.slice(3).join(":"); } else if (k === "noreply") this.replyTo = "";
    else if (k === "part") { this.hiding = parts.slice(3).join(":"); this.showing = true; f["part"] = ""; f["partwhy"] = CCV.desk.hide_reasons[0]!; } else if (k === "nopart") this.hiding = "";
    else if (k === "hidepart") { const r = X.hidePart(this.open, this.hiding, f["part"] ?? "", f["partwhy"] || CCV.desk.hide_reasons[0]!, this.who, this.now); this.note = r.ok ? { ok: true, text: this.t("cc_ok_hide") } : { ok: false, text: r.why === "part" ? this.t("cc_why_part") : this.deskWhy(r.why ?? "") }; if (r.ok) { this.hiding = ""; f["part"] = ""; } }
    else if (k === "join") { const c = X.conv(this.open), first = c ? X.convs.find((x) => dkJoinWhy(c, x) === "")?.id ?? "" : "", r = X.join(this.open, f["join"] || first, this.who, this.now); this.note = r.ok ? { ok: true, text: this.t("cc_ok_join") } : { ok: false, text: this.deskWhy(r.why ?? "") }; f["join"] = ""; }
    else if (k === "copying") this.copying = !this.copying;
    else if (k === "copy") { const c = X.conv(this.open), kind = OUTPUT_KINDS.find((o) => o === v); if (c && kind) { deliverOutput(this.copyDoc(c), kind); this.copying = false; } }
    else if (k === "mark" && (v === "bold" || v === "list" || v === "steps")) { const x = this.boxNow(); this.boxSet(chatMark(x.text, x.a, x.b, v)); }
    else if (k === "ask") this.asked1(parts.slice(3).join(":"));
    else if (k === "day" || k === "shutadd" || k === "shutno" || k === "hours" || k === "hoursall") this.hoursAct(k, v);
    else if (k === "stadd") { const r = X.addState(this.who, f["stname"] ?? "", (f["stbase"] || "open") as CcState); this.note = r.ok ? { ok: true, text: this.t("fw_ok_saved") } : { ok: false, text: r.why === "name" ? this.t("cc_why_name", { n: CCV.desk.label_chars }) : this.t(r.why === "exists" ? "cc_why_state_twice" : this.whyWord(r.why ?? "")) }; if (r.ok) f["stname"] = ""; }
    else if (k === "stdrop") this.said(X.dropState(this.who, v), "cc_st_gone");
    else if (k === "own") this.said(X.useState(this.open, v, this.who, this.now), "cc_ok_state");
    else if (k === "mend") { const s = this.look1(f["text"] ?? "").find((x) => x.at === Number(v)), t = f["text"] ?? ""; if (s) { const next = t.slice(0, s.at) + s.put + t.slice(s.to); this.boxSet({ text: next, a: next.length, b: next.length }); } }
    else if (k === "start") {
      const first = X.convs.find((c) => c.customer && X.of(c.id).some((m) => m.fromCustomer)), who = f["stwho"] || first?.customer || "", last = [...X.convs].reverse().find((c) => c.customer === who), ways = last ? X.ways(last.id).filter((w) => w !== "phone") : [];
      const r = X.start(this.who, (ways.some((w) => w === f["stway"]) ? f["stway"] : ways[0] ?? "chat") as InChannel, who, last?.org ?? "", last?.lang ?? "en", (f["sttext"] ?? "").trim(), this.now);
      if (r.ok) { f["sttext"] = ""; this.goTo(r.conv!); this.note = { ok: true, text: this.t("sd_ok_sent") }; } else if (r.why === "has_chat") { this.goTo(r.conv!); this.note = { ok: false, text: this.t("cc_start_has") }; } else this.said(r, "");
    }
    else if (k === "keys") this.keysOff = !this.keysOff;
    else if (k === "next") { const ids = this.shownIds.length ? this.shownIds : X.convs.filter((c) => c.state !== "solved" && c.state !== "closed").map((c) => c.id), i = ids.indexOf(this.open), to = ids[(i + 1) % Math.max(1, ids.length)]; if (to && to !== this.open) { this.more = ""; this.held = false; this.goTo(to); } }
    else if (k === "srfix") { const s = X.savedFor(this.who).find((x) => x.id === v); if (s && X.maySave(this.who, v)) { this.srFix = v; this.srDrop = ""; f["srt"] = s.title; f["srx"] = s.text; f["srf"] = s.variants["fr"] ?? ""; } }
    else if (k === "srkeep") { const s = X.savedFor(this.who).find((x) => x.id === this.srFix), vs = { ...(s?.variants ?? {}) }, fr = (f["srf"] ?? "").trim(); if (fr) vs["fr"] = fr; else delete vs["fr"]; const r = X.setSaved(this.who, this.srFix, (f["srt"] ?? "").trim(), (f["srx"] ?? "").trim(), vs); if (this.said(r, "fw_ok_saved")) this.srFix = ""; }
    else if (k === "srno") this.srFix = this.srDrop = "";
    else if (k === "srdrop") { this.srDrop = v; this.srFix = ""; }
    else if (k === "srgo") { if (this.said(X.dropSaved(this.who, this.srDrop), "cc_sr_gone")) { if (f["saved"] === this.srDrop) f["saved"] = ""; this.srDrop = ""; } }
    else if (k === "keeplist") { const r = X.addList(this.who, f["listname"] ?? "", { words: f["find"] ?? "", channel: f["findch"] ?? "", state: f["findst"] ?? "" }); this.note = r.ok ? { ok: true, text: this.t("fw_ok_saved") } : { ok: false, text: r.why === "full" ? this.t("cc_why_lists", { n: CCV.desk.lists_max }) : this.t("sd_why_empty") }; if (r.ok) f["listname"] = ""; }
    else if (k === "mylist") { const l = X.listsFor(this.who).find((x) => x.id === v); if (l) { f["find"] = l.ask.words; f["findch"] = l.ask.channel; f["findst"] = l.ask.state; this.asked = true; } }
    else if (k === "nolist") X.dropList(this.who, v);
    else if (k === "find") this.asked = true;
    else if (k === "findoff") { this.asked = false; for (const x of ["find", "findch", "findst"]) f[x] = ""; }
    else if (k === "hit") { this.more = ""; this.held = false; this.goTo(v); this.jump = parts.slice(4).join(":"); }
    else if (k === "open") { this.asking = false; this.trying = false; if (X.agent(this.who)?.role === "lead") this.cover.looked(v); this.making = ""; this.more = ""; this.goTo(v); this.held = false; }
    else if (k === "close") this.goTo("");
    else if (k === "take") { if (this.said(X.giveTo(this.open, this.who, this.who, this.now), "cc_ok_given", { name: this.who2(this.who) })) this.held = false; }
    else if (k === "label") { const r = X.addLabel(this.open, f["label"] ?? "", this.who); if (r.ok) f["label"] = ""; else this.note = { ok: false, text: this.deskWhy(r.why ?? "") }; }
    else if (k === "unlabel") { const t = X.conv(this.open)?.tags[Number(v)]; if (t !== undefined) X.dropLabel(this.open, t, this.who); }
    else if (k === "pick") { if (!this.picked.delete(v)) this.picked.add(v); }
    else if (k === "pickall") for (const id of this.shownIds) this.picked.add(id);
    else if (k === "picknone") this.picked.clear();
    else if (k === "domany") this.doMany();
    else if (k === "fix") { const id = parts.slice(3).join(":"), m = X.of(this.open).find((x) => x.id === id); if (m) { const text = m.text; const was = f["text"] ?? ""; if (was.trim() && !this.fixing) this.begun.set(`${this.who}|${this.open}`, was); this.fixing = id; f["text"] = text; f["saved"] = ""; } }
    else if (k === "fixoff" || k === "fixsend") {
      const r = k === "fixsend" ? X.correct(this.open, this.fixing, this.who, (f["text"] ?? "").trim(), this.now) : { ok: true };
      if (!r.ok) this.note = { ok: false, text: this.deskWhy(r.why ?? "") };
      else { this.fixing = ""; f["text"] = this.begun.get(`${this.who}|${this.open}`) ?? ""; if (k === "fixsend") this.note = { ok: true, text: `${this.t("fw_ok_saved")}${(r as { masked?: string[] }).masked ? ` ${this.t("cc_masked")}` : ""}` }; }
    }
    else if (k === "back1") { const id = parts.slice(3).join(":"), r = X.takeBack(this.open, id, this.who, this.now); if (r.ok) { if (this.fixing === id) { this.fixing = ""; f["text"] = ""; } this.note = { ok: true, text: `${this.t("ch_removed")}.${r.waits ? ` ${this.t("cc_l_ours")}.` : ""}` }; } else this.note = { ok: false, text: this.deskWhy(r.why ?? "") }; }
    else if (k === "accept") this.said(X.accept(this.open, this.who, this.now), "cc_ok_accepted");
    else if (k === "decline") { if (this.said(X.decline(this.open, this.who, this.now), "cc_ok_declined")) this.goTo(""); }
    else if (k === "send" || k === "sendany") {
      this.rw = null;
      const c = X.conv(this.open);
      const sv = f["saved"] ? X.fill(f["saved"], {}, c?.lang) : null;
      if (sv && !sv.ok) { this.said(sv, ""); return true; }
      const text = (f["text"] ?? "").trim() || sv?.text || "";
      const r = f["saved"] && !(f["text"] ?? "").trim() && !this.going.length && !this.replyTo && !f["way"] ? X.useSaved(this.open, f["saved"], this.who, {}, this.now, k === "sendany", this.seenId || undefined) : X.write(this.open, this.who, "public", text, this.now, k === "sendany", this.seenId || undefined, undefined, { files: this.going.map(({ id, kind, name, size }) => ({ id, kind, name, size })), ...(this.replyTo ? { replyTo: this.replyTo } : {}), ...(f["way"] ? { way: f["way"] as InChannel } : {}) });
      this.held = !!r.held && !r.ok;
      if (this.said(r, r.answered ? "sd_ok_sent" : "cc_ok_follow_up")) { 
        f["text"] = ""; f["saved"] = ""; this.begun.delete(`${this.who}|${this.open}`); for (const x of this.going) this.kept.set(x.id, x); this.going = []; this.replyTo = ""; this.adding = "";
        if (r.newer) this.note = { ok: true, text: this.t("cc_ok_newer", { n: r.newer }) };
        if (r.masked) this.note = { ok: true, text: `${this.note!.text} ${this.t("cc_masked")}` };
      }
    } else if (k === "addnote") { for (const a of X.agents) a.name = this.who2(a.id); const r = X.write(this.open, this.who, "note", (f["text"] ?? "").trim(), this.now); if (this.said(r, "sd_ok_note")) { f["text"] = ""; if (r.named) this.note = { ok: true, text: `${this.note!.text} ${this.t("cc_named_ok", { name: r.named.map((a) => this.who2(a)).join(", ") })}` }; } }
    else if (k === "state") this.said(X.setState(this.open, v as CcState, this.who, this.now), "cc_ok_state");
    else if (k === "transfer") { if (this.said(X.transfer(this.open, f["to"] || CC_GROUPS[0], this.who, (f["why"] ?? "").trim(), this.now), "cc_ok_transferred")) { f["why"] = ""; this.goTo(""); } }
    else if (k === "addsaved") this.saveSaved();
    else if (k === "grid") { const added = this.srGrid().act(parts.slice(3).join(":")); if (added > 0) this.note = { ok: true, text: this.t("of_grid_added", { n: added }) }; }
    else if (k === "status") this.said(X.setStatus(this.who, v as never, this.now), "cc_ok_status");
    else if (k === "custom") this.said(X.setStatus(this.who, "away", this.now, X.customStatuses[Number(v)] ?? ""), "cc_ok_status");
    else if (k === "leave") { const r = X.leave(v, this.who, this.now); this.said(r, "cc_ok_left", { n: r.returned ?? 0 }); }
    else if (k === "addcustom") { if (this.said(X.addCustomStatus(this.who, (f["custom"] ?? "").trim()), "cc_ok_custom")) f["custom"] = ""; }
    else if (k === "addqueue") {
      const g = f["qgroup"] || CC_GROUPS[0], ch = f["qch"] ?? "", lang = f["qlang"] ?? "", fb = f["qfall"] ?? "";
      this.said(X.addQueue(this.who, { id: `q_${g}_${X.queues.length + 1}`, name: g, channels: ch ? [ch as InChannel] : [], langs: lang ? [lang] : [], primary: [g], fallback: fb ? [fb] : [], mode: (f["qmode"] || "spare_capacity") as never }), "cc_ok_queue");
    } else if (k === "ca") {
      const did = this.assistant.act(v, parts.slice(4).join(":"), this.open); if (did === false) return false;
      if (typeof did === "string") { f["text"] = did; f["saved"] = ""; }
    } else return false;
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:cc:")) return false;
    const k = key.slice(6);
    if (k === "list" && (DK_LISTS as readonly string[]).includes(value)) { this.list = value as DkList; this.picked.clear(); return true; }
    if (k === "sort" && (DK_ORDERS as readonly string[]).includes(value)) { this.sort = value as DkOrder; return true; }
    if (k === "only" && (CC_SHOWS as readonly string[]).includes(value)) { this.only = value as (typeof CC_SHOWS)[number]; return true; }
    if (k === "has" && value) { this.said(this.X.giveTo(this.open, value, this.who, this.now), "cc_ok_given", { name: this.who2(value) }); return true; }
    if (k === "prio") { this.said(this.X.setPriority(this.open, value as CcPriority, this.who, this.now), "cc_ok_state"); return true; }
    if (k === "who") { const at = this.open; this.goTo(""); this.picked.clear(); this.who = value; this.goTo(at); this.note = null; this.held = false; return true; }
    if (k.startsWith("ca:")) return this.assistant.input(k.slice(3), value);
    if (k.startsWith("grid:")) { this.srGrid().input(k.slice(5), value); return false; }
    if (k === "f:text") { this.f["text"] = value; const el = typeof document !== "undefined" ? document.getElementById("ccAsks") : null; if (el) { const x = this.boxNow(); el.innerHTML = this.asks(x.text.slice(0, x.a)) || this.slips(x.text.slice(0, /\s$/.test(x.text.slice(0, x.a)) ? x.a : x.text.slice(0, x.a).search(/\S+$/))); } return false; }
    if (k.startsWith("f:")) { this.f[k.slice(2)] = value; return ["f:saved", "f:when", "f:findch", "f:findst", "f:do", "f:to", "f:srstate", "f:qgroup", "f:qch", "f:qlang", "f:qfall", "f:qmode", "f:partwhy", "f:join", "f:stwho"].includes(k); }
    return false;
  }
}
