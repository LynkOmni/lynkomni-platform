/** LynkFeedback's engine (FEEDBACK UPDATE, owner 2026-12-17; rules only in catalog/ideas.v1.json through ideas.generated.ts):
 *  Suggest an improvement and Rate this service for every LynkOmni service, the public ideas board with its statuses and dated
 *  notes, fair voting, closing the loop, the small polite questions and the staff-only ratings. Text is never in an event (a
 *  fingerprint only); ratings are seen only by LynkOmni staff, never on the board; groups under the register's min_group are hidden. */
import { IDEAS } from "./ideas.generated.js";
import { format, luhnDigit } from "./idformat.js";

const IDR = IDEAS;
export type IdKind = (typeof IDEAS.kinds)[number];
export type IdStatus = (typeof IDEAS.board.statuses)[number];
export type IdStaffRole = (typeof IDEAS.staff.roles)[number];
export type IdSplit = (typeof IDEAS.rating.splits)[number];
/** What may come with a suggestion, only with the person's yes; personal data is never in it. */
export interface IdContext { service: string; screen?: string; device_kind?: string; language?: string; app_version?: string; plan?: string; country?: string }
export interface IdNote { at: number; status: IdStatus; note: string; by: string; version?: string; reason?: string; post?: string }
export interface Idea {
  id: string; kind: IdKind; service: string; title: string; text: string; lang: string; author: string; country: string;
  public: boolean; anonymous: boolean; moderated: "waiting" | "shown" | "held"; status: IdStatus; notes: IdNote[];
  votes: Set<string>; followers: Set<string>; comments: IdComment[];
  mergedInto: string | null; createdAt: number; context: IdContext | null; org: string | null; private: boolean; screenshot: boolean;
  /** The picture its author added, squares already covered; seen by LynkOmni staff only and never in an event. */
  picture: string | null;
}
/** A comment waits until staff have read it; one written by staff shows at once, as LynkOmni. */
export interface IdComment { id: number; by: string; text: string; at: number; state: "waiting" | "shown" | "held"; staff: boolean }
/** What staff keep beside an idea: who looks after it, how much it helps and how much work it is (1 to 5), and their notes. */
export interface IdWork { who: string; value: number; effort: number; notes: { by: string; at: number; text: string }[] }
export interface IdRating { person: string; service: string; stars: number; at: number; context: IdContext }
export type IdResult<T = undefined> = { ok: true; value: T } | { ok: false; error: string };
export interface IdEvent { type: string; at: number; ref: string; fingerprint?: string; from?: IdStatus; to?: IdStatus; device?: boolean }
export interface IdTold { person: string; message: (typeof IDEAS.messages)[number]; idea: string }

const idOk = <T>(value: T): IdResult<T> => ({ ok: true, value });
const idNo = <T = never>(error: string): IdResult<T> => ({ ok: false, error });
const ID_HOUR = 3600000, ID_DAY = 86400000;
/** A small, stable fingerprint of text for the event log (FNV-1a 32 twice); the words themselves never enter an event. */
export function idFingerprint(text: string): string {
  let a = 0x811c9dc5, b = 0x01000193 ^ text.length;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ (c + i), 0x01000193) >>> 0; }
  return (a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0"));
}
/** An email address, or seven or more digits in a row (spaces, dots, dashes and brackets between them count): never kept in a comment. */
export const idPrivate = (text: string): boolean => /[^\s@]+@[^\s@]+\.[^\s@]{2,}/u.test(text) || /\p{Nd}(?:[\s.()\/-]*\p{Nd}){6,}/u.test(text);
/** The words of a text in any script, lower case, at least three letters: how similar ideas are found while typing. */
export function idWords(text: string): Set<string> {
  return new Set(text.toLocaleLowerCase().normalize("NFC").split(/[^\p{L}\p{N}]+/u).filter((w) => [...w].length >= 3));
}
/** Where something someone wants to send goes: a fault opens a support case and a safety matter the safety report; never the board. */
export function idRoute(kind: IdKind | "fault" | "safety"): { goes_to: string } {
  if (kind === "fault" || kind === "safety") return { goes_to: IDR.not_feedback[kind].goes_to };
  const r = (IDR.kind_routes as Record<string, string>)[kind];
  return { goes_to: r ? `idea+${r}` : "idea" };
}
/** The words key of a star rating ("very_poor" to "excellent"), never stars alone. */
export const idStarWord = (stars: number): string => (IDR.rating.words as Record<string, string>)[String(stars)] ?? "";
/** A screen where nothing is ever asked or captured (payments, PINs, counts and the rest). */
export const idQuietScreen = (screen: string): boolean => (IDR.small_questions.never_on as readonly string[]).includes(screen);

export class LiveIdeas {
  ideas: Idea[] = [];
  ratings: IdRating[] = [];
  events: IdEvent[] = [];
  told: IdTold[] = [];
  credits: { person: string; idea: string }[] = [];
  views: { by: string; what: string; at: number; allowed: boolean }[] = [];
  staff = new Map<string, IdStaffRole>();
  asked = new Map<string, { last: number; never: boolean; recommendYear: number }>();
  /** Staff-only labels on ideas (catalog/ideas.v1.json staff.tags), kept apart from the idea so they never reach the board. */
  /** The yearly "Would you recommend LynkOmni?": each person's latest answer, seen by staff only as one score. */
  private recs = new Map<string, { score: number; at: number }>();
  private tags = new Map<string, Map<string, string>>();
  private seq = 0;
  private acts = new Map<string, number[]>();
  constructor(readonly code = "7300") {}

  private newId(): string {
    this.seq += 1;
    const p11 = (this.code + String(this.seq).padStart(7, "0")).slice(0, 11);
    return format(IDR.id_code, p11 + luhnDigit(p11));
  }
  /** Fair use: limits per hour stop floods; a person over the limit waits, nothing is bought around it. */
  private within(person: string, what: "vote" | "suggest" | "rate", at: number): boolean {
    const max = what === "vote" ? IDR.votes.per_hour_max : what === "suggest" ? IDR.votes.suggestions_per_hour_max : IDR.votes.ratings_per_hour_max;
    const key = `${what}:${person}`, xs = (this.acts.get(key) ?? []).filter((t) => at - t < ID_HOUR);
    if (xs.length >= max) { this.acts.set(key, xs); return false; }
    xs.push(at); this.acts.set(key, xs); return true;
  }
  get(id: string): Idea | undefined { return this.ideas.find((i) => i.id === id); }
  private live(id: string): Idea | undefined { const i = this.get(id); return i && !i.mergedInto ? i : (i?.mergedInto ? this.get(i.mergedInto) : undefined); }

  /** Suggest an improvement. Only a signed-in person; context only with their yes and never personal data; a screenshot never from a
   *  protected screen. A fault or a safety matter is sent where it belongs instead. Public ideas wait for moderation. */
  suggest(person: string, s: { kind: IdKind | "fault" | "safety"; service: string; title: string; text: string; lang: string; country: string; public?: boolean; anonymous?: boolean; contextYes?: boolean; context?: IdContext; screenshotFrom?: string; picture?: string | null; org?: string; private?: boolean }, at: number): IdResult<{ id: string } | { goes_to: string }> {
    if (!person) return idNo("signed_in_only");
    if (s.kind === "fault" || s.kind === "safety") return idOk(idRoute(s.kind));
    if (!s.title.trim() && !s.text.trim()) return idNo("empty");
    if (s.screenshotFrom && idQuietScreen(s.screenshotFrom)) return idNo("no_screenshot_here");
    if (!this.within(person, "suggest", at)) return idNo("too_many");
    const context = s.contextYes && s.context ? { ...s.context } : null;
    const id = this.newId();
    const idea: Idea = { id, kind: s.kind, service: s.service, title: s.title.trim(), text: s.text.trim(), lang: s.lang, author: person, country: s.country,
      public: !!s.public && !s.private, anonymous: !!s.anonymous, moderated: s.public && !s.private ? "waiting" : "held", status: "under_review",
      notes: [{ at, status: "under_review", note: "", by: "system" }], votes: new Set([person]), followers: new Set([person]), comments: [],
      mergedInto: null, createdAt: at, context, org: s.org ?? null, private: !!s.private, screenshot: !!s.screenshotFrom, picture: s.picture ?? null };
    this.ideas.push(idea);
    this.events.push({ type: "SuggestionSent", at, ref: id, fingerprint: idFingerprint(idea.title + "\n" + idea.text), device: true });
    return idOk({ id });
  }
  /** Ideas like the one being typed (shared words, in any language once translated), so a person can add their vote instead of a copy. */
  similar(text: string, service?: string): Idea[] {
    const w = idWords(text);
    return this.board({ service }).map((i) => ({ i, n: [...idWords(i.title + " " + i.text)].filter((x) => w.has(x)).length }))
      .filter((x) => x.n >= IDR.board.similar_min_shared_words).sort((a, b) => b.n - a.n || b.i.votes.size - a.i.votes.size).slice(0, IDR.board.similar_max).map((x) => x.i);
  }
  /** One vote per account for each idea, equal for every plan; voting again takes it back. */
  vote(person: string, id: string, at: number): IdResult<{ votes: number; voted: boolean }> {
    if (!person) return idNo("signed_in_only");
    const i = this.live(id); if (!i || !this.visible(i)) return idNo("not_found");
    if (!this.within(person, "vote", at)) return idNo("too_many");
    const had = i.votes.has(person);
    if (had) i.votes.delete(person); else { i.votes.add(person); i.followers.add(person); }
    return idOk({ votes: i.votes.size, voted: !had });
  }
  follow(person: string, id: string, on = true): IdResult<boolean> {
    const i = this.live(id); if (!person || !i) return idNo("not_found");
    if (on) i.followers.add(person); else i.followers.delete(person);
    return idOk(on);
  }
  comment(person: string, id: string, text: string, at: number): IdResult {
    const i = this.live(id); if (!person) return idNo("signed_in_only"); if (!i || !this.visible(i)) return idNo("not_found");
    if (!text.trim()) return idNo("empty"); if (idPrivate(text)) return idNo("private_words");
    if (!this.staff.has(person) && !this.within(person, "suggest", at)) return idNo("too_many");
    const staff = this.staff.has(person); i.comments.push({ id: (i.comments.at(-1)?.id ?? 0) + 1, by: person, text: text.trim().slice(0, 1000), at, state: staff ? "shown" : "waiting", staff }); return idOk(undefined);
  }
  /** The comments a person may see: the shown ones, and their own while it waits. */
  comments(person: string, id: string): IdComment[] { const i = this.live(id); return i ? i.comments.filter((c) => c.state === "shown" || (c.state === "waiting" && c.by === person)) : []; }
  /** Staff read a comment before it shows, or keep it off. */
  checkComment(staff: string, id: string, n: number, show: boolean, at: number): IdResult { const allowed = this.staff.has(staff); this.views.push({ by: staff, what: `comment:${id}:${n}`, at, allowed }); if (!allowed) return idNo("staff_only"); const c = this.get(id)?.comments.find((x) => x.id === n); if (!c) return idNo("not_found"); c.state = show ? "shown" : "held"; return idOk(undefined); }
  /** An idea as the board may open it; a copy leads to the one it joined. The author opens their own at any time. */
  open(person: string, id: string): Idea | undefined { const i = this.live(id); return i && (this.visible(i) || i.author === person) ? i : undefined; }
  /** The author edits or deletes their own suggestion while it is under review; nobody else does. */
  edit(person: string, id: string, title: string, text: string): IdResult {
    const i = this.get(id); if (!i || i.author !== person) return idNo("not_yours");
    if (i.status !== "under_review") return idNo("already_moving");
    i.title = title.trim(); i.text = text.trim(); if (i.public) i.moderated = "waiting"; return idOk(undefined);
  }
  remove(person: string, id: string): IdResult {
    const i = this.get(id); if (!i || i.author !== person) return idNo("not_yours");
    this.ideas = this.ideas.filter((x) => x !== i); return idOk(undefined);
  }
  private role(staff: string): IdStaffRole | undefined { return this.staff.get(staff); }
  /** Moderation before anything shows publicly: personal data, abuse and advertising are removed. */
  moderate(staff: string, id: string, show: boolean, at: number): IdResult {
    if (!this.role(staff)) return idNo("staff_only");
    const i = this.get(id); if (!i) return idNo("not_found");
    if (!i.public) return idNo("not_public");
    if (i.mergedInto) return idNo("not_found");
    i.moderated = show ? "shown" : "held"; this.views.push({ by: staff, what: `moderate:${id}`, at, allowed: true }); return idOk(undefined);
  }
  /** A status move with its dated note; Done needs its version and Not planned its reason. Everyone who suggested, voted or follows is told. */
  setStatus(staff: string, id: string, to: IdStatus, w: { note: string; version?: string; reason?: string; post?: string }, at: number): IdResult<IdTold[]> {
    if (!this.role(staff)) return idNo("staff_only");
    const i = this.get(id); if (!i || i.mergedInto) return idNo("not_found");
    if (!(IDR.board.moves[i.status] as readonly string[]).includes(to)) return idNo("not_a_move");
    if (!w.note.trim()) return idNo("needs_note");
    const need = (IDR.board.needs as Record<string, string>)[to];
    if (need === "version" && !w.version?.trim()) return idNo("needs_version");
    if (need === "reason" && !w.reason?.trim()) return idNo("needs_reason");
    const post = w.post?.trim().replace(/^.*\/blog\//, "") ?? ""; if (post && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post)) return idNo("post_address");
    const from = i.status; i.status = to;
    i.notes.push({ at, status: to, note: w.note.trim(), by: staff, version: w.version?.trim(), reason: w.reason?.trim(), post: post || undefined });
    this.events.push({ type: "SuggestionStatusChanged", at, ref: id, from, to });
    const people = new Set([i.author, ...i.votes, ...i.followers]);
    const told: IdTold[] = [...people].filter((p) => !this.staff.has(p) && !p.startsWith("case:")).map((p) => ({ person: p, message: "idea_status_changed" as const, idea: id }));
    if (to === "done" && !i.author.startsWith("case:")) { told.push({ person: i.author, message: "idea_shipped_thanks", idea: id }); this.credits.push({ person: i.author, idea: id }); }
    this.told.push(...told); return idOk(told);
  }
  /** Copies are merged into one: votes and followers are kept, the copy points to the idea it joined. */
  merge(staff: string, from: string, into: string, at: number): IdResult<{ votes: number }> {
    if (!this.role(staff)) return idNo("staff_only");
    const a = this.get(from), b = this.get(into);
    if (!a || !b || a === b || a.mergedInto || b.mergedInto) return idNo("not_found");
    a.votes.forEach((v) => b.votes.add(v)); a.followers.forEach((f) => b.followers.add(f)); a.comments.forEach((c) => b.comments.push({ ...c, id: (b.comments.at(-1)?.id ?? 0) + 1 })); a.mergedInto = into;
    this.events.push({ type: "SuggestionsMerged", at, ref: into });
    return idOk({ votes: b.votes.size });
  }
  private visible(i: Idea): boolean { return i.public && !i.private && i.moderated === "shown" && !i.mergedInto; }
  /** The public ideas board: only public, moderated ideas; ratings are never on it. */
  board(f: { service?: string; kind?: IdKind; status?: IdStatus; country?: string; sort?: (typeof IDEAS.board.sorts)[number]; q?: string } = {}): Idea[] {
    let xs = this.ideas.filter((i) => this.visible(i) && (!f.service || i.service === f.service) && (!f.status || i.status === f.status) && (!f.kind || i.kind === f.kind) && (!f.country || i.country === f.country));
    if (f.q?.trim()) { const w = idWords(f.q); xs = xs.filter((i) => [...idWords(i.title + " " + i.text)].some((x) => w.has(x))); }
    const doneAt = (i: Idea): number => i.notes.filter((n) => n.status === "done").map((n) => n.at).pop() ?? 0;
    const sort = f.sort ?? "most_voted";
    return xs.sort((a, b) => sort === "newest" ? b.createdAt - a.createdAt : sort === "recently_done" ? doneAt(b) - doneAt(a) : b.votes.size - a.votes.size || b.createdAt - a.createdAt);
  }
  comingNext(): Idea[] { return this.board().filter((i) => (IDR.board.coming_next as readonly string[]).includes(i.status)); }
  /** A person's own suggestions with their progress, and their own ratings: what their account and data download show. */
  mine(person: string): { ideas: Idea[]; ratings: IdRating[] } { return { ideas: this.ideas.filter((i) => i.author === person), ratings: this.ratings.filter((r) => r.person === person) }; }
  /** An organisation's admin sees their own staff's suggestions and sends them on as one; never their ratings. */
  orgSuggestions(org: string): Idea[] { return this.ideas.filter((i) => i.org === org); }

  /** Rate this service: 1 to 5 with words; one current rating per person per service, changeable at any time. A low rating offers help, never pushes it. */
  rate(person: string, service: string, stars: number, context: IdContext, at: number, follow?: { text: string; lang: string; country: string }): IdResult<{ low: readonly string[]; idea: string | null }> {
    if (!person) return idNo("signed_in_only");
    if (!Number.isInteger(stars) || !(IDR.rating.scale as readonly number[]).includes(stars)) return idNo("not_a_rating");
    if (!this.within(person, "rate", at)) return idNo("too_many");
    this.ratings = this.ratings.filter((r) => !(r.person === person && r.service === service));
    this.ratings.push({ person, service, stars, at, context: { ...context, service } });
    this.events.push({ type: "ServiceRated", at, ref: service, device: true });
    let idea: string | null = null;
    if (follow?.text.trim()) { const r = this.suggest(person, { kind: "idea", service, title: follow.text, text: "", lang: follow.lang, country: follow.country }, at); if (r.ok && "id" in r.value) idea = r.value.id; }
    return idOk({ low: (IDR.rating.low as readonly number[]).includes(stars) ? IDR.rating.low_offers : [], idea });
  }
  /** The staff-only view of a service's ratings (Control Center): average in hundredths, how many, the spread of 1 to 5; any group
   *  under min_group people hidden. Every look is audit-logged, refusals included. */
  ratingSummary(staff: string, service: string, at: number, split?: IdSplit): IdResult<{ count: number; avg100: number | null; spread: number[] | null; groups: { key: string; count: number; avg100: number | null }[] }> {
    const allowed = this.staff.has(staff);
    this.views.push({ by: staff, what: `ratings:${service}${split ? ":" + split : ""}`, at, allowed });
    if (!allowed) return idNo("staff_only");
    const rs = this.ratings.filter((r) => r.service === service), min = IDR.staff.min_group;
    const avg = (xs: IdRating[]): number | null => xs.length < min ? null : Math.floor((xs.reduce((s, r) => s + r.stars, 0) * 100 * 2 + xs.length) / (2 * xs.length));
    const spread = rs.length < min ? null : IDR.rating.scale.map((s) => rs.filter((r) => r.stars === s).length);
    const groups: { key: string; count: number; avg100: number | null }[] = [];
    if (split) {
      const by = new Map<string, IdRating[]>();
      for (const r of rs) { const k = String((r.context as unknown as Record<string, string>)[split] ?? "unknown"); by.set(k, [...(by.get(k) ?? []), r]); }
      for (const [key, xs] of [...by].sort((a, b) => a[0].localeCompare(b[0]))) groups.push({ key, count: xs.length < min ? 0 : xs.length, avg100: avg(xs) });
    }
    return idOk({ count: rs.length, avg100: avg(rs), spread, groups });
  }
  /** Week-by-week averages for staff, oldest first (hundredths; a week under min_group is null). */
  trend(staff: string, service: string, weeks: number, now: number): IdResult<(number | null)[]> {
    if (!this.staff.has(staff)) { this.views.push({ by: staff, what: `trend:${service}`, at: now, allowed: false }); return idNo("staff_only"); }
    this.views.push({ by: staff, what: `trend:${service}`, at: now, allowed: true });
    const out: (number | null)[] = [];
    for (let w = weeks - 1; w >= 0; w--) {
      const xs = this.ratings.filter((r) => r.service === service && r.at <= now - w * 7 * ID_DAY && r.at > now - (w + 1) * 7 * ID_DAY);
      out.push(xs.length < IDR.staff.min_group ? null : Math.floor((xs.reduce((s, r) => s + r.stars, 0) * 200 + xs.length) / (2 * xs.length)));
    }
    return idOk(out);
  }
  /** May a small polite question be asked now? At most one a month across LynkOmni, never in an account's first days, never before
   *  enough uses, never on a protected, customer or shared staff screen, never after Don't ask me again. */
  mayAsk(person: string, w: { now: number; accountSince: number; uses: number; screen: string }): boolean {
    const q = IDR.small_questions, a = this.asked.get(person);
    if (!person || a?.never || idQuietScreen(w.screen)) return false;
    if (w.now - w.accountSince < q.first_days_quiet * ID_DAY || w.uses < q.after_uses) return false;
    return !a || w.now - a.last >= 30 * ID_DAY;
  }
  /** Asked once: the answer (or Not now) counts as this month's one question; Don't ask me again is remembered on every device. */
  askAnswered(person: string, choice: "answered" | (typeof IDEAS.small_questions.choices)[number], at: number): void {
    const a = this.asked.get(person) ?? { last: 0, never: false, recommendYear: 0 };
    a.last = at; if (choice === "dont_ask_again") a.never = true; this.asked.set(person, a);
  }
  /** The person's data download carries their own suggestions and ratings; closing the account takes them away. */
  download(person: string): { suggestions: { id: string; kind: IdKind; service: string; title: string; text: string; status: IdStatus }[]; ratings: { service: string; stars: number; at: number }[]; recommend?: { score: number; at: number } } {
    const m = this.mine(person), rec = this.recs.get(person);
    return { suggestions: m.ideas.map((i) => ({ id: i.id, kind: i.kind, service: i.service, title: i.title, text: i.text, status: i.status })), ratings: m.ratings.map((r) => ({ service: r.service, stars: r.stars, at: r.at })), ...(rec ? { recommend: { ...rec } } : {}) };
  }
  /** Why people leave, as totals only: never who, never their words; the closing never waits for it. */
  private left = new Map<string, number>();
  leaving(about: string, reason: string): IdResult { if (!(IDR.leaving.about as readonly string[]).includes(about) || !(IDR.leaving.reasons as readonly string[]).includes(reason)) return idNo("not_found"); const k = `${about}:${reason}`; this.left.set(k, (this.left.get(k) ?? 0) + 1); return idOk(undefined); }
  /** What staff see: each reason with its total, hidden under the smallest group. */
  leavingTotals(staff: string, at: number): IdResult<Record<string, number>> { const allowed = this.staff.has(staff); this.views.push({ by: staff, what: "leaving", at, allowed }); return allowed ? idOk(Object.fromEntries([...this.left].filter(([, n]) => n >= IDR.staff.min_group))) : idNo("staff_only"); }
  leave(person: string): void { this.ratings = this.ratings.filter((r) => r.person !== person); this.recs.delete(person); this.ideas = this.ideas.filter((i) => i.author !== person); this.ideas.forEach((i) => { i.votes.delete(person); i.followers.delete(person); }); }
  /** Keeping: closed ideas leave two years after closing; ratings older than two years stay only in the totals already worked out. */
  keep(now: number): void {
    const days = IDR.keeping.closed_keep_days * ID_DAY;
    this.ideas = this.ideas.filter((i) => !((i.status === "done" || i.status === "not_planned") && now - (i.notes[i.notes.length - 1]?.at ?? i.createdAt) > days));
    this.ratings = this.ratings.filter((r) => now - r.at <= IDR.keeping.ratings_raw_days * ID_DAY);
  }
  // ---- the staff feedback desk (engine; its Control Center screen is ts/src/ideasdesk.ts) ------------------------------------
  /** A staff-only label on an idea (a leader gap names the gap it answers). Logged; never on the board or in an event. */
  tag(staff: string, id: string, tag: (typeof IDEAS.staff.tags)[number], ref = "", at = 0): IdResult {
    const allowed = this.staff.has(staff); this.views.push({ by: staff, what: `tag:${id}`, at, allowed });
    if (!allowed) return idNo("staff_only");
    if (!(IDR.staff.tags as readonly string[]).includes(tag)) return idNo("not_a_tag");
    if (tag === "leader_gap" && !ref.trim()) return idNo("needs_ref");
    const i = this.get(id); if (!i) return idNo("not_found");
    const m = this.tags.get(id) ?? new Map<string, string>(); m.set(tag, ref.trim()); this.tags.set(id, m);
    return idOk(undefined);
  }
  /** Takes a label off again (logged like putting it on). */
  untag(staff: string, id: string, tag: string, at = 0): IdResult {
    const allowed = this.staff.has(staff); this.views.push({ by: staff, what: `untag:${id}`, at, allowed });
    if (!allowed) return idNo("staff_only");
    return this.tags.get(id)?.delete(tag) ? idOk(undefined) : idNo("not_found");
  }
  /** The labels on one idea, for staff only. */
  labels(staff: string, id: string): IdResult<{ tag: string; ref: string }[]> {
    if (!this.staff.has(staff)) return idNo("staff_only");
    return idOk([...(this.tags.get(id) ?? [])].map(([tag, ref]) => ({ tag, ref })));
  }
  /** The staff desk's list: ideas waiting for the check before they are public, those still without a reply, a status, or all;
   *  oldest first where someone waits, otherwise most voted. A copy that was merged is never listed. */
  deskList(staff: string, which: "check" | "reply" | "all" | "mine" | IdStatus, at: number, q = "", first = false, f: { service?: string; kind?: string; country?: string } = {}): IdResult<Idea[]> {
    if (!this.staff.has(staff)) return idNo("staff_only");
    const open = this.ideas.filter((i) => !i.mergedInto && (!f.service || i.service === f.service) && (!f.kind || i.kind === f.kind) && (!f.country || i.country === f.country)), due = which === "reply" ? new Set(this.replyDue(at)) : null;
    const xs = which === "all" ? open : which === "check" ? open.filter((i) => (i.public && i.moderated === "waiting") || i.comments.some((c) => c.state === "waiting")) : which === "mine" ? open.filter((i) => this.work.get(i.id)?.who === staff) : due ? open.filter((i) => due.has(i.id)) : open.filter((i) => i.status === which);
    if (q.trim()) { const w = idWords(q), ref = q.trim().toUpperCase(); const hit = (i: Idea): boolean => i.id.includes(ref) || [...w].every((x) => `${i.title} ${i.text}`.toLocaleLowerCase().includes(x)); return idOk(xs.filter(hit).sort((a, b) => b.votes.size - a.votes.size)); }
    if (first) return idOk(xs.sort((a, b) => (this.score(staff, b.id) ?? -1) - (this.score(staff, a.id) ?? -1) || b.votes.size - a.votes.size));
    return idOk(xs.sort((a, b) => (which === "check" || which === "reply" ? a.createdAt - b.createdAt : b.votes.size - a.votes.size || a.createdAt - b.createdAt)));
  }
  private work = new Map<string, IdWork>();
  /** What staff keep beside an idea; never on the board, in an event or in anybody's download. */
  workOn(staff: string, id: string): IdWork | null { return this.staff.has(staff) && this.get(id) ? this.work.get(id) ?? { who: "", value: 0, effort: 0, notes: [] } : null; }
  setWork(staff: string, id: string, w: { who?: string; value?: number; effort?: number; note?: string }, at: number): IdResult {
    const allowed = this.staff.has(staff); this.views.push({ by: staff, what: `work:${id}`, at, allowed }); if (!allowed) return idNo("staff_only");
    const now = this.workOn(staff, id); if (!now) return idNo("not_found");
    if (w.who && !this.staff.has(w.who)) return idNo("staff_only");
    for (const n of [w.value, w.effort]) if (n !== undefined && (!Number.isInteger(n) || n < 0 || n > 5)) return idNo("not_a_rating");
    if (w.note !== undefined && !w.note.trim()) return idNo("needs_note");
    this.work.set(id, { who: w.who ?? now.who, value: w.value ?? now.value, effort: w.effort ?? now.effort, notes: w.note ? [...now.notes, { by: staff, at, text: w.note.trim().slice(0, 1000) }] : now.notes });
    return idOk(undefined);
  }
  /** Worth doing first: votes times how much it helps, for each point of work, in whole hundredths; null until both are chosen. */
  score(staff: string, id: string): number | null { const w = this.workOn(staff, id), i = this.get(id); return w && i && w.value && w.effort ? Math.floor((i.votes.size * w.value * 100) / w.effort) : null; }
  /** A vote for a customer who asked in a support case: only the case number is kept, one vote for each case. */
  voteForCase(staff: string, id: string, ref: string, at: number): IdResult<{ votes: number }> {
    const allowed = this.staff.has(staff); this.views.push({ by: staff, what: `case_vote:${id}`, at, allowed }); if (!allowed) return idNo("staff_only");
    const i = this.get(id), r = ref.trim().toUpperCase(); if (!i || i.mergedInto) return idNo("not_found");
    if (!/^LOCASE-\d{4}-\d{4}-\d{4}$/.test(r)) return idNo("needs_case"); if (i.votes.has(`case:${r}`)) return idNo("case_voted");
    i.votes.add(`case:${r}`); return idOk({ votes: i.votes.size });
  }
  /** An idea a customer gave in a support case and nobody had yet: written by staff, never with a contact in it; it joins the board
   *  only through the same check as any other, and keeps the case number, never who asked. */
  ideaFromCase(staff: string, w: { ref: string; kind: IdKind; service: string; title: string; lang: string; country: string }, at: number): IdResult<{ id: string }> {
    const allowed = this.staff.has(staff); this.views.push({ by: staff, what: "case_idea", at, allowed }); if (!allowed) return idNo("staff_only");
    const r = w.ref.trim().toUpperCase(); if (!w.title.trim()) return idNo("empty"); if (idPrivate(w.title.replace(/LOCASE-[\d-]+/g, ""))) return idNo("private_words");
    if (!/^LOCASE-\d{4}-\d{4}-\d{4}$/.test(r)) return idNo("needs_case");
    const s = this.suggest(`case:${r}`, { kind: w.kind, service: w.service, title: w.title.slice(0, 120), text: "", lang: w.lang, country: w.country, public: true, anonymous: true }, at);
    if (!s.ok) return s; const id = (s.value as { id: string }).id; this.get(id)!.followers.clear(); return idOk({ id });
  }
  /** The support cases an idea was asked in, so each customer can be answered there. */
  askedIn(staff: string, id: string): string[] { return this.staff.has(staff) ? [...(this.get(id)?.votes ?? [])].filter((v) => v.startsWith("case:")).map((v) => v.slice(5)) : []; }
  /** The yearly question, 0 to scale_max: one answer a year for each person (the answer also counts as the month's one question). */
  recommend(person: string, score: number, at: number): IdResult {
    const R = IDR.small_questions.recommend_yearly, last = this.recs.get(person);
    if (!person) return idNo("signed_in_only");
    if (!Number.isInteger(score) || score < 0 || score > R.scale_max) return idNo("not_a_rating");
    if (last && at - last.at < R.every_days * ID_DAY) return idNo("too_many");
    this.recs.set(person, { score, at }); this.askAnswered(person, "answered", at); this.asked.get(person)!.recommendYear = new Date(at).getUTCFullYear();
    return idOk(undefined);
  }
  /** The recommend score over the last year: people at for_min or more less people at against_max or fewer, for every 100 who answered
   *  (rounded to the nearest whole number, halves away from zero). Nothing under min_group; every look logged. */
  recommendScore(staff: string, at: number): IdResult<{ n: number; score: number } | null> {
    const allowed = this.staff.has(staff); this.views.push({ by: staff, what: "recommend", at, allowed });
    if (!allowed) return idNo("staff_only");
    const R = IDR.small_questions.recommend_yearly, xs = [...this.recs.values()].filter((r) => r.at <= at && at - r.at < R.every_days * ID_DAY), n = xs.length;
    if (n < IDR.staff.min_group) return idOk(null);
    const d = xs.filter((r) => r.score >= R.for_min).length - xs.filter((r) => r.score <= R.against_max).length, abs = Math.floor((Math.abs(d) * 200 + n) / (2 * n));
    return idOk({ n, score: d < 0 ? -abs : abs });
  }
  tagged(staff: string, tag: string): IdResult<{ id: string; ref: string }[]> {
    if (!this.staff.has(staff)) return idNo("staff_only");
    return idOk([...this.tags].flatMap(([id, m]) => (m.has(tag) ? [{ id, ref: m.get(tag)! }] : [])));
  }
  /** Automation ideas-many-reports: a service with at least many_reports.count low ratings and suggestions in the last
   *  many_reports.window_minutes is a possible incident; staff are alerted at once (inform only). */
  manyReports(at: number): { service: string; count: number }[] {
    const M = IDR.staff.many_reports, since = at - M.window_minutes * 60000, low = IDR.rating.low as readonly number[];
    const by = new Map<string, number>();
    for (const r of this.ratings) if (r.at > since && r.at <= at && low.includes(r.stars)) by.set(r.service, (by.get(r.service) ?? 0) + 1);
    for (const i of this.ideas) if (i.createdAt > since && i.createdAt <= at) by.set(i.service, (by.get(i.service) ?? 0) + 1);
    return [...by].filter(([, n]) => n >= M.count).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([service, count]) => ({ service, count }));
  }
  private avg100(xs: IdRating[]): number | null { return xs.length < IDR.staff.min_group ? null : Math.floor((xs.reduce((s, r) => s + r.stars, 0) * 200 + xs.length) / (2 * xs.length)); }
  /** Automation ideas-rating-drop: this week's average against the drop_compare_days before it, for each service and each split
   *  value; a drop of drop_alert_points_bp (a point is 10000) or more is flagged; any group under min_group is left out. */
  ratingDrops(at: number): { service: string; split: string; key: string; before100: number; now100: number }[] {
    const week = at - 7 * ID_DAY, back = week - IDR.staff.drop_compare_days * ID_DAY, drop = IDR.rating.drop_alert_points_bp / 100;
    const out: { service: string; split: string; key: string; before100: number; now100: number }[] = [];
    const services = [...new Set(this.ratings.map((r) => r.service))].sort();
    for (const service of services) {
      const rs = this.ratings.filter((r) => r.service === service);
      const groups: [string, string, IdRating[]][] = [["all", "all", rs]];
      for (const split of IDR.rating.splits) { const keys = [...new Set(rs.map((r) => String((r.context as unknown as Record<string, string>)[split] ?? "")))].filter(Boolean).sort(); for (const k of keys) groups.push([split, k, rs.filter((r) => String((r.context as unknown as Record<string, string>)[split] ?? "") === k)]); }
      for (const [split, key, xs] of groups) {
        const b = this.avg100(xs.filter((r) => r.at > back && r.at <= week)), n = this.avg100(xs.filter((r) => r.at > week && r.at <= at));
        if (b !== null && n !== null && b - n >= drop) out.push({ service, split, key, before100: b, now100: n });
      }
    }
    return out;
  }
  /** Suggestions still without a staff reply after reply_target_hours (only the system's first note). */
  replyDue(at: number): string[] {
    return this.ideas.filter((i) => !i.mergedInto && i.status === "under_review" && i.notes.every((n) => n.by === "system") && at - i.createdAt >= IDR.staff.reply_target_hours * ID_HOUR).map((i) => i.id);
  }
  /** Automation ideas-owner-weekly: the week's new ideas, moves and ideas done, the top voted on the board and each service's
   *  average with its change; only for the owner and the feedback lead, every look logged; totals only, groups under 5 hidden;
   *  null when the week had nothing (never sent empty). */
  weeklySummary(staff: string, at: number): IdResult<{ newIdeas: number; moved: number; done: number; top: { id: string; votes: number }[]; services: { service: string; now100: number | null; change100: number | null }[] } | null> {
    const role = this.staff.get(staff), allowed = !!role && (IDR.staff.weekly.to as readonly string[]).includes(role);
    this.views.push({ by: staff, what: "weekly", at, allowed });
    if (!allowed) return idNo("staff_only");
    const week = at - 7 * ID_DAY, prev = week - 7 * ID_DAY;
    const newIdeas = this.ideas.filter((i) => i.createdAt > week && i.createdAt <= at).length;
    const moves = this.events.filter((e) => e.type === "SuggestionStatusChanged" && e.at > week && e.at <= at);
    const ratings = this.ratings.filter((r) => r.at > week && r.at <= at);
    if (!newIdeas && !moves.length && !ratings.length) return idOk(null);
    const services = [...new Set(ratings.map((r) => r.service))].sort().map((service) => {
      const now100 = this.avg100(ratings.filter((r) => r.service === service));
      const before = this.avg100(this.ratings.filter((r) => r.service === service && r.at > prev && r.at <= week));
      return { service, now100, change100: now100 !== null && before !== null ? now100 - before : null };
    });
    const top = this.board().slice(0, IDR.staff.weekly.top).filter((i) => i.votes.size >= IDR.staff.min_group).map((i) => ({ id: i.id, votes: i.votes.size }));
    return idOk({ newIdeas, moved: moves.length, done: moves.filter((e) => e.to === "done").length, top, services });
  }
  /** LynkAssist fills in the form from what the person said (I have an idea, Something is missing); the person checks and sends it. */
  draftFrom(said: string, service: string): { kind: IdKind; service: string; title: string; text: string; suggested: true } {
    const t = said.trim(), first = t.split(/(?<=[.!?。！？])\s+/u)[0] ?? t;
    const missing = /\b(missing|lack|need|can't|cannot|no way)\b/i.test(t);
    return { kind: missing ? "missing" : "idea", service, title: [...first].slice(0, 80).join(""), text: t, suggested: true };
  }
}
