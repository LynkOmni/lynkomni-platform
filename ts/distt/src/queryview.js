/** LynkQuery on screen: Home (three things this week), Website, Words, Rankings, Links and rivals, AI answers, Visitors, To approve and Set up (the person's own websites, words and files). Drawn only
 *  here, from the query engines; the same screen fits a phone, a tablet and a computer, by touch, mouse or keys, in light and dark. Words
 *  live in web/query (prefix qy_). The host binds data-qy (act:part) and data-qin (a field's name) and calls draw again. */
import { asciiDigits } from "./codefield.js";
import { QY_AUTO } from "./queryauto.js";
import { QUERY_REG } from "./query.generated.js";
import { qyCheck, qyChecksTotal, qyFacts, qyFirst, qyHealth } from "./querycheck.js";
import { QyClean, qyDemand, qyFault, qyForecast, qyGroups, qyMeaning, qyShows, qyIdeas, qyJoin, qyNorm, qySeason } from "./querywords.js";
import { qyBranchSpots, qyDrop, qyProve, qySeparate, qyVoice } from "./queryrank.js";
import { qyAddress } from "./queryweb.js";
import { qyLetters } from "./querylinks.js";
import { qyMerge, qyMove, qyParts100, qyWordGap } from "./queryrivals.js";
import { qyWouldWin } from "./queryown.js";
import { qySite } from "./queryweb.js";
import { qyLinkRescue, qyLinkingSites, qyListGap, qyLostSites, qyReadLinks } from "./queryown.js";
import { qyTopPages, qyWhatChanged } from "./querynews.js";
import { qyDraftCheck, qyHard, qyWants } from "./queryhard.js";
import { qyHistAll, qyReadHistory, qyTrails } from "./queryhist.js";
import { qyLabelTrail, qySiteList, qyWays, qyWebParts } from "./querysee.js";
import { qhPlain } from "./queryhard.js";
import { qyBandMove, qyCalendar, qyFactsPage, qyFree, qyLearn, qyLinkWords, qyThemes, qyTopicMap } from "./querymore.js";
import { QyLogReader, QyRanges } from "./queryrank.js";
import { qyCarries, qyNamed, qyWrongDesk } from "./querydesk.js";
import { qyAdDraft, qyCopied, qyOldPages, qyPagePlan } from "./querycontent.js";
import { QY_ASKS, qyAsk } from "./queryask.js";
import { LiveQuery, qyGoalState } from "./querylive.js";
import { QS_REVIEWS, qsNear } from "./querysample.js";
import { deliverOutput, outputsHtml } from "./outputs.js";
import { qyFindTable, qyOpenFile, qyReadTable, qySaveFile } from "./queryfile.js";
import { SEND_FILES, SendOut } from "./sendout.js";
import { emailFieldHtml } from "./emailfield.js";
export const QY_PAGES = ["home", "site", "words", "ranks", "links", "answers", "visitors", "approve", "tools", "setup"];
const qvEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A typed amount as whole minor units, or null; never a float. */
const qvCents = (s) => { const m = /^(\d{1,9})(?:[.٫](\d{1,2}))?$/.exec(asciiDigits(s).trim()); return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : null; };
/** An example address nobody owns, the same in every language. */
const QV_SITE = "my-bakery.example", QV_CLIENT = "Hill Bread";
const qvPath = (a) => { try {
    const u = new URL(a);
    return u.pathname + u.search;
}
catch {
    return a;
} };
/** The same line once, with how often it happened. */
const qvSum = (l, num) => { const m = new Map(); for (const x of l) {
    const k = `${x.name}\n${x.text}`, y = m.get(k);
    if (y)
        y.n++;
    else
        m.set(k, { ...x, n: 1 });
} return [...m.values()].map((x) => ({ name: x.name, text: x.n > 1 ? `${x.text} · ×${num(x.n)}` : x.text })); };
/** What a button needs, where it is not "research" (catalog/query.v1.json roles); "read" is for everybody who may see the website. */
const QV_RIGHT = { ...Object.fromEntries(["go", "who", "line", "all", "ask", "find", "sum", "save", "read", "text", "clean", "copied", "mv", "pv", "ss", "themes", "ideas", "sheet", "part", "partup", "partadd", "out", "open", "seen", "hmout"].map((k) => [k, "read"])), ...Object.fromEntries(["yes", "no", "live", "undo", "club", "law", "announce", "hmsave", "hmfine"].map((k) => [k, "approve"])), ...Object.fromEntries(["ai", "aiyes", "aiend", "logkey", "prove", "counter", "siteout", "sitekeep", "everything", "lgend", "gend"].map((k) => [k, "connect"])), ...Object.fromEntries(["askfix", "fact", "factout", "corrected", "draft", "noletter", "letters", "mvwatch", "site"].map((k) => [k, "draft"])), ...Object.fromEntries(["client", "gsdo", "gsout", "clsend", "clout"].map((k) => [k, "clients"])), dryes: "approve", drno: "approve", dropen: "read", accept: "read" };
/** Buttons and boxes that show the same word but do different things also say what they belong to: the row's name, else the card's. What is seen stays. */
export function qvNamed(html) {
    const acts = new Map(), boxes = new Map(), box = /<(?:input|select|textarea) [^>]*?aria-label="([^"]*)"/g;
    for (const m of html.matchAll(/<button ([^>]*)>([^<]+)<\/button>/g)) {
        const a = /data-qy="([^"]*)"/.exec(m[1])?.[1];
        if (a !== undefined && !m[1].includes("aria-label"))
            (acts.get(m[2]) ?? acts.set(m[2], new Set()).get(m[2])).add(a);
    }
    for (const m of html.matchAll(box))
        boxes.set(m[1], (boxes.get(m[1]) ?? 0) + 1);
    let card = "", row = null, inRow = false;
    const own = (x) => `${x}: ${(row ?? card).replace(/"/g, "&quot;")}`;
    return html.replace(/<h2>([^<]*)<\/h2>|(<li[^>]*>)|(<\/li>)|<b>((?:(?!<\/b>)[\s\S])*)<\/b>|<button ([^>]*)>([^<]+)<\/button>|(<(?:input|select|textarea) [^>]*?aria-label=")([^"]*)"/g, (all, h, li, end, b, more, label, start, name) => {
        if (h !== undefined) {
            card = h;
            row = null;
        }
        else if (li) {
            inRow = true;
            row = null;
        }
        else if (end) {
            inRow = false;
            row = null;
        }
        else if (b !== undefined) {
            if (inRow && row === null)
                row = qvText(b);
        }
        else if (start && name !== undefined) {
            if ((boxes.get(name) ?? 0) > 1 && (row ?? card))
                return `${start}${own(name)}"`;
        }
        else if (more && label && !more.includes("aria-label") && (acts.get(label)?.size ?? 0) > 1 && (row ?? card))
            return `<button ${more} aria-label="${own(label)}">${label}</button>`;
        return all;
    });
}
/** The part of LynkQuery a change belongs to, by the title of its own card. */
// The parts as the device names them, then as the cloud does (services/query_keep.py KINDS)
const QV_PARTS = { website: "qy_sites", person: "qy_people", google: "qy_p_ranks", goal: "qy_goals", fact: "qy_fc", answer_noted: "qy_an", answer_corrected: "qy_wrong", links: "qy_lk", questions: "qy_ai_q", rival: "qy_rv", near: "qy_nb", rival_words: "qy_gp", club: "qy_rv_club", no_letter: "qy_lt", limit: "qy_lm", ad_result: "qy_lr", report: "qy_p_report", log: "qy_lg", mark: "qy_nt", announce: "qy_sl", history: "qy_ht", ai: "qy_ai", law: "qy_old", advert: "qy_forecast", task: "qy_three", figures: "qy_searches", moved: "qy_mw", listing: "qy_lb", website_asked: "qy_sh_prove", prove: "qy_sh_prove", harm: "qy_hm", meaning: "qy_mc", site_out: "qy_sites", decided: "qy_dr", cut: "qy_wh_removed", guest: "qy_clients", guest_out: "qy_clients", client_send: "qy_clients", client_out: "qy_clients", site_gone: "qy_sites", counter: "qy_sh_count",
    site: "qy_sites", follow: "qy_follow", unfollow: "qy_follow", client: "qy_clients", answer: "qy_an", corrected: "qy_wrong", question: "qy_ai_q", name: "qy_ai_rivals", watch: "qy_rv_changed", hand: "qy_hp", tag: "qy_lo", tone: "qy_an", sheet: "qy_p_report", fix: "qy_fixes", fix_move: "qy_fixes", fix_ask: "qy_fixes" };
/** The product names stand in one place: no screen text carries them while the lawyer's clearance is open (ledger items lynkquery_name_clearance and lynkads_name_clearance). */
const QV_NAMES = { me: "LynkQuery", ads: "LynkAds" };
/** The words between the tags, and whether a part of a page shows anything at all: words, a picture or something to tap. */
const qvText = (html) => html.split("<").map((x, i) => (i ? x.slice(x.indexOf(">") + 1) : x)).join(""), qvShows = (html) => /<(svg|input|select|textarea|button)/.test(html) || qvText(html).trim() !== "";
const qvApart = (x) => `\u2066${x}\u2069`;
/** Reasons the cloud gives that have words of their own; any other says to try again. */
const QY_WHYS = new Set(["not_allowed", "plan_limit", "not_found", "not_yours", "prove_first", "wrong_state", "same_person", "too_long", "too_many", "bad_address", "engine", "newer_kept", "needs_reason", "not_clear", "no_consent", "has_sites"]);
export class QueryView {
    w;
    page = "home";
    who = "Ama";
    f = { ufword: "", budget: "320", sales: "3", words: "", html: "", site: "", follow: "", rows: "", client: "", of: "", goal: "visits", target: "", until: "", mvold: "", mvnew: "", pva: "", pvb: "", ssin: "", sendway: "email", sendclient: "", ask: "", anwho: "", anq: "", annamed: "yes", anfact: "", ansaid: "", fcname: "", fcval: "", fcsrc: "", ppword: "", ppfrom: "", lkof: "", lkname: "", lkrows: "", cpa: "", cpb: "", aiwho: "", aimost: "", aiq: "", aifact: "", ainame: "", aimine: "rival", rival: "", watch: "", wwword: "", hpword: "", hpwho: "", hpplace: "", idseed: "", wordsof: "", hstool: "", hskind: "place", hsrows: "", hsorder: "", htword: "", htkind: "place", fifind: "", fishow: "", fiorder: "most", fitag: "", filand: "", land: "", tgword: "", tglabel: "", mytext: "", limit: "", rpfor: "", ltto: "", lttext: "", sendto: "", sendfile: "pdf" };
    sends = new SendOut();
    sending = false;
    asked = null;
    agree = false;
    ideas = false;
    texted = false;
    parts = [...QUERY_REG.reports.first];
    logkey = "";
    themes = null;
    wrote = null;
    oldFile = null;
    oldOut = [];
    logged = null;
    copied = null;
    moved = null;
    proof = null;
    season = null;
    note = null;
    all = false;
    own = null;
    cleaned = null;
    table = null;
    c;
    // money and page addresses keep their own direction inside a right-to-left sentence
    // every number, also one written inside a translated sentence, is shown in the reader's own digits and grouping (never 3,000 beside 3.500)
    /** The same business with newer figures; the page, what is typed and the note stay. */
    fresh(w) { this.w = w; if (w.once?.key)
        this.logkey = w.once.key; if (w.once?.invite)
        this.invite = w.once.invite; if (w.live.me)
        this.who = w.live.me; if (!this.pages().includes(this.page) && !["report", "shop", "invited"].includes(this.page))
        this.page = "home"; }
    /** The key for the server's log, once it has come. */
    shownOnce(key) { this.logkey = key; }
    invite = null;
    harmOut = new Set();
    split = null;
    /** What a word mostly means in each country, from the headings of pages read for that country and the meanings the business wrote down. */
    meaningRows() {
        const t = this.c.t, of = new Map(this.w.live.meanings(this.w.site).map((m) => [m.word, m.lines]));
        return this.w.lands.map((x) => {
            const name = `${x.word} · ${this.land(x.country)}`, M = (of.get(x.word) ?? []).map(([id, signs]) => ({ id, signs }));
            if (x.waiting)
                return { name, text: t("qy_ck_run") };
            if (!x.results.length)
                return { name, text: t("qy_lb_no") };
            const r = qyMeaning(x.results.map((y) => { const h = qyNorm(y.heads); return { address: y.address, words: [...new Set(M.flatMap((m) => m.signs))].filter((s) => qyShows(h, s)) }; }), M), n = r.parts[0]?.pages.length ?? 0;
            return { name, text: !r.main ? t("qy_mc_none") : r.sure ? t("qy_mc_main", { m: r.main, a: n, b: x.results.length }) : t("qy_mc_unsure") };
        });
    }
    /** Taking everything along, and removing this website: the owner alone. */
    leaveCard() {
        const t = this.c.t, q = this.w.live, s = q.sites.get(this.w.site);
        if (!s || q.role(this.who) !== "owner")
            return "";
        return this.card(t("qy_lv"), `<p>${qvEsc(t("qy_lv_file"))}</p>${this.btn("everything", t("qy_lv_do"))}${s.goes ? `<p class="qv-note bad" role="status">${qvEsc(t("qy_lv_on", { d: this.c.day(s.goes) }))}</p>${this.btn("sitekeep", t("qy_lv_keep"), "main")}` : `${this.input("lvsite", t("qy_lv_type"), QV_SITE, true)}${this.btn("siteout", t("qy_lv_out"))}`}`, qvApart(this.w.site));
    }
    meaningsCard() {
        const t = this.c.t, l = this.meaningRows();
        return this.card(t("qy_mc"), `${l.length ? this.listOf(l) : ""}${this.input("mcword", t("qy_h_word"), "roll")}${this.area("mckinds", t("qy_mc_kinds"), t("qy_mc_hint"), false)}${this.btn("mckeep", t("qy_keep_it"))}${this.choose("mcland", t("qy_fi_land"), QUERY_REG.countries.split(" ").map((x) => [x, this.land(x)]).sort((a, b) => a[1].localeCompare(b[1]))).replace("<select ", `<select data-own-from="country" `)}${this.area("mcfrom", t("qy_pp_from"), "another-bakery.example/roll")}${this.btn("mcread", t("qy_pp_do"), "main")}`, t("qy_mc_sub"));
    }
    /** What the cloud did not do, with its reason. */
    told(why) { this.note = { ok: false, text: this.c.t(QY_WHYS.has(why ?? "") ? `qy_why_${why}` : "qy_why_again") }; }
    /** Another business or website on the same screens. */
    load(w) { this.w = w; this.note = null; this.all = false; this.own = null; this.moved = null; }
    constructor(c, w) {
        this.w = w;
        this.f["budget"] = c.num(320);
        this.f["sales"] = c.num(3);
        const own = (s) => s.replace(/(?<![\w<.,])\d{1,3}(?:,\d{3})+(?!\w)|(?<![\w<.,])\d+(?!\w)/g, (x) => c.num(Number(x.replace(/,/g, ""))));
        this.c = { ...c, money: (n) => qvApart(c.money(n)), t: (k, given) => {
                const v = { ...QV_NAMES, ...given };
                const names = Object.keys(v), whole = c.t(k, Object.fromEntries(names.map((x) => [x, `{${x}}`]))), said = k.startsWith("qy_") ? own(whole) : whole;
                return names.reduce((s, x) => s.split(`{${x}}`).join(typeof v[x] === "number" ? c.num(v[x]) : String(v[x])), said);
            } };
    }
    /** This page's results as one document, from the very figures on the screen and in the reader's language; null when the page holds no result. */
    doc(lang, dir) {
        if (this.page === "shop" || this.page === "invited" || !this.mine() || (this.page !== "report" && !this.pages().includes(this.page)))
            return null;
        const t = this.c.t, w = this.w, q = w.live, plain = (x) => x.replace(/[\u2066\u2069]/g, ""), S = [], add = (heading, head, rows, num = []) => { if (rows.length)
            S.push({ heading, table: { head: head.map((h) => t(`qy_h_${h}`)), rows: rows.map((r) => r.map(plain)), num } }); };
        const shares = (heading, l) => { if (l.length)
            S.push({ heading, lines: l.map((x) => plain(`${x.name}: ${x.text}`)) }); };
        if (this.page === "home") {
            shares(t("qy_three"), this.three().map((x) => ({ name: x.what, text: x.more })));
            shares(t("qy_goals"), this.goals().map((g) => ({ name: g.name, text: `${t("qy_goal_now", { a: g.now, b: g.to, c: g.by })} ${t(g.state === "no_data" ? "qy_no_data" : `qy_goal_${g.state}`)}` })));
            shares(t("qy_fell"), this.fellBars());
            const all = this.siteRows();
            if (all.length > 1)
                shares(t("qy_al"), all.map((x) => ({ name: x.name, text: [x.health, ...x.about].join(". ").replace(/\.\./g, ".") })));
            shares(t("qy_nt"), q.marks(w.site).map((m) => ({ name: this.c.day(m.day), text: m.text })));
        }
        if (this.page === "site")
            add(this.many("findings") > w.findings.length ? `${t("qy_found", { n: this.c.num(this.many("findings")) })}. ${t("qy_shown_of", { a: this.c.num(w.findings.length), b: this.c.num(this.many("findings")) })}` : t("qy_found", { n: this.c.num(w.findings.length) }), ["soon", "found", "do", "page"], w.findings.map((f) => { const [say, fix] = this.said(f); return [t(`qy_l_${f.level}`), f.count > 1 ? `${say} (${this.c.num(f.count)})` : say, fix, f.page]; }));
        if (this.page === "words")
            S.push({ heading: t("qy_searches"), table: { head: [t("qy_h_word"), t("qy_searches")], rows: this.wordRows().map(({ x, figs }) => { const j = qyJoin(figs); return [x.word, j.state === "no_data" ? t("qy_no_data") : j.low === j.high ? this.c.num(j.low) : `${this.c.num(j.low)} – ${this.c.num(j.high)}`]; }), num: [1] } });
        if (this.page === "ranks") {
            const at = (x) => (x ? this.c.num(x / 10) : t("qy_no_data"));
            add(t("qy_places"), ["word", "now", "before"], this.tracked().map((x) => [x.word, at(x.now), at(x.before)]), [1, 2]);
        }
        if (this.page === "words") {
            shares(t("qy_ri"), this.risingRows());
            shares(t("qy_fr"), this.freeRows());
            if (this.learnLines().length)
                S.push({ heading: t("qy_lr"), lines: this.learnLines().map(plain) });
            shares(t("qy_cl"), this.calRows());
            shares(t("qy_tm"), this.topicRows());
            shares(t("qy_rw"), this.themeRows());
        }
        if (this.page === "links")
            shares(t("qy_lq"), this.worthRows());
        if (this.page === "site")
            shares(t("qy_in"), w.inside.map((x) => ({ name: new URL(x.from).pathname, text: t("qy_in_row", { a: x.words, b: new URL(x.to).pathname }) })));
        if (this.page === "links" && this.wrote)
            for (const x of this.wrote.letters)
                S.push({ heading: x.contact, lines: x.text.split("\n") });
        if (this.page === "ranks")
            shares(`${t("qy_ht")}: ${this.historyRows().word}`, this.historyRows().rows);
        if (this.page === "ranks" && this.w.near)
            for (const x of this.w.near.words)
                shares(`${t("qy_nb")}: ${x.word}`, this.nearRows().filter((r) => r.word === x.word).map((r) => ({ name: r.name, text: [r.got, ...r.more].join(". ") })));
        if (this.page === "ranks")
            shares(t("qy_lo"), this.labelRows());
        if (this.page === "site")
            shares(t("qy_tp_parts"), this.partRows());
        if (this.page === "links" && w.open)
            shares(t("qy_ow"), w.open.sites.map((x) => ({ name: x.site, text: `${this.c.num(x.links)}${x.more ? "+" : ""}` })));
        if (this.page === "links") {
            const { r, path, g, sites, lost } = this.linkFigures();
            shares(t("qy_rv"), w.rivals.map((x) => ({ name: x.rival, text: x.visits ? t("qy_rv_visits", { a: x.visits.low, b: x.visits.high }) : t("qy_no_data") })));
            shares(t("qy_lk"), sites.map((x) => ({ name: x.site, text: this.c.num(x.links) })));
            if (lost.length)
                S.push({ heading: t("qy_lk_lost"), lines: lost });
            shares(t("qy_rescue"), [...r.redirects.map((x) => ({ name: `${path(x.from)} → ${path(x.to)}`, text: t("qy_one_step") })), ...r.ask.map((x) => ({ name: path(x.from), text: t("qy_ask_you") }))]);
            shares(t("qy_gap"), (g?.sites ?? []).map((x) => ({ name: x.site, text: x.rivals.join(", ") })));
        }
        if (this.page === "answers") {
            shares(t("qy_lb"), this.listingRows());
            shares(t("qy_wrong"), this.wrongs().map((x) => ({ name: `${x.row.assistant}, ${x.row.fact}`, text: `${t("qy_wr_said", { a: x.row.said, b: x.row.right })} ${x.state}` })));
            shares(t("qy_named"), this.namedBars());
            shares(t("qy_tn"), this.toneBars());
            shares(t("qy_ai_rivals"), w.ai.result.rivals.map((x) => ({ name: x.name, text: this.c.num(x.n) })));
            shares(t("qy_ai_cited"), w.ai.result.cited.map((x) => ({ name: x.name, text: this.c.num(x.n) })));
            shares(t("qy_fc"), q.facts(w.site).map((x) => ({ name: x.name, text: x.value })));
        }
        if (this.page === "visitors") {
            shares(t("qy_sp"), this.speedRows());
            shares(t("qy_came"), this.visitBars("source"));
            shares(t("qy_devices"), this.visitBars("device"));
            shares(t("qy_wy"), this.wayRows());
            for (const found of [false, true])
                shares(t(found ? "qy_typed" : "qy_nothing_found"), q.searches(w.site, found).map((x) => ({ name: x.word, text: this.c.num(x.n) })));
        }
        if (this.page === "words")
            for (const x of this.planLines())
                if (x.lines.length)
                    S.push({ heading: x.head, lines: x.lines.map(plain) });
        if (this.page === "tools") {
            shares(t("qy_mw"), this.moveRows());
            shares(t("qy_lg"), this.logRows());
            shares(t("qy_ls"), this.serverRows());
            shares(t("qy_old"), this.oldRows().map((x) => ({ name: x.path, text: `${x.what}. ${x.figures}` })));
            for (const [k, l] of [["qy_mv", this.moveLines()], ["qy_pv", this.proofLines()], ["qy_ss", this.seasonLines()]])
                if (l.length)
                    S.push({ heading: t(k), lines: l.map(plain) });
        }
        if (this.page === "setup") {
            S.push({ heading: t("qy_sites"), lines: q.mySites(this.who) }, { heading: t("qy_follow"), lines: q.followed(w.site) });
        }
        if (this.page === "approve")
            add(t("qy_fixes"), ["page", "do", "state"], [...q.fixes.values()].map((x) => [x.page, `${t(`qy_f_${x.check}`)}: ${x.check === "search" ? t("qy_f_search") : x.after}`, x.reason ? `${t(`qy_st_${x.state}`)}: ${x.reason}` : t(`qy_st_${x.state}`)]));
        if (this.page === "report")
            S.push(...this.reportSections(dir === "rtl"));
        const who = this.page === "report" ? (this.f["rpfor"] ?? "").trim() : "", title = `${who || String(QV_NAMES["me"])}: ${t(`qy_p_${this.page}`)}`;
        return S.length ? { title, about: [w.site, this.page === "report" ? this.when() : this.c.day(w.today), ...(this.page === "report" && (this.f["rpnote"] ?? "").trim() ? [this.f["rpnote"].trim()] : [])], sections: S, lang, dir, file: `lynkquery-${w.site}-${this.page}${this.page === "report" && this.period ? `-${this.period.month}` : ""}` } : null;
    }
    /** Print, PDF, Word, Excel or CSV: "out:pdf" and the like. True when it was one of these. */
    out(a, lang, dir) { if (a === "save:facts") {
        const q = this.w.live, site = q.sites.get(this.w.site);
        qySaveFile("facts.html", "text/html", qyFactsPage(q.names(this.w.site).find((n) => n.mine)?.name ?? this.w.site, site.address, this.w.pages[0]?.lang || lang, q.facts(this.w.site)));
        return true;
    } if (a === "save:list") {
        qySaveFile("sitemap.xml", "application/xml", this.w.list || qySiteList(this.w.pages).xml);
        return true;
    } if (!a.startsWith("out:"))
        return false; const d = this.doc(lang, dir); if (d)
        deliverOutput(d, a.slice(4)); return true; }
    /** Sending this page's result by email (ts/src/sendout.ts): the device only asks, the cloud alone says accepted, confirmed or failed. */
    sendHtml() {
        const t = this.c.t, l = this.sends.items.filter((i) => i.page === this.page), names = [...this.w.live.clients.values()].map((c) => c.name), chat = this.f["sendway"] === "chat" && names.length > 0;
        return `<div class="qv-send">${this.btn("sendopen", t("of_send_open"), "soft", ` aria-expanded="${this.sending}"`)}${this.sending ? `<div class="qv-card" role="group" aria-label="${qvEsc(t("of_send_open"))}">${names.length ? this.choose("sendway", t("of_send_how"), [["email", t("of_send_way_email")], ["chat", t("of_send_way_chat")]]) : ""}${chat ? this.choose("sendclient", t("of_send_to"), names.map((n) => [n, n])) : emailFieldHtml({ t }, { id: "qin-sendto", label: t("of_send_to"), text: this.f["sendto"] ?? "", dataIn: "qin-sendto" })}${this.choose("sendfile", t("of_send_file"), SEND_FILES.map((k) => [k, t(`of_out_${k}`)]))}${chat ? "" : `<p class="qv-sub">${qvEsc(t("of_send_email_note"))}</p>`}${this.btn("send", t("of_send_now"), "main")}</div>` : ""}${l.length ? `<ul class="qv-list">${l.map((i) => `<li class="qv-row">${this.c.chip?.(i.state) ?? ""}<span>${qvEsc(t(i.way === "chat" ? "of_send_line_chat" : "of_send_line_email", { to: qvApart(i.to), file: t(`of_out_${i.file}`) }))}</span></li>`).join("")}</ul>` : ""}</div>`;
    }
    choose(id, label, l) { return `<label class="qv-field"><span>${qvEsc(label)}</span><select id="qin-${id}" data-qpick="${id}" aria-label="${qvEsc(label)}">${l.map(([v, w]) => `<option value="${qvEsc(v)}"${v === this.f[id] ? " selected" : ""}>${qvEsc(w)}</option>`).join("")}</select></label>`; }
    /** The host's connection went or came back; the note says what that means. */
    line(on) { if (this.w.live.online !== on)
        this.act("line"); }
    act(a) {
        const [k, x = ""] = a.split(":"), q = this.w.live, t = this.c.t;
        this.note = null;
        const said = (r, ok) => { this.note = r.ok ? { ok: true, text: t(ok) } : { ok: false, text: t(r.why === "already_done" && k !== "site" ? "qy_why_done" : `qy_why_${r.why}`) }; };
        if (k !== "logkey")
            this.logkey = "";
        if (k !== "gsdo")
            this.invite = null;
        if (k === "go") {
            this.period = null;
            this.page = x;
            this.all = this.sending = false;
            this.opened.clear();
        }
        else if (k === "who")
            this.who = x;
        else if (k === "all" && x) {
            if (!this.opened.delete(x))
                this.opened.add(x);
        }
        else if (k === "all")
            this.all = !this.all;
        else if (k === "yes")
            said(q.approve(this.who, x), "qy_said_yes");
        else if (k === "no")
            said(q.refuse(this.who, x, this.f[`why_${x}`] ?? ""), "qy_said_no");
        else if (k === "live")
            said(q.goLive(this.who, x), "qy_said_live");
        else if (k === "undo")
            said(q.undo(this.who, x), "qy_said_undone");
        else if (k === "line") {
            if (q.online)
                q.online = false;
            else {
                q.back();
                this.sends.online();
            }
            this.note = { ok: true, text: t(q.online ? "qy_online" : "qy_offline") };
        }
        else if (k === "read") {
            const h = (this.f["html"] ?? "").trim();
            if (!h) {
                this.own = null;
                this.note = { ok: false, text: t("qy_paste_first") };
                return;
            }
            const p = qyFacts({ address: "https://your-page.example/", status: 200, hops: 0, headers: {}, html: h, ms: 0 });
            for (const g of ["ms_first", "no_hsts", "no_csp", "no_nosniff", "no_frame_rule", "no_referrer", "no_permissions", "not_compressed", "no_cache"])
                delete p.facts[g];
            const r = qyCheck(p.facts, p.address, p.data);
            this.own = { findings: qyFirst(r.findings, () => 0), asked: r.asked, health: qyHealth([r]) };
        }
        else if (k === "clean") {
            const c = new QyClean();
            (this.f["words"] ?? "").split("\n").forEach((l, i) => c.add("typed", i + 1, l));
            this.cleaned = c;
        }
        else if (k === "open") {
            if (q.mySites(this.who).includes(x))
                this.c.open?.(x);
        }
        else if (k === "seen") {
            for (let i = q.changes.length - 1; i >= 0; i--)
                if (q.changes[i].state === "failed")
                    q.changes.splice(i, 1);
        }
        else if (k === "hmout") {
            if (this.harmOut.has(x))
                this.harmOut.delete(x);
            else
                this.harmOut.add(x);
        }
        else if (k === "hmfine" && this.w.harm) {
            const r = q.harm(this.who, this.w.site, this.w.harm.since, "fine");
            if (r.ok)
                this.w.harm = null;
            said(r, "qy_said_kept");
        }
        else if (k === "hmsave" && this.w.harm) {
            const l = this.w.harm.sites.map((y) => y.site).filter((y) => !this.harmOut.has(y));
            if (!l.length) {
                this.note = { ok: false, text: t("qy_why_fields") };
                return;
            }
            const r = q.harm(this.who, this.w.site, this.w.harm.since, "saved");
            if (r.ok) {
                qySaveFile("links-to-reject.txt", "text/plain", `${l.map((y) => `domain:${y}`).join("\n")}\n`);
                this.w.harm = null;
            }
            said(r, "qy_hm_said");
        }
        else if (k === "wholelist")
            said(q.pageList(this.w.site), "qy_moment");
        else if (k === "siteout") {
            const r = q.removeSite(this.who, this.w.site, this.f["lvsite"] ?? "");
            if (r.ok) {
                this.f["lvsite"] = "";
                this.note = { ok: true, text: t("qy_said_lv", { n: QUERY_REG.leave.days }) };
            }
            else
                said(r, "");
        }
        else if (k === "sitekeep")
            said(q.keepSite(this.who, this.w.site), "qy_said_kept");
        else if (k === "everything")
            said(q.everything(this.who, this.w.site), "qy_moment");
        else if (k === "mckeep")
            said(q.setMeanings(this.who, this.w.site, this.f["mcword"] ?? "", this.f["mckinds"] ?? ""), "qy_said_kept");
        else if (k === "mcread") {
            const word = qyNorm(this.f["mcword"] ?? ""), land = this.f["mcland"] || QUERY_REG.countries.split(" ").map((c) => [c, this.land(c)]).sort((x1, y1) => x1[1].localeCompare(y1[1]))[0][0], r = q.outline(this.who, this.w.site, word, (this.f["mcfrom"] ?? "").split("\n"), land);
            if (!r.ok)
                this.note = { ok: false, text: t(r.why === "too_few" ? "qy_why_pages" : `qy_why_${r.why}`) };
            else {
                this.f["mcfrom"] = "";
                this.w.lands = [...this.w.lands.filter((y) => y.word !== word || y.country !== land), { word, country: land, waiting: 1, results: [] }];
                if (r.waits)
                    this.note = { ok: true, text: t("qy_waits") };
                else if (q.hasCloud)
                    this.note = { ok: true, text: t("qy_moment") };
            }
        }
        else if (k === "prove")
            said(q.askProof(this.who, this.w.site), "qy_sh_wait");
        else if (k === "counter")
            said(q.setCounter(this.who, this.w.site, x === "on"), x === "on" ? "qy_sh_count_ok" : "qy_said_kept");
        else if (k === "askfix") {
            const f = this.w.findings[Number(x)], part = f && LiveQuery.partOf(f.id);
            if (f && part)
                said(q.askFix(this.who, this.w.site, f.page, part), "qy_said_fix_ask");
        }
        else if (k === "task") {
            const f = this.w.findings[Number(x)];
            if (!f)
                return;
            const [, fix] = this.said(f), about = this.about(f), who = this.who, make = () => q.toTask(who, `${fix}: ${f.page}`, about);
            if (q.online)
                said(make(), "qy_said_task");
            else {
                q.later("send_fix", about, make);
                this.note = { ok: true, text: t("qy_waits") };
            }
        }
        else if (k === "site") {
            const r = q.addSite(this.who, (this.f["site"] ?? "").trim(), this.f["of"] || null);
            said(r, "qy_said_site");
            if (r.ok) {
                this.f["site"] = "";
                if (!this.w.site) {
                    this.w.site = r.id;
                    this.w.all = [{ site: r.id, health: null, visits: null, before: null, up: 0, down: 0 }];
                    this.page = "home";
                }
            }
        }
        else if (k === "check") {
            const r = q.checkNow(this.who, this.w.site);
            if (!r.ok)
                said(r, "");
            else if (r.waits)
                this.note = { ok: true, text: t("qy_waits") };
        }
        else if (k === "ask") {
            this.asked = x ? { kind: "question", id: x } : qyAsk(this.f["ask"] ?? "", this.questions(), q.followed(this.w.site));
            if (!this.asked)
                this.note = { ok: false, text: t("qy_ask_no") };
        }
        else if (k === "fact") {
            const r = q.setFact(this.who, this.w.site, this.f["fcname"] ?? "", this.f["fcval"] ?? "", this.f["fcsrc"] ?? "");
            said(r, "qy_said_kept");
            if (r.ok)
                this.f["fcname"] = this.f["fcval"] = this.f["fcsrc"] = "";
        }
        else if (k === "factout") {
            const f = q.facts(this.w.site)[Number(x)];
            if (f)
                said(q.dropFact(this.who, this.w.site, f.name), "qy_said_out");
        }
        else if (k === "note") {
            const f = q.facts(this.w.site).find((y) => y.name === this.f["anfact"]), r = q.noteAnswer(this.who, this.w.site, { assistant: this.f["anwho"] ?? "", question: this.f["anq"] ?? "", named: this.f["annamed"] !== "no", fact: f?.name ?? null, said: f ? this.f["ansaid"] ?? "" : null });
            said(r, "qy_said_kept");
            if (r.ok)
                this.f["anq"] = this.f["ansaid"] = "";
        }
        else if (k === "corrected") {
            const r = this.wrongs()[Number(x)]?.row;
            if (r)
                said(q.corrected(this.who, this.w.site, r.assistant, r.fact), "qy_said_corrected");
        }
        else if (k === "law") {
            const page = a.slice(4);
            said(q.setLaw(this.who, page, !q.law(this.w.site).has(page)), "qy_said_kept");
        }
        else if (k === "plan") {
            const r = q.outline(this.who, this.w.site, this.f["ppword"] || this.w.words[0]?.word || "", (this.f["ppfrom"] ?? "").split("\n"));
            if (!r.ok)
                this.note = { ok: false, text: t(r.why === "too_few" ? "qy_why_pages" : `qy_why_${r.why}`) };
            else if (r.waits)
                this.note = { ok: true, text: t("qy_waits") };
            else if (q.hasCloud)
                this.note = { ok: true, text: t("qy_moment") };
        }
        else if (k === "ai") {
            const n = asciiDigits(this.f["aimost"] ?? "").trim();
            if (!/^[1-9]\d{0,5}$/.test(n))
                this.note = { ok: false, text: t("qy_why_goal") };
            else
                this.agree = true;
        }
        else if (k === "aino")
            this.agree = false;
        else if (k === "aiyes") {
            const free = this.w.ai.assistants.filter((y) => !this.w.ai.accounts.some((z) => z.assistant === y.id && z.state === "on")), r = q.connectAi(this.who, this.f["aiwho"] || free[0]?.id || "", Number(asciiDigits(this.f["aimost"] ?? "")), this.agree);
            if (!r.ok && r.why === "no_door")
                this.note = { ok: false, text: t("qy_soon") };
            else
                said(r, "qy_said_ai");
            this.agree = false;
            if (r.ok)
                this.f["aimost"] = this.f["aiwho"] = "";
        }
        else if (k === "aiend") {
            const r = q.endAi(this.who, x);
            if (r.ok)
                this.w.ai.accounts = this.w.ai.accounts.filter((y) => y.assistant !== x);
            said(r, "qy_said_out");
        }
        else if (k === "lgend")
            said(q.endLogKey(this.who, this.w.site), "qy_said_out");
        else if (k === "gend")
            said(q.endGoogle(this.who, x), "qy_said_out");
        else if (k === "qadd") {
            const f = this.f["aifact"] ?? "", r = q.addQuestions(this.who, this.w.site, (this.f["aiq"] ?? "").split("\n"), q.facts(this.w.site).some((y) => y.name === f) ? f : null);
            said(r, "qy_said_kept");
            if (r.ok)
                this.f["aiq"] = this.f["aifact"] = "";
        }
        else if (k === "qout") {
            const y = q.questions(this.w.site)[Number(x)];
            if (y)
                said(q.dropQuestion(this.who, this.w.site, y.question), "qy_said_out");
        }
        else if (k === "nadd") {
            const r = q.addName(this.who, this.w.site, this.f["ainame"] ?? "", this.f["aimine"] === "mine");
            said(r, "qy_said_kept");
            if (r.ok)
                this.f["ainame"] = "";
        }
        else if (k === "nout") {
            const y = q.names(this.w.site)[Number(x)];
            if (y)
                said(q.dropName(this.who, this.w.site, y.name), "qy_said_out");
        }
        else if (k === "look" || k === "looknone") {
            const L = this.w.ai.result.look, y = L.find((z) => z.id === Number(x));
            if (!y)
                return;
            const r = q.looked(this.who, this.w.site, y, k === "look" ? this.f[`look_${x}`] ?? "" : null);
            if (r.ok)
                L.splice(L.indexOf(y), 1);
            said(r, "qy_said_kept");
        }
        else if (k === "unfollow") {
            const w = this.f["ufword"] || q.followed(this.w.site)[0] || "";
            const r = q.unfollow(this.who, this.w.site, w);
            if (r.ok) {
                this.w.words = this.w.words.filter((y) => y.word !== w);
                this.f["ufword"] = "";
            }
            said(r, "qy_said_out");
        }
        else if (k === "rival") {
            const r = q.addRival(this.who, this.w.site, this.f["rival"] ?? "");
            if (r.ok) {
                this.f["rival"] = "";
                said(r, "qy_said_kept");
            }
            else if (r.why === "already_done")
                this.note = { ok: false, text: t("qy_why_rival_twice") };
            else
                said(r, "");
        }
        else if (k === "rivalout") {
            const n = q.rivals(this.w.site)[Number(x)];
            if (n)
                said(q.dropRival(this.who, this.w.site, n), "qy_said_out");
        }
        else if (k === "watch") {
            const r = q.watchPage(this.who, this.w.site, this.f["watch"] ?? "");
            if (!r.ok && r.why === "not_found")
                this.note = { ok: false, text: t("qy_why_watch") };
            else
                said(r, "qy_said_kept");
            if (r.ok)
                this.f["watch"] = "";
        }
        else if (k === "near" || k === "nearagain" || k === "nearout") {
            const w = this.w, on = k !== "nearout", word = k === "near" ? this.f["nearword"] ?? "" : w.near?.words[Number(x)]?.word ?? "", r = q.near(this.who, w.site, word, on);
            said(r, on ? "qy_moment" : "qy_said_out");
            if (r.ok) {
                if (k === "near")
                    this.f["nearword"] = "";
                if (w.near && !q.hasCloud) {
                    const l = w.near.words.filter((y) => y.word !== r.word);
                    w.near.words = on ? [qsNear(r.word, w.today), ...l].slice(0, QUERY_REG.grid.words) : l;
                }
            }
        }
        else if (k === "club") {
            const on = !q.inClub(this.w.site);
            said(q.joinClub(this.who, this.w.site, on), "qy_said_kept");
        }
        else if (k === "hand") {
            const n = asciiDigits(this.f["hpplace"] ?? "").trim();
            const r = q.notePlace(this.who, this.w.site, this.f["hpword"] || this.w.words[0]?.word || "", this.f["hpwho"] ?? "", /^\d{1,3}$/.test(n) ? Number(n) : 0);
            if (!r.ok && r.why === "fields")
                this.note = { ok: false, text: t("qy_why_place") };
            else
                said(r, "qy_said_kept");
            if (r.ok)
                this.f["hpplace"] = "";
        }
        else if (k === "ideas") {
            this.ideas = qyNorm(this.f["idseed"] ?? "") !== "";
            if (!this.ideas)
                this.note = { ok: false, text: t("qy_why_words") };
        }
        else if (k === "take") {
            const v = a.slice(5), r = q.follow(this.who, this.w.site, [v]);
            if (!r.ok)
                said(r, "");
            else {
                this.join([[qyNorm(v), null]]);
                this.note = { ok: r.full === 0, text: r.full ? t("qy_why_plan_limit") : t("qy_said_kept") };
            }
        }
        else if (k === "limit") {
            const n = asciiDigits(this.f["limit"] ?? "").trim(), r = q.setLimit(this.who, this.w.site, /^\d{1,3}$/.test(n) ? Number(n) : 0);
            if (!r.ok && r.why === "fields")
                this.note = { ok: false, text: t("qy_why_limit", { n: QUERY_REG.news.limit_most }) };
            else
                said(r, "qy_said_kept");
        }
        else if (k === "mark") {
            const r = q.mark(this.who, this.w.site, this.f["ntday"] || this.w.today, this.f["nttext"] ?? "");
            said(r, "qy_said_kept");
            if (r.ok)
                this.f["nttext"] = this.f["ntday"] = "";
        }
        else if (k === "markout") {
            const m = q.marks(this.w.site)[Number(x)];
            if (m)
                said(q.dropMark(this.who, this.w.site, m.day, m.text), "qy_said_out");
        }
        else if (k === "tone") {
            const r = q.tone(this.who, this.w.site, this.f["tnword"] ?? "", this.f["tnkind"] !== "bad");
            said(r, "qy_said_kept");
            if (r.ok)
                this.f["tnword"] = "";
        }
        else if (k === "toneout") {
            const m = q.tones(this.w.site)[Number(x)];
            if (m)
                said(q.dropTone(this.who, this.w.site, m.word), "qy_said_out");
        }
        else if (k === "announce")
            said(q.announce(this.who, this.w.site, !q.announcing(this.w.site)), "qy_said_kept");
        else if (k === "part")
            this.parts = this.parts.filter((p) => p !== x);
        else if (k === "partadd") {
            const free = QUERY_REG.reports.parts.filter((p) => !this.parts.includes(p)), p = free.find((y) => y === this.f["rpadd"]) ?? free[0];
            if (p)
                this.parts.push(p);
            this.f["rpadd"] = "";
        }
        else if (k === "partup") {
            const i = this.parts.indexOf(x);
            if (i > 0)
                this.parts.splice(i - 1, 2, x, this.parts[i - 1]);
        }
        else if (k === "keepsheet" || k === "keepmonthly") {
            const r = q.keepSheet(this.who, this.w.site, { name: this.f["rpfor"] ?? "", note: this.f["rpnote"] ?? "", parts: this.parts, monthly: k === "keepmonthly" });
            if (!r.ok && r.why === "fields")
                this.note = { ok: false, text: t("qy_rb_need") };
            else
                said(r, "qy_said_kept");
        }
        else if (k === "sheet") {
            const y = q.sheets(this.w.site)[Number(x)];
            if (y) {
                this.f["rpfor"] = y.name;
                this.f["rpnote"] = y.note;
                this.parts = [...y.parts];
                this.period = null;
                this.page = "report";
                this.all = this.sending = false;
            }
        }
        else if (k === "sheetout") {
            const y = q.sheets(this.w.site)[Number(x)];
            if (y)
                said(q.dropSheet(this.who, this.w.site, y.name), "qy_said_out");
        }
        else if (k === "draft") {
            const p = this.pagePlan(), old = this.w.drafted[0];
            if (p?.state !== "draft")
                this.note = { ok: false, text: t("qy_tx_first") };
            else if ((this.f["mytext"] ?? "").trim())
                this.note = { ok: false, text: t("qy_dr_full") };
            else {
                const r = q.draftText(this.who, this.w.site, { word: p.word, lang: p.lang, parts: p.parts.map((y) => y.heading), words_low: p.words_low, words_high: p.words_high });
                if (!r.ok)
                    said(r, "");
                else if (r.waits)
                    this.note = { ok: true, text: t("qy_waits") };
                else {
                    const d = this.w.drafted[0];
                    if (d && d !== old) {
                        this.f["mytext"] = d.text;
                        this.texted = true;
                    }
                }
            }
        }
        else if (k === "takereviews") {
            if (q.hasCloud)
                said(q.bringReviews(this.who, this.w.site), "qy_moment");
            else
                this.w.brought = [...QS_REVIEWS];
        }
        else if (k === "themes") {
            const q2 = q.tones(this.w.site), words = (g) => q2.filter((y) => y.good === g).map((y) => y.word);
            this.themes = qyThemes((this.f["reviews"] ?? "").split("\n"), q.followed(this.w.site), words(true), words(false));
            if (!this.themes)
                this.note = { ok: false, text: t("qy_rw_need") };
        }
        else if (k === "result") {
            const n = (id) => { const v = asciiDigits(this.f[id] ?? "").replace(/[\s,.\u00a0\u202f\u066c]/g, ""); return /^\d{1,9}$/.test(v) ? Number(v) : -1; }, m = qvCents(this.f["lrcost"] ?? ""), r = q.adResult(this.who, this.w.site, { clicks: n("lrclicks"), cost: m ?? -1, orders: n("lrorders"), expected: (this.f["lrexp"] ?? "").trim() ? n("lrexp") : null });
            if (!r.ok && r.why === "fields")
                this.note = { ok: false, text: t("qy_lr_need") };
            else
                said(r, "qy_said_kept");
            if (r.ok)
                for (const id of ["lrclicks", "lrcost", "lrorders", "lrexp"])
                    this.f[id] = "";
        }
        else if (k === "gsdo") {
            const r = q.invite(this.who, x);
            this.invite = r.ok && r.code ? { client: x, code: r.code } : null;
            if (!r.ok)
                said(r, "");
            else if (!r.code)
                this.note = { ok: true, text: t("qy_moment") };
        }
        else if (k === "gsout") {
            const c = q.clients.get(x), p = [...(c?.people ?? [])].sort()[Number(a.split(":")[2])];
            if (p)
                said(q.guestOut(this.who, x, p), "qy_said_out");
        }
        else if (k === "clsend") {
            const c = q.clients.get(x);
            if (c)
                said(q.sendMonthly(this.who, x, !c.send), "qy_said_kept");
        }
        else if (k === "clout")
            said(q.dropClient(this.who, x), "qy_said_out");
        else if (k === "dryes" || k === "drno") {
            const r = q.decided(this.who, Number(x), k === "dryes");
            if (r.ok)
                this.w.drafts = this.w.drafts.filter((d) => d.id !== Number(x));
            said(r, "qy_said_kept");
        }
        else if (k === "dropen") {
            const d = this.w.drafts.find((y) => y.id === Number(x));
            if (d) {
                const s = q.sheets(this.w.site).find((y) => y.name === d.name);
                this.f["rpfor"] = d.name;
                if (s) {
                    this.f["rpnote"] = s.note;
                    this.parts = [...s.parts];
                }
                this.period = d.month && d.figs ? { month: d.month, figs: d.figs } : null;
                this.page = "report";
                this.all = this.sending = false;
                if (d.site && d.site !== this.w.site)
                    this.c.open?.(d.site);
            }
        }
        else if (k === "accept")
            this.c.accept?.();
        else if (k === "logkey") {
            const r = q.logKey(this.who, this.w.site);
            this.logkey = r.ok ? r.key : "";
            if (!r.ok)
                said(r, "");
            else if (!r.key)
                this.note = { ok: true, text: t("qy_moment") };
        }
        else if (k === "find")
            this.f["fishow"] = this.f["fifind"] ?? "";
        else if (k === "tag") {
            const r = q.tag(this.who, this.w.site, this.f["tgword"] || q.followed(this.w.site)[0] || "", this.f["tglabel"] ?? "", true);
            said(r, "qy_said_kept");
            if (r.ok)
                this.f["tglabel"] = "";
        }
        else if (k === "untag") {
            said(q.tag(this.who, this.w.site, this.f["tgword"] || q.followed(this.w.site)[0] || "", a.slice(6), false), "qy_said_out");
            if (!q.allTags(this.w.site).includes(this.f["fitag"]))
                this.f["fitag"] = "";
        }
        else if (k === "text") {
            this.texted = false;
            if (!(this.f["mytext"] ?? "").trim())
                this.note = { ok: false, text: t("qy_why_fields") };
            else if (this.pagePlan()?.state !== "draft")
                this.note = { ok: false, text: t("qy_tx_first") };
            else
                this.texted = true;
        }
        else if (k === "letters")
            this.write();
        else if (k === "noletter") {
            const h = a.slice(9);
            said(q.noLetter(this.who, h), "qy_said_never");
            if (this.wrote)
                this.write();
        }
        else if (k === "inside") {
            const y = this.w.inside[Number(x)];
            if (!y)
                return;
            const who = this.who, title = t("qy_in_row", { a: y.words, b: new URL(y.to).pathname }), about = ["inside", y.from, y.to].join("|"), make = () => q.toTask(who, `${title}: ${y.from}`, about);
            if (q.online)
                said(make(), "qy_said_task");
            else {
                q.later("send_fix", about, make);
                this.note = { ok: true, text: t("qy_waits") };
            }
        }
        else if (k === "history")
            this.takeHistory((this.f["hsrows"] ?? "").trim() || (this.oldFile ?? ""));
        else if (k === "historyout") {
            const h = q.history(this.w.site)[Number(x)];
            if (h)
                said(q.dropHistory(this.who, this.w.site, h.tool, h.kind), "qy_said_out");
        }
        else if (k === "links")
            this.takeLinks(this.f["lkrows"] ?? "");
        else if (k === "linksout")
            said(q.dropLinks(this.who, this.w.site, a.slice(9)), "qy_said_out");
        else if (k === "copied") {
            const A = (this.f["cpa"] ?? "").trim(), B = (this.f["cpb"] ?? "").trim();
            if (!A || !B) {
                this.copied = null;
                this.note = { ok: false, text: t("qy_why_fields") };
            }
            else
                this.copied = qyCopied(A, [{ address: "", text: B }]);
        }
        else if (k === "advert") {
            const b = qvCents(this.f["budget"] ?? ""), d = b === null ? null : qyAdDraft(this.w.words.filter((x) => this.figsOf(x, this.f["filand"]).length && this.priceOf(x) > 0).map((x) => ({ word: x.word, price: this.priceOf(x) })), b, 30, "USD");
            if (!d)
                this.note = { ok: false, text: t("qy_whole") };
            else
                said(q.toAds(this.who, d), "qy_said_ad");
        }
        else if (k === "sendopen")
            this.sending = !this.sending;
        else if (k === "send") {
            const chat = this.f["sendway"] === "chat" && q.clients.size > 0, why = this.sends.ask({ page: this.page, file: this.f["sendfile"] || "pdf", way: chat ? "chat" : "email", to: chat ? this.f["sendclient"] || [...q.clients.values()][0]?.name || "" : this.f["sendto"] ?? "", card: chat ? "report" : null, online: q.online });
            this.note = why ? { ok: false, text: t(why) } : { ok: true, text: t(q.online ? "of_send_sent" : "of_send_queued") };
            if (!why) {
                this.sending = false;
                this.f["sendto"] = "";
            }
        }
        else if (k === "mv") {
            const L2 = (l) => { const x = l.trim(); return x ? qyAddress(/^[a-z]+:/i.test(x) ? x : ["https", x].join("://")) : null; }, L = (id) => [...new Set((this.f[id] ?? "").split("\n").map((l) => L2(l.split(/[;\t]/)[0])).filter((l) => l !== null))], old = L("mvold"), now = L("mvnew");
            if (!old.length || !now.length) {
                this.moved = null;
                this.note = { ok: false, text: t("qy_why_tool") };
                return;
            }
            if (now.length === 1 && new URL(now[0]).pathname === "/" && new Set(old.map((a) => new URL(a).hostname)).size > 1) { // several websites become one: pages with the same title share one home
                const title = new Map((this.f["mvold"] ?? "").split("\n").map((l) => l.split(/[;\t]/)).filter((c) => c.length > 1).map((c) => [L2(c[0]), qyNorm(c.slice(1).join(" "))])), r = qyMerge(old.map((address, i) => ({ address, title: "", mark: title.get(address) || address, value: old.length - i, useful: true })), new URL(now[0]).hostname);
                this.moved = { map: [...r.homes], ask: [] };
                return;
            }
            const r = qyMove(old.map((address) => ({ address })), now.map((address) => ({ address, title: "" })));
            this.moved = { map: [...r.map], ask: [...new Set([...r.ask, ...r.circles])] };
        }
        else if (k === "pv") {
            const L = (id) => (this.f[id] ?? "").split("\n").map((l) => asciiDigits(l).split(/[;\t]/).map((c) => c.trim().replace(/[ \u00a0\u202f,](?=\d{3}(?!\d))/g, "")).filter((c) => /^\d{1,12}$/.test(c)).slice(-2)).filter((c) => c.length === 2).map(([a, b]) => ({ before: Number(a), after: Number(b) })), a = L("pva"), b = L("pvb");
            if (!a.length || !b.length) {
                this.proof = null;
                this.note = { ok: false, text: t("qy_why_tool") };
                return;
            }
            this.proof = qyProve(a, b);
            this.split = qySeparate(a, b);
        }
        else if (k === "ss") {
            const l = (this.f["ssin"] ?? "").split("\n").map((x) => /^\s*(\d{4}-(?:0[1-9]|1[0-2]))(?:-\d\d)?\s*[;\t,]\s*(\d{1,12})\s*$/.exec(asciiDigits(x))).filter((x) => x !== null).map((x) => ({ month: x[1], n: Number(x[2]) })), once = [...new Map(l.map((x) => [x.month, x])).values()];
            if (!once.length) {
                this.season = null;
                this.note = { ok: false, text: t("qy_why_tool") };
                return;
            }
            this.season = qySeason(once);
        }
        else if (k === "goal") {
            const v = asciiDigits(this.f["target"] ?? "").replace(/[\s,.\u00a0\u202f\u066c]/g, ""), g = this.f["goal"] ?? "visits", place = g.startsWith("place:");
            const r = q.setGoal(this.who, { site: this.w.site, kind: place ? "place" : "visits", word: place ? g.slice(6) : null, target: /^\d{1,9}$/.test(v) ? Number(v) : 0, by_day: this.f["until"] || this.until()[0] });
            if (r.ok) {
                this.f["target"] = "";
                this.note = { ok: true, text: t("qy_said_goal") };
            }
            else if (r.why === "wrong_state")
                this.note = { ok: false, text: t("qy_why_goal") };
            else
                said(r, "");
        }
        else if (k === "mvwatch") {
            const m = this.moved?.map ?? [];
            if (!m.length) {
                this.note = { ok: false, text: t("qy_mw_first") };
                return;
            }
            const r = q.watchMoved(this.who, this.w.site, m);
            if (r.ok) {
                const end = new Date(Date.parse(`${this.w.today}T00:00:00Z`) + QUERY_REG.moved.watch_days * 86_400_000).toISOString().slice(0, 10);
                this.w.moves = [...this.w.moves.filter((x) => !m.some(([a]) => a === x.old)), ...m.map(([a, b]) => ({ old: a, new: b, state: null, day: null, until: end }))];
                this.moved = null;
            }
            said(r, "qy_said_kept");
        }
        else if (k === "listing") {
            const r = q.addListing(this.who, this.w.site, this.f["listing"] ?? "");
            said(r, "qy_said_kept");
            if (r.ok)
                this.f["listing"] = "";
        }
        else if (k === "listingout") {
            const y = q.listings(this.w.site)[Number(x)];
            if (y)
                said(q.dropListing(this.who, this.w.site, y), "qy_said_out");
        }
        else if (k === "goalout")
            said(q.removeGoal(this.who, x), "qy_said_goal_out");
        else if (k === "client") {
            const r = q.addClient(this.who, this.f["client"] ?? "", "");
            if (r.ok) {
                this.f["client"] = "";
                said(r, "qy_said_client");
            }
            else if (r.why === "needs_reason" || r.why === "already_done")
                this.note = { ok: false, text: t(r.why === "already_done" ? "qy_why_client_twice" : "qy_why_client") };
            else
                said(r, "");
        }
        else if (k === "follow") {
            const l = (this.f["follow"] ?? "").split("\n").filter((v) => qyFault(v) === null);
            if (!l.length) {
                this.note = { ok: false, text: t("qy_why_words") };
                return;
            }
            const r = q.follow(this.who, this.w.site, l);
            if (!r.ok) {
                said(r, "");
                return;
            }
            this.join(l.map(qyNorm).filter((v) => q.followed(this.w.site).includes(v)).map((v) => [v, null]));
            this.note = { ok: r.full === 0, text: t("qy_said_follow", { a: r.added, b: r.full }) };
            if (!r.full)
                this.f["follow"] = "";
        }
        else if (k === "rows")
            this.found(this.f["rows"] ?? "");
        else if (k === "bring" && this.table && this.f["wordsof"] && q.rivals(this.w.site).includes(this.f["wordsof"])) {
            const g = qyReadTable(this.table).good, r = q.bringRivalWords(this.who, this.w.site, this.f["wordsof"], [...g]);
            if (!r.ok) {
                said(r, "");
                return;
            }
            this.table = null;
            this.f["rows"] = this.f["wordsof"] = "";
            this.note = { ok: true, text: t("qy_said_file", { n: g.size }) };
        }
        else if (k === "bring" && this.table) {
            const { good: g, prices } = qyReadTable(this.table), land = this.f["land"] ?? "", r = q.bring(this.who, [...g], this.w.today, land, prices);
            if (!r.ok) {
                said(r, "");
                return;
            }
            this.join([...g], land, prices);
            this.f["filand"] = land;
            this.table = null;
            this.f["rows"] = "";
            this.note = { ok: true, text: t("qy_said_file", { n: g.size }) };
        }
    }
    /** A chosen file: CSV, tab-separated or Excel, read on this device. */
    async file(b, kind = "") { this.note = null; const x = await qyOpenFile(b); if (kind === "links" && x !== null) {
        this.takeLinks(x);
        return;
    } if (kind === "history" && x !== null) {
        this.oldFile = x;
        this.f["hsorder"] = "";
        this.takeHistory(x);
        return;
    } if (x === null) {
        this.table = null;
        this.note = { ok: false, text: this.c.t("qy_why_file") };
    }
    else
        this.found(x); }
    /** The last days of the coming months: 1, 2, 3, 6 and 12 months from now. */
    until() { const d = new Date(`${this.w.today}T00:00:00Z`); return [1, 2, 3, 6, 12].map((m) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m + 1, 0)).toISOString().slice(0, 10)); }
    /** The first of the last 28 days, today included: what every card of visits covers, and says. */
    since() { return new Date(Date.parse(`${this.w.today}T00:00:00Z`) - 27 * 86_400_000).toISOString().slice(0, 10); }
    lastVisits() { const l = Object.values(this.w.live.visitsOf(this.w.site, "day", this.since())); return l.length ? l.reduce((n, x) => n + x, 0) : null; }
    /** A card's own sentence after the days it covers. */
    days(k = "") { const d = this.c.t("qy_ls_got", {}); return k ? `${d} · ${this.c.t(k)}` : d; }
    /** Visits of the calendar month so far: for goals and for the question about this month. */
    monthVisits() { const m = this.w.today.slice(0, 7), days = Object.entries(this.w.live.visitsOf(this.w.site, "day")).filter(([d]) => d.startsWith(m)); return days.length ? days.reduce((n, x) => n + x[1], 0) : null; }
    /** Each goal with today's real figure: visits of this month from the counter, places from the business's own figures. */
    goals() {
        const w = this.w, q = w.live, seen = this.monthVisits();
        return [...q.goals.values()].filter((g) => g.site === w.site).map((g) => { const at = g.kind === "visits" ? seen : (w.words.find((x) => qyNorm(x.word) === g.word)?.now || 0) / 10 || null; return { id: g.id, name: g.word ?? this.c.t("qy_goal_visits"), now: at === null ? this.c.t("qy_no_data") : this.c.num(at), to: this.c.num(g.target), by: this.c.day(g.by_day), state: qyGoalState(g, at, w.today) }; });
    }
    goalList(edit) { const t = this.c.t; return `<ul class="qv-list">${this.goals().map((g) => `<li class="qv-row qv-find"><span class="qv-main"><b>${qvEsc(g.name)}</b><span>${qvEsc(t("qy_goal_now", { a: g.now, b: g.to, c: g.by }))}</span></span><span class="qv-lvl${g.state === "reached" ? " good" : g.state === "missed" ? " medium" : " low"}">${qvEsc(t(g.state === "no_data" ? "qy_no_data" : `qy_goal_${g.state}`))}</span>${edit ? this.btn(`goalout:${g.id}`, t("qy_goal_out"), "soft", ` aria-label="${qvEsc(`${t("qy_goal_out")}: ${g.name}`)}"`) : ""}</li>`).join("")}</ul>`; }
    found(x) { this.table = qyFindTable(x); if (!this.table)
        this.note = { ok: false, text: this.c.t("qy_why_file") }; }
    /** The person's choice of the word column or the searches column. */
    column(which, i) { if (this.table && i >= (which === "price" ? -1 : 0) && i < this.table.head.length)
        this.table[which] = i; }
    /** Words with the figures of the person's own file join the list; an older figure of the same file kind is replaced, never added up. */
    join(l, land = "", prices = new Map()) { const w = this.w, at = new Map(w.words.map((x) => [qyNorm(x.word), x])); for (const [word, n] of l) {
        let x = at.get(word);
        if (!x) {
            x = { word, figs: [], click_bp: 0, price: 0, now: 0, before: 0, results: [] };
            w.words.push(x);
            at.set(word, x);
        }
        if (n !== null)
            x.figs = [...x.figs.filter((f) => f.source !== "planner_file" || (f.country ?? "") !== land), { source: "planner_file", value: n, day: w.today, ...(land ? { country: land } : {}), ...(prices.has(word) ? { price: prices.get(word) } : {}) }];
    } }
    about(f) { return [f.id, f.type ?? "", f.part ?? "", f.page].join("|"); }
    btn(act, label, kind = "soft", more = "") { return `<button type="button" class="qv-btn ${kind}" data-qy="${qvEsc(act)}"${more}>${qvEsc(label)}</button>`; }
    /** A card that would hold nothing says so, never an empty box. */
    card(title, body, sub = "") { if (!qvShows(body))
        body += `<p>${qvEsc(this.c.t("qy_no_data"))}</p>`; return `<section class="qv-card"><h2>${qvEsc(title)}</h2>${sub ? `<p class="qv-sub">${qvEsc(sub)}</p>` : ""}${body}</section>`; }
    /** A check's own words, or the shared words for page data and AI readers. */
    said(f) { const t = this.c.t; return f.type ? [t("qy_d_s", { type: f.type, part: f.part }), t("qy_d_f", { part: f.part })] : f.part ? [t("qy_ai_s", { part: f.part }), t("qy_ai_f")] : [t(`qc_${f.id}_s`), t(`qc_${f.id}_f`)]; }
    /** LynkAssist can write a title or a description; what it wrote waits under To approve. */
    askable(f) { const t = this.c.t, q = this.w.live, part = LiveQuery.partOf(f.id), pg = this.w.pages.find((p) => p.address === f.page); if (!part || (pg && (pg.hidden || pg.hops > 0 || pg.status !== 200)))
        return ""; const x = q.openFix(f.page, part); return x ? `<span class="qv-lvl low">${qvEsc(t(`qy_st_${x.state}`))}</span>` : QUERY_REG.roles.draft.includes(q.role(this.who) ?? "") ? this.btn(`askfix:${this.w.findings.indexOf(f)}`, t("qy_fix_ask"), "soft", ` aria-label="${qvEsc(`${t("qy_fix_ask")}: ${t(`qy_f_${part}`)} ${qvPath(f.page)}`)}"`) : ""; }
    finding(f) { const t = this.c.t, [say, fix] = this.said(f), p = f.page.startsWith("https://your-page") ? "" : new URL(f.page).pathname; return `<li class="qv-row qv-find"><span class="qv-lvl ${f.level}">${qvEsc(t(`qy_l_${f.level}`))}</span><span class="qv-main"><b>${qvEsc(say)}${f.count > 1 ? ` (${this.c.num(f.count)})` : ""}</b><span>${qvEsc(fix)}</span></span>${p ? `<code>${qvEsc(p)}</code>` : ""}${p ? this.askable(f) : ""}${p && this.w.live.hasTasks ? (this.w.live.tasked(this.about(f)) ? `<span class="qv-lvl low">${qvEsc(t("qy_in_task"))}</span>` : this.btn(`task:${this.w.findings.indexOf(f)}`, t("qy_to_task"), "soft", ` aria-label="${qvEsc(`${t("qy_to_task")}: ${fix}`)}"`)) : ""}</li>`; }
    bars(l) { return `<ul class="qv-bars">${l.map((x) => `<li><span>${qvEsc(x.name)}</span><b>${qvEsc(x.text)}</b><i style="inline-size:${Math.max(1, Math.round(x.bp / 100))}%"></i></li>`).join("")}</ul>`; }
    pct(bp) { return `${this.c.num(bp / 100)}%`; }
    // ---- one gate in front of every page: who may see this website, and only the buttons a person may use
    /** The pages of a role. A client's person never sees approvals, tools or the set up of the agency's other clients. */
    pages() { return this.w.live.role(this.who) === "client" ? QY_PAGES.filter((p) => !["approve", "tools", "setup"].includes(p)) : QY_PAGES; }
    mine() { return this.w.live.mySites(this.who).includes(this.w.site); }
    can(act) { const right = QV_RIGHT[act] ?? "research"; return right === "read" || QUERY_REG.roles[right].includes(this.w.live.role(this.who) ?? ""); }
    /** Takes out buttons a person may not use, the boxes that only fed them, and a card that then holds nothing. */
    gate(html) {
        const lost = (part) => { let main = false, any = false; const l = part.replace(/<button\b[^>]*data-qy="([a-z]+)[^"]*"[^>]*>[\s\S]*?<\/button>/g, (m, k) => (this.can(k) ? m : ((any = true), (main ||= m.startsWith('<button type="button" class="qv-btn main"')), ""))); return (main && !l.includes('class="qv-btn main"')) || (any && !l.includes('class="qv-btn')) ? l.replace(/<label class="qv-field">[\s\S]*?<\/label>/g, "").replace(/<div class="qv-pick">[\s\S]*?<\/div>/g, "") : l; };
        return html.replace(/<section class="qv-card">[\s\S]*?<\/section>/g, (m) => { const l = lost(m); return l === m || qvShows(l.replace(/<h2>[\s\S]*?<\/h2>|<h3>[\s\S]*?<\/h3>|<p class="qv-sub">[\s\S]*?<\/p>/g, "")) ? l : ""; }).replace(/<li class="qv-fix">[\s\S]*?<\/li>/g, (m) => (/class="qv-btn main"/.test(m) ? m : m.replace(/<label class="qv-field">[\s\S]*?<\/label>/g, "")));
    }
    draw() { return qvNamed(this.whole()); }
    whole() {
        if (this.page === "shop")
            return this.mine() ? this.shop() : `<p>${qvEsc(this.c.t("qy_not_shared"))}</p>`;
        if (this.page === "invited")
            return this.invited();
        if (this.page !== "report" && !this.pages().includes(this.page))
            this.page = "home";
        const t = this.c.t, q = this.w.live, wait = [...q.fixes.values()].filter((x) => x.state === "draft").length + this.w.drafts.length;
        return `<div class="qv"><header class="qv-head"><div><p class="qv-name" role="heading" aria-level="1">LynkQuery</p><p class="qv-sub">${qvEsc(t("qy_plain"))}</p>${q.mySites(this.who).length > 1 && this.mine() ? `<p class="qv-at">${qvEsc(qvApart(this.w.site))}</p>` : ""}</div>${this.c.host ? "" : this.btn("line", t(q.online ? "qy_go_offline" : "qy_go_online"))}</header>
<nav class="qv-nav tabs" aria-label="${qvEsc(t("qy_menu"))}" data-order="fixed" data-why="most_used">${this.pages().map((p) => `<button type="button" data-qy="go:${p}"${p === this.page ? ` aria-current="page"` : ""}>${qvEsc(t(`qy_p_${p}`))}${p === "approve" && wait ? ` <span class="qv-n">${this.c.num(wait)}</span>` : ""}</button>`).join("")}</nav>
${this.note ? `<p class="qv-note ${this.note.ok ? "ok" : "bad"}" role="status">${qvEsc(this.note.text)}</p>` : ""}${this.waiting()}<main class="qv-page" id="qv-page">${this.how()}${!q.sites.size && this.can("site") ? this.gate(this.firstSite()) : this.mine() ? this.gate(this[this.page]()) : this.card("LynkQuery", `<p>${qvEsc(t("qy_not_shared"))}</p>`)}${this.c.host && this.doc("en", "ltr") ? outputsHtml((k) => t(k), qvEsc, "out", "qv-btn soft").replace(/data-act=/g, "data-qy=") + (this.can("send") ? this.sendHtml() : "") : ""}</main></div>`;
    }
    /** What this page is for and where its figures come from, for whoever wants to know. */
    how() { const t = this.c.t, k = this.page; return !this.mine() || !/^(home|site|words|ranks|links|answers|visitors|approve|tools|setup)$/.test(k) ? "" : `<details class="qv-how"><summary>${qvEsc(t("qy_he"))}</summary><p>${qvEsc(t(`qy_he_${k}`))}</p></details>`; }
    /** What is not yet with the cloud, by its state and number; nothing shows when all of it is. */
    waiting() {
        const l = this.w.live.changes, one = (s) => { const n = l.filter((c) => c.state === s).length; return n && this.c.chip ? `${this.c.chip(s)} <span class="qv-n">${this.c.num(n)}</span>` : ""; }, h = [one("queued"), one("sent"), one("failed")].filter(Boolean).join(" ");
        const t = this.c.t, bad = l.filter((c) => c.state === "failed"), at = this.c.since?.() ?? null;
        return `${!this.w.live.online && at !== null ? `<p class="qv-state" role="status">${qvEsc(t("qy_kept_on", { d: this.c.day(new Date(at * 1000).toISOString().slice(0, 10)) }))}</p>` : ""}${h ? `<p class="qv-state" role="status">${h}</p>` : ""}${bad.length ? `<div class="qv-note bad" role="status"><p><b>${qvEsc(t("qy_not_taken"))}</b></p>${bad.slice(-5).map((c) => `<p>${qvEsc(`${t(QV_PARTS[c.kind] ?? "qy_nt")}: ${t(QY_WHYS.has(c.why ?? "") ? `qy_why_${c.why}` : "qy_why_again")}`)}</p>`).join("")}${this.btn("seen", t("qy_seen"))}</div>` : ""}`;
    }
    questions() { return Object.fromEntries(QY_ASKS.map((id) => [id, this.c.t(`qy_ask_${id}`)])); }
    /** The answer, only from what LynkQuery already keeps for this business; no figure means "No data". */
    answer() {
        const t = this.c.t, a = this.asked, w = this.w, q = w.live, none = (l) => (l.length ? l : [t("qy_no_data")]), at = (x) => (x ? this.c.num(x / 10) : t("qy_no_data"));
        if (!a)
            return null;
        if (a.kind === "word") {
            const x = w.words.find((y) => qyNorm(y.word) === a.word), j = x ? qyJoin(this.figsOf(x)) : null;
            return { title: a.word, go: "words", lines: [`${t("qy_places")}: ${at(x?.now ?? 0)}`, `${t("qy_searches")}: ${!j || j.state === "no_data" ? t("qy_no_data") : j.low === j.high ? this.c.num(j.low) : `${this.c.num(j.low)} – ${this.c.num(j.high)}`}`] };
        }
        const lines = {
            first: () => [this.three().map((x) => `${x.what}. ${x.more}`), "approve"],
            fell: () => [this.fellBars().map((x) => `${x.name}: ${x.text}`), "ranks"],
            visits: () => { const g = this.monthVisits(); return [g === null ? [] : [`${t("qy_goal_visits")}: ${this.c.num(g)}`, ...this.visitBars("source", `${this.w.today.slice(0, 7)}-01`).map((x) => `${x.name}: ${x.text}`)], "visitors"]; },
            places: () => [this.tracked().map((x) => `${x.word}: ${at(x.now)}`), "ranks"],
            missing: () => [q.searches(w.site, false).map((x) => `${x.word}: ${this.c.num(x.n)}`), "visitors"],
            goals: () => [this.goals().map((g) => `${g.name}: ${t(g.state === "no_data" ? "qy_no_data" : `qy_goal_${g.state}`)}. ${t("qy_goal_now", { a: g.now, b: g.to, c: g.by })}`), "setup"],
            health: () => [w.health === null ? [] : [`${this.c.num(w.health)}/${this.c.num(100)}`, t("qy_health_sub", { n: this.c.num(this.many("findings")), all: qyChecksTotal() })], "site"]
        };
        const [l, go] = lines[a.id]();
        return { title: t(`qy_ask_${a.id}`), lines: none(l), go };
    }
    askCard() {
        const t = this.c.t, a = this.answer();
        return this.card(t("qy_ask"), `<label class="qv-field"><span>${qvEsc(t("qy_ask_label"))}</span><input id="qin-ask" data-in="qin-ask" data-qin="ask" data-enter="ask" aria-label="${qvEsc(t("qy_ask_label"))}" value="${qvEsc(this.f["ask"])}" placeholder="${qvEsc(t("qy_ask_fell"))}"></label>${this.btn("ask", t("qy_ask_do"), "main")}${a ? `<div role="status" class="qv-ans"><p><b>${qvEsc(a.title)}</b></p><ul class="qv-list">${a.lines.map((x) => `<li class="qv-row"><span>${qvEsc(x)}</span></li>`).join("")}</ul>${this.btn(`go:${a.go}`, t("qy_open"))}</div>` : ""}<div class="qv-asks" data-order="fixed" data-why="most_used">${QY_ASKS.map((id) => `<button type="button" class="qv-btn soft" data-qy="ask:${id}">${qvEsc(t(`qy_ask_${id}`))}</button>`).join("")}</div>`, t("qy_ask_sub"));
    }
    /** What the cloud's last whole check changed, and the health of each check before it. */
    checked() {
        const t = this.c.t, r = this.w.report, L = r.last, day = (s) => this.c.day(new Date(s * 1000).toISOString().slice(0, 10));
        return this.card(t("qy_health"), `${L ? `<p class="qv-sub">${qvEsc(t("qy_ck_last", { d: day(L.ended), a: L.new, b: L.fixed, c: L.back }))}</p>` : ""}${r.running ? `<p class="qv-note ok" role="status">${qvEsc(t("qy_ck_run"))}</p>` : this.btn("check", t("qy_ck_do"), "main")}${r.history.length > 1 ? `<h3>${qvEsc(t("qy_ck_hist"))}</h3>${this.bars(r.history.slice(-6).map((x) => ({ name: day(x.at), bp: x.health * 100, text: `${this.c.num(x.health)}/${this.c.num(100)}` })))}` : ""}`);
    }
    /** The Storefront's plain view: who came, from where, with which words, and what they missed. The same figures as in the whole service. */
    shop() {
        const t = this.c.t, w = this.w, seen = this.lastVisits(), miss = w.live.searches(w.site, false).slice(0, 5), th = this.three().slice(0, 1);
        return `<div class="qv"><h2>${qvEsc(t("qy_sf"))}</h2><p class="qv-sub">${qvEsc(t("qy_sf_sub"))}</p><div class="qv-cols">${this.card(t("qy_came"), `<p><b>${qvEsc(this.days())}: ${seen === null ? qvEsc(t("qy_no_data")) : this.c.num(seen)}</b></p>${this.bars(this.visitBars("source"))}`)}${this.card(t("qy_places"), `<ul class="qv-list">${this.tracked().slice(0, 5).map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(x.word)}</b></span><strong>${x.now ? this.c.num(x.now / 10) : qvEsc(t("qy_no_data"))}</strong></li>`).join("")}</ul>`)}${miss.length ? this.card(t("qy_nothing_found"), `<ul class="qv-list">${miss.map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(x.word)}</b></span><strong>${this.c.num(x.n)}</strong></li>`).join("")}</ul>`, t("qy_nothing_found_sub")) : ""}${th.map((x) => this.card(t("qy_ask_first"), `<p><b>${qvEsc(x.what)}</b></p><p class="qv-sub">${qvEsc(x.more)}</p>`)).join("")}</div>${this.btn("go:home", t("qy_open"))} </div>`;
    }
    news() {
        const t = this.c.t, w = this.w, q = w.live, L = w.report.last, at = (n) => this.c.num(n / 10), sites = q.rivals(w.site);
        return qyWhatChanged({ today: w.today, limit: q.limit(w.site), words: this.tracked(), rivals: w.rivals.filter((r) => sites.includes(r.rival)), check: L ? { day: new Date(L.ended * 1000).toISOString().slice(0, 10), new: L.new, fixed: L.fixed, back: L.back } : null, lost: w.open && !w.open.wait ? { day: w.open.day, n: w.open.lost.length } : null, goals: this.goals().map((g) => ({ name: g.name, state: g.state, day: w.today })), rising: w.rising, wrong: this.wrongs().filter((x) => x.row.state !== "right_now").map((x) => ({ assistant: x.row.assistant, fact: x.row.fact, day: w.live.noted(w.site).filter((n) => n.assistant === x.row.assistant && n.fact === x.row.fact).map((n) => n.day).sort().pop() ?? w.today })) }).map((n) => ({ day: this.c.day(n.day), ...(n.kind === "place" ? { text: t("qy_nw_place", { w: n.word, a: at(n.from), b: at(n.to) }), go: "ranks" } : n.kind === "rival" ? { text: `${qvApart(n.rival)}: ${t(`qy_rc_${n.what}`)}`, go: "links" } : n.kind === "check" ? { text: t("qy_nw_check", { a: n.new, b: n.fixed, c: n.back }), go: "site" } : n.kind === "lost" ? { text: t("qy_nw_lost", { n: n.n }), go: "links" }
                : n.kind === "goal" ? { text: `${n.name}: ${t(`qy_goal_${n.state}`)}`, go: "setup" } : n.kind === "rising" ? { text: `${t("qy_ri")}: ${n.word}`, go: "words" } : { text: t("qy_nw_wrong", { a: qvApart(n.assistant), b: n.fact }), go: "answers" }) }));
    }
    newsCard() { const t = this.c.t, l = this.news().slice(0, 8); return this.card(t("qy_nw"), l.length ? `<ul class="qv-list">${l.map((x) => `<li class="qv-row qv-find"><span class="qv-main"><b>${qvEsc(x.text)}</b><span>${qvEsc(x.day)}</span></span>${this.btn(`go:${x.go}`, t("qy_open"), "soft", ` aria-label="${qvEsc(`${t("qy_open")}: ${x.text}`)}"`)}</li>`).join("")}</ul>` : `<p>${qvEsc(t("qy_nothing"))}</p>`); }
    listOf(l, apart = false) { return `<ul class="qv-list">${l.map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(apart ? qvApart(x.name) : x.name)}</b><span>${qvEsc(x.text)}</span></span></li>`).join("")}</ul>`; }
    themeRows() { return (this.themes ?? []).map((x) => ({ name: x.word, text: this.c.t("qy_rw_row", { a: x.reviews, b: x.good, c: x.bad }) })); }
    /** Items out of stock in the own shop that a word is about: every word of it stands in the item's name. */
    outOf(words) {
        const out = this.w.shop?.out ?? [], W = words.map((x) => qhPlain(x).trim().split(" ")), l = out.filter((name) => W.some((w) => w[0] && w.every((y) => qhPlain(name).includes(/[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/.test(y) ? y : ` ${y} `))));
        return l.length ? `<p><b>${qvEsc(this.c.t("qy_out_of", { n: l.slice(0, 5).join(", ") }))}</b></p>` : "";
    }
    reviewCard() { const t = this.c.t, n = this.w.shop?.reviews ?? 0; if (this.w.brought) {
        this.f["reviews"] = this.w.brought.join("\n");
        this.w.brought = null;
        this.themes = null;
    } return this.card(t("qy_rw"), `${this.area("reviews", t("qy_rw"), t("qy_rw_hint"), false)}${n ? this.btn("takereviews", t("qy_rw_take", { n })) : ""}${this.btn("themes", t("qy_rw_do"), "main")}${this.themes ? `<div role="status">${this.themes.length ? this.listOf(this.themeRows()) : `<p>${qvEsc(t("qy_nothing"))}</p>`}</div>` : ""}`, t("qy_rw_sub")); }
    calRows() { const w = this.w, name = (l) => l.map((m) => this.c.month?.(m) ?? this.c.num(m)).join(", "); return qyCalendar(w.live.history(w.site), w.live.followed(w.site), Number(w.today.slice(5, 7))).map((x) => ({ name: x.word, text: this.c.t("qy_ss_season", { a: name(x.peaks), b: name(x.prepare) }) })); }
    calCard() { const l = this.calRows(); return this.card(this.c.t("qy_cl"), l.length ? this.listOf(l) : `<p>${qvEsc(this.c.t("qy_ss_no_data"))}</p>`); }
    topicRows() {
        const t = this.c.t, w = this.w, names = w.live.rivals(w.site), mine = { name: t("qy_lk_mine"), pages: w.pages.filter((p) => p.status === 200).map((p) => ({ title: p.title, heads: [p.h1], words: p.words.length })) };
        return qyTopicMap(w.live.followed(w.site).slice(0, 12), [mine, ...w.rivals.filter((r) => names.includes(r.rival)).map((r) => ({ name: r.rival, pages: r.pages.filter((p) => p.read).map((p) => ({ title: p.title ?? "", heads: p.heads ?? [], words: p.words ?? 0 })) }))]).map((x) => ({ name: x.word, text: x.cover.map((c, i) => `${i ? qvApart(c.name) : c.name}: ${t(c.how === "no_data" ? "qy_no_data" : `qy_tm_${c.how}`)}`).join(" · ") }));
    }
    topicCard() { const t = this.c.t, l = this.topicRows(); return l.length && this.w.live.rivals(this.w.site).length ? this.card(t("qy_tm"), this.listOf(l), t("qy_tm_sub")) : ""; }
    worthRows() { const t = this.c.t; return this.w.linkFacts.map((x) => ({ name: x.site, text: [t(`qy_lq_${qyLinkWords(x)}`), ...(x.counts ? [...(x.popular ? [t("qy_ww_band")] : []), ...(x.topic ? [t("qy_lq_topic")] : [])] : [t("qy_lq_marked")])].join(" · ") })); }
    /** Many harmful links in a few days: every website with its reasons, any of them left out by a person; the file is saved, never sent. */
    harmCard() {
        const t = this.c.t, h = this.w.harm;
        if (!h)
            return "";
        const may = this.can("hmsave");
        return this.card(t("qy_hm"), `<p><b>${qvEsc(t("qy_hm_got", { a: h.bad, b: h.all, c: this.c.day(h.since), d: this.c.day(h.until) }))}</b></p><p>${qvEsc(t("qy_hm_warn"))}</p>${h.read < h.of ? `<p class="qv-sub">${qvEsc(t("qy_hm_read", { a: h.read, b: h.of }))}</p>` : ""}<ul class="qv-list">${h.sites.slice(0, 50).map((x) => { const out = this.harmOut.has(x.site); return `<li class="qv-row"><span class="qv-main"><b>${qvEsc(qvApart(x.site))}</b><span>${qvEsc(x.signs.map((s) => t(`qy_hs_${s}`)).join(" · "))}</span></span>${may ? this.btn(`hmout:${x.site}`, t(out ? "qy_hm_back" : "qy_hm_out"), "soft", ` aria-label="${qvEsc(`${t(out ? "qy_hm_back" : "qy_hm_out")}: ${x.site}`)}"`) : ""}</li>`; }).join("")}</ul>${may ? `${this.btn("hmsave", t("qy_hm_save"), "main")}${this.btn("hmfine", t("qy_hm_keep"))}` : ""}`);
    }
    proofCard() { const t = this.c.t, l = this.w.proofs; return l.length ? this.card(t("qy_px"), this.listOf(l.map((x) => ({ name: t(`qy_f_${x.part}`), text: `${t(`qy_pv_${x.answer}`)} · ${t("qy_pv_range", { a: this.c.num(x.low), b: this.c.num(x.high) })}` }))), t("qy_px_sub")) : ""; }
    worthCard() { const l = this.worthRows(); return l.length ? this.card(this.c.t("qy_lq"), this.listOf(l.slice(0, 50), true)) : ""; }
    factsPageCard() { const t = this.c.t, l = this.w.live.facts(this.w.site); return l.length ? this.card(t("qy_fp"), `${this.listOf(l.map((x) => ({ name: x.name, text: qvApart(x.value) })))}${this.btn("save:facts", t("qy_fp_do"), "main")}`, t("qy_fp_sub")) : ""; }
    learnLines() { const t = this.c.t, b = qvCents(this.f["budget"] ?? ""), x = qyLearn(this.w.live.adResults(this.w.site), b); return !x ? [] : [t("qy_lr_got", { a: this.c.money(x.price), b: this.c.num(x.buyers_bp / 100) }), ...(x.next ? [t("qy_lr_next", { a: x.next.clicks, b: x.next.orders })] : []), ...(x.error_bp === null ? [] : [t("qy_lr_err", { a: this.c.num(x.error_bp / 100) })])]; }
    learnCard() {
        const t = this.c.t, l = this.learnLines(), num = (id, label, hint) => `<label class="qv-field"><span>${qvEsc(label)}</span><input inputmode="decimal" id="qin-${id}" data-in="qin-${id}" data-qin="${id}" aria-label="${qvEsc(label)}" value="${qvEsc(this.f[id] ?? "")}" placeholder="${qvEsc(hint)}"></label>`;
        return this.card(t("qy_lr"), `${l.map((x, i) => `<p>${i ? "" : "<b>"}${qvEsc(x)}${i ? "" : "</b>"}</p>`).join("")}<div class="qv-two">${num("lrclicks", t("qy_clicks"), this.c.num(210))}${num("lrcost", t("qy_cost"), this.c.num(254))}${num("lrorders", t("qy_orders"), this.c.num(7))}${num("lrexp", t("qy_lr_exp"), this.c.num(240))}</div>${this.btn("result", t("qy_keep_it"), "main")}`, t("qy_lr_sub"));
    }
    freeRows() { return qyFree(this.w.words.map((x) => ({ ...x, price: this.priceOf(x) }))).map((x) => ({ name: x.word, text: this.c.t("qy_fr_row", { a: this.c.num(x.now / 10), b: this.c.money(x.price) }) })); }
    freeCard() { const t = this.c.t, l = this.freeRows(); return l.length ? this.card(t("qy_fr"), this.listOf(l), t("qy_fr_sub")) : ""; }
    meaningCard() { const t = this.c.t; return this.card(t("qy_gl"), `<ul class="qv-list">${["health", "place", "score", "link", "robot", "plan"].map((k) => `<li class="qv-row"><span>${qvEsc(t(`qy_gl_${k}`))}</span></li>`).join("")}</ul>`); }
    /** Who changed what, the newest first, for whoever answers for the business. An inner number is never shown. */
    /** One line of the log in words: which part of LynkQuery, what was done, and to what. */
    whatChanged(x) {
        const t = this.c.t, day = this.c.day(new Date(x.at * 1000).toISOString().slice(0, 10)), out = (x.what === "unfollow" || /_(removed|ended|left|off|out|gone)$/.test(x.what)), f = this.w.live.fixes.get(x.about), k = x.what.replace(/_(removed|ended|connected|left|joined|off|on|out|set|added|proven|made|kept|draft|page|key)$/, "");
        const part = f ? `${t(`qy_f_${f.check}`)} ${qvApart(qvPath(f.page))}` : QV_PARTS[k] ? t(QV_PARTS[k]) : "", done = f ? t(`qy_st_${f.state === "draft" ? "draft" : { fix_approved: "approved", fix_refused: "refused", fix_live: "live", fix_undone: "undone" }[x.what] ?? "draft"}`) : t(out ? "qy_wh_removed" : "qy_wh_added");
        return { name: x.who || String(QV_NAMES["me"]), text: [part, done, ...(f || !x.about || x.about === this.w.site || /^[a-z]\d[0-9a-z]*$|^\d+$/.test(x.about) ? [] : [/^\d{4}-\d{2}-\d{2}$/.test(x.about) ? this.c.day(x.about) : qvApart(x.about)]), day].filter(Boolean).join(" · ") };
    }
    whoCard() {
        const t = this.c.t, q = this.w.live;
        if (!["owner", "manager"].includes(q.role(this.who) ?? ""))
            return "";
        const l = q.log.filter((x) => x.what !== "refused").slice(-30).reverse();
        if (!l.length)
            return "";
        return this.card(t("qy_wh"), this.listOf(qvSum(l.map((x) => this.whatChanged(x)), this.c.num)));
    }
    /** Every website of the business in one row, for whoever may see it. */
    siteRows() { const t = this.c.t, mine = this.w.live.mySites(this.who), n = (x) => (x === null ? t("qy_no_data") : this.c.num(x)); return this.w.all.filter((x) => mine.includes(x.site)).map((x) => ({ name: x.site, health: x.health === null ? t("qy_no_data") : `${this.c.num(x.health)}/${this.c.num(100)}`, about: [t("qy_al_row", { a: n(x.visits), b: n(x.before) }), t("qy_al_words", { a: x.up, b: x.down })] })); }
    /** A business without any website yet: the one thing to do first. */
    firstSite() { const t = this.c.t; return this.card(t("qy_sh"), `<label class="qv-field"><span>${qvEsc(t("qy_site_label"))}</span><input type="url" inputmode="url" id="qin-site" data-in="qin-site" data-qin="site" data-enter="site" aria-label="${qvEsc(t("qy_site_label"))}" value="${qvEsc(this.f["site"] ?? "")}" placeholder="${QV_SITE}"></label>${this.btn("site", t("qy_site_add"), "main")}`); }
    /** What is worth doing first. Money is named only where sales are known; else the order is: what made visits fall, what waits for a yes, the worst faults. */
    three() {
        const t = this.c.t, w = this.w, go = { fix: "approve", write: "words", link: "links", advert: "words", answer: "answers" }, l = QY_AUTO.three_things(w.things) ?? [];
        if (l.length)
            return l.map((x) => ({ what: t(x.what), more: t("qy_worth", { money: this.c.money(x.worth), n: x.minutes }), go: go[x.kind] }));
        const fell = w.drop.filter((d) => d.hidden || d.status >= 400).slice(0, 2).map((d) => ({ what: `${t(d.hidden ? "qy_c_hidden" : "qy_c_page_broken")}: ${qvApart(d.page)}`, more: t("qy_al_row", { a: d.after.clicks, b: d.before.clicks }), go: "site" })), wait = [...w.live.fixes.values()].filter((f) => f.site === w.site && f.state === "draft").length, lvl = ["high", "medium", "low"];
        return [...fell, ...(wait ? [{ what: t("qy_fixes"), more: this.c.num(wait), go: "approve" }] : []), ...[...w.findings].sort((a, b) => lvl.indexOf(a.level) - lvl.indexOf(b.level)).map((f) => { const [say, fix] = this.said(f); return { what: `${say}: ${qvApart(qvPath(f.page))}`, more: fix, go: "site" }; })].slice(0, 3);
    }
    sitesCard() {
        const t = this.c.t, l = this.siteRows();
        if (l.length < 2)
            return "";
        return this.card(t("qy_al"), `<ul class="qv-list">${l.map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(qvApart(x.name))}</b>${x.about.map((y) => `<span>${qvEsc(y)}</span>`).join("")}${this.c.open && x.name !== this.w.site ? this.btn(`open:${x.name}`, t("qy_open"), "soft", ` aria-label="${qvEsc(`${t("qy_open")}: ${x.name}`)}"`) : ""}</span><strong>${qvEsc(x.health)}</strong></li>`).join("")}</ul>`, t("qy_al_sub"));
    }
    /** What the business did, on its day, beside what changed afterwards. */
    notesCard() {
        const t = this.c.t, w = this.w, may = w.live.role(this.who) !== "viewer", at = Date.parse(w.today), days = Array.from({ length: 31 }, (_, i) => new Date(at - i * 86_400_000).toISOString().slice(0, 10));
        return this.card(t("qy_nt"), `<ul class="qv-list">${w.live.marks(w.site).slice(0, 20).map((m, i) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(m.text)}</b><span>${qvEsc(this.c.day(m.day))}</span></span>${may ? this.btn(`markout:${i}`, t("qy_old_remove"), "soft", ` aria-label="${qvEsc(`${t("qy_old_remove")}: ${m.text}`)}"`) : ""}</li>`).join("")}</ul>${may ? `${this.input("nttext", t("qy_nt_label"), t("qy_nt_hint"))}${this.choose("ntday", t("qy_nt_when"), days.map((d) => [d, this.c.day(d)]))}${this.btn("mark", t("qy_keep_it"), "main")}` : ""}`, t("qy_nt_sub"));
    }
    wayRows() { return qyWays(this.w.live.ways(this.w.site)).map((x) => ({ name: this.c.t("qy_wy_row", { a: qvApart(x.from), b: qvApart(x.to) }), text: this.c.num(x.n) })); }
    waysCard() { const t = this.c.t, l = this.wayRows(); return this.card(t("qy_wy"), l.length ? `<ul class="qv-list">${l.map((x) => `<li class="qv-row"><span class="qv-main"><span>${qvEsc(x.name)}</span></span><strong>${x.text}</strong></li>`).join("")}</ul>` : `<p>${qvEsc(t("qy_no_data"))}</p>`, this.days("qy_wy_sub")); }
    partRows() { const w = this.w; return (w.many?.parts ?? qyWebParts(w.pages.map((p) => new URL(p.address).pathname), w.live.visitsOf(w.site, "page", this.since()), w.findings.filter((f) => f.page.startsWith("http")).map((f) => new URL(f.page).pathname))).slice(0, 20).map((x) => ({ name: x.part, text: this.c.t("qy_pt_row", { a: x.pages, b: x.visits, c: x.faults }) })); }
    partsCard() { const t = this.c.t, l = this.partRows(); return this.card(t("qy_tp_parts"), l.length ? `<ul class="qv-list">${l.map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(qvApart(x.name))}</b><span>${qvEsc(x.text)}</span></span></li>`).join("")}</ul>` : `<p>${qvEsc(t("qy_no_data"))}</p>`, this.days()); }
    /** The own account's figures first; without them the tool that knows most of the label's words. */
    labelRows() {
        const t = this.c.t, w = this.w, H = w.live.history(w.site);
        return w.live.allTags(w.site).map((tag) => { const words = w.live.followed(w.site).filter((x) => w.live.tags(w.site, x).includes(tag)), r = H.map((h) => ({ h, r: qyLabelTrail(tag, words, h) })).filter((x) => x.r).sort((a, b) => (a.h.tool === "" ? -1 : b.h.tool === "" ? 1 : b.r.words - a.r.words))[0]?.r; return { name: tag, text: r ? t("qy_lo_row", { a: this.c.num(r.first.value / 10), b: this.c.day(r.first.day), c: this.c.num(r.last.value / 10), d: this.c.day(r.last.day), n: r.words }) : t("qy_no_data") }; });
    }
    labelsCard() { const t = this.c.t, l = this.labelRows(); return !l.length ? "" : this.card(t("qy_lo"), `<ul class="qv-list">${l.map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(x.name)}</b><span>${qvEsc(x.text)}</span></span></li>`).join("")}</ul>`, t("qy_lo_sub")); }
    toneBars() { const x = this.w.ai.result.tone; if (!x)
        return []; const k = ["good", "bad", "both", "none"], p = qyParts100(k.map((y) => x[y])); return k.map((y, i) => ({ name: this.c.t(`qy_tn_${y}`), bp: p[i], text: `${this.pct(p[i])} · ${this.c.num(x[y])}` })); }
    toneCard() {
        const t = this.c.t, q = this.w.live, l = q.tones(this.w.site), b = this.toneBars(), may = q.role(this.who) !== "viewer";
        return this.card(t("qy_tn"), `${b.length ? this.bars(b) : `<p>${qvEsc(t("qy_no_data"))}</p>`}<ul class="qv-list">${l.map((x, i) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(x.word)}</b><span>${qvEsc(t(x.good ? "qy_tn_good" : "qy_tn_bad"))}</span></span>${may ? this.btn(`toneout:${i}`, t("qy_old_remove"), "soft", ` aria-label="${qvEsc(`${t("qy_old_remove")}: ${x.word}`)}"`) : ""}</li>`).join("")}</ul>${may ? `${this.input("tnword", t("qy_tn_word"), t("qy_tn_hint"))}${this.choose("tnkind", t("qy_tn_kind"), [["good", t("qy_tn_good")], ["bad", t("qy_tn_bad")]])}${this.btn("tone", t("qy_keep_it"), "main")}` : ""}`, t("qy_tn_sub"));
    }
    tellCard() {
        const t = this.c.t, w = this.w, on = w.live.announcing(w.site), big = this.many("pages") > w.pages.length && !w.list, n = big || w.list ? this.many("list") : qySiteList(w.pages).n, bad = on && (w.tell.state === "no_file" || w.tell.state === "refused");
        return this.card(t("qy_sl"), `${n ? this.btn(big ? "wholelist" : "save:list", t("qy_sl_do", { n: this.c.num(n) }), "main") : `<p>${qvEsc(t("qy_no_data"))}</p>`}<h3>${qvEsc(t("qy_te"))}</h3><p>${qvEsc(t("qy_te_sub"))}</p><p>${qvEsc(t("qy_te_how", { f: qvApart(`${w.tell.key}.txt`) }))}</p><pre class="qv-code" tabindex="0" aria-label="${qvEsc(t("qy_add_code"))}"><code>${qvEsc(w.tell.key)}</code></pre>${bad ? `<p class="qv-note bad" role="status">${qvEsc(t(`qy_te_${w.tell.state}`))}</p>` : ""}${["owner", "manager"].includes(w.live.role(this.who) ?? "") ? this.btn("announce", t(on ? "qy_te_off" : "qy_te_on"), on ? "soft" : "main") : `<p class="qv-sub">${qvEsc(t(on ? "qy_te_is" : "qy_te_not"))}</p>`}`, t("qy_sl_sub"));
    }
    limitCard() { const t = this.c.t; return this.card(t("qy_lm"), `<label class="qv-field"><span>${qvEsc(t("qy_lm_label"))}</span><input inputmode="numeric" id="qin-limit" data-in="qin-limit" data-qin="limit" aria-label="${qvEsc(t("qy_lm_label"))}" value="${qvEsc(this.f["limit"] || this.c.num(this.w.live.limit(this.w.site)))}" placeholder="${this.c.num(3)}"></label>${this.btn("limit", t("qy_keep_it"), "main")}`, t("qy_lm_sub")); }
    topCard() {
        const t = this.c.t, r = qyTopPages(this.w.live.visitsOf(this.w.site, "page", this.since())), row = (a, b, c = "") => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(qvApart(a))}</b>${c ? `<span>${qvEsc(c)}</span>` : ""}</span><strong>${b}</strong></li>`;
        return this.card(t("qy_tp"), r.all ? `<ul class="qv-list">${r.pages.map((x) => row(x.path, this.c.num(x.visits), this.pct(x.share_bp))).join("")}</ul>${r.parts.length > 1 ? `<h3>${qvEsc(t("qy_tp_parts"))}</h3><ul class="qv-list">${r.parts.slice(0, 10).map((x) => row(x.part, this.c.num(x.visits))).join("")}</ul>` : ""}` : `<p>${qvEsc(t("qy_no_data"))}</p>`, this.days());
    }
    /** How much there is in all on a big website; a small one shows everything. */
    many(k) { const w = this.w, m = w.many?.[k] ?? 0; return Math.max(m, k === "pages" ? w.pages.length : k === "findings" ? w.findings.length : k === "words" ? w.words.length : k === "old" ? w.old.length : 0); }
    opened = new Set();
    /** A long list: its first rows, and the rest when asked for, so the cards after it stay within reach. */
    long(title, rows, all = rows.length) {
        const t = this.c.t, open = this.opened.has(title), n = 500, word = t(open ? "qy_fewer" : "qy_see_all");
        return `${open ? this.part(Math.min(n, rows.length), all) : ""}<ul class="qv-list">${rows.slice(0, open ? n : 12).join("")}</ul>${rows.length > 12 ? this.btn(`all:${title}`, word, "soft", ` aria-label="${qvEsc(`${word}: ${t(title)}`)}" aria-expanded="${open}"`) : ""}`;
    }
    part(a, b) { return b > a ? `<p class="qv-sub">${qvEsc(this.c.t("qy_shown_of", { a: this.c.num(a), b: this.c.num(b) }))}</p>` : ""; }
    // ---- one page for a client, a partner or the team: only what is on the other screens, never a figure of its own
    partName(p) { return this.c.t({ health: "qy_health", visits: "qy_goal_visits", places: "qy_places", goals: "qy_goals", pages: "qy_tp", news: "qy_nw", todo: "qy_three", labels: "qy_lo", ways: "qy_wy", parts: "qy_tp_parts", rivals: "qy_rv", links: "qy_lk", named: "qy_named", tone: "qy_tn", facts: "qy_fc" }[p]); }
    /** The month a report tells of, as the cloud kept it at its end; null for a report of today. */
    period = null;
    /** "1 December 2026 – 31 December 2026" for a month that ended, the last 28 days for a report of now. */
    when() { const m = this.period && this.period.figs[this.w.site] ? this.period.month : ""; if (!m)
        return `${this.c.day(this.since())} – ${this.c.day(this.w.today)}`; const e = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).toISOString().slice(0, 10); return `${this.c.day(`${m}-01`)} – ${this.c.day(e)}`; }
    reportSections(marks = true) {
        const t = this.c.t, w = this.w, M = this.period?.figs[w.site], now = this.since(), seen = M ? M.visits : this.lastVisits(), health = M ? M.health : w.health, top = qyTopPages(M ? Object.fromEntries(M.pages) : w.live.visitsOf(w.site, "page", now)), at = (x) => (x ? this.c.num(x / 10) : t("qy_no_data")), count = (n) => (n === null ? t("qy_no_data") : this.c.num(n)), said = (l) => l.map((x) => `${x.name}: ${x.text}`), all = {
            health: [health === null ? t("qy_no_data") : `${this.c.num(health)}/${this.c.num(100)}`], visits: [count(seen), ...this.visitBars("source", now, M ? Object.fromEntries(M.sources) : undefined).map((x) => `${x.name}: ${x.text}`)], places: (M ? M.places : this.tracked().slice(0, 10).map((x) => [x.word, x.now])).map(([x, y]) => `${qvApart(x)}: ${at(y)}`),
            goals: this.goals().map((g) => `${g.name}: ${t("qy_goal_now", { a: g.now, b: g.to, c: g.by })}`), pages: top.pages.slice(0, 5).map((x) => `${qvApart(x.path)}: ${this.c.num(x.visits)}`), news: [...this.news().slice(0, 6).map((x) => `${x.day}: ${x.text}`), ...w.live.marks(w.site).slice(0, 3).map((m) => `${this.c.day(m.day)}: ${m.text}`)],
            todo: this.three().map((x) => x.what), labels: said(this.labelRows()), ways: said(this.wayRows()), parts: said(this.partRows().map((x) => ({ ...x, name: qvApart(x.name) }))), rivals: w.rivals.filter((x) => w.live.rivals(w.site).includes(x.rival)).map((x) => `${qvApart(x.rival)}: ${x.visits ? t("qy_rv_visits", { a: x.visits.low, b: x.visits.high }) : t("qy_no_data")}`), links: this.linkFigures().sites.slice(0, 10).map((x) => `${qvApart(x.site)}: ${this.c.num(x.links)}`), named: said(this.namedBars()), tone: said(this.toneBars()), facts: w.live.facts(w.site).map((x) => `${x.name}: ${x.value}`)
        };
        const clean = (l) => (marks ? l : l.map((x) => x.replace(/[\u2066\u2069]/g, "")));
        /* a client with several websites: the others follow, each with its own month */
        const more = Object.entries(this.period?.figs ?? {}).filter(([s]) => s !== w.site && w.live.mySites(this.who).includes(s)).map(([s, m]) => ({ heading: marks ? qvApart(s) : s, lines: clean([`${t("qy_goal_visits")}: ${count(m.visits)}`, ...(m.health === null ? [] : [`${t("qy_health")}: ${this.c.num(m.health)}/${this.c.num(100)}`]), ...m.places.slice(0, 5).map(([x, y]) => `${qvApart(x)}: ${at(y)}`)]) }));
        return [...this.parts.filter((p) => all[p]?.length).map((p) => ({ heading: this.partName(p), lines: clean(all[p]) })), ...more];
    }
    /** The person chooses the parts and their order, writes a note, and may keep the report for every month. */
    reportCard() {
        const t = this.c.t, q = this.w.live, may = q.role(this.who) !== "viewer", rest = QUERY_REG.reports.parts.filter((p) => !this.parts.includes(p)).map((p) => ({ p, name: this.partName(p) })), mine = q.sheets(this.w.site), say = (act, word, about) => this.btn(act, t(word), "soft", ` aria-label="${qvEsc(`${t(word)}: ${about}`)}"`);
        return this.card(t("qy_rp"), `${mine.length ? `<h3>${qvEsc(t("qy_rb_list"))}</h3><ul class="qv-list">${mine.map((x, i) => `<li class="qv-row qv-find"><span class="qv-main"><b>${qvEsc(x.name)}</b>${x.monthly ? `<span>${qvEsc(t("qy_rb_monthly"))}</span>` : ""}</span>${say(`sheet:${i}`, "qy_open", x.name)}${may ? say(`sheetout:${i}`, "qy_old_remove", x.name) : ""}</li>`).join("")}</ul>` : ""}${this.input("rpfor", t("qy_rp_for"), QV_CLIENT)}${this.area("rpnote", t("qy_rb_note"), t("qy_rb_note_h"), false)}<p>${qvEsc(t("qy_rp_in"))}</p><ol class="qv-list" data-order="fixed" data-why="steps">${this.parts.map((p, i) => `<li class="qv-row qv-find"><span class="qv-main"><b>${qvEsc(this.partName(p))}</b></span>${i ? say(`partup:${p}`, "qy_rb_up", this.partName(p)) : ""}${say(`part:${p}`, "qy_old_remove", this.partName(p))}</li>`).join("")}</ol>${rest.length ? `${this.choose("rpadd", t("qy_rb_add"), rest.map((x) => [x.p, x.name]))}${this.btn("partadd", t("qy_rb_add"))}` : ""}<div class="qv-acts">${this.btn("go:report", t("qy_rp_do"), "main")}</div>${may ? `<div class="qv-acts">${this.btn("keepsheet", t("qy_rb_keep"))}${this.btn("keepmonthly", t("qy_rb_month"))}</div><p class="qv-sub">${qvEsc(t("qy_rb_person"))}</p>` : ""}`, t("qy_rp_sub"));
    }
    report() {
        const t = this.c.t, l = this.reportSections(), who = (this.f["rpfor"] ?? "").trim(), note = (this.f["rpnote"] ?? "").trim();
        return `${this.btn("go:home", t("qy_rp_back"))}<article class="qv-card"><h2>${qvEsc(who || this.w.site)}</h2><p class="qv-sub">${who ? `${qvEsc(qvApart(this.w.site))} · ` : ""}${qvEsc(this.when())}</p>${note ? `<p dir="auto">${qvEsc(note).replace(/\n/g, "<br>")}</p>` : ""}${l.length ? l.map((x) => `<h3>${qvEsc(x.heading)}</h3><ul class="qv-list">${("lines" in x ? x.lines ?? [] : []).map((y) => `<li class="qv-row"><span>${qvEsc(y)}</span></li>`).join("")}</ul>`).join("") : `<p>${qvEsc(t("qy_nothing"))}</p>`}</article>`;
    }
    /** What a new website still needs, each step with its own button; gone once all is done. */
    startCard() {
        const t = this.c.t, w = this.w, q = w.live, s = q.sites.get(w.site);
        if (!s || !this.can("prove"))
            return "";
        const steps = [
            [s.proven, t("qy_sh_prove"), `${s.mark ? `<p>${qvEsc(t("qy_sh_prove_how"))}</p>${this.code(`<meta name="lynkquery" content="${s.mark}">`, t("qy_add_code"))}<p>${qvEsc(t("qy_sh_help"))}</p>` : ""}${s.proof === "waiting" ? `<p>${qvEsc(t("qy_sh_wait"))}</p>` : `${s.proof === "not_found" ? `<p>${qvEsc(t("qy_sh_not"))}</p>` : ""}${s.mark ? this.btn("prove", t("qy_sh_prove_do"), "main") : `<p>${qvEsc(t("qy_moment"))}</p>`}`}`],
            [w.report.last !== null || w.health !== null, t("qy_sh_check"), w.report.running ? "" : this.btn("check", t("qy_ck_do"))],
            [!!s.counter, t("qy_sh_count"), `<p>${qvEsc(t(s.proven ? "qy_came_sub" : "qy_why_prove_first"))}</p>${s.proven ? this.btn("counter:on", t("qy_sh_count_do"), "main") : ""}`],
            [q.followed(w.site).length > 0, t("qy_sh_words"), this.btn("go:setup", t("qy_p_setup"))],
            [s.google !== null, t("qy_sh_google"), `<p>${qvEsc(t("qy_soon"))}</p>`]
        ];
        const done = steps.filter((x) => x[0]).length;
        return done === steps.length ? "" : this.card(t("qy_sh"), `<ul class="qv-list">${steps.map(([ok, title, body]) => `<li class="qv-fix"><b>${qvEsc(title)}</b>${ok ? `<p class="qv-sub">${qvEsc(t("qy_sh_done"))}</p>` : body}</li>`).join("")}</ul>`, t("qy_sh_sub", { a: done, b: steps.length }));
    }
    home() {
        const t = this.c.t, w = this.w, q = w.live, l = this.three();
        const goes = q.sites.get(w.site)?.goes, ill = [...q.sites.values()].filter((s) => s.ill).map((s) => `<p class="qv-note bad" role="status">${qvEsc(`${t(s.ill === "down" ? "qy_c_page_broken" : "qy_c_hidden")}: ${qvApart(s.address)}`)}</p>`).join("");
        return `${ill}${goes ? `<p class="qv-note bad" role="status">${qvEsc(t("qy_lv_on", { d: this.c.day(goes) }))}</p>` : ""}<div class="qv-cols">${this.startCard()}${this.askCard()}${this.sitesCard()}${this.card(t("qy_three"), `<ol class="qv-three">${l.map((x) => `<li><b>${qvEsc(x.what)}</b><span>${qvEsc(x.more)}</span>${this.btn(`go:${x.go}`, t("qy_open"), "main")}</li>`).join("")}</ol>`, t("qy_three_sub"))}
${this.card(t("qy_health"), `${w.health === null ? `<p>${qvEsc(t("qy_no_data"))}</p>` : `<p class="qv-big">${this.c.num(w.health)}<small>/${this.c.num(100)}</small></p>`}${w.health === null ? "" : `<p class="qv-sub">${qvEsc(t("qy_health_sub", { n: this.c.num(this.many("findings")), all: qyChecksTotal() }))}</p>`}${this.btn("go:site", t(w.health === null ? "qy_open" : "qy_see_all"))}`)}${q.goals.size ? this.card(t("qy_goals"), `${this.goalList(false)}${this.btn("go:setup", t("qy_open"))}`, t("qy_goals_sub")) : ""}${this.newsCard()}${this.notesCard()}${this.fell()}${this.reportCard()}</div>`;
    }
    fellBars() { return qyDrop(this.w.drop).causes.map((c) => ({ name: this.c.t(`qy_c_${c.cause}`), bp: c.share_bp, text: `${this.pct(c.share_bp)} · ${this.c.num(c.lost)}` })); }
    fell() { const t = this.c.t; return !this.w.drop.length ? this.card(t("qy_fell"), "") : this.card(t("qy_fell"), this.part(this.w.drop.length, this.w.many?.drop ?? 0) + this.bars(this.fellBars()), t("qy_fell_sub", { n: this.c.num(qyDrop(this.w.drop).lost) })); }
    site() {
        const t = this.c.t, w = this.w, show = w.findings.slice(0, this.all ? 200 : 6), o = this.own;
        return `${this.checked()}${!w.asked ? "" : this.card(t("qy_found", { n: this.c.num(this.many("findings")) }), `${this.all ? this.part(show.length, this.many("findings")) : ""}<ul class="qv-list">${show.map((f) => this.finding(f)).join("")}</ul>${this.btn("all", t(this.all ? "qy_fewer" : "qy_see_all"))}`, t("qy_found_sub", { p: this.many("pages"), n: this.c.num(w.asked) }))}
${this.partsCard()}${this.insideCard()}
${this.card(t("qy_try"), `<label class="qv-field"><span>${qvEsc(t("qy_try_label"))}</span><textarea id="qin-html" data-in="qin-html" data-qin="html" aria-label="${qvEsc(t("qy_try_label"))}" data-draft="query:html" rows="5" spellcheck="false" placeholder="${qvEsc(t("qy_try_hint"))}">${qvEsc(this.f["html"])}</textarea></label>${this.btn("read", t("qy_try_do"), "main")}${o ? `<p class="qv-big">${this.c.num(o.health ?? 0)}<small>/${this.c.num(100)}</small></p><p class="qv-sub">${qvEsc(t("qy_try_got", { n: o.findings.length, all: o.asked }))}</p><ul class="qv-list">${o.findings.map((f) => this.finding(f)).join("")}</ul>` : ""}`, t("qy_try_sub"))}`;
    }
    /** A word's figures for one country, or those that name no country; figures of two countries are never added or compared. */
    figsOf(x, land = "") { return x.figs.filter((f) => (f.country ?? "") === land); }
    land(code) { return this.c.land?.(code) ?? code; }
    hardOf(word) {
        const w = this.w, o = w.outlines.find((x) => x.word === qyNorm(word));
        if (!o || o.waiting || o.results.length < 3)
            return null;
        const l = w.pages.filter((p) => !p.hidden).map((p) => qyHard(word, o.results, { band: w.band, headings: [p.title, p.h1] }));
        return l.sort((a, b) => (b.pass ?? 0) - (a.pass ?? 0))[0] ?? qyHard(word, o.results);
    }
    hardLines(word, h) {
        if (!h)
            return [];
        const t = this.c.t, k = qyWants(this.w.outlines.find((x) => x.word === qyNorm(word)).results).want;
        return [`${t(`qy_hd_${h.level}`)}. ${h.low === h.high ? t("qy_hd", { a: h.score }) : t("qy_hd_r", { a: h.score, b: h.low, c: h.high })}`, ...(h.pass === null ? [] : [t("qy_hd_pass", { a: h.pass, b: h.read })]), ...(k ? [t(`qy_wt_${k}`)] : [])];
    }
    wordRows() {
        const w = this.w, land = this.f["filand"] ?? "", find = qyNorm(this.f["fishow"] ?? ""), tag = this.f["fitag"], top = (l) => Math.max(-1, ...l.map((f) => f.value)), o = this.f["fiorder"];
        const l = w.words.map((x) => ({ x, figs: this.figsOf(x, land), hard: this.hardOf(x.word) })).filter(({ x, figs }) => (!land || figs.length) && (!find || qyNorm(x.word).includes(find)) && (!tag || w.live.tags(w.site, x.word).includes(tag)));
        return l.sort((a, b) => (o === "az" ? 0 : o === "easy" ? (a.hard?.score ?? 101) - (b.hard?.score ?? 101) : top(b.figs) - top(a.figs)) || a.x.word.localeCompare(b.x.word));
    }
    filters() {
        const t = this.c.t, w = this.w, tags = w.live.allTags(w.site), lands = [...new Set(w.words.flatMap((x) => x.figs.map((f) => f.country ?? "")))].filter(Boolean).map((c) => [c, this.land(c)]).sort((a, b) => a[1].localeCompare(b[1]));
        return `<div class="qv-two">${this.input("fifind", t("qy_fi_find"), "bread")}${this.choose("fiorder", t("qy_fi_order"), [["most", t("qy_fi_most")], ["easy", t("qy_fi_easy")], ["az", t("qy_fi_az")]])}${tags.length ? this.choose("fitag", t("qy_tg_label"), [["", t("qy_fi_all")], ...tags.map((x) => [x, x])]) : ""}${lands.length ? this.choose("filand", t("qy_fi_land"), [["", t("qy_fi_world")], ...lands]) : ""}</div>${this.btn("find", t("qy_fi_show"))}`;
    }
    tagCard() {
        const t = this.c.t, w = this.w, l = w.live.followed(w.site), word = l.includes(this.f["tgword"]) ? this.f["tgword"] : l[0] ?? "";
        if (!word)
            return "";
        return this.card(t("qy_tg"), `${this.choose("tgword", t("qy_h_word"), l.slice(0, 500).map((x) => [x, x]))}<ul class="qv-list">${w.live.tags(w.site, word).map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(x)}</b></span>${this.btn(`untag:${x}`, t("qy_old_remove"), "soft", ` aria-label="${qvEsc(`${t("qy_old_remove")}: ${x}`)}"`)}</li>`).join("")}</ul>${this.input("tglabel", t("qy_tg_label"), t("qy_tg_hint"))}${this.btn("tag", t("qy_keep_it"), "main")}`, t("qy_tg_sub"));
    }
    /** The person's own text beside the plan: what is in it, what is missing. Nothing is written for them. */
    textLines() {
        const t = this.c.t, p = this.pagePlan();
        if (!p || p.state !== "draft")
            return null;
        const F = this.w.live.facts(this.w.site).filter((f) => f.source).map((f) => ({ name: f.name, value: f.value })), r = qyDraftCheck(this.f["mytext"] ?? "", { word: p.word, parts: p.parts.map((x) => x.heading), words_low: p.words_low, words_high: p.words_high, facts: F, also: p.also });
        return [{ ok: r.done === r.all, text: t("qy_tx_got", { a: r.done, b: r.all, c: r.words }) }, ...r.needs.map((n) => ({ ok: n.ok, text: "about" in n ? t(`qy_tx_${n.need}`, { a: n.about }) : t(`qy_tx_${n.need}`, { a: p.words_low }) }))];
    }
    textCard() {
        const t = this.c.t, l = this.texted ? this.textLines() : null, p = this.pagePlan(), d = this.w.drafted.find((x) => p?.state === "draft" && x.word === p.word && (this.f["mytext"] ?? "").trim());
        return this.card(t("qy_tx"), `${this.area("mytext", t("qy_tx_label"), t("qy_cp_hint"), false)}${d ? `<p class="qv-note ok" role="status">${qvEsc(t("qy_dr_is"))}</p>${d.out.length ? `<p><b>${qvEsc(t("qy_dr_out"))}</b></p><ul class="qv-list">${d.out.map((x) => `<li class="qv-row"><span dir="auto">${qvEsc(x)}</span></li>`).join("")}</ul>` : ""}` : ""}<div class="qv-acts">${this.btn("text", t("qy_tx_do"), "main")}${this.w.live.role(this.who) === "viewer" ? "" : this.btn("draft", t("qy_dr_do"))}</div>${l ? `<p role="status"><b>${qvEsc(l[0].text)}</b></p><ul class="qv-list">${l.slice(1).map((x) => `<li class="qv-row"><span class="qv-lvl ${x.ok ? "good" : "medium"}">${qvEsc(t(x.ok ? "qy_tx_ok" : "qy_tx_miss"))}</span><span class="qv-main"><span>${qvEsc(x.text)}</span></span></li>`).join("")}</ul>` : ""}`, t("qy_tx_sub"));
    }
    /** What a click on this word costs, from the business's own file for the country shown; the dearest when files disagree. */
    priceOf(x) { return Math.max(0, ...this.figsOf(x, this.f["filand"]).map((f) => f.price ?? 0)) || x.price; }
    words() {
        const t = this.c.t, w = this.w, land = this.f["filand"] ?? "", typed = asciiDigits(this.f["ctr"] ?? "").trim(), rate = /^\d{1,2}$/.test(typed) ? Number(typed) * 100 : 0, plan = w.words.map((x) => ({ x, l: this.figsOf(x, land) })).filter(({ x, l }) => l.length && this.priceOf(x) > 0 && (x.click_bp || rate)).map(({ x, l }) => ({ word: x.word, searches: Math.min(...l.map((f) => f.value)), click_bp: x.click_bp || rate, price: this.priceOf(x) })), b = qvCents(this.f["budget"] ?? ""), sold = asciiDigits(this.f["sales"] ?? "").trim(), s = /^\d{1,2}$/.test(sold) ? Number(sold) : null, fc = b !== null && s !== null ? qyForecast(plan, s * 100, b) : null, g = qyGroups(w.words.filter((x) => x.results.length).map((x) => ({ word: x.word, demand: Math.max(0, ...this.figsOf(x).map((f) => f.value)), results: x.results })));
        const all = this.wordRows(), score = qyDemand(all.map(({ x, figs }) => ({ word: x.word, figs }))), rows = all.slice(0, this.all ? 500 : 12).map(({ x, figs, hard }) => { const d = score.get(x.word), j = qyJoin(figs), tags = w.live.tags(w.site, x.word), sub = [...(d ? [t(d.low === d.high ? "qy_sc_one" : "qy_sc", { a: d.score, b: d.low, c: d.high })] : []), ...this.hardLines(x.word, hard), ...(tags.length ? [tags.join(", ")] : [])]; return `<li class="qv-row"><span class="qv-main"><b>${qvEsc(x.word)}</b><span>${j.state === "no_data" ? "" : j.parts.map((p) => `${qvEsc(t(`qy_s_${p.source}`))}: ${this.c.num(p.value)}, ${qvEsc(this.c.day(p.day))}`).join("<br>")}</span>${sub.map((y) => `<span>${qvEsc(y)}</span>`).join("")}</span><strong>${j.state === "no_data" ? qvEsc(t("qy_no_data")) : j.low === j.high ? this.c.num(j.low) : `${this.c.num(j.low)} – ${this.c.num(j.high)}`}</strong></li>`; }).join("");
        const c = this.cleaned;
        return `<div class="qv-cols">${this.card(t("qy_searches"), `${this.filters()}${rows ? `<ul class="qv-list">${rows}</ul>` : `<p>${qvEsc(t("qy_nothing"))}</p>`}${all.length > 12 ? this.btn("all", t(this.all ? "qy_fewer" : "qy_see_all")) : ""}`, `${t("qy_searches_sub")} ${t("qy_hd_how")}`)}
${this.card(t("qy_forecast"), `<div class="qv-two"><label class="qv-field"><span>${qvEsc(t("qy_budget"))}</span><input inputmode="decimal" id="qin-budget" data-in="qin-budget" data-qin="budget" aria-label="${qvEsc(t("qy_budget"))}" value="${qvEsc(this.f["budget"])}" placeholder="${this.c.num(320)}"></label><label class="qv-field"><span>${qvEsc(t("qy_sales"))}</span><input inputmode="numeric" id="qin-sales" data-in="qin-sales" data-qin="sales" aria-label="${qvEsc(t("qy_sales"))}" value="${qvEsc(this.f["sales"])}" placeholder="${this.c.num(3)}"></label><label class="qv-field"><span>${qvEsc(t("qy_ctr"))}</span><input inputmode="numeric" id="qin-ctr" data-in="qin-ctr" data-qin="ctr" aria-label="${qvEsc(t("qy_ctr"))}" value="${qvEsc(this.f["ctr"] ?? "")}" placeholder="${this.c.num(4)}"></label></div>${this.btn("sum", t("qy_work_out"), "main")}${this.outOf(plan.map((p) => p.word))}${!plan.length ? `<p>${qvEsc(t("qy_ad_need"))}</p>` : fc ? `<dl class="qv-dl"><div><dt>${qvEsc(t("qy_clicks"))}</dt><dd>${this.c.num(fc.clicks)}</dd></div><div><dt>${qvEsc(t("qy_cost"))}</dt><dd>${this.c.money(fc.cost)}</dd></div><div><dt>${qvEsc(t("qy_orders"))}</dt><dd>${this.c.num(fc.orders)}</dd></div><div><dt>${qvEsc(t("qy_each"))}</dt><dd>${fc.per_order === null ? qvEsc(t("qy_no_data")) : this.c.money(fc.per_order)}</dd></div></dl><p class="qv-sub">${qvEsc(t("qy_estimate", { a: this.c.num(fc.low_clicks), b: this.c.num(fc.high_clicks) }))}</p>${this.btn("advert", t("qy_ad_do"))}` : `<p class="qv-note bad">${qvEsc(t("qy_whole"))}</p>`}`, t("qy_forecast_sub"))}
${this.card(t("qy_groups"), this.long("qy_groups", g.map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(x.head)}</b><span>${x.words.length > 1 ? qvEsc(t("qy_with", { w: x.words.slice(1).join(", ") })) : qvEsc(t("qy_alone"))}</span></span></li>`)), t("qy_groups_sub"))}
${this.meaningsCard()}${this.freeCard()}${this.learnCard()}${this.risingCard()}${this.calCard()}${this.topicCard()}${this.reviewCard()}
${this.wordCards()}
${this.planCard()}
${this.textCard()}
${this.tagCard()}
${this.card(t("qy_clean"), `<label class="qv-field"><span>${qvEsc(t("qy_clean_label"))}</span><textarea id="qin-words" data-in="qin-words" data-qin="words" aria-label="${qvEsc(t("qy_clean_label"))}" data-draft="query:words" rows="5" placeholder="${qvEsc(t("qy_clean_hint"))}">${qvEsc(this.f["words"])}</textarea></label>${this.btn("clean", t("qy_clean_do"), "main")}${c ? `<p class="qv-sub">${qvEsc(t("qy_clean_got", { a: c.rows, b: c.kept.size, c: c.removed.length }))}</p><ul class="qv-list">${[...c.kept.keys()].slice(0, 50).map((x) => `<li class="qv-row"><b>${qvEsc(x)}</b></li>`).join("")}${c.removed.slice(0, 50).map((r) => `<li class="qv-row"><span class="qv-lvl low">${qvEsc(t("qy_row", { n: r.row }))}</span><span>${qvEsc(t(`qy_r_${r.reason}`))}</span></li>`).join("")}</ul>` : ""}`, t("qy_clean_sub"))}</div>`;
    }
    ranks() {
        const t = this.c.t, v = this.w.voice.length ? qyVoice(this.w.voice) : null, p = (x) => (x ? this.c.num(x / 10) : t("qy_no_data"));
        return `<div class="qv-cols">${this.card(t("qy_places"), this.long("qy_places", this.tracked().map((x) => { const d = x.before - x.now; return `<li class="qv-row"><span class="qv-main"><b>${qvEsc(x.word)}</b><span>${qvEsc(!x.now ? "" : d === 0 ? t("qy_same") : t(d > 0 ? "qy_up" : "qy_down", { a: p(x.before) }))}</span></span><strong>${qvEsc(p(x.now))}</strong></li>`; }), this.many("words")), t("qy_places_sub"))}${this.card(t("qy_voice"), v === null ? `<p>${qvEsc(t("qy_no_data"))}</p>` : `<p class="qv-big">${this.pct(v.bp)}</p><p class="qv-sub">${qvEsc(v.working.replace(/\d+/g, (n) => this.c.num(Number(n))))}</p>`, this.days("qy_voice_sub"))}${this.fell()}${this.historyCard()}${this.labelsCard()}${this.nearCard()}${this.winCards()}</div>`;
    }
    /** Only the words the business follows have a place in search. */
    tracked() { const l = new Set(this.w.live.followed(this.w.site)); return this.w.words.filter((x) => l.has(qyNorm(x.word))); }
    linkFigures() {
        const w = this.w, l = w.live.links(w.site), mine = l.get(""), rivals = new Map([...l].filter(([n]) => n)), v = w.live.visitsOf(w.site, "page"), path = (a) => new URL(a).pathname;
        return { mine, rivals, path, r: mine ? qyLinkRescue(mine, new Set(w.gone), w.pages.map((p) => ({ address: p.address, title: p.title })), (a) => v[path(a)] ?? 0) : { redirects: [], ask: [] }, g: qyListGap(mine, rivals), sites: mine ? qyLinkingSites(mine.links) : [], lost: mine ? qyLostSites(mine) : [] };
    }
    links() {
        const t = this.c.t, { mine, rivals, r, path, g, sites, lost } = this.linkFigures(), names = [...rivals.keys()], none = `<p>${qvEsc(t("qy_lk_none"))}</p>`, li = (b, x, more = "") => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(b)}</b>${x ? `<span>${qvEsc(x)}</span>` : ""}</span>${more}</li>`, of = this.f["lkof"] ?? "";
        const gone = r.redirects.map((x) => li(qvApart(`${path(x.from)} → ${path(x.to)}`), t("qy_one_step"))).join("") + r.ask.map((x) => li(qvApart(path(x.from)), t("qy_ask_you"))).join("");
        return `<div class="qv-cols">${this.harmCard()}${this.rivalCards()}${this.openCard()}${this.mentionCard()}${this.worthCard()}${this.card(t("qy_lk"), mine ? `<p><b>${qvEsc(t("qy_lk_got", { a: sites.length, b: mine.links.length, d: this.c.day(mine.day) }))}</b></p><ul class="qv-list">${sites.slice(0, 10).map((x) => li(qvApart(x.site), "", `<strong>${this.c.num(x.links)}</strong>`)).join("")}</ul>${lost.length ? `<h3>${qvEsc(t("qy_lk_lost"))}</h3><ul class="qv-list">${lost.slice(0, 20).map((x) => li(qvApart(x), "")).join("")}</ul>` : ""}` : none)}
${this.card(t("qy_rescue"), !mine ? none : gone ? `<ul class="qv-list">${gone}</ul>` : `<p>${qvEsc(t("qy_nothing"))}</p>`, t("qy_rescue_sub"))}
${this.card(t("qy_gap"), !g ? none : g.sites.length ? `<ul class="qv-list">${g.sites.slice(0, 50).map((x) => li(qvApart(x.site), x.rivals.join(", "))).join("")}</ul>` : `<p>${qvEsc(t("qy_nothing"))}</p>`, g ? t("qy_gap_sub", { n: g.least }) : "")}
${this.letterCard()}
${this.card(t("qy_lk_in"), `${this.choose("lkof", t("qy_lk_of"), [["", t("qy_lk_mine")], ...names.map((n, i) => [`r${i}`, n]), ["new", t("qy_lk_new")]])}${of === "new" ? this.input("lkname", t("qy_lk_rival"), "Good Oven") : ""}<div class="qv-pick"><input type="file" id="qin-lkfile" data-qfile="links" aria-label="${qvEsc(t("qy_file_pick"))}" accept=".csv,.tsv,.txt,.xlsx"><label class="qv-btn soft" for="qin-lkfile">${qvEsc(t("qy_file_pick"))}</label></div>${this.area("lkrows", t("qy_file_rows"), `city-news.example/bread; ${QV_SITE}/cakes`)}${this.btn("links", t("qy_file_do"), "main")}${[...(mine ? [["", t("qy_lk_mine")]] : []), ...names.map((n) => [n, n])].length ? `<ul class="qv-list">${[...(mine ? [["", t("qy_lk_mine")]] : []), ...names.map((n) => [n, n])].map(([k, n]) => li(n, "", this.btn(`linksout:${k}`, t("qy_old_remove"), "soft", ` aria-label="${qvEsc(`${t("qy_old_remove")}: ${n}`)}"`))).join("")}</ul>` : ""}`, t("qy_lk_in_sub"))}</div>`;
    }
    area(id, label, hint, ltr = true) { return `<label class="qv-field"><span>${qvEsc(label)}</span><textarea rows="4"${ltr ? ' dir="ltr" spellcheck="false"' : ""} id="qin-${id}" data-in="qin-${id}" data-qin="${id}" data-draft="query:${id}" aria-label="${qvEsc(label)}" placeholder="${qvEsc(hint)}">${qvEsc(this.f[id] ?? "")}</textarea></label>`; }
    /** A read list joins at once; the note says how many rows were used. */
    takeLinks(x) {
        const w = this.w, of = this.f["lkof"] ?? "", rivals = [...w.live.links(w.site).keys()].filter(Boolean), name = of === "new" ? (this.f["lkname"] ?? "").trim() : of ? rivals[Number(of.slice(1))] ?? "" : "";
        if (of && !name) {
            this.note = { ok: false, text: this.c.t("qy_why_rival") };
            return;
        }
        const l = qyReadLinks(x, of ? null : w.site);
        if (!l.links.length) {
            this.note = { ok: false, text: this.c.t("qy_why_links") };
            return;
        }
        const r = w.live.setLinks(this.who, w.site, name, l.links);
        if (!r.ok) {
            this.note = { ok: false, text: this.c.t(`qy_why_${r.why}`) };
            return;
        }
        this.f["lkrows"] = this.f["lkname"] = this.f["lkof"] = "";
        this.note = { ok: true, text: this.c.t("qy_said_links", { a: l.links.length, b: l.out }) };
    }
    /** A server's log, also packed (.gz), read piece by piece on this device; only totals stay. */
    async log(b, names = false) {
        this.note = null;
        const R = new QyLogReader(QUERY_REG.logs.names.map((name) => ({ name, ranges: !names && this.w.robots[name]?.length ? new QyRanges(this.w.robots[name]) : null }))), head = new Uint8Array(await b.slice(0, 2).arrayBuffer()), text = (head[0] === 0x1f && head[1] === 0x8b ? b.stream().pipeThrough(new DecompressionStream("gzip")) : b.stream()).pipeThrough(new TextDecoderStream()).getReader();
        let rest = "";
        try {
            for (;;) {
                const { done, value } = await text.read();
                if (done)
                    break;
                const l = (rest + value).split("\n");
                rest = l.pop().slice(0, 100_000);
                for (const x of l)
                    if (x)
                        R.line(x);
                if (R.sum.lines > 200 && R.sum.broken === R.sum.lines)
                    break;
            }
            if (rest)
                R.line(rest);
        }
        catch {
            R.sum.broken = R.sum.lines;
        }
        if (R.sum.broken === R.sum.lines) {
            this.logged = null;
            this.note = { ok: false, text: this.c.t("qy_why_log") };
        }
        else {
            // not one real robot in the whole log: a server in between hides every visitor's address, so nothing is called false
            const l = Object.values(R.sum.robots);
            if (!names && l.some((x) => x.fake) && !l.some((x) => x.real))
                return this.log(b, true);
            this.logged = R.sum;
        }
    }
    robotLine(r, b) { return r.unchecked ? `${this.c.t("qy_lg_row", { a: r.unchecked, b })} ${this.c.t("qy_lg_open")}` : this.c.t("qy_lg_real", { a: r.real, c: r.fake, b }); }
    serverRows() { return this.w.serverLog.map((x) => ({ name: x.name, text: this.robotLine(x, x.wasted) })); }
    logRows() { const x = this.logged; return x ? Object.entries(x.robots).filter(([, r]) => r.unchecked + r.real + r.fake).sort((a, b) => b[1].unchecked + b[1].real - a[1].unchecked - a[1].real).map(([name, r]) => ({ name, text: this.robotLine(r, Object.values(r.wasted).reduce((n, v) => n + v, 0)) })) : []; }
    logCard() { const t = this.c.t, x = this.logged; return this.card(t("qy_lg"), `<div class="qv-pick"><input type="file" id="qin-lgfile" data-qfile="log" aria-label="${qvEsc(t("qy_file_pick"))}" accept=".log,.txt,.gz"><label class="qv-btn soft" for="qin-lgfile">${qvEsc(t("qy_file_pick"))}</label></div>${x ? `<div role="status"><p><b>${qvEsc(t("qy_lg_got", { a: x.lines, b: x.people, c: x.broken }))}</b></p><ul class="qv-list">${this.logRows().map((y) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(qvApart(y.name))}</b><span>${qvEsc(y.text)}</span></span></li>`).join("")}</ul><p class="qv-sub">${qvEsc(t("qy_lg_note"))}</p></div>` : ""}<h3>${qvEsc(t("qy_ls"))}</h3><p>${qvEsc(t("qy_ls_sub"))}</p>${this.w.serverLog.length ? `<p><b>${qvEsc(t("qy_ls_got"))}</b></p><ul class="qv-list">${this.serverRows().map((y) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(qvApart(y.name))}</b><span>${qvEsc(y.text)}</span></span></li>`).join("")}</ul>` : ""}${this.logkey ? `<div role="status"><p>${qvEsc(t("qy_ls_once"))}</p><pre class="qv-code" tabindex="0" aria-label="${qvEsc(t("qy_ls_do"))}"><code>${qvEsc(this.logkey)}</code></pre><p>${qvEsc(t("qy_ls_to"))}</p><pre class="qv-code" tabindex="0" aria-label="${qvEsc(t("qy_ls_to"))}"><code>${qvEsc(`curl --data-binary @access.log -H "Authorization: Bearer ${this.logkey}" ${["https", t("qy_your_address")].join("://")}/log`)}</code></pre></div>` : ""}${this.w.live.sites.get(this.w.site)?.logs ? `<p>${qvEsc(t("qy_te_is"))}</p>` : ""}${this.w.live.role(this.who) !== "owner" ? "" : this.w.live.hasCloud && !this.w.live.sites.get(this.w.site)?.proven ? `<p>${qvEsc(t("qy_why_prove_first"))}</p>${this.btn("go:home", t("qy_open"))}` : `<div class="qv-acts">${this.btn("logkey", t("qy_ls_do"))}${this.w.live.sites.get(this.w.site)?.logs ? this.btn("lgend", t("qy_te_off"), "soft", ` aria-label="${qvEsc(`${t("qy_te_off")}: ${t("qy_ls")}`)}"`) : ""}</div>`}`, t("qy_lg_sub")); }
    copyCard() { const t = this.c.t, x = this.copied; return this.card(t("qy_cp"), `${this.area("cpa", t("qy_cp_mine"), t("qy_cp_hint"), false)}${this.area("cpb", t("qy_cp_other"), t("qy_cp_hint"), false)}${this.btn("copied", t("qy_cp_do"), "main")}${x ? `<p role="status"><b>${qvEsc(t(x.ok ? "qy_cp_ok" : "qy_cp_bad", { a: x.pct }))}</b></p>` : ""}`); }
    input(id, label, hint, ltr = false) { return `<label class="qv-field"><span>${qvEsc(label)}</span><input id="qin-${id}" data-in="qin-${id}" data-qin="${id}"${ltr ? ' dir="ltr" spellcheck="false"' : ""} aria-label="${qvEsc(label)}" value="${qvEsc(this.f[id] ?? "")}" placeholder="${qvEsc(hint)}"></label>`; }
    wrongs() { const w = this.w, t = this.c.t; return qyWrongDesk(w.live.noted(w.site), w.live.facts(w.site)).map((row) => ({ row, on: row.state === "right_now" ? [] : qyCarries(row.said, w.texts), state: t(`qy_wr_${row.state}`, { d: row.again ? this.c.day(row.again) : "" }) })); }
    namedBars() { const auto = this.w.ai.result.assistants, own = qyNamed(this.w.live.noted(this.w.site)).filter((x) => !auto.some((y) => y.assistant === x.assistant)); return [...auto, ...own].map((x) => ({ name: qvApart(x.assistant), bp: x.high_bp ?? 0, text: x.low_bp === null || x.high_bp === null ? this.c.t("qy_no_data") : x.low_bp === x.high_bp ? this.pct(x.low_bp) : `${this.pct(x.low_bp)} – ${this.pct(x.high_bp)}` })); }
    answers() {
        const t = this.c.t, q = this.w.live, facts = q.facts(this.w.site), wrong = this.wrongs(), named = this.namedBars(), fact = facts.some((x) => x.name === this.f["anfact"]);
        return `<div class="qv-cols">${this.card(t("qy_wrong"), wrong.length ? `<ul class="qv-list">${wrong.map(({ row, on, state }, i) => `<li class="qv-row qv-find"><span class="qv-main"><b>${qvEsc(qvApart(row.assistant))}: ${qvEsc(row.fact)}</b><span>${qvEsc(t("qy_wr_said", { a: qvApart(row.said), b: qvApart(row.right) }))}</span>${row.state === "right_now" ? "" : `<span>${qvEsc(on.length ? t("qy_wr_on", { p: on.map((p) => qvApart(new URL(p).pathname)).join(", ") }) : t("qy_wr_off"))}</span>`}<span>${qvEsc(state)}</span></span>${row.state === "draft" || row.state === "still_wrong" ? this.btn(`corrected:${i}`, t("qy_wr_do"), "soft", ` aria-label="${qvEsc(`${t("qy_wr_do")}: ${row.assistant}, ${row.fact}`)}"`) : ""}</li>`).join("")}</ul>` : `<p>${qvEsc(t("qy_wr_none"))}</p>`)}
${this.card(t("qy_named"), named.length ? this.bars(named) : `<p>${qvEsc(t("qy_no_data"))}</p>`, t("qy_nm_few", { n: QUERY_REG.answers.repeat_min }))}
${this.aiCards()}
${this.card(t("qy_an"), `${this.input("anwho", t("qy_an_who"), "LynkAssist")}${this.input("anq", t("qy_ask_label"), t("qy_an_q_h"))}${this.choose("annamed", t("qy_an_named"), [["yes", t("qy_an_y")], ["no", t("qy_an_n")]])}${facts.length ? this.choose("anfact", t("qy_an_fact"), [["", t("qy_an_none")], ...facts.map((x) => [x.name, x.name])]) : ""}${fact ? this.input("ansaid", t("qy_an_val"), this.c.num(3_000)) : ""}${this.btn("note", t("qy_keep_it"), "main")}`, t("qy_an_sub"))}
${this.factsPageCard()}${this.listingCard()}${this.card(t("qy_fc"), `<ul class="qv-list">${facts.map((x, i) => `<li class="qv-row qv-find"><span class="qv-main"><b>${qvEsc(x.name)}</b><span>${qvEsc(qvApart(x.value))}${x.source ? ` · ${qvEsc(qvApart(new URL(x.source).pathname))}` : ""}</span></span>${this.btn(`factout:${i}`, t("qy_old_remove"), "soft", ` aria-label="${qvEsc(`${t("qy_old_remove")}: ${x.name}`)}"`)}</li>`).join("")}</ul>${this.input("fcname", t("qy_fc_name"), t("qy_fc_name_h"))}${this.input("fcval", t("qy_fc_val"), this.c.num(3_500))}${this.input("fcsrc", t("qy_fc_src"), `${QV_SITE}/rye-bread`, true)}${this.btn("fact", t("qy_keep_it"), "main")}`, t("qy_fc_sub"))}</div>`;
    }
    bandText(b) { return b === null ? this.c.t("qy_rv_small") : this.c.t("qy_rv_band", { n: b }); }
    /** Letters are only written here; a person sends them. A contact must be at the website's own address, so no private person is written to. */
    write() {
        const rows = [], bad = [];
        (this.f["ltto"] ?? "").split("\n").forEach((l, i) => { if (!l.trim())
            return; const m = /^\s*([^\s;,]+)[\s;,]+([^\s;,@]+@[^\s;,@]+)\s*$/.exec(l), a = m ? qyAddress(/^https?:/i.test(m[1]) ? m[1] : ["https", m[1]].join("://")) : null; if (!m || !a) {
            bad.push(i + 1);
            return;
        } const site = qySite(a), at = m[2].split("@")[1].toLowerCase(); rows.push({ site, contact: m[2], person: at !== site && !site.endsWith(`.${at}`) }); });
        if (!rows.length || !(this.f["lttext"] ?? "").trim()) {
            this.wrote = null;
            this.note = { ok: false, text: this.c.t("qy_why_fields") };
            return;
        }
        const r = qyLetters(rows, this.w.live.saidNo, this.f["lttext"]);
        if (r.state === "refused") {
            this.wrote = null;
            this.note = { ok: false, text: this.c.t("qy_lt_pays") };
            return;
        }
        this.wrote = { ...r, bad };
    }
    letterCard() {
        const t = this.c.t, r = this.wrote;
        return this.card(t("qy_lt"), `${this.area("ltto", t("qy_lt_to"), "city-news.example; news@city-news.example")}${this.area("lttext", t("qy_lt_text", { a: "{site}" }), t("qy_lt_hint", { a: "{site}" }), false)}${this.btn("letters", t("qy_lt_do"), "main")}${r ? `<p role="status"><b>${qvEsc(t("qy_lt_got", { a: r.letters.length, b: r.left_out.length + r.bad.length }))}</b></p><ul class="qv-list">${r.letters.slice(0, 50).map((x) => `<li class="qv-fix"><b>${qvEsc(qvApart(x.contact))}</b><p dir="auto">${qvEsc(x.text)}</p>${this.btn(`noletter:${x.site}`, t("qy_lt_said_no"), "soft", ` aria-label="${qvEsc(`${t("qy_lt_said_no")}: ${x.site}`)}"`)}</li>`).join("")}${r.left_out.slice(0, 50).map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(qvApart(x.site))}</b><span>${qvEsc(t(`qy_lt_${x.why}`))}</span></span></li>`).join("")}${r.bad.slice(0, 20).map((n) => `<li class="qv-row"><span class="qv-lvl low">${qvEsc(t("qy_row", { n }))}</span><span>${qvEsc(t("qy_lt_not_read"))}</span></li>`).join("")}</ul>` : ""}`, t("qy_lt_sub"));
    }
    insideCard() {
        const t = this.c.t, l = this.w.inside, q = this.w.live, path = (a) => qvApart(new URL(a).pathname);
        return this.card(t("qy_in"), l.length ? `<ul class="qv-list">${l.slice(0, 20).map((x, i) => `<li class="qv-row qv-find"><span class="qv-main"><b>${qvEsc(path(x.from))}</b><span>${qvEsc(t("qy_in_row", { a: qvApart(x.words), b: path(x.to) }))}</span></span>${!q.hasTasks ? "" : q.tasked(["inside", x.from, x.to].join("|")) ? `<span class="qv-lvl good">${qvEsc(t("qy_in_task"))}</span>` : this.btn(`inside:${i}`, t("qy_to_task"), "soft", ` aria-label="${qvEsc(`${t("qy_to_task")}: ${x.words}`)}"`)}</li>`).join("")}</ul>` : `<p>${qvEsc(t("qy_nothing"))}</p>`, t("qy_in_sub"));
    }
    risingRows() { const t = this.c.t; return this.w.rising.map((x) => ({ name: x.word, text: x.sources.map((s) => t("qy_ri_row", { a: t(`qy_s_${s.source}`), b: s.ratio_pct })).join(" · ") })); }
    risingCard() { const t = this.c.t, l = this.risingRows(); return this.card(t("qy_ri"), l.length ? `<ul class="qv-list">${l.slice(0, 20).map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(x.name)}</b><span>${qvEsc(x.text)}</span></span></li>`).join("")}</ul>` : `<p>${qvEsc(t("qy_ri_none"))}</p>`, t("qy_ri_sub")); }
    mentionCard() { const t = this.c.t, l = this.w.open?.mentions ?? []; return this.w.open ? this.card(t("qy_mn"), l.length ? `<ul class="qv-list">${l.slice(0, 20).map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(qvApart(x.address.replace(/^https?:\/\//, "")))}</b><span dir="auto">${qvEsc(x.title)}</span></span></li>`).join("")}</ul>` : `<p>${qvEsc(t("qy_nothing"))}</p>`, t("qy_mn_sub")) : ""; }
    /** Joins old figures at once; days that can be read in two ways are asked about, and the file waits for the answer. */
    takeHistory(x) {
        const t = this.c.t, tool = (this.f["hstool"] ?? "").trim(), kind = (this.f["hskind"] || "place");
        this.oldOut = [];
        if (!tool) {
            this.note = { ok: false, text: t("qy_why_hs_tool") };
            return;
        }
        const r = qyReadHistory(x, kind, (this.f["hsorder"] || null));
        if (r?.ask) {
            this.f["hsorder"] = "dmy";
            this.note = { ok: false, text: t("qy_hs_order") };
            return;
        }
        this.oldOut = r?.out ?? [];
        if (!r?.rows.length) {
            this.note = { ok: false, text: t("qy_why_history") };
            return;
        }
        const d = this.w.live.bringHistory(this.who, this.w.site, tool, kind, r.rows);
        if (!d.ok) {
            this.note = { ok: false, text: t(`qy_why_${d.why}`) };
            return;
        }
        const seen = new Set(this.w.live.followed(this.w.site)), one = r.rows.find((y) => seen.has(y.word)) ?? r.rows[0];
        this.f["htword"] = one.word;
        this.f["htkind"] = kind;
        this.oldFile = null;
        this.f["hsrows"] = this.f["hsorder"] = "";
        this.note = { ok: true, text: t("qy_said_history", { a: r.rows.length, b: this.c.day(r.first), c: this.c.day(r.last), d: r.out.length }) };
    }
    historyIn() {
        const t = this.c.t, q = this.w.live, l = q.history(this.w.site), name = (k) => t(k === "place" ? "qy_places" : "qy_searches");
        return this.card(t("qy_hs"), `${l.length ? `<ul class="qv-list">${l.map((h, i) => { const A = qyHistAll(h), a = this.c.day(A.first), b = this.c.day(A.last); return `<li class="qv-row qv-find"><span class="qv-main"><b>${qvEsc(h.tool ? qvApart(h.tool) : t("qy_own_google"))}: ${qvEsc(name(h.kind))}</b><span>${qvEsc(t("qy_hs_row", { a: this.c.num(A.rows), b: a, c: b }))}</span></span>${!h.tool ? "" : this.btn(`historyout:${i}`, t("qy_old_remove"), "soft", ` aria-label="${qvEsc(`${t("qy_old_remove")}: ${h.tool}, ${name(h.kind)}`)}"`)}</li>`; }).join("")}</ul>` : ""}${this.input("hstool", t("qy_hs_tool"), "Rank Book")}${this.choose("hskind", t("qy_hs_kind"), [["place", t("qy_places")], ["searches", t("qy_searches")]])}<div class="qv-pick"><input type="file" id="qin-hsfile" data-qfile="history" aria-label="${qvEsc(t("qy_file_pick"))}" accept=".csv,.tsv,.txt,.xlsx"><label class="qv-btn soft" for="qin-hsfile">${qvEsc(t("qy_file_pick"))}</label></div>${this.area("hsrows", t("qy_file_rows"), "bread kigali; 2025-03-31; 12")}${this.f["hsorder"] ? this.choose("hsorder", t("qy_hs_first"), [["dmy", t("qy_hs_dmy")], ["mdy", t("qy_hs_mdy")]]) : ""}${this.btn("history", t("qy_file_do"), "main")}${this.oldOut.length ? `<ul class="qv-list">${this.oldOut.slice(0, 20).map((o) => `<li class="qv-row"><span class="qv-lvl low">${qvEsc(t("qy_row", { n: o.at }))}</span><span>${qvEsc(o.why === "no_room" ? t("qy_why_plan_limit") : t(`qy_r_${o.why}`))}</span></li>`).join("")}</ul>` : ""}`, t("qy_hs_sub"));
    }
    /** The chosen word's old figures: one line for each tool, never mixed. */
    historyRows() {
        const t = this.c.t, l = this.w.live.history(this.w.site), kinds = ["place", "searches"].filter((k) => l.some((h) => h.kind === k)), kind = kinds.find((k) => k === this.f["htkind"]) ?? kinds[0] ?? "place", words = new Set();
        for (const h of l)
            if (h.kind === kind)
                for (const r of h.rows)
                    if (words.size < 500)
                        words.add(r.word);
        const word = words.has(this.f["htword"]) ? this.f["htword"] : [...words][0] ?? "", { trails, clashes } = qyTrails(l, word, kind), say = (n) => this.c.num(kind === "place" ? n / 10 : n);
        return { words: Math.max(0, ...l.filter((h) => h.kind === kind).map((h) => qyHistAll(h).words)), list: [...words].sort().map((x) => [x, x]), word, kind, clashes, rows: trails.map((x) => {
                const a = Date.parse(x.first.day), b = Date.parse(x.last.day), v = x.points.map((p) => p.value), lo = Math.min(...v), hi = Math.max(...v), step = Math.max(1, Math.ceil(x.points.length / 200)), at = x.points.filter((_, i) => i % step === 0 || i === x.points.length - 1).map((p) => { const y = hi === lo ? 20 : ((p.value - lo) * 36) / (hi - lo); return `${(b === a ? 100 : ((Date.parse(p.day) - a) * 200) / (b - a)).toFixed(1)},${(kind === "place" ? 2 + y : 38 - y).toFixed(1)}`; });
                return { name: !x.tool ? t("qy_own_google") : qvApart(x.country ? `${x.tool}, ${this.land(x.country)}` : x.tool), text: t("qy_ht_row", { a: say(x.first.value), b: this.c.day(x.first.day), c: say(x.best), d: say(x.last.value), e: this.c.day(x.last.day) }), line: x.points.length > 1 ? `<svg viewBox="0 0 200 40" width="100%" height="40" preserveAspectRatio="none" aria-hidden="true"><polyline points="${at.join(" ")}" fill="none" stroke="var(--brand-ink)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>` : "" };
            }) };
    }
    historyCard() {
        const t = this.c.t, r = this.historyRows(), kinds = new Set(this.w.live.history(this.w.site).map((h) => h.kind));
        return this.card(t("qy_ht"), !r.word ? `<p>${qvEsc(t("qy_ht_none"))}</p>${this.btn("go:setup", t("qy_hs"))}` : `${kinds.size > 1 ? this.choose("htkind", t("qy_hs_kind"), [["place", t("qy_places")], ["searches", t("qy_searches")]]) : ""}${this.choose("htword", t("qy_h_word"), r.list)}${this.part(r.list.length, r.words)}<ul class="qv-list">${r.rows.map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(x.name)}</b><span>${qvEsc(x.text)}</span>${x.line}</span></li>`).join("")}</ul>${r.clashes ? `<p class="qv-sub">${qvEsc(t("qy_ht_clash", { n: r.clashes }))}</p>` : ""}`, t("qy_ht_sub"));
    }
    /** Links from the free public copy of the web; how many websites link is never called all of them. */
    openCard() {
        const t = this.c.t, o = this.w.open;
        if (!o)
            return this.card(t("qy_ow"), `<p>${qvEsc(t("qy_ow_none"))}</p>`);
        const li = (b, sub, more = "") => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(b)}</b>${sub ? `<span>${qvEsc(sub)}</span>` : ""}</span>${more}</li>`, names = this.w.live.rivals(this.w.site), R = o.rivals.filter((r) => names.includes(r.rival));
        return this.card(t("qy_ow"), `${o.wait ? `<p>${qvEsc(t("qy_ow_wait"))}</p>` : o.sites.length ? `<ul class="qv-list">${o.sites.slice(0, 10).map((x) => li(qvApart(x.site), "", `<strong>${this.c.num(x.links)}${x.more ? "+" : ""}</strong>`)).join("")}</ul>` : `<p>${qvEsc(t("qy_nothing"))}</p>`}${o.lost.length ? `<h3>${qvEsc(t("qy_ow_lost"))}</h3><ul class="qv-list">${o.lost.slice(0, 20).map((x) => li(qvApart(x), "")).join("")}</ul>` : ""}${R.length ? `<h3>${qvEsc(t("qy_ow_rivals"))}</h3><ul class="qv-list">${R.map((x) => li(qvApart(x.rival), x.sites === null ? t("qy_ow_wait") : "", x.sites === null ? "" : `<strong>${this.c.num(x.sites)}</strong>`)).join("")}</ul>` : ""}${o.gap.length ? `<h3>${qvEsc(t("qy_gap"))}</h3><ul class="qv-list">${o.gap.slice(0, 20).map((x) => li(qvApart(x.site), x.rivals.map(qvApart).join(", "))).join("")}</ul>` : ""}`, t("qy_ow_sub", { d: this.c.day(o.day) }));
    }
    rivalCards() {
        const t = this.c.t, w = this.w, q = w.live, names = q.rivals(w.site), may = q.role(this.who) !== "viewer", club = q.inClub(w.site), li = (b, subs, more = "") => `<li class="qv-row qv-find"><span class="qv-main"><b>${qvEsc(b)}</b>${subs.map((x) => `<span>${qvEsc(x)}</span>`).join("")}</span>${more}</li>`;
        const rows = names.map((n, i) => { const x = w.rivals.find((y) => y.rival === n); return li(qvApart(n), x ? [...(x.band ? [`${this.bandText(x.band.band)}${qyBandMove(x.band) ? ` · ${t(`qy_mk_${qyBandMove(x.band)}`)}` : ""}`] : []), x.visits ? t("qy_rv_visits", { a: x.visits.low, b: x.visits.high }) : `${t("qy_goal_visits")}: ${t("qy_no_data")}`] : [t("qy_site_new")], may ? this.btn(`rivalout:${i}`, t("qy_old_remove"), "soft", ` aria-label="${qvEsc(`${t("qy_old_remove")}: ${n}`)}"`) : ""); });
        const moved = w.rivals.filter((x) => names.includes(x.rival)).flatMap((x) => x.changes).sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, 10).map((x) => li(`${t(`qy_rc_${x.what}`)}: ${qvApart(x.address.replace(/^https?:\/\//, ""))}`, [this.c.day(x.day), ...(x.what === "title_changed" ? [qvApart(`${x.was} → ${x.now}`)] : [])]));
        return `${this.card(t("qy_rv"), `${rows.length ? `<ul class="qv-list">${rows.join("")}</ul>` : `<p>${qvEsc(t("qy_nothing"))}</p>`}${may ? `${this.input("rival", t("qy_rv_add_label"), "good-oven.example", true)}${this.btn("rival", t("qy_rv_add"), "main")}` : ""}`, t("qy_rv_sub"))}
${this.card(t("qy_rv_changed"), `${moved.length ? `<ul class="qv-list">${moved.join("")}</ul>` : `<p>${qvEsc(t("qy_nothing"))}</p>`}${may && names.length ? `${this.input("watch", t("qy_rv_watch_label"), `${names[0]}/bread`, true)}${this.btn("watch", t("qy_rv_watch"), "main")}` : ""}`, t("qy_rv_changed_sub"))}
${this.card(t("qy_rv_club"), `${["owner", "manager"].includes(q.role(this.who) ?? "") ? this.btn("club", t(club ? "qy_rv_leave" : "qy_rv_join"), club ? "soft" : "main") : ""}${club ? `<p><b>✓ ${qvEsc(t("qy_rv_in"))}</b></p>` : ""}`, t("qy_rv_club_sub", { n: QUERY_REG.rivals.club_min }))}`;
    }
    winRows() {
        const w = this.w, t = this.c.t, word = this.f["wwword"] || w.words[0]?.word || "", mine = w.pages.filter((p) => !p.hidden).map((p) => ({ site: w.site, address: p.address, title: p.title, heads: [p.h1], band: w.band }));
        return qyWouldWin(word, [...mine, ...w.rivals.filter((x) => w.live.rivals(w.site).includes(x.rival)).flatMap((x) => x.pages.filter((p) => p.read && p.title !== undefined).map((p) => ({ site: x.rival, address: p.address, title: p.title, heads: p.heads ?? [], band: x.band?.band ?? null })))]).map((x) => ({ name: x.address.replace(/^https?:\/\//, ""), text: x.why.map((y) => t(`qy_ww_${y}`)).join(" · ") }));
    }
    /** How high each branch stands in LynkMap's own search, from 49 spots around it; the weakest first. */
    nearRows() {
        const t = this.c.t, n = QUERY_REG.grid.points;
        return (this.w.near?.words ?? []).flatMap((x) => x.branches.map((b) => { const s = qyBranchSpots(b.spots); return { word: x.word, name: b.name, spots: b.spots, got: t("qy_nb_got", { a: s.good, b: n }), more: [...(b.was !== null ? [t("qy_nb_was", { a: b.was })] : []), ...(s.weak_areas.length ? [t("qy_nb_weak", { w: s.weak_areas.map((q) => t(`qy_nb_${q}`)).join(", ") })] : []), ...(b.above.length ? [t("qy_nb_above", { n: b.above.join(", ") })] : [])] }; }));
    }
    nearCard() {
        const t = this.c.t, N = this.w.near, q = this.w.live;
        if (!N)
            return "";
        if (!N.branches)
            return this.card(t("qy_nb"), `<p>${qvEsc(t("qy_why_no_branches"))}</p>`, t("qy_nb_sub", { n: QUERY_REG.grid.points }));
        const waits = q.nearWaits(this.w.site), rows = this.nearRows(), side = Math.round(Math.sqrt(QUERY_REG.grid.points)), may = this.can("near"), cloud = q.hasCloud;
        const table = (b) => `<details class="qv-how"><summary>${qvEsc(t("qy_nb_spots"))}</summary><table class="qv-spots" dir="ltr" aria-label="${qvEsc(`${b.name}: ${t("qy_nb_spots")}`)}">${Array.from({ length: side }, (_, r) => `<tr>${b.spots.slice(r * side, (r + 1) * side).map((p, c) => `<td class="${p > 0 && p <= QUERY_REG.grid.good ? "good" : p ? "" : "low"}${r * 2 + 1 === side && c * 2 + 1 === side ? " here" : ""}">${p ? this.c.num(p) : "–"}</td>`).join("")}</tr>`).join("")}</table><p class="qv-sub">${qvEsc(t("qy_nb_none"))}</p></details>`;
        const word = (x, i) => cloud && waits.get(x.word) === false ? "" : `<h3>${qvEsc(qvApart(x.word))}</h3><p class="qv-sub">${qvEsc(t("qy_nb_got", { a: x.good, b: x.all * QUERY_REG.grid.points }))} · ${qvEsc(this.c.day(x.day))}</p><ul class="qv-list">${rows.filter((r) => r.word === x.word).map((r) => `<li class="qv-row qv-find"><span class="qv-main"><b>${qvEsc(r.name)}</b><span>${qvEsc(r.got)}</span>${r.more.map((m) => `<span>${qvEsc(m)}</span>`).join("")}${table(r)}</span></li>`).join("")}</ul>${x.all > x.branches.length ? `<p class="qv-sub">${qvEsc(t("qy_shown_of", { a: x.branches.length, b: x.all }))}</p>` : ""}${may ? `<div class="qv-asks">${cloud && waits.get(x.word) ? `<p>${qvEsc(t("qy_moment"))}</p>` : this.btn(`nearagain:${i}`, t("qy_nb_again"), "soft", ` aria-label="${qvEsc(`${t("qy_nb_again")}: ${x.word}`)}"`)}${this.btn(`nearout:${i}`, t("qy_old_remove"), "soft", ` aria-label="${qvEsc(`${t("qy_old_remove")}: ${x.word}`)}"`)}</div>` : ""}`;
        const fresh = cloud ? [...waits].filter(([w, on]) => on && !N.words.some((x) => x.word === w)) : [];
        return this.card(t("qy_nb"), `${N.words.map(word).join("")}${this.listOf(fresh.map(([name]) => ({ name, text: t("qy_moment") })))}${may ? `${this.input("nearword", t("qy_nb_word"), t("qy_nb_hint"))}${this.btn("near", t("qy_nb_do"), "main")}` : ""}`, t("qy_nb_sub", { n: QUERY_REG.grid.points }));
    }
    winCards() {
        const t = this.c.t, w = this.w, l = this.winRows(), P = w.live.handPlaces(w.site), names = w.live.rivals(w.site), words = w.words.slice(0, 200).map((x) => [x.word, x.word]);
        return `${this.card(t("qy_ww"), `${this.choose("wwword", t("qy_h_word"), words)}${l.length ? `<ol class="qv-list">${l.slice(0, 10).map((x, i) => `<li class="qv-row"><span class="qv-main"><b>${this.c.num(i + 1)}. ${qvEsc(qvApart(x.name))}</b>${x.text ? `<span>${qvEsc(x.text)}</span>` : ""}</span></li>`).join("")}</ol>` : `<p>${qvEsc(t("qy_ww_none"))}</p>`}`, t("qy_ww_sub"))}
${this.card(t("qy_hp"), `${P.length ? `<ul class="qv-list">${P.slice(0, 20).map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(x.word)}</b><span>${qvEsc(x.who ? qvApart(x.who) : t("qy_lk_mine"))} · ${qvEsc(this.c.day(x.day))}</span></span><strong>${this.c.num(x.place)}</strong></li>`).join("")}</ul>` : ""}${this.choose("hpword", t("qy_h_word"), words)}${this.choose("hpwho", t("qy_hp_who"), [["", t("qy_lk_mine")], ...names.map((n) => [n, n])])}<label class="qv-field"><span>${qvEsc(t("qy_hp_place"))}</span><input inputmode="numeric" id="qin-hpplace" data-in="qin-hpplace" data-qin="hpplace" aria-label="${qvEsc(t("qy_hp_place"))}" value="${qvEsc(this.f["hpplace"])}" placeholder="${this.c.num(3)}"></label>${this.btn("hand", t("qy_keep_it"), "main")}`, t("qy_hp_sub"))}`;
    }
    /** Ideas from texts LynkQuery really read: page plans, rivals' titles and headings, own pages, and words typed in the own search box. */
    ideaRows() {
        const w = this.w, T = [...w.pages.map((p) => ({ site: w.site, text: `${p.title} . ${p.h1} . ${p.desc}` })), ...w.rivals.flatMap((x) => x.pages.map((p) => ({ site: x.rival, text: [p.title ?? "", ...(p.heads ?? [])].join(" . ") }))), ...w.outlines.flatMap((o) => o.results.map((x) => ({ site: qySite(x.address), text: x.headings.join(" . ") }))), ...(w.open?.titles ?? []), ...w.live.searches(w.site, false).map((x) => ({ site: "own search box", text: x.word }))];
        const by = new Map(), seed = qyNorm(this.f["idseed"] ?? "");
        if (!seed)
            return [];
        for (const x of T)
            for (const part of x.text.split(" . "))
                for (const i of qyIdeas(seed, [{ site: x.site, text: part }, { site: `${x.site}\n`, text: part }]))
                    (by.get(i.word) ?? by.set(i.word, new Set()).get(i.word)).add(x.site);
        const l = [...by].filter(([, s]) => s.size >= 2); // a piece of a longer phrase from the very same websites says nothing of its own
        return l.filter(([word, s]) => !l.some(([y, z]) => y !== word && ` ${y} `.includes(` ${word} `) && z.size === s.size)).map(([word, s]) => ({ word, sites: s.size })).sort((a, b) => b.sites - a.sites || a.word.length - b.word.length || (a.word < b.word ? -1 : 1)).slice(0, 30);
    }
    wordCards() {
        const t = this.c.t, w = this.w, q = w.live, ideas = this.ideaRows(), mine = new Set([...w.words.map((x) => qyNorm(x.word)), ...q.followed(w.site)]), R = q.rivalWords(w.site), gap = qyWordGap(mine, Object.fromEntries([...R].map(([n, l]) => [n, l.map(([word, value]) => ({ word, value, position: 0 }))])));
        return `${this.card(t("qy_id"), `${this.input("idseed", t("qy_id_label"), "bread")}${this.btn("ideas", t("qy_id_do"), "main")}${this.f["idseed"] && this.ideas ? (ideas.length ? `<ul class="qv-list">${ideas.map((x) => `<li class="qv-row qv-find"><span class="qv-main"><b>${qvEsc(x.word)}</b><span>${qvEsc(t("qy_id_on", { n: x.sites }))}</span></span>${q.followed(w.site).includes(x.word) ? "" : this.btn(`take:${x.word}`, t("qy_id_follow"), "soft", ` aria-label="${qvEsc(`${t("qy_id_follow")}: ${x.word}`)}"`)}</li>`).join("")}</ul>` : `<p>${qvEsc(t("qy_id_none"))}</p>`) : ""}`, t("qy_id_sub"))}
${this.card(t("qy_gp"), gap.length ? `<ul class="qv-list">${gap.slice(0, 50).map((x) => `<li class="qv-row qv-find"><span class="qv-main"><b>${qvEsc(x.word)}</b><span>${qvEsc(x.rivals.map(qvApart).join(", "))} · ${this.c.num(x.value)}</span></span>${this.btn(`take:${x.word}`, t("qy_id_follow"), "soft", ` aria-label="${qvEsc(`${t("qy_id_follow")}: ${x.word}`)}"`)}</li>`).join("")}</ul>` : `<p>${qvEsc(t("qy_nothing"))}</p>`, t("qy_gp_sub"))}`;
    }
    /** Accounts, questions and names: what LynkQuery asks AI assistants by itself, and what the answers gave. */
    aiCards() {
        const t = this.c.t, w = this.w, q = w.live, A = w.ai, owner = q.role(this.who) === "owner", R = A.result, free = A.assistants.filter((a) => !A.accounts.some((x) => x.assistant === a.id && x.state === "on")), qs = q.questions(w.site), ns = q.names(w.site), facts = q.facts(w.site);
        const li = (b, sub, more = "") => `<li class="qv-row qv-find"><span class="qv-main"><b>${qvEsc(b)}</b>${sub ? `<span>${qvEsc(sub)}</span>` : ""}</span>${more}</li>`, out = (act, b) => this.btn(act, t("qy_old_remove"), "soft", ` aria-label="${qvEsc(`${t("qy_old_remove")}: ${b}`)}"`), many = (l) => `<ul class="qv-list">${l.slice(0, 10).map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(qvApart(x.name))}</b></span><strong>${this.c.num(x.n)}</strong></li>`).join("")}</ul>`;
        const connect = !owner || !free.length ? "" : `${this.choose("aiwho", t("qy_an_who"), free.map((a) => [a.id, a.name]))}<label class="qv-field"><span>${qvEsc(t("qy_ai_most"))}</span><input inputmode="numeric" id="qin-aimost" data-in="qin-aimost" data-qin="aimost" aria-label="${qvEsc(t("qy_ai_most"))}" value="${qvEsc(this.f["aimost"])}" placeholder="${this.c.num(200)}"></label>${this.agree ? `<p>${qvEsc(t("qy_ai_agree"))}</p><div class="qv-acts">${this.btn("aiyes", t("qy_ai_yes"), "main")}${this.btn("aino", t("qy_an_n"))}</div>` : this.btn("ai", t("qy_ai_do"), "main")}`;
        return `${this.card(t("qy_ai"), !A.assistants.length ? `<p>${qvEsc(t("qy_soon"))}</p>` : `${A.accounts.length ? `<ul class="qv-list">${A.accounts.map((x) => li(qvApart(x.name), x.state === "on" ? t("qy_ai_row", { a: x.used, b: x.most }) : t(`qy_ai_${x.state}`), owner ? this.btn(`aiend:${x.assistant}`, t("qy_ai_end"), "soft", ` aria-label="${qvEsc(`${t("qy_ai_end")}: ${x.name}`)}"`) : "")).join("")}</ul>` : ""}${connect}`, t("qy_ai_sub"))}
${R.look.length ? this.card(t("qy_ai_look"), `<ul class="qv-list">${R.look.slice(0, 5).map((x) => `<li class="qv-fix"><b>${qvEsc(qvApart(x.assistant))}: ${qvEsc(qvApart(x.question))}</b><p dir="auto">${qvEsc(qvApart(x.text))}</p>${this.input(`look_${x.id}`, `${t("qy_ai_look_q")} ${x.fact}`, this.c.num(3_000))}<div class="qv-acts">${this.btn(`look:${x.id}`, t("qy_keep_it"), "main")}${this.btn(`looknone:${x.id}`, t("qy_ai_look_none"))}</div></li>`).join("")}</ul>`) : ""}
${this.toneCard()}
${R.rivals.length ? this.card(t("qy_ai_rivals"), many(R.rivals)) : ""}${R.cited.length ? this.card(t("qy_ai_cited"), many(R.cited)) : ""}
${this.card(t("qy_ai_q"), `<ul class="qv-list">${qs.slice(0, 50).map((x, i) => li(qvApart(x.question), x.fact ?? "", out(`qout:${i}`, x.question))).join("")}</ul>${this.area("aiq", t("qy_ai_q_label"), t("qy_an_q_h"), false)}${facts.length ? this.choose("aifact", t("qy_ai_about"), [["", t("qy_an_none")], ...facts.map((x) => [x.name, x.name])]) : ""}${this.btn("qadd", t("qy_ai_q_add"), "main")}`)}
${this.card(t("qy_ai_names"), `<ul class="qv-list">${ns.map((x, i) => li(x.name, t(x.mine ? "qy_ai_mine" : "qy_ai_rival"), out(`nout:${i}`, x.name))).join("")}</ul>${this.input("ainame", t("qy_ai_name"), "Good Oven")}${this.choose("aimine", t("qy_ai_whose"), [["rival", t("qy_ai_rival")], ["mine", t("qy_ai_mine")]])}${this.btn("nadd", t("qy_keep_it"), "main")}`)}`;
    }
    /** A page plan from the pages the cloud read, the business's own facts with their page, and the words that belong on the same page. */
    pagePlan() {
        const w = this.w, word = qyNorm(this.f["ppword"] || w.words[0]?.word || ""), o = w.outlines.find((x) => x.word === word);
        if (!o || o.waiting)
            return null;
        const lang = (w.pages[0]?.lang || "en").toLowerCase().split("-")[0], group = qyGroups(w.words.filter((x) => x.results.length).map((x) => ({ word: x.word, demand: Math.max(0, ...this.figsOf(x).map((f) => f.value)), results: x.results }))).find((g) => g.words.includes(word));
        return qyPagePlan({ word, lang, own_language: true, results: o.results, facts: w.live.facts(w.site).map((f) => ({ text: `${f.name}: ${f.value}`, source: f.source })), also: (group?.words ?? []).filter((x) => x !== word) });
    }
    planLines() {
        const t = this.c.t, w = this.w, word = qyNorm(this.f["ppword"] || w.words[0]?.word || ""), o = w.outlines.find((x) => x.word === word);
        if (!o)
            return [];
        if (o.waiting)
            return [{ head: t("qy_ck_run"), lines: [] }];
        const lang = (w.pages[0]?.lang || "en").toLowerCase().split("-")[0], p = this.pagePlan();
        if (p.state === "no_data")
            return [{ head: t("qy_pp_few", { n: o.results.filter((r) => r.lang === lang).length }), lines: [] }];
        return [{ head: t("qy_pp_part"), lines: p.parts.map((x) => `${x.heading} · ${t("qy_pp_on", { n: x.on })}`) }, { head: t("qy_pp_len", { a: p.words_low, b: p.words_high }), lines: [] }, { head: t("qy_pp_facts"), lines: p.facts.map((x) => `${x.text} · ${qvApart(new URL(x.source).pathname)}`) }, ...(p.left_out.length ? [{ head: t("qy_pp_left"), lines: p.left_out }] : []), ...(p.also.length ? [{ head: t("qy_pp_also"), lines: p.also }] : [])].filter((x) => x.lines.length || !x.head.startsWith(t("qy_pp_facts")));
    }
    planCard() {
        const t = this.c.t, l = this.planLines(), words = this.w.words.map((x) => [x.word, x.word]);
        return this.card(t("qy_pp"), `${this.choose("ppword", t("qy_h_word"), words)}${this.outOf([this.f["ppword"] || words[0]?.[0] || ""])}<label class="qv-field"><span>${qvEsc(t("qy_pp_from"))}</span><textarea rows="4" dir="ltr" spellcheck="false" id="qin-ppfrom" data-in="qin-ppfrom" data-qin="ppfrom" data-draft="query:ppfrom" aria-label="${qvEsc(t("qy_pp_from"))}" placeholder="another-bakery.example/bread">${qvEsc(this.f["ppfrom"])}</textarea></label>${this.btn("plan", t("qy_pp_do"), "main")}${l.length ? `<div role="status" class="qv-ans">${l.map((x) => `<p><b>${qvEsc(x.head)}</b></p>${x.lines.length ? `<ul class="qv-list">${x.lines.map((y) => `<li class="qv-row"><span>${qvEsc(y)}</span></li>`).join("")}</ul>` : ""}`).join("")}</div>` : ""}`, t("qy_pp_sub"));
    }
    oldRows() {
        const t = this.c.t, law = this.w.live.law(this.w.site), l = this.w.old.map((p) => ({ ...p, law: law.has(p.address) })), r = qyOldPages(l), at = new Map(l.map((x) => [x.address, x])), path = (a) => qvApart(new URL(a).pathname);
        return ["remove", "join", "improve", "keep"].flatMap((g) => r.group[g].map((a) => { const p = at.get(a); return { address: a, path: path(a), what: g === "join" ? t("qy_old_join", { p: path(r.into[a]) }) : t(`qy_old_${g}`), figures: t("qy_old_row", { a: p.clicks, b: p.shows }), law: p.law }; }));
    }
    oldCard() {
        const t = this.c.t, l = this.oldRows();
        return this.card(t("qy_old"), l.length ? this.long("qy_old", l.map((x) => `<li class="qv-row qv-find"><span class="qv-main"><b>${qvEsc(x.path)}: ${qvEsc(x.what)}</b><span>${qvEsc(x.figures)}</span></span><button type="button" class="qv-btn soft" data-qy="law:${qvEsc(x.address)}" aria-pressed="${x.law}" aria-label="${qvEsc(`${t("qy_old_law")}: ${x.path}`)}">${x.law ? `<span aria-hidden="true">✓ </span>` : ""}${qvEsc(t("qy_old_law"))}</button></li>`), this.many("old")) : `<p>${qvEsc(t("qy_no_data"))}</p>`, t("qy_old_sub"));
    }
    visitBars(by, since = this.since(), given = this.w.live.visitsOf(this.w.site, by, since)) { const t = this.c.t; const l = Object.entries(given).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)), all = l.reduce((n, x) => n + x[1], 0), p = qyParts100(l.map((x) => x[1])); return all ? l.map(([k, n], i) => ({ name: t(`qy_v_${k}`), bp: p[i], text: `${this.pct(p[i])} · ${this.c.num(n)}` })) : []; }
    // ---- on the customer's own website (querysite.ts)
    speedRows() {
        const t = this.c.t, sec = (ms) => this.c.num(ms / 1_000);
        return this.w.speeds.map((r) => ({ name: r.page ? qvApart(r.page) : t("qy_sp_all"), text: [r.shown && t("qy_sp_shown", { a: sec(r.shown.within), b: t(`qy_sp_${r.shown.level}`) }), r.answered && t("qy_sp_answered", { a: sec(r.answered.within), b: t(`qy_sp_${r.answered.level}`) }), r.jumped && t(r.jumped.level === "good" ? "qy_sp_still" : "qy_sp_moves"), t("qy_sp_n", { n: r.visits })].filter(Boolean).join(" · ") }));
    }
    speedCard() { const t = this.c.t, l = this.speedRows(), S = QUERY_REG.speed; return this.card(t("qy_sp"), l.length ? this.listOf(l) : `<p>${qvEsc(t("qy_sp_none", { n: S.least }))}</p>`, t("qy_sp_sub", { n: S.days })); }
    moveRows() { const t = this.c.t; return this.w.moves.map((m) => ({ name: qvApart(`${qvPath(m.old)} → ${qvPath(m.new)}`), text: `${t(m.state ? `qy_mw_${m.state}` : "qy_site_new")} · ${t("qy_mw_until", { a: this.c.day(m.until) })}` })); }
    listingRows() { const t = this.c.t; return this.w.live.listings(this.w.site).map((a) => { const x = this.w.listed.find((y) => y.address === a); return { address: a, name: qvApart(a.replace(/^https?:\/\//, "").replace(/\/$/, "")), text: !x?.state ? t("qy_site_new") : x.state === "not_read" ? t("qy_lb_no") : x.missing.length ? t("qy_lb_miss", { a: x.missing.map(qvApart).join(", ") }) : t("qy_lb_same") }; }); }
    listingCard() {
        const t = this.c.t, l = this.listingRows();
        return this.card(t("qy_lb"), `${l.length ? `<ul class="qv-list">${l.map((x, i) => `<li class="qv-row qv-find"><span class="qv-main"><b>${qvEsc(x.name)}</b><span>${qvEsc(x.text)}</span></span>${this.btn(`listingout:${i}`, t("qy_old_remove"), "soft", ` aria-label="${qvEsc(`${t("qy_old_remove")}: ${x.name}`)}"`)}</li>`).join("")}</ul>` : ""}${this.input("listing", t("qy_lb_at"), "food-map.example/amas-bread", true)}${this.btn("listing", t("qy_lb_do"), "main")}`, t("qy_lb_sub"));
    }
    code(text, say) { return `<pre class="qv-code" tabindex="0" aria-label="${qvEsc(say)}">${qvEsc(text)}</pre>`; }
    /** The free check with its words in the reader's language, as they are read by the visitors of the agency's own website. */
    doorCard() {
        const t = this.c.t, a = (k, v) => `${k}="${qvEsc(v)}"`, words = [a("label", t("qy_fd_label")), a("button", t("qy_fd_go")), a("wait", t("qy_fd_wait")), a("done", t("qy_fd_done", { a: "{a}", b: "{b}", c: "{c}" })), a("later", t("qy_fd_later")), a("bad", t("qy_fd_bad")), a("closed", t("qy_mw_closed")), a("fault", t("qy_fd_fault")), a("ask", t("qy_fd_ask")), a("contact", "/contact")];
        return this.card(t("qy_fd"), `${this.code(`<lynk-check ${words.join("\n  ")}></lynk-check>`, t("qy_add_code"))}<p><b>${qvEsc(t("qy_fd_n", { n: this.w.checked }))}</b></p>`, t("qy_fd_sub"));
    }
    /** The website's own code once the cloud has made it; until then, the one step that brings it. Whoever may not switch it on sees neither. */
    embed(extra, below) {
        const t = this.c.t, s = this.w.live.sites.get(this.w.site), at = ["https", t("qy_your_address")].join("://"), can = this.can("counter");
        if (s?.key)
            return `${this.code(`<script defer src="${at}/lynk.js" data-to="${at}/${s.key}" data-count${extra}><\/script>${below}`, t("qy_add_code"))}${can ? this.btn("counter:off", t("qy_te_off")) : ""}`;
        return s?.counter ? `<p>${qvEsc(t("qy_te_is"))}</p>${can ? this.btn("counter:off", t("qy_te_off")) : ""}` : !can ? "" : s?.proven ? this.btn("counter:on", t("qy_sh_count_do"), "main") : `<p>${qvEsc(t("qy_why_prove_first"))}</p>${this.btn("go:home", t("qy_open"))}`;
    }
    fixCard() { const t = this.c.t, b = this.embed(" data-fix", ""); return b ? this.card(t("qy_fs"), b, t("qy_fs_sub")) : ""; }
    visitors() {
        const t = this.c.t, q = this.w.live, s = this.w.site, bars = (by) => this.visitBars(by);
        const list = (found) => { const l = q.searches(s, found); return l.length ? `<ul class="qv-list">${l.map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(x.word)}</b></span><strong>${this.c.num(x.n)}</strong></li>`).join("")}</ul>` : `<p>${qvEsc(t("qy_no_data"))}</p>`; };
        const add = this.embed("", "\n<lynk-search></lynk-search>");
        return `<div class="qv-cols">${this.card(t("qy_came"), this.bars(bars("source")), this.days("qy_came_sub"))}${this.card(t("qy_nothing_found"), list(false), this.days("qy_nothing_found_sub"))}${this.card(t("qy_typed"), list(true), this.days("qy_typed_sub"))}${this.card(t("qy_devices"), this.bars(bars("device")), this.days())}${this.speedCard()}${this.topCard()}${this.waysCard()}${this.doorCard()}${add ? this.card(t("qy_add"), add, t("qy_add_sub")) : ""}</div>`;
    }
    /** What an invitation says before anybody accepts; the person is signed in, and nothing of the business is shown yet. */
    invited() {
        const t = this.c.t, x = this.w.invited;
        return `<div class="qv"><header class="qv-head"><div><p class="qv-name" role="heading" aria-level="1">LynkQuery</p><p class="qv-sub">${qvEsc(t("qy_plain"))}</p></div></header>${this.card(x ? qvApart(x.from) : t("qy_clients"), x ? `<p>${qvEsc(t("qy_gs_ask", { a: qvApart(x.from), c: qvApart(x.client) }))}</p>${this.btn("accept", t("qy_gs_yes"), "main")}` : `<p>${qvEsc(t("qy_gs_end"))}</p>`)}</div>`;
    }
    /** What the cloud prepared by itself: reports to read and send, old addresses, words paid for in vain. */
    draftCard() {
        const t = this.c.t, l = this.w.drafts, may = QUERY_REG.roles.approve.includes(this.w.live.role(this.who) ?? "");
        if (!l.length)
            return "";
        return this.card(t("qy_dr"), `<ul class="qv-list">${l.map((d) => {
            const rep = d.kind.endsWith("_report"), name = rep ? t("qy_dr_rep", { m: this.c.month?.(Number(d.month?.slice(5))) ?? this.c.day(`${d.month}-01`), n: qvApart(d.name) }) : t(d.kind === "free_and_paid" ? "qy_dr_paid" : "qy_dr_to"), say = ` aria-label="`;
            const row = ([a, b]) => (d.kind === "client_report" ? `${qvApart(a)}: ${t("qy_sp_n", { n: this.c.num(Number(b)) })}` : d.kind === "free_and_paid" ? `${a}: ${this.c.money(Number(b))}` : `${qvApart(a)} → ${b === null ? t("qy_ask_you") : qvApart(String(b))}`), b = (act, w, main = false) => this.btn(`${act}:${d.id}`, t(w), main ? "main" : "soft", `${say}${qvEsc(`${t(w)}: ${name}`)}"`);
            return `<li class="qv-fix"><b>${qvEsc(name)}</b>${d.rows.map((r) => `<p dir="auto">${qvEsc(row(r))}</p>`).join("")}${this.part(d.rows.length, d.all)}<div class="qv-acts">${rep ? b("dropen", "qy_open", true) : ""}${!may ? "" : d.kind.startsWith("redirect") ? b("dryes", "qy_yes", true) + b("drno", "qy_no") : b("dryes", "qy_tx_ok", !rep)}</div></li>`;
        }).join("")}</ul>`, t("qy_dr_sub"));
    }
    clientRow(c, may) {
        const t = this.c.t, b = (act, w, about = c.name) => this.btn(act, t(w), "soft", ` aria-label="${qvEsc(`${t(w)}: ${about}`)}"`), got = this.invite?.client === c.id ? this.invite.code : "";
        return `<li class="qv-fix"><b>${qvEsc(c.name)}</b>${[...c.people].sort().map((p, i) => `<div class="qv-row"><span>${qvEsc(p)}</span>${may ? b(`gsout:${c.id}:${i}`, "qy_old_remove", p) : ""}</div>`).join("")}<div class="qv-row"><span class="qv-sub">${qvEsc(`${t("qy_gs_month")}: ${t(c.send ? "qy_te_is" : "qy_te_not")}`)}</span>${may ? b(`clsend:${c.id}`, c.send ? "qy_te_off" : "qy_te_on", `${t("qy_gs_month")}, ${c.name}`) : ""}</div>${got ? `<div role="status">${this.code(`https://${QUERY_REG.guests.address}${got}`, t("qy_gs_do"))}<p>${qvEsc(t("qy_gs_sub", { n: QUERY_REG.guests.days }))}</p></div>` : ""}${may ? `<div class="qv-acts">${b(`gsdo:${c.id}`, "qy_gs_do")}${this.btn(`clout:${c.id}`, `${t("qy_old_remove")}: ${c.name}`)}</div>` : ""}</li>`;
    }
    approve() {
        const t = this.c.t, q = this.w.live;
        return `${this.c.host ? "" : `<div class="qv-who" role="group" aria-label="${qvEsc(t("qy_you_are"))}"><span>${qvEsc(t("qy_you_are"))}</span>${q.team.map((x) => x.who).map((p) => `<button type="button" data-qy="who:${p}" aria-pressed="${p === this.who}">${p}, ${qvEsc(t(`qy_role_${q.role(p)}`))}</button>`).join("")}</div>`}${this.card(t("qy_fixes"), `<ul class="qv-list">${[...q.fixes.values()].map((x) => `<li class="qv-fix"><b>${qvEsc(t(`qy_f_${x.check}`))} <code>${qvEsc(new URL(x.page).pathname)}</code></b><p>${x.before ? `<s dir="auto">${qvEsc(x.check === "search" ? t("qy_c_hidden") : x.before)}</s>` : `<span class="qv-sub">${qvEsc(t("qy_nothing"))}</span>`}</p><p dir="auto">${qvEsc(x.check === "search" ? t("qy_f_search") : x.after)}</p><p class="qv-sub">${qvEsc(t("qy_by", { who: x.by }))} · ${qvEsc(t(`qy_st_${x.state}`))}${x.reason ? `: ${qvEsc(x.reason)}` : ""}</p>${x.state === "draft" ? `<label class="qv-field"><span>${qvEsc(t("qy_why_no"))}</span><input id="qin-why_${x.id}" data-in="qin-why_${x.id}" data-qin="why_${x.id}" aria-label="${qvEsc(`${t("qy_why_no")}: ${t(`qy_f_${x.check}`)} ${new URL(x.page).pathname}`)}" value="${qvEsc(this.f[`why_${x.id}`] ?? "")}" placeholder="${qvEsc(t("qy_why_no_hint"))}"></label><div class="qv-acts">${this.btn(`yes:${x.id}`, t("qy_yes"), "main")}${this.btn(`no:${x.id}`, t("qy_no"))}</div>` : x.state === "approved" ? this.btn(`live:${x.id}`, t("qy_put_live"), "main") : x.state === "live" ? this.btn(`undo:${x.id}`, t("qy_undo")) : ""}</li>`).join("")}</ul>`, t("qy_fixes_sub"))}${this.draftCard()}${this.fixCard()}${this.whoCard()}${this.proofCard()}`;
    }
    /** The person's own websites, words and files, and what is left on the plan. */
    setup() {
        const t = this.c.t, q = this.w.live, w = this.w, l = q.left(), T = this.table, r = T ? qyReadTable(T) : null, n = q.followed(w.site), clients = [...q.clients.values()], may = ["owner", "manager"].includes(q.role(this.who) ?? ""), text = (id, label, hint, keys = "text") => `<label class="qv-field"><span>${qvEsc(label)}</span><input inputmode="${keys}" id="qin-${id}" data-in="qin-${id}" data-qin="${id}" aria-label="${qvEsc(label)}" value="${qvEsc(this.f[id])}" placeholder="${qvEsc(hint)}"></label>`, field = (id, label, hint, lines = 0) => `<label class="qv-field"><span>${qvEsc(label)}</span>${lines ? `<textarea rows="${lines}" id="qin-${id}" data-in="qin-${id}" data-qin="${id}" data-draft="query:${id}" aria-label="${qvEsc(label)}" placeholder="${qvEsc(hint)}">${qvEsc(this.f[id])}</textarea>` : `<input type="url" inputmode="url" autocapitalize="none" dir="ltr" id="qin-${id}" data-in="qin-${id}" data-qin="${id}" aria-label="${qvEsc(label)}" value="${qvEsc(this.f[id])}" placeholder="${qvEsc(hint)}">`}</label>`;
        const pick = (which, label) => `<label class="qv-field"><span>${qvEsc(label)}</span><select id="qin-${which}" data-qcol="${which}" aria-label="${qvEsc(label)}">${which === "price" ? `<option value="-1"${T.price < 0 ? " selected" : ""}>${qvEsc(t("qy_col_none"))}</option>` : ""}${T.head.map((h, i) => `<option value="${i}"${i === T[which] ? " selected" : ""}>${qvEsc(h)}</option>`).join("")}</select></label>`;
        return `<div class="qv-cols">${this.card(t("qy_sites"), `<ul class="qv-list">${q.mySites(this.who).map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(qvApart(x))}</b>${q.sites.get(x).client ? `<span>${qvEsc(q.clients.get(q.sites.get(x).client).name)}</span>` : ""}${q.sites.get(x).google ? `<span>${qvEsc(t("qy_own_google"))}</span>${q.sites.get(x).gstate === "key" ? `<span>${qvEsc(t("qy_ai_key"))}</span>` : ""}` : ""}</span>${q.sites.get(x).google && q.role(this.who) === "owner" ? this.btn(`gend:${x}`, t("qy_ai_end"), "soft", ` aria-label="${qvEsc(`${t("qy_ai_end")}: ${t("qy_own_google")}, ${x}`)}"`) : ""}${q.sites.get(x).over ? `<span class="qv-lvl medium">${qvEsc(t("qy_why_plan_limit"))}</span>` : w.all.some((y) => y.site === x) ? "" : `<span class="qv-lvl low">${qvEsc(t("qy_site_new"))}</span>`}</li>`).join("")}</ul>${field("site", t("qy_site_label"), QV_SITE)}${clients.length ? this.choose("of", t("qy_site_of"), [["", t("qy_own")], ...clients.map((c) => [c.id, c.name])]) : ""}${this.btn("site", t("qy_site_add"), "main")}`)}
${this.card(t("qy_follow"), `<p class="qv-sub">${n.length ? qvEsc(n.slice(0, 12).join(", ")) + (n.length > 12 ? " …" : "") : qvEsc(t("qy_no_data"))}</p>${field("follow", t("qy_clean_label"), t("qy_clean_hint"), 4)}${this.btn("follow", t("qy_follow_do"), "main")}${n.length && this.can("unfollow") ? `${this.choose("ufword", t("qy_tn_word"), n.slice(0, 500).map((x) => [x, x]))}${this.btn("unfollow", t("qy_old_remove"), "soft", ` aria-label="${qvEsc(`${t("qy_old_remove")}: ${t("qy_h_word")}`)}"`)}` : ""}`, t("qy_follow_sub"))}
${this.limitCard()}
${this.historyIn()}
${this.card(t("qy_file"), `<div class="qv-pick"><input type="file" id="qin-file" data-qfile aria-label="${qvEsc(t("qy_file_pick"))}" accept=".csv,.tsv,.txt,.xlsx"><label class="qv-btn soft" for="qin-file">${qvEsc(t("qy_file_pick"))}</label></div>${q.rivals(w.site).length ? this.choose("wordsof", t("qy_gp_of"), [["", t("qy_lk_mine")], ...q.rivals(w.site).map((x) => [x, x])]) : ""}${this.choose("land", t("qy_file_land"), [["", t("qy_fi_world")], ...QUERY_REG.countries.split(" ").map((x) => [x, this.land(x)]).sort((a, b) => a[1].localeCompare(b[1]))]).replace("<select ", `<select data-own-from="country" `)}${field("rows", t("qy_file_rows"), t("qy_file_hint"), 4)}${this.btn("rows", t("qy_file_check"), T ? "soft" : "main")}${T && r ? `<div class="qv-two">${pick("word", t("qy_col_word"))}${pick("count", t("qy_col_count"))}</div>${this.f["wordsof"] ? "" : pick("price", t("qy_col_price"))}<p class="qv-sub">${qvEsc(t("qy_file_got", { a: r.rows, b: r.good.size, c: r.out.length }))}</p>${r.out.length ? `<ul class="qv-list">${r.out.slice(0, 20).map((o) => `<li class="qv-row"><span class="qv-lvl low">${qvEsc(t("qy_row", { n: o.at }))}</span><span>${qvEsc(t(`qy_r_${o.why}`))}</span></li>`).join("")}</ul>` : ""}${r.good.size ? this.btn("bring", t("qy_file_do"), "main") : ""}` : ""}`, t("qy_file_sub"))}
${this.card(t("qy_goals"), `${this.goalList(q.role(this.who) !== "viewer")}${q.role(this.who) === "viewer" ? "" : `${this.choose("goal", t("qy_goal"), [["visits", t("qy_goal_visits")], ...n.slice(0, 200).map((x) => [`place:${x}`, `${t("qy_goal_place")}: ${x}`])])}<div class="qv-two">${text("target", t("qy_goal_to"), this.c.num(500), "numeric")}${this.choose("until", t("qy_goal_by"), this.until().map((d) => [d, this.c.day(d)]))}</div>${this.btn("goal", t("qy_goal_add"), "main")}`}`, t("qy_goals_sub"))}
${this.card(t("qy_people"), `<ul class="qv-list">${q.team.map((p) => `<li class="qv-row"><b>${qvEsc(p.who)}</b><span>${qvEsc(t(`qy_role_${p.role}`))}</span></li>`).join("")}</ul>`, t("qy_people_sub"))}
${this.card(t("qy_clients"), `${clients.length ? `<ul class="qv-list">${clients.map((c) => this.clientRow(c, may)).join("")}</ul>` : ""}${may ? `${text("client", t("qy_client"), QV_CLIENT)}${this.btn("client", t("qy_client_add"), "main")}` : ""}`, t("qy_clients_sub"))}
${this.card(t("qy_left"), `<dl class="qv-dl">${[["qy_left_sites", l.sites], ["qy_left_words", l.keywords], ["qy_left_pages", l.pages], ["qy_left_reports", l.reports]].map(([a, b]) => `<div><dt>${qvEsc(t(a))}</dt><dd>${this.c.num(b)}</dd></div>`).join("")}</dl>`)}${this.leaveCard()}</div>`;
    }
    moveLines() { const m = this.moved, t = this.c.t; return m ? [t("qy_mv_got", { a: m.map.length, b: m.ask.length }), ...m.map.map(([a, b]) => qvApart(`${a} → ${b}`)), ...m.ask.map((a) => `${qvApart(a)}: ${t("qy_ask_you")}`)] : []; }
    proofLines() { const p = this.proof, t = this.c.t, few = QUERY_REG.proof.min_pages, s = this.split; return !p ? [] : p.why === "too_few_pages" ? [t("qy_pv_not_sure"), t("qy_pv_few", { n: few })] : [t(`qy_pv_${p.answer}`), t("qy_pv_range", { a: this.c.num(p.low_pct), b: this.c.num(p.high_pct) }), ...(s?.state === "separated" ? [t("qy_pv_same", { a: this.c.num(s.update_pct) })] : [])]; }
    seasonLines() { const x = this.season, t = this.c.t, name = (l) => l.map((m) => this.c.month?.(m) ?? String(m)).join(", "); return !x ? [] : [x.state === "season" ? t("qy_ss_season", { a: name(x.peaks), b: name(x.prepare) }) : t(`qy_ss_${x.state}`)]; }
    /** Tools that work on what a person types or pastes; nothing leaves the device. */
    tools() {
        const t = this.c.t, box = (id, label, hint) => `<label class="qv-field"><span>${qvEsc(label)}</span><textarea rows="4" dir="ltr" spellcheck="false" id="qin-${id}" data-in="qin-${id}" data-qin="${id}" data-draft="query:${id}" aria-label="${qvEsc(label)}" placeholder="${qvEsc(hint)}">${qvEsc(this.f[id])}</textarea></label>`, got = (l) => (l.length ? `<div role="status"><p><b>${qvEsc(l[0])}</b></p>${l.length > 1 ? `<ul class="qv-list">${l.slice(1, 201).map((x) => `<li class="qv-row"><span>${qvEsc(x)}</span></li>`).join("")}</ul>` : ""}</div>` : "");
        return `<div class="qv-cols">${this.oldCard()}
${this.tellCard()}${this.logCard()}
${this.copyCard()}${this.meaningCard()}
${this.card(t("qy_mv"), `${box("mvold", t("qy_mv_old"), `${QV_SITE}/old/cakes`)}${box("mvnew", t("qy_mv_new"), `${QV_SITE}/cakes`)}${this.btn("mv", t("qy_mv_do"), "main")}${got(this.moveLines())}${this.moved?.map.length ? this.btn("mvwatch", t("qy_mw_do", { n: QUERY_REG.moved.watch_days })) : ""}${this.w.moves.length ? `<h3>${qvEsc(t("qy_mw"))}</h3>${this.listOf(this.moveRows())}` : ""}`, `${t("qy_mv_sub")} ${t("qy_mv_join")}`)}
${this.card(t("qy_pv"), `${box("pva", t("qy_pv_a"), "120; 150")}${box("pvb", t("qy_pv_b"), "120; 118")}${this.btn("pv", t("qy_pv_do"), "main")}${got(this.proofLines())}`, t("qy_pv_sub"))}
${this.card(t("qy_ss"), `${box("ssin", t("qy_ss_in"), "2026-12; 500")}${this.btn("ss", t("qy_ss_do"), "main")}${got(this.seasonLines())}`)}</div>`;
    }
}
