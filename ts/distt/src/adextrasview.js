import { adHandle } from "./adchoices.js";
import { adFactAnswer } from "./adfacts.js";
import { AD_EVENT_NAME, adExtra, adExtras, adExtraWrong, adExtrasOffered, adExtrasStand } from "./adextras.js";
export const adExtrasNone = () => ({ on: [], goods: {}, event: { name: "", day: "", time: "09:00", remind: "15min" }, links: [["", ""], ["", ""]], offer: "", texts: {}, pick: {}, lines: {}, post: { own: true, code: "", last: "" }, places: [], ask: "" });
const AXV_WORD = { ig_tags: ["adp_ex_tags", "adp_ex_tags_h"], ig_reminder: ["adp_ex_rem", "adp_ex_rem_h"], yt_products: ["adp_ex_prod", "adp_ex_prod_h"], yt_links: ["adp_ex_links", "adp_ex_links_h"], yt_offer: ["adp_ex_offer", "adp_ex_offer_h"], ig_lineup: ["adp_ex_line", ""], tt_lineup: ["adp_ex_line", ""], tt_post: ["adp_ex_post", "adp_ex_post_h"], tt_words: ["adp_ex_sw", "adp_ex_sw_h"], tt_words_no: ["adp_ex_sw_no", ""], tt_vote: ["adp_ex_vote", ""], tt_count: ["adp_ex_count", ""], tt_code: ["adp_ex_gift", ""], sc_note: ["adp_ex_note", ""], sc_talk: ["adp_ex_talk", "adp_ex_talk_h"], sc_try: ["adp_ex_try", ""], sc_places: ["adp_ex_shops", ""], x_post: ["adp_ex_xpost", ""], x_amp: ["adp_ex_amp", ""], x_amp_no: ["adp_ex_amp_no", ""], x_with: ["adp_ex_with", ""] };
const AXV_FIELD = { ask: "adp_ex_ask", one: "adp_ex_one", two: "adp_ex_two", head: "adp_ex_head", gift: "adp_ex_head", code: "adp_ex_gcode", msg: "adp_le_text", reply: "adp_ex_reply" };
const axvLines = (s) => s.split(/\r\n|\r|\n/).map((x) => x.trim()).filter(Boolean);
const AXV_BAD = { few: "adp_ex_e_count", many: "adp_ex_e_count", gone: "adp_ex_e_gone", name: "adp_ex_e_name", when: "adp_ex_e_when", after: "adp_ex_e_after", remind: "adp_ex_e_when", words: "adp_ex_e_words", site: "adp_ex_e_site", with: "adp_ex_e_with", offer: "adp_ex_none", same: "adp_ex_e_same", lines: "adp_se_e_words", code: "adp_ex_e_code", ends: "adp_ex_e_ends", facts: "adp_ex_e_words2", price: "adp_ex_e_price", place: "adp_ex_e_count" };
export class AdExtrasPage {
    h;
    f = adExtrasNone();
    constructor(h) {
        this.h = h;
    }
    offered() { return adExtrasOffered(this.h.formats(), this.h.goal()); }
    /** A post that is there already goes with this ad. */
    post() { return this.f.on.some((id) => adExtra(id).kind === "post"); }
    posted() { const p = this.f.post, d = /^\d{4}-\d{2}-\d{2}$/.test(p.last) ? Date.parse(`${p.last}T00:00:00Z`) : NaN; return p.own ? { own: true } : { code: p.code.trim(), last: Number.isNaN(d) ? null : d / 86_400_000 }; }
    minutes() { const e = this.f.event, d = /^\d{4}-\d{2}-\d{2}$/.test(e.day) && /^\d{2}:\d{2}$/.test(e.time) ? Date.parse(`${e.day}T${e.time}:00`) : NaN; return Number.isNaN(d) ? null : d / 60_000; }
    stock() { return Object.fromEntries(this.h.goods().map((g) => [g.id, g.left === null || g.left > 0])); }
    picked(id) { const v = this.f.pick[id]; return v === undefined ? [...adExtra(id).options] : v.split(",").filter(Boolean); }
    value(id) { const k = adExtra(id).kind; return k === "products" ? this.f.goods[id] ?? [] : k === "event" ? { name: this.f.event.name, at: this.minutes(), remind: this.f.event.remind } : k === "links" ? this.f.links.filter(([a, b]) => a.trim() || b.trim()).map(([a, b]) => [a.trim(), b.trim()]) : k === "texts" ? { ...Object.fromEntries(adExtra(id).fields.map(([f]) => [f, (this.f.texts[`${id}_${f}`] ?? "").trim()])), ...(adExtra(id).offer ? { offer: this.f.offer } : {}) } : k === "pick" ? (adExtra(id).most > 1 ? this.picked(id) : [this.f.pick[id] ?? adExtra(id).options[0]]) : k === "lines" ? axvLines(this.f.lines[id] ?? "").map((x) => (adExtra(id).handle ? adHandle(x) || x : x)) : k === "facts" ? axvLines(this.f.lines[id] ?? "").map((x) => this.priced(x)) : k === "places" ? this.f.places : k === "post" ? this.posted() : this.f.offer; }
    /** "[Rice 1 kg]" as typed becomes the product whose price is read from the shop; a name nobody sells stays wrong. */
    priced(s) { return s.replace(/\[([^\]]{1,80})\]/g, (_, n) => `{price:${this.h.goods().find((g) => g.name.trim().toLowerCase() === n.trim().toLowerCase())?.id ?? "-"}}`); }
    /** What the ad would say to a question, from its own lines only. */
    says(L, id) { const s = this.stock(); return adFactAnswer(this.value(id), this.f.ask, (p) => (s[p] ? this.h.goods().find((g) => g.id === p).price : null)) ?? L.t("adp_ex_unknown"); }
    /** What goes with the ad: only what is switched on and has a place in it. */
    ask() { const all = this.offered(); return Object.fromEntries(this.f.on.filter((id) => all.includes(id)).map((id) => [id, this.value(id)])); }
    at() { return { goods: this.stock(), offers: this.h.offers(), first: this.h.first(), last: this.h.last(), places: Object.fromEntries((this.h.places?.() ?? []).map((p) => [p.id, p.cc])), now: Math.floor(Date.now() / 60_000), link: this.f.links.find(([, b]) => b.trim())?.[1] ?? "" }; }
    wrong(L) {
        const all = this.ask(), at = this.at(), num = (n) => new Intl.NumberFormat(L.locale).format(n);
        return Object.entries(all).flatMap(([id, v]) => [...new Set(adExtraWrong(id, v, at, Object.keys(all)).map((w) => (w.startsWith("text_") ? w : AXV_BAD[w])))].map((k) => { const x = adExtra(id); if (x.handle && (k === "adp_ex_e_count" || k === "adp_se_e_words"))
            return { field: `adEx_${id}`, text: L.t("adp_ex_e_handles", { n: num(x.most) }) }; if (k.startsWith("text_")) {
            const f = k.slice(5);
            return { field: `adExT_${id}_${f}`, text: L.t("adp_ex_e_text", { name: L.t(AXV_FIELD[f]), n: num(x.fields.find(([y]) => y === f)[1]) }) };
        } if (k === "adp_ex_e_words2")
            return { field: `adEx_${id}`, text: L.t("adp_se_e_words", { n: num(x.most), a: num(x.letters) }) }; if (k === "adp_se_e_words")
            return { field: `adEx_${id}`, text: L.t(k, { n: num(x.most), a: num(x.letters) }) }; return { field: `adEx_${id}`, text: `${L.t(AXV_WORD[id][0])}: ${L.t(k, k === "adp_ex_e_count" ? { a: num(x.least), b: num(x.most) } : { n: num(k === "adp_ex_e_words" ? x.letters : AD_EVENT_NAME) })}` }; }));
    }
    act(w, v) {
        if (w === "o_ex_on") {
            this.f.on = this.f.on.includes(v) ? this.f.on.filter((x) => x !== v) : [...this.f.on, v];
            const x = adExtra(v);
            if (this.f.on.includes(v) && x.kind === "products" && !this.f.goods[v]?.length) {
                const s = this.stock();
                this.f.goods[v] = this.h.goods().filter((g) => s[g.id]).slice(0, x.least === 1 ? 1 : x.least).map((g) => g.id);
            }
            if (x.kind === "offer" || x.offer)
                if (!this.f.offer)
                    this.f.offer = this.running()[0]?.[0] ?? "";
            return true;
        }
        if (w === "o_ex_good") {
            const [id, g] = v.split("~"), l = this.f.goods[id] ?? [];
            this.f.goods[id] = l.includes(g) ? l.filter((x) => x !== g) : [...l, g];
            return true;
        }
        if (w === "o_ex_place") {
            this.f.places = this.f.places.includes(v) ? this.f.places.filter((x) => x !== v) : [...this.f.places, v];
            return true;
        }
        if (w === "o_ex_price") {
            const [id, g] = v.split("~"), n = this.h.goods().find((x) => x.id === g)?.name;
            if (n)
                this.f.lines[id] = `${(this.f.lines[id] ?? "").replace(/\s*$/, "")} [${n}]`.trim();
            return true;
        }
        if (w === "o_ex_ask")
            return true;
        if (w === "o_ex_pick") {
            const [id, o] = v.split("~"), l = this.picked(id);
            this.f.pick[id] = (l.includes(o) ? l.filter((x) => x !== o) : [...l, o]).join(",");
            return true;
        }
        if (w === "o_ex_own") {
            this.f.post.own = v === "1";
            return true;
        }
        if (w === "o_ex_more") {
            if (this.f.links.length < adExtra("yt_links").most)
                this.f.links.push(["", ""]);
            return true;
        }
        if (w === "o_ex_less") {
            this.f.links.splice(Number(v), 1);
            return true;
        }
        return false;
    }
    input(w, v) {
        const e = this.f.event;
        if (w === "o_ex_name")
            e.name = v;
        else if (w === "o_ex_day")
            e.day = v;
        else if (w === "o_ex_time")
            e.time = v;
        else if (w === "o_ex_remind")
            e.remind = v;
        else if (w === "o_ex_offer")
            this.f.offer = v;
        else if (w === "o_ex_q")
            this.f.ask = v;
        else if (w === "o_ex_pcode")
            this.f.post.code = v;
        else if (w === "o_ex_plast")
            this.f.post.last = v;
        else if (/^o_ex_[tpl]_/.test(w)) {
            const k = w.slice(7), id = adExtras().find((x) => k === x.id || k.startsWith(`${x.id}_`));
            if (!id)
                return false;
            if (w[5] === "t")
                this.f.texts[k] = v.replaceAll(id.no ?? "\0", "");
            else
                (w[5] === "p" ? this.f.pick : this.f.lines)[k] = v;
        }
        else {
            const m = /^o_ex_(w|u)(\d)$/.exec(w);
            if (!m || !this.f.links[Number(m[2])])
                return false;
            this.f.links[Number(m[2])][m[1] === "w" ? 0 : 1] = v;
        }
        return true;
    }
    running() { return Object.entries(this.h.offers()).filter(([, o]) => o.last >= this.h.first() && o.first <= this.h.last()); }
    fields(L, id) {
        const { t, esc } = L, x = adExtra(id), num = (n) => new Intl.NumberFormat(L.locale).format(n), box = (i, act, label, v, hint, type = "text", ltr = false) => `<label class="sv-field" for="${i}"><span>${esc(label)}</span><input class="text" id="${i}" type="${type}" data-in="adp:${act}" placeholder="${esc(hint)}" value="${esc(v)}" autocomplete="off"${ltr ? ' dir="ltr"' : ""}></label>`;
        if (x.kind === "products") {
            const s = this.stock(), on = this.f.goods[id] ?? [];
            return `<fieldset class="ad-pickgoods"><legend>${esc(t("adp_ex_pick", { a: num(x.least), b: num(x.most) }))}</legend>${this.h.goods().map((g) => { const i = `adEx_${id}_${g.id}`, off = !s[g.id]; return `<label class="ad-tick" for="${esc(i)}"><input type="checkbox" id="${esc(i)}" data-act="adp:o_ex_good:${esc(`${id}~${g.id}`)}"${on.includes(g.id) ? " checked" : ""}${off && !on.includes(g.id) ? ` disabled data-why="${esc(t("adp_sold_out"))}"` : ""}><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(g.name)}</span><span class="sv-sub">${esc(g.price)}${off ? ` · ${esc(t("adp_sold_out"))}` : ""}</span></span></label>`; }).join("")}</fieldset>`;
        }
        if (x.kind === "event") {
            const e = this.f.event;
            return `${box("adExName", "o_ex_name", t("adp_ex_name"), e.name, t("adp_ex_name_x"))}<div class="ad-two">${box("adExDay", "o_ex_day", t("adp_ex_day"), e.day, "", "date")}${box("adExTime", "o_ex_time", t("adp_ex_time"), e.time, "", "time")}</div><label class="sv-field" for="adExRemind"><span>${esc(t("adp_ex_remind"))}</span><select id="adExRemind" data-in="adp:o_ex_remind">${x.remind.map((r) => `<option value="${r}"${r === e.remind ? " selected" : ""}>${esc(r === "15min" ? t("adp_ex_before", { n: num(15) }) : t("adp_ex_later", { n: num(parseInt(r, 10)) }))}</option>`).join("")}</select></label>`;
        }
        if (x.kind === "links")
            return `${this.f.links.map(([a, b], n) => `<div class="ad-two">${box(`adExW${n}`, `o_ex_w${n}`, t("adp_ex_words"), a, t("adp_ex_words_x"))}${box(`adExU${n}`, `o_ex_u${n}`, t("adp_ex_page"), b, "https://bakery.example/bread", "url")}</div>${this.f.links.length > x.least ? `<p class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:o_ex_less:${n}">${esc(t("adp_c_remove"))}</button></p>` : ""}`).join("")}${this.f.links.length < x.most ? `<p class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:o_ex_more">${esc(t("adp_ex_more"))}</button></p>` : ""}`;
        if (x.own_only)
            return "";
        if (x.kind === "pick" && x.most > 1) {
            const l = this.picked(id);
            return `<div class="sv-chips" role="group" aria-label="${esc(t(AXV_WORD[id][0]))}">${x.options.map((o) => [o, t(`adp_su_${o}`)]).sort((a, b) => a[1].localeCompare(b[1], L.locale)).map(([o, n]) => `<button type="button" class="${L.btn.secondary}" aria-pressed="${l.includes(o)}" data-act="adp:o_ex_pick:${id}~${o}">${esc(n)}</button>`).join("")}</div>`;
        }
        if (x.handle)
            return `<label class="sv-field" for="adExL_${id}"><span>${esc(t("adp_se_lines"))}</span><textarea id="adExL_${id}" rows="${x.most === 1 ? 1 : 2}" dir="ltr" data-in="adp:o_ex_l_${id}" data-draft="adp:o_ex_l_${id}" placeholder="@kofare">${esc(this.f.lines[id] ?? "")}</textarea></label>`;
        if (x.kind === "post") {
            const p = this.f.post, chip = (v, on, word) => `<button type="button" class="${L.btn.secondary}" aria-pressed="${on}" data-act="adp:o_ex_own:${v}">${esc(t(word))}</button>`;
            return `<div class="sv-chips" role="group" aria-label="${esc(t("adp_ex_post"))}">${chip("1", p.own, "adp_ex_own")}${chip("0", !p.own, "adp_ex_theirs")}</div>${p.own ? "" : `<div class="ad-two">${box("adExPcode", "o_ex_pcode", t("adp_ex_code"), p.code, "#kq8Zp2LmV0aTt9sYw3Rb==", "text", true)}${box("adExPlast", "o_ex_plast", t("adp_ex_until"), p.last, "", "date")}</div>`}`;
        }
        if (x.kind === "places") {
            const all = (this.h.places?.() ?? []).filter((p) => x.lands.includes(p.cc));
            return all.length ? `<fieldset class="ad-pickgoods"><legend>${esc(t("adp_ex_pick", { a: num(x.least), b: num(Math.min(x.most, all.length)) }))}</legend>${all.map((p) => `<label class="ad-tick" for="adExS_${esc(p.id)}"><input type="checkbox" id="adExS_${esc(p.id)}" data-act="adp:o_ex_place:${esc(p.id)}"${this.f.places.includes(p.id) ? " checked" : ""}><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(p.name)}</span></span></label>`).join("")}</fieldset>` : `<p class="sv-note">${esc(t("adp_ex_no_shop"))}</p>`;
        }
        if (x.kind === "facts")
            return `<label class="sv-field" for="adExL_${id}"><span>${esc(t("adp_ex_facts"))}</span><textarea id="adExL_${id}" rows="4" data-in="adp:o_ex_l_${id}" data-draft="adp:o_ex_l_${id}" placeholder="${esc(t("adp_x_bread"))}">${esc(this.f.lines[id] ?? "")}</textarea></label><p class="sv-note">${esc(t("adp_ex_price_h"))}</p><div class="sv-chips" role="group" aria-label="${esc(t("adp_ex_price_h"))}">${this.h.goods().slice(0, 6).map((g) => `<button type="button" class="${L.btn.secondary}" data-act="adp:o_ex_price:${esc(`${id}~${g.id}`)}"><span dir="auto" data-names="off">${esc(g.name)}</span></button>`).join("")}</div>
      ${box("adExAsk", "o_ex_q", t("adp_ex_tryit"), this.f.ask, t("adp_ex_ask_x"))}<p class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:o_ex_ask">${esc(t("adp_ex_answer"))}</button></p>${this.f.ask.trim() ? `<p role="status"><strong>${esc(t("adp_ai"))}</strong> <span dir="auto" data-names="off">${esc(this.says(L, id))}</span></p>` : ""}`;
        if (x.kind === "pick")
            return `<label class="sv-field" for="adExP_${id}"><span>${esc(t("adp_se_one"))}</span><select id="adExP_${id}" data-in="adp:o_ex_p_${id}">${x.options.map((o) => [o, t(`adp_su_${o}`)]).sort((a, b) => a[1].localeCompare(b[1], L.locale)).map(([o, n]) => `<option value="${o}"${o === (this.f.pick[id] ?? x.options[0]) ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>`;
        if (x.kind === "lines")
            return `<label class="sv-field" for="adExL_${id}"><span>${esc(t("adp_se_lines"))}</span><textarea id="adExL_${id}" rows="3" data-in="adp:o_ex_l_${id}" data-draft="adp:o_ex_l_${id}" placeholder="${esc(t("adp_x_bread"))}">${esc(this.f.lines[id] ?? "")}</textarea></label>`;
        const run = this.running(), texts = x.kind === "texts" ? x.fields.map(([f]) => box(`adExT_${id}_${f}`, `o_ex_t_${id}_${f}`, t(AXV_FIELD[f]), this.f.texts[`${id}_${f}`] ?? "", f === "code" ? "BREAD20" : t("adp_ex_name_x"), "text", f === "code")).join("") : "";
        if (x.kind === "texts" && !x.offer)
            return texts;
        return texts + (run.length ? `<label class="sv-field" for="adExOffer"><span>${esc(t("adp_ex_which"))}</span><select id="adExOffer" data-in="adp:o_ex_offer">${run.map(([k, o]) => `<option value="${esc(k)}"${k === this.f.offer ? " selected" : ""}>${esc(`${o.name} · ${L.day(o.last)}`)}</option>`).join("")}</select></label>` : `<p class="sv-note">${esc(t("adp_ex_none"))}</p>`);
    }
    html(L) {
        const all = this.offered(), { t, esc } = L;
        if (!all.length)
            return "";
        return `<h3>${esc(t("adp_ex_title"))}</h3>${all.map((id) => { const x = adExtra(id), on = this.f.on.includes(id); return `<div class="ad-extra"><label class="ad-tick" for="adEx_${id}"><input type="checkbox" id="adEx_${id}" data-act="adp:o_ex_on:${id}"${on ? " checked" : ""}><span class="sv-main"><span class="sv-nm">${esc(t(AXV_WORD[id][0]))}</span><span class="sv-sub">${esc(this.h.name(x.platform))}${AXV_WORD[id][1] ? ` · ${esc(t(AXV_WORD[id][1]))}` : ""}</span></span></label>${on ? this.fields(L, id) : ""}</div>`; }).join("")}`;
    }
    /** For a running ad: what goes with it now, and what left because it is sold out or over. */
    runHtml(L, all, day) {
        if (!all || !Object.keys(all).length)
            return "";
        const now = adExtrasStand(all, this.stock(), this.h.offers(), day);
        return `<h3>${L.esc(L.t("adp_ex_title"))}</h3><ul class="sv-rows">${Object.keys(all).map((id) => `<li><span class="sv-main"><span class="sv-nm">${L.esc(L.t(AXV_WORD[id][0]))}</span><span class="sv-sub">${L.esc(this.h.name(adExtra(id).platform))}${Object.hasOwn(now, id) ? "" : ` · ${L.esc(L.t("adp_ex_gone"))}`}</span></span></li>`).join("")}</ul>`;
    }
}
