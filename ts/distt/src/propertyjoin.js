/** LynkProperty's joined parts on its pages (build section 9B), drawn for ts/src/propertyview.ts from ts/src/propertylinks.ts: rent
 *  sent to LynkInv, signing through LynkFiles, a check code, the place on the map, adverts and cover for unpaid rent. In the labelled
 *  sample every other service is a sample too, so a business's own records are never touched. */
import { LiveInvoices } from "./invlive.js";
import { LivePropertyLinks, LkSandboxInsurer, LkSandboxSites, lkInvoicerFor } from "./propertylinks.js";
import { PROPERTY } from "./property.generated.js";
import { letAdd, letMonths } from "./propertylive.js";
import { PlaceBook } from "./placebook.js";
import { PlaceMap } from "./placemap.js";
import { pqEsc } from "./propertyview.js";
import { LiveSign } from "./signlive.js";
const PJ_CODE = { running: "prp_code_real", not_yet: "prp_code_over", over: "prp_code_over", not_real: "prp_code_none" };
const PJ_SITE = { asked: "pt_ls_offered", live: "fb_state_live", refused: "sc_f_refused", down: "ct_st_terminated" };
const PJ_COVER = { asked: "pt_ls_offered", taken: "pt_ls_offered", refused: "sc_f_refused", ended: "ct_st_terminated" };
export class PropertyJoin {
    v;
    L;
    S;
    I = null;
    code = "";
    costs = [];
    seen = null;
    constructor(v) {
        this.v = v;
        this.S = new LiveSign(() => v.H.today());
        this.L = this.fresh();
    }
    t(k, x) { return this.v.t(k, x); }
    fresh() {
        const v = this.v, smp = v.sampleOn;
        this.S = new LiveSign(() => v.H.today());
        this.I = smp ? new LiveInvoices(v.H.staff.map((s) => ({ id: s.id, name: s.name, role: s.role === "accountant" ? "accountant" : "owner" })), () => v.H.today()) : null;
        if (this.I)
            this.I.base = v.H.places[0]?.currency ?? v.c.currency();
        const own = smp ? lkInvoicerFor(this.I) : v.c.invoicer?.() ?? undefined;
        return new LivePropertyLinks(v.H, v.A, { ...(own ? { inv: own } : {}), sign: this.S, sites: new LkSandboxSites(), insurer: new LkSandboxInsurer(), sitesOn: () => smp, insurerOn: () => smp, now: () => v.now() });
    }
    reset() { this.code = ""; this.seen = null; this.costs = []; this.L = this.fresh(); }
    smp(act, word) { return this.v.btn(act, word); }
    invBox() { const v = this.v, n = Object.keys(this.L.sent).length; return v.section(this.t("c3_src_lynkinv"), `<p class="note">${pqEsc(this.t(this.v.sampleOn || v.c.invoicer ? "prp_sent_inv" : "cs_why_no_billing", { n }))}</p>${v.sampleOn || v.c.invoicer ? `<div class="acl-acts">${v.btn("jinv", "prp_send_inv")}</div>` : ""}`); }
    signBox(l) {
        const v = this.v, H = v.H;
        if (!l.ok)
            return "";
        if (H.signedAll(l))
            return `<h3>${pqEsc(this.t("sch_code_f"))}</h3><p class="note">${pqEsc(this.t("prp_code_rule"))}</p>${this.code && v.open === l.id ? `<p><strong>${pqEsc(this.t("sch_code_once", { code: this.code }))}</strong></p>` : ""}<div class="acl-acts">${v.btn(`jcode:${l.id}`, "prp_make_code")}</div>`;
        const q = this.S.req(this.L.signing[l.id] ?? ""), open = q && this.S.open(q) && q.hash === H.hash(l);
        return `<div class="acl-acts">${open ? `<p class="note">${pqEsc(this.t("sg_s_sent"))}</p>${v.sampleOn ? this.S.next(q).map((x) => `<button class="secondary" data-act="of:prp:jsign:${l.id}:${pqEsc(x)}">${pqEsc(this.t("sg_sign_as", { name: x }))}</button>`).join("") : ""}` : v.btn(`jask:${l.id}`, "prp_ask_sign")}</div>`;
    }
    codeBox() { const v = this.v, a = this.seen; return v.section(this.t("sch_code_f"), `${v.form(v.field("jcode", "sch_code_f", "K7QM-2XWP-9DRT"), v.btn("jlook", "bi_check"))}${a ? `<p role="status"><strong>${pqEsc(this.t(PJ_CODE[a.answer]))}</strong>${a.from ? ` <bdi>${pqEsc(`${a.from} – ${a.to ?? ""}`)}</bdi>` : ""}</p>` : ""}`); }
    /** Every place that has a spot, on LynkMap: those with something empty apart, and the square an ad shows of each. */
    chart = new PlaceMap((k, x) => this.t(k, x), "of:prp", "prpMap", () => this.places, () => this.onMap());
    places = new PlaceBook();
    onMap() {
        const H = this.v.H, d = H.today(), all = H.places.filter((p) => this.L.spots[p.id]);
        if (!all.length)
            return null;
        const free = (p) => H.roll(p, d).filter((x) => x.status === "empty").length;
        return { near: true, title: "prpm_title", rule: "prpm_rule", marks: all.map((p) => { const s = this.L.spots[p.id], n = free(p.id); return { key: p.id, at: [s.lat, s.lon], layer: n ? "empty" : "full", place: "", text: p.name, name: `${p.name}, ${this.t("prp_empty")}: ${n}` }; }),
            layers: [{ id: "full", name: this.t("prpm_full") }, { id: "empty", name: this.t("prpm_empty") }, { id: "ads", name: this.t("prpm_square") }], zones: all.map((p) => ({ zone: { shape: "polygon", points: LivePropertyLinks.square(this.L.spots[p.id]) }, layer: "ads" })),
            card: (id) => { const p = H.place(id); return p ? `<p><strong>${pqEsc(p.name)}</strong><br><span class="note">${pqEsc(`${this.t("prp_homes_units")}: ${H.roll(id, d).length} · ${this.t("prp_empty")}: ${free(id)}${this.L.hoods[id] ? ` · ${this.L.hoods[id]}` : ""}`)}</span></p>` : ""; } };
    }
    mapBox() { const v = this.v, s = this.L.spots[v.P.id]; return this.chart.html() + v.section(this.t("prp_on_map"), `<p class="note">${pqEsc(this.t("prp_advert_rule"))}</p>${s ? `<p><bdi>${pqEsc(`${(s.lat / 1e6).toFixed(5)}, ${(s.lon / 1e6).toFixed(5)}`)}</bdi></p>` : ""}${v.form(v.field("jspot", "prp_on_map", "48.85660, 2.35220", "text"), v.btn("jmap", "acl_save"))}${v.form(v.field("jhood", "prp_hood", this.L.hoods[v.P.id] || this.t("prp_hood_eg")), v.btn("jhood", "acl_save"))}`); }
    advertBox() {
        const v = this.v, H = v.H, L = this.L;
        L.tidy();
        const u = v.f["aunit"] ?? "", mine = L.adverts.filter((a) => a.state === "up" && H.unit(a.unit)?.place === v.P.id), d = H.today();
        const list = mine.map((a) => {
            const s = L.shown(a.id);
            return `<h3>${pqEsc(H.unit(a.unit).name)}</h3>${v.facts([["bu_hint_prefix", v.m(a.rent)], ...s.costs.map((y) => ["prp_ad_costs", `${y.name}: ${v.m(y.amount)}`]), ["prp_rent_deposit", v.m(s.deposit)], ["prp_hood", s.hood || "–"], ["acl_f_from", a.from], ["prp_floor_area", `${s.area / 100} m²`], ["prp_on_map", s.near ? `≈ ${(s.near.lat / 1e6).toFixed(4)}, ${(s.near.lon / 1e6).toFixed(4)}` : "–"]])}<p dir="auto">${pqEsc(a.words)}</p>
      ${L.sitesOn() ? `<div class="acl-acts">${L.siteNames().map((n) => { const x = a.sites[n]; return !x || x.version < a.version || x.state === "refused" ? `<button class="secondary" data-act="of:prp:jsite:${a.id}:${pqEsc(n)}">${pqEsc(this.t("prp_send_site", { name: n }))}</button>` : `<span class="note">${pqEsc(`${n}: ${this.t(PJ_SITE[x.state])}`)}</span>${x.state === "asked" ? this.smp(`jlive:${a.id}:${n}`, "pa_provider_yes") : ""}`; }).join("")}</div>` : `<p class="note">${pqEsc(this.t("dp_x_coming_soon"))}</p>`}<div class="acl-acts">${v.btn(`jdown:${a.id}`, "prp_take_down")}</div>`;
        }).join("");
        return v.section(this.t("prp_adverts"), `<p class="note">${pqEsc(this.t("prp_advert_rule"))}</p>${list}${u ? `<h3>${pqEsc(H.unit(u).name)}</h3><h4>${pqEsc(this.t("prp_ad_costs"))}</h4>${this.costs.map((y, i) => `<div class="acl-acts"><span dir="auto">${pqEsc(`${y.name}: ${v.m(y.amount)}`)}</span>${v.btn(`jless:${i}`, "gl_remove")}</div>`).join("")}${v.form(v.field("jcn", "gl_f_name", this.t("prp_heating")) + v.field("jca", "of_col_amount", "50.00", "decimal"), v.btn("jcost", "fw_add"))}${v.form(v.field("jrent", "prp_rent_each_month", "1000.00", "decimal") + v.field("jdep", "prp_rent_deposit", "1000.00", "decimal") + v.field("jfrom", "acl_f_from", letAdd(d, 14), "numeric") + v.field("jwords", "prp_advert_words", this.t("prp_garden")), v.btn("jup", "prp_put_up"))}` : ""}`);
    }
    coverBox(l) {
        const v = this.v, L = this.L, c = L.covers.filter((x) => x.kind === "rent" && x.lease === l.id).at(-1), head = `<h3>${pqEsc(this.t("prp_rent_cover"))}</h3><p class="note">${pqEsc(this.t("prp_cover_rule"))}</p>`;
        if (!L.coverOn())
            return `${head}<p class="note">${pqEsc(this.t("dp_x_coming_soon"))}</p>`;
        const again = !c || c.state === "refused" || c.state === "ended" || (c.to !== null && v.H.today() > c.to), yes = c && !again ? c : null;
        if (!yes)
            return `${head}<div class="acl-acts">${v.btn(`jcov:${l.id}`, "prp_ask_price")}</div>`;
        const offer = yes.offer ? v.facts([["fa_f_insurer", yes.offer.insurer], ["gl_ev_month", v.m(yes.offer.price)], ["of_col_what", yes.offer.covers]]) : "", late = v.H.bills.filter((b) => b.lease === l.id && b.kind === "rent" && b.due < v.H.today() && yes.from && b.due >= yes.from).reduce((n, b) => n + v.H.open(b), 0) - yes.claims.filter((x) => x.state === "paid").reduce((n, x) => n + x.amount, 0), asked = yes.claims.some((x) => x.state === "sent");
        return `${head}${offer}${yes.state === "covered" ? `<p>${pqEsc(this.t("prp_covered", { from: yes.from, to: yes.to }))}</p>` : `<p class="note">${pqEsc(this.t(yes.state === "offered" ? "prp_cover_rule" : PJ_COVER[yes.state]))}</p>`}<div class="acl-acts">${yes.state === "offered" ? v.btn(`jtake:${yes.id}`, "prp_take_cover") : yes.state === "asked" || yes.state === "taken" || asked ? this.smp(`jsays:${yes.id}`, "pa_provider_yes") : late > 0 ? v.btn(`jclaim:${yes.id}:${late}`, "prp_send_claim") : ""}</div>`;
    }
    act(rest) {
        const [k = "", id = "", x = ""] = rest.split(":"), v = this.v, L = this.L, f = v.f, w = v.who;
        if (!k.startsWith("j") || !["jinv", "jask", "jsign", "jcode", "jlook", "jmap", "jup", "jhood", "jcost", "jless", "jsite", "jlive", "jdown", "jcov", "jtake", "jsays", "jclaim"].includes(k))
            return false;
        v.note = null;
        if (k === "jinv") {
            const r = L.toInv(w);
            v.said(r, "prp_sent_inv", { n: r.bills + r.pays });
        }
        else if (k === "jask")
            v.said(L.askSign(w, id));
        else if (k === "jsign") {
            const q = this.S.req(L.signing[id] ?? "");
            if (q) {
                this.S.see(q.id, x, q.hash);
                this.S.sign(q.id, x, q.hash);
            }
            v.said(L.takeSigned(id) ? { ok: true } : { ok: false, why: "changed" }, "sg_ok_signed", { name: x });
        }
        else if (k === "jcode") {
            const r = L.code(w, id);
            this.code = r.code ?? "";
            v.said(r);
        }
        else if (k === "jlook") {
            this.seen = L.look(f["jcode"] ?? "");
        }
        else if (k === "jmap") {
            const m = /^\s*(-?\d{1,2}(?:\.\d{1,8})?)\s*[,;،\s]\s*(-?\d{1,3}(?:\.\d{1,8})?)\s*$/.exec(f["jspot"] ?? "");
            if (v.said(m ? L.setSpot(w, v.P.id, { lat: Math.round(Number(m[1]) * 1e6), lon: Math.round(Number(m[2]) * 1e6) }) : { ok: false, why: "where" }))
                v.clear("jspot");
        }
        else if (k === "jup") {
            if (v.said(L.advert(w, { unit: f["aunit"] ?? "", rent: v.amount("jrent"), from: (f["jfrom"] ?? "").trim() || v.H.today(), words: f["jwords"] ?? "", costs: this.costs, deposit: v.amount("jdep") }))) {
                this.costs = [];
                v.clear("jrent", "jdep", "jfrom", "jwords");
            }
        }
        else if (k === "jcost") {
            const y = { name: (f["jcn"] ?? "").trim(), amount: v.amount("jca") };
            if (v.said(y.name && y.amount > 0 && this.costs.length < PROPERTY.links.advert.costs_max ? { ok: true } : { ok: false, why: "amount" })) {
                this.costs.push(y);
                v.clear("jcn", "jca");
            }
        }
        else if (k === "jless")
            this.costs.splice(Number(id), 1);
        else if (k === "jhood") {
            if (v.said(L.setHood(w, v.P.id, f["jhood"] ?? "")))
                v.clear("jhood");
        }
        else if (k === "jsite")
            v.said(L.toSite(w, id, x));
        else if (k === "jlive") {
            if (v.sampleOn)
                v.said(L.siteSays(id, x, L.adverts.find((a) => a.id === id).version, true));
        }
        else if (k === "jdown")
            v.said(L.down(w, id));
        else if (k === "jcov")
            v.said(L.askCover(w, "rent", id));
        else if (k === "jtake")
            v.said(L.takeCover(w, id, L.print(id)));
        else if (k === "jclaim")
            v.said(L.claim(w, id, Number(x)));
        else if (k === "jsays" && v.sampleOn) {
            const c = L.covers.find((y) => y.id === id), d = v.H.today();
            if (c?.state === "asked")
                v.said(L.offered(id, { price: Math.round(v.H.lease(c.lease).rent / 25), every: "month", covers: this.t("prp_late_rent"), insurer: `${this.t("fa_f_insurer")} A`, until: letAdd(d, 14) }));
            else if (c?.state === "taken")
                v.said(L.confirmed(id, letMonths(`${d.slice(0, 7)}-01`, -1), letAdd(letMonths(`${d.slice(0, 7)}-01`, 11), -1)));
            else
                v.said(L.claimSays(id, true));
        }
        return true;
    }
}
