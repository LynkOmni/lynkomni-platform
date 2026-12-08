/** Sign-up, sign-in, the ways to prove it's you, the account protections, the Can't sign in? hub and every reset (section 4C
 *  points 3 and 5): the rules of core/ways_in.py, checked against contract/vectors/ways-in.v1.json. The register comes from
 *  ts/src/waysin.generated.ts (tools/waysin_vectors.py). LynkOmni has no passwords; an outside sign-in (Google, Microsoft, Apple)
 *  only brings a name and an email, never proves who someone is. */
import { WAYS_IN } from "./waysin.generated.js";
import { RESERVED } from "./usernames.generated.js";
import { skeleton } from "./usernames.js";

const WI_HOUR = 3600, WI_DAY = 86400;
interface Way { id: string; kind: string; strength: number }
const WI_WAYS = WAYS_IN.ways as unknown as readonly Way[];
const byStrength = (a: Way, b: Way): number => b.strength - a.strength;
const inList = (list: readonly string[], x: string): boolean => list.includes(x);

// ---- sign-up -------------------------------------------------------------------------------------------------------------
const WI_OUT = WAYS_IN.outside_sign_in;
/** The three outside sign-ins, in the owner's order: Google, Microsoft, Apple (OUTSIDE SIGN-IN UPDATE 101). */
export const OUTSIDE_IDS: readonly string[] = WI_OUT.providers.map((p) => p.id);
/** The provider's own name, shown as written in every language (names are never translated). */
export const outsideName = (id: string): string => WI_OUT.providers.find((p) => p.id === id)?.name ?? id;
/** The sign-up steps for how the person started: email (the fixed order), phone (the phone and its code first) or an outside
 *  sign-in (Check your details in place of the legal name, display name and email). */
export function signUpSteps(start: string | null = null): string[] {
  let steps: string[] = [...WAYS_IN.sign_up.steps];
  if (start === "phone") {
    const i = steps.indexOf("email");
    steps = [...steps.slice(0, i), "phone", "phone_code", "email", "email_code", ...steps.slice(i).filter((x) => !["email", "email_code", "phone", "phone_code"].includes(x))];
  } else if (start && OUTSIDE_IDS.includes(start)) steps = [...WI_OUT.steps];
  return steps;
}
/** The next sign-up step after the steps already done, in the order for how the person started; null when every step is done. */
export function signUpNext(done: readonly string[], start: string | null = null): string | null {
  for (const s of signUpSteps(start)) if (!done.includes(s)) return s;
  return null;
}
/** The three buttons show wherever a person uses their own device; never on a shared staff device or a button phone. */
export const outsideShown = (deviceKind: string): boolean => !(WI_OUT.never_on as readonly string[]).includes(deviceKind);
/** Google's and Apple's verified address counts as proof; Microsoft and any unverified address get LynkOmni's email code. */
export function emailNeedsCode(provider: string, emailVerified: boolean | null | undefined): boolean {
  const p = WI_OUT.providers.find((x) => x.id === provider);
  return !(p && p.email_proof === "verified_counts" && emailVerified === true);
}
const wiNameClean = (text: string | null | undefined): string =>
  (text ?? "").normalize("NFC").replace(/[^\p{L}\p{M}\p{Zs}\-'\u2019.]/gu, " ").split(/\s+/u).filter(Boolean).join(" ");
/** The name a provider sent, set out in LynkOmni's format for Check your details (core/ways_in.py provider_name): given name then
 *  family name, letters, marks, spaces, hyphens, apostrophes and full stops only, capitals kept as sent. */
export function providerName(given?: string | null, family?: string | null, full?: string | null): { legal: string; display: string; problem: string | null } {
  const g = wiNameClean(given), f = wiNameClean(family);
  let legal = [g, f].filter(Boolean).join(" ") || wiNameClean(full);
  legal = Array.from(legal).slice(0, WAYS_IN.sign_up.legal_name.max).join("").trim();
  return { legal, display: legal ? displayNameStart(legal) : "", problem: legal ? legalNameProblem(legal) : "empty" };
}
/** Sign-up is online only and limited per device and per network each hour; no picture puzzles. [ok, why] */
export function mayStartSignUp(online: boolean, deviceHour: number, networkHour: number): [boolean, string | null] {
  const a = WAYS_IN.sign_up.abuse;
  if (!online) return [false, WAYS_IN.sign_up.offline_says];
  if (deviceHour >= a.per_device_hour) return [false, "device_limit"];
  if (networkHour >= a.per_network_hour) return [false, "network_limit"];
  return [true, null];
}
const wiLeap = (y: number): boolean => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
const wiDaysIn = (y: number, m: number): number => (m === 2 && wiLeap(y) ? 29 : [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] ?? 0);
const wiBefore = (a: readonly number[], b: readonly number[]): boolean => { for (let i = 0; i < a.length; i++) { if (a[i] !== b[i]) return (a[i] ?? 0) < (b[i] ?? 0); } return false; };
/** The neutral age gate (owner 2026-11-26): the device works out "adult" or "under" from a birth date typed without being told
 *  the age needed, then forgets the date. "no_such_date" for a date that does not exist, lies ahead or is too long ago. */
export function ageCheck(year: number, month: number, day: number, today: readonly [number, number, number], minAge: number): "adult" | "under" | "no_such_date" {
  const [ty, tm, td] = today;
  if (![year, month, day].every((x) => Number.isInteger(x))) return "no_such_date";
  if (month < 1 || month > 12 || day < 1 || day > wiDaysIn(year, month) || year < 1) return "no_such_date";
  if (wiBefore([ty, tm, td], [year, month, day]) || ty - year > WAYS_IN.sign_up.age.oldest_years) return "no_such_date";
  const [bm, bd] = month === 2 && day === 29 && !wiLeap(ty) ? [3, 1] : [month, day];
  const age = ty - year - (wiBefore([tm, td], [bm, bd]) ? 1 : 0);
  return age >= minAge ? "adult" : "under";
}
/** True while someone who came out under age is blocked: no retyping, no wait that ends by itself; only the licensed partner's
 *  ID check clears it (cleared after the refusal). */
export function ageBlocked(refusedAt: number | null, clearedAt: number | null = null): boolean {
  return refusedAt !== null && (clearedAt === null || clearedAt < refusedAt);
}

/** null when the legal name (as on the ID document) is acceptable, else why. */
export function legalNameProblem(name: string): string | null {
  const n = (name ?? "").split(/\s+/u).filter(Boolean).join(" ");
  const l = WAYS_IN.sign_up.legal_name;
  if ([...n].length < l.min) return "too_short";
  if ([...n].length > l.max) return "too_long";
  if (/\p{Nd}/u.test(n)) return "no_digits";
  return null;
}
/** An account opened on a basic phone is limited until an email is added. */
export const basicPhoneAllows = (act: string, hasEmail: boolean): boolean => hasEmail || !inList(WAYS_IN.basic.limited, act);

// ---- sign-in -------------------------------------------------------------------------------------------------------------
/** username, email or phone, read from what the person typed (one box takes all three). */
export function identifierKind(text: string): "username" | "email" | "phone" {
  const t = (text ?? "").trim();
  if (t.includes("@")) return "email";
  const digits = [...t].filter((c) => /\p{Nd}/u.test(c)).length;
  if (t.startsWith("+") || (digits >= 6 && digits >= [...t.replace(/ /g, "")].length - 1)) return "phone";
  return "username";
}
/** The ways this person can sign in with, strongest first; strongest protection mode keeps only passkeys and keys. */
export function signInWays(has: readonly string[], strongest = false): string[] {
  let order = WI_WAYS.filter((w) => (w.kind === "sign_in" || w.kind === "code") && has.includes(w.id));
  if (order.some((w) => inList(WAYS_IN.free_first.free_ways, w.id))) order = order.filter((w) => w.id !== "text_code");   // a text code only when no free way exists
  if (strongest) order = order.filter((w) => inList(WAYS_IN.protections.strongest_mode.only, w.id));
  return [...order].sort(byStrength).map((w) => w.id);
}
/** The extra checks a person has turned on, strongest first. */
export const extraChecks = (has: readonly string[]): string[] => WI_WAYS.filter((w) => w.kind === "extra" && has.includes(w.id)).sort(byStrength).map((w) => w.id);
/** A code lasts 5 minutes and only works on the device that asked for it. */
export function sentCodeValid(sentAt: number, now: number, askingDevice: string, device: string): boolean {
  const c = WAYS_IN.sign_in.codes;
  return now - sentAt <= c.lifetime_s && (!c.only_asking_device || askingDevice === device);
}
/** Offline sign-in only on a device already signed in online with that account, within its role's days. [ok, why] */
export function offlineSignIn(knownDevice: boolean, role: string, daysOffline: number): [boolean, string | null] {
  if (!knownDevice) return [false, "sign_in_online_first"];
  const days = (WAYS_IN.offline.back_online_days as Record<string, number>)[role] ?? 7;
  if (daysOffline > days) return [false, "go_online"];
  return [true, null];
}

// ---- protections ---------------------------------------------------------------------------------------------------------
export interface SignInPlace { country: string; at: number }
/** Why a sign-in looks unusual: a new country, a journey too fast between two countries, or many tries. Countries only. */
export function unusual(history: readonly SignInPlace[], attempt: SignInPlace, tries = 0): string[] {
  const u = WAYS_IN.protections.unusual, out: string[] = [];
  if (history.length && !history.some((h) => h.country === attempt.country)) out.push("new_country");
  const last = history.length ? history.reduce((a, b) => (b.at > a.at ? b : a)) : null;
  if (last && last.country !== attempt.country && attempt.at - last.at < u.journey_hours * WI_HOUR) out.push("impossible_journey");
  if (tries >= u.many_tries) out.push("many_tries");
  return out;
}
export const countryAllowed = (lock: readonly string[], country: string): boolean => !lock.length || lock.includes(country);
export const oldDevice = (lastUsed: number, now: number): boolean => now - lastUsed >= WAYS_IN.protections.old_devices_days * WI_DAY;
export const sessionHours = (remember: boolean): number => (remember ? WAYS_IN.protections.remember_device.remembered_days * 24 : WAYS_IN.protections.remember_device.not_remembered_hours);
export function antiPhishingProblem(word: string): string | null {
  const w = [...(word ?? "").trim()], a = WAYS_IN.protections.anti_phishing_word;
  if (w.length < a.min) return "too_short";
  if (w.length > a.max) return "too_long";
  return null;
}
export function backupCodesLeftNote(left: number): string | null {
  if (left <= 0) return "none_left";
  return left <= WAYS_IN.backup_codes.remind_at ? "make_new" : null;
}
/** The security checkup: every item still missing, in the register's order. */
export const checkup = (have: Record<string, boolean>): string[] => WAYS_IN.protections.checkup.items.filter((i) => !have[i]);

// ---- recovery ------------------------------------------------------------------------------------------------------------
export interface RecoveryWay { id: string; wait_h: number; cancellable?: boolean; staff_approvals?: number; with?: string }
/** The ways back in this person actually has, strongest first, each with its wait in hours. */
export const recoveryWays = (has: readonly string[]): RecoveryWay[] => (WAYS_IN.recovery.ways as unknown as readonly RecoveryWay[]).filter((w) => has.includes(w.id)).map((w) => ({ ...w }));
export const neverAllowed = (way: string): boolean => inList(WAYS_IN.recovery.never, way);
/** For 24 hours after a recovery: no payouts, payout changes, downloads, card changes or contact changes. */
export const restrictedAfterRecovery = (act: string, recoveredAt: number | null, now: number): boolean =>
  recoveredAt !== null && inList(WAYS_IN.recovery.restricted, act) && now - recoveredAt < WAYS_IN.recovery.restricted_h * WI_HOUR;
export const contactsConfirmed = (confirmations: readonly string[], contacts: readonly string[]): boolean =>
  new Set(confirmations.filter((c) => contacts.includes(c))).size >= WAYS_IN.recovery_contacts.confirm_min;
export function contactsProblem(contacts: readonly string[]): string | null {
  const n = new Set(contacts).size, rc = WAYS_IN.recovery_contacts;
  if (n < rc.min) return "too_few";
  if (n > rc.max) return "too_many";
  return null;
}
export const toStrongest = (failed: number): boolean => failed >= WAYS_IN.recovery.failed_attempts_to_strongest;

// ---- resets --------------------------------------------------------------------------------------------------------------
interface ResetRule { what: string; who: readonly string[]; where: string; never?: boolean; never_own?: boolean }
const WI_RESETS = WAYS_IN.resets as unknown as readonly ResetRule[];
/** Who may reset what, online or offline. [ok, why] */
export function mayReset(what: string, by: string, own = false, online = true): [boolean, string | null] {
  const r = WI_RESETS.find((x) => x.what === what);
  if (!r) return [false, "unknown"];
  if (r.never) return [false, "never"];
  if (!r.who.includes(by)) return [false, "not_allowed"];
  if (r.never_own && own) return [false, "not_own"];
  if (!online && r.where === "online") return [false, "go_online"];
  return [true, null];
}

// ---- point 4: the phone owner check (only where deep identity is needed) ---------------------------------------------------
export interface OwnerOutcome { result: "go" | "fix" | "stop" | "wait"; fixes: string[]; until: number | null }
const WI_OWNER = WAYS_IN.phone_owner;
/** Only the activities in the register need the real owner of the number; everyday use never does. */
export const ownerCheckNeeded = (activity: string): boolean => inList(WI_OWNER.activities, activity);
/** The mobile network where it offers the check (a business by its registered name where supported), else the ID document check. */
/** Who pays for the check: the licensed partner's own identity check, or the one who asks. Never LynkOmni, never the person. */
export const ownerPayer = (activity: string): string => (WI_OWNER.payers as Record<string, string>)[activity] ?? "requester";
export function ownerCheckMethod(networkReady: boolean, business = false, registeredNameSupported = false, payer = "requester"): string {
  if (payer === "partner") return "partner";
  if (networkReady && (!business || registeredNameSupported)) return business ? "registered_name" : "network";
  return business ? "owner_id_document" : "id_document";
}
/** What the network's answer means; a recent SIM change makes the activity wait, whatever the answer. */
export function ownerCheckOutcome(answer: string, simChangedAt: number | null, now: number): OwnerOutcome {
  const wait = WI_OWNER.sim_swap_wait_hours * WI_HOUR;
  if (simChangedAt !== null && now - simChangedAt < wait) return { result: "wait", fixes: [], until: simChangedAt + wait };
  const result = (WI_OWNER.answers as Record<string, string>)[answer] as OwnerOutcome["result"] | undefined;
  if (!result) throw new Error("unknown answer");
  const fixes = result === "fix" ? [...WI_OWNER.partial_fixes] : result === "stop" ? [...WI_OWNER.no_match_fixes] : [];
  return { result, fixes, until: null };
}
/** A match is kept for a time for the same number; a new number or a SIM change since the match asks again. */
export function ownerMatchValid(matchedAt: number | null, now: number, numberChanged = false, simChangedAt: number | null = null): boolean {
  if (matchedAt === null || numberChanged) return false;
  if (simChangedAt !== null && simChangedAt > matchedAt) return false;
  return now - matchedAt < WI_OWNER.match_valid_days * WI_DAY;
}

// ---- display names (REAL NAME UPDATE, blueprint 103; core/ways_in.py) ---------------------------------------------------
interface DisplayRule { min: number; max: number; changes: { max: number; window_days: number }; was_called_days: number }
const WI_DISPLAY = (WAYS_IN as unknown as { display_name: DisplayRule }).display_name;
const WI_USES = (WAYS_IN as unknown as { legal_name_uses: readonly { id: string; receiver: string; reason: string; section: string }[] }).legal_name_uses;
const WI_CONTACT = /\p{Nd}[\p{Nd}\s().-]{5,}\p{Nd}|[^\s@]+@[^\s@]+\.[^\s@]+|https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|net|org|app|io)\b/iu;
const WI_RESERVED_SK = new Set([...RESERVED].map((w) => skeleton(w)));
const WI_BRAND_SK = new Set([...RESERVED].filter((w) => w.startsWith("lynk") || w.startsWith("cruxomni")).map((w) => skeleton(w)));
/** The display name as kept: exactly as typed, only runs of spaces made one and the ends trimmed. */
export const displayNameTidy = (name: string): string => (name ?? "").split(/\s+/u).filter(Boolean).join(" ");
/** null when a display name may be used, else why (the same as core/ways_in.py display_name_problem). */
export function displayNameProblem(name: string, checked: readonly string[] = []): string | null {
  const n = displayNameTidy(name), len = [...n].length;
  if (len < WI_DISPLAY.min) return "empty";
  if (len > WI_DISPLAY.max) return "too_long";
  if (WI_CONTACT.test(n) || [...n].filter((c) => /\p{Nd}/u.test(c)).length >= 7) return "contact";
  if (!/[\p{L}\p{N}]/u.test(n)) return "emoji_only";
  const words = n.toLowerCase().split(/[^\p{L}\p{N}_]+/u).filter(Boolean);
  if (WI_RESERVED_SK.has(skeleton(words.join(""))) || words.some((w) => WI_BRAND_SK.has(skeleton(w)))) return "reserved";
  if (checked.some((c) => displayNameTidy(c).toLowerCase() === n.toLowerCase())) return "copies_checked";
  return null;
}
/** What the display name box starts with: the given name (the first word of the legal name). */
export const displayNameStart = (legal: string): string => (legal ?? "").split(/\s+/u).filter(Boolean)[0] ?? "";
export function displayChangeAllowed(changedAt: readonly number[], now: number): boolean {
  const win = WI_DISPLAY.changes.window_days * WI_DAY;
  return changedAt.filter((t) => now - t < win).length < WI_DISPLAY.changes.max;
}
/** The earlier display name shown as "was called" for a while after a change; history oldest first. */
export function wasCalled(history: readonly [string, number][], now: number): string | null {
  if (history.length < 2) return null;
  const [name, at] = history[history.length - 1]!, prev = history[history.length - 2]![0];
  return now - at < WI_DISPLAY.was_called_days * WI_DAY && prev !== name ? prev : null;
}
/** The registered use of the legal name, or null: anything not listed is refused by the gate. */
export const legalNameUse = (use: string): { id: string; receiver: string; reason: string; section: string } | null => WI_USES.find((u) => u.id === use) ?? null;

// ---- PASSWORD UPDATE (owner 2026-12-02, master blueprint section 107; NIST SP 800-63B-4) ------------------------------------
// Length makes a password strong: no forced mix, spaces and every script allowed, paste and password managers welcome. Common and
// compromised passwords are refused; the person's own details are flagged. The same cases as core/ways_in.py (vectors).
const WI_PW = WAYS_IN.password, WI_STEP = WAYS_IN.step_up;
const WI_COMMON = new Set<string>(WAYS_IN.common.words);
const WI_RUNS: readonly string[] = ["abcdefghijklmnopqrstuvwxyz", "0123456789", ...WAYS_IN.common.keyboard_rows];
const WI_TAIL = /^[0-9!@#$%^&*.?_-]+|[0-9!@#$%^&*.?_-]+$/g;
const wiRev = (s: string): string => [...s].reverse().join("");
export const passwordNorm = (pw: string): string => (pw ?? "").normalize("NFC").toLowerCase().split(/\s+/u).join("");
export const passwordLength = (pw: string): number => [...(pw ?? "").normalize("NFC")].length;
export const passwordMin = (twoFactor = false): number => (twoFactor ? WI_PW.min_with_two_factor : WI_PW.min_alone);
export function passwordCommon(pw: string): boolean {
  const n = passwordNorm(pw);
  if (!n) return true;
  if (WI_COMMON.has(n) || WI_COMMON.has(n.replace(WI_TAIL, ""))) return true;
  if (/^([\s\S]{1,4})\1+$/u.test(n)) return true;
  return WI_RUNS.some((run) => run.includes(n) || wiRev(run).includes(n));
}
const wiDigits = (s: string): string => [...s].filter((c) => /\p{Nd}/u.test(c)).join("");
export function passwordPersonal(pw: string, personal: readonly string[] = []): boolean {
  const n = passwordNorm(pw);
  for (const part of personal) {
    let p = passwordNorm(part);
    if (!p) continue;
    if (p.includes("@")) p = p.split("@")[0] ?? "";
    const digits = wiDigits(p);
    if (digits && digits.length >= 6 && digits.length >= [...p].length - 1) {
      if (wiDigits(n).includes(digits.slice(-6))) return true;
      continue;
    }
    if ([...p].length >= 3 && n.includes(p)) return true;
  }
  return false;
}
export type PasswordLevel = "weak" | "fair" | "strong" | "very_strong";
export function passwordMeter(pw: string, problems: readonly string[] = [], personal = false): PasswordLevel {
  if (problems.length) return "weak";
  const n = passwordNorm(pw), length = passwordLength(pw), distinct = new Set([...n]).size;
  let level: PasswordLevel = length >= WI_PW.very_strong_from && distinct >= WI_PW.very_strong_distinct ? "very_strong"
    : length >= WI_PW.min_alone ? "strong" : length >= WI_PW.min_with_two_factor ? "fair" : "weak";
  if ((personal || distinct < 4) && (level === "strong" || level === "very_strong")) level = "fair";
  return level;
}
export interface PasswordResult { ok: boolean; problems: string[]; flags: string[]; min: number; max: number; meter: PasswordLevel; meets_alone: boolean }
export function passwordCheck(pw: string, confirm: string | null = null, personal: readonly string[] = [], twoFactor = false, compromised = false): PasswordResult {
  const length = passwordLength(pw), problems: string[] = [];
  if (length < passwordMin(twoFactor)) problems.push("too_short");
  if (length > WI_PW.max) problems.push("too_long");
  if (passwordCommon(pw)) problems.push("common");
  if (compromised) problems.push("compromised");
  if (confirm !== null && confirm.normalize("NFC") !== (pw ?? "").normalize("NFC")) problems.push("mismatch");
  const flags = passwordPersonal(pw, personal) ? ["personal"] : [];
  const strength = problems.filter((p) => p !== "mismatch");
  return { ok: !problems.length, problems, flags, min: passwordMin(twoFactor), max: WI_PW.max, meter: passwordMeter(pw, strength, flags.length > 0),
    meets_alone: !strength.length && length >= WI_PW.min_alone };
}
export function passwordWait(tries: number): number {
  const w = WI_PW.wrong_tries;
  return tries >= w.long_wait_after ? w.long_wait_s : tries >= w.wait_after ? w.wait_s : 0;
}
export const twoFactorOffAllowed = (meetsAlone: boolean): boolean => !!meetsAlone;

// ---- step-up: crucial actions ask again, even when signed in; all three options always shown, any one is enough ----------
export interface StepUpOption { option: string; ready: boolean; via: string[] }
export const stepUpNeeded = (action: string): boolean => inList(WI_STEP.actions, action);
export function stepUpOptions(has: readonly string[]): StepUpOption[] {
  const tf = WI_STEP.two_factor_ways.filter((w) => has.includes(w));
  const ready: Record<string, boolean> = { password: has.includes("password"), passkey: has.includes("passkey"), two_factor: tf.length > 0 };
  return WI_STEP.options.map((o) => ({ option: o, ready: ready[o] ?? false, via: o === "two_factor" ? [...tf] : [o] }));
}
export function stepUpValid(passedAt: number | null, passedFor: string | null, action: string, now: number): boolean {
  if (passedAt === null || now - passedAt > WI_STEP.valid_s || now < passedAt) return false;
  return passedFor === action || !WI_STEP.per_action;
}
