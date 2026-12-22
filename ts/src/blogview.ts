/** LynkBlog on screen (owner 2026-12-17; catalog/blog.v1.json, engine ts/src/bloglive.ts). Two places draw from here and nowhere
 *  else: the public blog on lynkomni.com/blog (home, topics, search, a post with its live facts, table of contents, corrections,
 *  Translated from English with the original one tap away, Was this helpful?, Ask about this post, Copy link, Read next, email
 *  subscription and the feeds) and the staff desk at staff.lynkomni.com/blog (posts by state, the editor with its parts, live checks,
 *  LynkAssist's labelled drafts, review and claims approval, schedule and publish, corrections, archive, the email subscribers and
 *  digest, reading figures with groups under 5 hidden, the automations and the audit log). Words lb_ live in web/blog. The two
 *  sample posts are written in the words of web/blog, so a reader sees them in their own language exactly as a machine-translated
 *  post appears, labelled, with the English original one tap away. Pages are plain strings (no DOM). */
import { BLOG } from "./blog.generated.js";
import { LiveBlog, blReadingMinutes, blToc, blFactValue, blSlug, blChecks, blNeedsClaims } from "./bloglive.js";
import type { BlBlock, BlPost, BlogFacts, BlProblem, BlStaff, BlTopic, BlSubscriber, BlState, BlKind } from "./bloglive.js";
import { esc } from "./shell.js";
import { LETTER } from "./letter.generated.js";
import { ltChecks } from "./letterlive.js";
import type { LiveLetter, LtIssue } from "./letterlive.js";
import { usd, link, eyebrow, crumbs, reveal, SITE_ORIGIN } from "./site.js";
import type { SiteData, SiteLook } from "./site.js";
import { forFamily, plainOf, iconOf } from "./names.js";
import { emailFieldHtml } from "./emailfield.js";
import { noticeHtml } from "./errorbox.js";
import { hintFor } from "./hints.js";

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
  original: boolean; q: string; asked: { slug: string; q: string; answer: string | null } | null; voted: Record<string, boolean>;
  copied: string; sub: { choice: "every_post" | "weekly"; topics: BlTopic[]; done: boolean; email: string; valid: boolean; consent: boolean; tried: boolean };
}
let EN_KEYS: Map<string, string> | null = null;
/** A post's text in the reader's language: the sample posts' English text is found in web/blog and shown translated; a reader who
 *  chose the original sees the English. A staff-written post is shown as written (a real one through services/translation.run). */
function tx(P: BlogPage, s: string): string {
  if (P.original || P.L.lang === "en") return s;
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
const cards = (P: BlogPage, ps: BlPost[]): string => (ps.length ? `<ul class="bl-cards">${ps.map((p) => blCard(P, p)).join("")}</ul>`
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
    <p class="bl-feeds"><span>${esc(t("lb_feeds"))}</span>${Object.entries(BV.seo.feeds).map(([k, v]) => `<code lang="en" dir="ltr" title="${esc(SITE_ORIGIN + v)}">${esc(k.toUpperCase())}</code>`).join("")}</p></article>`;
}
function hero(P: BlogPage, trail: [string, string][], title: string, lead: string): string {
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
/** One part of a post on the page. Live facts are read from the registers now, never typed: a price from billing, a count. */
function blockHtml(P: BlogPage, b: BlBlock): string {
  const t = P.L.t;
  switch (b.k) {
    case "heading": return b.level === 2 ? `<h2 id="${esc(blSlug(b.text) || "part")}">${esc(tx(P, b.text))}</h2>` : `<h3>${esc(tx(P, b.text))}</h3>`;
    case "paragraph": return `<p>${esc(tx(P, b.text))}</p>`;
    case "list": return `<ul>${b.items.map((i) => `<li>${esc(tx(P, i))}</li>`).join("")}</ul>`;
    case "quote": return `<blockquote>${esc(tx(P, b.text))}</blockquote>`;
    case "callout": return `<p class="bl-callout ${b.tone}">${P.L.icon(b.tone === "warning" ? "ui-warning" : "ui-info")}<span>${esc(tx(P, b.text))}</span></p>`;
    case "image": return `<figure class="bl-figure">${P.art}<figcaption class="bl-alt">${esc(tx(P, b.alt))}</figcaption></figure>`;
    case "code": return `<pre class="bl-code" lang="en" dir="ltr"><code>${esc(b.text)}</code></pre>`;
    case "divider": return `<hr>`;
    case "product": {
      const p = P.site.products.find((x) => x.family === b.family); if (!p) return "";
      const nm = forFamily(p.family) ?? p.name, ic = iconOf(nm);
      return `<aside class="bl-product">${ic ? `<span class="ws-mark" aria-hidden="true">${P.L.icon(ic)}</span>` : ""}<span class="bl-pname"><strong>${esc(p.name)}</strong><span>${esc(plainOf(nm, t))}</span></span>${link(p.page, esc(t("lb_open_product", { name: p.name })), "ws-ghost")}</aside>`;
    }
    case "fact": {
      const v = blFactValue(b, P.blog.facts); if (!v) return "";
      if (v.kind === "price") { const p = P.site.products.find((x) => x.family === v.family); return `<p class="bl-fact">${P.L.icon("ui-check")}<span><strong>${esc(p?.name ?? "")} ${esc(t(`ws_tier_${v.tier}`))}</strong> · ${esc(v.cents === 0 ? t("lb_free") : t("lb_price", { price: usd(v.cents, P.L.locale) }))}</span></p>`; }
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
  const share = `<p class="ws-ctas"><button type="button" class="ws-ghost" data-act="bl:copy">${P.L.icon("ui-copy")}<span>${esc(t(P.copied === p.slug ? "lb_copied" : "lb_copy"))}</span></button></p>`;
  const rel = P.blog.related(p.key);
  return `${head}${reveal(`<div class="bl-post">${contents}<div class="bl-main">${body}${fixes}${share}<div class="bl-split">${helpful}${ask}</div></div></div>`)}${rel.length ? reveal(`<h2 class="bl-h2">${esc(t("lb_related"))}</h2>${cards(P, rel)}`) : ""}${reveal(subscribeHtml(P))}`;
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
  else if (v === "copy" && post) { P.copied = post.slug; void navigator.clipboard?.writeText(`${SITE_ORIGIN}/blog/${post.slug}`).catch(() => undefined); }
  else if (v === "sub" && (x === "every_post" || x === "weekly")) P.sub.choice = x;
  else if (v === "subtopic" && BL_TOPICS.includes(x as BlTopic)) P.sub.topics = P.sub.topics.includes(x as BlTopic) ? P.sub.topics.filter((y) => y !== x) : [...P.sub.topics, x as BlTopic];
  else if (v === "consent") P.sub.consent = !P.sub.consent;
  else if (v === "subscribe") { P.sub.tried = true; P.sub.done = P.sub.valid && P.sub.consent; }   // the address and consent go through LynkLetter's double opt-in (catalog/automations.v1.json newsletter-double-opt-in)
  else if (v === "clear") P.q = "";
  else if (v === "search") { /* the typed words are already kept */ }
  else return false;
  return true;
}
/** Typing on blog pages is kept without drawing again. */
export function blogInput(P: BlogPage, path: string, key: string, value: string): void {
  if (key === "bl:q") P.q = value;
  else if (key === "bl:ask") { const slug = /^\/blog\/([a-z0-9-]+)$/.exec(path)?.[1] ?? ""; P.asked = { slug, q: value, answer: P.asked?.slug === slug ? P.asked.answer : null }; if (P.asked) P.asked.answer = null; }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The staff desk at staff.lynkomni.com/blog

export type DeskTab = "posts" | "review" | "letter" | "figures" | "log";
export interface DeskForm { title: string; description: string; slug: string; kind: BlKind; topic: BlTopic; blocks: BlBlock[] }
export interface Desk {
  t: T; en: T; icon: (id: string) => string; locale: string; blog: LiveBlog; site: SiteData; me: string; now: number;
  tab: DeskTab; open: string | null; form: DeskForm | null; reason: string; note: string; when: string; drafts: Record<string, string[]>;
  subs: BlSubscriber[]; msg: { level: "success" | "error" | "info" | "warning"; text: string } | null; addKind: BlBlock["k"];
  /** LynkLetter's issues and readers (ts/src/letterlive.ts), with the issue open in the Email tab. */
  letter?: { lt: LiveLetter; open: string | null };
}
export const deskForm = (p: BlPost): DeskForm => ({ title: p.title, description: p.description, slug: p.slug, kind: p.kind, topic: p.topic, blocks: JSON.parse(JSON.stringify(p.blocks)) as BlBlock[] });
const stateChip = (D: Desk, s: BlState): string => `<span class="chip bl-st ${s}">${esc(D.t(`lb_state_${s}`))}</span>`;
const nameOfStaff = (D: Desk, id: string): string => D.blog.staff.find((s) => s.id === id)?.name ?? id;
const dday = (D: Desk, ms: number): string => { try { return new Intl.DateTimeFormat(D.locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(ms); } catch { return new Date(ms).toISOString(); } };
function deskList(D: Desk, ps: BlPost[]): string {
  if (!ps.length) return `<p class="bl-none">${esc(D.t("lb_none"))}</p>`;
  return `<ul class="bl-rows">${ps.map((p) => `<li><button type="button" class="bl-row" data-act="bd:open:${p.key}"><span class="bl-rowt"><strong>${esc(p.title)}</strong><span>${esc(D.t(`lb_kind_${p.kind}`))} · ${esc(D.t(`lb_topic_${p.topic}`))} · ${esc(nameOfStaff(D, p.writer))}</span></span>${stateChip(D, p.state)}</button></li>`).join("")}</ul>`;
}
function blockEditor(D: Desk, b: BlBlock, i: number, n: number, locked: boolean): string {
  const t = D.t, dis = locked ? ' disabled data-why="shown"' : "";   // the post's state chip beside the heading says why it is locked
  const area = (val: string): string => `<label class="field" for="blB${i}"><span>${esc(t("lb_text"))}</span><textarea id="blB${i}" data-in="bd:block:${i}" rows="3" placeholder="${esc(t("lb_hint_text"))}"${dis} data-draft>${esc(val)}</textarea></label>`;
  let inner = "";
  if (b.k === "heading" || b.k === "paragraph" || b.k === "quote" || b.k === "callout" || b.k === "code") inner = area(b.text);
  else if (b.k === "list") inner = area(b.items.join("\n"));
  else if (b.k === "image") inner = `<label class="field" for="blA${i}"><span>${esc(t("lb_alt"))}</span><input type="text" id="blA${i}" data-in="bd:alt:${i}" value="${esc(b.alt)}" placeholder="${esc(t("lb_s_alt"))}"${dis}></label>`;
  else if (b.k === "product") inner = `<label class="field"><span>${esc(t("lb_block_product"))}</span><select data-in="bd:family:${i}"${dis}>${D.site.products.map((p) => `<option value="${esc(p.family)}"${p.family === b.family ? " selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>`;
  else if (b.k === "fact") inner = `<label class="field"><span>${esc(t("lb_block_fact"))}</span><select data-in="bd:fact:${i}"${dis}>${[...BV.facts].map((f) => `<option value="${f}"${f === b.fact ? " selected" : ""}>${esc(f === "price" ? t("lb_price", { price: "…" }) : t(`lb_fact_${f}`, { n: "…" }))}</option>`).join("")}</select></label>`;
  const tools = locked ? "" : `<span class="bl-tools"><button type="button" class="btn ghost" data-act="bd:up:${i}"${i === 0 ? " disabled" : ""}>${esc(t("lb_up"))}</button><button type="button" class="btn ghost" data-act="bd:down:${i}"${i === n - 1 ? " disabled" : ""}>${esc(t("lb_down"))}</button><button type="button" class="btn ghost" data-act="bd:remove:${i}">${esc(t("lb_remove"))}</button></span>`;
  return `<li class="bl-block" id="blk-${i}" tabindex="-1"><div class="bl-blockhead"><strong>${esc(t(`lb_block_${b.k}`))}</strong>${tools}</div>${inner}</li>`;
}
function checksHtml(D: Desk, ps: BlProblem[]): string {
  if (!ps.length) return `<p class="bl-ok">${D.icon("ui-check")}<span>${esc(D.t("lb_checks_ok"))}</span></p>`;
  return `<ul class="bl-checks">${ps.map((x) => `<li class="${x.level}">${D.icon(x.level === "error" ? "ui-warning" : "ui-info")}<span>${esc(D.t(`lb_chk_${x.check}`))}</span>${x.block !== null ? `<button type="button" class="btn ghost" data-act="bd:goto:${x.block}">${esc(D.t("lb_fix"))}</button>` : ""}</li>`).join("")}</ul>`;
}
function actionsHtml(D: Desk, p: BlPost): string {
  const t = D.t, role = D.blog.staff.find((s) => s.id === D.me)?.role ?? "support", R = BV.roles[role], st = p.state;
  const b = (act: string, word: string, ghost = false): string => `<button type="button" class="btn${ghost ? " ghost" : ""}" data-act="${act}">${esc(t(word))}</button>`;
  const out: string[] = [];
  if ((st === "draft" || st === "changes_asked") && R.edits) out.push(b("bd:save", "lb_save", true), b("bd:submit", "lb_submit"));
  if (st === "in_review" && R.approves) out.push(b("bd:approve", "lb_approve"));
  if (st === "in_review" && R.claims && blNeedsClaims(p)) out.push(b("bd:claims", "lb_approve_claims"));
  if (st === "in_review" && (R.approves || R.claims)) out.push(`<label class="field" for="blReason"><span>${esc(t("lb_reason"))}</span><input type="text" id="blReason" data-in="bd:reason" value="${esc(D.reason)}" placeholder="${esc(t("lb_hint_reason"))}"></label>`, b("bd:back", "lb_send_back", true));
  if (st === "approved" && R.publishes) out.push(`<label class="field" for="blWhen"><span>${esc(t("lb_when"))}</span><input type="datetime-local" id="blWhen" data-in="bd:when" value="${esc(D.when)}" placeholder="${esc(hintFor("when", t, D.locale))}"></label>`, b("bd:schedule", "lb_schedule", true), b("bd:publish", "lb_publish"));
  if (st === "scheduled" && R.publishes) out.push(b("bd:unschedule", "lb_unschedule", true), b("bd:publish", "lb_publish"));
  if (st === "published" && R.edits && !p.pending) out.push(`<label class="field" for="blNote"><span>${esc(t("lb_note"))}</span><input type="text" id="blNote" data-in="bd:note" value="${esc(D.note)}" placeholder="${esc(t("lb_hint_note"))}"></label>`, b("bd:correct", "lb_correct", true));
  if (st === "published" && p.pending && R.approves) out.push(b("bd:approvefix", "lb_approve_correction"));
  if (st === "published" && R.publishes) out.push(b("bd:feature", "lb_feature", true), b("bd:archive", "lb_archive", true));
  return out.length ? `<div class="bl-actions">${out.join("")}</div>` : "";
}
function editorHtml(D: Desk, p: BlPost): string {
  const t = D.t, f = D.form!, locked = !(p.state === "draft" || p.state === "changes_asked" || p.state === "published"), probs = blChecks({ ...p, ...f }, D.blog.posts, D.blog.facts);
  const sel = (key: string, label: string, opts: readonly string[], val: string, word: (o: string) => string): string => `<label class="field"><span>${esc(t(label))}</span><select data-in="bd:${key}"${locked ? ' disabled data-why="shown"' : ""}>${opts.map((o) => `<option value="${o}"${o === val ? " selected" : ""}>${esc(word(o))}</option>`).join("")}</select></label>`;
  const approvals = `<p class="bl-meta">${p.editor ? `<span>${esc(t("lb_approved_by", { name: nameOfStaff(D, p.editor.by) }))}</span>` : `<span>${esc(t("lb_waiting_for", { part: t("lb_part_editor") }))}</span>`}${blNeedsClaims(p) ? (p.claims ? `<span>${esc(t("lb_approved_by", { name: nameOfStaff(D, p.claims.by) }))}</span>` : `<span>${esc(t("lb_waiting_for", { part: t("lb_part_claims") }))}</span>`) : ""}</p>`;
  const sug = Object.entries(D.drafts).map(([k, xs]) => `<div class="bl-sug"><p class="bl-label">${D.icon("ui-bolt")}<span>${esc(t("lb_suggested"))} · ${esc(t(`lb_draft_${k}`))}</span></p><ul>${xs.map((x) => `<li><span>${esc(x)}</span>${(k === "titles" || k === "description") && !locked ? `<button type="button" class="btn ghost" data-act="bd:use:${k === "titles" ? "title" : "description"}:${xs.indexOf(x)}:${k}">${esc(t("lb_use"))}</button>` : ""}</li>`).join("")}</ul></div>`).join("");
  const trs = Object.entries(p.translations);
  return `<section class="bl-editor" aria-labelledby="blEd"><div class="bl-edhead"><button type="button" class="btn ghost" data-act="bd:close">${D.icon("ui-arrow-left")}<span>${esc(t("lb_back"))}</span></button><h2 id="blEd">${esc(p.title)}</h2>${stateChip(D, p.state)}</div>${approvals}
    ${p.state === "published" ? `<p class="bl-meta"><span>${esc(t("lb_published", { date: dday(D, p.publishedAt ?? 0) }))}</span><span><code lang="en" dir="ltr">lynkomni.com/blog/${esc(p.slug)}</code></span></p>` : ""}
    ${p.state === "scheduled" ? `<p class="bl-meta"><span>${esc(t("lb_ok_scheduled"))}</span><span>${esc(dday(D, p.scheduledAt ?? 0))}</span></p>` : ""}
    <div class="bl-fields"><label class="field" for="blTitle"><span>${esc(t("lb_f_title"))}</span><input type="text" id="blTitle" data-in="bd:title" value="${esc(f.title)}" placeholder="${esc(t("lb_hint_title"))}"${locked ? ' disabled data-why="shown"' : ""}></label>
    <label class="field" for="blDesc"><span>${esc(t("lb_f_desc"))}</span><textarea id="blDesc" data-in="bd:description" rows="2" placeholder="${esc(t("lb_hint_desc"))}"${locked ? ' disabled data-why="shown"' : ""} data-draft>${esc(f.description)}</textarea></label>
    <label class="field" for="blSlug"><span>${esc(t("lb_f_slug"))}</span><input type="text" id="blSlug" data-in="bd:slug" value="${esc(f.slug)}" placeholder="${esc(blSlug(t("lb_hint_title")) || "post")}" lang="en" dir="ltr"${locked || p.state === "published" ? ' disabled data-why="shown"' : ""}></label>
    ${sel("kind", "lb_f_kind", BV.kinds, f.kind, (o) => t(`lb_kind_${o}`))}${sel("topic", "lb_f_topic", BL_TOPICS, f.topic, (o) => t(`lb_topic_${o}`))}</div>
    <ol class="bl-blocks">${f.blocks.map((b, i) => blockEditor(D, b, i, f.blocks.length, locked)).join("")}</ol>
    ${locked ? "" : `<div class="bl-add"><label class="field"><span>${esc(t("lb_add"))}</span><select data-in="bd:addkind">${BV.blocks.map((k) => `<option value="${k}"${k === D.addKind ? " selected" : ""}>${esc(t(`lb_block_${k}`))}</option>`).join("")}</select></label><button type="button" class="btn ghost" data-act="bd:add">${esc(t("lb_add"))}</button></div>`}
    <div class="bl-side"><section class="bl-panel"><h3>${esc(t("lb_checks"))}</h3>${checksHtml(D, probs)}</section>
    <section class="bl-panel"><h3>${esc(t("lb_ask_assist"))}</h3><div class="bl-actions">${(["titles", "description", "summary", "outline", "social"] as const).map((k) => `<button type="button" class="btn ghost" data-act="bd:suggest:${k}">${esc(t(`lb_draft_${k}`))}</button>`).join("")}</div>${sug}</section>
    ${trs.length ? `<section class="bl-panel"><h3>${esc(t("lb_languages"))}</h3><ul class="bl-tr-list">${trs.map(([l, s]) => `<li><code lang="en" dir="ltr">${esc(l)}</code><span>${esc(t(`lb_tr_${s}`))}</span></li>`).join("")}</ul></section>` : ""}
    ${p.pending ? `<section class="bl-panel"><h3>${esc(t("lb_correct"))}</h3><p>${esc(p.pending.note)} · ${esc(nameOfStaff(D, p.pending.by))}</p></section>` : ""}</div>
    ${actionsHtml(D, p)}</section>`;
}
function letterHtml(D: Desk): string {
  const t = D.t, hide = (n: number): string => (n < BV.limits.min_group ? t("lb_hidden") : new Intl.NumberFormat(D.locale).format(n));
  const every = D.subs.filter((s) => s.consent && s.choice === "every_post").length, weekly = D.subs.filter((s) => s.consent && s.choice === "weekly").length;
  const dg = D.blog.digest(D.now, D.subs);
  return `<section class="bl-panel"><h2>${esc(t("lb_letter_people"))}</h2><dl class="bl-dl"><dt>${esc(t("lb_letter_every"))}</dt><dd>${esc(hide(every))}</dd><dt>${esc(t("lb_letter_weekly"))}</dt><dd>${esc(hide(weekly))}</dd></dl><p class="bl-meta"><span>${esc(t("lb_letter_rule"))}</span></p></section>
    <section class="bl-panel"><h2>${esc(t("lb_letter_next"))}</h2>${dg ? `<ul class="bl-rows">${dg.posts.map((k) => `<li><span>${esc(D.blog.get(k)?.title ?? "")}</span></li>`).join("")}</ul>` : `<p>${esc(t("lb_letter_none"))}</p>`}</section>
    ${D.letter ? letterIssuesHtml(D, D.letter.lt, D.letter.open) : ""}
    <section class="bl-panel"><h2>${esc(t("lb_draft_social"))}</h2>${D.blog.social.length ? `<ul class="bl-rows">${D.blog.social.map((s) => `<li><span lang="en" dir="ltr">${esc(s.text)}</span></li>`).join("")}</ul>` : `<p>${esc(t("lb_none"))}</p>`}<p class="bl-meta"><span>${esc(t("lb_social_note"))}</span></p></section>`;
}
/** A LynkLetter issue's state word: the blog's words where the state is the same, LynkLetter's own for the rest. */
const ltStateWord = (D: Desk, st: LtIssue["state"]): string => D.t(st === "sending" || st === "sent" || st === "cancelled" ? `lb_lt_is_${st}` : `lb_state_${st}`);
/** LynkLetter in the Email tab: readers by state (each count below 5 hidden), the letters, and the open letter with its checks,
 *  the next step for the signed-in role and its results (no opens: there are none to count). */
function letterIssuesHtml(D: Desk, lt: LiveLetter, open: string | null): string {
  const t = D.t, num = (n: number | null): string => (n === null ? t("lb_hidden") : new Intl.NumberFormat(D.locale).format(n));
  const counts = lt.counts(D.me);
  const readers = counts ? `<section class="bl-panel"><h2>${esc(t("lb_lt_readers"))}</h2><dl class="bl-dl">${LETTER.subscriber_states.map((st) => `<dt>${esc(t(`lb_lt_st_${st}`))}</dt><dd>${esc(num(counts[st]))}</dd>`).join("")}</dl></section>` : "";
  const i = open ? lt.get(open) : undefined;
  if (!i) {
    const rows = lt.issues.length ? `<ul class="bl-rows">${[...lt.issues].reverse().map((x) => `<li><button type="button" class="bl-row" data-act="bd:lt:open:${x.key}"><span class="bl-rowt"><strong>${esc(x.subject)}</strong><span>${esc(t(`lb_lt_list_${x.list}`))}</span></span><span class="chip bl-st ${x.state}">${esc(ltStateWord(D, x.state))}</span></button></li>`).join("")}</ul>` : `<p class="bl-none">${esc(t("lb_none"))}</p>`;
    const make = lt.staff.find((s) => s.id === D.me && LETTER.roles[s.role].writes) && D.blog.published().length ? `<div class="bl-actions"><button type="button" class="btn" data-act="bd:lt:new">${esc(t("lb_lt_new"))}</button></div>` : "";
    return `${readers}<section class="bl-panel"><h2>${esc(t("lb_lt_issues"))}</h2>${make}${rows}</section>`;
  }
  const role = lt.staff.find((s) => s.id === D.me)?.role ?? "support", R = LETTER.roles[role];
  const b = (act: string, word: string, ghost = false): string => `<button type="button" class="btn${ghost ? " ghost" : ""}" data-act="bd:lt:${act}" data-wait>${esc(t(word))}</button>`;
  const acts: string[] = [];
  if (i.state === "draft" && R.writes) acts.push(b("submit", "lb_submit"));
  if (i.state === "in_review" && R.approves) acts.push(b("approve", "lb_approve"));
  if ((i.state === "approved" || i.state === "scheduled") && R.writes) acts.push(b("test", "lb_lt_test", true));
  if ((i.state === "approved" || i.state === "scheduled") && R.sends) acts.push(b("send", "lb_lt_send"));
  const res = lt.results(D.me, i.key);
  const results = res && (i.state === "sending" || i.state === "sent") ? `<section class="bl-panel"><h3>${esc(t("lb_lt_results"))}</h3><dl class="bl-dl"><dt>${esc(t("lb_lt_delivered"))}</dt><dd>${esc(num(res.delivered))}</dd><dt>${esc(t("lb_lt_bounced"))}</dt><dd>${esc(num(res.bounced))}</dd><dt>${esc(t("lb_lt_unsub"))}</dt><dd>${esc(num(res.unsubscribed))}</dd><dt>${esc(t("lb_lt_st_complained"))}</dt><dd>${esc(num(res.complaints))}</dd><dt>${esc(t("lb_lt_visits"))}</dt><dd>${esc(num(res.visitsA))}</dd>${i.subjectB !== null ? `<dt>${esc(t("lb_lt_subject_b"))}</dt><dd>${esc(num(res.visitsB))}</dd>` : ""}</dl>${i.held.length ? `<p class="bl-meta"><span>${esc(t("lb_lt_held", { n: new Intl.NumberFormat(D.locale).format(i.held.length) }))}</span></p>` : ""}<p class="bl-meta"><span>${esc(t("lb_lt_rule"))}</span></p></section>` : "";
  //   a letter's body comes from a post, so its problems are fixed in the post or in the fields above (no Fix button per part).
  const probs = ltChecks(i, D.blog.facts).map((x) => ({ ...x, block: null, check: x.check as never })) as BlProblem[];
  const draft = i.state === "draft" && R.writes, dis = draft ? "" : ' disabled data-why="shown"';
  const fields = `<div class="bl-fields"><label class="field" for="ltSubj"><span>${esc(t("lb_lt_subject"))}</span><input type="text" id="ltSubj" data-in="bd:lt:subject" value="${esc(i.subject)}" placeholder="${esc(t("lb_hint_title"))}"${dis}></label>
    <label class="field" for="ltSubjB"><span>${esc(t("lb_lt_subject_b"))}</span><input type="text" id="ltSubjB" data-in="bd:lt:subjectB" value="${esc(i.subjectB ?? "")}" placeholder="${esc(t("lb_hint_title"))}"${dis}></label>
    <label class="field" for="ltPre"><span>${esc(t("lb_lt_preheader"))}</span><input type="text" id="ltPre" data-in="bd:lt:preheader" value="${esc(i.preheader)}" placeholder="${esc(t("lb_hint_desc"))}"${dis}></label>
    <label class="field"><span>${esc(t("lb_lt_list"))}</span><select data-in="bd:lt:list"${dis}>${LETTER.lists.map((l) => `<option value="${l}"${l === i.list ? " selected" : ""}>${esc(t(`lb_lt_list_${l}`))}</option>`).join("")}</select></label></div>`;
  if (draft) acts.unshift(b("save", "lb_save", true));
  return `${readers}<section class="bl-editor" aria-labelledby="ltEd"><div class="bl-edhead"><button type="button" class="btn ghost" data-act="bd:lt:close">${D.icon("ui-arrow-left")}<span>${esc(t("lb_lt_back"))}</span></button><h2 id="ltEd">${esc(i.subject)}</h2><span class="chip bl-st ${i.state}">${esc(ltStateWord(D, i.state))}</span></div>
    <p class="bl-meta"><span>${esc(t(`lb_lt_list_${i.list}`))}</span>${i.approvedBy ? `<span>${esc(t("lb_approved_by", { name: nameOfStaff(D, i.approvedBy) }))}</span>` : ""}${i.subjectB !== null ? `<span>${esc(t("lb_lt_subject_b"))}: ${esc(i.subjectB)}</span>` : ""}</p>
    ${fields}<div class="bl-side"><section class="bl-panel"><h3>${esc(t("lb_checks"))}</h3>${checksHtml(D, probs)}</section>${results}</div>
    ${acts.length ? `<div class="bl-actions">${acts.join("")}</div>` : ""}</section>`;
}
function figuresHtml(D: Desk): string {
  const t = D.t, f = (n: number | null): string => (n === null ? t("lb_hidden") : new Intl.NumberFormat(D.locale).format(n));
  const rows = D.blog.published().map((p) => { const x = D.blog.figures(p.key); return `<tr><th scope="row">${esc(p.title)}</th><td data-tier="${esc(t("lb_fig_reads"))}">${esc(f(x.reads))}</td><td data-tier="${esc(t("lb_fig_finished"))}">${esc(f(x.finished))}</td><td data-tier="${esc(t("lb_fig_yes"))}">${esc(f(x.yes))}</td><td data-tier="${esc(t("lb_fig_no"))}">${esc(f(x.no))}</td></tr>`; }).join("");
  return `<section class="bl-panel"><h2>${esc(t("lb_tab_figures"))}</h2><table class="bl-table"><thead><tr><th scope="col">${esc(t("lb_f_title"))}</th><th scope="col">${esc(t("lb_fig_reads"))}</th><th scope="col">${esc(t("lb_fig_finished"))}</th><th scope="col">${esc(t("lb_fig_yes"))}</th><th scope="col">${esc(t("lb_fig_no"))}</th></tr></thead><tbody>${rows}</tbody></table><p class="bl-meta"><span>${esc(t("lb_fig_rule"))}</span></p></section>`;
}
function logHtml(D: Desk): string {
  const t = D.t;
  const ev = D.blog.events.slice(-30).reverse().map((e) => `<li><span>${esc(t(`lb_ev_${e.type}`))}</span><span>${esc(D.blog.get(String(e.payload["post"] ?? ""))?.title ?? "")}</span></li>`).join("");
  const au = D.blog.log.slice(-30).reverse().map((l) => `<li><span>${esc(dday(D, l.at))}</span><span>${esc(nameOfStaff(D, l.by === "flow" ? "flow" : l.by))}</span><span lang="en" dir="ltr"><code>${esc(l.what.split(":")[0]!)}</code></span><span>${esc(D.blog.get(l.post)?.title ?? "")}</span></li>`).join("");
  return `<section class="bl-panel"><h2>${esc(t("lb_flow"))}</h2><ul class="bl-log">${ev || `<li>${esc(t("lb_none"))}</li>`}</ul></section><section class="bl-panel"><h2>${esc(t("lb_audit"))}</h2><ul class="bl-log">${au}</ul></section>`;
}
export function deskHtml(D: Desk): string {
  const t = D.t, posts = D.blog.posts;
  const tabs = `<nav class="hub-tabs bl-tabs" aria-label="${esc(t("lb_desk"))}" data-order="alpha" data-menu="blog:desk">${(["posts", "review", "letter", "figures", "log"] as const).map((x) => `<button type="button" class="tab${D.tab === x ? " on" : ""}" aria-current="${D.tab === x ? "page" : "false"}" data-act="bd:tab:${x}">${esc(t(`lb_tab_${x}`))}</button>`).join("")}</nav>`;
  const msg = D.msg ? `<p class="bl-msg ${D.msg.level}" role="status">${D.icon(D.msg.level === "error" ? "ui-warning" : D.msg.level === "success" ? "ui-check" : "ui-info")}<span>${esc(D.msg.text)}</span></p>` : "";
  const p = D.open ? D.blog.get(D.open) : null;
  let body = "";
  if (D.tab === "posts") body = p && D.form ? editorHtml(D, p) : `<div class="bl-actions"><button type="button" class="btn" data-act="bd:new">${esc(t("lb_new"))}</button></div>${deskList(D, posts)}`;
  else if (D.tab === "review") body = deskList(D, posts.filter((x) => x.state === "in_review" || !!x.pending));
  else if (D.tab === "letter") body = letterHtml(D);
  else if (D.tab === "figures") body = figuresHtml(D);
  else body = logHtml(D);
  return `${tabs}${msg}<div class="bl-desk">${body}</div>`;
}

/** The answer word for each LynkLetter step on the desk. */
const LT_OK: Record<string, string> = { new: "lb_ok_saved", save: "lb_ok_saved", submit: "lb_ok_submitted", approve: "lb_ok_approved", test: "lb_lt_ok_tested", send: "lb_lt_ok_sent" };
const LT_WHY: Record<string, string> = { role: "lb_err_role", own_issue: "lb_err_own_issue", checks: "lb_err_checks", state: "lb_err_state", test: "lb_err_test", approval: "lb_err_approval", domain: "lb_err_domain", reason: "lb_err_reason", not_staff: "lb_err_role", test_list: "lb_err_role" };
/** The desk's LynkLetter steps (data-act bd:lt:<step>[:key]); typed fields arrive through letterTyped. Returns the answer to show,
 *  or null for a step that only moves around. */
export function letterAct(D: Desk, step: string, key: string): { ok: boolean; text: string } | null {
  const L = D.letter; if (!L) return null;
  const lt = L.lt, me = D.me, at = D.now;
  if (step === "open") { L.open = key; return null; }
  if (step === "close") { L.open = null; return null; }
  const answer = (r: { ok: boolean; why?: string }, k: string): { ok: boolean; text: string } => ({ ok: r.ok, text: D.t(r.ok ? LT_OK[k]! : LT_WHY[r.why ?? ""] ?? "lb_err_state") });
  if (step === "new") {
    const p = D.blog.published()[0]; if (!p) return answer({ ok: false, why: "state" }, "new");
    const r = lt.create(me, at, { list: "blog", subject: p.title, preheader: p.description.slice(0, LETTER.limits.preheader_max), blocks: JSON.parse(JSON.stringify(p.blocks)) as BlBlock[] });
    if (r.ok) L.open = r.id!;
    return answer(r, "new");
  }
  const i = L.open ? lt.get(L.open) : undefined; if (!i) return null;
  if (step === "save") return answer(lt.edit(me, at, i.key, {}), "save");
  if (step === "submit") return answer(lt.submit(me, at, i.key), "submit");
  if (step === "approve") return answer(lt.review(me, at, i.key, true), "approve");
  if (step === "test") return answer(lt.test(me, at, i.key, lt.testList.filter((s) => s !== me).slice(0, 2).concat(lt.testList.includes(me) ? [me] : [])), "test");
  if (step === "send") return answer(lt.send(me, at, i.key), "send");
  return null;
}
/** Typing in a letter's fields (only a draft takes them; the engine keeps the version and asks for approval again). */
export function letterTyped(D: Desk, field: string, value: string): void {
  const i = D.letter?.open ? D.letter.lt.get(D.letter.open) : undefined;
  if (!i || i.state !== "draft") return;
  if (field === "subject") i.subject = value;
  else if (field === "subjectB") i.subjectB = value.trim() ? value : null;
  else if (field === "preheader") i.preheader = value;
  else if (field === "list" && (LETTER.lists as readonly string[]).includes(value)) i.list = value as LtIssue["list"];
}
