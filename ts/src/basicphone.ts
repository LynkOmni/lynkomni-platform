/** Sign-up, sign-in, help and notifications on phones with no apps (MASTER UPDATE sections 54, 55 and 62; build section 3):
 *  the TypeScript port of identity/basic_phone.py, proved by contract/vectors/basicphone.v1.json. One engine for USSD, text
 *  messages and a voice menu; pages are word keys with values, so every channel speaks the person's language. A number alone
 *  never opens an account (the PIN is the second proof); recovery is online only; no secret is ever shown, except the recovery
 *  code once, to the person who just created the account. */
import { pinProblem } from "./signin.js";
import { ageCheck } from "./waysin.js";
import { CH_MAIN_MENU, CH_MORE } from "./channels.js";

export type BpScreen = "welcome" | "pin" | "locked" | "age" | "age_month" | "age_day" | "age_confirm" | "too_young" | "username" | "new_pin" | "pin_again" | "terms" | "created" | "home"
  | "messages" | "read" | "help" | "states" | "state" | "pin_help" | "pin_reset" | "pin_reset_sent" | "pin_reset_shop" | "link_sent" | "handed" | "articles" | "article" | "plans" | "app" | "app_pin" | "app_done" | "bye";
export interface BpState { screen: BpScreen; signed_in: boolean; limited: boolean; username: string | null; pin: string | null; note: [string, Record<string, string | number>] | null; pick: number | null; back: BpScreen; birth: number[] | null; at: number; app: BpSignin | null }
/** An app on another screen that waits for a yes: id, app, screen, the facts it needs in the person's language, the numbers to choose from. */
export type BpSignin = readonly [string, string, string, string, readonly string[]];
export type BpLine = [string, Record<string, string | number>];
/** age: the age needed (never shown); today: [y, m, d]; age_blocked: this number came out under age and no ID check cleared it;
 *  security_unread: an unread security alert waits and is shown first on the home page. */
export interface BpCtx { age: number; signins?: readonly BpSignin[]; today: [number, number, number]; age_blocked?: boolean; lines: [string, string][]; /** The public help articles in the person's language: id, title, short answer. */ articles?: [string, string, string][]; recovery?: string; case?: string; security_unread?: boolean; /** Only for the owner or billing manager: LynkSaver, each figure already written for the person. */ plans?: { count: number; saves: boolean; saved: string; pct: string; up_to: string; next: [string, string] | null } }
export type PinCheck = "ok" | "duress" | "locked" | ["wrong", number];
export interface BpRules { pinCheck: (pin: string) => PinCheck; usernameCheck: (u: string) => string | null; taken: (u: string) => boolean }
export type BpAction = { app_answer: { id: string; yes: boolean; number?: string; pin?: string }; duress?: true } | { sign_in: true; duress?: true } | { wrong_pin: number } | { create: { username: string; pin: string } } | { read: string } | { send_link: string } | { hand_over: "help" } | { pin_reset: "menu" } | { age_refused: true };

export const BP_WELCOME = ["sign_in", "create", "help"] as const;
export const BP_HELP = ["states", "pin_help", "pin_reset", "link", "person", "articles"] as const;
export const BP_STATES = ["queued", "sent", "accepted", "confirmed", "failed"] as const;
export const BP_MAX_LINES = 5;
export const BP_ARTICLES_SHOWN = 2;

export const bpStart = (): BpState => ({ screen: "welcome", signed_in: false, limited: false, username: null, pin: null, note: null, pick: null, back: "welcome", birth: null, at: 0, app: null });

/** The menus with a Back line, which take 00 for the Main menu too (identity/basic_phone.py MENUS). */
export const BP_MENUS: readonly string[] = ["terms", "messages", "read", "help", "states", "state", "pin_help", "pin_reset", "articles", "article", "app", "plans"];
export function bpPage(state: BpState, ctx: BpCtx): BpLine[] {
  if (state.limited) ctx = { ...ctx, lines: [], signins: [] };                 // the duress home: the same pages, no messages
  const note: BpLine[] = state.note ? [state.note] : [];
  const back: BpLine[] = [["ch_back", { n: 0 }], ["ch_main_menu", { n: CH_MAIN_MENU }]];   // NAVIGATION UPDATE 102.3: 0 Back, 00 Main menu
  switch (state.screen) {
    case "welcome": return [["bp_title", {}], ...BP_WELCOME.map((k, i): BpLine => [`bp_${k}`, { n: i + 1 }]), ["ch_end", { n: 0 }]];
    case "pin": return [...note, ["bp_enter_pin", {}]];
    case "locked": return [["bp_locked", {}]];
    case "age": return [...note, ["bp_birth_forget", {}], ["bp_birth_year", {}]];
    case "age_month": return [...note, ["bp_birth_month", {}]];
    case "age_day": return [...note, ["bp_birth_day", {}]];
    case "age_confirm": { const [y = 0, m = 0, d = 0] = state.birth ?? []; return [["bp_birth_confirm", { d, m, y }], ["bp_yes", { n: 1 }], ["bp_change", { n: 2 }]]; }
    case "too_young": return [["bp_too_young", {}]];
    case "username": return [...note, ["bp_username", {}]];
    case "new_pin": return [...note, ["bp_new_pin", {}]];
    case "pin_again": return [["bp_pin_again", {}]];
    case "terms": return [["bp_terms", {}], ["bp_agree", { n: 1 }], ...back];
    case "created": return [["bp_created", { username: state.username ?? "" }], ["bp_recovery", { code: ctx.recovery ?? "" }], ["bp_limits", {}]];
    case "home": return [...(ctx.security_unread ? [["bp_alert", {}] as BpLine] : []), ["bp_home", {}], ["bp_messages", { n: 1, count: ctx.lines.length }], ["bp_help", { n: 2 }], ...(ctx.signins?.length ? [["bp_app_line", { n: 3, count: ctx.signins.length }] as BpLine] : []), ...(ctx.plans ? [["bp_plans", { n: 4 }] as BpLine] : []), ["ch_end", { n: 0 }]];
    case "plans": { const p = ctx.plans!, n = state.limited ? 0 : p.count, next = state.limited ? null : p.next;   // the duress view shows no money
      return [n > 1 && p.saves ? ["bp_pl_on", { n, amount: p.saved, pct: p.pct }] : n ? ["bp_pl_one", {}] : ["bp_pl_zero", { pct: p.up_to }], ...(next ? [["bp_pl_next", { date: next[0], price: next[1] }] as BpLine] : []), ...back]; }
    case "app": { const [, app, screen, facts, numbers] = state.app!; return [["bp_app_asks", { app }], ...(screen ? [["bp_msg_read", { title: screen }] as BpLine] : []), ...(facts ? [["bp_app_gets", { facts }] as BpLine] : []), ["bp_app_number", { numbers: numbers.join(" ") }], ["bp_app_no", { n: 1 }], ...back]; }
    case "app_pin": return [...note, ["bp_enter_pin", {}]];
    case "app_done": return [["bp_app_done", {}]];
    case "messages": {
      const lines = ctx.lines.slice(0, BP_MAX_LINES);
      return [...(lines.length ? lines.map(([, t], i): BpLine => ["bp_msg_line", { n: i + 1, title: t }]) : [["bp_no_messages", {}] as BpLine]), ...back];
    }
    case "read": return state.pick !== null && state.pick < ctx.lines.length ? [["bp_msg_read", { title: ctx.lines[state.pick]![1] }], ...back] : back;
    case "help": return [["bp_help_title", {}], ...BP_HELP.map((k, i): BpLine => [`bp_help_${k}`, { n: i + 1 }]), ...back];
    case "articles": { const arts = ctx.articles ?? []; return [...arts.slice(state.at, state.at + BP_ARTICLES_SHOWN).map((a, i): BpLine => ["bp_msg_line", { n: i + 1, title: a[1] }]), ...(arts.length > BP_ARTICLES_SHOWN ? [["ch_more", { n: CH_MORE }] as BpLine] : []), ...back]; }
    case "article": return [["bp_msg_read", { title: ctx.articles?.[state.pick ?? 0]?.[2] ?? "" }], ["bp_help_link", { n: 1 }], ...back];
    case "states": return [["bp_states_title", {}], ...BP_STATES.map((k, i): BpLine => [`bp_state_${k}`, { n: i + 1 }]), ...back];
    case "state": return [[`kp_state_${BP_STATES[state.pick ?? 0]}`, {}], ...back];
    case "pin_help": return [["bp_pin_help", {}], ...back];
    case "pin_reset": return [["bp_pin_reset", {}], ["bp_pin_reset_menu", { n: 1 }], ["bp_pin_reset_shop", { n: 2 }], ...back];
    case "pin_reset_sent": return [["bp_pin_reset_sent", {}]];
    case "pin_reset_shop": return [["bp_pin_reset_at_shop", {}]];
    case "link_sent": return [["bp_link_sent", {}]];
    case "handed": return [["bp_handed", { case: ctx.case ?? "" }]];
    default: return [["ch_bye", {}]];
  }
}

const to = (s: BpState, screen: BpScreen, note: BpState["note"] = null): BpState => ({ ...s, screen, note });
const num = (t: string): boolean => /^\d+$/.test(t);

export function bpStep(state: BpState, text: string, ctx: BpCtx, rules: BpRules): [BpState, boolean, BpAction | null] {
  const s: BpState = { ...state }, t = (text ?? "").trim(), n = num(t) ? Number(t) : -1;
  if (t === CH_MAIN_MENU && BP_MENUS.includes(s.screen)) return [s.signed_in ? to(s, "home") : bpStart(), false, null];   // before sign-in nothing half typed is kept
  switch (s.screen) {
    case "welcome": {
      if (t === "0") return [to(s, "bye"), true, null];
      const pick = n >= 1 && n <= BP_WELCOME.length ? BP_WELCOME[n - 1] : null;
      if (pick === "sign_in") return [to(s, "pin"), false, null];
      if (pick === "create") return ctx.age_blocked ? [to(s, "too_young"), true, null] : [to(s, "age"), false, null];
      if (pick === "help") return [to({ ...s, back: "welcome" }, "help"), false, null];
      return [s, false, null];
    }
    case "pin": {
      const r = rules.pinCheck(t);
      if (r === "ok") return [to({ ...s, signed_in: true }, "home"), false, { sign_in: true }];
      if (r === "duress") return [to({ ...s, signed_in: true, limited: true }, "home"), false, { sign_in: true, duress: true }];
      if (r === "locked") return [to(s, "locked"), true, null];
      return [to(s, "pin", ["bp_wrong_pin", { left: r[1] }]), false, { wrong_pin: r[1] }];
    }
    case "age":
      if (num(t) && t.length === 4) return [to({ ...s, birth: [n] }, "age_month"), false, null];
      return [to(s, "age", ["bp_birth_invalid", {}]), false, null];
    case "age_month":
      if (n >= 1 && n <= 12) return [to({ ...s, birth: [...(s.birth ?? []), n] }, "age_day"), false, null];
      return [to(s, "age_month", ["bp_birth_invalid", {}]), false, null];
    case "age_day": {
      if (!(n >= 1 && n <= 31)) return [to(s, "age_day", ["bp_birth_invalid", {}]), false, null];
      const [y = 0, m = 0] = s.birth ?? [];
      if (ageCheck(y, m, n, ctx.today, ctx.age) === "no_such_date") return [to({ ...s, birth: null }, "age", ["bp_birth_invalid", {}]), false, null];
      return [to({ ...s, birth: [y, m, n] }, "age_confirm"), false, null];
    }
    case "age_confirm": {
      if (t === "2") return [to({ ...s, birth: null }, "age"), false, null];
      if (t !== "1") return [s, false, null];
      const [y = 0, m = 0, d = 0] = s.birth ?? [], cleared = { ...s, birth: null };   // confirmed once, then forgotten
      if (ageCheck(y, m, d, ctx.today, ctx.age) === "under") return [to(cleared, "too_young"), true, { age_refused: true }];
      return [to(cleared, "username"), false, null];
    }
    case "username": {
      const u = t.toLowerCase().replace(/^@/, "");
      const why = rules.usernameCheck(u);
      if (why) return [to(s, "username", [`username_${why}`, {}]), false, null];
      if (rules.taken(u)) return [to(s, "username", ["username_taken", {}]), false, null];
      return [to({ ...s, username: u }, "new_pin"), false, null];
    }
    case "new_pin":
      if (pinProblem(t)) return [to(s, "new_pin", ["bp_pin_rule", {}]), false, null];
      return [to({ ...s, pin: t }, "pin_again"), false, null];
    case "pin_again":
      if (t !== s.pin) return [to({ ...s, pin: null }, "new_pin", ["bp_pin_mismatch", {}]), false, null];
      return [to(s, "terms"), false, null];
    case "terms":
      if (t === "0") return [bpStart(), false, null];
      if (t === "1") return [to({ ...s, pin: null }, "created"), true, { create: { username: s.username ?? "", pin: s.pin ?? "" } }];
      return [s, false, null];
    case "home":
      if (t === "0") return [to(s, "bye"), true, null];
      if (t === "1") return [to(s, "messages"), false, null];
      if (t === "2") return [to({ ...s, back: "home" }, "help"), false, null];
      if (t === "4" && ctx.plans) return [to(s, "plans"), false, null];
      if (t === "3" && ctx.signins?.length && !s.limited) return [to({ ...s, app: ctx.signins[0]! }, "app"), false, null];
      return [s, false, null];
    case "plans": return t === "0" ? [to(s, "home"), false, null] : [s, false, null];
    case "app": {
      const [id, , , , numbers] = s.app!;
      if (t === "0") return [to(s, "home"), false, null];
      if (t === "1") return [to(s, "app_done"), true, { app_answer: { id, yes: false } }];
      return numbers.includes(t) ? [to({ ...s, pick: numbers.indexOf(t) }, "app_pin"), false, null] : [s, false, null];
    }
    case "app_pin": {                                               // the PIN again: a phone left open signs nobody in
      const r = rules.pinCheck(t);
      if (r === "locked") return [to(s, "locked"), true, null];
      if (r !== "ok" && r !== "duress") return [to(s, "app_pin", ["bp_wrong_pin", { left: r[1] }]), false, { wrong_pin: r[1] }];
      return [to(s, "app_done"), true, { app_answer: { id: s.app![0], number: s.app![4][s.pick ?? 0]!, yes: true, pin: t }, ...(r === "duress" ? { duress: true as const } : {}) }];   // the same words for every end
    }
    case "messages": {
      if (t === "0") return [to(s, "home"), false, null];
      const lines = ctx.lines.slice(0, BP_MAX_LINES);
      if (n >= 1 && n <= lines.length) return [to({ ...s, pick: n - 1 }, "read"), false, { read: lines[n - 1]![0] }];
      return [s, false, null];
    }
    case "read": return t === "0" ? [to(s, "messages"), false, null] : [s, false, null];
    case "help": {
      if (t === "0") return [to(s, s.back || "welcome"), false, null];
      const pick = n >= 1 && n <= BP_HELP.length ? BP_HELP[n - 1] : null;
      if (pick === "states") return [to(s, "states"), false, null];
      if (pick === "pin_help") return [to(s, "pin_help"), false, null];
      if (pick === "pin_reset") return [to(s, "pin_reset"), false, null];
      if (pick === "link") return [to(s, "link_sent"), true, { send_link: "help" }];
      if (pick === "person") return [to(s, "handed"), true, { hand_over: "help" }];
      if (pick === "articles" && ctx.articles?.length) return [to({ ...s, at: 0 }, "articles"), false, null];
      return [s, false, null];
    }
    case "articles": {
      const arts = ctx.articles ?? [];
      if (t === "0") return [to(s, "help"), false, null];
      if (t === CH_MORE && arts.length > BP_ARTICLES_SHOWN) return [{ ...s, at: s.at + BP_ARTICLES_SHOWN < arts.length ? s.at + BP_ARTICLES_SHOWN : 0 }, false, null];   // after the last page, the first again
      if (n >= 1 && n <= arts.slice(s.at, s.at + BP_ARTICLES_SHOWN).length) return [to({ ...s, pick: s.at + n - 1 }, "article"), false, null];
      return [s, false, null];
    }
    case "article":
      if (t === "0") return [to(s, "articles"), false, null];
      if (t === "1") return [to(s, "link_sent"), true, { send_link: ctx.articles![s.pick ?? 0]![0] }];
      return [s, false, null];
    case "states":
      if (t === "0") return [to(s, "help"), false, null];
      if (n >= 1 && n <= BP_STATES.length) return [to({ ...s, pick: n - 1 }, "state"), false, null];
      return [s, false, null];
    case "pin_reset":
      if (t === "0") return [to(s, "help"), false, null];
      if (t === "1") return [to(s, "pin_reset_sent"), true, { pin_reset: "menu" }];
      if (t === "2") return [to(s, "pin_reset_shop"), true, null];
      return [s, false, null];
    case "state": case "pin_help":
      return t === "0" ? [to(s, s.screen === "state" ? "states" : "help"), false, null] : [s, false, null];
    default: return [s, true, null];
  }
}

export function textNotification(title: string, record: string | null, words: (k: string) => string): string {
  return [title, ...(record ? [`${words("msg_record")} ${record}`] : []), words("bp_read_more")].join(" ");
}
