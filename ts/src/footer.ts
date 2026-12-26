import { paymentOptions } from "./payments.js";
import { plainOf } from "./names.js";
import { menuOrder } from "./navigation.js";
/** LynkOmni footer: one model for every site and app. Menus use ecosystem names, copyright is fixed text, the year follows the viewer's
 *  time zone, language and payment methods follow the country pack. Translations are by the system and pass the full translation testing (catalog/translation-quality.v1.json). */
export interface Pack { code: string; name: string; currency: string; tz: string; languages: string[]; providers: string[]; card_networks: string[]; wallets: string[] }
export interface Item { id: string; label: string; href: string; brand?: boolean; plain?: string }
/** `span` marks a list longer than PER_COLUMN links: it may continue into the next column, while a short list always stays
 *  together. All lists flow through balanced columns, so they end level and no space is left empty. Every future column follows. */
export interface Column { id: string; title: string; items: Item[]; span: number }
/** The tallest a footer list may run before it wraps into another sub-column (owner, 9 November 2026: even display, no empty space). */
export const PER_COLUMN = 6;
export const spanFor = (items: number): number => Math.max(1, Math.min(3, Math.ceil(items / PER_COLUMN)));

const T: Record<string, Record<string, string>> = {
  en: { products: "Products", solutions: "Solutions", developers: "Developers", enterprise: "Enterprise & Partners", company: "Company", resources: "Resources", support: "Support",
    social: "Follow Us", download: "Download", payments: "Payment Methods", pricing: "Pricing", merchants: "Merchants & Retail", suppliers: "Suppliers & Marketplace",  currency: "Currency & Crypto", cards: "Business Cards & Spend", entItem: "Enterprise", integrations: "Custom Integrations", partners: "Partner Program", agents: "Become an Agent",
    about: "About Us", leadership: "Leadership", careers: "Careers", newsroom: "Newsroom", investors: "Investors", contact: "Contact", how: "How It Works", trust: "Security & Trust", roadmap: "Roadmap",
    blog: "Blog", brand: "Brand Kit", help: "Help Center", vuln: "Report a Vulnerability",
    appstore: "App Store", gplay: "Google Play", pwa: "Install Web App", terms: "Terms", privacy: "Privacy", cookies: "Cookies", privacy_choices: "Privacy choices", compliance: "Compliance & Licenses", accessibility: "Accessibility",
    language: "Language", region: "Region", tagline: "Run it all. Anywhere. Nonstop.", nlTitle: "Stay in the loop",
    individuals: "Individuals & Freelancers", companies: "Companies", organisations: "Organisations & Non-profits", logoHome: "LynkOmni home",
    move: "Move & Protect",
    people: "People & Service",
    work: "Work & Records",
    nlText: "Product updates, merchant tips and LynkOmni news.", nlEmail: "Email address", nlConsent: "I agree to receive LynkOmni emails and understand I can unsubscribe at any time.",
    pm_mobile_money: "Mobile Money", pm_bank_transfer: "Bank transfer", pm_qr: "QR payment", pm_crypto: "Crypto", follow: "Follow LynkOmni", nlTopics: "Topics", footerLabel: "LynkOmni site links", nlButton: "Subscribe", nlNote: "We will send a confirmation email first. You are not subscribed until you confirm.", tProduct: "Product updates", tMerchant: "Merchant tips", tDev: "Developer updates", tCompany: "Company news" },
  fr: { products: "Produits", solutions: "Solutions", developers: "Développeurs", enterprise: "Entreprises et partenaires", company: "Entreprise", resources: "Ressources", support: "Assistance",
    social: "Suivez-nous", download: "Télécharger", payments: "Moyens de paiement", pricing: "Tarifs", merchants: "Commerçants et distribution", suppliers: "Fournisseurs et marketplace",
    currency: "Devises et crypto", cards: "Cartes et dépenses pro", entItem: "Entreprise", integrations: "Intégrations sur mesure", partners: "Programme partenaires", agents: "Devenir agent",
    about: "À propos", leadership: "Direction", careers: "Carrières", newsroom: "Presse", investors: "Investisseurs", contact: "Contact", how: "Comment ça marche", trust: "Sécurité et confiance", roadmap: "Feuille de route",
    blog: "Blog", brand: "Kit de marque", help: "Centre d'aide", vuln: "Signaler une vulnérabilité",
    appstore: "App Store", gplay: "Google Play", pwa: "Installer l'application web", terms: "Conditions", privacy: "Confidentialité", cookies: "Cookies", compliance: "Conformité et licences", accessibility: "Accessibilité",
    language: "Langue", region: "Région", tagline: "Pilotez tout. Partout. Sans arrêt.", nlTitle: "Restez informé",
    nlText: "Nouveautés produits, conseils pour commerçants et actualités de LynkOmni.", nlEmail: "Adresse e-mail", nlConsent: "J'accepte de recevoir les e-mails de LynkOmni et je sais que je peux me désabonner à tout moment.",
    nlButton: "S'abonner", nlNote: "Nous enverrons d'abord un e-mail de confirmation. Vous n'êtes inscrit qu'après confirmation.", tProduct: "Nouveautés produits", tMerchant: "Conseils commerçants", tDev: "Actualités développeurs", tCompany: "Actualités de l'entreprise" },
  sw: { products: "Bidhaa", solutions: "Suluhisho", developers: "Wasanidi", enterprise: "Biashara kubwa na washirika", company: "Kampuni", resources: "Rasilimali", support: "Msaada",
    social: "Tufuate", download: "Pakua", payments: "Njia za malipo", pricing: "Bei", about: "Kuhusu sisi", leadership: "Uongozi", careers: "Kazi", newsroom: "Habari", investors: "Wawekezaji", contact: "Wasiliana nasi",
    how: "Inavyofanya kazi", trust: "Usalama na uaminifu", roadmap: "Ramani ya maendeleo", blog: "Blogu", brand: "Vifaa vya chapa", help: "Kituo cha msaada", ai: "Msaidizi wa AI",
    vuln: "Ripoti udhaifu wa kiusalama", pwa: "Sakinisha programu ya wavuti", terms: "Masharti", privacy: "Faragha", cookies: "Vidakuzi",
    compliance: "Utiifu na leseni", accessibility: "Ufikiaji", language: "Lugha", region: "Eneo", tagline: "Endesha kila kitu. Popote. Bila kusimama.", nlTitle: "Endelea kupata habari",
    nlText: "Habari za bidhaa, vidokezo kwa wafanyabiashara na habari za LynkOmni.", nlEmail: "Barua pepe", nlConsent: "Nakubali kupokea barua pepe za LynkOmni na ninajua naweza kujiondoa wakati wowote.",
    nlButton: "Jiandikishe", nlNote: "Tutatuma barua pepe ya uthibitisho kwanza. Hujajiandikisha hadi uthibitishe." },
};
export const footerText = (lang: string, key: string): string => T[lang]?.[key] ?? T["en"]![key] ?? key;   // per-string fallback to English
/** The footer words of the app's language packs (web/footer, keys "ft_<key>"), when the app carries them: every interface language. */
export type Words = (key: string) => string | undefined;
const say = (lang: string, words: Words | undefined, key: string): string => words?.(`ft_${key}`) ?? footerText(lang, key);
/** Every key the footer shows, in one list: web/footer/strings.en.json holds exactly these (tests/test_footer_words). */
export const FOOTER_KEYS = Object.keys(T["en"]!);
/** Methods named by a common word (translated); every other method is a provider's own name, written as text. */
/** The generic sample pack: the global view with no country chosen (tools/country_packs.py). */
const SAMPLE_PACK = "XX";
/** LynkOmni Lite (LITE UPDATE, owner 8 December 2026: under Download): the light delivery of the same app; a name, never translated. */
export const LITE_NAME = "LynkOmni Lite";
const GENERIC_METHODS: readonly string[] = ["mobile_money", "bank_transfer", "qr", "crypto"];

/** Fixed text. Never translated, reworded or shortened. */
export const copyright = (year: number): string => `© ${year} CruxOmni Group. All rights reserved. LynkOmni is a product of CruxOmni Group.`;

/** The year in the viewer's own time zone, so it flips to the new year at local midnight and is never cached into a page. */
export function currentYear(now: Date, tz: string): number {
  try { return Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric" }).format(now)); } catch { return now.getUTCFullYear(); }
}
export const shortFooter = (now: Date, tz: string): string => copyright(currentYear(now, tz));

let WORDS: Words | undefined, LANG = "en";
/** A product's short name always travels with its plain word ("LynkAcc (Accounting)") from the names register (catalog/names.v1.json, words in web/names). */
const brand = (id: string, label: string, href: string): Item => ({ id, label, href, brand: true, plain: plainOf(label, (k) => WORDS?.(k) ?? k) });
const txt = (lang: string, id: string, key: string, href: string): Item => ({ id, label: say(lang, WORDS, key), href });

export function columns(lang: string, words?: Words): Column[] {
  WORDS = words; LANG = lang;
  const tt = (k: string): string => say(lang, words, k);
  const cols: Omit<Column, "span">[] = [
    { id: "products", title: tt("products"), items: [brand("suite", "LynkSuite", "/suite"), brand("pos", "LynkPOS", "/pos"), brand("stock", "LynkStock", "/stock"), brand("acc", "LynkAcc", "/accounting"), brand("inv", "LynkInv", "/invoicing"), brand("crm", "LynkCRM", "/crm"), brand("ops", "LynkOps", "/ops"),
      brand("stat", "LynkStat", "/analytics"), brand("grow", "LynkGrow", "/marketing"), brand("rewards", "LynkRewards", "/loyalty"), brand("chat", "LynkChat", "/chat"),
      brand("vcard", "LynkVCard", "/cards"), brand("exchange", "LynkExchange", "/exchange"), brand("assist", "LynkAssist", "/assistant"), txt(lang, "pricing", "pricing", "/pricing")] },
    { id: "move", title: tt("move"), items: [brand("map", "LynkMap", "/map"), brand("motion", "LynkMotion", "/motion"), brand("trace", "LynkTrace", "/tracking"), brand("guard", "LynkGuard", "/guard"),
      brand("sentry", "LynkSentry", "/protection"), brand("cctv", "LynkCCTV", "/cctv"), brand("gate", "LynkGate", "/gate")] },
    { id: "people", title: tt("people"), items: [brand("attend", "LynkAttend", "/attendance"), brand("queue", "LynkQueue", "/queue"), brand("survey", "LynkSurvey", "/survey"), brand("vote", "LynkVote", "/voting"), brand("check", "LynkCheck", "/check"), brand("supportdesk", "LynkSupport", "/support-desk")] },
    { id: "work", title: tt("work"), items: [brand("hr", "LynkHR", "/hr"), brand("project", "LynkProj", "/project"), brand("files", "LynkFiles", "/files"), brand("property", "LynkProperty", "/property"),
      brand("school", "LynkSchool", "/school"), brand("academy", "LynkAcademy", "/academy"), brand("jobs", "LynkJobs", "/jobs")] },
    { id: "solutions", title: tt("solutions"), items: [txt(lang, "merchants", "merchants", "/solutions/merchants"), txt(lang, "suppliers", "suppliers", "/solutions/suppliers"),
      txt(lang, "individuals", "individuals", "/solutions/individuals"), txt(lang, "companies", "companies", "/solutions/companies"), txt(lang, "organisations", "organisations", "/solutions/organisations"),
      brand("booking", "LynkBooking", "/booking"), brand("essential", "LynkEssential", "/essential"), brand("bet", "LynkBet", "/betting"), txt(lang, "currency", "currency", "/exchange"),
      txt(lang, "cards", "cards", "/cards")] },
    { id: "developers", title: tt("developers"), items: [brand("dev", "LynkDev", "/developers"), brand("hub", "LynkHub", "https://app.lynkomni.com/developers"), brand("doc", "LynkDoc", "/developers/docs"), brand("api", "LynkAPI", "/developers/api"),
      brand("sdk", "LynkSDK", "/developers/sdks")] },
    { id: "enterprise", title: tt("enterprise"), items: [txt(lang, "enterprise", "entItem", "/enterprise"), txt(lang, "integrations", "integrations", "/enterprise/integrations"),
      txt(lang, "partners", "partners", "/partners"), txt(lang, "agents", "agents", "/agents")] },
    { id: "company", title: tt("company"), items: [txt(lang, "about", "about", "/about"), txt(lang, "leadership", "leadership", "/about/leadership"), txt(lang, "careers", "careers", "/careers"),
      txt(lang, "newsroom", "newsroom", "/newsroom"), txt(lang, "investors", "investors", "/investors"), txt(lang, "contact", "contact", "/contact")] },
    { id: "resources", title: tt("resources"), items: [txt(lang, "how", "how", "/how-it-works"), txt(lang, "trust", "trust", "/trust"), txt(lang, "roadmap", "roadmap", "/roadmap"),
      brand("blog", "LynkBlog", "/blog"), txt(lang, "brand", "brand", "/brand")] },
    { id: "support", title: tt("support"), items: [txt(lang, "help", "help", "/support"), brand("faq", "LynkFAQ", "/faq"), brand("ai", "LynkAssist", "/assistant"), brand("status", "LynkStatus", "https://status.lynkomni.com"),
      brand("feedback", "LynkFeedback", "/feedback"), brand("safety", "LynkSafety", "/safety"), txt(lang, "vuln", "vuln", "/trust/disclosure")] },
  ];
  return cols.map((c) => ({ ...c, span: spanFor(c.items.length) }));
}
export const SOCIAL = ["linkedin", "x", "facebook", "instagram", "youtube", "tiktok"] as const;   // Snapchat, Pinterest and Threads removed: no audience fit for a merchant and fintech platform; WhatsApp removed completely (owner, 2026-11-25)
/** Official LynkOmni accounts (claimed 2026-11-06 under the name "LynkOmni" on all ten platforms; seven are shown). */
export const SOCIAL_LINKS: Record<(typeof SOCIAL)[number], string> = {
  linkedin: "https://www.linkedin.com/showcase/lynkomni", x: "https://x.com/LynkOmni", facebook: "https://www.facebook.com/LynkOmni",
  instagram: "https://www.instagram.com/lynkomni", youtube: "https://www.youtube.com/@LynkOmni", tiktok: "https://www.tiktok.com/@lynkomni",
};
/** Only methods this country's transactions really use, from the country pack (ts/src/payments.ts). Each is shown as a
 *  LynkOmni method icon plus the provider's name as text; never a copied logo. */
export function paymentMarks(pack: Pack | null): string[] {
  return paymentOptions(pack, !pack || pack.code === SAMPLE_PACK).map((o) => o.id);
}
export function buildFooter(o: { now: Date; pack: Pack | null; lang: string; words?: Words }) {
  const tz = o.pack?.tz ?? "UTC", lang = o.words || T[o.lang] ? o.lang : "en";
  const t = (_l: string, k: string): string => say(lang, o.words, k);
  return {
    lang, region: o.pack ? { code: o.pack.code, name: o.pack.name, currency: o.pack.currency } : null, tagline: t(lang, "tagline"),
    newsletter: { name: "LynkLetter", plain: plainOf("LynkLetter", (k) => o.words?.(k) ?? k), title: t(lang, "nlTitle"), text: t(lang, "nlText"), email: t(lang, "nlEmail"), consent: t(lang, "nlConsent"), button: t(lang, "nlButton"), note: t(lang, "nlNote"), preticked: false, doubleOptIn: true,
      topics: [t(lang, "tProduct"), t(lang, "tMerchant"), t(lang, "tDev"), t(lang, "tCompany")] },
    columns: columns(lang, o.words), social: [...SOCIAL], socialLinks: SOCIAL.map((id) => ({ id, href: SOCIAL_LINKS[id] })), download: [{ id: "appstore", label: t(lang, "appstore") }, { id: "gplay", label: t(lang, "gplay") }, { id: "pwa", label: t(lang, "pwa") }, { id: "lite", label: LITE_NAME }],
    payments: { title: t(lang, "payments"), marks: paymentMarks(o.pack), options: paymentOptions(o.pack, !o.pack || o.pack.code === SAMPLE_PACK).map((x) => ({ ...x, label: GENERIC_METHODS.includes(x.id) ? t(lang, `pm_${x.id}`) : x.label })) },
    labels: { language: t(lang, "language"), region: t(lang, "region"), social: t(lang, "social"), download: t(lang, "download"), topics: t(lang, "nlTopics"), footer: t(lang, "footerLabel"), home: t(lang, "logoHome") },
    legal: { copyright: copyright(currentYear(o.now, tz)), links: [txt(lang, "terms", "terms", "/legal/terms"), txt(lang, "privacy", "privacy", "/legal/privacy"), txt(lang, "cookies", "cookies", "/legal/cookies"), txt(lang, "privacy_choices", "privacy_choices", "/legal/cookies#choices"),
      txt(lang, "compliance", "compliance", "/legal/compliance"), txt(lang, "accessibility", "accessibility", "/legal/accessibility")] },
  };
}

/** The main footer (section 26 A and B) for websites and web apps, drawn from buildFooter. The full LynkOmni logo (brand surface
 *  "web-footer", one artwork per theme: the page shows the one that matches its theme) stands above the tagline. Long lists flow
 *  into sub-columns (Column.span). Payment methods are LynkOmni method icons with the provider's name as text; social channels are
 *  text links (no other company's logo is drawn); the newsletter box is unticked; the copyright line is the fixed text.
 *  `icon` draws a LynkOmni icon by id; `logo` holds the logo artwork for the light and the dark theme. */
/** emailBox is the newsletter's email field, drawn by the shared email part (ts/src/emailfield.ts emailFieldHtml with id
 *  FOOTER_EMAIL_ID; section 4C point 1): the footer never draws its own field. Subscribe stays off until the address is right. */
/** The LynkLetter picture for the newsletter box (visuals spot-newsletter in both themes), when the page carries it. */
export const newsArt = (data: { pictures?: { newsLight?: string; newsDark?: string } }): { light: string; dark: string } | undefined =>
  (data.pictures?.newsLight && data.pictures.newsDark ? { light: decorative(data.pictures.newsLight), dark: decorative(data.pictures.newsDark) } : undefined);
/** A picture shown only for looks (the words beside it say the same): its title and ids are taken out, so the light and the dark
 *  copy never repeat an id on the page and a screen reader does not read it. */
const decorative = (svg: string): string => svg.replace(/<title[^>]*>[\s\S]*?<\/title>/g, "").replace(/\s(?:id|aria-labelledby|aria-describedby)="[^"]*"/g, "").replace(/\srole="img"/g, "");
export const FOOTER_EMAIL_ID = "fnewsEmail";
/** art: the LynkLetter picture (visuals spot-newsletter, both themes); it fills the newsletter box beside the sign-up form, so the
 *  box has no empty space (owner, 29 November 2026). */
/** out draws each link that leaves LynkOmni (the social channels): the page passes ts/src/outlink.ts outLinkHtml, so they open
 *  in a new tab only after the leaving notice (EXTERNAL LINKS, owner 2026-12-08); the footer never draws its own outside link. */
export function mainFooterHtml(f: ReturnType<typeof buildFooter>, esc: (s: string) => string, icon: (id: string) => string, out: (href: string, label: string) => string, logo?: { light: string; dark: string }, emailBox?: (label: string) => string, art?: { light: string; dark: string }, saver?: string): string {
  // MENU ORDER: every list is drawn already in the reader's alphabet, so the page never moves it again after drawing (a moved
  // list costs a second layout on every draw; ts/src/menuorder.ts only checks it).
  const az = <T,>(xs: readonly T[], label: (x: T) => string): T[] => menuOrder(xs.map((x, n) => ({ id: String(n).padStart(5, "0"), label: label(x), x })), f.lang).map((m) => m.x);
  const link = (i: Item): string => `<li><a href="${esc(i.href)}">${i.plain ? `<span class="fname">${esc(i.label)}</span> <span class="fplain">(${esc(i.plain)})</span>` : esc(i.label)}</a></li>`;
  const colsOf = f.columns.map((c) => ({ title: c.title, html: `<section class="fcol" data-span="${c.span}" style="--span:${c.span}" data-label="${esc(c.title)}"><h3>${esc(c.title)}</h3><ul data-order="alpha" data-find="off" data-menu="foot:${esc(c.title)}">${az(c.items, (i) => i.label).map(link).join("")}</ul></section>` }));
  const mark = logo ? `<a class="flogo" href="/" aria-label="${esc(f.labels.home)}"><span class="on-light">${logo.light}</span><span class="on-dark">${logo.dark}</span></a>` : "";
  const SOCIAL_NAMES: Record<string, string> = { linkedin: "LinkedIn", x: "X", facebook: "Facebook", instagram: "Instagram", youtube: "YouTube", tiktok: "TikTok" };
  const social = az(f.socialLinks, (s) => SOCIAL_NAMES[s.id] ?? s.id).map((s) => `<li>${out(s.href, SOCIAL_NAMES[s.id] ?? s.id)}</li>`).join("");
  const pay = az(f.payments.options, (o) => o.label).map((o) => `<li class="fpay"><span class="ic" aria-hidden="true">${icon(o.icon)}</span>${esc(o.label)}</li>`).join("");
  const n = f.newsletter;
  // the newsletter's topics follow the order of the eight groups' labels, sorted with the rest on screen (MENU ORDER)
  const topics = az(n.topics.map((x, i) => ({ x, i })), (o) => o.x).map(({ x, i }) => `<label class="ftopic"><input type="checkbox" name="topic${i}"> ${esc(x)}</label>`).join("");
  // Every list flows into balanced columns beside the newsletter, so the columns end level and nothing is left empty (owner,
  // 29 November 2026); on a narrow footer the newsletter goes below and the lists keep as many columns as fit.
  return `<footer class="mainfoot" role="contentinfo" aria-label="${esc(f.labels.footer)}">
${mark}<p class="ftag">${esc(f.tagline)}</p>${saver ? `<p class="fsaver"><a href="/pricing">${esc(saver)}</a></p>` : ""}<div class="fbody"><div class="fcols" data-order="alpha" data-find="off" data-menu="foot">${az([...colsOf,
{ title: f.payments.title, html: `<section class="fcol" data-span="1" data-label="${esc(f.payments.title)}"><h3>${esc(f.payments.title)}</h3><ul class="fpays" data-order="alpha" data-find="off" data-menu="foot:pay">${pay}</ul></section>` },
{ title: f.labels.social, html: `<section class="fcol" data-span="1" data-label="${esc(f.labels.social)}"><h3>${esc(f.labels.social)}</h3><ul data-order="alpha" data-find="off" data-menu="foot:social">${social}</ul></section>` },
{ title: f.labels.download, html: `<section class="fcol" data-span="1" data-label="${esc(f.labels.download)}"><h3>${esc(f.labels.download)}</h3><ul data-order="alpha" data-find="off" data-menu="foot:download">${az(f.download, (d) => d.label).map((d) => `<li><a href="/download#${esc(d.id)}">${esc(d.label)}</a></li>`).join("")}</ul></section>` }], (c) => c.title).map((c) => c.html).join("\n")}</div>
<div class="fnews" role="group" aria-labelledby="fnewsTitle"><div class="fnews-text"><h3 id="fnewsTitle"><span class="fname">${esc(n.name)}</span> <span class="fplain">(${esc(n.plain)})</span></h3><p class="fnews-title">${esc(n.title)}</p><p>${esc(n.text)}</p>${art ? `<span class="fart" aria-hidden="true"><span class="on-light">${art.light}</span><span class="on-dark">${art.dark}</span></span>` : ""}</div><div class="fnews-form">${emailBox ? emailBox(n.email) : ""}
<fieldset><legend>${esc(f.labels.topics)}</legend><span class="ftopics" data-order="alpha" data-find="off" data-menu="foot:topics">${topics}</span></fieldset><label class="fconsent"><input type="checkbox" required> <span>${esc(n.consent)}</span></label>
<button type="button" data-act="footer:news"${emailBox ? ` data-needs-email="${FOOTER_EMAIL_ID}" disabled` : ""}>${esc(n.button)}</button><p class="fnote">${esc(n.note)}</p></div></div></div>
<div class="flegal"><p class="fcopy">${esc(f.legal.copyright)}</p><ul data-order="alpha" data-find="off" data-menu="foot:legal">${az(f.legal.links, (i) => i.label).map(link).join("")}</ul></div></footer>`;
}
/** The short footer inside apps (section 26 C): one line, the fixed copyright text with the year in the viewer's time zone. */
export const shortFooterHtml = (now: Date, tz: string): string => `<footer class="shortfoot" role="contentinfo"><p>${shortFooter(now, tz)}</p></footer>`;
