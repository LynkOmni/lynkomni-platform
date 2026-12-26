/** Sign-up, sign-in, help and notifications on phones with no apps (MASTER UPDATE sections 54, 55 and 62; build section 3):
 *  the TypeScript port of identity/basic_phone.py, proved by contract/vectors/basicphone.v1.json. One engine for USSD, text
 *  messages and a voice menu; pages are word keys with values, so every channel speaks the person's language. A number alone
 *  never opens an account (the PIN is the second proof); recovery is online only; no secret is ever shown, except the recovery
 *  code once, to the person who just created the account. */
import { pinProblem } from "./signin.js";
import { ageCheck, displayNameProblem, displayNameStart, legalNameProblem } from "./waysin.js";
import { CH_MAIN_MENU, CH_MORE } from "./channels.js";

export type BpScreen = "welcome" | "pin" | "locked" | "age" | "age_month" | "age_day" | "age_confirm" | "too_young" | "username" | "new_pin" | "pin_again" | "terms" | "created" | "home"
  | "messages" | "read" | "help" | "states" | "state" | "pin_help" | "pin_reset" | "pin_reset_sent" | "pin_reset_shop" | "link_sent" | "handed" | "articles" | "article" | "app" | "app_pin" | "app_done"
  | "legal" | "show_name" | "me" | "names" | "name_new" | "name_saved" | "legal_fix" | "name_code" | "name_ask" | "name_ask_pin" | "name_kept" | "leave" | "bill_number" | "bill" | "bill_pin" | "bill_sent" | "bye";
/** An invoice held on paper: id, who asks, the amount, the day it is due (both as the person writes them) and whether anything is still to pay. */
export type BpBill = readonly [string, string, string, string, boolean];
export interface BpState { screen: BpScreen; signed_in: boolean; limited: boolean; username: string | null; pin: string | null; note: [string, Record<string, string | number>] | null; pick: number | null; back: BpScreen; birth: number[] | null; at: number; app: BpSignin | null; legal: string | null; shown: string | null; bill: BpBill | null; /** the one-time code for a shop or agent point */ code: string | null }
/** An app on another screen that waits for a yes: id, app, screen, the facts it needs in the person's language, the numbers to choose from. */
export type BpSignin = readonly [string, string, string, string, readonly string[]];
export type BpLine = [string, Record<string, string | number>];
/** age: the age needed (never shown); today: [y, m, d]; age_blocked: this number came out under age and no ID check cleared it;
 *  security_unread: an unread security alert waits and is shown first on the home page. */
export interface BpCtx { /** what others see, the username, whether a typing mistake in the legal name may still be fixed, and whether the name was changed too often */ names?: { shown: string; username: string; fix?: boolean; often?: boolean; /** a new name typed at a shop or agent point that waits for this person's word: id, which name, the name, where */ asked?: readonly [string, "shown" | "legal", string, string] | null }; /** the leave days left at work: what, and how many */ leave?: readonly (readonly [string, string])[]; age: number; signins?: readonly BpSignin[]; today: [number, number, number]; age_blocked?: boolean; lines: [string, string][]; /** The public help articles in the person's language: id, title, short answer. */ articles?: [string, string, string][]; recovery?: string; case?: string; security_unread?: boolean }
export type PinCheck = "ok" | "duress" | "locked" | ["wrong", number];
export interface BpRules { /** a new one-time code for a shop or agent point; quiet: after a duress PIN, one that opens nothing */ nameCode: (quiet: boolean) => string; /** an invoice by the 12 digits on the paper: null when nothing can be shown, the minutes to wait after too many wrong ones */ bill: (digits: string) => BpBill | number | null; pinCheck: (pin: string) => PinCheck; usernameCheck: (u: string) => string | null; taken: (u: string) => boolean }
export type BpAction = { name_answer: { id: string; yes: boolean; pin?: string }; duress?: true } | { show_name: string; duress?: true } | { fix_legal: string; duress?: true } | { pay_bill: string; pin: string; duress?: true } | { app_answer: { id: string; yes: boolean; number?: string; pin?: string }; duress?: true } | { sign_in: true; duress?: true } | { wrong_pin: number } | { create: { username: string; pin: string; legal: string; shown: string } } | { read: string } | { send_link: string } | { hand_over: "help" } | { pin_reset: "menu" } | { age_refused: true };

export const BP_WELCOME = ["sign_in", "create", "help"] as const;
export const BP_HELP = ["states", "pin_help", "pin_reset", "link", "person", "articles"] as const;
export const BP_STATES = ["queued", "sent", "accepted", "confirmed", "failed"] as const;
export const BP_MAX_LINES = 5;
export const BP_ARTICLES_SHOWN = 2;

export const bpStart = (): BpState => ({ screen: "welcome", signed_in: false, limited: false, username: null, pin: null, note: null, pick: null, back: "welcome", birth: null, at: 0, app: null, legal: null, shown: null, bill: null, code: null });

/** The menus with a Back line, which take 00 for the Main menu too (identity/basic_phone.py MENUS). */
export const BP_MENUS: readonly string[] = ["terms", "messages", "read", "help", "states", "state", "pin_help", "pin_reset", "articles", "article", "app", "me", "names", "name_code", "name_ask", "leave", "bill"];
export const BP_ME = ["names", "leave", "bill_number"] as const;
export function bpPage(state: BpState, ctx: BpCtx): BpLine[] {
  if (state.limited) ctx = { ...ctx, lines: [], signins: [], leave: [] };                 // the duress home: the same pages, no messages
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
    case "legal": case "legal_fix": return [...note, ["bp_legal", {}]];
    case "show_name": return [...note, ["bp_show", { name: displayNameStart(state.legal ?? "") }]];
    case "new_pin": return [...note, ["bp_new_pin", {}]];
    case "pin_again": return [["bp_pin_again", {}]];
    case "terms": return [["bp_terms", {}], ["bp_agree", { n: 1 }], ...back];
    case "created": return [["bp_created", { username: state.username ?? "" }], ["bp_recovery", { code: ctx.recovery ?? "" }], ["bp_limits", {}]];
    case "home": return [...(ctx.security_unread ? [["bp_alert", {}] as BpLine] : []), ["bp_home", {}], ["bp_messages", { n: 1, count: ctx.lines.length }], ["bp_help", { n: 2 }], ...(ctx.signins?.length ? [["bp_app_line", { n: 3, count: ctx.signins.length }] as BpLine] : []), ["bp_me", { n: 4 }], ["ch_end", { n: 0 }]];
    case "app": { const [, app, screen, facts, numbers] = state.app!; return [["bp_app_asks", { app }], ...(screen ? [["bp_msg_read", { title: screen }] as BpLine] : []), ...(facts ? [["bp_app_gets", { facts }] as BpLine] : []), ["bp_app_number", { numbers: numbers.join(" ") }], ["bp_app_no", { n: 1 }], ...back]; }
    case "app_pin": return [...note, ["bp_enter_pin", {}]];
    case "app_done": return [["bp_app_done", {}]];
    case "me": return [...BP_ME.map((k, i): BpLine => [`bp_me_${k}`, { n: i + 1 }]), ...back];
    case "names": { const n = ctx.names ?? { shown: "", username: "" }; if (note.length) return [...note, ...back]; return [["bp_names_now", { name: n.shown, username: n.username }], ["bp_names_change", { n: 1 }], n.fix ? ["bp_names_fix", { n: 2 }] : ["bp_names_shop", { n: 2 }], ...back]; }
    case "name_code": return [["bp_nc_code", { code: state.code ?? "" }], ["bp_nc_how", {}], ...back];
    case "name_ask": { const [, kind, name, where] = ctx.names!.asked!; return [[kind === "legal" ? "bp_na_legal" : "bp_na_shown", { where, name }], ["bp_yes", { n: 1 }], ["bp_na_no", { n: 2 }], ...back]; }
    case "name_ask_pin": return [...note, ["bp_enter_pin", {}]];
    case "name_kept": return [["bp_na_kept", {}]];
    case "name_new": return [...note, ["bp_name_type", {}]];
    case "name_saved": return [["bp_name_saved", {}]];
    case "leave": return [...(ctx.leave?.length ? ctx.leave.slice(0, BP_MAX_LINES).map(([title, days]): BpLine => ["bp_leave_line", { title, days }]) : [["bp_leave_none", {}] as BpLine]), ...back];
    case "bill_number": return [...note, ["bp_bill_type", {}]];
    case "bill": { const [, who, amount, until, payable] = state.bill!; return [["bp_bill_who", { who, amount }], ...(payable ? [["bp_bill_due", { date: until }], ["bp_bill_pay", { n: 1 }]] as BpLine[] : [["bp_bill_closed", {}] as BpLine]), ...back]; }
    case "bill_pin": return [...note, ["bp_enter_pin", {}]];
    case "bill_sent": return [["bp_bill_sent", {}]];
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
/** After a duress PIN the words stay the same and the action says so: the cloud then changes and pays nothing. */
const quiet = <A extends object>(s: BpState, a: A): A & { duress?: true } => (s.limited ? { ...a, duress: true } : a);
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
      return [to({ ...s, username: u }, "legal"), false, null];
    }
    case "legal": case "legal_fix": {
      if (s.screen === "legal_fix" && t === "0") return [to(s, "names"), false, null];
      if (legalNameProblem(t)) return [to(s, s.screen, ["bp_name_bad", {}]), false, null];
      const name = t.split(/\s+/).join(" ");
      return s.screen === "legal_fix" ? [to(s, "name_saved"), true, quiet(s, { fix_legal: name })] : [to({ ...s, legal: name }, "show_name"), false, null];
    }
    case "show_name": case "name_new": {
      if (s.screen === "name_new" && t === "0") return [to(s, "names"), false, null];
      const name = s.screen === "show_name" && t === "1" ? displayNameStart(s.legal ?? "") : t.split(/\s+/).join(" ");
      if (displayNameProblem(name)) return [to(s, s.screen, ["bp_name_bad", {}]), false, null];
      return s.screen === "name_new" ? [to(s, "name_saved"), true, quiet(s, { show_name: name })] : [to({ ...s, shown: name }, "new_pin"), false, null];
    }
    case "new_pin":
      if (pinProblem(t)) return [to(s, "new_pin", ["bp_pin_rule", {}]), false, null];
      return [to({ ...s, pin: t }, "pin_again"), false, null];
    case "pin_again":
      if (t !== s.pin) return [to({ ...s, pin: null }, "new_pin", ["bp_pin_mismatch", {}]), false, null];
      return [to(s, "terms"), false, null];
    case "terms":
      if (t === "0") return [bpStart(), false, null];
      if (t === "1") return [to({ ...s, pin: null, legal: null, shown: null }, "created"), true, { create: { username: s.username ?? "", pin: s.pin ?? "", legal: s.legal ?? "", shown: s.shown ?? "" } }];
      return [s, false, null];
    case "home":
      if (t === "0") return [to(s, "bye"), true, null];
      if (t === "1") return [to(s, "messages"), false, null];
      if (t === "2") return [to({ ...s, back: "home" }, "help"), false, null];
      if (t === "3" && ctx.signins?.length && !s.limited) return [to({ ...s, app: ctx.signins[0]! }, "app"), false, null];
      if (t === "4") return [to(s, "me"), false, null];
      return [s, false, null];
    case "me":
      if (t === "0") return [to(s, "home"), false, null];
      if (t === "1" && ctx.names?.asked && !s.limited) return [to(s, "name_ask"), false, null];
      return n >= 1 && n <= BP_ME.length ? [to(s, BP_ME[n - 1]!), false, null] : [s, false, null];
    case "names":
      if (t === "0") return [to(s, "me"), false, null];
      if (t === "1") return [ctx.names?.often ? to(s, "names", ["bp_name_often", {}]) : to(s, "name_new"), false, null];
      if (t === "2" && ctx.names?.fix) return [to(s, "legal_fix"), false, null];
      if (t === "2") return [to({ ...s, code: rules.nameCode(s.limited) }, "name_code"), false, null];
      return [s, false, null];
    case "name_code": return t === "0" ? [to(s, "names"), false, null] : [s, false, null];
    case "name_ask":
      if (t === "0") return [to(s, "me"), false, null];
      if (t === "1") return [to(s, "name_ask_pin"), false, null];
      return t === "2" ? [to(s, "name_kept"), true, { name_answer: { id: ctx.names!.asked![0], yes: false } }] : [s, false, null];
    case "name_ask_pin": {                                          // the PIN again: a phone left open changes no name
      const r = rules.pinCheck(t);
      if (r === "locked") return [to(s, "locked"), true, null];
      if (r !== "ok" && r !== "duress") return [to(s, "name_ask_pin", ["bp_wrong_pin", { left: r[1] }]), false, { wrong_pin: r[1] }];
      return [to(s, "name_saved"), true, { name_answer: { id: ctx.names!.asked![0], yes: true, pin: t }, ...(r === "duress" ? { duress: true as const } : {}) }];
    }
    case "leave": return t === "0" ? [to(s, "me"), false, null] : [s, false, null];
    case "bill_number": {                                           // the 12 digits after LOINV- on the paper, with or without the dashes
      if (t === "0") return [to(s, "me"), false, null];
      const got = rules.bill(t.replace(/[- ]/g, ""));
      if (got === null) return [to(s, "bill_number", ["bp_bill_none", {}]), false, null];
      if (typeof got === "number") return [to(s, "bill_number", ["bp_bill_wait", { n: got }]), false, null];
      return [to({ ...s, bill: [...got] as unknown as BpBill }, "bill"), false, null];
    }
    case "bill":
      if (t === "0") return [to({ ...s, bill: null }, "me"), false, null];
      return t === "1" && s.bill![4] ? [to(s, "bill_pin"), false, null] : [s, false, null];
    case "bill_pin": {                                              // the PIN again: a phone left open pays nothing
      const r = rules.pinCheck(t);
      if (r === "locked") return [to(s, "locked"), true, null];
      if (r !== "ok" && r !== "duress") return [to(s, "bill_pin", ["bp_wrong_pin", { left: r[1] }]), false, { wrong_pin: r[1] }];
      return [to(s, "bill_sent"), true, { pay_bill: s.bill![0], pin: t, ...(r === "duress" || s.limited ? { duress: true as const } : {}) }];
    }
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
