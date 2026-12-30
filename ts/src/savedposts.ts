/** Saved posts (build section 7; LynkBlog improvement 25): a person keeps published LynkBlog posts on their own device and reads them
 *  offline. The packs come only from LynkBlog's engine (ts/src/bloglive.ts savePack) and their state online only from packState;
 *  this part keeps them (ts/src/storage.ts, register item saved_posts), settles them when the app is online again and draws the
 *  screen. Only the device holds them: nothing about what a person saved or read is sent. Rules: catalog/blog.v1.json saved.
 *  Words: web/blog (prefix lb_sv_). */
import type { BlBlock, BlSaved } from "./bloglive.js";
import { blPlain } from "./blogmarks.js";
import { BLOG } from "./blog.generated.js";
import { keepValue, keptValue, storageItemFor } from "./storage.js";
import { noticeHtml } from "./errorbox.js";
import { forFamily, plainOf } from "./names.js";

export const SP = BLOG.saved;
const SP_ITEM = storageItemFor("local_storage", "lynkomni.blog.saved.v1");
export type SpNote = (typeof SP.notes)[number];
/** What the cloud says about a saved copy (LiveBlog.packState), with the fresh copy when the post was corrected. */
export type SpAnswer = { state: "current" } | { state: "refresh"; fresh: BlSaved } | { state: "moved"; to: string } | { state: "gone" };
export interface SpKept extends BlSaved { note?: SpNote; to?: string }
const bytes = (s: string): number => new TextEncoder().encode(s).length;

/** The shelf of saved posts on this device. */
export class SavedShelf {
  private packs: SpKept[];
  /** New posts on Home: only for a person who chose it, on this device; `seen` are the ones already shown and put away. */
  home = false; private seen: string[] = [];
  constructor(private readonly key: string = SP_ITEM?.key ?? "", private readonly most: number = SP.most, private readonly room: number = SP_ITEM?.max_bytes ?? 0,
    private readonly read: (k: string) => string | null = keptValue, private readonly write: (k: string, v: string | null) => void = keepValue) {
    const raw = this.read(this.key); this.packs = SavedShelf.parse(raw);
    try { const v = JSON.parse(raw ?? "{}") as { v?: number; home?: unknown; seen?: unknown }; if (v.v === 1) { this.home = v.home === true; this.seen = Array.isArray(v.seen) ? v.seen.filter((x): x is string => typeof x === "string").slice(-SP.most * 4) : []; } } catch { /* nothing kept */ }
  }
  /** What was kept, read with care: anything that is not a list of packs is nothing (never a guess). */
  static parse(raw: string | null): SpKept[] {
    if (!raw) return [];
    try {
      const v = JSON.parse(raw) as { v?: number; packs?: unknown };
      if (v.v !== 1 || !Array.isArray(v.packs)) return [];
      return (v.packs as SpKept[]).filter((p) => p && typeof p.key === "string" && typeof p.title === "string" && Array.isArray(p.blocks) && Number.isInteger(p.version) && Number.isInteger(p.savedAt));
    } catch { return []; }
  }
  private text(packs: SpKept[]): string { return JSON.stringify({ v: 1, packs, ...(this.home ? { home: true, seen: this.seen } : {}) }); }
  private keep(packs: SpKept[]): void { this.packs = packs; this.write(this.key, packs.length || this.home ? this.text(packs) : null); }
  /** Switching it off forgets which posts were shown, too. */
  showOnHome(on: boolean): void { this.home = on; if (!on) this.seen = []; this.keep(this.packs); }
  putAway(key: string): void { if (this.home && !this.seen.includes(key)) { this.seen = [...this.seen, key].slice(-SP.most * 4); this.keep(this.packs); } }
  /** The newest post for Home, or none: off by default, never one already saved, read or put away, and never while offline. */
  onHome(offered: readonly BlSaved[], online: boolean): BlSaved | null { return this.home && online ? offered.find((p) => !this.has(p.key) && !this.seen.includes(p.key)) ?? null : null; }
  /** Newest first. */
  list(): SpKept[] { return [...this.packs].sort((a, b) => b.savedAt - a.savedAt); }
  get(key: string): SpKept | null { return this.packs.find((p) => p.key === key) ?? null; }
  has(key: string): boolean { return this.get(key) !== null; }
  left(): number { return Math.max(0, this.most - this.packs.length); }
  /** Keeps a pack. Refused, with the reason, when the shelf is full or the device's room for saved posts would be passed. */
  save(pack: BlSaved | null): { ok: true } | { ok: false; why: "not_published" | "full" | "no_room" } {
    if (!pack) return { ok: false, why: "not_published" };
    const others = this.packs.filter((p) => p.key !== pack.key);
    if (others.length >= this.most) return { ok: false, why: "full" };
    const next = [...others, { ...pack }];
    if (bytes(this.text(next)) > this.room) return { ok: false, why: "no_room" };
    this.keep(next); return { ok: true };
  }
  remove(key: string): boolean { if (!this.has(key)) return false; this.keep(this.packs.filter((p) => p.key !== key)); return true; }
  /** Online again: each copy is settled by the cloud's own answer. A corrected post is replaced by its fresh copy (when there is
   *  room; otherwise the old copy stays and still says a newer one exists), a moved one keeps where it went, one no longer published
   *  says so. Returns the keys that changed. */
  settle(ask: (p: BlSaved) => SpAnswer): string[] {
    const changed: string[] = [];
    const next = this.packs.map((p): SpKept => {
      const a = ask(p);
      if (a.state === "refresh" && a.fresh.key === p.key && a.fresh.version > p.version) {
        const fresh: SpKept = { ...a.fresh, note: "updated" };
        if (bytes(this.text(this.packs.map((x) => (x.key === p.key ? fresh : x)))) <= this.room) { changed.push(p.key); return fresh; }
        return p;
      }
      if (a.state === "moved" && (p.note !== "moved" || p.to !== a.to)) { changed.push(p.key); return { ...p, note: "moved", to: a.to }; }
      if (a.state === "gone" && p.note !== "gone") { changed.push(p.key); const { to: _to, ...rest } = p; return { ...rest, note: "gone" }; }
      return p;
    });
    if (changed.length) this.keep(next);
    return changed;
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The screen

export interface SpLook {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string;
  /** a post's own words in the reader's language (sample posts are found in web/blog; a real post goes through services/translation.run) */
  tx: (s: string) => string; date: (ms: number) => string; usd: (cents: number) => string; tier: (id: string) => string; num: (n: number) => string;
  btn: { primary: string; secondary: string };
}
export interface SpView {
  shelf: SavedShelf; online: boolean; open: string | null;
  /** posts the person can save now (online only): what LynkBlog has published, as packs from its engine */
  offered: readonly BlSaved[]; told: { level: "success" | "error"; word: string } | null;
}
const noteWord: Record<SpNote, string> = { updated: "lb_sv_note_updated", moved: "lb_sv_note_moved", gone: "lb_sv_note_gone" };
const WHY: Record<string, [string, string]> = { full: ["lb_sv_e_full", "lb_sv_e_full_how"], no_room: ["lb_sv_e_room", "lb_sv_e_full_how"], not_published: ["lb_sv_e_gone", "lb_sv_e_gone_how"] };
/** The word names of a refusal (text and how to fix it). */
export const spWhy = (why: string): [string, string] => WHY[why] ?? WHY["not_published"]!;
const FACT: Record<string, string> = { languages: "lb_fact_languages", products: "lb_fact_products", countries: "lb_fact_countries" };

function blockHtml(o: SpLook, p: SpKept, b: BlBlock, i: number): string {
  const { t, esc } = o, tx = (s: string): string => blPlain(o.tx(s));
  switch (b.k) {
    case "heading": return b.level === 2 ? `<h2>${esc(tx(b.text))}</h2>` : `<h3>${esc(tx(b.text))}</h3>`;
    case "paragraph": return `<p>${esc(tx(b.text))}</p>`;
    case "list": return `<ul>${b.items.map((x) => `<li>${esc(tx(x))}</li>`).join("")}</ul>`;
    case "quote": return `<blockquote>${esc(tx(b.text))}</blockquote>`;
    case "callout": return `<p class="sp-callout">${o.icon(b.tone === "warning" ? "ui-warning" : "ui-info")}<span>${esc(tx(b.text))}</span></p>`;
    case "image": return `<p class="sp-alt">${o.icon("ui-doc")}<span>${esc(tx(b.alt))}</span></p>`;        // offline and Lite: the picture's words, never a broken picture
    case "code": return `<pre class="sp-code" lang="en" dir="ltr"><code>${esc(b.text)}</code></pre>`;
    case "divider": return `<hr>`;
    case "button": return `<p><strong>${esc(tx(b.text))}</strong> <span lang="en" dir="ltr">lynkomni.com${esc(b.href)}</span></p>`;
    case "table": return `<dl>${b.rows.slice(1).map((r) => `<div>${r.map((c, n) => `<dt>${esc(tx(b.rows[0]![n] ?? ""))}</dt><dd>${esc(tx(c))}</dd>`).join("")}</div>`).join("")}</dl>`;
    case "product": { const nm = forFamily(b.family); return nm ? `<p class="sp-product"><strong>${esc(nm)}</strong> <span>(${esc(plainOf(nm, t))})</span></p>` : ""; }
    case "fact": {
      const v = p.facts[i]; if (v === undefined) return "";
      if (b.fact === "price") { const nm = b.family ? forFamily(b.family) : null; return `<p class="sp-fact">${o.icon("ui-check")}<span><strong>${esc(nm ?? "")} ${esc(o.tier(b.tier ?? ""))}</strong> · ${esc(v === 0 ? t("lb_free") : t("lb_price", { price: o.usd(v) }))}</span></p>`; }
      const w = FACT[b.fact]; return w ? `<p class="sp-fact">${o.icon("ui-check")}<span><strong>${esc(t(w, { n: o.num(v) }))}</strong></span></p>` : "";
    }
  }
}
const hasFacts = (p: SpKept): boolean => Object.keys(p.facts).length > 0;
const noteHtml = (o: SpLook, p: SpKept): string => !p.note ? "" : noticeHtml(o.t, { level: p.note === "updated" ? "success" : "info",
  text: p.note === "moved" ? o.t("lb_sv_moved", { address: `lynkomni.com${p.to ?? "/blog"}` }) : o.t(p.note === "updated" ? "lb_sv_updated" : "lb_sv_gone") });

/** One saved post, read from the device: its words, its facts as saved, and what changed since. */
export function spReadHtml(v: SpView, o: SpLook): string {
  const { t, esc } = o, p = v.open ? v.shelf.get(v.open) : null;
  const back = `<p class="sp-back"><button type="button" class="${o.btn.secondary}" data-act="sp:back"><span class="sp-bk" aria-hidden="true">${o.icon("ui-arrow-left")}</span><span>${esc(t("lb_sv_back"))}</span></button></p>`;
  if (!p) return `${back}${noticeHtml(t, { level: "info", text: t("lb_sv_e_gone") })}`;
  const meta = `<p class="sp-meta"><span>${esc(t("lb_sv_saved_on", { date: o.date(p.savedAt) }))}</span><span class="chip">${esc(t("lb_sample"))}</span></p>`;
  const facts = hasFacts(p) ? `<p class="sp-asof">${o.icon("ui-info")}<span>${esc(t("lb_sv_facts_as_saved", { date: o.date(p.savedAt) }))}</span></p>` : "";
  return `${back}<article class="card sp-post"><header><h1>${esc(o.tx(p.title))}</h1><p class="sp-lead">${esc(o.tx(p.description))}</p>${meta}</header>${noteHtml(o, p)}
    ${v.online ? "" : `<p class="sp-asof">${o.icon("ui-offline")}<span>${esc(t("lb_sv_offline_copy"))}</span></p>`}<div class="sp-body">${p.blocks.map((b, i) => blockHtml(o, p, b, i)).join("")}</div>${facts}
    <div class="actions"><button type="button" class="${o.btn.secondary}" data-act="sp:remove:${esc(p.key)}">${esc(t("lb_sv_remove"))}</button></div></article>`;
}
/** The Saved posts page: what is on this device, and what LynkBlog has to save while online. */
export function spListHtml(v: SpView, o: SpLook): string {
  const { t, esc } = o, mine = v.shelf.list();
  const told = v.told ? noticeHtml(t, v.told.level === "error" ? { level: "error", text: t(spWhy(v.told.word)[0]), how: t(spWhy(v.told.word)[1]) } : { level: "success", text: t(v.told.word) }) : "";
  const row = (p: SpKept): string => `<li class="sp-row"><div class="sp-text"><strong>${esc(o.tx(p.title))}</strong><span class="sp-desc">${esc(o.tx(p.description))}</span>
    <span class="sp-meta"><span>${esc(t("lb_sv_saved_on", { date: o.date(p.savedAt) }))}</span>${p.note ? `<span class="chip">${esc(t(noteWord[p.note]))}</span>` : ""}</span></div>
    <div class="actions"><button type="button" class="${o.btn.primary}" data-act="sp:open:${esc(p.key)}">${esc(t("lb_sv_read"))}</button><button type="button" class="${o.btn.secondary}" data-act="sp:remove:${esc(p.key)}">${esc(t("lb_sv_remove"))}</button></div></li>`;
  const shelf = mine.length ? `<ul class="sp-list" data-order="fixed" data-why="time_size">${mine.map(row).join("")}</ul><p class="muted">${esc(t("lb_sv_count", { n: mine.length, most: SP.most }))}</p>`
    : `<div class="sp-empty">${o.icon("ui-doc")}<p>${esc(t("lb_sv_empty"))}</p><p class="muted">${esc(t("lb_sv_empty_next"))}</p></div>`;
  const more = v.offered.filter((p) => !v.shelf.has(p.key));
  const offer = !v.online ? noticeHtml(t, { level: "info", text: t("lb_sv_offline_list") })
    : more.length ? `<ul class="sp-list" data-order="fixed" data-why="time_size">${more.map((p) => `<li class="sp-row"><div class="sp-text"><strong>${esc(o.tx(p.title))}</strong><span class="sp-desc">${esc(o.tx(p.description))}</span></div>
      <div class="actions"><button type="button" class="${o.btn.secondary}" data-act="sp:save:${esc(p.key)}">${esc(t("lb_sv_save"))}</button></div></li>`).join("")}</ul>`
    : `<p class="muted">${esc(t("lb_sv_all_saved"))}</p>`;
  return `${told}<div class="cards"><div class="card"><h2>${esc(t("lb_sv_on_device"))}</h2>${shelf}<p class="muted">${esc(t("lb_sv_private"))}</p></div><div class="card"><h2>${esc(t("lb_sv_from_blog"))}</h2>${offer}<label class="switch"><input type="checkbox" data-act="sp:home" ${v.shelf.home ? "checked" : ""}> <span>${esc(t("lb_sv_home"))}</span></label></div></div>`;
}
/** One card on Home for a person who chose it: the newest post, to save or to put away. */
export function spHomeHtml(p: BlSaved | null, o: SpLook): string {
  return p ? `<div class="card" data-item="new_post"><h2>${o.esc(o.t("lb_sv_new"))}</h2><div class="sp-text"><strong>${o.esc(o.tx(p.title))}</strong><span class="sp-desc">${o.esc(o.tx(p.description))}</span></div><div class="actions"><button type="button" class="${o.btn.secondary}" data-act="sp:save:${o.esc(p.key)}">${o.esc(o.t("lb_sv_save"))}</button><button type="button" class="${o.btn.secondary}" data-act="sp:away:${o.esc(p.key)}">${o.esc(o.t("lb_sv_away"))}</button></div></div>` : "";
}
