/** Choosing places on a LynkLayout (locked as SEAT, owner 25 December 2026; section 8; blueprint 64.12.12): the same picture as its maker drew, with what is free, the best places together, a kind word when one seat would be left
 *  alone, the whole price and a list for who cannot see the picture. Shared by every service that sells or gives places; ts/src/placeplan.ts keeps the rules. Words pp_ (web/office). */
import { noticeHtml } from "./errorbox.js";
import { pdBox, pdKey, pdName, pdSvg, pdView } from "./plandraw.js";
/** Keys on the plan while choosing: Enter or Space chooses, the arrows go to the nearest place that way, and the plan keeps its place after every drawing. Set once for a page. */
let pkOn = false;
export function pkKeys() {
    if (pkOn || typeof document === "undefined")
        return;
    pkOn = true;
    document.addEventListener("click", (ev) => { const b = ev.target?.closest?.(":is(.pp-pick, .pp-see, .pp-day) :is(.pp-place, .pp-part)[data-act]")?.closest(".pp-box"); if (!b)
        return; const { scrollLeft: x, scrollTop: y } = b; requestAnimationFrame(() => document.querySelector(".pp-pick .pp-box")?.scrollTo(x, y)); }, true);
    document.addEventListener("keydown", (ev) => {
        const at = ev.target?.closest?.(":is(.pp-pick, .pp-see, .pp-day) :is(.pp-place, .pp-part)[data-act]");
        if (!at)
            return;
        const again = (act) => void setTimeout(() => document.querySelector(`:is(.pp-pick, .pp-see, .pp-day) [data-act="${CSS.escape(act)}"]`)?.focus({ preventScroll: true }), 0);
        if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            at.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
            again(at.dataset["act"] ?? "");
            return;
        }
        const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key] ?? [0, 0];
        if (!dx && !dy)
            return;
        ev.preventDefault();
        const mid = (e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, [x, y] = mid(at);
        let to = null, low = Infinity;
        for (const e of at.closest("svg").querySelectorAll(":is(.pp-place, .pp-part)[data-act]")) {
            const [a, b] = mid(e), on = (a - x) * dx + (b - y) * dy, off = Math.abs((a - x) * dy) + Math.abs((b - y) * dx);
            if (on > 1 && on + 3 * off < low) {
                low = on + 3 * off;
                to = e;
            }
        }
        to?.focus({ preventScroll: true });
        to?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
}
export class PlanPick {
    h;
    P;
    taken;
    area_taken;
    mine = new Set();
    areas = new Map();
    n = 2;
    section = "";
    zoom = 100;
    note = "";
    pal = ""; /** Where the picture goes to after a drawing. */
    to = null;
    constructor(h, P, /** Places of others, held or paid. */ taken = new Set(), area_taken = new Map()) {
        this.h = h;
        this.P = P;
        this.taken = taken;
        this.area_taken = area_taken;
    }
    t = (k, v) => this.h.t(k, v);
    e = (s) => this.h.esc(s);
    gone(x) { return this.taken.has(x.id) || this.P.sold.has(x.id); }
    room(p) { return Math.max(0, p.room - (this.area_taken.get(p.id) ?? 0)); }
    get most() { return this.h.most ?? 20; }
    whole(p) { return p.kind === "table" && p.whole; }
    /** How many of a section are gone or chosen, against the most it may hold. */
    used(section) { return this.P.places().filter((x) => x.section === section && (this.gone(x) || this.mine.has(x.id))).length + this.P.parts.filter((p) => p.kind === "area" && p.section === section).reduce((n, p) => n + (this.area_taken.get(p.id) ?? 0) + (this.areas.get(p.id) ?? 0), 0); }
    count() { return this.mine.size + [...this.areas.values()].reduce((n, x) => n + x, 0); }
    price(section) { return this.P.sections.find((s) => s.id === section)?.price ?? 0; }
    total() { return this.P.places().filter((x) => this.mine.has(x.id)).reduce((n, x) => n + x.price, 0) + [...this.areas].reduce((n, [i, q]) => n + q * this.price(this.P.part(i)?.section ?? ""), 0); }
    name(id) { const l = this.P.sections.filter((s) => this.P.parts.some((p) => p.kind !== "thing" && p.section === s.id)), i = l.findIndex((s) => s.id === id); return l[i]?.name || (l.length > 1 ? this.t("pp_section_n", { n: this.h.num(i + 1) }) : ""); }
    /** Seats that would stay alone beside the chosen ones: told, never forbidden. */
    lonely() { const out = [], rows = new Map(); for (const x of this.P.places())
        if (this.P.part(x.part).kind === "rows") {
            const k = `${x.part}|${x.row}`;
            (rows.get(k) ?? rows.set(k, []).get(k)).push(x);
        } for (const l of rows.values()) {
        if (!l.some((x) => this.mine.has(x.id)))
            continue;
        const walks = this.P.part(l[0].part).walks, by = new Map(l.map((x) => [x.no, x])), free = (n) => { const x = by.get(n); return !!x && x.mark !== "closed" && !this.gone(x) && !this.mine.has(x.id); }, own = (n) => { const x = by.get(n); return !!x && this.mine.has(x.id); };
        for (const x of l)
            if (free(x.no) && x.mark !== "wheelchair") {
                const left = !walks.includes(x.no - 1), right = !walks.includes(x.no);
                if (!(left && free(x.no - 1)) && !(right && free(x.no + 1)) && ((left && own(x.no - 1)) || (right && own(x.no + 1))))
                    out.push(x.label);
            }
    } return out; }
    /** A place, or its whole table where the table is booked as one. */
    press(id) {
        const all = this.P.places(), x = all.find((q) => q.id === id);
        this.note = "";
        if (!x || x.mark === "closed")
            return false;
        const p = this.P.part(x.part), set = this.whole(p) ? all.filter((q) => q.part === p.id && q.mark !== "closed") : [x];
        if (set.some((q) => this.mine.has(q.id))) {
            for (const q of set)
                this.mine.delete(q.id);
            for (const i of [...this.mine])
                if (all.find((q) => q.id === i)?.mark === "companion" && !this.P.beside(i, this.mine))
                    this.mine.delete(i);
            return true;
        }
        const pal = set.map((q) => this.h.friend?.(q.id) ?? "").find(Boolean);
        if (pal) {
            this.note = "pp_k_friend";
            this.pal = pal;
            return false;
        }
        if (set.some((q) => this.gone(q))) {
            this.note = "pp_k_taken";
            return false;
        }
        if (x.mark === "women" && this.h.woman && !this.h.woman()) {
            this.note = "pp_k_women";
            return false;
        }
        if (x.mark === "companion" && !this.P.beside(x.id, this.mine)) {
            this.note = "pp_k_companion";
            return false;
        }
        if (this.P.left(x.section, this.used(x.section)) < set.length) {
            this.note = "pp_k_section";
            return false;
        }
        const n = this.h.people?.();
        if (n !== undefined) {
            if (set.length > n) {
                this.note = "pp_k_most";
                return false;
            }
            while (this.count() + set.length > n) {
                const old = [...this.mine][0];
                if (old === undefined) {
                    this.areas.clear();
                    break;
                }
                this.mine.delete(old);
            }
        }
        else if (this.count() + set.length > this.most) {
            this.note = "pp_k_most";
            return false;
        }
        for (const q of set)
            this.mine.add(q.id);
        return true;
    }
    /** The chosen places by their names, and the same the other way, for a page that keeps them itself. */
    get seats() { const by = this.P.names(); return [...this.mine].map((i) => by.get(i)).filter(Boolean); }
    set seats(l) { const by = new Map([...this.P.names()].map(([i, w]) => [w, i])); this.mine = new Set(l.map((s) => by.get(s)).filter(Boolean)); }
    best() {
        if (this.h.people)
            this.n = this.h.people();
        this.mine.clear();
        this.areas.clear();
        this.note = "";
        const whole = this.P.parts.filter((p) => this.whole(p) && (!this.section || p.section === this.section)), of = (p) => this.P.places().filter((x) => x.part === p.id && x.mark !== "closed"), l = this.P.best(this.n, this.taken, this.section);
        if (l && !this.whole(this.P.part(l[0].split(":")[0]))) {
            for (const i of l)
                this.mine.add(i);
            this.show(l);
            return true;
        }
        const T = whole.map((p) => of(p)).filter((x) => x.length >= this.n && !x.some((q) => this.gone(q))).sort((a, b) => a.length - b.length)[0];
        if (T) {
            for (const q of T)
                this.mine.add(q.id);
            this.show(T.map((q) => q.id));
            return true;
        }
        const A = this.P.parts.find((p) => p.kind === "area" && (!this.section || p.section === this.section) && this.room(p) >= this.n);
        if (A) {
            this.areas.set(A.id, this.n);
            return true;
        }
        this.note = "pp_k_none";
        return false;
    }
    /** The chosen places come into view, large enough to read. */
    show(ids) { const l = this.P.places().filter((x) => ids.includes(x.id)); if (!l.length)
        return; this.P.floor = this.P.part(l[0].part).floor ?? 0; this.near(0.8, 0.9); this.to = [l.reduce((n, x) => n + x.x, 0) / l.length, l.reduce((n, x) => n + x.y, 0) / l.length]; }
    /** Pixels for one step of the layout as it is on the page now; 1 where there is no page. */
    scale() { const s = typeof document === "undefined" ? null : document.querySelector(":is(.pp-pick, .pp-see) .pp-svg"), b = s?.closest(".pp-box"); return s && b?.offsetWidth ? s.getBoundingClientRect().width / (b.getBoundingClientRect().width / b.offsetWidth) / pdBox(this.P).w : 1; }
    near(least, to) { const k = this.scale(); if (k >= least)
        return false; this.zoom = Math.min(600, Math.round((this.zoom * to) / k)); return true; }
    act(a) {
        const [k = "", ...r] = a.split(":"), v = r.join(":");
        if (k === "floor") {
            this.P.floor = Number(v);
            this.zoom = 100;
        }
        else if (k === "place") {
            const x = this.P.places().find((q) => q.id === v);
            if (x && this.near(0.9, 0.96)) {
                this.to = [x.x, x.y];
                this.note = "pp_k_now";
                return;
            }
            this.press(v);
        }
        else if (k === "best")
            this.best();
        else if (k === "zoom")
            this.zoom = v === "0" ? 100 : Math.max(100, Math.min(600, Math.round(this.zoom * (v === "1" ? 1.35 : 1 / 1.35))));
        else if (k === "area") {
            const [id = "", d = "1"] = v.split(":"), p = this.P.part(id), n = (this.areas.get(id) ?? 0) + Number(d);
            this.note = "";
            if (!p || n < 0)
                return;
            if (n > this.room(p) || (Number(d) > 0 && this.P.left(p.section, this.used(p.section)) < 1)) {
                this.note = "pp_k_taken";
                return;
            }
            if (Number(d) > 0 && this.count() >= this.most) {
                this.note = "pp_k_most";
                return;
            }
            if (n)
                this.areas.set(id, n);
            else
                this.areas.delete(id);
        }
        else if (k === "clear") {
            this.mine.clear();
            this.areas.clear();
            this.note = "";
        }
    }
    input(k, v) { if (k === "n")
        this.n = Math.max(1, Math.min(this.most, Number(v) || 1));
    else if (k === "section")
        this.section = v; return false; }
    btn(a, w, cls = "secondary", more = "") { return `<button type="button" class="${cls}" data-act="${this.h.act}:${this.e(a)}"${more}>${this.e(this.t(w))}</button>`; }
    about(m) { return m === "wheelchair" ? this.t("pp_wheelchair") : m === "sofa" ? this.t("pp_sofa") : m === "companion" || m === "poor" || m === "women" ? this.t(`pp_m_${m}`) : ""; }
    look() {
        return { t: this.t, esc: this.h.esc, num: this.h.num, see: true, ...(this.h.friend ? { friend: (x) => [...this.h.friend(x.id)][0] ?? "" } : {}), state: (x) => (this.mine.has(x.id) ? "yours" : this.h.friend?.(x.id) ? "friend" : this.gone(x) ? "taken" : ""), press: (x) => (x.mark === "closed" || this.gone(x) || this.whole(this.P.part(x.part)) ? null : { act: `data-act="${this.h.act}:place:${x.id}"`, label: [x.label, this.name(x.section), x.price ? this.h.money(x.price) : "", this.about(x.mark), this.h.friend?.(x.id) ?? "", this.h.about?.(x.label) ?? ""].filter(Boolean).join(", ") }),
            part: (p) => { if (p.kind === "area")
                return this.room(p) ? ` role="button" tabindex="0" aria-label="${this.e(`${pdName(this.P, p, this.t)}, ${this.t("pp_k_free", { n: this.h.num(this.room(p)) })}`)}" data-act="${this.h.act}:area:${p.id}:1"` : ""; if (!this.whole(p))
                return ""; const l = this.P.places().filter((x) => x.part === p.id && x.mark !== "closed"); return !l.length || l.some((x) => this.gone(x)) ? "" : ` role="button" tabindex="0" aria-label="${this.e([p.name, this.t("pp_n_places", { n: this.h.num(l.length) }), this.h.money(l.reduce((n, x) => n + x.price, 0))].join(", "))}" aria-pressed="${l.every((x) => this.mine.has(x.id))}" data-act="${this.h.act}:place:${l[0].id}"`; },
            area: (p) => { const n = this.areas.get(p.id) ?? 0; return [this.t("pp_k_free", { n: this.h.num(this.room(p)) }), n ? `${this.t("pp_yours")}: ${this.h.num(n)}` : ""].filter(Boolean).join(" · "); } };
    }
    said() { return this.note ? noticeHtml(this.t, { level: this.note === "pp_k_now" ? "info" : "warning", text: this.t(this.note, { name: this.pal, n: this.h.num(this.note === "pp_k_most" ? (this.h.people?.() ?? this.most) : this.n) }) }) : ""; }
    /** What is good to know before paying: a poor view, and what is seen from the first chosen place. */
    seen() { const P = this.P, l = P.places().filter((x) => this.mine.has(x.id)), x = l[0], bad = l.filter((q) => q.mark === "poor"), by = P.names(), v = x ? pdView(P, x, { esc: this.h.esc, t: this.t, label: this.t("pp_k_view", { seat: by.get(x.id) }) }) : ""; return `${bad.length ? noticeHtml(this.t, { level: "warning", text: this.t("pp_k_poor", { seat: bad.map((q) => by.get(q.id)).join(", ") }) }) : ""}${v ? `<figure class="pp-seen"><figcaption><strong>${this.e(this.t("pp_k_view", { seat: by.get(x.id) }))}</strong><br><span class="note">${this.e(this.t("pp_k_view_how"))}</span></figcaption>${v}</figure>` : ""}`; }
    floors() { const l = this.P.floors; return l.length > 1 ? `<div class="pp-tabs" role="tablist" aria-label="${this.e(this.t("pp_floors"))}">${l.map((w, i) => `<button type="button" role="tab" aria-selected="${this.P.floor === i}" data-act="${this.h.act}:floor:${i}"><span data-names="off">${this.e(w || this.t("pp_floor_n", { n: this.h.num(i + 1) }))}</span></button>`).join("")}</div>` : ""; }
    alone() { const l = this.lonely(); return l.length && !this.h.own_alone ? noticeHtml(this.t, { level: "info", text: this.t("pp_k_alone", { seat: l.join(", ") }) }) : ""; }
    picture() { const P = this.P, look = this.look(), sign = (a, w, x, ok) => `<button type="button" class="secondary" data-act="${this.h.act}:${a}" aria-label="${this.e(this.t(w))}"${ok ? "" : ` disabled data-why="${this.e(this.t("pp_w_nothing"))}"`}>${x}</button>`; return `${this.floors()}<div class="pp-hold"><div class="pp-box" tabindex="0" data-enlarges role="region" aria-label="${this.e(this.t("pp_plan"))}">${pdSvg(P, look, this.zoom, this.t("pp_plan"))}</div></div><div class="pp-bar">${sign("zoom:-1", "pp_smaller", "−", this.zoom > 100)}${this.btn("zoom:0", "pp_fit")}${sign("zoom:1", "pp_bigger", "+", this.zoom < 600)}</div>${pdKey(P, look, this.h.money)}`; }
    /** Beside the picture: how many and where, the chosen places with the price for all, and what is free in each section. */
    side(next = "") {
        const P = this.P, places = P.places(), areas = P.parts.filter((p) => p.kind === "area"), used = P.sections.filter((s) => P.parts.some((p) => p.kind !== "thing" && p.section === s.id)), free = (s) => places.filter((x) => x.section === s && x.mark !== "closed" && !this.gone(x)).length + areas.filter((p) => p.section === s).reduce((n, p) => n + this.room(p), 0), mine = places.filter((x) => this.mine.has(x.id)), far = (x, y) => { const m = P.near(x, y); return m ? this.t("pp_k_far", { n: this.h.num(m.m), thing: pdName(P, m.part, this.t) }) : ""; }, tables = new Map(), one = [];
        for (const x of mine)
            if (this.whole(P.part(x.part)))
                (tables.get(x.part) ?? tables.set(x.part, []).get(x.part)).push(x);
            else
                one.push(x);
        const row = (name, note, price, act, count = "") => `<li><span><strong data-names="off">${this.e(name)}</strong><br><span class="note">${this.e(note)}</span></span><span class="pp-bar">${count}${price ? `<span>${this.e(this.h.money(price))}</span>` : ""}${act ? `<button type="button" class="secondary" data-act="${this.h.act}:${act}" aria-label="${this.e(`${this.t("gl_delete_record")}: ${name}`)}">×</button>` : ""}</span></li>`, note = (x) => [this.name(x.section), this.about(x.mark), far(x.x, x.y)].filter(Boolean).join(", ");
        const list = [...[...tables].map(([i, l]) => row(P.part(i).name, note(l[0]), l.reduce((n, x) => n + x.price, 0), `place:${l[0].id}`)), ...one.map((x) => row(x.label, note(x), x.price, `place:${x.id}`)), ...[...this.areas].map(([i, q]) => { const p = P.part(i), w = pdName(P, p, this.t), b = (d) => `<button type="button" class="secondary" data-act="${this.h.act}:area:${i}:${d}" aria-label="${this.e(`${w}: ${this.t(d < 0 ? "pp_fewer" : "pp_plus")}`)}">${d < 0 ? "−" : "+"}</button>`; return row(w, far(p.x, p.y), q * this.price(p.section), "", `${b(-1)}<span>${this.e(this.h.num(q))}</span>${b(1)}`); })], card = (h, x) => `<section class="of-form"><h2>${this.e(this.t(h))}</h2>${x}</section>`;
        return `${card("pp_k_choose", `<div class="pp-two pp-end"><label class="of-field" for="pk_n"><span>${this.e(this.t("sh_group"))}</span><select id="pk_n" data-in="${this.h.act}:n" data-order="fixed" data-why="numbered">${Array.from({ length: this.most }, (_, i) => `<option value="${i + 1}"${i + 1 === this.n ? " selected" : ""}>${this.e(this.h.num(i + 1))}</option>`).join("")}</select></label>${used.length > 1 ? `<label class="of-field" for="pk_s"><span>${this.e(this.t("pp_section"))}</span><select id="pk_s" data-in="${this.h.act}:section" data-order="fixed" data-why="anchors"><option value="">${this.e(this.t("pp_k_any"))}</option>${used.map((s) => `<option value="${s.id}"${s.id === this.section ? " selected" : ""}>${this.e(this.name(s.id))}</option>`).join("")}</select></label>` : ""}</div><div class="acl-acts">${this.btn("best", "pp_k_best", "primary")}</div><p class="note">${this.e(this.t("pp_k_press"))}</p>${this.said()}`)}
${card("pp_k_yours", list.length ? `<ul class="rows pp-rows">${list.join("")}</ul>${this.alone()}${this.seen()}<p class="pp-sum"><span>${this.e(this.t(this.total() ? "pp_k_all" : "pp_n_places", { n: this.h.num(this.count()) }))}</span>${this.total() ? `<strong>${this.e(this.h.money(this.total()))}</strong>` : ""}</p><div class="acl-acts">${next}${this.btn("clear", "pp_k_clear")}</div>` : `<p class="note">${this.e(this.t("pp_k_nothing"))}</p>`)}
${card("pp_k_free_list", `<ul class="rows pp-rows">${used.map((s) => `<li><span>${this.e(this.name(s.id) || this.t("vt_places"))}<br><span class="note">${this.e(this.t("pp_k_free", { n: this.h.num(free(s.id)) }))}</span></span><strong>${this.e(s.price ? this.h.money(s.price) : this.t("pp_k_no_charge"))}</strong></li>`).join("")}</ul>`)}`;
    }
    /** On a page that already asks how many come and shows the price itself: only the choice. */
    html(next = "") {
        pkKeys();
        if (typeof requestAnimationFrame !== "undefined")
            requestAnimationFrame(() => this.settle());
        if (!this.h.people)
            return `<div class="pp pp-pick"><div class="pp-main"><section class="of-form pp-work">${this.picture()}</section><div class="pp-side">${this.side(next)}</div></div></div>`;
        const mine = this.seats;
        return `<div class="pp pp-pick"><h2>${this.e(this.t("pp_k_yours"))}${mine.length ? `: <strong data-names="off">${this.e(mine.join(", "))}</strong>` : ""}</h2>${mine.length ? "" : `<p class="note">${this.e(this.t("pp_k_press"))}</p>`}<div class="pp-bar">${this.btn("best", "pp_k_best")}</div>${this.said()}${this.picture()}${this.alone()}${this.seen()}</div>`;
    }
    settle() { const b = document.querySelector(".pp-pick .pp-box"), s = b?.querySelector(".pp-svg"), to = this.to; if (!b || !s || !to)
        return; this.to = null; const B = pdBox(this.P), k = s.getBoundingClientRect().width / (b.getBoundingClientRect().width / (b.offsetWidth || 1) || 1) / B.w; b.scrollLeft = (to[0] - B.x) * k - b.clientWidth / 2; b.scrollTop = (to[1] - B.y) * k - b.clientHeight / 2; }
}
