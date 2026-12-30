/** LynkBlog's engine (owner 2026-12-17; rules in catalog/blog.v1.json, read through ts/src/blog.generated.ts). LynkOmni's own
 *  blog: staff write posts as blocks at staff.lynkomni.com/blog, each post moves draft, in_review, approved, scheduled and
 *  published, a writer never approves their own post, a post with a figure, a product claim or a sensitive kind also needs a
 *  claims reviewer who is neither the writer nor the editor, and a published post changes only by a dated correction a second
 *  editor approves. Prices, counts and product names are live blocks read from the registers at reading time (BlogFacts), so a
 *  post never goes stale. LynkAssist drafts (suggest) and answers readers only from the post (ask); LynkLetter sends a new post or
 *  the weekly digest only to subscribers who chose it (letterFor, digest) and never sends an empty digest. Feeds, the sitemap
 *  and IndexNow follow every publish. Reading figures are own totals with groups under 5 hidden. Times are whole milliseconds
 *  since 1970; nothing here is a decimal. */
import { BLOG, BLOG_COMPETITORS, BLOG_RETIRED } from "./blog.generated.js";

const BR = BLOG;
const BLIM = BR.limits;
export type BlRole = keyof typeof BR.roles;
export type BlState = (typeof BR.states)[number];
export type BlKind = (typeof BR.kinds)[number];
export type BlTopic = keyof typeof BR.topics;
export type BlCheck = keyof typeof BR.checks;
export type BlFact = (typeof BR.facts)[number];
export type BlDraft = (typeof BR.assist.drafts)[number];
export type BlLetter = (typeof BR.letter.choices)[number];
export interface BlRes { ok: boolean; why?: string; id?: string; problems?: BlProblem[] }
export interface BlProblem { check: BlCheck; level: "error" | "warning"; block: number | null; detail: string }

export type BlBlock =
  | { k: "heading"; level: 2 | 3; text: string }
  | { k: "paragraph"; text: string }
  | { k: "list"; items: string[] }
  | { k: "quote"; text: string }
  | { k: "callout"; tone: "info" | "tip" | "warning"; text: string }
  | { k: "image"; visual: string; alt: string }
  | { k: "product"; family: string }
  | { k: "fact"; fact: BlFact; family?: string; tier?: string }
  | { k: "code"; text: string }
  | { k: "divider" }
  | { k: "button"; text: string; href: string }
  | { k: "table"; rows: string[][] };

export interface BlStaff { id: string; name: string; role: BlRole }
export interface BlApproval { by: string; at: number; version: number }
export interface BlCorrection { at: number; by: string; approvedBy: string; note: string }
export interface BlPending { by: string; at: number; note: string; title: string; description: string; blocks: BlBlock[] }
export interface BlPost {
  key: string; slug: string; kind: BlKind; topic: BlTopic; title: string; description: string; blocks: BlBlock[]; writer: string;
  state: BlState; version: number; editor: BlApproval | null; claims: BlApproval | null; scheduledAt: number | null; publishedAt: number | null;
  reviewedAt: number | null; corrections: BlCorrection[]; pending: BlPending | null; featured: boolean; archivedTo: string | null;
  translations: Record<string, "machine" | "edited" | "kept_english">; assisted: { field: string; by: string; at: number }[];
  /** The words before each change, newest last (at most BL_VERSIONS); the team's own notes, never on the page; and when a draft was deleted. */
  versions: BlVersion[]; notes: BlNote[]; binned: number | null;
}
export interface BlVersion { version: number; by: string; at: number; title: string; description: string; blocks: BlBlock[] }
export interface BlNote { id: number; by: string; at: number; text: string; done: string | null }
/** The plan names' word names. */
export const BL_TIERS: Record<string, string> = { free: "lb_tier_free", plus: "lb_tier_plus", pro: "lb_tier_pro", max: "lb_tier_max" };
export const BL_VERSIONS = 30, BL_BIN_DAYS = 30;
export interface BlLog { at: number; by: string; what: string; post: string; ok: boolean }
export interface BlEvent { type: keyof typeof BR.events; payload: Record<string, string | number> }
/** Live facts from the registers: billing prices in whole cents, counts from tools/blueprint_numbers.py, product names, plain
 *  words and pages from the names and product registers, and whether an inside address exists in the address register. */
export interface BlogFacts {
  price(family: string, tier: string): number | null;
  count(fact: Exclude<BlFact, "price">): number | null;
  name(family: string): string | null;
  page(family: string): string | null;
  isAddress(path: string): boolean;
}
/** A LynkLetter subscriber: only a reference (the address stays in the vault), their choice, topics, language and consent. */
export interface BlSubscriber { ref: string; choice: BlLetter; topics: BlTopic[]; lang: string; consent: boolean }
export interface BlStats { reads: number; finished: number; yes: number; no: number }
/** A post saved for reading offline (the app's Saved posts): its words, every live fact as it was when saved, the version and
 *  the time; the app shows the saved date and refreshes it when the post was corrected or moved. */
export interface BlSaved { key: string; slug: string; title: string; description: string; blocks: BlBlock[]; facts: Record<number, number>; version: number; savedAt: number }

const WORD = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu;
export const blWords = (s: string): string[] => s.match(WORD) ?? [];
/** The marks a writer may use inside a text: **bold**, *italic* and [words](address). Anything else is shown as typed. */
export type BlMark = { m: "text" | "bold" | "italic"; text: string } | { m: "link"; text: string; href: string };
const MARKS = new RegExp("\\[([^\\]]+)\\]\\((/[^)\\s]*|https://[^)\\s]+)\\)|\\*\\*([^*]+)\\*\\*|\\*([^*\\s][^*]*)\\*", "g");
export function blMarks(s: string): BlMark[] {
  const out: BlMark[] = []; let at = 0;
  for (const m of s.matchAll(MARKS)) { if (m.index > at) out.push({ m: "text", text: s.slice(at, m.index) }); out.push(m[1] !== undefined ? { m: "link", text: m[1], href: m[2]! } : m[3] !== undefined ? { m: "bold", text: m[3] } : { m: "italic", text: m[4]! }); at = m.index + m[0].length; }
  if (at < s.length || !out.length) out.push({ m: "text", text: s.slice(at) });
  return out;
}
/** A text without its marks, for reading time, answers, feeds and a saved copy. */
export const blPlain = (s: string): string => blMarks(s).map((x) => x.text).join("");
/** A table typed as lines with | between the columns: every row as wide as the first, empty lines left out. */
export function blRows(s: string): string[][] { const r = s.split("\n").map((x) => x.trim()).filter(Boolean).map((x) => x.replace(/^\||\|$/g, "").split("|").map((c) => c.trim())), w = r[0]?.length ?? 0; return r.map((x) => Array.from({ length: w }, (_, i) => x[i] ?? "")); }
/** What changed between two versions: the texts that went and the texts that came, in their own order. */
export function blDiff(a: Pick<BlPost, "title" | "description" | "blocks">, b: Pick<BlPost, "title" | "description" | "blocks">): { gone: string[]; came: string[] } {
  const x = blTexts(a), y = blTexts(b), left = (p: string[], q: string[]): string[] => { const n = new Map<string, number>(); for (const s of q) n.set(s, (n.get(s) ?? 0) + 1); return p.filter((s) => { const c = n.get(s) ?? 0; if (c) n.set(s, c - 1); return !c && !!s.trim(); }); };
  return { gone: left(x, y), came: left(y, x) };
}
/** Every piece of written text in a post (the title and description too). */
export function blTexts(p: Pick<BlPost, "title" | "description" | "blocks">): string[] {
  const out = [p.title, p.description];
  for (const b of p.blocks) {
    if (b.k === "list") out.push(...b.items);
    else if (b.k === "image") out.push(b.alt);
    else if (b.k === "table") out.push(...b.rows.flat());
    else if ("text" in b) out.push(b.text);
  }
  return out;
}
/** The words of the body only (headings, paragraphs, lists, quotes, callouts), for reading time and length. */
export function blBodyWords(blocks: BlBlock[]): number {
  let n = 0;
  for (const b of blocks) if (b.k === "list") n += b.items.reduce((s, i) => s + blWords(i).length, 0); else if (b.k === "table") n += b.rows.flat().reduce((s, i) => s + blWords(blPlain(i)).length, 0); else if (b.k !== "code" && b.k !== "image" && b.k !== "button" && "text" in b) n += blWords(blPlain(b.text)).length;
  return n;
}
/** Minutes to read at the register's words a minute, rounded up, at least 1. */
export const blReadingMinutes = (blocks: BlBlock[]): number => Math.max(1, Math.ceil(blBodyWords(blocks) / BLIM.reading_wpm));
/** The address of a post from its title: lowercase plain letters and numbers joined by hyphens, cut at a whole word, at most
 *  slug_max characters (the address rules of catalog/addresses.v1.json). */
export function blSlug(title: string): string {
  const plain = title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim().split(/\s+/).filter(Boolean);
  let out = "";
  for (const w of plain) { const next = out ? `${out}-${w}` : w; if (next.length > BLIM.slug_max) break; out = next; }
  return out;
}
export const blSlugOk = (s: string): boolean => s.length > 0 && s.length <= BLIM.slug_max && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
/** The table of contents: every level-2 heading, with its anchor (the heading's slug). */
export function blToc(blocks: BlBlock[]): { text: string; anchor: string }[] {
  return blocks.flatMap((b) => (b.k === "heading" && b.level === 2 ? [{ text: b.text, anchor: blSlug(b.text) || "part" }] : []));
}
/** Does this post need the claims reviewer: a sensitive kind, a fact or product block, or a number in its words. */
export function blNeedsClaims(p: Pick<BlPost, "kind" | "blocks" | "title" | "description">): boolean {
  if ((BR.claims_kinds as readonly string[]).includes(p.kind)) return true;
  if (p.blocks.some((b) => b.k === "fact" || b.k === "product")) return true;
  return blTexts(p).some((t) => /\d/.test(t));
}

const wordRe = (word: string): RegExp => new RegExp(`(^|[^\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "iu");
const plainWord = (word: string): boolean => [...word].every((c) => c < "\u007f");
const HAS = new Map<string, RegExp>();   // a pattern is made once for each word: a post is checked against every name in the register
const has = (text: string, word: string): boolean => {
  if (plainWord(word) && !text.toLowerCase().includes(word.toLowerCase())) return false;     // most words are not there at all, and that is quick to see
  let r = HAS.get(word);
  if (!r) HAS.set(word, r = wordRe(word));
  return r.test(text);
};
/** A typed price or figure: a currency sign or code beside a number, or a percentage. Live facts are blocks, never typed. */
const TYPED = /([$€£¥₦₵]|\b(?:USD|EUR|GBP|RWF|KES|NGN|GHS|XAF|XOF|ZAR)\b)\s?\d|\d[\d.,]*\s?(%|[$€£¥₦₵]|\b(?:USD|EUR|GBP|RWF|KES|NGN|GHS|XAF|XOF|ZAR)\b)/u;
const LINK = /\[[^\]]+\]\((\/[^)\s]*)\)/g;
/** Shared with LynkLetter's checks (ts/src/letterlive.ts): a whole word or name in a text, and a typed price or figure. */
export const blHas = has;
export const blTyped = (t: string): boolean => TYPED.test(t);

/** Every check of the register on one post. Errors stop the post from going to review; warnings are shown and allowed. */
export function blChecks(p: BlPost, others: readonly BlPost[], facts: BlogFacts): BlProblem[] {
  const out: BlProblem[] = [];
  const add = (check: BlCheck, block: number | null, detail: string): void => { out.push({ check, level: BR.checks[check], block, detail }); };
  const tl = [...p.title].length, dl = [...p.description].length;
  if (tl < BLIM.title_min || tl > BLIM.title_max) add("title_length", null, String(tl));
  if (dl < BLIM.description_min || dl > BLIM.description_max) add("description_length", null, String(dl));
  if (!blSlugOk(p.slug)) add("slug_format", null, p.slug);
  if (others.some((o) => o.key !== p.key && o.slug === p.slug)) add("slug_unique", null, p.slug);
  if (!(p.topic in BR.topics)) add("no_topic", null, String(p.topic));
  if (blBodyWords(p.blocks) < BLIM.body_min_words) add("body_length", null, String(blBodyWords(p.blocks)));
  let level = 1;
  p.blocks.forEach((b, i) => {
    if (b.k === "heading") { if (b.level > level + 1) add("heading_order", i, `h${b.level}`); level = b.level; }
    if (b.k === "image") { const n = [...b.alt.trim()].length; if (n < BLIM.alt_min || n > BLIM.alt_max) add("alt_text", i, String(n)); }
    if (b.k === "product" && !facts.name(b.family)) add("unknown_product", i, b.family);
    if (b.k === "fact" && b.fact === "price" && (!b.family || !b.tier || facts.price(b.family, b.tier) === null)) add("unknown_product", i, `${b.family ?? ""}:${b.tier ?? ""}`);
    if (b.k === "button" && (!b.text.trim() || !b.href.startsWith("/"))) add("inside_links", i, b.href);
    if (b.k === "paragraph" && blWords(b.text).length > 120) add("long_paragraph", i, String(blWords(b.text).length));
  });
  const texts: [number | null, string][] = [[null, p.title], [null, p.description], ...p.blocks.flatMap((b, i): [number, string][] => b.k === "list" ? b.items.map((x) => [i, x] as [number, string]) : b.k === "image" ? [[i, b.alt]] : b.k === "table" ? b.rows.flat().map((x) => [i, x] as [number, string]) : b.k === "button" ? [[i, `[${b.text}](${b.href})`]] : b.k !== "code" && "text" in b ? [[i, b.text]] : [])];
  for (const [i, t] of texts) {
    for (const w of BR.banned) if (has(t, w)) add("banned_words", i, w);
    if (TYPED.test(t)) add("typed_figures", i, (t.match(TYPED) ?? [""])[0]);
    for (const c of BLOG_COMPETITORS) if (has(t, c)) add("competitor_names", i, c);
    for (const r of BLOG_RETIRED) if (has(t, r)) add("retired_names", i, r);
    for (const m of t.matchAll(LINK)) if (!facts.isAddress((m[1] ?? "").split(/[?#]/)[0]!)) add("inside_links", i, m[1] ?? "");
  }
  if (!p.blocks.some((b) => b.k === "product")) add("no_product", null, "");
  if (!p.blocks.some((b) => b.k === "heading")) add("no_heading", null, "");
  return out;
}
export const blErrors = (ps: BlProblem[]): BlProblem[] => ps.filter((x) => x.level === "error");

/** The post's words with live facts written in: a price from billing in whole cents (the page formats it), a count, a product
 *  with its name and page. Nothing here is ever typed by a writer. */
export function blFactValue(b: Extract<BlBlock, { k: "fact" }>, facts: BlogFacts): { kind: "price"; cents: number; family: string; tier: string } | { kind: "count"; n: number } | null {
  if (b.fact === "price") { const c = b.family && b.tier ? facts.price(b.family, b.tier) : null; return c === null ? null : { kind: "price", cents: c, family: b.family!, tier: b.tier! }; }
  const n = facts.count(b.fact); return n === null ? null : { kind: "count", n };
}

export class LiveBlog {
  posts: BlPost[] = [];
  log: BlLog[] = [];
  events: BlEvent[] = [];
  stats = new Map<string, BlStats>();
  /** Readers' helpful votes: one per reader per post (a device reference, never a person). */
  private votes = new Set<string>();
  /** Social drafts waiting for a person to post them on LynkOmni's own accounts. */
  social: { post: string; text: string; at: number }[] = [];
  indexed: { slug: string; at: number }[] = [];
  private n = 0;
  constructor(public staff: BlStaff[], public facts: BlogFacts) {}

  private who(id: string): BlStaff | undefined { return this.staff.find((s) => s.id === id); }
  private can(id: string, what: keyof (typeof BR.roles)["owner"]): boolean { const s = this.who(id); return !!s && BR.roles[s.role][what]; }
  private note(at: number, by: string, what: string, post: string, ok: boolean): void { this.log.push({ at, by, what, post, ok }); }
  private emit(type: keyof typeof BR.events, payload: Record<string, string | number>): void { this.events.push({ type, payload }); }
  private move(p: BlPost, to: BlState): boolean { if (!(BR.moves[p.state] as readonly string[]).includes(to)) return false; p.state = to; return true; }
  get(key: string): BlPost | undefined { return this.posts.find((p) => p.key === key); }
  bySlug(slug: string): BlPost | undefined { return this.posts.find((p) => p.slug === slug); }
  /** The address a slug opens: the post itself, or for an archived post the address it forwards to forever. */
  resolve(slug: string): { post: BlPost | null; redirect: string | null } {
    const p = this.bySlug(slug);
    if (!p) return { post: null, redirect: null };
    if (p.state === "archived") return { post: null, redirect: p.archivedTo ? `/blog/${p.archivedTo}` : "/blog" };
    return { post: p.state === "published" ? p : null, redirect: null };
  }

  create(by: string, at: number, o: { kind: BlKind; topic: BlTopic; title: string; description?: string; blocks?: BlBlock[] }): BlRes {
    if (!this.can(by, "writes")) return { ok: false, why: "role" };
    let slug = blSlug(o.title) || "post";
    const taken = (x: string): boolean => !!this.bySlug(x) || (BR.reserved_slugs as readonly string[]).includes(x);
    if (taken(slug)) { let i = 2; while (taken(`${slug}-${i}`)) i++; slug = `${slug}-${i}`; }
    const p: BlPost = { key: `b${++this.n}`, slug, kind: o.kind, topic: o.topic, title: o.title, description: o.description ?? "", blocks: o.blocks ?? [], writer: by, state: "draft", version: 1,
      editor: null, claims: null, scheduledAt: null, publishedAt: null, reviewedAt: null, corrections: [], pending: null, featured: false, archivedTo: null, translations: {}, assisted: [], versions: [], notes: [], binned: null };
    this.posts.push(p); this.note(at, by, "create", p.key, true);
    return { ok: true, id: p.key };
  }
  /** Edits a draft or a post sent back. A published post changes only through correct(). */
  edit(by: string, at: number, key: string, patch: Partial<Pick<BlPost, "title" | "description" | "blocks" | "topic" | "kind" | "slug">>): BlRes {
    const p = this.get(key); if (!p) return { ok: false, why: "post" };
    if (!this.can(by, "edits")) return { ok: false, why: "role" };
    if (p.state !== "draft" && p.state !== "changes_asked") return { ok: false, why: p.state === "published" ? "use_correction" : "locked" };
    if (patch.slug !== undefined && (!blSlugOk(patch.slug) || (BR.reserved_slugs as readonly string[]).includes(patch.slug) || this.posts.some((o) => o.key !== key && o.slug === patch.slug))) return { ok: false, why: "slug" };
    const was = { version: p.version, by, at, title: p.title, description: p.description, blocks: p.blocks }, d = JSON.stringify([was.title, was.description, was.blocks]);
    Object.assign(p, patch); if (d !== JSON.stringify([p.title, p.description, p.blocks])) this.keep(p, was);
    p.version++; p.editor = null; p.claims = null;
    this.note(at, by, "edit", key, true);
    return { ok: true };
  }
  private keep(p: BlPost, v: BlVersion): void { p.versions.push(JSON.parse(JSON.stringify(v)) as BlVersion); if (p.versions.length > BL_VERSIONS) p.versions.shift(); }
  /** A new draft with the same words; approvals, notes and versions stay behind. */
  copy(by: string, at: number, key: string): BlRes { const p = this.get(key); return p ? this.create(by, at, { kind: p.kind, topic: p.topic, title: p.title, description: p.description, blocks: JSON.parse(JSON.stringify(p.blocks)) as BlBlock[] }) : { ok: false, why: "post" }; }
  /** Deletes a draft that was never published, or brings it back; after BL_BIN_DAYS tick() removes it for good. A published post is archived, never deleted. */
  bin(by: string, at: number, key: string, back = false): BlRes {
    const p = this.get(key); if (!p) return { ok: false, why: "post" };
    if (!this.can(by, "edits") || (this.who(by)?.role === "writer" && p.writer !== by)) return { ok: false, why: "role" };
    if (p.state !== "draft" && p.state !== "changes_asked") return { ok: false, why: "state" };
    p.binned = back ? null : at; this.note(at, by, back ? "restore" : "delete", key, true);
    return { ok: true };
  }
  /** A note of the team on a post, and settling it; never shown to a reader and never part of the post. */
  addNote(by: string, at: number, key: string, text: string): BlRes { const p = this.get(key), s = this.who(by); if (!p) return { ok: false, why: "post" }; if (!s || !(BR.roles[s.role].writes || BR.roles[s.role].approves || BR.roles[s.role].claims || BR.roles[s.role].publishes)) return { ok: false, why: "role" }; if (!text.trim()) return { ok: false, why: "reason" }; p.notes.push({ id: (p.notes.at(-1)?.id ?? 0) + 1, by, at, text: text.trim().slice(0, 500), done: null }); this.note(at, by, "team_note", key, true); return { ok: true }; }
  settleNote(by: string, at: number, key: string, id: number): BlRes { const n = this.get(key)?.notes.find((x) => x.id === id); if (!n || !this.who(by)) return { ok: false, why: "post" }; n.done = by; this.note(at, by, "team_note_settled", key, true); return { ok: true }; }
  /** The desk's own list: by words in the title, description or address and by state; planned posts first by their day, then the newest work. Deleted drafts apart. */
  list(q = "", state: BlState | "" = "", binned = false): BlPost[] {
    const ws = blWords(q.toLowerCase()), when = (p: BlPost): number => p.state === "scheduled" ? -(p.scheduledAt ?? 0) : p.publishedAt ?? this.log.filter((l) => l.post === p.key).at(-1)?.at ?? 0;
    return this.posts.filter((p) => (p.binned !== null) === binned && (!state || p.state === state) && ws.every((w) => `${p.title} ${p.description} ${p.slug}`.toLowerCase().includes(w)))
      .sort((a, b) => Number(b.state === "scheduled") - Number(a.state === "scheduled") || when(b) - when(a));
  }
  checks(key: string): BlProblem[] { const p = this.get(key); return p ? blChecks(p, this.posts, this.facts) : []; }
  /** Sends a post for review: every check must pass first. */
  submit(by: string, at: number, key: string): BlRes {
    const p = this.get(key); if (!p) return { ok: false, why: "post" };
    if (!this.can(by, "edits")) return { ok: false, why: "role" };
    const problems = blErrors(this.checks(key));
    if (problems.length) { this.note(at, by, "submit", key, false); return { ok: false, why: "checks", problems }; }
    if (!this.move(p, "in_review")) return { ok: false, why: "state" };
    this.note(at, by, "submit", key, true); this.emit("BlogPostSubmitted", { post: key, by });
    return { ok: true };
  }
  /** The editor approves or sends back; never the writer. The claims reviewer approves separately when the post needs it,
   *  never the writer and never the editor who approved. The post is approved once every part it needs is in. */
  review(by: string, at: number, key: string, part: "editor" | "claims", yes: boolean, why = ""): BlRes {
    const p = this.get(key); if (!p) return { ok: false, why: "post" };
    if (p.state !== "in_review") return { ok: false, why: "state" };
    if (by === p.writer) return { ok: false, why: "own_post" };
    if (part === "editor" ? !this.can(by, "approves") : !this.can(by, "claims")) return { ok: false, why: "role" };
    if (part === "claims" && !blNeedsClaims(p)) return { ok: false, why: "no_claims" };
    if (part === "claims" && p.editor?.by === by) return { ok: false, why: "same_person" };
    if (part === "editor" && p.claims?.by === by) return { ok: false, why: "same_person" };
    if (!yes) {
      if (!why.trim()) return { ok: false, why: "reason" };
      p.editor = null; p.claims = null; this.move(p, "changes_asked");
      this.note(at, by, `changes:${why}`, key, true); this.emit("BlogPostChangesAsked", { post: key, by });
      return { ok: true };
    }
    p[part] = { by, at, version: p.version };
    this.note(at, by, `approve:${part}`, key, true); this.emit("BlogPostApproved", { post: key, by, part });
    if (p.editor && (!blNeedsClaims(p) || p.claims)) { this.move(p, "approved"); p.reviewedAt = at; }
    return { ok: true };
  }
  schedule(by: string, at: number, key: string, when: number): BlRes {
    const p = this.get(key); if (!p) return { ok: false, why: "post" };
    if (!this.can(by, "publishes")) return { ok: false, why: "role" };
    if (when <= at || when > at + BLIM.schedule_max_days * 86_400_000) return { ok: false, why: "time" };
    if (p.state !== "approved" || !this.move(p, "scheduled")) return { ok: false, why: "state" };
    p.scheduledAt = when; this.note(at, by, "schedule", key, true); this.emit("BlogPostScheduled", { post: key, by, at: when });
    return { ok: true };
  }
  unschedule(by: string, at: number, key: string): BlRes {
    const p = this.get(key); if (!p) return { ok: false, why: "post" };
    if (!this.can(by, "publishes")) return { ok: false, why: "role" };
    if (p.state !== "scheduled" || !this.move(p, "approved")) return { ok: false, why: "state" };
    p.scheduledAt = null; this.note(at, by, "unschedule", key, true);
    return { ok: true };
  }
  publish(by: string, at: number, key: string): BlRes {
    const p = this.get(key); if (!p) return { ok: false, why: "post" };
    if (by !== "flow" && !this.can(by, "publishes")) return { ok: false, why: "role" };
    if (!p.editor || (blNeedsClaims(p) && !p.claims)) return { ok: false, why: "approvals" };
    if (p.state !== "approved" && p.state !== "scheduled") return { ok: false, why: "state" };
    this.move(p, "published"); p.publishedAt = at; p.scheduledAt = null; p.reviewedAt = at;
    this.note(at, by, "publish", key, true); this.emit("BlogPostPublished", { post: key, at });
    this.indexed.push({ slug: p.slug, at });
    this.socialDraft(p, at);
    return { ok: true };
  }
  /** Automation blog-publish-scheduled: every approved post whose time has come goes out by itself. */
  tick(at: number): string[] {
    this.posts = this.posts.filter((p) => p.binned === null || p.binned > at - BL_BIN_DAYS * 86_400_000);
    const due = this.posts.filter((p) => p.state === "scheduled" && p.scheduledAt !== null && p.scheduledAt <= at);
    return due.filter((p) => this.publish("flow", at, p.key).ok).map((p) => p.key);
  }
  /** A correction to a published post: written by anyone who edits, with a note, and live only when a second editor approves it. */
  correct(by: string, at: number, key: string, note: string, patch: Partial<Pick<BlPost, "title" | "description" | "blocks">>): BlRes {
    const p = this.get(key); if (!p) return { ok: false, why: "post" };
    if (p.state !== "published") return { ok: false, why: "state" };
    if (!this.can(by, "edits")) return { ok: false, why: "role" };
    if (!note.trim()) return { ok: false, why: "note" };
    const next = { ...p, ...patch };
    const problems = blErrors(blChecks(next, this.posts, this.facts));
    if (problems.length) return { ok: false, why: "checks", problems };
    p.pending = { by, at, note: note.trim(), title: next.title, description: next.description, blocks: next.blocks };
    this.note(at, by, "correct", key, true);
    return { ok: true };
  }
  approveCorrection(by: string, at: number, key: string): BlRes {
    const p = this.get(key); if (!p?.pending) return { ok: false, why: "nothing" };
    if (!this.can(by, "approves")) return { ok: false, why: "role" };
    if (by === p.pending.by) return { ok: false, why: "same_person" };
    const c = p.pending; this.keep(p, { version: p.version, by, at, title: p.title, description: p.description, blocks: p.blocks }); p.title = c.title; p.description = c.description; p.blocks = c.blocks; p.version++; p.pending = null; p.reviewedAt = at;
    p.corrections.push({ at, by: c.by, approvedBy: by, note: c.note });
    this.note(at, by, "correction_approved", key, true); this.emit("BlogPostCorrected", { post: key, by, at });
    this.indexed.push({ slug: p.slug, at });
    return { ok: true };
  }
  /** Archives a published post; its address forwards forever to another published post or the blog home, never reused. */
  archive(by: string, at: number, key: string, to: string | null): BlRes {
    const p = this.get(key); if (!p) return { ok: false, why: "post" };
    if (!this.can(by, "publishes")) return { ok: false, why: "role" };
    if (to !== null && (to === p.slug || this.bySlug(to)?.state !== "published")) return { ok: false, why: "to" };
    if (!this.move(p, "archived")) return { ok: false, why: "state" };
    p.archivedTo = to; p.featured = false; this.note(at, by, "archive", key, true); this.emit("BlogPostArchived", { post: key, by, to: to ?? "" });
    return { ok: true };
  }
  /** One featured post at a time, and only a published one. */
  feature(by: string, at: number, key: string): BlRes {
    const p = this.get(key); if (!p || p.state !== "published") return { ok: false, why: "state" };
    if (!this.can(by, "publishes")) return { ok: false, why: "role" };
    for (const o of this.posts) o.featured = false;
    p.featured = true; this.note(at, by, "feature", key, true);
    return { ok: true };
  }

  published(): BlPost[] { return this.posts.filter((p) => p.state === "published").sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0)); }
  inTopic(topic: BlTopic): BlPost[] { return this.published().filter((p) => p.topic === topic); }
  products(p: BlPost): string[] { return [...new Set(p.blocks.flatMap((b) => (b.k === "product" ? [b.family] : b.k === "fact" && b.family ? [b.family] : [])))]; }
  /** Related posts: shared topic and products, newest first, the register's number. */
  related(key: string): BlPost[] {
    const p = this.get(key); if (!p) return [];
    const mine = new Set(this.products(p));
    return this.published().filter((o) => o.key !== key).map((o) => ({ o, s: (o.topic === p.topic ? 2 : 0) + this.products(o).filter((f) => mine.has(f)).length }))
      .filter((x) => x.s > 0).sort((a, b) => b.s - a.s || (b.o.publishedAt ?? 0) - (a.o.publishedAt ?? 0)).slice(0, BLIM.related).map((x) => x.o);
  }
  /** Search in titles, descriptions and words of published posts: every word asked must be found. */
  search(q: string): BlPost[] {
    const ws = blWords(q.toLowerCase());
    if (!ws.length) return [];
    return this.published().filter((p) => { const all = blTexts(p).map(blPlain).join(" ").toLowerCase(); return ws.every((w) => all.includes(w)); });
  }

  // ---- LynkAssist: drafts a person accepts, and answers only from the post -------------------------------------------------
  /** A labelled draft for one part of the post, worked out from the post itself (never invented facts). */
  suggest(key: string, what: BlDraft): string[] {
    const p = this.get(key); if (!p) return [];
    const paras = p.blocks.filter((b): b is Extract<BlBlock, { k: "paragraph" }> => b.k === "paragraph").map((b) => blPlain(b.text));
    const sentences = paras.join(" ").split(/(?<=[.!?])\s+/).filter(Boolean);
    const cut = (s: string, max: number): string => { if ([...s].length <= max) return s; const w = s.slice(0, max - 1).replace(/\s+\S*$/, ""); return `${w}…`; };
    const heads = p.blocks.filter((b): b is Extract<BlBlock, { k: "heading" }> => b.k === "heading").map((b) => b.text);
    switch (what) {
      case "description": return [cut(sentences.slice(0, 2).join(" ") || p.title, BLIM.description_max)];
      case "summary": return sentences.slice(0, 3);
      case "titles": { const h = heads[0] ?? p.title; return [cut(p.title, BLIM.title_max), cut(h === p.title ? `${p.title}: ${heads[1] ?? ""}`.replace(/: $/, "") : h, BLIM.title_max), cut(sentences[0]?.replace(/[.!?]$/, "") ?? p.title, BLIM.title_max)].filter((x, i, a) => x && a.indexOf(x) === i).slice(0, BLIM.assist_titles); }
      case "outline": return heads.length ? heads : ["intro", "how", "steps", "next"];
      case "alt": return p.blocks.flatMap((b) => (b.k === "image" && [...b.alt].length < BLIM.alt_min ? [cut(`${p.title}: ${heads[0] ?? ""}`.replace(/: $/, ""), BLIM.alt_max)] : []));
      case "social": return [cut(`${p.title} https://lynkomni.com/blog/${p.slug}`, BLIM.social_max)];
      case "digest_intro": return [cut(this.published().slice(0, 3).map((x) => x.title).join(" · "), BLIM.description_max)];
      case "translation": return [];
    }
    return [];
  }
  /** Writes an accepted suggestion with the person's name (Suggested by LynkAssist, accepted by them). */
  accept(by: string, at: number, key: string, field: "title" | "description", text: string): BlRes {
    const r = this.edit(by, at, key, { [field]: text });
    if (r.ok) this.get(key)!.assisted.push({ field, by, at });
    return r;
  }
  /** Ask about this post: the paragraph that shares the most words with the question, when it shares at least ask_min_overlap;
   *  otherwise null (the post does not cover it, and the page offers the help centre). */
  ask(key: string, question: string): string | null {
    const p = this.get(key); if (!p || p.state !== "published") return null;
    const STOP = new Set(["the", "a", "an", "is", "are", "do", "does", "how", "what", "can", "i", "it", "of", "to", "in", "on", "for", "and", "or", "my", "with", "this", "that", "be", "you", "your"]);
    const q = new Set(blWords(question.toLowerCase()).filter((w) => !STOP.has(w)));
    let best: { text: string; n: number } | null = null;
    for (const b of p.blocks) {
      const texts = b.k === "list" ? [b.items.join(" ")] : b.k === "paragraph" || b.k === "callout" || b.k === "quote" ? [b.text] : [];
      for (const t of texts) { const n = new Set(blWords(t.toLowerCase()).filter((w) => q.has(w))).size; if (n > (best?.n ?? 0)) best = { text: t, n }; }
    }
    return best && best.n >= BLIM.ask_min_overlap ? blPlain(best.text) : null;
  }
  private socialDraft(p: BlPost, at: number): void { const t = this.suggest(p.key, "social")[0]; if (t) this.social.push({ post: p.key, text: t, at }); }

  // ---- translation through services/translation.run (the engine is handed in) ---------------------------------------------
  /** Automation blog-translate: every language passes the engine's checks or keeps English and says so. A staff correction to a
   *  translation marks it edited. */
  translate(key: string, langs: readonly string[], ok: (lang: string) => boolean): void {
    const p = this.get(key); if (!p) return;
    for (const l of langs) { if (l === BR.translation.source) continue; const s = ok(l) ? "machine" : "kept_english"; p.translations[l] = s; this.emit("BlogPostTranslated", { post: key, lang: l, state: s }); }
  }
  /** Words a person corrected: language, then the English text, then the text to show. */
  words = new Map<string, Map<string, string>>();
  say(lang: string, text: string): string | null { return this.words.get(lang)?.get(text) ?? null; }
  /** Older and newer than this post, for reading on. */
  beside(key: string): { newer: BlPost | null; older: BlPost | null } { const l = this.published(), i = l.findIndex((p) => p.key === key); return i < 0 ? { newer: null, older: null } : { newer: l[i - 1] ?? null, older: l[i + 1] ?? null }; }
  editTranslation(by: string, at: number, key: string, lang: string, fix?: { text: string; to: string }): BlRes {
    const p = this.get(key); if (!p) return { ok: false, why: "post" };
    if (!this.can(by, "edits")) return { ok: false, why: "role" };
    if (fix) { if (!fix.to.trim() || !blTexts(p).includes(fix.text)) return { ok: false, why: "reason" }; const m = this.words.get(lang) ?? new Map<string, string>(); m.set(fix.text, fix.to.trim()); this.words.set(lang, m); }
    p.translations[lang] = "edited"; this.note(at, by, `translation:${lang}`, key, true);
    return { ok: true };
  }

  // ---- LynkLetter ----------------------------------------------------------------------------------------------------------
  /** Who gets a new post at once: only subscribers who agreed and chose every new post, and its topic when they chose topics. */
  letterFor(key: string, subs: readonly BlSubscriber[]): string[] {
    const p = this.get(key); if (!p || p.state !== "published") return [];
    return subs.filter((s) => s.consent && s.choice === "every_post" && (!s.topics.length || s.topics.includes(p.topic))).map((s) => s.ref);
  }
  /** The weekly digest: posts published in the last digest_days, for subscribers who chose weekly (their topics only). Nobody
   *  gets an empty digest; null when nothing is new. */
  digest(at: number, subs: readonly BlSubscriber[]): { posts: string[]; to: { ref: string; posts: string[] }[] } | null {
    const since = at - BLIM.digest_days * 86_400_000;
    const fresh = this.published().filter((p) => (p.publishedAt ?? 0) > since && (p.publishedAt ?? 0) <= at);
    if (!fresh.length) return null;
    const to = subs.filter((s) => s.consent && s.choice === "weekly").map((s) => ({ ref: s.ref, posts: fresh.filter((p) => !s.topics.length || s.topics.includes(p.topic)).map((p) => p.key) })).filter((x) => x.posts.length);
    if (!to.length) return null;
    this.emit("BlogDigestReady", { week: new Date(at).toISOString().slice(0, 10), posts: fresh.length });
    return { posts: fresh.map((p) => p.key), to };
  }

  // ---- automations that only inform ------------------------------------------------------------------------------------------
  /** blog-stale-review: published posts not reviewed for stale_days go back to their editor (the post stays live). */
  staleReview(at: number): string[] {
    const due = this.published().filter((p) => at - (p.reviewedAt ?? p.publishedAt ?? at) >= BLIM.stale_days * 86_400_000).map((p) => p.key);
    for (const k of due) this.emit("BlogReviewDue", { post: k });
    return due;
  }
  /** blog-links-check and blog-facts-watch: a published post whose inside link, product or fact no longer exists is flagged. */
  watch(): { post: string; check: BlCheck }[] {
    const out: { post: string; check: BlCheck }[] = [];
    for (const p of this.published()) for (const x of blErrors(blChecks(p, this.posts, this.facts))) if (x.check === "inside_links" || x.check === "unknown_product" || x.check === "retired_names") out.push({ post: p.key, check: x.check });
    for (const x of out) this.emit("BlogCheckFlagged", { post: x.post, check: x.check });
    return out;
  }

  // ---- reading figures ---------------------------------------------------------------------------------------------------------
  read(key: string, finished: boolean): void { const s = this.stats.get(key) ?? { reads: 0, finished: 0, yes: 0, no: 0 }; s.reads++; if (finished) s.finished++; this.stats.set(key, s); }
  /** Was this helpful?: one vote per reader (a device reference) per post. */
  helpful(key: string, reader: string, yes: boolean): boolean {
    const id = `${key}|${reader}`; if (this.votes.has(id)) return false;
    this.votes.add(id); const s = this.stats.get(key) ?? { reads: 0, finished: 0, yes: 0, no: 0 }; if (yes) s.yes++; else s.no++; this.stats.set(key, s);
    return true;
  }
  /** Reading figures for staff: each figure below min_group is hidden (null), never shown as a small number. */
  figures(key: string): { reads: number | null; finished: number | null; yes: number | null; no: number | null } {
    const s = this.stats.get(key) ?? { reads: 0, finished: 0, yes: 0, no: 0 };
    const h = (n: number): number | null => (n < BLIM.min_group ? null : n);
    return { reads: h(s.reads), finished: h(s.finished), yes: h(s.yes), no: h(s.no) };
  }

  // ---- reading offline (the saving engine; the app's Saved posts screen is built in section 7) ------------------------------
  /** Saves a published post for reading offline: its words and each fact block's value at saving time (whole cents or counts). */
  savePack(key: string, at: number): BlSaved | null {
    const p = this.get(key); if (!p || p.state !== "published") return null;
    const facts: Record<number, number> = {};
    p.blocks.forEach((b, i) => { if (b.k === "fact") { const v = blFactValue(b, this.facts); if (v) facts[i] = v.kind === "price" ? v.cents : v.n; } });
    return { key, slug: p.slug, title: p.title, description: p.description, blocks: JSON.parse(JSON.stringify(p.blocks)) as BlBlock[], facts, version: p.version, savedAt: at };
  }
  /** What a saved copy needs when the app is online again: nothing, a fresh copy (corrected), or the address it moved to. */
  packState(saved: BlSaved): { state: "current" } | { state: "refresh" } | { state: "moved"; to: string } | { state: "gone" } {
    const p = this.get(saved.key); if (!p) return { state: "gone" };
    if (p.state === "archived") return { state: "moved", to: p.archivedTo ? `/blog/${p.archivedTo}` : "/blog" };
    return p.version > saved.version ? { state: "refresh" } : { state: "current" };
  }

  // ---- search engines and feeds --------------------------------------------------------------------------------------------
  sitemap(origin: string): { loc: string; lastmod: string }[] {
    const last = (p: BlPost): number => Math.max(p.publishedAt ?? 0, ...p.corrections.map((c) => c.at));
    const posts = this.published();
    return [{ loc: `${origin}/blog`, lastmod: new Date(Math.max(0, ...posts.map(last))).toISOString().slice(0, 10) },
      ...posts.map((p) => ({ loc: `${origin}/blog/${p.slug}`, lastmod: new Date(last(p)).toISOString().slice(0, 10) }))];
  }
  /** BlogPosting structured data from the post itself (the writer by display name, LynkOmni as publisher). */
  data(key: string, origin: string, author: string): Record<string, unknown> | null {
    const p = this.get(key); if (!p || p.state !== "published") return null;
    const mod = Math.max(p.publishedAt ?? 0, ...p.corrections.map((c) => c.at));
    return { "@context": "https://schema.org", "@type": BR.seo.type, headline: p.title, description: p.description, datePublished: new Date(p.publishedAt ?? 0).toISOString(), dateModified: new Date(mod).toISOString(),
      mainEntityOfPage: `${origin}/blog/${p.slug}`, author: { "@type": "Person", name: author }, publisher: { "@type": "Organization", name: "LynkOmni", parentOrganization: { "@type": "Organization", name: "CruxOmni Group" } },
      wordCount: blBodyWords(p.blocks), articleSection: String(p.topic) };
  }
  /** The feeds of the register (RSS, Atom, JSON Feed) with the newest feed_items posts; text only, no tracking. */
  feeds(origin: string, at: number): { rss: string; atom: string; json: string } {
    const x = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const posts = this.published().slice(0, BLIM.feed_items);
    const url = (p: BlPost): string => `${origin}/blog/${p.slug}`;
    const rss = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>LynkBlog</title><link>${origin}/blog</link><description>LynkOmni</description><lastBuildDate>${new Date(at).toUTCString()}</lastBuildDate>${posts.map((p) => `<item><title>${x(p.title)}</title><link>${url(p)}</link><guid isPermaLink="true">${url(p)}</guid><pubDate>${new Date(p.publishedAt ?? 0).toUTCString()}</pubDate><description>${x(p.description)}</description></item>`).join("")}</channel></rss>\n`;
    /** An empty Atom element with its attributes (escaped), written the same way for every element. */
    const tag = (name: string, attrs: Record<string, string>): string => `<${name}${Object.entries(attrs).map(([k, v]) => ` ${k}="${x(v)}"`).join("")}/>`;
    const atom = `<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="${BR.seo.atom_ns}"><title>LynkBlog</title><id>${origin}/blog</id>${tag("link", { href: `${origin}/blog` })}${tag("link", { rel: "self", href: `${origin}${BR.seo.feeds.atom}` })}<updated>${new Date(at).toISOString()}</updated>${posts.map((p) => `<entry><title>${x(p.title)}</title><id>${url(p)}</id>${tag("link", { href: url(p) })}<updated>${new Date(Math.max(p.publishedAt ?? 0, ...p.corrections.map((c) => c.at))).toISOString()}</updated><summary>${x(p.description)}</summary></entry>`).join("")}</feed>\n`;
    const json = JSON.stringify({ version: BR.seo.json_feed_version, title: "LynkBlog", home_page_url: `${origin}/blog`, feed_url: `${origin}${BR.seo.feeds.json}`, items: posts.map((p) => ({ id: url(p), url: url(p), title: p.title, summary: p.description, date_published: new Date(p.publishedAt ?? 0).toISOString() })) });
    return { rss, atom, json };
  }
}
