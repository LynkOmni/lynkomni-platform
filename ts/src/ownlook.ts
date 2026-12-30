/** The rest of "Your look" of a business's own help desk (SUPPORT, owner locked 2026-12-25; claude/lynkomni-support-chat-plans.md section 4):
 *  ready looks, more colours, its own words by moment, the foot of the page, the chat button, letters, sounds, questions before the chat,
 *  the rating and the printed code. What each plan holds is only in catalog/support-plans.v1.json (look.parts and limits). A look can be
 *  undone, planned for a day and copied to another brand; moving to a lower plan takes the nearest one allowed and keeps the old one.
 *  Name and main colour stay with ts/src/supportplan.ts. Names here start with ol. */
import { SUPPORT_PLANS } from "./supportplans.generated.js";
import { parseColour, palette } from "./branding.js";
import type { Mode } from "./branding.js";
import { spHas, spLimit } from "./supportplan.js";
import type { SpLook, SpTier } from "./supportplan.js";
import { ohDate, ohMark } from "./ownhelp.js";

const OP = SUPPORT_PLANS.look.parts;
const OL_TIERS: readonly SpTier[] = ["free", "plus", "pro", "max"];
const olFrom = (tier: SpTier, from: string): boolean => OL_TIERS.indexOf(tier) >= OL_TIERS.indexOf(from as SpTier);
export type OlWords = Record<string, string>;                                         // a text in each language it was written in
export type OlMoment = "away" | "waiting" | "solved" | "thanks";
export type OlWhen = keyof typeof OP.welcome_when;
export type OlKind = "text" | "choice" | "several" | "number" | "day" | "yes";
export interface OlQuestion { id: string; ask: OlWords; kind: OlKind; choices: string[]; must: boolean; /** Asked only when an earlier question was answered so. */ after?: { id: string; is: string }; /** Only on this form. */ form?: string }
/** One of several forms: the customer first chooses what it is about, then sees its questions. */
export interface OlForm { id: string; name: OlWords }
/** A welcome for one page of the website, a kind of customer, a language, opening hours or days; `second`: another version tried beside it. */
export interface OlGreet { id: string; page: string; who: "" | "new" | "back"; lang: string; open: "" | "open" | "closed"; days: number[]; words: OlWords; second: OlWords }
export interface OlNow { open: boolean; back: boolean; /** The page of the website the customer is on, and the day of the week there (1 Monday). */ page?: string; day?: number; /** A mark of the visitor, so the same person always meets the same version. */ visitor?: string }
export type OlRating = keyof typeof OP.ratings;
export type OlCode = keyof typeof OP.codes;
export type OlTone = (typeof OP.tones.list)[number];
export interface OlMore {
  ready: number; second: string; message: string; button: string;
  words: Partial<Record<OlMoment, OlWords>>; welcomes: Partial<Record<OlWhen, OlWords>>; greets: OlGreet[];
  footer: { preset: number; contact: string; links: string[]; social: string[]; legal: string; /** The foot in one or two columns (Pro). */ columns?: number; /** What each picture in the foot shows, for people who cannot see it (Pro). */ shows?: string[] };
  chat: { shape: number; side: "start" | "end"; words: OlWords; size: "small" | "medium" | "large"; /** A few words that come in beside the button once (Pro). */ hello?: OlWords; /** How far it stands from the bottom of the page, a step of the register; absent: the first. */ up?: number };
  letters: number; sounds: number; /** The order of the page's parts and how its head looks. */ layout: number; /** The business's own order of those parts (Pro); empty follows the layout. */ order?: string[]; questions: OlQuestion[]; forms?: OlForm[]; rating: { style: OlRating; ask: OlWords; /** The business's own marks, one on each line, from the worst to the best (Max). */ marks?: OlWords }; code: OlCode;
  /** How its assistant speaks (Pro); absent: plain. */ tone?: OlTone;
  /** The colours while the screen is dark, apart from the others (Max); empty: as the light page. */ dark: { main: string; second: string; message: string; button: string };
  /** Another foot for some pages of the website (Max). */ feet: { page: string; preset: number }[];
}
export const newOlMore = (): OlMore => ({ ready: 0, second: "", message: "", button: "", words: {}, welcomes: {}, greets: [], footer: { preset: 0, contact: "", links: [], social: [], legal: "", columns: 1, shows: [] }, chat: { shape: 0, side: "end", words: {}, size: "medium", hello: {} }, letters: 0, sounds: 0, layout: 0, order: [], questions: [], rating: { style: "stars", ask: {}, marks: {} }, tone: "plain", code: "standard", dark: { main: "", second: "", message: "", button: "" }, feet: [] });
export type OlPart = "ready" | "colours" | "words" | "footer" | "chat" | "letters" | "sounds" | "layout" | "questions" | "rating" | "code" | "greets" | "assistant";
export interface OlBad { part: OlPart; why: "plan" | "colour" | "empty" | "link" | "choices" | "after" | "limit" | "page" | "when" | "foot" | "marks"; box: string }

const olAny = (w: OlWords | undefined): boolean => !!w && Object.values(w).some((x) => x.trim() !== "");
const olWithin = (max: number | null, all: number, i: number): boolean => i >= 0 && i < (max === null ? all : Math.min(max, all));
/** How many of a numbered choice this plan may pick from. */
export function olMany(tier: SpTier, what: "ready" | "footer" | "chat" | "letters" | "sounds" | "layout"): number {
  const all = { ready: OP.ready.length, footer: OP.footers.length, chat: OP.button_shapes.length, letters: OP.letters.length, sounds: OP.sounds.length, layout: OP.layouts.length }[what];
  const max = what === "ready" ? spLimit(tier, "ready_looks") : what === "footer" ? spLimit(tier, "footer_presets") : what === "chat" ? (OP.button_limit as Readonly<Record<SpTier, number | null>>)[tier] : what === "letters" ? spLimit(tier, "fonts") : spLimit(tier, what === "sounds" ? "sound_sets" : "page_layouts");
  return max === null ? all : Math.min(max, all);
}
/** A web address a customer may be sent to: https only, a real host, nothing hidden in it. */
export function olLink(x: string): boolean { const m = /^https:\/\/(?=[^/?#:]*\.)[^\s/?#@\\:%[\]]+(?::([0-9]{1,5}))?(?:[/?#]\S*)?$/i.exec(x.trim()); return !!m && Number(m[1] ?? 0) <= 65_535; }
/** How the assistant of this look speaks on this plan. */
export const olTone = (tier: SpTier, m: OlMore): OlTone => (olFrom(tier, OP.tones.from) ? m.tone ?? "plain" : "plain");
/** The business's own marks for a rating, one on each line, from the worst to the best. */
export const olMarks = (text: string): string[] => [...new Set(text.split("\n").map((x) => [...x.trim()].slice(0, 20).join("").trim()).filter(Boolean))];
/** How many stars each of n marks counts for: the first 1, the last 5, the others evenly between. */
export const olMarkStars = (n: number): number[] => Array.from({ length: n }, (_, i) => Math.floor((8 * i + n - 1) / (2 * (n - 1))) + 1);
/** Every reason this look cannot be saved, each with the box to correct. */
export function olCheck(tier: SpTier, m: OlMore): OlBad[] {
  const bad: OlBad[] = [], no = (part: OlPart, why: OlBad["why"], box: string): void => { bad.push({ part, why, box }); };
  if (!olWithin(olMany(tier, "ready"), OP.ready.length, m.ready)) no("ready", "plan", "ready");
  for (const k of ["second", "message", "button"] as const) if (m[k]) { if (!olFrom(tier, OP.colours_from[k])) no("colours", "plan", k); else if (!parseColour(m[k])) no("colours", "colour", k); }
  for (const k of OP.words as readonly OlMoment[]) if (olAny(m.words[k]) && !olFrom(tier, OP.words_from[k])) no("words", "plan", k);
  for (const k of Object.keys(OP.welcome_when) as OlWhen[]) if (olAny(m.welcomes[k]) && !olFrom(tier, OP.welcome_when[k])) no("words", "plan", k);
  if (m.greets.length > OP.greets.max) no("greets", "limit", "greets");
  m.greets.forEach((g, i) => {
    if (!olFrom(tier, OP.greets.from) || (!olFrom(tier, OP.greets.more_from) && (g.lang || g.open || g.days.length || olAny(g.second)))) no("greets", "plan", `gwords${i}`); if (!olAny(g.words)) no("greets", "empty", `gwords${i}`);
    if (g.page && !olPagePart(g.page)) no("greets", "page", `gpage${i}`); else if (!g.page && !g.who && !g.lang && !g.open && !g.days.length) no("greets", "when", `gpage${i}`);
  });
  const parts = OP.footers[m.footer.preset] as readonly string[] | undefined, links = spLimit(tier, "footer_links");
  if (!parts || !olWithin(olMany(tier, "footer"), OP.footers.length, m.footer.preset)) no("footer", "plan", "preset"); else {
    if (parts.includes("contact") && !m.footer.contact.trim()) no("footer", "empty", "contact"); if (parts.includes("legal") && !m.footer.legal.trim()) no("footer", "empty", "legal");
    for (const k of ["links", "social"] as const) if (parts.includes(k)) { if (!m.footer[k].length) no("footer", "empty", k); else if (!m.footer[k].every(olLink)) no("footer", "link", k); }
    if (links !== null && (parts.includes("links") ? m.footer.links.length : 0) + (parts.includes("social") ? m.footer.social.length : 0) > links) no("footer", "limit", "links");
  }
  for (const k of ["main", "second", "message", "button"] as const) if (m.dark?.[k]) { if (!olFrom(tier, OP.dark.from)) no("colours", "plan", `dark_${k}`); else if (!parseColour(m.dark[k])) no("colours", "colour", `dark_${k}`); }
  if ((m.feet?.length ?? 0) > OP.feet.max) no("footer", "limit", "feet");
  (m.feet ?? []).forEach((f, i) => { const own = OP.footers[f.preset] as readonly string[] | undefined; if (!olFrom(tier, OP.feet.from) || !own) no("footer", "plan", `fpage${i}`); else { if (!olPagePart(f.page)) no("footer", "page", `fpage${i}`); if ((["contact", "legal"] as const).some((k) => own.includes(k) && !m.footer[k].trim()) || (["links", "social"] as const).some((k) => own.includes(k) && !(m.footer[k].length && m.footer[k].every(olLink)))) no("footer", "foot", `fpage${i}`); } });
  if (!olWithin(olMany(tier, "chat"), OP.button_shapes.length, m.chat.shape)) no("chat", "plan", "shape"); if (olAny(m.chat.words) && !olFrom(tier, OP.button_words_from)) no("chat", "plan", "words"); if (m.chat.size !== "medium" && !olFrom(tier, OP.button_size_from)) no("chat", "plan", "size");
  if (olAny(m.chat.hello) && !olFrom(tier, OP.hello_from)) no("chat", "plan", "hello"); if ((m.footer.columns ?? 1) !== 1 && !olFrom(tier, OP.columns_from)) no("footer", "plan", "columns"); if (m.order?.length && !olFrom(tier, OP.order.from)) no("layout", "plan", "order");
  if (!olWithin(olMany(tier, "letters"), OP.letters.length, m.letters)) no("letters", "plan", "letters"); if (!olWithin(olMany(tier, "sounds"), OP.sounds.length, m.sounds)) no("sounds", "plan", "sounds"); if (!olWithin(olMany(tier, "layout"), OP.layouts.length, m.layout ?? 0)) no("layout", "plan", "layout");
  const max = spLimit(tier, "questions_before"); if (max !== null && m.questions.length > max) no("questions", "limit", "questions");
  m.questions.forEach((q, i) => {
    if (!olAny(q.ask)) no("questions", "empty", `ask${i}`); if ((q.kind === "choice" || q.kind === "several") && new Set(q.choices.map((c) => c.trim()).filter(Boolean)).size < 2) no("questions", "choices", `choices${i}`);
    if (q.after) { if (!olFrom(tier, OP.question_after_from)) no("questions", "plan", `after${i}`); else { const b = m.questions.findIndex((x) => x.id === q.after!.id); if (b < 0 || b >= i || m.questions[b]!.kind !== "choice" || !m.questions[b]!.choices.includes(q.after.is)) no("questions", "after", `after${i}`); } }
  });
  m.forms?.forEach((f, i) => { if (!olFrom(tier, OP.question_after_from)) no("questions", "plan", `form${i}`); else if (!olAny(f.name)) no("questions", "empty", `form${i}`); });
  if ((m.tone ?? "plain") !== "plain" && !olFrom(tier, OP.tones.from)) no("assistant", "plan", "tone"); if (!olFrom(tier, OP.ratings[m.rating.style])) no("rating", "plan", "style"); if (m.rating.style === "own" && olFrom(tier, OP.ratings.own) && (!olAny(m.rating.marks) || Object.values(m.rating.marks!).some((v) => v.trim() !== "" && (olMarks(v).length < OP.own_marks[0] || olMarks(v).length > OP.own_marks[1])))) no("rating", "marks", "marks"); if ((m.footer.shows ?? []).some((x) => x.trim() !== "") && !olFrom(tier, OP.foot_pictures.from)) no("footer", "plan", "shows0"); if (olAny(m.rating.ask) && !olFrom(tier, OP.rating_question_from)) no("rating", "plan", "ask"); if (!olFrom(tier, OP.codes[m.code])) no("code", "plan", "code");
  return bad;
}
/** A ready look: its main colour and the letters, foot and button that go with it; the business's own words stay. A foot that needs
 *  something the business has not written yet waits, so a ready look can always be saved at once. */
export function olReady(i: number, look: SpLook, m: OlMore): { look: SpLook; more: OlMore } | null {
  const r = OP.ready[i]; if (!r) return null; const colour = SUPPORT_PLANS.look.ready_colours[r.colour]!;
  return { look: { ...look, colour }, more: { ...structuredClone(m), ready: i, dark: { main: "", second: "", message: "", button: "" }, letters: r.letters, chat: { ...structuredClone(m.chat), shape: r.shape }, footer: { ...structuredClone(m.footer), preset: (OP.footers[r.footer] as readonly string[]).every((p) => p === "name" || p === "hours" || String(m.footer[p as "contact"]).trim() !== "") ? r.footer : m.footer.preset } } };
}
export const olSay = (w: OlWords | undefined, lang: string): string => { if (!olAny(w)) return ""; return w![lang]?.trim() || w!["en"]?.trim() || Object.values(w!).find((x) => x.trim())!.trim(); };
/** A page as it is compared: its path only, in small letters, without a slash at its end. */
const olPath = (x: string): string => { const p = x.trim().replace(/^https?:\/\/[^/]*/i, "").replace(/[?#].*$/, "").toLowerCase(); return p.length > 1 ? p.replace(/\/+$/, "") || "/" : p || "/"; };
/** A page a welcome may name: it starts with one slash, with at most one star, at its end. */
export const olPagePart = (x: string): boolean => /^\/(?!\/)[^\s*?#]*\*?$/.test(x.trim());
/** How well a welcome's page fits: a whole page before any with a star, a longer one before a shorter one; -1: not at all, 0: any page. */
const olFit = (want: string, page: string): number => { if (!want) return 0; const w = want.trim().toLowerCase(), p = olPath(page); return w.endsWith("*") ? (p.startsWith(w.slice(0, -1)) || p === olPath(w.slice(0, -1)) ? w.length : -1) : p === olPath(w) ? 10_000 + w.length : -1; };
/** The welcome made for this moment, and which of its versions this visitor meets. When closed, only one that was written for closed hours. */
export function olGreet(m: OlMore, lang: string, now: OlNow): { id: string; version: "a" | "b"; text: string } | null {
  const base = lang.split("-")[0]!, more = (g: OlGreet): number => [g.who, g.lang, g.open, g.days.length ? "d" : ""].filter(Boolean).length;
  const fit = m.greets.map((g, i) => ({ g, i, page: olFit(g.page, now.page ?? "/") })).filter(({ g, page }) => page >= 0 && olAny(g.words) && (g.open ? g.open === (now.open ? "open" : "closed") : now.open) && (!g.who || (g.who === "back") === now.back) && (!g.lang || g.lang === base) && (!g.days.length || (now.day !== undefined && g.days.includes(now.day)))).sort((x, y) => y.page - x.page || more(y.g) - more(x.g) || x.i - y.i)[0]?.g;
  if (!fit) return null; const b = olAny(fit.second) && !!now.visitor && parseInt(ohMark(`${fit.id}:${now.visitor}`).slice(-2), 16) % 2 === 1; return { id: fit.id, version: b ? "b" : "a", text: olSay(b ? fit.second : fit.words, lang) };
}
export interface OlTrial { a: { saw: number; asked: number }; b: { saw: number; asked: number } }
/** What a trial says so far, in whole numbers: too early, the better version, or no clear difference. */
export function olBetter(t: OlTrial): "early" | "a" | "b" | "same" {
  const G = OP.greets, { a, b } = t; if (a.saw < G.min_people || b.saw < G.min_people) return "early"; const asked = a.asked + b.asked, n = a.saw + b.saw, d = a.asked * b.saw - b.asked * a.saw; if (!asked || asked === n) return "same";
  return (BigInt(d) * BigInt(d) * BigInt(n) * 100n) / (BigInt(a.saw) * BigInt(b.saw) * BigInt(asked) * BigInt(n - asked)) >= BigInt(G.chi_x100) ? (d > 0 ? "a" : "b") : "same";
}
/** The first words a customer reads: closed before anything else, then a customer the business knows or a new one, then open; else the usual welcome. */
export function olWelcome(look: SpLook, m: OlMore, lang: string, now: OlNow): string {
  const own = olGreet(m, lang, now); if (own) return own.text;
  const order: OlWhen[] = now.open ? [now.back ? "back" : "new", "open"] : ["closed"]; for (const k of order) { const x = olSay(m.welcomes[k], lang); if (x) return x; }
  return (now.open ? "" : olSay(m.words.away, lang)) || olSay(look.welcome, lang);
}
export const olWord = (m: OlMore, k: OlMoment, lang: string): string => olSay(m.words[k], lang);
/** The questions to ask now, given what was answered: one that depends on another answer waits for it. */
export const olAsk = (m: OlMore, said: Readonly<Record<string, string>>): OlQuestion[] => m.questions.filter((q) => { if (q.form && said["_form"] !== q.form) return false; if (!q.after) return true; const b = m.questions.find((x) => x.id === q.after!.id); return !!b && olAsk({ ...m, questions: m.questions.slice(0, m.questions.indexOf(q)) }, said).includes(b) && said[b.id] === q.after.is; });
/** The questions of the page as small forms a helper can send in a ticket, in one language: each form with the questions every form asks, or all of them under one name. */
export function olForms(m: OlMore, lang: string, all: string): { id: string; name: string; asks: { id: string; ask: string; kind: OlKind; choices: string[]; must: boolean; after?: { id: string; is: string } }[] }[] {
  const rows = (id: string): ReturnType<typeof olForms>[number]["asks"] => m.questions.filter((q) => !q.form || q.form === id).map((q) => ({ id: q.id, ask: olSay(q.ask, lang), kind: q.kind, choices: [...q.choices], must: q.must, ...(q.after ? { after: { ...q.after } } : {}) })).filter((q) => q.ask);
  return (m.forms?.length ? m.forms.map((f) => ({ id: f.id, name: olSay(f.name, lang) || all, asks: rows(f.id) })) : [{ id: "_all", name: all, asks: rows("") }]).filter((f) => f.asks.length);
}
/** What is still missing or wrong in the answers; an answer to a question that is no longer asked is never kept. */
export function olAnswers(m: OlMore, said: Readonly<Record<string, string>>): { bad: string[]; kept: Record<string, string> } {
  const bad: string[] = [], kept: Record<string, string> = {}; if (m.forms?.length && !m.forms.some((f) => f.id === said["_form"])) bad.push("_form");
  for (const q of olAsk(m, said)) { const a = (said[q.id] ?? "").trim(); if (!a) { if (q.must) bad.push(q.id); continue; } if (q.kind === "choice" ? !q.choices.includes(a) : q.kind === "several" ? a.split("\n").some((x) => !q.choices.includes(x)) : q.kind === "number" ? !/^\d{1,12}$/.test(a) : q.kind === "day" ? !ohDate(a) : q.kind === "yes" ? a !== "yes" && a !== "no" : a.length > 500) { bad.push(q.id); continue; } kept[q.id] = a; }
  return { bad, kept };
}
/** The foot of the page in its order; a part with nothing in it is left out. */
export function olFooter(name: string, m: OlMore, hours: string, page = ""): { part: string; text: string[] }[] {
  const own = page ? (m.feet ?? []).map((x, i) => ({ x, i, fit: olFit(x.page, page) })).filter((y) => y.fit >= 0).sort((a, b) => b.fit - a.fit || a.i - b.i)[0]?.x : undefined, f = own ? { ...m.footer, preset: own.preset } : m.footer, have: Record<string, string[]> = { name: [name], contact: [f.contact], hours: [hours], links: f.links, social: f.social, legal: [f.legal] };
  return ((OP.footers[f.preset] ?? OP.footers[0]!) as readonly string[]).map((part) => ({ part, text: have[part]!.map((x) => x.trim()).filter(Boolean) })).filter((x) => x.text.length > 0);
}
/** The colours of the page, each moved until its text can be read; a colour not chosen follows the main one. */
export function olColours(look: SpLook, m: OlMore, mode: Mode): { main: OlPair; second: OlPair; message: OlPair; button: OlPair } | null {
  const d = mode === "dark" ? m.dark : undefined, base = palette(look.colour), main = (d?.main && palette(d.main)) || base; if (!base || !main) return null; const of = (k: "main" | "second" | "message" | "button"): OlPair => { const x = d?.[k] || (k === "main" ? "" : m[k]), p = (x && palette(x)) || main; return { fill: p[mode].fill, on: p[mode].on_fill, ink: p[mode].ink }; }; return { main: of("main"), second: of("second"), message: of("message"), button: of("button") };
}
export interface OlPair { fill: string; on: string; /** The same colour as text or a line on the page. */ ink: string }
/** Moving to a lower plan: the nearest look it holds. Nothing of the business's own words is deleted; the old look is kept by whoever calls. */
export function olDown(tier: SpTier, m: OlMore): OlMore {
  const x = structuredClone(m), near = (i: number, what: Parameters<typeof olMany>[1]): number => (i < olMany(tier, what) ? i : 0);
  x.ready = near(x.ready, "ready"); x.letters = near(x.letters, "letters"); x.sounds = near(x.sounds, "sounds"); x.layout = near(x.layout ?? 0, "layout"); x.chat.shape = near(x.chat.shape, "chat"); x.footer.preset = near(x.footer.preset, "footer");
  for (const k of ["second", "message", "button"] as const) if (!olFrom(tier, OP.colours_from[k])) x[k] = "";
  for (const k of OP.words as readonly OlMoment[]) if (!olFrom(tier, OP.words_from[k])) delete x.words[k]; for (const k of Object.keys(OP.welcome_when) as OlWhen[]) if (!olFrom(tier, OP.welcome_when[k])) delete x.welcomes[k];
  x.greets = !olFrom(tier, OP.greets.from) ? [] : olFrom(tier, OP.greets.more_from) ? x.greets : x.greets.filter((g) => !g.lang && !g.open && !g.days.length).map((g) => ({ ...g, second: {} }));
  if (!olFrom(tier, OP.button_words_from)) x.chat.words = {}; if (!olFrom(tier, OP.button_size_from)) x.chat.size = "medium"; if (!olFrom(tier, OP.ratings[x.rating.style])) x.rating.style = "stars"; if (!olFrom(tier, OP.ratings.own) || !x.rating.marks) x.rating.marks = {}; if (!olFrom(tier, OP.foot_pictures.from) || !x.footer.shows) x.footer.shows = []; if (!olFrom(tier, OP.rating_question_from)) x.rating.ask = {}; if (!olFrom(tier, OP.codes[x.code])) x.code = "standard";
  if (!olFrom(tier, OP.tones.from) || !x.tone) x.tone = "plain"; if (!olFrom(tier, OP.order.from) || !x.order) x.order = []; if (!olFrom(tier, OP.hello_from) || !x.chat.hello) x.chat.hello = {}; if (!olFrom(tier, OP.columns_from) || !x.footer.columns) x.footer.columns = 1;
  if (!olFrom(tier, OP.dark.from) || !x.dark) x.dark = { main: "", second: "", message: "", button: "" }; if (!olFrom(tier, OP.feet.from) || !x.feet) x.feet = [];
  const max = spLimit(tier, "questions_before"), links = spLimit(tier, "footer_links"); if (!olFrom(tier, OP.question_after_from)) { x.questions = x.questions.filter((q) => !q.after && !q.form); delete x.forms; } if (max !== null) x.questions = x.questions.slice(0, max);
  if (links !== null) { x.footer.links = x.footer.links.slice(0, links); x.footer.social = x.footer.social.slice(0, Math.max(0, links - x.footer.links.length)); } if (olCheck(tier, x).some((b) => b.part === "footer")) x.footer.preset = 0;
  return x;
}
export interface OlWhole { look: SpLook; more: OlMore }
/** The nearest whole look a plan holds; one it already holds stays exactly as it is. */
export function olLower(tier: SpTier, w: OlWhole): OlWhole {
  return { look: { ...w.look, ...(spHas(tier, "any_colour") || (SUPPORT_PLANS.look.ready_colours as readonly string[]).includes(w.look.colour.toUpperCase()) ? {} : { colour: SUPPORT_PLANS.look.ready_colours[0]! }), ...(spHas(tier, "remove_powered_by") ? {} : { powered: true }), ...(spHas(tier, "own_address") ? {} : { address: "" }), ...(spHas(tier, "assistant_name") ? {} : { assistant: "" }), ...(spHas(tier, "own_team_name") ? {} : { team: "" }) }, more: olDown(tier, w.more) };
}
/** Everything about the looks as it is kept, the same in the cloud (core/own_look.py). */
export interface OlState { tier: SpTier; n: number; gone: string[]; now: OlWhole[]; planned: { id: string; brand: string; at: number; whole: OlWhole }[]; past: Record<string, OlWhole[]>; kept: Record<string, { whole: OlWhole; until: number }>; trials: Record<string, OlTrial>; /** Looks the business saved under a name. */ own?: OlOwn[]; second?: boolean; asks?: Record<string, OlAskFirst> }
/** A change with new words that waits for another person; `at`: the minute it was planned for, or 0 for at once. */
export interface OlAskFirst { by: string; at: number; whole: OlWhole }
/** All the words a customer reads in a look; an empty one counts as none. */
export function olSpoken(w: OlWhole): unknown[] {
  const m = w.more, l = w.look, some = (x?: OlWords): string[][] => Object.entries(x ?? {}).filter(([, v]) => v.trim() !== "").map(([k, v]) => [k, v.trim()]).sort((a, b) => (a[0]! < b[0]! ? -1 : 1));
  return [some(l.welcome), l.name, l.assistant, l.team ?? "", ...(OP.words as readonly OlMoment[]).map((k) => [k, some(m.words[k])]), ...(Object.keys(OP.welcome_when) as OlWhen[]).map((k) => [k, some(m.welcomes[k])]), m.greets.map((g) => [some(g.words), some(g.second)]), some(m.chat.words), some(m.chat.hello), m.questions.map((q) => [some(q.ask), q.choices.map((c) => c.trim())]), (m.forms ?? []).map((f) => some(f.name)), some(m.rating.ask), some(m.rating.marks), (m.footer.shows ?? []).map((x) => x.trim()), m.footer.contact.trim(), m.footer.legal.trim()];
}
/** A saved look: how things look, never what they say. `brand`: whose it is; from Max every brand may use it. */
export interface OlOwn { id: string; name: string; brand: string; whole: OlWhole }
const OL_PAST = 20;                                                                      // how many changes of one brand can be undone
/** The looks of a business's brands: what customers see now, what is planned for a day, and what can be undone or taken back. */
export class OwnLooks {
  readonly now = new Map<string, OlWhole>(); readonly planned: { id: string; brand: string; at: number; whole: OlWhole }[] = []; private readonly past = new Map<string, OlWhole[]>(); private readonly kept = new Map<string, { whole: OlWhole; until: number }>(); private n = 0; private readonly gone = new Set<string>();
  constructor(public tier: SpTier, first: readonly OlWhole[]) { for (const x of first) this.now.set(x.look.brand, structuredClone(x)); }
  state(): OlState { return structuredClone({ tier: this.tier, n: this.n, gone: [...this.gone].sort(), now: [...this.now.values()], planned: this.planned, past: Object.fromEntries(this.past), kept: Object.fromEntries(this.kept), trials: Object.fromEntries(this.trials), own: this.own, second: this.second, asks: Object.fromEntries(this.asks) }); }
  static opened(x: OlState): OwnLooks { const y = structuredClone(x), L = new OwnLooks(y.tier, y.now); L.n = y.n; for (const g of y.gone) L.gone.add(g); L.planned.push(...y.planned); for (const [k, v] of Object.entries(y.past)) L.past.set(k, v); for (const [k, v] of Object.entries(y.kept)) L.kept.set(k, v); for (const [k, v] of Object.entries(y.trials)) L.trials.set(k, v); L.own.push(...(y.own ?? [])); L.second = y.second ?? false; for (const [k, v] of Object.entries(y.asks ?? {})) L.asks.set(k, v); return L; }
  private put(brand: string, w: OlWhole): void { const was = this.now.get(brand); if (was) this.past.set(brand, [...(this.past.get(brand) ?? []), was].slice(-OL_PAST)); this.now.set(brand, structuredClone(w)); }
  save(w: OlWhole): OlBad[] { const bad = olCheck(this.tier, w.more); if (!bad.length) this.put(w.look.brand, w); return bad; }
  /** Another brand with its own name, page and words, starting from the look of one that is there; the plan says how many there may be. */
  addBrand(from: string, name: string): { ok: boolean; why?: "empty" | "limit" | "same"; id?: string; limit?: number } {
    const a = this.now.get(from) ?? [...this.now.values()][0]!, max = spLimit(this.tier, "brands"), same = (x: string): string => x.normalize("NFKC").trim().toLowerCase(); if (!name.trim()) return { ok: false, why: "empty" }; if (max !== null && this.now.size >= max) return { ok: false, why: "limit", limit: max }; if ([...this.now.values()].some((w) => same(w.look.name) === same(name))) return { ok: false, why: "same" };
    let i = 2; while (this.now.has(`b${i}`) || this.gone.has(`b${i}`)) i++; const w = structuredClone(a); w.look = { ...w.look, brand: `b${i}`, name: name.trim(), address: "" }; this.now.set(`b${i}`, w); return { ok: true, id: `b${i}` };
  }
  /** A brand leaves with what was planned for it; the last one stays, and its tickets stay readable. A number is never given out again. */
  removeBrand(brand: string): boolean { if (this.now.size < 2 || !this.now.delete(brand)) return false; this.gone.add(brand); this.past.delete(brand); this.asks.delete(brand); for (const p of this.planned.filter((x) => x.brand === brand)) this.unplan(p.id); return true; }
  undo(brand: string): boolean { const p = this.past.get(brand)?.pop(); if (!p) return false; this.now.set(brand, olLower(this.tier, p)); return true; }
  canUndo(brand: string): boolean { return (this.past.get(brand)?.length ?? 0) > 0; }
  /** The look changes by itself at that moment; it is checked now, so nothing broken waits. On a lower plan by then, the nearest look comes. */
  plan(w: OlWhole, at: number, now: number): { ok: boolean; why?: "time" | "look" } { if (at <= now || at - now > OP.plan_ahead_days * 1440) return { ok: false, why: "time" }; if (olCheck(this.tier, w.more).length) return { ok: false, why: "look" }; this.planned.push({ id: `l${++this.n}`, brand: w.look.brand, at, whole: structuredClone(w) }); this.planned.sort((a, b) => a.at - b.at); return { ok: true }; }
  unplan(id: string): void { const i = this.planned.findIndex((p) => p.id === id); if (i >= 0) this.planned.splice(i, 1); }
  tick(now: number): string[] { const out: string[] = []; while (this.planned[0] && this.planned[0].at <= now) { const p = this.planned.shift()!; this.put(p.brand, olLower(this.tier, p.whole)); out.push(p.brand); } return out; }
  /** The same look for another brand of the business; its name, words and address stay its own. */
  copy(from: string, to: string): boolean { const a = this.now.get(from); return !!a && from !== to && this.dress(a, to); }
  /** The looks of `a` on the words of `to`; a foot that needs something this brand has not written stays as it was. */
  private dress(a: OlWhole, to: string): boolean { const b = this.now.get(to); if (!b) return false; const m = structuredClone(a.more), o = b.more; m.words = o.words; m.welcomes = o.welcomes; m.greets = o.greets; m.feet = o.feet ?? []; m.footer = { ...o.footer, preset: a.more.footer.preset, columns: a.more.footer.columns ?? 1 }; m.questions = o.questions; delete m.forms; if (o.forms?.length) m.forms = o.forms; m.chat.words = o.chat.words; m.chat.hello = o.chat.hello ?? {}; m.rating.ask = o.rating.ask; m.rating.marks = o.rating.marks ?? {}; if (m.rating.style === "own" && !olAny(m.rating.marks)) m.rating.style = o.rating.style; if (olCheck(this.tier, m).some((x) => x.part === "footer")) m.footer.preset = o.footer.preset; this.put(to, { look: { ...b.look, colour: a.look.colour }, more: m }); return true; }
  /** Another person reads new words before customers see them (Max, when switched on). */
  second = false; readonly asks = new Map<string, OlAskFirst>();
  setSecond(on: boolean): boolean { if (on && !olFrom(this.tier, OP.second.from)) return false; this.second = on; return true; }
  needsSecond(w: OlWhole): boolean { const a = this.now.get(w.look.brand); return !!a && this.second && olFrom(this.tier, OP.second.from) && JSON.stringify(olSpoken(a)) !== JSON.stringify(olSpoken(w)); }
  /** The whole change waits, at most one for each brand. */
  askSecond(w: OlWhole, by: string, at = 0): boolean { if (olCheck(this.tier, w.more).length) return false; this.asks.set(w.look.brand, { by, at, whole: structuredClone(w) }); return true; }
  /** The one who made it can take it back, never say yes to it. */
  agree(brand: string, by: string, yes: boolean, now: number): boolean { const a = this.asks.get(brand); if (!a || (yes && a.by === by)) return false; this.asks.delete(brand); if (!yes || !this.now.has(brand)) return true; if (a.at > now) return this.plan(a.whole, a.at, now).ok; this.put(brand, olLower(this.tier, a.whole)); return true; }
  /** Looks saved under a name. Only how things look is kept: no words, contacts or links. */
  readonly own: OlOwn[] = [];
  ownFor(brand: string): OlOwn[] { return olFrom(this.tier, OP.own.from) ? this.own.filter((x) => x.brand === brand || olFrom(this.tier, OP.own.shared_from)) : []; }
  keepLook(w: OlWhole, name: string): { ok: boolean; why?: "plan" | "empty" | "limit" | "same" | "look"; id?: string } {
    const n = name.trim(), same = (x: string): string => x.normalize("NFKC").trim().toLowerCase(); if (!olFrom(this.tier, OP.own.from)) return { ok: false, why: "plan" }; if (!n || [...n].length > OP.own.name) return { ok: false, why: "empty" }; if (this.own.length >= OP.own.max) return { ok: false, why: "limit" }; if (this.own.some((x) => same(x.name) === same(n))) return { ok: false, why: "same" }; if (olCheck(this.tier, w.more).length) return { ok: false, why: "look" };
    const e = newOlMore(), m = structuredClone(w.more), id = `o${++this.n}`; delete m.forms; this.own.push({ id, name: n, brand: w.look.brand, whole: { look: { brand: w.look.brand, name: "", colour: w.look.colour, welcome: {}, footer: [], address: "", powered: true, assistant: "" }, more: { ...m, words: {}, welcomes: {}, greets: [], feet: [], questions: [], footer: { ...e.footer, preset: m.footer.preset, columns: m.footer.columns ?? 1 }, chat: { ...m.chat, words: {}, hello: {} }, rating: { style: m.rating.style === "own" ? "stars" : m.rating.style, ask: {}, marks: {} } } } }); return { ok: true, id };
  }
  useLook(id: string, brand: string): boolean { const x = this.ownFor(brand).find((y) => y.id === id); return !!x && this.dress(olLower(this.tier, x.whole), brand); }
  dropLook(id: string): boolean { const i = this.own.findIndex((x) => x.id === id); if (i < 0) return false; this.own.splice(i, 1); return true; }
  /** Trials of two versions: totals by brand and welcome. Each visitor counts once, and asking counts only after that person saw it. */
  private readonly trials = new Map<string, OlTrial>(); private readonly met = new Set<string>();
  saw(brand: string, greet: { id: string; version: "a" | "b" }, visitor: string): void { this.count(brand, greet, visitor, "saw"); }
  asked(brand: string, greet: { id: string; version: "a" | "b" }, visitor: string): void { if (this.met.has(`${brand}:${greet.id}:saw:${ohMark(visitor)}`)) this.count(brand, greet, visitor, "asked"); }
  private count(brand: string, g: { id: string; version: "a" | "b" }, visitor: string, what: "saw" | "asked"): void { const k = `${brand}:${g.id}:${what}:${ohMark(visitor)}`; if (this.met.has(k)) return; this.met.add(k); const t = this.trial(brand, g.id); t[g.version][what]++; this.trials.set(`${brand}:${g.id}`, t); }
  trial(brand: string, id: string): OlTrial { return structuredClone(this.trials.get(`${brand}:${id}`) ?? { a: { saw: 0, asked: 0 }, b: { saw: 0, asked: 0 } }); }
  /** A version is kept: it becomes the welcome, and the trial starts again from nothing. */
  keepVersion(brand: string, id: string, version: "a" | "b"): boolean { const w = this.now.get(brand); if (!w) return false; const x = structuredClone(w), g = x.more.greets.find((y) => y.id === id); if (!g || !olAny(g.second)) return false; if (version === "b") g.words = g.second; g.second = {}; this.put(brand, x); this.trials.delete(`${brand}:${id}`); for (const k of [...this.met]) if (k.startsWith(`${brand}:${id}:`)) this.met.delete(k); return true; }
  /** Another plan: at a lower one each brand takes the nearest look, and the old one waits for the months the plan promises. */
  move(tier: SpTier, now: number): void { const down = OL_TIERS.indexOf(tier) < OL_TIERS.indexOf(this.tier); this.tier = tier; for (const [brand, w] of this.now) { if (down) { const x = olLower(tier, w); if (JSON.stringify(x) !== JSON.stringify(w)) { if (!this.kept.has(brand)) this.kept.set(brand, { whole: w, until: now + SUPPORT_PLANS.look.kept_months * 30 * 1440 }); this.now.set(brand, x); } } else { const k = this.kept.get(brand); if (k && now <= k.until && !olCheck(tier, k.whole.more).length) { this.put(brand, k.whole); this.kept.delete(brand); } } } }
}
/** The colour that stands out most in a logo, from its pixels (red, green, blue, see-through): never white, black, grey or what cannot be seen; null when there is none. */
export function olLogoColour(px: ArrayLike<number>): string | null {
  const bins = new Map<number, [number, number, number, number]>(); for (let i = 0; i + 3 < px.length; i += 4) { const r = px[i]!, g = px[i + 1]!, b = px[i + 2]!, hi = Math.max(r, g, b), lo = Math.min(r, g, b); if (px[i + 3]! < 200 || hi - lo < 40) continue; const k = (r >> 4) * 256 + (g >> 4) * 16 + (b >> 4), x = bins.get(k) ?? [0, 0, 0, 0]; x[0]++; x[1] += r; x[2] += g; x[3] += b; bins.set(k, x); }
  const best = [...bins].sort((a, b) => b[1][0] - a[1][0] || a[0] - b[0])[0]; return best ? `#${best[1].slice(1).map((x) => Math.round(x / best[1][0]).toString(16).padStart(2, "0")).join("").toUpperCase()}` : null;
}
/** The nearest of the ready colours, for a plan without a colour of one's own. */
export function olNearest(colour: string): string { const c = parseColour(colour)!, far = (x: string): number => { const y = parseColour(x)!; return y.reduce((n, v, i) => n + (v - c[i]!) ** 2, 0); }; return [...SUPPORT_PLANS.look.ready_colours].sort((a, b) => far(a) - far(b))[0]!; }
