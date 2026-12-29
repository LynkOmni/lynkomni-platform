/** Text, USSD and voice channels for phones with no apps (BIZZ & DEVICE 48.17, interface phone.text): the TypeScript port of
 *  core/channels.py, proved by contract/vectors/channels.v1.json. One menu engine serves a USSD session, text messages and a
 *  voice-call menu; pages are word keys with values, so every channel speaks the person's language. A sale is recorded only
 *  after the PIN; agent and partner requests are never offered here. */
import { askIntent } from "./queue.js";
import type { AskIntent } from "./queue.js";
export const USSD_MAX = 182;
export const CH_MENU = ["sell", "today", "stock", "help", "suggest", "sos"] as const;
const CH_IDEA_MIN = 3, CH_IDEA_MAX = 160;
/** The words of an idea as sent, or null: it needs at least three letters. */
export function chIdea(text: string): string | null { const t = [...(text ?? "").trim().replace(/\s+/g, " ")].slice(0, CH_IDEA_MAX).join("").trim(); return (t.match(/\p{L}/gu)?.length ?? 0) >= CH_IDEA_MIN ? t : null; }
export type ChScreen = "menu" | "product" | "qty" | "pin" | "done" | "today" | "stock" | "help" | "faq" | "faq_one" | "suggest" | "suggested" | "sos" | "sos_sent" | "bye";
export interface ChState { screen: ChScreen; prod: number | null; qty: number | null; off?: number; one?: number }
export type ChLine = [string, Record<string, string | number>];
export interface ChCtx { products: [string, string, string][]; today: [number, string]; receipt?: string; /** What touches this person now (LynkStatus), or nothing. */ status?: string; /** LynkFAQ: each question with its short answer, and the day the pack was made. */ faq?: readonly (readonly [string, string])[]; faq_day?: string; pinOk: (t: string) => boolean; pinDuress?: (t: string) => boolean }

/** NAVIGATION UPDATE 102.3: 00 goes to the Main menu from every menu with a Back line; 0 stays Back; the voice word back is 0. */
export const CH_MAIN_MENU = "00";
export const CH_SUB_MENUS: readonly ChScreen[] = ["product", "today", "stock", "help", "faq", "faq_one", "suggest", "sos"];
export const CH_VOICE_BACK = "back";
// MENU ORDER (owner 2026-12-18): numbered menus keep their numbers in every language; a long list shows CH_PER_PAGE lines and
// "9 More" for the next page (0 goes back a page, then to the menu); on a voice call an item may be said by its name.
export const CH_PER_PAGE = 8;
/** The questions a basic phone offers, in order (catalog/help.v1.json offline.basic_phone). */
export const CH_FAQ = ["offline", "money", "where_money", "states", "cant_sign_in", "reach_person", "fake_email", "report"] as const;
export const CH_FAQ_PER_PAGE = 3;
export const CH_MORE = "9";
const chFold = (s: string): string => String(s).trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
export const chHeard = (text: string, names: readonly string[] = []): string => {
  const t = (text ?? "").trim();
  if (t.toLowerCase() === CH_VOICE_BACK) return "0";
  if (names.length && !/^\d+$/.test(t)) { const i = names.findIndex((n) => chFold(n) === chFold(t)); if (i >= 0) return String(i + 1); }
  return t;
};
const chWindow = <T>(s: ChState, items: readonly T[]): [T[], boolean] => { const off = s.off ?? 0; return [items.slice(off, off + CH_PER_PAGE), off + CH_PER_PAGE < items.length]; };
/** The questions of the help pack on this page, and whether more follow. */
const chFaq = (s: ChState, ctx: Pick<ChCtx, "faq">): [(readonly [string, string])[], boolean] => { const l = ctx.faq ?? [], off = s.off ?? 0; return [l.slice(off, off + CH_FAQ_PER_PAGE), off + CH_FAQ_PER_PAGE < l.length]; };
/** The names on the page the person is on, in order, for chHeard. */
export const chShownNames = (s: ChState, ctx: Pick<ChCtx, "products" | "faq">): string[] => (s.screen === "faq" ? chFaq(s, ctx)[0].map((x) => x[0]) : s.screen === "product" || s.screen === "stock" ? chWindow(s, ctx.products)[0].map((p) => p[0]) : []);
const MM: ChLine = ["ch_main_menu", { n: CH_MAIN_MENU }];
/** The word SOS (catalog/protection.v1.json sos), typed or said, in any case, with or without full stops or wide letters. */
export const chAsksSos = (text: string): boolean => !/\p{Nd}/u.test(text ?? "") && (text ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}]/gu, "") === "sos";
export const chStart = (): ChState => ({ screen: "menu", prod: null, qty: null, off: 0 });

export function chPage(s: ChState, ctx: Omit<ChCtx, "pinOk">): ChLine[] {
  const P = ctx.products;
  switch (s.screen) {
    case "menu": return [["ch_title", {}], ...(ctx.status ? [["ch_say", { text: ctx.status }] as ChLine] : []), ...CH_MENU.map((k, i): ChLine => [`ch_menu_${k}`, { n: i + 1 }]), ["ch_end", { n: 0 }]];
    case "product": { const [shown, more] = chWindow(s, P); return [["ch_pick_product", {}], ...shown.map((p, i): ChLine => ["ch_product_line", { n: i + 1, name: p[0], price: p[1] }]), ...(more ? [["ch_more", { n: CH_MORE }] as ChLine] : []), ["ch_back", { n: 0 }], MM]; }
    case "qty": return [["ch_qty", { name: P[s.prod ?? 0]?.[0] ?? "" }]];
    case "pin": return [["ch_pin", { qty: s.qty ?? 0, name: P[s.prod ?? 0]?.[0] ?? "" }]];
    case "done": return [["ch_sale_saved", { receipt: ctx.receipt ?? "" }]];
    case "today": return [["ch_today", { count: ctx.today[0], total: ctx.today[1] }], ["ch_back", { n: 0 }], MM];
    case "stock": { const [shown, more] = chWindow(s, P); return [...shown.map((p): ChLine => ["ch_stock_line", { name: p[0], level: p[2] }]), ...(more ? [["ch_more", { n: CH_MORE }] as ChLine] : []), ["ch_back", { n: 0 }], MM]; }
    case "help": return [["ch_help", {}], ...(ctx.faq?.length ? [["ch_faq", { n: 1 }] as ChLine] : []), ["ch_back", { n: 0 }], MM];
    case "faq": { const [shown, more] = chFaq(s, ctx); return [...shown.map(([name], i): ChLine => ["ch_s_choice", { n: i + 1, name }]), ...(more ? [["ch_more", { n: CH_MORE }] as ChLine] : []), ["ch_back", { n: 0 }], MM]; }
    case "faq_one": return [["ch_say", { text: ctx.faq?.[s.one ?? 0]?.[1] ?? "" }], ["ch_faq_day", { day: ctx.faq_day ?? "" }], ["ch_back", { n: 0 }], MM];
    case "sos": return [["ch_sos", {}], ["ch_sos_yes", { n: 1 }], ["ch_back", { n: 0 }], MM];
    case "sos_sent": return [["ch_sos_sent", {}]];
    case "suggest": return [["ch_sg_write", {}], ["ch_back", { n: 0 }], MM];
    case "suggested": return [["ch_sg_saved", {}]];
    default: return [["ch_bye", {}]];
  }
}

const digit = (t: string): boolean => /^\d+$/.test(t);
export function chStep(state: ChState, text: string, ctx: ChCtx): [ChState, boolean, { sale: number; qty_milli: number; duress?: true } | { suggest: string } | { sos: true } | null] {
  const s: ChState = { ...state }, t = (text ?? "").trim();
  if (chAsksSos(t) && s.screen !== "bye" && s.screen !== "done") { s.screen = "sos_sent"; return [s, true, { sos: true }]; }   // help is never behind a menu or a PIN
  if (t === CH_MAIN_MENU && CH_SUB_MENUS.includes(s.screen)) return [chStart(), false, null];
  if ((s.screen === "product" || s.screen === "stock") && t === CH_MORE && chWindow(s, ctx.products)[1]) { s.off = (s.off ?? 0) + CH_PER_PAGE; return [s, false, null]; }
  if ((s.screen === "product" || s.screen === "stock") && t === "0" && (s.off ?? 0) > 0) { s.off = Math.max(0, (s.off ?? 0) - CH_PER_PAGE); return [s, false, null]; }
  switch (s.screen) {
    case "faq": {
      const [shown, more] = chFaq(s, ctx), off = s.off ?? 0;
      if (t === CH_MORE && more) s.off = off + CH_FAQ_PER_PAGE; else if (t === "0" && off > 0) s.off = Math.max(0, off - CH_FAQ_PER_PAGE); else if (t === "0") s.screen = "help"; else if (digit(t) && Number(t) >= 1 && Number(t) <= shown.length) { s.one = off + Number(t) - 1; s.screen = "faq_one"; }
      return [s, false, null];
    }
    case "faq_one": if (t === "0") s.screen = "faq"; return [s, false, null];
    case "menu":
      if (t === "0") { s.screen = "bye"; return [s, true, null]; }
      if (digit(t) && Number(t) >= 1 && Number(t) <= CH_MENU.length) s.screen = ({ sell: "product", today: "today", stock: "stock", help: "help", suggest: "suggest", sos: "sos" } as const)[CH_MENU[Number(t) - 1]!];
      return [s, false, null];
    case "product":
      if (t === "0") return [chStart(), false, null];
      if (digit(t) && Number(t) >= 1 && Number(t) <= chWindow(s, ctx.products)[0].length) { s.prod = (s.off ?? 0) + Number(t) - 1; s.screen = "qty"; }
      return [s, false, null];
    case "qty":
      if (digit(t) && Number(t) >= 1 && Number(t) <= 999) { s.qty = Number(t); s.screen = "pin"; }
      return [s, false, null];
    case "pin":
      if (ctx.pinOk(t)) { s.screen = "done"; return [s, true, { sale: s.prod ?? 0, qty_milli: (s.qty ?? 0) * 1000 }]; }
      if (ctx.pinDuress?.(t)) { s.screen = "done"; return [s, true, { sale: s.prod ?? 0, qty_milli: (s.qty ?? 0) * 1000, duress: true }]; }   // the same page; the cloud raises the alert silently
      return [chStart(), false, null];
    case "sos":
      if (t === "1") { s.screen = "sos_sent"; return [s, true, { sos: true }]; }
      return t === "0" ? [chStart(), false, null] : [s, false, null];
    case "suggest": { if (t === "0") return [chStart(), false, null]; const i = chIdea(t); if (!i) return [s, false, null]; s.screen = "suggested"; return [s, true, { suggest: i }]; }
    case "today": case "stock": case "help":
      if (s.screen === "help" && t === "1" && ctx.faq?.length) { s.screen = "faq"; s.off = 0; return [s, false, null]; }
      return t === "0" ? [chStart(), false, null] : [s, false, null];
    default: return [s, true, null];
  }
}

export type SmsCommand = { command: "sell"; product: number; qty_milli: number; pin: string } | { command: "today" | "stock" | "help" | "sos" | "sos_sent" } | { command: "suggest"; text?: string };
export function parseSms(text: string): SmsCommand | null {
  if (chAsksSos(text)) return { command: "sos_sent" };
  const parts = (text ?? "").trim().split(/\s+/);
  const first = parts[0] ?? "";
  if (!digit(first) || Number(first) < 1 || Number(first) > CH_MENU.length) return null;
  const what = CH_MENU[Number(first) - 1]!;
  if (what === "sell") {
    if (parts.length !== 4 || !parts.slice(1).every(digit) || Number(parts[1]) < 1 || Number(parts[2]) < 1 || Number(parts[2]) > 999) return { command: "help" };
    return { command: "sell", product: Number(parts[1]) - 1, qty_milli: Number(parts[2]) * 1000, pin: parts[3]! };
  }
  if (what === "sos" && parts.length === 2 && parts[1] === "1") return { command: "sos_sent" };
  if (what === "suggest") { const i = chIdea(parts.slice(1).join(" ")); return i ? { command: "suggest", text: i } : { command: "suggest" }; }
  return { command: what };
}

// ---- LynkQueue for a person with a basic phone (build section 3B): the port of queue_start, queue_page, queue_step and parse_queue_sms
export const Q_LATE = 8, Q_LEAVE = 9;
export interface ChQState { screen: "sections" | "ticket" | "left" | "bye" }
export interface ChQTicket { number: string; place: number; minutes: number; state: string; late_used: boolean; counter?: string }
export interface ChQCtx { place: string; sections: [string, number, number, boolean][]; ticket: ChQTicket | null; ask?: Partial<Record<AskIntent, readonly string[]>> }
export type ChQAction = { join: number } | { running_late: true } | { leave: true } | { ask: AskIntent | "unknown" };
export const chQStart = (hasTicket = false): ChQState => ({ screen: hasTicket ? "ticket" : "sections" });
export function chQPage(s: ChQState, ctx: ChQCtx): ChLine[] {
  if (s.screen === "sections") return [["ch_q_title", { place: ctx.place }], ...ctx.sections.map((sec, i): ChLine => [sec[3] ? "ch_q_section" : "ch_q_section_closed", { n: i + 1, name: sec[0], waiting: sec[1], minutes: sec[2] }]), ["ch_end", { n: 0 }]];
  if (s.screen === "ticket" && ctx.ticket) {
    const tk = ctx.ticket;
    if (tk.state !== "waiting") return [[tk.state === "called" ? "ch_q_called" : "ch_q_over", { number: tk.number, counter: tk.counter ?? "" }]];
    return [["ch_q_ticket", { number: tk.number, place: tk.place, minutes: tk.minutes }], ...(tk.late_used ? [] : [["ch_q_late", { n: 1 }] as ChLine]), ["ch_q_leave", { n: 2 }], ["ch_end", { n: 0 }]];
  }
  if (s.screen === "left") return [["ch_q_left", {}]];
  return [["ch_bye", {}]];
}
export function chQStep(state: ChQState, text: string, ctx: ChQCtx): [ChQState, boolean, ChQAction | null] {
  const s: ChQState = { ...state }, t = (text ?? "").trim();
  if (s.screen === "sections") {
    if (t === "0") { s.screen = "bye"; return [s, true, null]; }
    if (digit(t) && Number(t) >= 1 && Number(t) <= ctx.sections.length && ctx.sections[Number(t) - 1]![3]) { s.screen = "ticket"; return [s, false, { join: Number(t) - 1 }]; }
    return [s, false, null];
  }
  if (s.screen === "ticket" && ctx.ticket) {
    const tk = ctx.ticket;
    if (t === "0" || tk.state !== "waiting") { s.screen = "bye"; return [s, true, null]; }
    if (t === "1" && !tk.late_used) return [s, false, { running_late: true }];
    if (t === "2") { s.screen = "left"; return [s, true, { leave: true }]; }
    if (t && !digit(t) && ctx.ask) return [s, false, { ask: askIntent(t, ctx.ask) ?? "unknown" }];   // a question in words (section 6)
    return [s, false, null];
  }
  return [s, true, null];
}
export function parseQueueSms(text: string, sections: number): { command: "running_late" | "leave" } | { command: "join"; section: number } | null {
  const t = (text ?? "").trim(); if (!digit(t)) return null;
  const n = Number(t);
  if (n === Q_LATE) return { command: "running_late" };
  if (n === Q_LEAVE) return { command: "leave" };
  if (n >= 1 && n <= Math.min(sections, Q_LATE - 1)) return { command: "join", section: n - 1 };
  return null;
}

// ---- LynkSurvey for a person with a basic phone (build section 3B): the port of survey_start, survey_page and survey_step
export const S_TYPES = ["rating", "stars", "score", "yes_no", "choice"] as const;
export interface ChSQuestion { id: string; type: string; text: string; choices?: string[] }
export interface ChSCtx { org: string; minutes: number; anonymous: boolean; questions: ChSQuestion[] }
export type ChSAnswer = { q: string; number: number } | { q: string; choice: string };
export interface ChSState { screen: "intro" | "question" | "done" | "bye"; i: number; answers: ChSAnswer[] }
export const chSStart = (): ChSState => ({ screen: "intro", i: 0, answers: [] });
const asked = (ctx: ChSCtx): ChSQuestion[] => ctx.questions.filter((q) => (S_TYPES as readonly string[]).includes(q.type));
export function chSPage(s: ChSState, ctx: ChSCtx): ChLine[] {
  const qs = asked(ctx);
  if (s.screen === "intro") return [["ch_s_intro", { org: ctx.org, count: qs.length, minutes: ctx.minutes }], ...(ctx.anonymous ? [["ch_s_anon", {}] as ChLine] : []), ["ch_s_start", { n: 1 }], ["ch_end", { n: 0 }]];
  if (s.screen === "question") {
    const q = qs[s.i]!, head: ChLine[] = [["ch_s_q", { i: s.i + 1, of: qs.length, text: q.text }]];
    if (q.type === "rating" || q.type === "stars") return [...head, ["ch_s_rate", {}]];
    if (q.type === "score") return [...head, ["ch_s_score", {}]];
    if (q.type === "yes_no") return [...head, ["ch_s_yes", { n: 1 }], ["ch_s_no", { n: 2 }]];
    return [...head, ...(q.choices ?? []).map((c, i): ChLine => ["ch_s_choice", { n: i + 1, name: c }])];
  }
  if (s.screen === "done") return [["ch_s_done", {}]];
  return [["ch_bye", {}]];
}
function reply(q: ChSQuestion, t: string): ChSAnswer | null {
  if (!digit(t)) return null;
  const n = Number(t);
  if ((q.type === "rating" || q.type === "stars") && n >= 1 && n <= 5) return { q: q.id, number: n };
  if (q.type === "score" && n >= 0 && n <= 10) return { q: q.id, number: n };
  if (q.type === "yes_no" && (n === 1 || n === 2)) return { q: q.id, choice: n === 1 ? "yes" : "no" };
  if (q.type === "choice" && n >= 1 && n <= (q.choices ?? []).length) return { q: q.id, choice: q.choices![n - 1]! };
  return null;
}
export function chSStep(state: ChSState, text: string, ctx: ChSCtx): [ChSState, boolean, { answers: ChSAnswer[] } | null] {
  const s: ChSState = { ...state, answers: [...state.answers] }, t = (text ?? "").trim(), qs = asked(ctx);
  if (s.screen === "intro") {
    if (t === "0" || !qs.length) { s.screen = "bye"; return [s, true, null]; }
    if (t === "1") { s.screen = "question"; return [s, false, null]; }
    return [s, false, null];
  }
  if (s.screen === "question") {
    const a = reply(qs[s.i]!, t); if (!a) return [s, false, null];
    s.answers.push(a);
    if (s.i + 1 < qs.length) { s.i += 1; return [s, false, null]; }
    s.screen = "done"; return [s, true, { answers: s.answers }];
  }
  return [s, true, null];
}

export function chRender(lines: ChLine[], words: (key: string) => string): string {
  return lines.map(([k, v]) => words(k).replace(/\{(\w+)\}/g, (m, n: string) => (n in v ? String(v[n]) : m))).join("\n");
}

// ---- A clinic's medicine plan by phone call (MED-31): the port of plan_start, plan_page and plan_step
export const P_AGAIN = "9", P_TRIES = 2, P_SILENT = 3;
export interface ChPLine { id: string; name: string; how: string; times: string[] }
export interface ChPCtx { place: string; asks_year: boolean; year: (t: string) => boolean; plan: ChPLine[]; due: string[]; can_wait: boolean; minutes: number }
export interface ChPState { screen: "hello" | "year" | "line" | "due" | "ill" | "know" | "person" | "later" | "wait" | "thanks" | "missed"; kind: "plan" | "dose"; i: number; wrong: number; silent: number }
export type ChPAction = { later: true } | { no_answer: true } | { understood: true } | { person: "year" | "plan" | "ill" } | { taken: string } | { wait: string } | { not_taken: string };
export const chPStart = (kind: "plan" | "dose" = "plan"): ChPState => ({ screen: "hello", kind, i: 0, wrong: 0, silent: 0 });
const planFirst = (s: ChPState): ChPState => ({ ...s, screen: s.kind === "plan" ? "line" : "due", i: 0, wrong: 0, silent: 0 });
export function chPPage(s: ChPState, ctx: ChPCtx): ChLine[] {
  const again: ChLine[] = s.wrong ? [["ch_m_try", {}]] : [];
  switch (s.screen) {
    case "hello": return [["ch_m_hello", { place: ctx.place }], ["ch_m_me", { n: 1 }], ["ch_m_later", { n: 2 }]];
    case "year": return [...again, ["bp_birth_year", {}]];
    case "line": { const x = ctx.plan[s.i]!; return [...again, ["ch_m_line", { i: s.i + 1, of: ctx.plan.length, name: x.name }], ["ch_m_how", { how: x.how }], ["ch_m_count", { times: x.times.join(", ") }], ["ch_m_again", { n: P_AGAIN }]]; }
    case "due": { const x = ctx.plan.find((y) => y.id === ctx.due[s.i])!; return [["ch_m_due", { name: x.name }], ["ch_m_how", { how: x.how }], ["ch_m_taken", { n: 1 }], ["ch_m_not", { n: 2 }], ["ch_m_ill", { n: 3 }]]; }
    case "ill": return [["ch_m_serious", {}], ["ch_m_person", { place: ctx.place }]];
    case "know": return [["ch_m_know", {}]];
    case "person": return [["ch_m_person", { place: ctx.place }]];
    case "later": return [["ch_bye", {}]];
    case "wait": return [["ch_m_wait", { minutes: ctx.minutes }]];
    case "thanks": return [["ch_bye", {}]];
    case "missed": return [["ch_m_missed", {}]];
  }
}
export function chPStep(state: ChPState, text: string, ctx: ChPCtx): [ChPState, boolean, ChPAction | null] {
  const s: ChPState = { ...state }, t = text.trim();
  if (["hello", "year", "line", "due"].includes(s.screen) && !digit(t)) { s.silent += 1; if (s.silent >= P_SILENT) return [{ ...s, screen: "later" }, true, { no_answer: true }]; return [s, false, null]; }
  if (s.screen === "hello") {
    if (t === "1") return [ctx.asks_year ? { ...s, screen: "year", silent: 0 } : planFirst(s), false, null];
    return t === "2" ? [{ ...s, screen: "later" }, true, { later: true }] : [s, false, null];
  }
  if (s.screen === "year") {
    if (ctx.year(t)) return [planFirst(s), false, null];
    s.wrong += 1; return s.wrong >= P_TRIES ? [{ ...s, screen: "person" }, true, { person: "year" }] : [s, false, null];
  }
  if (s.screen === "line") {
    if (t === P_AGAIN) return [s, false, null];
    if (Number(t) === ctx.plan[s.i]!.times.length) { s.wrong = 0; if (s.i + 1 < ctx.plan.length) { s.i += 1; return [s, false, null]; } return [{ ...s, screen: "know" }, true, { understood: true }]; }
    s.wrong += 1; return s.wrong >= P_TRIES ? [{ ...s, screen: "person" }, true, { person: "plan" }] : [s, false, null];
  }
  if (s.screen === "due" && (t === "1" || t === "2" || t === "3")) {
    const x = ctx.due[s.i]!; if (t === "3") return [{ ...s, screen: "ill" }, true, { person: "ill" }];
    const act: ChPAction = t === "1" ? { taken: x } : ctx.can_wait ? { wait: x } : { not_taken: x }; if (t === "2") s.wrong += 1;
    if (s.i + 1 < ctx.due.length) { s.i += 1; return [s, false, act]; }
    return [{ ...s, screen: !s.wrong ? "thanks" : ctx.can_wait ? "wait" : "missed" }, true, act];
  }
  return [s, s.screen !== "due", null];
}
