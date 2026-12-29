/** Friends and family (LynkChat for people, CHAT step 2; account.lynkomni.com/messages): the person's chats with people, requests, groups, take
 *  back, disappearing messages, the numbers to compare, block and report. All rules are in ts/src/peoplechat.ts; messages and the writing line
 *  are the shared chat part's. Until its gates are done it runs only as a practice version with sample people, and it says so. Words: web/people
 *  (prefix pp_); acts and typing carry the host's prefix. */
import { CHAT } from "./chat.generated.js";
import { composerHtml, messageHtml } from "./chatview.js";
import { noticeHtml } from "./errorbox.js";
import { PhDevice, PhPost } from "./peoplechat.js";
import { pkAgain, pkCardHtml, pkField, pkPractice } from "./peoplecards.js";
import { tgrEven, tgrOrderShares, tgrView } from "./peopletogether.js";
import { PEOPLE_CHATS } from "./peoplechats.generated.js";
import { handleFieldHtml } from "./usernames.js";
const PVR = PEOPLE_CHATS, PV_KEEP = { 0: "pp_keep_always", 1: "pp_keep_1", 7: "pp_keep_7", 90: "pp_keep_90" };
const PV_WHY = { person: "pp_w_person", wait_for_yes: "pp_w_wait", answer_first: "pp_w_wait", too_many_new: "pp_w_many", contact: "pp_w_contact", empty: "pp_w_empty", what: "pp_w_empty", amount: "pp_w_amount", item: "pp_w_amount", offline: "pp_w_offline", ref: "pp_w_code", day: "pp_w_day", closed: "pp_w_card", not_yours: "pp_w_card", nothing: "pp_w_card", paid: "pp_w_card", shares: "pp_w_card", long: "pp_w_long", ended: "pp_w_ended" };
const PV_REASON = { spam: "pc_r_spam", scam: "pc_r_scam", abuse: "pc_r_abuse", child_safety: "pp_child", other: "pc_r_other" };
const PV_STEP = { prepared: "trk_prepared", picked_up: "trk_picked_up", at_hub: "trk_at_hub", on_the_way: "trk_on_the_way", out_for_delivery: "trk_out_for_delivery", at_pickup_point: "trk_at_pickup_point", delivered: "trk_delivered" };
const PV_LINE = { joined: "pp_l_joined", left: "pp_l_left", removed: "pp_l_removed", new_device: "pp_l_device", invited: "pp_l_invited" };
const pvEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export class PeopleView {
    c;
    post;
    open = "";
    draft = ""; /** A new card was put in: the host shows the newest of the chat once. */
    jump = false;
    note = null;
    me = null;
    others = [];
    f = {};
    starting = false;
    listed = true;
    sheet = "";
    asking = "";
    form = 0;
    doorNow = null;
    digits = "";
    picked = new Set();
    busy = Promise.resolve(); /** taps still being carried out: told to screen readers, and what the page is still changing */
    working = 0;
    constructor(c, post = new PhPost()) {
        this.c = c;
        this.post = post;
    }
    t = (k, v) => this.c.t(k, v);
    btn(act, word, cls = "secondary", v) { return `<button type="button" class="${cls}" data-act="${pvEsc(this.c.prefix + act)}"><span>${pvEsc(this.t(word, v))}</span></button>`; }
    select(key, word, opts) { const id = `pp-${key}`, now = this.f[key] ?? opts[0]?.[0] ?? ""; return `<label class="field" for="${id}"><span>${pvEsc(this.t(word))}</span><select id="${id}" data-in="${pvEsc(this.c.prefix + key)}">${opts.map(([v, w]) => `<option value="${pvEsc(v)}"${v === now ? " selected" : ""}>${pvEsc(w)}</option>`).join("")}</select></label>`; }
    /** The practice people: one friend, one stranger who asks, one invitation to a group. */
    async start() {
        if (this.starting)
            return this.busy;
        this.starting = true;
        const go = async () => {
            const mine = this.c.me(), names = [mine, "aline.m", "mum.w", "ben.k", "sam.o"], at = this.c.now, d = {};
            for (const n of names) {
                this.post.person(n);
                d[n] = (await PhDevice.open(n, `${n}-1`, this.post, at));
            }
            const me = d[mine], all = Object.values(d), turn = async (n = 2) => { for (let i = 0; i < n; i++)
                for (const x of all)
                    await x.receive(); };
            await d["aline.m"].write(mine, this.t("pp_s_hello"));
            await d["mum.w"].write(mine, this.t("pp_s_mum"));
            await turn(1);
            await me.answer("aline.m", true);
            await me.answer("mum.w", true);
            await turn();
            await me.write("aline.m", this.t("pp_s_yes"));
            await d["ben.k"].write(mine, this.t("pp_s_ben"));
            await turn();
            const g = (await d["mum.w"].group(this.t("pp_s_group"))).id;
            await d["mum.w"].invite(g, mine);
            await turn();
            this.others = all.filter((x) => x !== me);
            this.me = me;
        };
        this.busy = go().then(() => this.c.again());
        return this.busy;
    }
    /** The sample people read what reached them, and somebody new says yes; so every state on the screen is a real one. */
    async others1() { const me = this.me; for (let i = 0; i < 3; i++) {
        for (const o of this.others) {
            await o.receive();
            if (o.chats.get(me.user)?.state === "asks_me")
                await o.answer(me.user, true);
            for (const c of o.chats.values()) {
                if (c.state === "invites_me")
                    await o.join(c.id, true);
                if (c.state === "open")
                    await o.read(c.id);
            }
        }
        await me.receive();
    } }
    run(f, word = "", v) {
        this.working += 1;
        const done = () => { this.working -= 1; this.c.again(); };
        this.busy = this.busy.then(async () => { const me = this.me; if (!me)
            return; const on = this.c.online(); if (on && !me.online)
            await me.back(); me.online = on; const r = await f(me); if (r && !r.ok)
            this.note = { ok: false, text: this.t(PV_WHY[r.why ?? ""] ?? "pp_w_now", v) };
        else if (r && word)
            this.note = { ok: true, text: this.t(word, v) }; if (on)
            await this.others1(); }).catch(() => { this.note = { ok: false, text: this.t("pp_w_now") }; }).then(done);
        return true;
    }
    settled() { return this.busy; }
    html() {
        if (!this.me) {
            void this.start();
            return `<section class="card pp"${this.working ? ' aria-busy="true"' : ""}><h2>${pvEsc(this.t("pp_title"))}</h2><p class="note">${pvEsc(this.t("pp_soon"))}</p></section>`;
        }
        const c = this.me.chats.get(this.open);
        return c && (c.state === "open" || c.state === "asked" || c.state === "left") ? this.chat(c) : this.list();
    }
    told() { const n = this.note; return n ? noticeHtml(this.t, n.ok ? { level: "success", text: n.text } : { level: "error", text: n.text, how: this.t("fd_check_retry") }) : ""; }
    title = (c) => (c.kind === "group" ? c.name : this.c.name(c.id));
    word = (l) => (l.back ? this.t("pp_was_back") : l.kind === "text" || l.kind === "card" ? l.text : this.t(PV_LINE[l.kind], { name: this.c.name(l.kind === "invited" ? l.text : l.by) }));
    list() {
        const all = [...this.me.chats.values()], at = (c) => c.lines.at(-1)?.at ?? 0, ask = all.filter((c) => c.state === "asks_me" || c.state === "invites_me"), rows = all.filter((c) => !ask.includes(c) && !c.blocked).sort((a, b) => at(b) - at(a)), shut = all.filter((c) => c.blocked);
        const asks = ask.map((c) => `<li class="pp-ask"><p><strong>${pvEsc(this.t(c.kind === "group" ? "pp_invites" : "pp_asks", { name: this.c.name(c.kind === "group" ? c.members[0]?.who ?? "" : c.id) }))}</strong></p><p dir="auto">${pvEsc(c.kind === "group" ? c.name : c.lines[0]?.text ?? "")}</p><div class="actions">${this.btn(`yes:${c.id}`, "pp_yes", "primary")}${this.btn(`no:${c.id}`, "pp_no")}</div></li>`).join("");
        const list = rows.map((c) => `<li><button type="button" class="pp-row" data-act="${pvEsc(`${this.c.prefix}open:${c.id}`)}"><span class="pp-pic" aria-hidden="true">${this.c.icon(c.kind === "group" ? "ui-user-plus" : "ui-user")}</span><span class="pp-who"><strong dir="auto">${pvEsc(this.title(c))}</strong><span class="note" dir="auto">${pvEsc(c.state === "asked" ? this.t("pp_waiting", { name: this.c.name(c.id) }) : c.lines.length ? this.word(c.lines.at(-1)) : "")}</span></span></button></li>`).join("");
        const write = `<h3>${pvEsc(this.t("pp_new"))}</h3>${handleFieldHtml({ id: "pp-to", kind: "user", value: this.f["to"] ?? "", label: this.t("pp_to"), attrs: `data-in="${pvEsc(this.c.prefix)}to"` })}<label class="field" for="pp-first"><span>${pvEsc(this.t("ch_write"))}</span><input id="pp-first" maxlength="${PVR.reach.first_message_chars}" autocomplete="off" data-in="${pvEsc(this.c.prefix)}first" value="${pvEsc(this.f["first"] ?? "")}" placeholder="${pvEsc(this.t("pp_hint"))}"></label><p class="note">${pvEsc(this.t("pp_ask_note"))}</p><div class="actions">${this.btn("write", "ch_send", "primary")}</div>`;
        const group = `<h3>${pvEsc(this.t("pp_new_group"))}</h3><label class="field" for="pp-group"><span>${pvEsc(this.t("pp_group_name"))}</span><input id="pp-group" maxlength="80" autocomplete="off" data-in="${pvEsc(this.c.prefix)}group" value="${pvEsc(this.f["group"] ?? "")}" placeholder="${pvEsc(this.t("pp_s_group"))}"></label><div class="actions">${this.btn("group", "pp_new_group")}</div>`;
        return `<section class="card pp"${this.working ? ' aria-busy="true"' : ""} aria-labelledby="pp-h"><h2 id="pp-h">${pvEsc(this.t("pp_title"))}</h2><p class="note">${pvEsc(this.t("pp_soon"))}</p>${this.told()}${asks ? `<ul class="pp-list" role="list" data-order="fixed" data-why="time_size">${asks}</ul>` : ""}${list ? `<ul class="pp-list" role="list" data-order="fixed" data-why="time_size">${list}</ul>` : ""}${shut.length ? `<h3>${pvEsc(this.t("pc_blocked"))}</h3><ul class="pp-list" role="list" data-order="fixed" data-why="time_size">${shut.map((c) => `<li class="pp-shut"><strong dir="auto">${pvEsc(this.title(c))}</strong>${this.btn(`unblock:${c.id}`, "pc_unblock")}</li>`).join("")}</ul>` : ""}</section><section class="card pp pp-forms"><div>${write}</div>${this.byPhone()}<div>${group}</div></section>`;
    }
    byPhone() { const f = this.c.phone; return f ? `<div><h3>${pvEsc(this.t("pp_ph_title"))}</h3>${f.html(this.t("pp_ph_field"))}<p class="note">${pvEsc(this.t("pp_ph_note"))}</p><div class="actions"><button type="button" class="secondary" data-needs-phone="${pvEsc(f.id)}" data-act="${pvEsc(this.c.prefix)}phone"><span>${pvEsc(this.t("pp_ph_send"))}</span></button></div><label class="pp-pick"><input type="checkbox" data-act="${pvEsc(this.c.prefix)}listed"${this.listed ? " checked" : ""}><span>${pvEsc(this.t("pp_ph_find"))}</span></label></div>` : ""; }
    msg(c, l) {
        const mine = l.by === this.me.user, may = mine && !l.back && l.kind === "text" && this.c.now() - l.at <= PVR.messages.take_back_minutes, pick = this.sheet === "report" && !mine && !l.back && l.by === this.about(c);
        const note = `${c.kind === "group" && !mine ? `<span class="ch-note" dir="auto">${pvEsc(this.c.name(l.by))}</span>` : ""}${pick ? `<label class="pp-pick"><input type="checkbox" data-act="${pvEsc(`${this.c.prefix}pick:${l.id}`)}"${this.picked.has(l.id) ? " checked" : ""}><span>${pvEsc(this.t("ch_send"))}</span></label>` : ""}${may ? this.btn(`back:${l.id}`, "pp_back", "linkbtn small") : ""}`;
        return { id: l.id, author: "customer", out: mine, text: this.word(l), at: l.at * 60_000, state: l.state, times: { sent: l.at * 60_000 }, ...(note ? { noteHtml: note } : {}) };
    }
    door() { return (this.doorNow ??= pkPractice(this.c.unit())); }
    seen = (c, id) => { const l = c.lines.find((x) => x.id === id); return l?.card ? tgrView(l.card, l.deeds, this.me.everyone(c), this.door()) : null; };
    look() { const c = this.c; return { t: this.t, esc: pvEsc, act: (a) => c.prefix + a, input: c.prefix, name: c.name, money: c.money, names: c.names, f: this.f, chip: c.chip, step: (x) => this.t(PV_STEP[x] ?? "trk_on_the_way"), day: c.day, practice: true }; }
    card(c, l) { return pkCardHtml(this.seen(c, l.id), this.me.user, c.state === "open" && !c.blocked, this.asking, this.look()); }
    /** The form behind Do something together: which kind first, then only what that kind needs. */
    doing(c) {
        if (this.sheet !== "do")
            return `<div class="actions">${this.btn("do", "pp_do")}</div>`;
        const kinds = ["split", "money", "order", "parcel", "plan"], k = (this.f["kind"] ?? "split"), o = this.look(), others = this.me.everyone(c).filter((w) => w !== this.me.user);
        return `${this.select("kind", "pp_do", kinds.map((x) => [x, this.t(`pp_d_${x}`)]))}${pkField(o, "what", "pp_d_what", this.t("pp_s_group"))}${k === "split" || k === "money" ? pkField(o, "amount", "pp_d_amount", this.c.money(45 * this.c.unit(), this.c.currency()), "decimal") : ""}${k === "money" && others.length > 1 ? this.select("give", "pp_people", others.map((w) => [w, this.c.name(w)])) : ""}${k === "parcel" ? pkField(o, "code", "pp_d_track", "LOSHP-7K2M4Q") : ""}${k === "plan" ? pkField(o, "day", "pp_d_day", "2027-05-14") : ""}<div class="actions">${this.btn("make", "ch_send", "primary")}${this.btn("shut", "ch_cancel")}</div>`;
    }
    about = (c) => (c.kind === "person" ? c.id : this.f["about"] && c.members.some((m) => m.who === this.f["about"]) ? this.f["about"] : c.members.find((m) => m.who !== this.me.user)?.who ?? "");
    chat(c) {
        const me = this.me, group = c.kind === "group", name = this.title(c), who = { name }, view = { id: c.id, kind: "people", title: name, side: "internal", msgs: [], online: this.c.online(), draft: this.draft, draftHint: this.t("pp_hint"), act: this.c.prefix.replace(/:$/, "") };
        const lines = c.lines.map((l) => (l.kind === "text" ? messageHtml(CHAT, this.c, this.msg(c, l), view) : l.kind === "card" && l.card ? this.card(c, l) : `<p class="ch-line"><span dir="auto">${pvEsc(this.word(l))}</span></p>`)).join(""), friends = [...me.chats.values()].filter((x) => x.kind === "person" && x.state === "open" && !c.members.some((m) => m.who === x.id) && !c.invited.has(x.id));
        const admin = c.members.some((m) => m.who === me.user && m.admin), people = group ? `<h3>${pvEsc(this.t("pp_people"))}</h3><ul class="pp-list" role="list" data-order="fixed" data-why="time_size">${c.members.map((m) => `<li class="pp-shut"><span dir="auto">${pvEsc(this.c.name(m.who))}${m.admin ? ` <span class="note">${pvEsc(this.t("pp_admin"))}</span>` : ""}</span>${admin && m.who !== me.user && c.state === "open" ? this.btn(`remove:${m.who}`, "pp_remove") : ""}</li>`).join("")}</ul>${admin && friends.length ? `${this.select("who", "pp_invite", friends.map((x) => [x.id, this.c.name(x.id)]))}<div class="actions">${this.btn("invite", "pp_invite")}</div>` : ""}` : "";
        const keep = c.state === "open" ? this.select("days", "pp_keep", PVR.messages.disappear_days.map((n) => [String(n), this.t(PV_KEEP[n])])) : "", target = this.about(c), them = { name: this.c.name(target) };
        const safety = this.sheet === "safety" ? `<div class="pp-safe" role="status"><p>${pvEsc(this.t("pp_safety_how", them))}</p><p class="pp-digits" dir="ltr">${pvEsc(this.digits)}</p></div>` : "", report = this.sheet === "report" ? `<h3>${pvEsc(this.t("pp_report", them))}</h3>${group && c.members.length > 2 ? this.select("about", "pp_people", c.members.filter((m) => m.who !== me.user).map((m) => [m.who, this.c.name(m.who)])) : ""}${this.select("reason", "pc_report_why", Object.keys(PV_REASON).map((r) => [r, this.t(PV_REASON[r])]))}<p class="note">${pvEsc(this.t("pp_report_pick"))}</p><div class="actions">${this.btn("send_report", "pp_report_send", "primary")}${this.btn("shut", "ch_cancel")}</div>` : "";
        const acts = this.sheet === "report" ? "" : `<div class="actions">${!group && c.state === "open" ? this.btn("safety", "pp_safety") : ""}${!group ? this.btn("block", "pp_block", "secondary", who) : c.state === "open" ? this.btn("leave", "pp_leave") : ""}${target ? this.btn("report", "pp_report", "secondary", them) : ""}</div>`;
        return `<section class="card pp pc-thread" aria-label="${pvEsc(name)}"><button type="button" class="linkbtn pc-back" data-act="${pvEsc(this.c.prefix)}all">${this.c.icon("ui-chevron-right", "ic pc-bk")}<span>${pvEsc(this.t("pc_all"))}</span></button><h2 dir="auto">${pvEsc(name)}</h2>${group ? "" : `<p class="note" dir="ltr">@${pvEsc(c.id)}</p>`}${this.told()}${c.state === "asked" ? `<p class="note">${pvEsc(this.t("pp_waiting", who))}</p>` : ""}<div class="ch-thread" data-kind="people"><div class="ch-msgs" role="log" aria-label="${pvEsc(name)}">${lines}</div>${c.state === "open" && !c.blocked ? composerHtml(this.c, { draft: this.draft, draftHint: this.t("pp_hint"), act: view.act, local: true }) : ""}</div></section>${c.state === "open" && !c.blocked ? `<section class="card pp"${this.working ? ' aria-busy="true"' : ""}>${this.doing(c)}</section>` : ""}<section class="card pp"${this.working ? ' aria-busy="true"' : ""}>${people}${keep}${safety}${report}${acts}</section>`;
    }
    act(a) {
        if (!a.startsWith(this.c.prefix))
            return false;
        const [k = "", ...rest] = a.slice(this.c.prefix.length).split(":"), v = rest.join(":"), me = this.me;
        if (!me)
            return true;
        this.note = null;
        if (k !== "pay")
            this.asking = "";
        const c = me.chats.get(this.open), name = { name: this.c.name(c ? this.about(c) : v) };
        switch (k) {
            case "open":
                this.open = v;
                this.sheet = "";
                this.draft = "";
                this.f["days"] = String(me.chats.get(v)?.days ?? 0);
                delete this.f["about"];
                delete this.f["who"];
                return this.run(async (m) => { await m.read(v); });
            case "all":
                this.open = "";
                this.sheet = "";
                return true;
            case "yes":
            case "no": {
                const x = me.chats.get(v);
                if (!x)
                    return true;
                return this.run(async (m) => { const r = await (x.kind === "group" ? m.join(v, k === "yes") : m.answer(v, k === "yes")); if (k === "yes" && r.ok) {
                    this.open = v;
                    this.f["days"] = String(x.days);
                } return r; });
            }
            case "write": {
                const to = (this.f["to"] ?? "").trim().replace(/^@/, "").toLowerCase(), first = this.f["first"] ?? "";
                return this.run(async (m) => { const r = await m.write(to, first); if (r.ok) {
                    this.f["to"] = "";
                    this.f["first"] = "";
                    this.open = to;
                } return r; }, "", { name: this.c.name(to) });
            }
            case "phone": {
                const n = this.c.phone?.value() ?? "";
                return n ? this.run((m) => m.askNumber(n), "pp_ph_sent") : true;
            }
            case "listed":
                this.listed = !this.listed;
                this.post.byPhone(me.user, this.listed);
                return true;
            case "group": {
                const n = this.f["group"] ?? "";
                return this.run(async (m) => { const r = await m.group(n); if (r.ok) {
                    this.f["group"] = "";
                    this.open = r.id;
                } return r; });
            }
            case "send": {
                const text = this.draft;
                if (!c || !text.trim())
                    return true;
                this.draft = "";
                return this.run((m) => (c.kind === "group" ? m.writeIn(c.id, text) : m.write(c.id, text)), "", name);
            }
            case "back": return c ? this.run((m) => m.takeBack(c.id, v)) : true;
            case "safety": return c ? this.run(async (m) => { this.digits = await m.safety(c.id); this.sheet = "safety"; }) : true;
            case "report":
                this.sheet = "report";
                this.picked.clear();
                return true;
            case "shut":
                this.sheet = "";
                return true;
            case "do":
                this.sheet = "do";
                this.form++;
                for (const x of ["kind", "what", "amount", "give", "code", "day"])
                    delete this.f[x];
                return true;
            case "make": {
                const f = { ...this.f }, form = this.form;
                return c ? this.run((m) => this.make(m, c, f, form)) : true;
            }
            case "pay":
                this.asking = v;
                return true;
            case "paynow": return c ? this.run((m) => m.payPart(c.id, v, this.door())) : true;
            case "cash":
            case "again":
            case "item":
            case "close":
            case "place":
            case "bill":
            case "in":
            case "out":
            case "book":
            case "stop": return c ? this.run((m) => this.deed(m, c, k, rest[0] ?? "", rest.slice(1).join(":"))) : true;
            case "pick":
                if (!this.picked.delete(v))
                    this.picked.add(v);
                return true;
            case "send_report": {
                if (!c)
                    return true;
                const r = me.report(c.id, this.about(c), (this.f["reason"] ?? "spam"), [...this.picked]);
                this.sheet = "";
                if (r.ok) {
                    this.note = { ok: true, text: this.t("pp_reported", name) };
                    if (c.kind === "person")
                        this.open = "";
                }
                else
                    this.note = { ok: false, text: this.t("pp_w_now") };
                return true;
            }
            case "block":
                if (c) {
                    me.block(c.id, true);
                    this.open = "";
                }
                return true;
            case "unblock":
                me.block(v, false);
                return true;
            case "invite": {
                const f = this.f["who"] ?? [...me.chats.values()].find((x) => x.kind === "person" && x.state === "open" && !c?.members.some((m) => m.who === x.id) && !c?.invited.has(x.id))?.id ?? "";
                delete this.f["who"];
                return c ? this.run((m) => m.invite(c.id, f), "", { name: this.c.name(f) }) : true;
            }
            case "remove": return c ? this.run((m) => m.remove(c.id, v)) : true;
            case "leave": return c ? this.run((m) => m.leave(c.id)) : true;
            default: return true;
        }
    }
    /** f: what the form held when Send was pressed; a form opened meanwhile is neither read nor closed. */
    async make(m, c, f, form) {
        const k = (f["kind"] ?? "split"), what = f["what"] ?? "", currency = this.c.currency(), total = k === "split" || k === "money" ? this.c.parse(f["amount"] ?? "") : 0;
        if (!what.trim())
            return { ok: false, why: "what" };
        if (total === null)
            return { ok: false, why: "amount" };
        const all = m.everyone(c), others = all.filter((w) => w !== m.user);
        const r = k === "split" ? await m.put(c.id, { kind: k, what, currency, total, shares: tgrEven(total, all) ?? {} }) : k === "money" ? await m.sendMoney(c.id, { what, currency, total, to: f["give"] ?? others[0] ?? "" }, this.door()) : k === "order" ? await m.put(c.id, { kind: k, what, currency }) : k === "parcel" ? await m.put(c.id, { kind: k, what, ref: (f["code"] ?? "").trim() }) : await m.put(c.id, { kind: k, what, currency, ...(f["day"]?.trim() ? { day: f["day"].trim() } : {}) });
        if (r.ok) {
            if (form === this.form)
                this.sheet = "";
            this.jump = true;
        }
        return r;
    }
    async deed(m, c, k, id, who) {
        const v = this.seen(c, id), door = this.door(), go = (d) => m.doOn(c.id, id, d, door);
        if (!v)
            return { ok: false, why: "nothing" };
        switch (k) {
            case "cash": {
                const p = v.parts.find((x) => x.who === who);
                return go({ do: "cash", from: who, minor: p?.share ?? 0 });
            }
            case "again": {
                const s = pkAgain(v);
                return s ? go({ do: "shares", total: v.total, shares: s }) : { ok: false, why: "nothing" };
            }
            case "item": {
                const name = this.f[`iname:${id}`] ?? "", each = this.c.parse(this.f[`iprice:${id}`] ?? ""), count = Number((this.f[`icount:${id}`] ?? "").trim() || "1");
                if (!name.trim())
                    return { ok: false, why: "empty" };
                if (each === null)
                    return { ok: false, why: "amount" };
                const r = await go({ do: "item", item: { id: `${m.user}-${v.items.length + v.late.length + 1}-${this.c.now()}-${name.trim().toLowerCase()}`, name: name.trim(), each, count } });
                if (r.ok)
                    for (const x of ["iname", "iprice", "icount"])
                        delete this.f[`${x}:${id}`];
                return r;
            }
            case "close": return go({ do: "close", items: v.items.map((i) => i.deed) });
            case "place": {
                const o = m.online ? await door.place(v) : null;
                return o ? go({ do: "ordered", ...o }) : { ok: false, why: "offline" };
            }
            case "book": {
                const o = m.online ? await door.book(v) : null;
                return o ? go({ do: "booked", ...o, people: v.yes }) : { ok: false, why: "offline" };
            }
            case "bill": {
                const shares = v.card.kind === "order" ? tgrOrderShares(v) : tgrEven(v.total, v.booked.filter((w) => !v.dropped.includes(w)));
                return shares ? m.put(c.id, { kind: "split", what: v.card.what, currency: v.card.currency, total: v.total, shares }).then((r) => { this.jump = r.ok; return r; }) : { ok: false, why: "nothing" };
            }
            case "in":
            case "out": return go({ do: "answer", yes: k === "in" });
            default: return go({ do: "stop" });
        }
    }
    /** Typing; true when the screen has to be drawn again (a choice was made). */
    input(key, value) { const k = key.slice(this.c.prefix.length); if (key === "chat") {
        this.draft = value;
        return false;
    } this.f[k] = value; if (k === "days") {
        const c = this.me?.chats.get(this.open);
        if (c)
            void this.run((m) => m.keepFor(c.id, Number(value)));
    } if (k === "kind")
        return true; if (k === "about") {
        this.picked.clear();
        return true;
    } return false; }
}
