/** LynkBlog on screen (owner 2026-12-17; catalog/blog.v1.json, engine ts/src/bloglive.ts). Two places draw from here and nowhere
 *  else: the public blog on lynkomni.com/blog (home, topics, search, a post with its live facts, table of contents, corrections,
 *  Translated from English with the original one tap away, Was this helpful?, Ask about this post, Copy link, Read next, email
 *  subscription and the feeds), and in ts/src/blogdesk.ts, which only the desk page carries, the staff desk at staff.lynkomni.com/blog (posts by state, the editor with its parts, live checks,
 *  LynkAssist's labelled drafts, review and claims approval, schedule and publish, corrections, archive, the email subscribers and
 *  digest, reading figures with groups under 5 hidden, the automations and the audit log). Words lb_ live in web/blog. The two
 *  sample posts are written in the words of web/blog, so a reader sees them in their own language exactly as a machine-translated
 *  post appears, labelled, with the English original one tap away. Pages are plain strings (no DOM). */
import { copyFieldHtml } from "./copyfield.js";
import { BLOG } from "./blog.generated.js";
import { BL_TIERS, LiveBlog, blReadingMinutes, blToc, blFactValue, blSlug, blNeedsClaims } from "./bloglive.js";
import type { BlBlock, BlPost, BlogFacts, BlStaff, BlTopic, BlKind } from "./bloglive.js";
import { blMarks, blPlain } from "./blogmarks.js";
import { esc } from "./shell.js";
import { usd, link, eyebrow, crumbs, reveal, SITE_ORIGIN } from "./site.js";
import type { SiteData, SiteLook } from "./site.js";
import { forFamily, plainOf, iconOf } from "./names.js";
import { emailFieldHtml } from "./emailfield.js";
import { noticeHtml } from "./errorbox.js";

type T = (k: string, vars?: Record<string, string | number>) => string;
const BV = BLOG;
export const BL_TOPICS = Object.keys(BV.topics) as BlTopic[];

/** The live facts of the registers as the website carries them: billing prices in whole cents, the counts, product names and pages,
 *  and the addresses that exist (the search register's pages and every product page). */
export function blogFactsFrom(site: SiteData): BlogFacts {
  const pages = new Set<string>([...site.pages.map((p) => new URL(p.url).pathname), ...site.products.map((p) => p.page), "/blog"]);
  return {
    price: (f, tier) => { const p = site.products.find((x) => x.family === f); const i = p ? p.tiers.indexOf(tier) : -1; return p && i >= 0 ? p.cents[i] ?? null : null; },
    count: (k) => (k === "languages" ? site.counts.languages : k === "products" ? site.counts.products : k === "countries" ? site.counts.countries : null),
    name: (f) => site.products.find((x) => x.family === f)?.name ?? null,
    page: (f) => site.products.find((x) => x.family === f)?.page ?? null,
    isAddress: (p) => pages.has(p) || p.startsWith("/blog/"),
  };
}

/** LynkOmni's sample blog staff (a real desk lists its own staff, each signing in with their own staff PIN). */
export const BL_STAFF: BlStaff[] = [
  { id: "johnny", name: "Johnny", role: "writer" }, { id: "ana", name: "Ana", role: "editor" }, { id: "cleo", name: "Cleo", role: "editor" },
  { id: "ben", name: "Ben", role: "claims_reviewer" }, { id: "grace", name: "Grace", role: "owner" }, { id: "sam", name: "Sam", role: "support" },
];
const S1 = ["h1", "p1", "p2", "h2", "list", "p3"] as const;
/** The sample posts in English from web/blog (en), each published through the engine with every check and both approvals. */
export function sampleBlog(facts: BlogFacts, en: (k: string) => string): LiveBlog {
  const blog = new LiveBlog(BL_STAFF, facts);
  const T1 = Date.UTC(2026, 11, 10, 9, 0), T2 = Date.UTC(2026, 11, 14, 9, 0);
  const s2: BlBlock[] = [{ k: "heading", level: 2, text: en("lb_s2_h1") }, { k: "paragraph", text: en("lb_s2_p1") }, { k: "heading", level: 2, text: en("lb_s2_h2") },
    { k: "list", items: [en("lb_s2_l1"), en("lb_s2_l2"), en("lb_s2_l3")] }, { k: "heading", level: 3, text: en("lb_s2_h3") }, { k: "paragraph", text: en("lb_s2_p2") },
    { k: "product", family: "lynkacc" }, { k: "product", family: "lynkinv" }, { k: "paragraph", text: en("lb_s2_p3") }, { k: "fact", fact: "languages" }];
  const s1: BlBlock[] = [{ k: "image", visual: "spot-blog", alt: en("lb_s_alt") }, ...S1.map((x): BlBlock => x === "list" ? { k: "list", items: [en("lb_s1_l1"), en("lb_s1_l2"), en("lb_s1_l3")] }
    : x.startsWith("h") ? { k: "heading", level: 2, text: en(`lb_s1_${x}`) } : { k: "paragraph", text: en(`lb_s1_${x}`) }), { k: "product", family: "lynkpos" }, { k: "fact", fact: "price", family: "lynkpos", tier: "plus" }];
  const make = (kind: BlKind, topic: BlTopic, n: "1" | "2", blocks: BlBlock[], at: number, writer: string, editor: string): string => {
    const key = blog.create(writer, at - 86_400_000, { kind, topic, title: en(`lb_s${n}_title`), description: en(`lb_s${n}_desc`), blocks }).id!;
    blog.submit(writer, at - 86_400_000, key); blog.review(editor, at - 3_600_000, key, "editor", true);
    if (blNeedsClaims(blog.get(key)!)) blog.review("ben", at - 3_600_000, key, "claims", true);
    blog.publish("grace", at, key);
    return key;
  };
  make("guide", "run_the_office", "2", s2, T1, "johnny", "ana");
  const k1 = make("release_notes", "sell", "1", s1, T2, "johnny", "cleo");
  blog.feature("grace", T2, k1);
  for (const k of [k1]) for (let i = 0; i < 7; i++) blog.read(k, i < 5);
  return blog;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The public blog on lynkomni.com/blog

/** What the public pages need from the website: its look, the blog, the English words (to find a sample text's translation), the
 *  products' pictures and the reader's own choices on the page. */
export interface BlogPage {
  L: SiteLook; site: SiteData; blog: LiveBlog; en: T; art: string;
  /** How many posts a list shows; Show more adds a page. `out` draws a link to another website where the page may have one. */
  shown?: number; out?: (href: string, label: string) => string;
  original: boolean; q: string; asked: { slug: string; q: string; answer: string | null } | null; voted: Record<string, boolean>;
  sub: { choice: "every_post" | "weekly"; topics: BlTopic[]; done: boolean; email: string; valid: boolean; consent: boolean; tried: boolean };
}
let EN_KEYS: Map<string, string> | null = null;
/** A post's text in the reader's language: the sample posts' English text is found in web/blog and shown translated; a reader who
 *  chose the original sees the English. A staff-written post is shown as written (a real one through services/translation.run). */
export function tx(P: BlogPage, s: string): string {
  if (P.original || P.L.lang === "en") return s;
  const fixed = P.blog.say(P.L.lang, s); if (fixed) return fixed;
  if (!EN_KEYS) { EN_KEYS = new Map(); for (const k of Object.keys(BL_WORDS)) EN_KEYS.set(P.en(k), k); }
  const k = EN_KEYS.get(s); return k ? P.L.t(k) : s;
}
/** The words this part shows, so they travel with every page that imports it (web/emulators/build_data.py imported_literals). */
const BL_WORDS: Record<string, 1> = Object.fromEntries(["lb_s1_title", "lb_s1_desc", "lb_s1_h1", "lb_s1_p1", "lb_s1_p2", "lb_s1_h2", "lb_s1_l1", "lb_s1_l2", "lb_s1_l3", "lb_s1_p3",
  "lb_s2_title", "lb_s2_desc", "lb_s2_h1", "lb_s2_p1", "lb_s2_h2", "lb_s2_l1", "lb_s2_l2", "lb_s2_l3", "lb_s2_h3", "lb_s2_p2", "lb_s2_p3", "lb_s_alt"].map((k) => [k, 1]));
const translated = (P: BlogPage): boolean => P.L.lang !== "en" && !P.original;
const dateOf = (P: BlogPage, ms: number): string => { try { return new Intl.DateTimeFormat(P.L.locale, { dateStyle: "long", timeZone: "UTC" }).format(ms); } catch { return new Date(ms).toISOString().slice(0, 10); } };
const author = (P: BlogPage, p: BlPost): string => P.blog.staff.find((s) => s.id === p.writer)?.name ?? "";
const cover = (P: BlogPage, p: BlPost): string => {
  const f = P.blog.products(p)[0], pic = f ? P.site.products.find((x) => x.family === f)?.picture : null;
  return `<span class="bl-cover" aria-hidden="true">${pic ? (P.L.dark ? pic.dark : pic.light) : P.art}</span>`;
};
const topicWord = (t: T, topic: string): string => t(`lb_topic_${topic}`);
const meta = (P: BlogPage, p: BlPost): string => `<p class="bl-meta"><span>${esc(dateOf(P, p.publishedAt ?? 0))}</span><span>${esc(P.L.t("lb_min_read", { n: blReadingMinutes(p.blocks) }))}</span><span class="chip">${esc(P.L.t("lb_sample"))}</span></p>`;
function blCard(P: BlogPage, p: BlPost, big = false): string {
  return `<li class="bl-card${big ? " big" : ""}">${link(`/blog/${p.slug}`, `${cover(P, p)}<span class="bl-cardtext"><span class="bl-topic">${esc(topicWord(P.L.t, p.topic))} · ${esc(P.L.t(`lb_kind_${p.kind}`))}</span><strong>${esc(tx(P, p.title))}</strong><span class="bl-desc">${esc(tx(P, p.description))}</span>${meta(P, p)}</span>`, "bl-cardlink")}</li>`;
}
const cards = (P: BlogPage, ps: BlPost[]): string => (ps.length ? `<ul class="bl-cards">${ps.slice(0, P.shown ?? BV.limits.per_page).map((p) => blCard(P, p)).join("")}</ul>${ps.length > (P.shown ?? BV.limits.per_page) ? `<p class="ws-ctas"><button type="button" class="ws-ghost" data-act="bl:more">${esc(P.L.t("lb_more"))}</button></p>` : ""}`
  : `<div class="bl-empty">${P.art}<p>${esc(P.L.t("lb_none"))}</p>${link("/blog", esc(P.L.t("lb_see_all")), "ws-ghost")}</div>`);
function topicsNav(P: BlogPage, on: string): string {
  const n = (t: BlTopic): number => P.blog.inTopic(t).length;
  const shown = on === "*" ? BL_TOPICS : BL_TOPICS.filter((t) => n(t) > 0 || t === on);       // the topics with posts; the Topics page lists them all
  return `<nav class="bl-topics" aria-label="${esc(P.L.t("lb_topics"))}"><ul data-order="alpha" data-menu="blog:topics">${[["", P.L.t("lb_all"), P.blog.published().length] as const, ...shown.map((t) => [t, topicWord(P.L.t, t), n(t)] as const)]
    .map(([id, w, c]) => `<li data-label="${esc(w)}"${id ? "" : ' data-place="first"'}>${link(id ? `/blog/topics/${id.replace(/_/g, "-")}` : "/blog", `<span>${esc(w)}</span><span class="bl-n">${c}</span>`, `bl-chip${on === id ? " on" : ""}`)}</li>`).join("")}</ul></nav>`;
}
function searchBox(P: BlogPage): string {
  return `<form class="bl-search" role="search" data-act-form="bl:search"><label class="field" for="blQ"><span>${esc(P.L.t("lb_search"))}</span><input type="search" id="blQ" data-in="bl:q" data-recents value="${esc(P.q)}" placeholder="${esc(P.L.t("lb_search_hint"))}" autocomplete="off"></label><button type="button" class="ws-primary" data-act="bl:search">${esc(P.L.t("lb_search_btn"))}</button></form>`;
}
function subscribeHtml(P: BlogPage): string {
  const t = P.L.t, s = P.sub;
  const radio = (v: "every_post" | "weekly", w: string): string => `<label class="bl-opt"><input type="radio" name="blSub" data-act="bl:sub:${v}"${s.choice === v ? " checked" : ""}><span>${esc(t(w))}</span></label>`;
  const why = s.tried && !s.valid ? noticeHtml(t, { level: "error", text: t("lb_sub_need_email"), field: "blEmail", fix: { label: t("lb_sub_email"), focus: "blEmail" } })
    : s.tried && !s.consent ? noticeHtml(t, { level: "error", text: t("lb_sub_need_consent"), fix: { label: t("lb_sub_consent_short"), focus: "blConsent" } }) : "";
  return `<article class="ws-panel bl-sub" id="subscribe"><h2>${esc(t("lb_subscribe"))}</h2><p>${esc(t("lb_sub_about"))}</p>
    <fieldset class="bl-opts"><legend>${esc(t("lb_sub_often"))}</legend>${radio("every_post", "lb_sub_every")}${radio("weekly", "lb_sub_weekly")}</fieldset>
    <fieldset class="bl-opts bl-grid"><legend>${esc(t("lb_sub_topics"))}</legend>${BL_TOPICS.map((x) => `<label class="bl-opt"><input type="checkbox" data-act="bl:subtopic:${x}"${s.topics.includes(x) ? " checked" : ""}><span>${esc(topicWord(t, x))}</span></label>`).join("")}</fieldset>
    ${s.done ? `<p class="ws-soon" role="status">${P.L.icon("ui-check")}<span>${esc(t("lb_sub_done"))}</span></p>` : `${emailFieldHtml({ t }, { id: "blEmail", label: t("lb_sub_email"), text: s.email, submitted: s.tried })}
    <label class="bl-opt bl-consent"><input type="checkbox" id="blConsent" data-act="bl:consent"${s.consent ? " checked" : ""}><span>${esc(t("lb_sub_consent"))}</span></label>${why}
    <p class="ws-ctas"><button type="button" class="ws-primary" data-act="bl:subscribe" data-needs-email>${esc(t("lb_sub_btn"))}</button></p><p class="bl-meta"><span>${esc(t("lb_sub_note"))}</span></p>`}
    <p class="bl-meta">${link("/blog/newsletter", esc(t("lb_nl_more")))}</p><p class="bl-feeds"><span>${esc(t("lb_feeds"))}</span>${Object.entries(BV.seo.feeds).map(([k, v]) => `<code lang="en" dir="ltr" title="${esc(SITE_ORIGIN + v)}">${esc(k.toUpperCase())}</code>`).join("")}</p></article>`;
}
export function hero(P: BlogPage, trail: [string, string][], title: string, lead: string): string {
  return `<section class="ws-hero bl-hero"><div class="ws-wrap"><div class="ws-herotext">${crumbs(P.L, trail)}${eyebrow(P.L.emblem, P.L.t("lb_eyebrow"))}<h1 class="ws-display">${esc(title)}</h1><p class="ws-lead">${esc(lead)}</p></div></div></section>`;
}
export function blogHomeHtml(P: BlogPage): string {
  const t = P.L.t, all = P.blog.published(), found = P.q.trim() ? P.blog.search(P.q) : null, feat = all.find((p) => p.featured);
  const list = found ? `<h2 class="bl-h2">${esc(t("lb_results"))}</h2>${found.length ? cards(P, found) : `<div class="bl-empty">${P.art}<p>${esc(t("lb_no_results"))}</p><button type="button" class="ws-ghost" data-act="bl:clear">${esc(t("lb_see_all"))}</button></div>`}`
    : `${feat ? `<h2 class="bl-h2">${esc(t("lb_featured"))}</h2><ul class="bl-cards one">${blCard(P, feat, true)}</ul>` : ""}<h2 class="bl-h2">${esc(t("lb_latest"))}</h2>${cards(P, all.filter((p) => p !== feat))}`;
  return `${hero(P, [["/", t("ws_home")], ["/blog", "LynkBlog"]], "LynkBlog", t("lb_lead"))}${reveal(`${searchBox(P)}${topicsNav(P, "")}${list}`)}${reveal(subscribeHtml(P))}`;
}
export function blogTopicHtml(P: BlogPage, topic: BlTopic): string {
  const t = P.L.t, w = topicWord(t, topic);
  return `${hero(P, [["/", t("ws_home")], ["/blog", "LynkBlog"], [`/blog/topics/${topic.replace(/_/g, "-")}`, w]], w, t("lb_lead"))}${reveal(`${topicsNav(P, topic)}${cards(P, P.blog.inTopic(topic))}`)}${reveal(subscribeHtml(P))}`;
}
export function blogTopicsHtml(P: BlogPage): string {
  const t = P.L.t;
  return `${hero(P, [["/", t("ws_home")], ["/blog", "LynkBlog"], ["/blog/topics", t("lb_topics")]], t("lb_topics"), t("lb_lead"))}${reveal(topicsNav(P, "*"))}`;
}
/** Our own drawing: a product's picture, else the blog's. */
function blPicture(P: BlogPage, id: string): string { const p = P.site.products.find((x) => `product-${x.family.replace(/_/g, "-")}` === id)?.picture; return p ? (P.L.dark ? p.dark : p.light) : P.art; }
/** A text with its marks drawn: bold, italic and links; a link to another website only where the page may draw one. */
export function blInl(P: BlogPage, s: string): string {
  return blMarks(s).map((x) => x.m === "link" ? (x.href.startsWith("/") ? link(x.href, esc(x.text)) : P.out ? P.out(x.href, x.text) : `${esc(x.text)} <code lang="en" dir="ltr">${esc(x.href.replace(/^https:\/\//, ""))}</code>`) : x.m === "bold" ? `<strong>${esc(x.text)}</strong>` : x.m === "italic" ? `<em>${esc(x.text)}</em>` : esc(x.text)).join("");
}
/** One part of a post on the page. Live facts are read from the registers now, never typed: a price from billing, a count. */
export function blockHtml(P: BlogPage, b: BlBlock): string {
  const t = P.L.t;
  switch (b.k) {
    case "heading": return b.level === 2 ? `<h2 id="${esc(blSlug(b.text) || "part")}">${esc(tx(P, b.text))}</h2>` : `<h3>${esc(tx(P, b.text))}</h3>`;
    case "paragraph": return `<p>${blInl(P, tx(P, b.text))}</p>`;
    case "list": return `<ul>${b.items.map((i) => `<li>${blInl(P, tx(P, i))}</li>`).join("")}</ul>`;
    case "quote": return `<blockquote>${blInl(P, tx(P, b.text))}</blockquote>`;
    case "callout": return `<p class="bl-callout ${b.tone}">${P.L.icon(b.tone === "warning" ? "ui-warning" : "ui-info")}<span>${blInl(P, tx(P, b.text))}</span></p>`;
    case "button": return `<p class="ws-ctas">${link(b.href, esc(tx(P, b.text)), "ws-primary")}</p>`;
    case "table": { const [h = [], ...r] = b.rows; return `<table class="bl-table"><thead><tr>${h.map((c) => `<th scope="col">${blInl(P, tx(P, c))}</th>`).join("")}</tr></thead><tbody>${r.map((x) => `<tr>${x.map((c, i) => `<td data-tier="${esc(blPlain(tx(P, h[i] ?? "")))}">${blInl(P, tx(P, c))}</td>`).join("")}</tr>`).join("")}</tbody></table>`; }
    case "image": return `<figure class="bl-figure">${blPicture(P, b.visual)}<figcaption class="bl-alt">${esc(tx(P, b.alt))}</figcaption></figure>`;
    case "code": return `<pre class="bl-code" lang="en" dir="ltr"><code>${esc(b.text)}</code></pre>`;
    case "divider": return `<hr>`;
    case "product": {
      const p = P.site.products.find((x) => x.family === b.family); if (!p) return "";
      const nm = forFamily(p.family) ?? p.name, ic = iconOf(nm);
      return `<aside class="bl-product">${ic ? `<span class="ws-mark" aria-hidden="true">${P.L.icon(ic)}</span>` : ""}<span class="bl-pname"><strong>${esc(p.name)}</strong><span>${esc(plainOf(nm, t))}</span></span>${link(p.page, esc(t("lb_open_product", { name: p.name })), "ws-ghost")}</aside>`;
    }
    case "fact": {
      const v = blFactValue(b, P.blog.facts); if (!v) return "";
      if (v.kind === "price") { const p = P.site.products.find((x) => x.family === v.family); return `<p class="bl-fact">${P.L.icon("ui-check")}<span><strong>${esc(p?.name ?? "")} ${esc(t(BL_TIERS[v.tier] ?? "lb_tier_free"))}</strong> · ${esc(v.cents === 0 ? t("lb_free") : t("lb_price", { price: usd(v.cents, P.L.locale) }))}</span></p>`; }
      return `<p class="bl-fact">${P.L.icon("ui-check")}<span><strong>${esc(t(`lb_fact_${b.fact}`, { n: new Intl.NumberFormat(P.L.locale).format(v.n) }))}</strong></span></p>`;
    }
  }
}
export function blogPostHtml(P: BlogPage, slug: string): string {
  const t = P.L.t, r = P.blog.resolve(slug), p = r.post;
  if (!p) return `${hero(P, [["/", t("ws_home")], ["/blog", "LynkBlog"]], "LynkBlog", t(r.redirect ? "lb_gone" : "lb_none"))}${reveal(`<p>${link(r.redirect ?? "/blog", esc(t("lb_see_all")), "ws-ghost")}</p>`)}`;
  const toc = blToc(p.blocks), last = p.corrections.at(-1);
  const note = translated(P) ? `<p class="bl-tr" role="note">${P.L.icon("ui-globe")}<span>${esc(t("lb_translated"))}</span><button type="button" class="ws-ghost" data-act="bl:orig">${esc(t("lb_original"))}</button></p>`
    : P.original && P.L.lang !== "en" ? `<p class="bl-tr" role="note"><button type="button" class="ws-ghost" data-act="bl:orig">${esc(t("lb_in_mine"))}</button></p>` : "";
  const head = `<section class="ws-hero bl-hero bl-posthero"><div class="ws-wrap"><div class="ws-herotext">${crumbs(P.L, [["/", t("ws_home")], ["/blog", "LynkBlog"], [`/blog/topics/${p.topic.replace(/_/g, "-")}`, topicWord(t, p.topic)]])}
    ${eyebrow(P.L.emblem, `${topicWord(t, p.topic)} · ${t(`lb_kind_${p.kind}`)}`)}<h1 class="ws-display" ${P.original ? 'lang="en" dir="ltr"' : ""}>${esc(tx(P, p.title))}</h1><p class="ws-lead">${esc(tx(P, p.description))}</p>
    <p class="bl-meta"><span>${esc(t("lb_by", { name: author(P, p) }))}</span><span>${esc(t("lb_published", { date: dateOf(P, p.publishedAt ?? 0) }))}</span>${last ? `<span>${esc(t("lb_updated", { date: dateOf(P, last.at) }))}</span>` : ""}<span>${esc(t("lb_min_read", { n: blReadingMinutes(p.blocks) }))}</span><span class="chip">${esc(t("lb_sample"))}</span></p>${note}</div></div></section>`;
  const contents = toc.length >= 2 ? `<nav class="bl-toc" aria-label="${esc(t("lb_contents"))}"><h2>${esc(t("lb_contents"))}</h2><ol data-order="fixed" data-why="steps">${toc.map((x) => `<li><a href="#${esc(x.anchor)}" data-toc="${esc(x.anchor)}">${esc(tx(P, x.text))}</a></li>`).join("")}</ol></nav>` : "";
  const body = `<article class="bl-body"${P.original ? ' lang="en" dir="ltr"' : ""}>${p.blocks.map((b) => blockHtml(P, b)).join("")}</article>`;
  const fixes = p.corrections.length ? `<section class="bl-fixes"><h2>${esc(t("lb_corrections"))}</h2><ul>${p.corrections.map((c) => `<li><strong>${esc(dateOf(P, c.at))}</strong> ${esc(c.note)}</li>`).join("")}</ul></section>` : "";
  const v = P.voted[p.slug];
  const helpful = `<section class="bl-box"><h2>${esc(t("lb_helpful"))}</h2>${v === undefined ? `<p class="ws-ctas"><button type="button" class="ws-ghost" data-act="bl:vote:yes">${esc(t("lb_yes"))}</button><button type="button" class="ws-ghost" data-act="bl:vote:no">${esc(t("lb_no"))}</button></p>` : `<p role="status">${esc(t("lb_thanks"))}</p>`}</section>`;
  const a = P.asked && P.asked.slug === p.slug ? P.asked : null;
  const answer = a ? (a.answer ? `<div class="bl-answer" role="status"><p class="bl-label">${esc(t("lb_ask_from"))}</p><p>${esc(tx(P, a.answer))}</p></div>` : `<div class="bl-answer" role="status"><p>${esc(t("lb_ask_none"))}</p>${link("/support", esc(t("lb_help")), "ws-ghost")}</div>`) : "";
  const ask = `<section class="bl-box"><h2>${esc(t("lb_ask"))}</h2><div class="bl-askrow"><label class="field" for="blAsk"><span>${esc(t("lb_question"))}</span><input type="text" id="blAsk" data-in="bl:ask" value="${esc(a?.q ?? "")}" placeholder="${esc(t("lb_ask_hint"))}" autocomplete="off"></label><button type="button" class="ws-primary" data-act="bl:ask">${esc(t("lb_ask_btn"))}</button></div>${answer}</section>`;
  const share = copyFieldHtml(t, { name: t("lb_copy"), value: `${SITE_ORIGIN}/blog/${p.slug}`, shown: `${SITE_ORIGIN}/blog/${p.slug}`.slice(8) });
  const rel = P.blog.related(p.key), by = P.blog.beside(p.key), step = (o: BlPost | null, w: string): string => (o ? `<li><span class="bl-label">${esc(t(w))}</span>${link(`/blog/${o.slug}`, esc(tx(P, o.title)))}</li>` : ""), beside = by.newer || by.older ? `<nav class="bl-beside" aria-label="${esc(t("lb_latest"))}"><ul data-order="fixed" data-why="time_size">${step(by.newer, "lb_newer")}${step(by.older, "lb_older")}</ul></nav>` : "";
  return `${head}${reveal(`<div class="bl-post">${contents}<div class="bl-main">${body}${fixes}${share}${beside}<div class="bl-split">${helpful}${ask}</div></div></div>`)}${rel.length ? reveal(`<h2 class="bl-h2">${esc(t("lb_related"))}</h2>${cards(P, rel)}`) : ""}${reveal(subscribeHtml(P))}`;
}
/** The page for a blog address, or null when the address is not the blog's. */
export function blogPageHtml(P: BlogPage, path: string): string | null {
  if (path === "/blog") return blogHomeHtml(P);
  if (path === "/blog/topics") return blogTopicsHtml(P);
  const tm = /^\/blog\/topics\/([a-z-]+)$/.exec(path);
  if (tm) { const id = tm[1]!.replace(/-/g, "_") as BlTopic; return BL_TOPICS.includes(id) ? blogTopicHtml(P, id) : null; }
  const pm = /^\/blog\/([a-z0-9-]+)$/.exec(path);
  return pm ? blogPostHtml(P, pm[1]!) : null;
}
/** What search engines read for a blog page: the post's own title and description, its BlogPosting data and address. */
export function blogFacts(P: BlogPage, path: string): { title: string; description: string; canonical: string; data: Record<string, unknown> | null } | null {
  const t = P.L.t, pm = /^\/blog\/([a-z0-9-]+)$/.exec(path), p = pm ? P.blog.resolve(pm[1]!).post : null;
  if (p) return { title: tx(P, p.title), description: tx(P, p.description), canonical: `${SITE_ORIGIN}/blog/${p.slug}`, data: P.blog.data(p.key, SITE_ORIGIN, author(P, p)) };
  if (path.startsWith("/blog")) return { title: "LynkBlog", description: t("lb_lead"), canonical: `${SITE_ORIGIN}${path}`, data: { "@context": "https://schema.org", "@type": "Blog", name: "LynkBlog", url: `${SITE_ORIGIN}/blog`, publisher: { "@type": "Organization", name: "LynkOmni" } } };
  return null;
}
/** The website's actions on blog pages; true when the page changed. */
export function blogAct(P: BlogPage, path: string, a: string): boolean {
  const [k = "", v = "", x = ""] = a.split(":");
  if (k !== "bl") return false;
  const slug = /^\/blog\/([a-z0-9-]+)$/.exec(path)?.[1] ?? "", post = P.blog.resolve(slug).post;
  if (v === "orig") P.original = !P.original;
  else if (v === "vote" && post && P.voted[post.slug] === undefined) { P.voted[post.slug] = x === "yes"; P.blog.helpful(post.key, "this-device", x === "yes"); }
  else if (v === "ask" && post && P.asked?.q.trim()) P.asked = { ...P.asked, slug: post.slug, answer: P.blog.ask(post.key, P.asked.q) };
  else if (v === "sub" && (x === "every_post" || x === "weekly")) P.sub.choice = x;
  else if (v === "subtopic" && BL_TOPICS.includes(x as BlTopic)) P.sub.topics = P.sub.topics.includes(x as BlTopic) ? P.sub.topics.filter((y) => y !== x) : [...P.sub.topics, x as BlTopic];
  else if (v === "consent") P.sub.consent = !P.sub.consent;
  else if (v === "subscribe") { P.sub.tried = true; P.sub.done = P.sub.valid && P.sub.consent; }   // the address and consent go through LynkLetter's double opt-in (catalog/automations.v1.json newsletter-double-opt-in)
  else if (v === "clear") P.q = "";
  else if (v === "more") P.shown = (P.shown ?? BV.limits.per_page) + BV.limits.per_page;
  else if (v === "search") { /* the typed words are already kept */ }
  else return false;
  return true;
}
/** Typing on blog pages is kept without drawing again. */
export function blogInput(P: BlogPage, path: string, key: string, value: string): void {
  if (key === "bl:q") P.q = value;
  else if (key === "bl:ask") { const slug = /^\/blog\/([a-z0-9-]+)$/.exec(path)?.[1] ?? ""; P.asked = { slug, q: value, answer: P.asked?.slug === slug ? P.asked.answer : null }; if (P.asked) P.asked.answer = null; }
}
