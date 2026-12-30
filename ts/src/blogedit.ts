/** LynkBlog's desk around a post (staff.lynkomni.com/blog): finding posts, the marks inside a text, the extra parts of the editor, the
 *  preview, earlier versions, the team's notes, corrected translations and deleted drafts. Rules only in ts/src/bloglive.ts; drawn into
 *  the desk by ts/src/blogview.ts; words lb_ in web/blog. */
import { BLOG } from "./blog.generated.js";
import { BL_TIERS, blDiff, blRows, blTexts } from "./bloglive.js";
import { blMarks } from "./blogmarks.js";
import type { BlBlock, BlPost, BlRes, BlState } from "./bloglive.js";
import { blockHtml, tx } from "./blogview.js";
import type { BlogPage, Desk } from "./blogview.js";
import { esc } from "./shell.js";
import { link } from "./site.js";
import type { SiteLook } from "./site.js";

export interface BlogDeskMore {
  find?: string; state?: BlState | ""; look?: { lang: string; wide: boolean } | null; cmp?: number | null; noteText?: string; to?: string; trLang?: string; fixes?: Record<string, string>;
  langs?: { code: string; name: string; dir: "ltr" | "rtl"; locale: string }[]; wordsIn?: (lang: string) => (k: string, v?: Record<string, string | number>) => string; art?: string;
}
const BE_NONE: BlogDeskMore = {};
const beDay = (D: Desk, ms: number): string => { try { return new Intl.DateTimeFormat(D.locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(ms); } catch { return new Date(ms).toISOString(); } };
const bePerson = (D: Desk, id: string): string => D.blog.staff.find((s) => s.id === id)?.name ?? id;
const beSelect = (label: string, attr: string, opts: [string, string][], val: string, dis = "", order = ""): string => `<label class="field"><span>${esc(label)}</span><select data-in="${attr}"${dis || order}>${opts.map(([v, w]) => `<option value="${esc(v)}"${v === val ? " selected" : ""}${v === "" ? ' data-place="first"' : ""}>${esc(w)}</option>`).join("")}</select></label>`;

/** A text with its marks drawn: bold, italic and links; a link to another website only where the page may draw one. */
export function blInl(P: BlogPage, s: string): string {
  return blMarks(s).map((x) => x.m === "link" ? (x.href.startsWith("/") ? link(x.href, esc(x.text)) : P.out ? P.out(x.href, x.text) : `${esc(x.text)} <code lang="en" dir="ltr">${esc(x.href.replace(/^https:\/\//, ""))}</code>`) : x.m === "bold" ? `<strong>${esc(x.text)}</strong>` : x.m === "italic" ? `<em>${esc(x.text)}</em>` : esc(x.text)).join("");
}
/** Puts a mark around the chosen words of a text box, or writes a link with the page's name when nothing is chosen. */
export function blMarkText(value: string, from: number, to: number, how: string, name = ""): string {
  const a = Math.min(from, to), z = Math.max(from, to), w = value.slice(a, z), body = w.trim(), l = w.length - w.trimStart().length, r = w.length - w.trimEnd().length;
  if (how !== "bold" && how !== "italic") { const text = body || name || how; return `${value.slice(0, a)}${w.slice(0, l)}[${text}](${how})${body ? w.slice(w.length - r) : ""}${value.slice(z)}`; }
  if (!body) return value; const m = how === "bold" ? "**" : "*";
  return `${value.slice(0, a)}${w.slice(0, l)}${m}${body}${m}${r ? w.slice(-r) : ""}${value.slice(z)}`;
}
/** Every page a text or a button may lead to: the products and the published posts. */
function bePages(D: Desk): [string, string][] { return [["/blog", "LynkBlog"], ...D.site.products.map((p): [string, string] => [p.page, p.name]), ...D.blog.published().map((p): [string, string] => [`/blog/${p.slug}`, p.title])]; }
export const blPageName = (D: Desk, path: string): string => bePages(D).find(([p]) => p === path)?.[1] ?? path;
/** The marks under a text box: bold, italic and a link to one of our pages. */
export function blTools(D: Desk, i: number, ns: string): string {
  const t = D.t; return `<div class="bl-marks"><button type="button" class="btn ghost" data-act="${ns}:mark:${i}:bold"><strong>${esc(t("lb_bold"))}</strong></button><button type="button" class="btn ghost" data-act="${ns}:mark:${i}:italic"><em>${esc(t("lb_italic"))}</em></button>${beSelect(t("lb_link_to"), `${ns}:linkto:${i}`, [["", t("lb_link_none")], ...bePages(D)], "")}</div>`;
}
/** The parts' own choices: a heading's size, a button's words and page, a table's lines, a picture, and the price a live fact shows. */
export function blMore(D: Desk, b: BlBlock, i: number, dis: string, ns: string): string {
  const t = D.t;
  if (b.k === "heading") return beSelect(t("lb_level"), `${ns}:level:${i}`, [["2", t("lb_level_2")], ["3", t("lb_level_3")]], String(b.level), dis, ' data-order="fixed" data-why="time_size"');
  if (b.k === "button") return `<label class="field" for="blW${i}"><span>${esc(t("lb_text"))}</span><input type="text" id="blW${i}" data-in="${ns}:block:${i}" value="${esc(b.text)}" placeholder="${esc(t("lb_see_all"))}"${dis}></label>${beSelect(t("lb_btn_to"), `${ns}:href:${i}`, bePages(D), b.href, dis)}`;
  if (b.k === "table") return `<label class="field" for="blB${i}"><span>${esc(t("lb_table_how"))}</span><textarea id="blB${i}" data-in="${ns}:rows:${i}" rows="4" placeholder="${esc(`${t("lb_block_product")} | ${t("lb_f_desc")}`)}"${dis} data-draft>${esc(b.rows.map((r) => r.join(" | ")).join("\n"))}</textarea></label>`;
  if (b.k === "image") return beSelect(t("lb_block_image"), `${ns}:visual:${i}`, [["spot-blog", "LynkBlog"], ...D.site.products.map((p): [string, string] => [`product-${p.family.replace(/_/g, "-")}`, p.name])], b.visual, dis);
  if (b.k === "fact") { const p = D.site.products.find((x) => x.family === b.family); return b.fact !== "price" ? "" : `${beSelect(t("lb_block_product"), `${ns}:family:${i}`, D.site.products.map((x) => [x.family, x.name]), b.family ?? "", dis)}${p ? beSelect(t("lb_plan"), `${ns}:tier:${i}`, p.tiers.map((x) => [x, t(BL_TIERS[x] ?? "lb_tier_free")]), b.tier ?? "", dis, ' data-order="fixed" data-why="time_size"') : ""}`; }
  return "";
}
/** The list of posts with Find and State above it, and the deleted drafts under it. */
export function blDeskList(D: Desk, rows: (ps: BlPost[]) => string): string {
  const t = D.t, M = D.more ?? BE_NONE, gone = D.blog.list("", "", true), canWrite = (r: string): boolean => BLOG.roles[r as "owner"].writes;
  return `${canWrite(D.blog.staff.find((s) => s.id === D.me)?.role ?? "support") ? `<div class="bl-actions"><button type="button" class="btn" data-act="bd:new">${esc(t("lb_new"))}</button></div>` : ""}
    <div class="bl-add"><label class="field" for="blFind"><span>${esc(t("lb_find"))}</span><input type="search" id="blFind" data-in="bd:find" data-recents value="${esc(M.find ?? "")}" placeholder="${esc(t("lb_search_hint"))}" autocomplete="off"></label>${beSelect(t("lb_f_state"), "bd:state", [["", t("ntf_all")], ...BLOG.states.map((s): [string, string] => [s, t(`lb_state_${s}`)])], M.state ?? "", "", ' data-order="fixed" data-why="steps"')}</div>
    <div id="blList">${rows(D.blog.list(M.find ?? "", M.state ?? ""))}</div>
    ${gone.length ? `<section class="bl-panel"><h2>${esc(t("lb_binned"))}</h2><ul class="bl-rows" data-order="fixed" data-why="time_size">${gone.map((p) => `<li class="bl-gone"><span>${esc(p.title || p.slug)}</span><button type="button" class="btn ghost" data-act="bd:restore:${p.key}">${esc(t("lb_restore"))}</button></li>`).join("")}</ul></section>` : ""}`;
}
/** The post as readers will see it, before it is out: in any language, on a phone or a computer. */
export function blPostPreview(D: Desk, p: BlPost): string {
  const t = D.t, v = D.more?.look, langs = D.more?.langs ?? []; if (!v) return `<div class="bl-actions"><button type="button" class="btn ghost" data-act="bd:look">${esc(t("bd_preview"))}</button></div>`;
  const la = langs.find((x) => x.code === v.lang), T = D.more?.wordsIn?.(v.lang) ?? t, seg = (act: string, word: string, on: boolean): string => `<button type="button" class="btn ghost" data-act="bd:${act}" aria-pressed="${on}">${esc(t(word))}</button>`;
  const P: BlogPage = { L: { t: T, lang: v.lang, locale: la?.locale ?? "en", icon: D.icon, emblem: "", dark: false } as unknown as SiteLook, site: D.site, blog: D.blog, en: D.en, art: D.more?.art ?? "", original: false, q: "", asked: null, voted: {}, sub: { choice: "weekly", topics: [], done: false, email: "", valid: false, consent: false, tried: false } };
  return `<section class="bl-panel bl-look"><h3>${esc(t("bd_preview"))}</h3><div class="bl-add"><label class="field"><span>${esc(t("language"))}</span><select data-in="bd:looklang" data-order="fixed" data-why="anchors">${langs.map((x) => `<option value="${esc(x.code)}" lang="${esc(x.code)}"${x.code === v.lang ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>${seg("phone", "bd_crop_phone", !v.wide)}${seg("computer", "bd_crop_computer", v.wide)}${seg("look", "close", false)}</div>
    <div class="bl-mail${v.wide ? " wide" : ""}" lang="${esc(v.lang)}" dir="${la?.dir ?? "ltr"}" data-names="off" inert><h3>${esc(tx(P, p.title))}</h3><p class="bl-alt">${esc(tx(P, p.description))}</p><div class="bl-body">${p.blocks.map((b) => blockHtml(P, b)).join("")}</div></div></section>`;
}
/** Earlier versions, the team's notes and corrected translations. */
export function blPostPanels(D: Desk, p: BlPost): { side: string; main: string } {
  const t = D.t, M = D.more ?? BE_NONE, R = BLOG.roles[D.blog.staff.find((s) => s.id === D.me)?.role ?? "support"], old = [...p.versions].reverse(), edits = R.edits && (p.state === "draft" || p.state === "changes_asked" || p.state === "published");
  const line = (tag: "del" | "ins", xs: string[]): string => xs.map((s) => `<li><${tag}>${esc(s)}</${tag}></li>`).join("");
  const versions = old.length ? `<section class="bl-panel"><h3>${esc(t("lb_versions"))}</h3><ul class="bl-rows" data-order="fixed" data-why="time_size">${old.map((v) => { const open = M.cmp === v.version, d = open ? blDiff(v, D.form ? { ...p, ...D.form } : p) : null; return `<li><div class="bl-gone"><span><strong>${esc(v.title || p.slug)}</strong><br>${esc(beDay(D, v.at))} · ${esc(bePerson(D, v.by))}</span><button type="button" class="btn ghost" data-act="bd:cmp:${v.version}" aria-expanded="${open}">${esc(t("lb_changed"))}</button>${edits ? `<button type="button" class="btn ghost" data-act="bd:putback:${v.version}">${esc(t("lb_put_back"))}</button>` : ""}</div>${d ? `<ul class="bl-diff">${line("del", d.gone)}${line("ins", d.came)}</ul>` : ""}</li>`; }).join("")}</ul></section>` : "";
  const mine = R.writes || R.approves || R.claims || R.publishes, notes = `<section class="bl-panel"><h3>${esc(t("lb_team_notes"))}</h3>${p.notes.length ? `<ul class="bl-rows" data-order="fixed" data-why="time_size">${p.notes.map((n) => `<li><div class="bl-gone"><span>${esc(n.text)}<br><small>${esc(bePerson(D, n.by))} · ${esc(beDay(D, n.at))}</small></span>${n.done ? `<span class="chip">${esc(t("lb_settled"))}</span>` : mine ? `<button type="button" class="btn ghost" data-act="bd:settle:${n.id}">${esc(t("lb_settle"))}</button>` : ""}</div></li>`).join("")}</ul>` : ""}${mine ? `<div class="bl-add"><label class="field" for="blTeam"><span>${esc(t("lb_note_new"))}</span><input type="text" id="blTeam" data-in="bd:team" value="${esc(M.noteText ?? "")}" placeholder="${esc(t("lb_hint_reason"))}"></label><button type="button" class="btn ghost" data-act="bd:addnote">${esc(t("ppl_sv_save"))}</button></div>` : ""}</section>`;
  const langs = (M.langs ?? []).filter((x) => x.code !== "en"), lang = M.trLang ?? "", la = langs.find((x) => x.code === lang), W = lang ? M.wordsIn?.(lang) : null;
  const P = W ? { L: { t: W, lang }, blog: D.blog, en: D.en, original: false } as unknown as BlogPage : null, texts = [...new Set(blTexts(p).filter((s) => s.trim()))];
  const fix = R.edits && Object.keys(p.translations).length ? `<section class="bl-panel"><h3>${esc(t("lb_tr_fix"))}</h3>${beSelect(t("language"), "bd:trlang", [["", t("lb_link_none")], ...langs.map((x): [string, string] => [x.code, x.name])], lang)}${P ? `${texts.map((s, i) => `<label class="field" for="blTr${i}"><span lang="en">${esc(s)}</span><textarea id="blTr${i}" data-in="bd:tr:${i}" rows="2" lang="${esc(lang)}" dir="${la?.dir ?? "ltr"}" placeholder="${esc(s)}" data-draft>${esc(M.fixes?.[s] ?? tx(P, s))}</textarea></label>`).join("")}<div class="bl-actions"><button type="button" class="btn" data-act="bd:trsave">${esc(t("lb_save"))}</button></div>` : ""}</section>` : "";
  return { side: `${versions}${notes}`, main: fix };
}
/** The desk's steps of this part; null when the step is not one of them. `say` marks an answer to show as saved or as a refusal. */
export function blogEditAct(D: Desk, k: string, v: string): { res: BlRes | null; keep: boolean } | null {
  const M = D.more ??= {}, me = D.me, at = D.now, key = D.open ?? "", p = D.blog.get(key), go = (res: BlRes | null, keep = false): { res: BlRes | null; keep: boolean } => ({ res, keep });
  switch (k) {
    case "look": M.look = M.look ? null : { lang: "en", wide: false }; return go(null, true);
    case "phone": case "computer": if (M.look) M.look.wide = k === "computer"; return go(null, true);
    case "cmp": M.cmp = M.cmp === Number(v) ? null : Number(v); return go(null, true);
    case "putback": { const o = p?.versions.find((x) => x.version === Number(v)); if (o && D.form) Object.assign(D.form, JSON.parse(JSON.stringify({ title: o.title, description: o.description, blocks: o.blocks }))); return go(null, true); }
    case "addnote": { const r = D.blog.addNote(me, at, key, M.noteText ?? ""); if (r.ok) M.noteText = ""; return go(r, true); }
    case "settle": return go(D.blog.settleNote(me, at, key, Number(v)), true);
    case "copy": { const r = D.blog.copy(me, at, key); if (r.ok) D.open = r.id!; return go(r); }
    case "bin": { const r = D.blog.bin(me, at, key); if (r.ok) { D.open = null; D.form = null; } return go(r); }
    case "restore": return go(D.blog.bin(me, at, v, true));
    case "trsave": { let r: BlRes = { ok: true }; for (const [text, to] of Object.entries(M.fixes ?? {})) { r = D.blog.editTranslation(me, at, key, M.trLang ?? "", { text, to }); if (!r.ok) break; } if (r.ok) M.fixes = {}; return go(r, true); }
    default: return null;
  }
}
/** Typing and choosing in this part. "draw" when the page is drawn again, "list" when only the list changes, "" when kept, null when it is not this part's. */
export function blogEditTyped(D: Desk, what: string, i: number, value: string): "draw" | "list" | "" | null {
  const M = D.more ??= {}, b = D.form?.blocks[i];
  if (what === "find") { M.find = value; return "list"; }
  if (what === "state") { M.state = value as BlState | ""; return "list"; }
  if (what === "team") { M.noteText = value; return ""; }
  if (what === "to") { M.to = value; return ""; }
  if (what === "looklang" && M.look) { M.look.lang = value; return "draw"; }
  if (what === "trlang") { M.trLang = value; M.fixes = {}; return "draw"; }
  if (what === "tr") { const p = D.blog.get(D.open ?? ""), s = p ? [...new Set(blTexts(p).filter((x) => x.trim()))][i] : undefined; if (s) (M.fixes ??= {})[s] = value; return ""; }
  return b ? blPartTyped(D, b, what, value) : null;
}
/** A part's own choices, the same for a post and a letter. */
export function blPartTyped(D: Desk, b: BlBlock, what: string, value: string): "draw" | "" | null {
  if (what === "level" && b.k === "heading") { b.level = value === "3" ? 3 : 2; return ""; }
  if (what === "href" && b.k === "button") { b.href = value; return ""; }
  if (what === "rows" && b.k === "table") { b.rows = blRows(value); return ""; }
  if (what === "visual" && b.k === "image") { b.visual = value; return ""; }
  if (what === "tier" && b.k === "fact") { b.tier = value; return ""; }
  if (what === "family" && b.k === "fact") { b.family = value; const p = D.site.products.find((x) => x.family === value); if (p && !p.tiers.includes(b.tier ?? "")) b.tier = p.tiers[1] ?? p.tiers[0] ?? ""; return "draw"; }
  if (what === "fact" && b.k === "fact") { b.fact = value as typeof b.fact; if (b.fact === "price") { b.family ??= "lynkpos"; b.tier ??= "plus"; } return "draw"; }
  return null;
}
/** A new part of each kind. */
export function blNewPart(D: Desk, k: BlBlock["k"]): BlBlock {
  return k === "heading" ? { k, level: 2, text: "" } : k === "list" ? { k, items: [] } : k === "callout" ? { k, tone: "info", text: "" } : k === "image" ? { k, visual: "spot-blog", alt: "" } : k === "product" ? { k, family: D.site.products[0]?.family ?? "lynkpos" } : k === "fact" ? { k, fact: "languages" } : k === "divider" ? { k } : k === "button" ? { k, text: "", href: "/blog" } : k === "table" ? { k, rows: [] } : { k, text: "" } as BlBlock;
}
