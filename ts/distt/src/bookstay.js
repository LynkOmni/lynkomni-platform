import { bkDate, bkDay } from "./booklive.js";
import { noticeHtml } from "./errorbox.js";
import { HOMES } from "./homes.generated.js";
import { LiveHomes } from "./homelive.js";
import { LiveHotel } from "./hotellive.js";
import { uploadHtml } from "./placeholder.js";
const HS_WAY = { here: "hm_way_here", part: "hm_way_part", away_and_back: "hm_way_back", elsewhere: "hm_way_else" }, HS_MOST = 30;
export class StayPart {
    B;
    h;
    L;
    open = "";
    of = "";
    nights = 3;
    day = "";
    print = "";
    constructor(B, h) {
        this.B = B;
        this.h = h;
        this.L = new LiveHomes(B, new LiveHotel(B), { digest: h.digest, commission: h.commission });
    }
    /** The sample homes of this page. */
    home(x, long) { this.L.addHome(x, this.h.by); if (long)
        this.L.setLong(x.service, long[0], long[1], this.h.by); }
    has(service) { return this.L.homes.has(service); }
    zone(b) { return this.B.zone(this.B.service(b.service)); }
    btn(act, word, kind = "secondary", net = true) { const { esc, t } = this.h.look(), off = net && !this.h.online(); return `<button type="button" class="${kind}" data-act="hs:${esc(act)}"${off ? ` disabled data-why="${esc(t("bc_offline"))}"` : net ? " data-wait" : ""}>${esc(word)}</button>`; }
    date(d) { return new Intl.DateTimeFormat(this.h.look().locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)); }
    pick(id, label, value, list) { const { esc } = this.h.look(); return `<label class="bc-f" for="${id}"><span>${esc(label)}</span><select id="${id}" data-in="hs:${id}" data-order="fixed" data-why="time_size">${list.map(([v, w]) => `<option value="${esc(v)}"${v === value ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></label>`; }
    /** The prices of a week and a month, on the page of the home, before anyone pays. */
    prices(service) {
        const l = this.L.long.get(service);
        if (!l)
            return "";
        const { t, esc, num, icon } = this.h.look(), row = (n, bp) => (bp ? `<li>${icon("ui-check")}<span>${esc(t("bc_h_from", { nights: num(n), n: num(bp / 100, bp % 100 ? 2 : 0) }))}</span></li>` : "");
        return `<ul class="bc-has">${row(HOMES.long.week_nights, l.week_bp)}${row(HOMES.long.month_nights, l.month_bp)}</ul>`;
    }
    covers(id) { return [...this.L.moves.values()].find((x) => x.new_id === id)?.extra ?? 0; }
    /** What belongs under the ticket of a stay in a home. */
    under(id) {
        const b = this.B.get(id), { t, esc, money } = this.h.look();
        if (!b || !this.has(b.service) || b.customer !== this.h.me)
            return "";
        if (this.of !== id) {
            this.of = id;
            this.open = "";
            this.print = "";
            this.day = "";
            this.nights = 3;
        }
        const m = (n) => money(n, b.quote.currency), to = this.L.moves.get(id), was = [...this.L.moves].find(([, x]) => x.new_id === id);
        let out = "";
        if (to)
            out += noticeHtml(t, { level: "info", text: t("bc_h_moved"), fix: { label: t("bc_h_new"), act: `hs:ticket:${to.new_id}` } });
        if (was?.[1].extra)
            out += noticeHtml(t, { level: "info", text: t("bc_h_host_pays", { a: m(was[1].guest_pays), b: m(was[1].extra) }) });
        for (const o of this.L.outages) {
            const r = o.rows.find((x) => x.booking === id);
            if (r && !r.answer && ["confirmed", "checked_in"].includes(b.state))
                out += `<section class="bc-ask"><h2 class="bc-g">${esc(t("bc_h_out"))}</h2><p>${esc(t("bc_cancel_free", { amount: m(r.back) }))}</p><div class="bc-acts">${this.btn(`out:${o.id}~stay`, t("bc_h_stay_on"), "primary")}${this.btn(`out:${o.id}~move`, t("bc_h_other"))}${r.here ? "" : this.btn(`out:${o.id}~leave`, t("bc_h_leave"))}</div></section>`;
        }
        if (b.state !== "checked_in" || b.to <= this.B.now())
            return out;
        const ways = `<div class="bc-acts">${this.btn("open:longer", t("hm_longer"), "secondary", false)}${this.lastDays(b).length ? this.btn("open:early", t("bc_h_early"), "secondary", false) : ""}${this.btn("open:wrong", t("bc_h_wrong"), "secondary", false)}</div>`;
        return out + (this.open === "longer" ? this.longer(b) : this.open === "early" ? this.early(b) : this.open === "wrong" ? this.wrong(b) : ways);
    }
    box(word, body) { const { t, esc } = this.h.look(); return `<section class="bc-ask"><h2 class="bc-g">${esc(word)}</h2>${body}<div class="bc-acts">${this.btn("open:", t("bc_not_now"), "secondary", false)}</div></section>`; }
    longer(b) {
        const { t, esc, num, money } = this.h.look(), l = this.L.longer(b.id, this.nights), name = (s) => this.B.service(s).name, rows = l?.options.map((o, i) => `<li class="bc-card"><strong>${esc(t(HS_WAY[o.how], { n: num(o.nights), home: o.away ? name(o.away.service) : name(b.service) }))}</strong><p>${esc(money(o.total, b.quote.currency))}</p><div class="bc-acts">${this.btn(`take:${i}`, t("bc_book"), i ? "secondary" : "primary")}</div></li>`) ?? [];
        return this.box(t("hm_longer"), `${this.pick("hsn", t("hm_more_nights"), String(this.nights), Array.from({ length: HS_MOST }, (_, i) => [String(i + 1), num(i + 1)]))}${l?.taken.length ? noticeHtml(t, { level: "info", text: t("hm_taken", { list: new Intl.ListFormat(this.h.look().locale).format(l.taken.map((d) => this.date(d))) }) }) : ""}${rows.length ? `<ul class="bc-list">${rows.join("")}</ul>` : noticeHtml(t, { level: "info", text: t("bo_nothing_free") })}`);
    }
    /** The days a guest may still leave on, before the last one. */
    lastDays(b) { const z = this.zone(b), first = bkDate(Math.max(this.B.now(), b.from + 86_400), z), end = bkDate(b.to, z), out = []; for (let d = first; d < end; d = bkDay(d, 1))
        if (this.L.leaveLong(b.id, d))
            out.push(d); return out; }
    early(b) {
        const { t, esc, money } = this.h.look(), days = this.lastDays(b), day = days.includes(this.day) ? this.day : days[0], p = this.L.leaveLong(b.id, day), m = (n) => esc(money(n, b.quote.currency));
        this.day = day;
        return this.box(t("bc_h_early"), `${this.pick("hsd", t("ho_leaving_day"), day, days.map((d) => [d, this.date(d)]))}<dl class="bc-sums"><div><dt>${esc(t("hm_stayed"))}</dt><dd>${m(p.stayed)}</dd></div>${p.keeps ? `<div><dt>${esc(t("bc_h_keeps"))}</dt><dd>${m(p.keeps)}</dd></div>` : ""}<div class="bc-total sum"><dt>${esc(t("bc_h_back"))}</dt><dd>${m(p.back)}</dd></div></dl><p class="bc-sub">${esc(t("hm_leave_rule"))}</p><div class="bc-acts">${this.btn(`leave:${p.back}`, t("bc_h_early"), "primary")}</div>`);
    }
    wrong(b) {
        const { t, esc } = this.h.look(), r = this.L.homes.get(b.service).hidden === "report", p = r ? this.L.instead(b.id, bkDate(this.B.now(), this.zone(b)))[0] : undefined;
        if (r)
            return this.box(t("bc_h_wrong"), `${noticeHtml(t, { level: "success", text: t("bc_h_sent") })}${p ? `<p><strong>${esc(t("bc_h_equal", { home: this.B.service(p.service).name }))}</strong></p><p class="bc-sub">${esc(t("bc_h_move_how"))}</p><div class="bc-acts">${this.btn("move", t("bc_h_move"), "primary")}</div>` : `<p>${esc(t("bc_h_none"))}</p>`}`);
        return this.box(t("bc_h_camera"), `<p class="bc-sub">${esc(t("bc_h_camera_how"))}</p><div class="bc-file"><input id="hsp" type="file" data-photo="hs" accept=".png,.jpg,.jpeg,.webp"><label for="hsp">${this.h.look().icon("ui-plus")}<span>${esc(t("bd_add"))}</span></label></div>${this.print ? uploadHtml(t("hm_photo_in"), 100, "queued", t) : ""}<div class="bc-acts">${this.btn("camera", t("bc_h_report"), "primary")}</div>`);
    }
    input(f, v) { if (f === "hsn")
        this.nights = Math.min(HS_MOST, Math.max(1, Number(v) || 1)); if (f === "hsd")
        this.day = v; return true; }
    /** Only the picture's fingerprint is kept here; the picture itself goes to LynkSafety. */
    photo(bytes, digest) { this.print = digest(bytes); }
    act(a, S) {
        const i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1), t = this.h.look().t, b = this.B.get(this.of), no = (w) => { S.told = { level: "warning", text: t(w) }; return null; };
        S.told = null;
        if (k === "ticket")
            return { do: "ticket", id: v };
        if (k === "open") {
            this.open = v;
            return null;
        }
        if (!b || !this.h.online())
            return null;
        if (k === "take") {
            const o = this.L.longer(b.id, this.nights)?.options[Number(v)], first = bkDate(b.to, this.zone(b));
            if (!o)
                return null;
            const own = (date, nights) => ({ service: b.service, ask: { date, nights, guests: b.guests, prefer: b.units[0] } }), parts = [];
            if (o.how === "elsewhere")
                parts.push(o.away);
            else if (o.how === "away_and_back") {
                const w = o.away.ask, before = Math.round((Date.parse(w.date) - Date.parse(first)) / 86_400_000), after = this.nights - before - w.nights;
                if (before)
                    parts.push(own(first, before));
                parts.push(o.away, own(bkDay(w.date, w.nights), after));
            }
            else
                parts.push(own(first, o.nights));
            const ids = [];
            for (const p of parts) {
                const h = this.B.hold(p.service, p.ask, { customer: b.customer, source: "returning" });
                if (!h.ok) {
                    for (const id of ids)
                        this.B.cancel(id, "customer", b.customer);
                    return no("bo_why_full");
                }
                ids.push(h.id);
            } // all or none
            this.open = "";
            return ids.length === 1 ? { do: "pay", booking: ids[0] } : { do: "kept", ids };
        }
        if (k === "leave") {
            const r = this.L.leftLong(b.id, this.day, Number(v), this.h.by);
            if (!r.ok)
                return no("bo_why_full");
            this.open = "";
            return { do: "ticket", id: b.id, back: b.id };
        }
        if (k === "camera") {
            if (!this.print)
                return no("hm_need_photo");
            this.L.camera(b.service, b.id, this.print, 0);
            this.print = "";
            return null;
        }
        if (k === "move") {
            const r = this.L.moveNow(b.id, this.h.by);
            if (!r.ok)
                return no("bc_h_none");
            return { do: "ticket", id: r.new_id, back: b.id };
        }
        if (k === "out") {
            const [o = "", how = "stay"] = v.split("~"), r = this.L.outageAnswer(o, b.id, how, this.h.me);
            if (!r.ok)
                return no("bc_h_none");
            if (how === "leave")
                return { do: "ticket", id: b.id, back: b.id };
            if (how === "move") {
                const g = b.state === "checked_in" ? this.L.moveNow(b.id, this.h.by) : this.L.hostCancels(b.id, 0, this.h.by);
                return g.ok ? { do: "ticket", id: g.new_id, back: b.id } : no("bc_h_none");
            }
            S.told = { level: "success", text: t("bc_back_waits", { amount: this.h.look().money(r.back ?? 0, b.quote.currency) }) };
            return null;
        }
        return null;
    }
}
/** Opened once the later part has arrived. */
export const hsOpen = (B, h) => new StayPart(B, h);
