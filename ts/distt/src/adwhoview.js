import { AD_PEOPLE, adChannel, adChoiceEntry, adChoices, adHandle, adHints, adOffered, adPeopleWrong, adTurn } from "./adchoices.js";
import { adOpenDays } from "./adchoices.js";
import { adDigits } from "./adwhere.js";
export const adNobody = () => ({ from: "18", to: "", gender: "", interests: [], jobs: [], ready: [], words: "", knows: [], days: "30", similar: [], leave: [], devices: [], systems: [], channels: "", never: "", topics: "", acts: [], about: [], back: "15", hashtags: "", alone: false, venues: [], said: "", words_out: "", fans: "", events: [] });
/** Hashtags as typed, with or without #, on lines or beside each other. */
const awpTags = (s) => [...new Set(s.split(/[\s,#]+/).filter(Boolean))];
const awpLines = (s) => [...new Set(s.split(/\r\n|\r|\n/).map((x) => x.trim()).filter(Boolean))];
/** The chosen ones as the fields of the register; what is not chosen is not there. */
export function adPeopleWho(p) {
    const from = Number(adDigits(p.from)), to = p.to ? Number(adDigits(p.to)) : null, days = Number(adDigits(p.days).trim() || "0"), list = (f, v) => (v.length ? { [f]: v } : {}), ch = awpLines(p.channels), no = awpLines(p.never), tidy = (x) => adChannel(x) || x;
    return { ...(from > AD_PEOPLE.age[0] || to !== null ? { age: [from, to] } : {}), ...(p.gender ? { gender: [p.gender] } : {}), ...list("interests", p.interests), ...list("jobs", p.jobs), ...list("ready", p.ready), ...list("words", awpLines(p.words)), ...(p.knows.length ? { knows: { how: p.knows, days } } : {}), ...list("similar", p.similar), ...list("devices", p.devices), ...list("systems", p.systems),
        ...(ch.length || no.length ? { channels: { ...(ch.length ? { in: ch.map(tidy) } : {}), ...(no.length ? { out: no.map(tidy) } : {}) } } : {}), ...list("topics", awpLines(p.topics)), ...((p.acts ?? []).length ? { acts: { how: p.acts, ...(p.about.length ? { about: p.about } : {}), days: Number(p.back) } } : {}), ...list("hashtags", awpTags(p.hashtags ?? "")), ...(p.alone ? { alone: true } : {}), ...list("venues", p.venues ?? []), ...list("said", awpLines(p.said ?? "")), ...list("words_out", awpLines(p.words_out ?? "")), ...list("fans", [...new Set(awpLines(p.fans ?? "").map((x) => adHandle(x) || x))]), ...((p.events ?? []).length ? { events: p.events } : {}) };
}
/** The word on the page for a choice of the register. */
export const adChoiceWord = (c) => AWP_WORD[c === "systems" ? "devices" : c] ?? (c === "age" || c === "gender" || c === "adults" ? "adp_who" : c === "often" ? "adp_bd_often" : c.startsWith("bid_") ? "adp_bd_title" : c.startsWith("goal_") ? "adp_goal" : c === "lists" ? "adp_l_title" : "adp_wh_title");
const AWP_WORD = { interests: "adp_se_interests", jobs: "adp_se_jobs", ready: "adp_se_ready", words: "adp_se_words", knows: "adp_se_knows", similar: "adp_se_similar", left_out: "adp_se_leave", devices: "adp_se_devices", channels: "adp_se_channels", topics: "adp_se_topics", acts: "adp_se_acts", hashtags: "adp_se_tags", alone: "adp_se_alone", venues: "adp_se_venues", said: "adp_se_said", words_out: "adp_se_words_out", fans: "adp_se_fans", events: "adp_se_events", about: "adp_se_about" };
const AWP_SUBJECT = { food: "adp_su_food", fashion: "adp_su_fashion", beauty: "adp_su_beauty", home: "adp_su_home", electronics: "adp_su_electronics", games: "adp_su_games", sport: "adp_su_sport", music: "adp_su_music", films: "adp_su_films", travel: "adp_su_travel", cars: "adp_su_cars", books: "adp_su_books", pets: "adp_su_pets", business: "adp_su_business", shops_online: "adp_su_shops_online", travels: "adp_su_travels", moved: "adp_su_moved", wedding: "adp_su_wedding", new_job: "adp_su_new_job",
    management: "adp_su_management", sales: "adp_su_sales", marketing: "adp_su_marketing", finance: "adp_su_finance", it: "adp_su_it", engineering: "adp_su_engineering", construction: "adp_su_construction", manufacturing: "adp_su_manufacturing", transport: "adp_su_transport", farming: "adp_su_farming", legal: "adp_su_legal",
    video: "adp_su_video", follows: "adp_su_follows", form: "adp_su_form", website: "adp_su_website", wrote: "adp_su_wrote", phone: "adp_su_phone", tablet: "adp_su_tablet", computer: "adp_su_computer", tv: "adp_su_tv", beach: "adp_vn_beach", cinema: "adp_vn_cinema", gym: "adp_vn_gym", mall: "adp_vn_mall", stadium: "adp_vn_stadium", university: "adp_vn_university", finished: "adp_su_finished", liked: "adp_su_liked", commented: "adp_su_commented", shared: "adp_su_shared", followed: "adp_su_followed", looked: "adp_su_looked", women: "adp_se_women", men: "adp_se_men" };
/** The word of a subject, an age has none. */
export const adSubject = (k) => AWP_SUBJECT[k];
const AWP_SYSTEM = { android: "Android", ios: "iPhone, iPad" };
export class AdWhoPage {
    h;
    open = [];
    constructor(h) {
        this.h = h;
    }
    fresh() { this.open = []; }
    has(k) { const p = this.h.get(); return k === "left_out" ? p.leave.length > 0 : k === "channels" ? Boolean(p.channels.trim() || p.never.trim()) : k === "alone" ? p.alone : k === "words" || k === "topics" || k === "hashtags" || k === "said" || k === "words_out" || k === "fans" ? Boolean((p[k] ?? "").trim()) : k === "devices" ? p.devices.length + p.systems.length > 0 : (p[k] ?? []).length > 0; }
    part(L, [c, why, left]) {
        const { t } = L, num = (n) => new Intl.NumberFormat(L.locale).format(n);
        if (c === "age") {
            const [a, b] = left;
            return `${t("adp_se_age")} ${b === null ? `${num(a)}+` : `${num(a)} – ${num(b)}`}`;
        }
        if (Array.isArray(left))
            return left.map((x) => (AWP_SUBJECT[x] ? t(AWP_SUBJECT[x]) : String(x))).join(", ");
        return `${t(AWP_WORD[c] ?? "adp_wh_title")}${why === "most" && typeof left === "number" ? `: ${num(left)}` : ""}`;
    }
    /** What each platform takes only as a hint, only a part of, or not at all. */
    note(L) {
        const who = this.h.who(), goal = this.h.goal(), all = this.h.platforms(), name = (k) => (k === "lynkomni" ? "LynkOmni" : this.h.name(k)), why = (p) => { const c = p === "lynkomni" ? "" : adTurn(p, who, goal)[2].find(([x]) => people.has(x))?.[0]; return c ? ` (${L.t(c === "age" ? "adp_se_age" : AWP_WORD[c] ?? "adp_who")})` : ""; }, list = (x, more = (_) => "") => new Intl.ListFormat(L.locale, { style: "long", type: "conjunction" }).format(x.map((p) => name(p) + more(p))), line = (s) => `<p class="sv-note">${L.esc(s)}</p>`, people = new Set(adChoices().filter((c) => c.kind === "who").map((c) => c.id));
        if (![...people].some((c) => who[adChoices().find((x) => x.id === c).field] && !(Array.isArray(who[adChoices().find((x) => x.id === c).field]) && !who[adChoices().find((x) => x.id === c).field].length)))
            return "";
        const own = all.map((p) => [p, adTurn(p, who, goal)]), no = own.filter(([, x]) => x[2].some(([c]) => people.has(c))).map(([p]) => p), hint = all.filter((p) => !no.includes(p) && adHints(p, who, goal).some((c) => people.has(c)));
        return `${no.length ? line(L.t("adp_ch_no", { name: list(no, why) })) : ""}${hint.length ? line(L.t("adp_ch_hint", { name: list(hint) })) : ""}${own.flatMap(([p, x]) => { const l = x[1].filter(([c]) => people.has(c)); return l.length ? [line(L.t("adp_se_part", { name: name(p), n: l.map((y) => this.part(L, y)).join("; ") }))] : []; }).join("")}`;
    }
    redraw(L) { const n = typeof document === "undefined" ? null : document.getElementById("adoCh_people"); if (n)
        n.innerHTML = this.note(L); }
    html(L) {
        const { t, esc } = L, p = this.h.get(), out = this.h.platforms().filter((x) => x !== "lynkomni"), can = Object.fromEntries(Object.entries(adOffered(out, this.h.goal(), this.h.lands())).filter(([c]) => !this.h.closed?.() || !["age", "gender", "similar", "left_out", "alone", "fans"].includes(c))), num = (n) => new Intl.NumberFormat(L.locale, { useGrouping: false }).format(n);
        const chip = (act, on, text) => `<button type="button" class="${L.btn.secondary}" aria-pressed="${on}" data-act="adp:${act}">${esc(text)}</button>`, chips = (k, ids, on) => `<div class="sv-chips" role="group" aria-label="${esc(t(AWP_WORD[k]))}">${ids.map((x) => chip(`o_se_tick:${k}~${x}`, on.includes(x), t(AWP_SUBJECT[x]))).join("")}</div>`;
        const area = (id, k, v, hint, label, dir = "") => `<label class="sv-field" for="${id}"><span>${esc(label)}</span><textarea id="${id}" rows="2" data-in="adp:o_se_${k}" data-draft="adp:o_se_${k}"${dir} placeholder="${esc(hint)}">${esc(v)}</textarea></label>`, years = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
        const lists = (k, kind, on) => { const l = this.h.lists().filter((x) => x.kind === kind); return l.some((x) => x.ready) ? `<div class="sv-chips" role="group" aria-label="${esc(t(AWP_WORD[k]))}">${l.filter((x) => x.ready).map((x) => chip(`o_se_tick:${k}~${x.id}`, on.includes(x.id), `${x.name}: ${this.h.name(x.platform)}`)).join("")}</div>` : `<p class="sv-note">${esc(t("adp_se_no_list"))}</p>`; };
        const least = (k) => { const n = awpLines(p[k] ?? "").length, few = n ? out.filter((x) => { const e = adChoiceEntry(x, k); return e?.good !== undefined && n < e.good; }) : []; return few.map((x) => `<p class="sv-note">${esc(t("adp_se_good", { name: this.h.name(x), n: num(adChoiceEntry(x, k).good) }))}</p>`).join(""); };
        const on = p.events ?? [], evs = () => { const all = [...(this.h.events?.() ?? [])]; return [...all, ...on.filter((e) => !all.some((x) => x.id === e.id))].sort((a, b) => a.start - b.start); }, wide = out.filter((x) => adChoiceEntry(x, "events")?.opens !== undefined);
        const body = {
            said: () => `${area("adoSeSaid", "said", p.said ?? "", t("adp_su_books"), t("adp_se_lines"))}${least("said")}`, words_out: () => area("adoSeOut", "words_out", p.words_out ?? "", t("adp_su_games"), t("adp_se_lines")), fans: () => area("adoSeFans", "fans", p.fans ?? "", "@kofare", t("adp_se_lines"), ' dir="ltr"'),
            events: () => { const l = evs(); return l.length ? `${this.h.sample?.() ? `<p class="sv-note sv-sample">${esc(t("adp_sample"))}</p>` : ""}<div class="ad-evs">${l.map((e, i) => { const [a, b] = adOpenDays(wide[0] ?? "x", [e], -1e9, 1e9); return `<label class="ad-tick" for="adoEv_${i}"><input type="checkbox" id="adoEv_${i}" data-act="adp:o_se_event:${esc(e.id)}"${on.some((x) => x.id === e.id) ? " checked" : ""}><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(e.name)}</span><span class="sv-sub">${esc(`${L.day(e.start)} – ${L.day(e.end)}`)}</span><span class="sv-sub">${esc(t("adp_ev_open", { a: L.day(a), b: L.day(b) }))}</span></span></label>`; }).join("")}</div>${on.length ? `<p class="sv-note">${esc(t("adp_ev_in", { name: new Intl.ListFormat(L.locale, { style: "long", type: "conjunction" }).format(wide.map(this.h.name)) }))}</p>` : ""}` : `<p class="sv-note">${esc(t("adp_ev_none"))}</p>`; },
            interests: () => chips("interests", [...AD_PEOPLE.interests, ...AD_PEOPLE.habits], p.interests), jobs: () => chips("jobs", AD_PEOPLE.jobs, p.jobs), ready: () => chips("ready", AD_PEOPLE.interests, p.ready), words: () => `${area("adoSeWords", "words", p.words, t("adp_su_books"), t("adp_se_lines"))}${least("words")}`,
            knows: () => `${chips("knows", AD_PEOPLE.knows, p.knows)}<label class="sv-field ad-km" for="adoSeDays"><span>${esc(t("adp_se_days"))}</span><input class="text" id="adoSeDays" data-in="adp:o_se_days" inputmode="numeric" placeholder="30" value="${esc(p.days)}" autocomplete="off"></label>${p.knows.includes("website") && this.h.tagless?.().length ? `<p class="sv-note">${esc(t("adp_ws_need", { name: new Intl.ListFormat(L.locale, { style: "long", type: "conjunction" }).format(this.h.tagless().map(this.h.name)) }))}</p>` : ""}`,
            similar: () => lists("similar", "show", p.similar), left_out: () => lists("left_out", "leave", p.leave), devices: () => `${chips("devices", AD_PEOPLE.devices, p.devices)}${can["systems"] ? `<div class="sv-chips" role="group" aria-label="${esc(t("adp_se_devices"))}">${AD_PEOPLE.systems.map((x) => chip(`o_se_tick:systems~${x}`, p.systems.includes(x), AWP_SYSTEM[x])).join("")}</div>` : ""}`,
            channels: () => `${area("adoSeIn", "channels", p.channels, "@bakery.tv", t("adp_se_lines"), ' dir="ltr"')}${area("adoSeNever", "never", p.never, "@bakery.tv", t("adp_wh_leave"), ' dir="ltr"')}`, topics: () => area("adoSeTopics", "topics", p.topics, t("adp_su_music"), t("adp_se_lines")), hashtags: () => area("adoSeTags", "hashtags", p.hashtags ?? "", "#bread", t("adp_se_tags")),
            acts: () => `${chips("acts", AD_PEOPLE.acts, p.acts ?? [])}<p class="sv-note">${esc(t("adp_se_about"))}</p>${chips("about", AD_PEOPLE.interests, p.about ?? [])}<label class="sv-field ad-km" for="adoSeBack"><span>${esc(t("adp_se_days"))}</span><select id="adoSeBack" data-in="adp:o_se_back">${AD_PEOPLE.acts_days.map((n) => `<option value="${n}"${String(n) === p.back ? " selected" : ""}>${num(n)}</option>`).join("")}</select></label>`,
            venues: () => chips("venues", AD_PEOPLE.venues, p.venues ?? []),
            alone: () => `<p class="sv-note">${esc(t("adp_se_alone_h"))}</p>`
        };
        const some = adChoices().filter((c) => body[c.id] && (can[c.id] || this.has(c.id))).map((c) => c.id), shown = some.filter((k) => this.open.includes(k) || this.has(k)), more = some.filter((k) => !shown.includes(k));
        if (!out.length && !some.length)
            return "";
        const age = can["age"] || p.from !== "18" || p.to ? `<div class="ad-two"><label class="sv-field" for="adoSeFrom"><span>${esc(t("adp_se_from"))}</span><select id="adoSeFrom" data-in="adp:o_se_from">${years(AD_PEOPLE.age[0], AD_PEOPLE.age[1]).map((n) => `<option value="${n}"${String(n) === p.from ? " selected" : ""}>${num(n)}</option>`).join("")}</select></label><label class="sv-field" for="adoSeTo"><span>${esc(t("adp_se_to"))}</span><select id="adoSeTo" data-in="adp:o_se_to"><option value="">${esc(t("adp_se_no_end"))}</option>${years(AD_PEOPLE.age[0], AD_PEOPLE.age[1] - 1).map((n) => `<option value="${n}"${String(n) === p.to ? " selected" : ""}>${num(n)}</option>`).join("")}</select></label></div>` : "";
        return `<p class="sv-note">${esc(t("adp_se_only_out"))}</p>${age}${can["gender"] || p.gender ? `<div class="sv-chips" role="group" aria-label="${esc(t("adp_who"))}">${chip("o_se_gender:", !p.gender, t("adp_l_all"))}${AD_PEOPLE.genders.map((g) => chip(`o_se_gender:${g}`, p.gender === g, t(AWP_SUBJECT[g]))).join("")}</div>` : ""}
      ${shown.map((k) => `<div class="ad-who" role="group" aria-label="${esc(t(AWP_WORD[k]))}"><div class="ad-who-top"><strong>${esc(t(AWP_WORD[k]))}</strong><button type="button" class="${L.btn.secondary}" data-act="adp:o_se_off:${k}" aria-label="${esc(t("adp_take", { name: t(AWP_WORD[k]) }))}">${esc(t("adp_c_remove"))}</button></div>${body[k]()}</div>`).join("")}
      ${more.length ? `<label class="sv-field" for="adoSeMore"><span>${esc(t("adp_se_more"))}</span><select id="adoSeMore" data-in="adp:o_se_more"><option value="">${esc(t("adp_se_one"))}</option>${more.map((k) => [k, t(AWP_WORD[k])]).sort((a, b) => a[1].localeCompare(b[1], L.locale)).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join("")}</select></label>` : ""}<div id="adoCh_people" aria-live="polite">${this.note(L)}</div>`;
    }
    input(w, v) {
        const k = w.slice(5);
        if (k === "more") {
            if (v)
                this.open.push(v);
            if (v === "alone")
                this.h.set({ alone: true });
            return "redraw";
        }
        if (k === "from" || k === "to") {
            this.h.set({ [k]: v });
            return "redraw";
        }
        if (["words", "days", "channels", "never", "topics", "back", "hashtags", "said", "words_out", "fans"].includes(k))
            this.h.set({ [k]: v });
        return "typed";
    }
    act(w, v) {
        const p = this.h.get();
        if (w === "o_se_event") {
            const l = p.events ?? [], e = this.h.events?.().find((x) => x.id === v);
            this.h.set({ events: l.some((x) => x.id === v) ? l.filter((x) => x.id !== v) : e ? [...l, { ...e }] : l });
            if (!this.open.includes("events"))
                this.open.push("events");
        }
        else if (w === "o_se_gender")
            this.h.set({ gender: v });
        else if (w === "o_se_tick") {
            const [k, x] = v.split("~"), f = (k === "left_out" ? "leave" : k), on = p[f] ?? [];
            this.h.set({ [f]: on.includes(x) ? on.filter((y) => y !== x) : [...on, x] });
            const o = k === "systems" ? "devices" : k === "about" ? "acts" : k;
            if (!this.open.includes(o))
                this.open.push(o);
        }
        else if (w === "o_se_off") {
            this.open = this.open.filter((x) => x !== v);
            const e = adNobody();
            this.h.set(v === "left_out" ? { leave: [] } : v === "devices" ? { devices: [], systems: [] } : v === "channels" ? { channels: "", never: "" } : v === "acts" ? { acts: [], about: [], back: e.back } : v === "alone" ? { alone: false } : { [v]: e[v], ...(v === "knows" ? { days: e.days } : {}) });
        }
    }
    /** What is wrong, each beside its own box. */
    wrong(t) {
        const p = this.h.get(), bad = adPeopleWrong(adPeopleWho(p)), out = [], ch = [...awpLines(p.channels), ...awpLines(p.never)].find((x) => !adChannel(x));
        if (bad.includes("age"))
            out.push({ field: "adoSeTo", text: t("adp_se_e_age") });
        if (bad.includes("words"))
            out.push({ field: "adoSeWords", text: t("adp_se_e_words", { n: AD_PEOPLE.words, a: AD_PEOPLE.letters }) });
        if (bad.includes("topics"))
            out.push({ field: "adoSeTopics", text: t("adp_se_e_words", { n: AD_PEOPLE.topics, a: AD_PEOPLE.letters }) });
        if (bad.includes("hashtags"))
            out.push({ field: "adoSeTags", text: t("adp_se_e_words", { n: AD_PEOPLE.hashtags, a: AD_PEOPLE.letters }) });
        for (const [f, id] of [["said", "adoSeSaid"], ["words_out", "adoSeOut"]])
            if (bad.includes(f))
                out.push({ field: id, text: t("adp_se_e_words", { n: AD_PEOPLE[f], a: AD_PEOPLE.letters }) });
        if (bad.includes("fans")) {
            const x = awpLines(p.fans ?? "").find((y) => !adHandle(y));
            out.push({ field: "adoSeFans", text: x ? t("adp_se_e_handle", { name: x }) : t("adp_ex_e_handles", { n: AD_PEOPLE.fans }) });
        }
        if (bad.includes("knows"))
            out.push({ field: "adoSeDays", text: t("adp_se_e_days", { a: AD_PEOPLE.days[0], b: AD_PEOPLE.days[1] }) });
        if (bad.includes("channels"))
            out.push({ field: awpLines(p.channels).some((x) => x === ch) || !ch ? "adoSeIn" : "adoSeNever", text: t("adp_se_e_channel", { name: ch ?? "" }) });
        return out;
    }
}
