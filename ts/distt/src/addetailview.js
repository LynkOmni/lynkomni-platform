/** What a platform says about one ad, on the page (ADS piece 7; improvements 179 to 182): by age, gender, device and hour, how far a video was watched, how
 *  it judges the ad, and for how many days a sale counts there. Rules: ts/src/addetail.ts; cloud: services/ad_detail.py. Words adp_dt_ of web/advert. */
import { AD_REPORT, adCounted, adDaysOk, adJudged, adParts, adReportOf, adVideo } from "./addetail.js";
import { noticeHtml } from "./errorbox.js";
const ADV_PART = { age: "adp_se_age", gender: "adp_dt_gender", device: "adp_se_devices", hour: "adp_dt_hour", video: "adp_video" };
const ADV_KEY = { women: "adp_se_women", men: "adp_se_men", unknown: "adp_dt_unknown", phone: "adp_su_phone", tablet: "adp_su_tablet", computer: "adp_su_computer", tv: "adp_su_tv" };
const ADV_VIDEO = ["adp_dt_v0", "adp_dt_v1", "adp_dt_v2", "adp_dt_v3", "adp_dt_v4"], ADV_LEVEL = ["", "adp_dt_l1", "adp_dt_l2", "adp_dt_l3"];
const ADV_JUDGE = { fit: ["adp_dt_fit", "adp_dt_fit_x"], pull: ["adp_dt_pull", "adp_dt_pull_x"], page: ["adp_dt_page", "adp_dt_page_x"] };
export class AdDetailPage {
    h;
    key = "";
    part = "age";
    click = "";
    view = "";
    bad = false;
    kept = false;
    constructor(h) {
        this.h = h;
    }
    /** The days a sale counts for at a platform now. */
    days(r, k) { const e = adReportOf(this.h.of(k)), p = r.counts[k]; return p?.length ? [p[p.length - 1][1], p[p.length - 1][2]] : e ? [e.start[0], e.start[1]] : null; }
    at(r) { const all = this.keys(r); return all.includes(this.key) ? this.key : all[0] ?? ""; }
    keys(r) { return r.keys.filter((k) => adReportOf(this.h.of(k))); }
    put(r, k, click, view) {
        const was = this.days(r, k);
        if (!was || (was[0] === click && was[1] === view))
            return;
        const p = (r.counts[k] ??= [[this.h.today(), ...was]]);
        p.push([this.h.today(), click, view]);
        this.h.log("addetail.counts", { campaign: r.id, platform: k, click, view });
    }
    act(r, a, v) {
        if (a === "o_dt_at") {
            this.key = v;
            this.click = this.view = "";
            this.bad = this.kept = false;
            return true;
        }
        if (a === "o_dt_part") {
            this.part = v;
            this.kept = false;
            return true;
        }
        if (!this.h.may() || !this.h.online() || !r.live)
            return a === "o_dt_save" || a === "o_dt_alike";
        this.kept = false;
        if (a === "o_dt_save") {
            const k = this.at(r), [c, w] = this.typed(r, k);
            this.bad = !adDaysOk(this.h.of(k), c, w);
            if (!this.bad) {
                this.put(r, k, c, w);
                this.click = this.view = "";
                this.kept = true;
            }
            return true;
        }
        if (a === "o_dt_alike") {
            for (const k of this.keys(r))
                if (adDaysOk(this.h.of(k), ...AD_REPORT.alike))
                    this.put(r, k, ...AD_REPORT.alike);
            this.click = this.view = "";
            this.bad = false;
            this.kept = true;
            return true;
        }
        return false;
    }
    input(w, v) { if (w === "o_dt_click")
        this.click = v;
    else if (w === "o_dt_view")
        this.view = v;
    else
        return false; return true; }
    typed(r, k) { const d = this.days(r, k), n = (x, y) => (x === "" ? y : /^\d{1,3}$/.test(x.trim()) ? Number(x) : NaN); return [n(this.click, d[0]), n(this.view, d[1])]; }
    /** For the result page: how long each platform still counted a sale in this time. */
    countedHtml(L, runs, a, b) {
        const out = new Map();
        for (const r of runs)
            for (const k of this.keys(r)) {
                const p = this.h.of(k), l = out.get(p) ?? [];
                for (const w of adCounted(r.counts[k] ?? [[a, ...this.days(r, k)]], a, b))
                    if (!l.some((x) => x[0] === w[0] && x[1] === w[1]))
                        l.push(w);
                out.set(p, l);
            }
        return out.size ? `<h3>${L.esc(L.t("adp_dt_counts"))}</h3><ul class="sv-rows">${[...out].map(([p, l]) => `<li><span class="sv-main"><span class="sv-nm" data-names="off">${L.esc(this.h.name(p))}</span>${l.map((w) => `<span class="sv-sub">${L.esc(this.line(L, w))}</span>`).join("")}</span></li>`).join("")}</ul>` : "";
    }
    line(L, [c, v]) { const n = (x) => new Intl.NumberFormat(L.locale).format(x); return `${L.t("adp_dt_click")}: ${n(c)} · ${L.t("adp_dt_view")}: ${n(v)}`; }
    partHtml(L, kind, r, k, a) {
        const { t, esc } = L, num = (n) => new Intl.NumberFormat(L.locale).format(n), p = adParts(kind, a[kind], r.spent(k), r.results(k)), head = [t(ADV_PART[kind]), t("adp_spent"), t("adp_o_results"), t("adp_r_each")];
        const name = (x) => (kind === "hour" ? new Intl.DateTimeFormat(L.locale, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date(Number(x) * 3_600_000)) : ADV_KEY[x] ? t(ADV_KEY[x]) : x);
        const row = (n, spent, got, each, dear) => `<tr><th scope="row">${esc(n)}${dear ? ` <span class="sv-sub">${esc(t("adp_dt_dear"))}</span>` : ""}</th>${[L.money(spent), got === "few" ? `${num(1)}–${num(4)}` : got === null ? "–" : num(got), each === null ? "–" : L.money(each)].map((c, i) => `<td class="of-num" data-h="${esc(head[i + 1])}">${esc(c)}</td>`).join("")}</tr>`;
        return `<div class="ad-table ad-cards" tabindex="0" role="region" aria-label="${esc(head[0])}"><table class="of-table"><thead><tr>${head.map((x, i) => `<th scope="col"${i ? ' class="of-num"' : ""}>${esc(x)}</th>`).join("")}</tr></thead><tbody>${p.rows.map((x) => row(name(x[0]), x[1], x[2], x[3], x[4])).join("")}${p.rest[0] || p.rest[1] ? row(t("adp_dt_rest"), p.rest[0], p.rest[1], null, false) : ""}</tbody></table></div>`;
    }
    html(L, r) {
        const all = this.keys(r), k = this.at(r);
        if (!k)
            return "";
        const { t, esc } = L, e = adReportOf(this.h.of(k)), a = r.said[k] ?? {}, num = (n) => new Intl.NumberFormat(L.locale).format(n), pct = (x) => new Intl.NumberFormat(L.locale, { style: "percent", maximumFractionDigits: 0 }).format(x / 10_000);
        const video = e.video ? adVideo(a.video) : null, parts = [...e.kinds.filter((x) => a[x] && Object.keys(a[x]).length), ...(video ? ["video"] : [])], at = parts.includes(this.part) ? this.part : parts[0], judged = adJudged(this.h.of(k), a.judged, a.seen ?? null), may = this.h.may() && r.live, d = this.days(r, k);
        const chip = (act, on, word, off = false) => `<button type="button" class="${L.btn.secondary}" aria-pressed="${on}" data-act="adp:${act}"${off ? ' data-names="off"' : ""}>${esc(word)}</button>`;
        const pick = (id, word, act, list, v, now) => (e.any ? `<label class="sv-field" for="${id}"><span>${esc(t(word))}</span><input class="text" id="${id}" data-in="adp:${act}" inputmode="numeric" placeholder="${num(now)}" value="${esc(v === "" ? String(now) : v)}" autocomplete="off"></label>` : `<label class="sv-field" for="${id}"><span>${esc(t(word))}</span><select id="${id}" data-in="adp:${act}">${list.map((n) => `<option value="${n}"${n === Number(v === "" ? now : v) ? " selected" : ""}>${num(n)}</option>`).join("")}</select></label>`);
        return `<h3 id="adDt">${esc(t("adp_dt_title"))}</h3>${all.length > 1 ? `<div class="sv-chips" role="group" aria-label="${esc(t("adp_where"))}">${all.map((x) => chip(`o_dt_at:${x}`, x === k, this.h.name(this.h.of(x)), true)).join("")}</div>` : ""}
      ${parts.length ? `<div class="sv-chips" role="group" aria-label="${esc(t("adp_dt_title"))}">${parts.map((x) => chip(`o_dt_part:${x}`, x === at, t(ADV_PART[x]))).join("")}</div>${at === "video" ? `<ul class="sv-rows">${video.of.map((x, i) => `<li><span class="sv-main"><span class="sv-nm">${esc(t(ADV_VIDEO[i]))}</span>${video.left === i ? `<span class="sv-sub">${esc(t("adp_dt_left"))}</span>` : ""}</span><strong>${esc(pct(x))}</strong></li>`).join("")}</ul>` : this.partHtml(L, at, r, k, a)}` : `<p class="sv-note">${esc(t("adp_dt_none"))}</p>`}
      ${judged ? `<h3>${esc(t("adp_dt_judged"))}</h3>${judged === "few" ? `<p class="sv-note">${esc(t("adp_dt_few", { n: num(e.judge.least) }))}</p>` : `<ul class="sv-rows">${judged.map(([x, n]) => `<li><span class="sv-main"><span class="sv-nm">${esc(t(ADV_JUDGE[x][0]))}</span>${n === 1 ? `<span class="sv-sub">${esc(t(ADV_JUDGE[x][1]))}</span>` : ""}</span><span>${esc(t(ADV_LEVEL[n]))}</span></li>`).join("")}</ul>`}` : ""}
      <h3>${esc(t("adp_dt_counts"))}</h3><p class="sv-note">${esc(this.line(L, d))}</p>${this.kept ? noticeHtml(t, { level: "success", text: t("adp_ok_kept") }) : ""}${may ? `${this.bad ? noticeHtml(t, { level: "error", field: "adDtClick", text: t("adp_dt_e", { a: `${num(e.click[0])}–${num(e.click[1])}`, b: `${num(e.view[0])}–${num(e.view[1])}` }), how: t("adp_edit") }) : ""}<div class="ad-two">${pick("adDtClick", "adp_dt_click", "o_dt_click", e.click, this.click, d[0])}${pick("adDtView", "adp_dt_view", "o_dt_view", e.view, this.view, d[1])}</div>
      <p class="sv-note">${esc(t("adp_dt_counts_h"))}</p>${this.h.online() ? `<p class="sv-btns">${`<button type="button" class="${L.btn.secondary}" data-act="adp:o_dt_save">${esc(t("adp_save"))}</button>`}${all.length > 1 ? `<button type="button" class="${L.btn.secondary}" data-act="adp:o_dt_alike">${esc(t("adp_dt_alike"))}</button>` : ""}</p>` : `<p class="sv-note">${esc(t("adp_dt_online"))}</p>`}` : ""}`;
    }
}
