/** LynkGrow's brand kits, landing pages, forms with consent and account-based programmes (enterprise step 8, Johnny's GRW-01;
 *  requirement CNT-001; rules in catalog/growth.v1.json, read through ts/src/growth.generated.ts, on the rights of
 *  catalog/enterprise.v1.json). Every kit, page, form and programme is kept as versions: a version is made as a draft, sent for review
 *  and approved by someone other than the person who made it; an approved version never changes and an older approved version can be
 *  put back. A page uses only an approved kit and an approved form, never a banned claim, and links to its privacy notice when it holds a
 *  form. A form never pre-ticks consent and never requires it; each consent keeps the exact wording's fingerprint, the form and page
 *  versions and the time, and email consent counts only once confirmed. A programme reads signals, scores accounts and, on launch,
 *  hands each tier's contacts to LynkGrow's campaigns as a segment; it never contacts anyone itself.
 *  Works on its own; joined, LynkGrow's audience (gwGrowDoor, gwGrowSignals, gwSegmentDoor) and LynkCRM's deals (gwDealsDoor) are doors
 *  handed in, never imported as running code. */
import { GROWTH } from "./growth.generated.js";
import { ENTERPRISE } from "./enterprise.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import type { LiveGrow } from "./growlive.js";
import type { LiveDeals } from "./deallive.js";

const GW = GROWTH;
export type GwState = (typeof GW.states)[number];
export type GwKind = "kit" | "page" | "form";
export type GwBlockKind = (typeof GW.pages.blocks)[number];
export type GwField = (typeof GW.forms.fields)[number];
export type GwConsentChannel = (typeof GW.forms.consent_channels)[number];
export type GwRole = (typeof GW.abm.roles)[number];
export type GwStage = (typeof GW.abm.stages)[number];
export type GwSignalKind = keyof typeof GW.abm.weights;
export type GwPState = (typeof GW.abm.programme_states)[number];
export type GwLogKind = (typeof GW.log)[number];
export interface GwRes { ok: boolean; why?: string; id?: string; value?: number }
export interface GwPerson { id: string; name: string; role: string; business: string }
export interface GwKit { colours: Record<string, string>; heading: string; body: string; logo: string; avoid: string[] }
export interface GwBlock { kind: GwBlockKind; text?: string; image?: string; form?: string; link?: string }
export interface GwPage { slug: string; lang: string; kit: string; privacy: string; blocks: GwBlock[] }
export interface GwForm { fields: { name: GwField; required: boolean }[]; consents: { channel: GwConsentChannel; text: string }[]; thanks: string }
export type GwBody = GwKit | GwPage | GwForm;
export interface GwVersion<T> { n: number; body: T; state: GwState; maker: string; /** Everyone who changed this version: none of them approves it. */ makers: string[]; approver: string | null; at: number; print: string; why: string; views: number }
export interface GwThing<T> { id: string; kind: GwKind; name: string; versions: GwVersion<T>[]; live: number | null }
export interface GwConsent { channel: GwConsentChannel; state: "given" | "pending" | "withdrawn"; wording: string; form: string; formVersion: number; page: string; pageVersion: number; at: number; confirmed: number | null; /** When it was withdrawn. */ ended?: number }
export interface GwSubmission { id: string; form: string; formVersion: number; page: string; pageVersion: number; at: number; values: Record<string, string>; email: string; consents: GwConsent[]; merged: number; /** Deleted at the person's own request: only that an answer was given stays. */ erased?: boolean }
export interface GwAccount { domain: string; name: string; tier: number; industry: string; country: string; owner: string; opportunity: string | null }
export interface GwSignal { email: string; kind: GwSignalKind; at: number; source: "lynkgrow" | "page" | "form" | "person" }
export interface GwProgramme { id: string; name: string; maker: string; state: GwPState; approver: string | null; accounts: string[]; plays: number[]; segments: Record<string, string>; launched: number | null; closed: number | null; why: string }
export interface GwLog { at: number; kind: GwLogKind; who: string; ref: string; why: string }
export interface GwAccountView { domain: string; name: string; tier: number; owner: string; score: number; roles: GwRole[]; contacts: number; engaged: number; stage: GwStage; last: number | null }

/** LynkGrow's audience: a form's person joins with only the consents given now; a confirmed email consent follows later. */
export interface GwAudience { needs: readonly GwField[]; take(row: { email: string; phone: string; name: string; country: string; language: string }, consents: readonly string[], source: string): string; confirm(email: string, channel: string): void; /** The person took a consent back. */ withdraw?(email: string, channel: string): void; /** They said no elsewhere, for example from a message. */ refused?(email: string, channel: string): boolean }
/** Signals from LynkGrow's journeys (opens, clicks, replies, forms) for the account scores. */
export type GwSignals = () => readonly GwSignal[];
/** Makes a static segment in LynkGrow from a list of emails, for a tier's play. */
export interface GwSegments { make(name: string, emails: readonly string[], who: string): GwRes }
/** LynkCRM's deals: an opportunity is marked only with a deal that exists there. */
export interface GwDeals { exists(ref: string): boolean }

export const gwGrowDoor = (grow: LiveGrow): GwAudience => ({
  /** LynkCRM's leads need the person's country, so a joined form must ask for it. */
  needs: grow.leads ? ["country"] : [],
  take: (row, consents, source) => { const key = grow.takeForm(row, consents); grow.event(key, "form_sent", source); return key; },
  confirm: (email, channel) => { const k = grow.keyFor(email); if (k) grow.takeForm({ email, phone: "", name: "", country: "", language: "" }, [channel]); },
  withdraw: (email, channel) => { const k = grow.keyFor(email); if (k) grow.unsubscribe(k, channel === "sms" ? "text" : channel === "push" ? "in_app" : "email"); },
  refused: (email, channel) => grow.refused(email, channel),
});
export const gwGrowSignals = (grow: LiveGrow): GwSignals => () => {
  const out: GwSignal[] = [];
  for (const c of grow.contacts.values()) for (const e of c.events) if (e.kind in GW.abm.weights && e.kind !== "form_sent") out.push({ email: c.email.toLowerCase(), kind: e.kind as GwSignalKind, at: e.at, source: "lynkgrow" });
  return out;
};
export const gwSegmentDoor = (grow: LiveGrow): GwSegments => ({
  make: (name, emails, who) => {
    const keys = emails.map((e) => grow.keyFor(e)).filter((k): k is string => !!k);
    const r = grow.addSegment(name, "static", { keys }, who);
    return r.ok ? { ok: true, id: r.id, value: keys.length } : { ok: false, why: r.why };
  },
});
export const gwDealsDoor = (deals: LiveDeals): GwDeals => ({ exists: (ref) => !!deals.byId(ref) });

const GW_DAY = 1440;
const gwPrint = (x: unknown): string => shaHex(sha256(shaUtf8(JSON.stringify(x))));
const gwRight = (role: string, right: string): boolean => ((ENTERPRISE.roles.base as unknown as Record<string, Record<string, readonly string[]>>)[role]?.grow ?? []).includes(right);
const gwLum = (hex: string): number => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
/** Contrast between two colours times 100, rounded down (4.5 to 1 is 450). */
export function gwContrast(a: string, b: string): number {
  const x = gwLum(a), y = gwLum(b);
  return Math.floor(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100 + 1e-9);
}
const GW_HEX = /^#[0-9a-f]{6}$/;
const GW_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const GW_DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const GW_EMAIL = /^[^\s@]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
const GW_PHONE = /^\+?[0-9]{7,15}$/;
const gwDomainOf = (email: string): string => email.toLowerCase().split("@")[1] ?? "";

export class LiveGrowth {
  kits: GwThing<GwKit>[] = []; pages: GwThing<GwPage>[] = []; forms: GwThing<GwForm>[] = [];
  subs: GwSubmission[] = []; bots = 0; signalsOwn: GwSignal[] = []; log: GwLog[] = [];
  accounts = new Map<string, GwAccount>(); roles = new Map<string, GwRole>(); programmes: GwProgramme[] = [];
  private n = 0; private tokens = new Map<string, { sub: string; channel: GwConsentChannel }>();
  constructor(public people: readonly GwPerson[], public business: string, public now: () => number,
    public audience: GwAudience | null = null, public signalsFrom: GwSignals | null = null, public segments: GwSegments | null = null, public deals: GwDeals | null = null) {}

  private id(p: string): string { this.n++; return `${p}${this.n}`; }
  private person(who: string): GwPerson | undefined { return this.people.find((p) => p.id === who && p.business === this.business); }
  private may(who: string, right: "prepare" | "approve"): boolean {
    const p = this.person(who), list = (right === "prepare" ? GW.makers : GW.approvers) as readonly string[];
    return !!p && gwRight(p.role, right) && list.includes(p.role);
  }
  private note(kind: GwLogKind, who: string, ref: string, why = ""): void { this.log.push({ at: this.now(), kind, who, ref, why }); }
  private list(kind: GwKind): GwThing<GwBody>[] { return (kind === "kit" ? this.kits : kind === "page" ? this.pages : this.forms) as GwThing<GwBody>[]; }
  thing(kind: GwKind, id: string): GwThing<GwBody> | undefined { return this.list(kind).find((t) => t.id === id); }
  kit = (id: string): GwThing<GwKit> | undefined => this.kits.find((t) => t.id === id);
  page = (id: string): GwThing<GwPage> | undefined => this.pages.find((t) => t.id === id);
  form = (id: string): GwThing<GwForm> | undefined => this.forms.find((t) => t.id === id);
  latest<T>(t: GwThing<T>): GwVersion<T> { return t.versions[t.versions.length - 1]!; }
  liveOf<T>(t: GwThing<T>): GwVersion<T> | null { return t.live === null ? null : t.versions.find((v) => v.n === t.live) ?? null; }

  // ---- what each kind must meet before review ------------------------------------------------------------------------------------
  kitProblem(k: GwKit): string | null {
    for (const r of GW.brand.colour_roles) if (!GW_HEX.test(k.colours[r] ?? "")) return "kit_colour";
    for (const [a, b] of GW.brand.contrast_pairs) if (gwContrast(k.colours[a]!, k.colours[b]!) < GW.brand.min_contrast_x100) return "kit_contrast";
    if (!(GW.brand.fonts as readonly string[]).includes(k.heading) || !(GW.brand.fonts as readonly string[]).includes(k.body)) return "kit_font";
    if (k.avoid.length > GW.brand.max_avoid_words) return "kit_words";
    return null;
  }
  private words(p: GwPage): string { return p.blocks.map((b) => `${b.text ?? ""} `).join(" ").toLowerCase(); }
  pageProblem(p: GwPage, self: string): string | null {
    if (!GW_SLUG.test(p.slug) || p.slug.length > GW.pages.slug_max) return "page_slug";
    if (!/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(p.lang)) return "page_lang";
    if (this.pages.some((x) => x.id !== self && x.versions.some((v) => v.state !== "retired" && v.body.slug === p.slug))) return "page_slug_taken";
    const kit = this.kit(p.kit), kv = kit ? this.liveOf(kit) : null;
    if (!kv) return "page_kit";
    if (!p.blocks.length || p.blocks.length > GW.pages.max_blocks) return "page_blocks";
    if (p.blocks.filter((b) => b.kind === "form").length > 1) return "page_blocks";   // one form a page: a second would never be read
    const text = this.words(p);
    if (GW.pages.banned_claims.some((w) => text.includes(w))) return "page_claim";
    if (kv.body.avoid.some((w) => w.trim() && text.includes(w.trim().toLowerCase()))) return "page_avoid";
    for (const b of p.blocks) {
      if (!(GW.pages.blocks as readonly string[]).includes(b.kind)) return "page_blocks";
      if ((b.kind === "heading" || b.kind === "text" || b.kind === "button") && !(b.text ?? "").trim()) return "page_empty";
      if (b.kind === "image" && (!(b.image ?? "").trim() || !(b.text ?? "").trim())) return "page_alt";
      if (b.kind === "form") { const f = this.form(b.form ?? ""); if (!f || !this.liveOf(f)) return "page_form"; if (!p.privacy.trim()) return "page_privacy"; }
    }
    return null;
  }
  formProblem(f: GwForm): string | null {
    if (!f.fields.length || f.fields.length > GW.forms.max_fields) return "form_fields";
    const names = f.fields.map((x) => x.name);
    if (new Set(names).size !== names.length || names.some((x) => !(GW.forms.fields as readonly string[]).includes(x))) return "form_fields";
    if (!GW.forms.needs_one_of.some((x) => names.includes(x))) return "form_contact";
    if (this.audience && this.audience.needs.some((x) => !f.fields.some((fd) => fd.name === x && fd.required))) return "form_needs";
    const chans = f.consents.map((c) => c.channel);
    if (new Set(chans).size !== chans.length || chans.some((c) => !(GW.forms.consent_channels as readonly string[]).includes(c)) || f.consents.some((c) => !c.text.trim())) return "form_consent";
    if (!f.thanks.trim()) return "form_thanks";
    return null;
  }
  private problem(kind: GwKind, id: string, body: GwBody): string | null {
    return kind === "kit" ? this.kitProblem(body as GwKit) : kind === "page" ? this.pageProblem(body as GwPage, id) : this.formProblem(body as GwForm);
  }

  // ---- versions: make, review, approve, put back ---------------------------------------------------------------------------------
  make(kind: GwKind, name: string, body: GwBody, who: string): GwRes {
    if (!this.may(who, "prepare")) return { ok: false, why: "rights" };
    if (!name.trim()) return { ok: false, why: "name" };
    const id = this.id(kind === "kit" ? "KIT" : kind === "page" ? "PG" : "FM");
    this.list(kind).push({ id, kind, name: name.trim(), versions: [{ n: 1, body: JSON.parse(JSON.stringify(body)) as GwBody, state: "draft", maker: who, makers: [who], approver: null, at: this.now(), print: gwPrint(body), why: "", views: 0 }], live: null });
    this.note("made", who, id, "1");
    return { ok: true, id };
  }
  /** A change is always a new draft version; an approved version never changes. A draft still open is changed in place. */
  edit(kind: GwKind, id: string, body: GwBody, who: string): GwRes {
    const t = this.thing(kind, id);
    if (!t) return { ok: false, why: "missing" };
    if (!this.may(who, "prepare")) return { ok: false, why: "rights" };
    const last = this.latest(t);
    if (last.state === "in_review") return { ok: false, why: "in_review" };
    if (last.state === "draft") { last.body = JSON.parse(JSON.stringify(body)) as GwBody; last.maker = who; if (!last.makers.includes(who)) last.makers.push(who); last.print = gwPrint(body); last.at = this.now(); last.why = ""; }
    else {
      if (t.versions.length >= GW.pages.max_versions) return { ok: false, why: "versions" };
      t.versions.push({ n: last.n + 1, body: JSON.parse(JSON.stringify(body)) as GwBody, state: "draft", maker: who, makers: [who], approver: null, at: this.now(), print: gwPrint(body), why: "", views: 0 });
    }
    this.note("made", who, id, String(this.latest(t).n));
    return { ok: true, id, value: this.latest(t).n };
  }
  submit(kind: GwKind, id: string, who: string): GwRes {
    const t = this.thing(kind, id);
    if (!t) return { ok: false, why: "missing" };
    if (!this.may(who, "prepare")) return { ok: false, why: "rights" };
    const v = this.latest(t);
    if (v.state !== "draft") return { ok: false, why: "not_draft" };
    const bad = this.problem(kind, id, v.body);
    if (bad) return { ok: false, why: bad };
    v.state = "in_review";
    this.note("sent_for_review", who, id, String(v.n));
    return { ok: true, id, value: v.n };
  }
  /** Someone other than the version's maker approves it; it goes live and never changes again. */
  approve(kind: GwKind, id: string, who: string): GwRes {
    const t = this.thing(kind, id);
    if (!t) return { ok: false, why: "missing" };
    if (!this.may(who, "approve")) return { ok: false, why: "rights" };
    const v = this.latest(t);
    if (v.state !== "in_review") return { ok: false, why: "not_in_review" };
    if (v.makers.includes(who)) return { ok: false, why: "own" };
    const bad = this.problem(kind, id, v.body);
    if (bad) return { ok: false, why: bad };
    v.state = "approved"; v.approver = who; t.live = v.n;
    this.note("approved", who, id, String(v.n));
    return { ok: true, id, value: v.n };
  }
  sendBack(kind: GwKind, id: string, who: string, why: string): GwRes {
    const t = this.thing(kind, id);
    if (!t) return { ok: false, why: "missing" };
    if (!this.may(who, "approve")) return { ok: false, why: "rights" };
    if (!why.trim()) return { ok: false, why: "reason" };
    const v = this.latest(t);
    if (v.state !== "in_review") return { ok: false, why: "not_in_review" };
    v.state = "draft"; v.why = why.trim();
    this.note("sent_back", who, id, why.trim());
    return { ok: true, id };
  }
  /** An older approved version is put back live by an approver; nothing is rewritten. */
  putBack(kind: GwKind, id: string, n: number, who: string): GwRes {
    const t = this.thing(kind, id);
    if (!t) return { ok: false, why: "missing" };
    if (!this.may(who, "approve")) return { ok: false, why: "rights" };
    const v = t.versions.find((x) => x.n === n);
    if (!v || v.state !== "approved") return { ok: false, why: "not_approved" };
    if (kind !== "kit") { const bad = this.problem(kind, id, v.body); if (bad) return { ok: false, why: bad }; }
    t.live = n;
    this.note("put_back", who, id, String(n));
    return { ok: true, id, value: n };
  }
  retire(kind: GwKind, id: string, who: string): GwRes {
    const t = this.thing(kind, id);
    if (!t) return { ok: false, why: "missing" };
    if (!this.may(who, "approve")) return { ok: false, why: "rights" };
    if (kind !== "page" && this.pages.some((p) => { const v = this.liveOf(p); return !!v && (v.body.kit === id || v.body.blocks.some((b) => b.form === id)); })) return { ok: false, why: "in_use" };
    for (const v of t.versions) if (v.state === "approved") v.state = "retired";
    t.live = null;
    this.note("retired", who, id);
    return { ok: true, id };
  }

  // ---- the public page and its form ----------------------------------------------------------------------------------------------
  /** The live version a visitor sees (by its address), counted only as a total; a known person (from a link) adds a signal. */
  view(slug: string, email = ""): GwVersion<GwPage> | null {
    const p = this.pages.find((x) => this.liveOf(x)?.body.slug === slug), v = p ? this.liveOf(p) : null;
    if (!p || !v) return null;
    v.views++;
    if (email && GW_EMAIL.test(email)) this.signalsOwn.push({ email: email.toLowerCase(), kind: "page_view", at: this.now(), source: "page" });
    return v;
  }
  /** A visitor sends the page's form. A filled trap field is a bot: dropped silently and counted. Consent is only what was ticked. */
  send(slug: string, values: Record<string, string>, ticks: readonly string[], trap = ""): GwRes & { merged?: boolean; tokens?: string[] } {
    const p = this.pages.find((x) => this.liveOf(x)?.body.slug === slug), pv = p ? this.liveOf(p) : null;
    if (!p || !pv) return { ok: false, why: "missing" };
    const block = pv.body.blocks.find((b) => b.kind === "form"), f = block ? this.form(block.form ?? "") : undefined, fv = f ? this.liveOf(f) : null;
    if (!f || !fv) return { ok: false, why: "page_form" };
    if (trap) { this.bots++; this.note("bot", "visitor", p.id); return { ok: true }; }
    const clean: Record<string, string> = {};
    for (const fd of fv.body.fields) {
      const val = (values[fd.name] ?? "").trim();
      if (fd.required && !val) return { ok: false, why: `need_${fd.name}` };
      if (val) clean[fd.name] = val;
    }
    const email = (clean["email"] ?? "").toLowerCase(), phone = (clean["phone"] ?? "").replace(/[\s-]/g, "");
    if (!email && !phone) return { ok: false, why: "form_contact" };
    if (email && !GW_EMAIL.test(email)) return { ok: false, why: "bad_email" };
    if (phone && !GW_PHONE.test(phone)) return { ok: false, why: "bad_phone" };
    const offered = fv.body.consents.map((c) => c.channel) as string[];
    if (ticks.some((t) => !offered.includes(t))) return { ok: false, why: "form_consent" };
    const now = this.now(), tokens: string[] = [];
    const consents: GwConsent[] = ticks.map((t) => {
      const ch = t as GwConsentChannel, text = fv.body.consents.find((c) => c.channel === ch)!.text, pending = (GW.forms.double_opt_in as readonly string[]).includes(ch);
      return { channel: ch, state: pending ? "pending" : "given", wording: gwPrint(text), form: f.id, formVersion: fv.n, page: p.id, pageVersion: pv.n, at: now, confirmed: pending ? null : now };
    });
    const same = this.subs.find((s) => s.form === f.id && ((email && s.email === email) || (!email && phone && s.values["phone"] === phone)) && now - s.at <= GW.forms.same_person_minutes);
    const sub: GwSubmission = same ?? { id: this.id("SUB"), form: f.id, formVersion: fv.n, page: p.id, pageVersion: pv.n, at: now, values: {}, email, consents: [], merged: 0 };
    Object.assign(sub.values, clean, phone ? { phone } : {});
    for (const c of consents) {
      sub.consents.push(c);
      if (c.state === "pending") { const tok = gwPrint([sub.id, c.channel, now, this.n]); this.tokens.set(tok, { sub: sub.id, channel: c.channel }); tokens.push(tok); }
      this.note("consent", "visitor", sub.id, `${c.channel}:${c.state}`);
    }
    if (same) { same.merged++; this.note("merged", "visitor", sub.id); }
    else { this.subs.push(sub); this.note("submitted", "visitor", sub.id, p.id); }
    if (email && !same) this.signalsOwn.push({ email, kind: "form_sent", at: now, source: "form" });
    if (this.audience) this.audience.take({ email, phone, name: clean["name"] ?? "", country: clean["country"] ?? "", language: pv.body.lang }, consents.filter((c) => c.state === "given").map((c) => c.channel), p.name);
    return { ok: true, id: sub.id, merged: !!same, tokens };
  }
  /** The person confirms their email consent from the link sent to them, within the register's hours. */
  confirm(token: string): GwRes {
    const t = this.tokens.get(token);
    if (!t) return { ok: false, why: "token" };
    const sub = this.subs.find((s) => s.id === t.sub)!, c = sub.consents.find((x) => x.channel === t.channel && x.state === "pending");
    if (!c) return { ok: false, why: "token" };
    if (this.now() - c.at > GW.forms.confirm_hours * 60) { this.tokens.delete(token); return { ok: false, why: "token_old" }; }
    c.state = "given"; c.confirmed = this.now(); this.tokens.delete(token);
    this.note("confirmed", "visitor", sub.id, c.channel);
    if (this.audience && sub.email) this.audience.confirm(sub.email, c.channel);
    return { ok: true, id: sub.id };
  }
  withdraw(email: string, channel: GwConsentChannel): GwRes {
    const e = email.toLowerCase(); let n = 0;
    for (const s of this.subs) if (s.email === e) for (const c of s.consents) if (c.channel === channel && c.state !== "withdrawn") { c.state = "withdrawn"; c.ended = this.now(); n++; }
    this.audience?.withdraw?.(e, channel);
    this.note("consent", "visitor", e, `${channel}:withdrawn`);
    return { ok: true, value: n };
  }
  /** Deletes what a person typed into a form, at their own request. */
  eraseSub(id: string): boolean {
    const s = this.subs.find((x) => x.id === id && !x.erased); if (!s) return false;
    if (s.email) for (const l of this.log) if (l.ref === s.email) l.ref = s.id;
    s.values = {}; s.email = ""; s.consents = []; s.erased = true; return true;
  }
  /** The person's consent for a channel now, from the latest record. */
  consentOf(email: string, channel: GwConsentChannel): GwConsent["state"] | "none" {
    const e = email.toLowerCase(), all = this.subs.filter((s) => s.email === e).flatMap((s) => s.consents).filter((c) => c.channel === channel);
    const now = all.length ? all[all.length - 1]!.state : "none";
    return now === "given" && this.audience?.refused?.(e, channel) ? "withdrawn" : now;
  }

  // ---- account-based programmes ----------------------------------------------------------------------------------------------------
  /** Target accounts from a typed or pasted list; good rows join and every problem row is kept with its reason. */
  importAccounts(rows: readonly { name: string; domain: string; tier: number; industry?: string; country?: string; owner: string }[], who: string): GwRes & { problems?: { row: number; why: string }[] } {
    if (!this.may(who, "prepare")) return { ok: false, why: "rights" };
    const problems: { row: number; why: string }[] = []; let added = 0;
    rows.forEach((r, i) => {
      const d = r.domain.trim().toLowerCase();
      const why = !r.name.trim() ? "name" : !GW_DOMAIN.test(d) || (GW.abm.shared_endings as readonly string[]).includes(d) ? "account_domain" : (GW.abm.free_mail as readonly string[]).includes(d) ? "account_free_mail"
        : this.accounts.has(d) ? "account_twice" : !(GW.abm.tiers as readonly number[]).includes(r.tier) ? "account_tier" : !this.person(r.owner) ? "account_owner"
        : this.accounts.size >= GW.abm.max_accounts ? "account_many" : null;
      if (why) { problems.push({ row: i + 1, why }); return; }
      this.accounts.set(d, { domain: d, name: r.name.trim(), tier: r.tier, industry: r.industry ?? "", country: r.country ?? "", owner: r.owner, opportunity: null });
      added++;
    });
    this.note("accounts", who, "", String(added));
    return { ok: true, value: added, problems };
  }
  /** The account an email belongs to, by its domain or a subdomain of it; free mail never matches. */
  accountOf(email: string): GwAccount | null {
    let d = gwDomainOf(email);
    if (!d || (GW.abm.free_mail as readonly string[]).includes(d)) return null;
    while (d.includes(".")) { const a = this.accounts.get(d); if (a) return a; d = d.slice(d.indexOf(".") + 1); }
    return null;
  }
  setRole(email: string, role: GwRole, who: string): GwRes {
    if (!this.may(who, "prepare")) return { ok: false, why: "rights" };
    if (!(GW.abm.roles as readonly string[]).includes(role)) return { ok: false, why: "role" };
    if (!this.accountOf(email)) return { ok: false, why: "no_account" };
    this.roles.set(email.toLowerCase(), role);
    this.note("role", who, email.toLowerCase(), role);
    return { ok: true };
  }
  /** A meeting held with someone, written by a person. */
  meeting(email: string, who: string): GwRes {
    if (!this.may(who, "prepare")) return { ok: false, why: "rights" };
    if (!this.accountOf(email)) return { ok: false, why: "no_account" };
    this.signalsOwn.push({ email: email.toLowerCase(), kind: "meeting", at: this.now(), source: "person" });
    this.note("meeting", who, email.toLowerCase());
    return { ok: true };
  }
  signals(): GwSignal[] { return [...this.signalsOwn, ...(this.signalsFrom ? this.signalsFrom() : [])]; }
  /** Every account's score, roles and stage now: each signal's weight, capped per contact per day, inside the window. */
  board(): GwAccountView[] {
    const from = this.now() - GW.abm.window_days * GW_DAY, perDay = new Map<string, number>(), score = new Map<string, number>(), last = new Map<string, number>();
    const seen = new Map<string, Set<string>>();
    for (const s of this.signals()) {
      if (s.at <= from || s.at > this.now()) continue;
      const a = this.accountOf(s.email);
      if (!a) continue;
      const day = `${s.email}|${Math.floor(s.at / GW_DAY)}`, had = perDay.get(day) ?? 0, w = GW.abm.weights[s.kind];
      const add = Math.min(w, GW.abm.daily_cap_per_contact - had);
      perDay.set(day, had + Math.max(0, add));
      if (add > 0) score.set(a.domain, (score.get(a.domain) ?? 0) + add);
      last.set(a.domain, Math.max(last.get(a.domain) ?? 0, s.at));
      let set = seen.get(a.domain); if (!set) { set = new Set(); seen.set(a.domain, set); } set.add(s.email);
    }
    const contacts = new Map<string, number>();
    for (const e of this.roles.keys()) { const a = this.accountOf(e); if (a) contacts.set(a.domain, (contacts.get(a.domain) ?? 0) + 1); }
    return [...this.accounts.values()].map((a) => {
      const sc = score.get(a.domain) ?? 0, engaged = seen.get(a.domain) ?? new Set<string>();
      const roles = [...new Set([...engaged].map((e) => this.roles.get(e)).filter((r): r is GwRole => !!r))].sort();
      const stage: GwStage = a.opportunity ? "opportunity" : sc >= GW.abm.qualified_at && roles.length >= GW.abm.qualified_roles ? "qualified"
        : sc >= GW.abm.engaged_at ? "engaged" : sc >= GW.abm.aware_at ? "aware" : "target";
      return { domain: a.domain, name: a.name, tier: a.tier, owner: a.owner, score: sc, roles, contacts: contacts.get(a.domain) ?? 0, engaged: engaged.size, stage, last: last.get(a.domain) ?? null };
    });
  }
  /** Only a qualified account becomes an opportunity, by an approver, with a deal that exists in LynkCRM when it is there. */
  markOpportunity(domain: string, ref: string, who: string): GwRes {
    const a = this.accounts.get(domain);
    if (!a) return { ok: false, why: "missing" };
    if (!this.may(who, "approve")) return { ok: false, why: "rights" };
    if (!ref.trim()) return { ok: false, why: "deal" };
    if (this.deals && !this.deals.exists(ref.trim())) return { ok: false, why: "deal_missing" };
    if (this.board().find((x) => x.domain === domain)!.stage !== "qualified") return { ok: false, why: "not_qualified" };
    a.opportunity = ref.trim();
    this.note("opportunity", who, domain, ref.trim());
    return { ok: true };
  }
  programme = (id: string): GwProgramme | undefined => this.programmes.find((p) => p.id === id);
  makeProgramme(name: string, domains: readonly string[], plays: readonly number[], who: string): GwRes {
    if (!this.may(who, "prepare")) return { ok: false, why: "rights" };
    if (!name.trim()) return { ok: false, why: "name" };
    const list = [...new Set(domains.map((d) => d.toLowerCase()))];
    if (!list.length || list.some((d) => !this.accounts.has(d))) return { ok: false, why: "programme_accounts" };
    if (plays.some((t) => !(GW.abm.tiers as readonly number[]).includes(t))) return { ok: false, why: "account_tier" };
    const id = this.id("ABM");
    this.programmes.push({ id, name: name.trim(), maker: who, state: "draft", approver: null, accounts: list, plays: [...new Set(plays)].sort(), segments: {}, launched: null, closed: null, why: "" });
    this.note("made", who, id);
    return { ok: true, id, value: list.length };
  }
  private moveP(p: GwProgramme, to: GwPState): boolean { return (GW.abm.programme_moves[p.state] as readonly string[]).includes(to); }
  submitProgramme(id: string, who: string): GwRes {
    const p = this.programme(id);
    if (!p) return { ok: false, why: "missing" };
    if (!this.may(who, "prepare")) return { ok: false, why: "rights" };
    if (!this.moveP(p, "in_review")) return { ok: false, why: "not_draft" };
    p.state = "in_review"; this.note("sent_for_review", who, id);
    return { ok: true, id };
  }
  approveProgramme(id: string, who: string): GwRes {
    const p = this.programme(id);
    if (!p) return { ok: false, why: "missing" };
    if (!this.may(who, "approve")) return { ok: false, why: "rights" };
    if (p.state !== "in_review") return { ok: false, why: "not_in_review" };
    if (p.maker === who) return { ok: false, why: "own" };
    p.state = "approved"; p.approver = who; this.note("approved", who, id);
    return { ok: true, id };
  }
  sendBackProgramme(id: string, who: string, why: string): GwRes {
    const p = this.programme(id);
    if (!p) return { ok: false, why: "missing" };
    if (!this.may(who, "approve")) return { ok: false, why: "rights" };
    if (!why.trim()) return { ok: false, why: "reason" };
    if (p.state !== "in_review" && p.state !== "approved") return { ok: false, why: "not_in_review" };
    p.state = "draft"; p.why = why.trim(); p.approver = null; this.note("sent_back", who, id, why.trim());
    return { ok: true, id };
  }
  /** Each tier with a play hands its accounts' known contacts to LynkGrow as a segment; the campaign on it is checked and approved as usual. */
  launchProgramme(id: string, who: string): GwRes {
    const p = this.programme(id);
    if (!p) return { ok: false, why: "missing" };
    if (!this.may(who, "approve")) return { ok: false, why: "rights" };
    if (p.state !== "approved") return { ok: false, why: "not_approved" };
    let handed = 0;
    if (this.segments) for (const tier of p.plays) {
      const emails = [...new Set([...this.roles.keys(), ...this.signals().map((s) => s.email)])]
        .filter((e) => { const a = this.accountOf(e); return !!a && a.tier === tier && p.accounts.includes(a.domain); }).sort();
      const r = this.segments.make(`${p.name} · ${tier}`, emails, who);
      if (r.ok) { p.segments[String(tier)] = r.id!; handed += r.value ?? 0; }
    }
    p.state = "live"; p.launched = this.now(); this.note("launched", who, id, String(handed));
    return { ok: true, id, value: handed };
  }
  closeProgramme(id: string, who: string): GwRes {
    const p = this.programme(id);
    if (!p) return { ok: false, why: "missing" };
    if (!this.may(who, "approve")) return { ok: false, why: "rights" };
    if (p.state !== "live") return { ok: false, why: "not_live" };
    p.state = "closed"; p.closed = this.now(); this.note("closed", who, id);
    return { ok: true, id };
  }
  /** A programme's accounts by tier and stage, with their score totals. */
  report(id: string): { tier: number; accounts: number; score: number; stages: Record<GwStage, number> }[] {
    const p = this.programme(id);
    if (!p) return [];
    const board = this.board().filter((a) => p.accounts.includes(a.domain));
    return (GW.abm.tiers as readonly number[]).map((tier) => {
      const rows = board.filter((a) => a.tier === tier), stages = Object.fromEntries(GW.abm.stages.map((s) => [s, 0])) as Record<GwStage, number>;
      for (const r of rows) stages[r.stage]++;
      return { tier, accounts: rows.length, score: rows.reduce((t, r) => t + r.score, 0), stages };
    });
  }
  logCount(kind: GwLogKind): number { return this.log.filter((l) => l.kind === kind).length; }
}
