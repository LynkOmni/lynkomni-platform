/** What waits for the person who is signed in (MED, blueprint section 121): the tasks of the health automations
 *  (services/health_automations.py tasks and finish) on every staff screen. The cloud decides whose task it is and asks again at every
 *  step. The list is held for one person and one moment only: gone at Lock and when somebody else signs in. A task is finished only with
 *  a note, and only in the cloud, so nothing looks done that is not. A dangerous result is not here: it calls on its own card. */
import { alertNoteHtml } from "./alertcard.js";
import { medMinuteDraw } from "./medalert.js";
export class LiveMedTodo {
    door;
    online;
    list = [];
    whose = "";
    turn = 0;
    constructor(door, online) {
        this.door = door;
        this.online = online;
    }
    for(by) { return by && this.whose === by ? this.list : []; }
    clear() { this.turn++; this.whose = ""; this.list = []; }
    async load(by) {
        if (this.whose !== by)
            this.clear();
        if (!this.online())
            return { ok: false, why: "offline" };
        const turn = this.turn;
        try {
            const l = await this.door.tasks(by);
            if (turn === this.turn) {
                this.whose = by;
                this.list = l;
            }
            return { ok: true };
        }
        catch (e) {
            return { ok: false, why: e instanceof Error && e.message === "role" ? "role" : "offline" };
        }
    }
    async finish(by, id, note) {
        if (!this.for(by).some((x) => x.id === id))
            return { ok: false, why: "unknown" };
        if (!note.trim())
            return { ok: false, why: "note" };
        if (!this.online())
            return { ok: false, why: "offline" };
        try {
            await this.door.finish(by, id, note.trim());
        }
        catch (e) {
            const gone = e instanceof Error && e.message === "unknown";
            if (!gone)
                return { ok: false, why: "offline" };
        } // somebody else was first: the list is simply read again
        return this.load(by);
    }
}
/** A stand-in for the cloud in demos and tests: the same answers as services/health_automations.py, in memory only. */
export class MedSandTasks {
    role;
    all;
    done = [];
    n = 0;
    constructor(role, all = []) {
        this.role = role;
        this.all = all;
    }
    add(kind, role, at, d = {}) { const id = `HT-${++this.n}`; this.all.push({ id, kind, role, record: `R${this.n}`, due: null, made: at, calls: 0, ...d }); return id; }
    async tasks(by) {
        const r = this.role(by);
        if (r === null)
            throw new Error("role");
        return this.all.filter((x) => (x.role === r || r === "owner" || r === "clinical_lead") && x.by !== by).sort((a, b) => Number(!a.calls) - Number(!b.calls) || (a.due ?? a.made) - (b.due ?? b.made) || a.made - b.made);
    }
    async finish(by, id, note) {
        if (!note.trim())
            throw new Error("note");
        if (!(await this.tasks(by)).some((x) => x.id === id))
            throw new Error("unknown");
        this.all = this.all.filter((x) => x.id !== id);
        this.done.push({ id, by, note });
    }
}
/** The words of each kind; a kind this screen does not know yet shows a general line, never its raw name. */
const TD_WORD = {
    missed_visit: "td_missed_visit", date_passed: "td_date_passed", danger_sign: "td_danger_sign", book_follow_up: "td_book_follow_up", school_consent: "td_school_consent", contact_changed: "td_contact_changed", refill: "td_refill",
    reach_people: "td_reach_people", order_stock: "td_order_stock", receive_stock: "td_receive_stock", fridge_alarm: "td_fridge_alarm", give_bed: "td_give_bed", going_home: "td_going_home", staff_incomplete: "td_staff_incomplete",
    give_access: "td_give_access", find_cover: "td_find_cover", expires_soon: "td_expires_soon", stopped: "td_stopped", engineer_visit: "td_engineer_visit", book_inspection: "td_book_inspection", open_desk: "td_open_desk",
    safety_incident: "td_safety_incident", site_offline: "td_site_offline", unusual_rise: "td_unusual_rise", ministry_return: "td_ministry_return", month_summary: "td_month_summary", sponsor_report: "td_sponsor_report",
    please_check_looks: "td_please_check_looks", referral_waits: "td_referral_waits", recall_list: "td_recall_list", claim_refused: "td_claim_refused", claim_needs: "td_claim_needs", books_line: "td_books_line",
    payment_differs: "td_payment_differs", visit_bill: "td_visit_bill", network_licence: "td_network_licence", approval_waits: "td_approval_waits", same_treatment: "td_same_treatment", employer_change: "td_employer_change",
};
export const MED_TASK_KINDS = Object.keys(TD_WORD);
const TD_URGENT = new Set(["danger_sign", "fridge_alarm", "reach_people"]), TD_CHECK = new Set(["unusual_rise", "please_check_looks", "same_treatment", "payment_differs"]);
export class MedTodoView {
    h;
    L;
    box = "";
    why = "";
    asked = 0;
    who = "";
    constructor(h, L) {
        this.h = h;
        this.L = L;
    }
    use(l) { this.L.clear(); this.L = l; this.who = ""; this.shut(); }
    shut() { this.box = ""; this.why = ""; delete this.h.f()["td_note"]; }
    /** Danger first, then what somebody should look at, then the rest in the cloud's order. */
    list() { const r = (x) => (TD_URGENT.has(x.kind) ? 0 : TD_CHECK.has(x.kind) ? 1 : 2); return this.h.hidden() ? [] : [...this.L.for(this.h.me())].sort((a, b) => r(a) - r(b)); }
    tab() { const n = this.list().length; return `${this.h.t("td_tab")}${n ? ` · ${this.h.num(n)}` : ""}`; }
    /** Called with the page's clock: reads the list when somebody signs in and each minute after, and forgets it at Lock. */
    tick(now) {
        const h = this.h, me = h.open() && !h.hidden() ? h.me() : "";
        if (me !== this.who) {
            this.who = me;
            this.L.clear();
            this.shut();
            this.asked = 0;
        }
        if (!me || !h.online() || now - this.asked < 60_000)
            return;
        this.asked = now;
        const was = JSON.stringify(this.list());
        void this.L.load(me).then(() => { if (h.open() && h.me() === me && JSON.stringify(this.list()) !== was)
            this.again(); });
    }
    again() { const el = this.h.screen(); if (el && !medMinuteDraw(el, this.h.draw))
        this.asked = 0; } // somebody types: read again a little later
    more(x) {
        const h = this.h, t = h.t, cents = x.difference_cents ?? x.owed_cents ?? x.billed_cents ?? x.cents, people = x.people?.map(h.name).filter(Boolean) ?? [], n = x.waiting ?? x.bookings ?? x.records;
        return [x.p ? h.name(x.p) : "", people.join(", "), x.by ? h.who(x.by) : "", x.item ?? "", ...(x.lines ?? []).map((l) => `${l.item} × ${h.num(l.qty)}`), x.batch ?? "", (x.batches ?? []).join(", "), (x.free ?? []).map((y) => h.who(y)).filter(Boolean).join(", "), x.why ?? "", x.needs ?? "",
            cents === undefined ? "" : h.money(cents), typeof n === "number" ? t("td_people", { n: h.num(n) }) : "", typeof x.visits === "number" ? t("td_visits", { n: h.num(x.visits) }) : "", typeof x.this_week === "number" ? t("td_usual", { n: h.num(x.this_week), m: h.num(x.usual ?? 0) }) : "",
            x.due ? t("td_by", { date: h.date(x.due) }) : ""].filter(Boolean).join(" · ");
    }
    html() {
        const { t, esc } = this.h, l = this.list(), off = !this.h.online();
        const one = (x) => {
            const text = t(TD_WORD[x.kind] ?? "td_other"), more = this.more(x), go = x.p && this.h.visit ? this.h.visit(x.p) : null, id = esc(x.id);
            const box = this.box !== x.id ? "" : `<label class="field al-field" for="f_td_note"><span>${esc(t("al_done_what"))}</span><input id="f_td_note" data-field="td_note" value="${esc(this.h.f()["td_note"] ?? "")}" placeholder="${esc(t("al_done_hint"))}" maxlength="300" autocomplete="off"${this.why ? ' aria-invalid="true" aria-describedby="td_why"' : ""}></label>${this.why ? `<p class="al-sub al-need" id="td_why">${esc(t(this.why))}</p>` : ""}`;
            const acts = this.box === x.id ? [{ label: t("al_done_act"), act: `td:save:${x.id}`, main: true }, { label: t("back"), act: "td:shut" }] : [{ label: t("al_done_act"), act: `td:done:${x.id}` }, ...(go ? [go] : [])];
            const word = TD_URGENT.has(x.kind) ? "urgent" : TD_CHECK.has(x.kind) ? "please_check" : "";
            if (word && !box)
                return `<li>${alertNoteHtml(t, { word: word, text, ...(more ? { how: more } : {}), acts })}</li>`;
            return `<li class="card" data-task="${id}"><p><strong>${esc(text)}</strong></p>${more ? `<p class="sub">${esc(more)}</p>` : ""}${box}<div class="acts">${acts.map((a) => `<button class="${"main" in a && a.main ? "primary" : "secondary"}" data-act="${esc(a.act)}"${"main" in a && a.main ? " data-saves" : ""}>${esc(a.label)}</button>`).join("")}</div></li>`;
        };
        return `<h2>${esc(t("td_title"))}</h2>${off ? `<p class="sub" role="status">${esc(t("td_offline"))}</p>` : ""}${l.length ? `<ul class="td-list" data-order="fixed" data-why="time_size">${l.map(one).join("")}</ul>` : off ? "" : `<p class="sub">${esc(t("td_none"))}</p>`}`;
    }
    /** Handles this list's own buttons; false when the button was not one of them. */
    act(a) {
        if (!a.startsWith("td:"))
            return false;
        const [, k = "", id = ""] = a.split(":"), me = this.h.me();
        if (k === "done") {
            this.shut();
            this.box = id;
            this.h.draw();
            document.getElementById("f_td_note")?.focus();
            return true;
        }
        if (k === "shut")
            this.shut();
        if (k === "save") {
            const note = this.h.f()["td_note"] ?? "";
            void this.L.finish(me, id, note).then((r) => { if (this.h.me() !== me)
                return; if (r.ok || r.why === "unknown")
                this.shut();
            else
                this.why = r.why === "note" ? "al_need_note" : "td_offline"; this.h.draw(); });
            return true;
        }
        this.h.draw();
        return true;
    }
}
