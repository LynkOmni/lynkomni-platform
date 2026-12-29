/** Open chat and LynkRian's screens (owner, 25 December 2026): the talk, a person's chats, what was used, the owner's choices, drafts and the
 *  hard questions, for every host. All rules come from the engines (rianzap, rianchoice, rianchat, rian); this file only draws and passes on
 *  taps. No DOM: html() returns a string, the host binds data-act (prefix rn:) and data-in (rn:) and redraws on change(). Words: web/rian (rn_).
 *  A model is a function that gives pieces of text; the host hands in the ones that answer now. */
import { copyIconHtml } from "./copyfield.js";
import { RIAN_CHAT } from "./rianchat.generated.js";
import { RIAN_CHOICE } from "./rianchoice.generated.js";
import { RIAN_ZAP } from "./rianzap.generated.js";
import { rcChoose, rcControl, rcCount, rcMeter } from "./rianchoice.js";
import { rhAgain, rhChange, rhDelete, rhFile, rhFinish, rhHistory, rhNew, rhPrompt, rhRename, rhSay, rhStop, rhTurnInto, rhWrite, rhWriting } from "./rianchat.js";
import { rzAsk, rzOwnDecide, rzOwnEntries, rzOwnPropose, rzTasksFor, rzTaskSave } from "./rianzap.js";
import { rsTopic } from "./riansafe.js";
import { rwTell } from "./riantrades.js";
import { rpText, rpToCheck } from "./rianphoto.js";
import { RIAN_PHOTO } from "./rianphoto.generated.js";
import { ReadAloud, easyAct, easyHtml, easyReading, readAloudNote } from "./readaloud.js";
import { RJ_SECONDS, rjLookAt, rjMayHear } from "./rianspeech.js";
import { RgView } from "./riandigestview.js";
import { RvCompare } from "./riancompareview.js";
import { RkTask, rkCan } from "./riantaskview.js";
import { rzIndex, rzWords } from "./rianfind.js";
import { riAnswer, riAskModel, riNewPack, riNumbersIn, riPlain, riPreview, riStart, riStop, riTake } from "./rian.js";
import { esc } from "./shell.js";
const RN_ROLES = ["manager", "cashier", "stock_staff", "accountant"], RN_SUBJECTS = ["chat", "write", "ideas", "translate", "study", "document"];
/** The line of a paper a figure stands on, to show beside it. */
const rnLine = (text, value) => { const lines = text.split("\n"); return lines.find((l) => riNumbersIn(l).some((v) => riPlain(v) === value)) ?? lines[0]; };
/** An example for each field of a draft that takes words. */
const RN_HINT = { customer: "rn_h_name", who: "rn_h_name", supplier: "rn_h_supplier", what: "rn_task_chase_late" };
export class RianView {
    h;
    screen = "chat";
    chat;
    text = "";
    search = "";
    onlyHere = false;
    note = "";
    ask = "";
    typed = "";
    keeping = -1;
    share = false;
    changing = null;
    showing = {};
    draft = null;
    later = [];
    task = null;
    pair;
    digest;
    aloud;
    crux = { q: "", docs: "", job: null, step: "ask", why: null };
    mic = "";
    heard = [];
    sound = null;
    micEnd = null;
    beside = new Map();
    pack;
    n = 0;
    halt = false;
    cruxPack = riNewPack("crux_30");
    constructor(h) {
        this.h = h;
        this.pack = rzIndex(h.pack);
        this.pair = new RvCompare({ ...h, pickFile: (got) => this.pick(got) });
        this.digest = new RgView({ ...h, pickFile: (got) => this.pick(got), pick: (pages) => this.reader(pages) });
        this.aloud = new ReadAloud(() => h.change(), h.voice);
        this.chat = this.fresh(true);
    }
    // ---- the talk ----
    fresh(kept) { let id; do {
        id = `chat-${++this.n}`;
    } while (Object.hasOwn(this.h.stores.chats, id)); return rhNew(id, this.h.me.id, this.h.day(), kept); }
    side(n = this.chat.turns.length - 1) { const k = `${this.chat.id}|${n}`, held = this.beside.get(k) ?? { zap: null, why: null, next: [], back: false, tried: [] }; this.beside.set(k, held); return held; }
    nowOf() { const n = this.h.now(); return { ...n, plan: this.h.plan, rules: this.h.rules, person: this.h.me, only_here: this.onlyHere, used: { volt_day: this.h.meter.volt_day, crux_month: this.h.meter.crux_month }, pack: this.h.meter.pack }; }
    kind() { return this.chat.files.length ? "document" : "chat"; }
    last() { return this.chat.turns[this.chat.turns.length - 1]; }
    question() { for (let i = this.chat.turns.length - 1; i >= 0; i--) {
        const t = this.chat.turns[i];
        if (t.who === "person")
            return t.text;
    } return ""; }
    async send(text) {
        const said = this.changing === null ? rhSay(this.chat, text, this.h.day(), this.h.me.adult, this.h.flags(text)) : rhChange(this.chat, this.changing, text, this.h.day(), this.h.me.adult, this.h.flags(text));
        this.heard = [];
        this.note = said.ok ? "" : this.h.t(`rn_why_${said.why}`);
        if (!said.ok) {
            this.h.change();
            return;
        }
        this.text = "";
        this.ask = "";
        this.draft = null;
        this.task = null;
        this.changing = null;
        this.showing = {};
        if (this.chat.kept)
            this.h.stores.chats[this.chat.id] = this.chat;
        this.h.me.today++;
        if (said.help) {
            this.h.change();
            return;
        }
        await this.reply([], false, false);
    }
    /** skipZap: the person saw Zap's choices and wants the model. */
    async reply(unsure, skipZap, askedBack) {
        const h = this.h, q = this.question(), at = this.chat.turns.length - 1, b = this.side(at), n = h.now(), zap = rzAsk(q, rzIndex(rzOwnEntries(h.own)), rzIndex(h.business()), this.pack, { ai: true, online: n.online, tasks: true });
        Object.assign(b, { zap: null, why: null, next: zap.next, back: false, tried: unsure });
        const subject = this.kind() === "document" || h.records(q).length || /\p{N}/u.test(q) ? "records" : "ideas";
        if (!skipZap && !unsure.length && zap.kind !== "none") {
            b.zap = zap;
            const t = this.last();
            t.state = "done";
            t.model = "zap";
            t.place = "device";
            t.check = "checked";
            if (zap.kind === "sure")
                t.text = zap.a;
            h.change();
            return;
        }
        const pick = rcChoose({ zap: "none", kind: this.kind(), pages: this.chat.files.reduce((s, f) => s + Math.ceil(f.passages.join("").length / 3000), 0), lang: h.lang, country: h.country, clear: rzWords(q).length > 1, asked_back: askedBack || this.chat.turns.length > 2, unsure, crux: false }, this.nowOf());
        const model = pick.model === "flex" || pick.model === "volt" ? h.models[pick.model] : undefined;
        if (pick.do !== "answer" || !model) {
            const t = this.last();
            t.state = "done";
            t.check = "checked";
            b.back = pick.do === "ask_back";
            b.why = pick.do === "stop" ? pick.why : pick.do === "answer" ? "busy" : null;
            h.change();
            return;
        }
        this.halt = false;
        const records = h.records(q), chat = this.chat, turn = this.last(), mine = () => !this.halt && chat.turns[chat.turns.length - 1] === turn;
        h.change();
        try {
            for await (const piece of model(rhPrompt(chat, h.langName, records, undefined, rwTell(h.trade, h.lang, (x) => h.t(`rn_w_${x}`))), () => !mine())) {
                if (!mine() || !rhWrite(chat, piece, subject, records))
                    break;
                h.change();
            }
        }
        catch {
            b.why = "machine";
            rhStop(chat);
        }
        if (chat.turns[chat.turns.length - 1] !== turn)
            return;
        const r = rhFinish(chat, subject, pick.model, pick.place, records);
        if (pick.counts)
            rcCount(h.meter, h.plan, `${chat.id}|${at}|${turn.before.length}`, pick.model, r.answered, h.day());
        h.change();
    }
    /** The last answer once more in simpler words: a question of its own, so the first answer stays beside it and every figure is checked again. */
    async simpler() {
        if (rhWriting(this.chat) || !this.last()?.text)
            return;
        const said = rhSay(this.chat, this.h.t("rn_simpler"), this.h.day(), this.h.me.adult, []);
        if (!said.ok) {
            this.note = this.h.t(`rn_why_${said.why}`);
            return;
        }
        this.ask = "";
        this.draft = null;
        this.aloud.stop();
        this.h.me.today++;
        await this.reply([], true, true);
    }
    open(id) { const c = this.h.stores.chats[id]; if (c && c.by === this.h.me.id) {
        this.leave();
        this.chat = c;
        this.screen = "chat";
    } }
    leave() { this.halt = true; this.micDrop(); this.heard = []; this.digest.leave(); this.aloud.stop(); if (rhWriting(this.chat))
        rhStop(this.chat); this.note = ""; this.ask = ""; this.draft = null; this.task = null; this.changing = null; this.showing = {}; }
    // ---- hard questions ----
    docs() { return this.crux.docs.trim() ? [{ name: this.h.t("rn_crux_docs"), text: this.crux.docs }] : []; }
    onServer() { return this.h.cruxPlace() === "lynkomni_server"; }
    cruxLeft() { return Math.max(0, RIAN_CHOICE.plans[this.h.plan].crux_month - this.h.meter.crux_month) + this.h.meter.pack; }
    async work() {
        const h = this.h, x = this.crux, ask = h.models.crux, job = riStart(x.q, this.docs(), h.cruxPlace(), { pack: this.cruxPack });
        if (!job.ok || !ask) {
            x.why = job.ok ? "busy" : job.why;
            h.change();
            return;
        }
        x.job = job;
        x.step = "work";
        h.change();
        try {
            for (let p = riAskModel(job); p && x.job === job; p = riAskModel(job)) {
                riTake(job, await ask(p));
                h.change();
            }
        }
        catch {
            riStop(job);
            x.why = "machine";
        }
        if (x.job !== job)
            return;
        x.step = "done";
        const got = riAnswer(job).asks.some((a) => a.outcome === "answered" || a.outcome === "not_in_documents") || job.state === "stopped" && x.why === null;
        if (this.onServer())
            rcCount(h.meter, h.plan, `crux-${++this.n}`, "crux", got, h.day());
        h.change();
    }
    /** The model that reads a long document, chosen and counted like any other question. */
    reader(pages) {
        const h = this.h, p = rcChoose({ zap: "none", kind: "document", pages, lang: h.lang, country: h.country, clear: true, asked_back: true, unsure: [], crux: false }, this.nowOf()), model = p.model === "flex" || p.model === "volt" ? h.models[p.model] : undefined;
        if (p.do !== "answer" || !model)
            return { why: p.why ?? "busy" };
        return { model: async (x, stop) => { let out = ""; for await (const piece of model({ system: x.system, messages: [{ role: "user", content: x.user }] }, stop)) {
                if (stop())
                    break;
                out += piece;
            } return out; }, done: (answered) => { if (p.counts)
                rcCount(h.meter, h.plan, `digest-${++this.n}`, p.model, answered, h.day()); } };
    }
    // ---- a photo or a scan ----
    /** A figure in a photo that may be misread is typed by the person first; what stays empty is not used. */
    photo = null;
    pick(got) {
        this.h.pickFile((name, f) => { if (!f.ok || !f.photo)
            return got(name, f); if (!rpToCheck(f.photo).length)
            return got(name, { ...f, text: rpText(f.photo, {}) }); this.photo = { name, file: f, rows: f.photo, answers: {}, got }; this.h.change(); });
    }
    photoHtml() {
        const p = this.photo, t = this.h.t;
        return `<section class="rn-card"><h3>${esc(t("rn_ph_title"))}</h3><p class="rn-dim">${esc(t("rn_ph_lead"))}</p>${rpToCheck(p.rows).map(([r, i]) => `<div class="rn-seen"><p dir="auto">${p.rows[r].map((w, n) => n === i ? `<mark>${esc(w.text)}</mark>` : esc(w.why === "check" ? RIAN_PHOTO.unread : w.text)).join(" ")}</p>${this.field(`ph:${r}.${i}`, t("rn_ph_saw", { n: p.rows[r][i].text }), "0", p.answers[`${r}.${i}`] ?? "", { mode: "decimal" })}</div>`).join("")}<div class="rn-row">${this.b("photouse", "rn_ph_use", { cls: "rn-go" })}${this.b("photono", "rn_back", { cls: "rn-plain" })}</div></section>`;
    }
    // ---- taps ----
    act(a) {
        if (!a.startsWith("rn:"))
            return false;
        const h = this.h, [, k, x = ""] = /^rn:(\w+)(?::(.*))?$/s.exec(a) ?? [], t = h.t;
        if (k === "send")
            void this.send(this.text);
        else if (k === "say")
            void this.send(x);
        else if (k === "stop") {
            this.halt = true;
            rhStop(this.chat);
            if (this.crux.job && this.crux.step === "work")
                riStop(this.crux.job);
        }
        else if (k === "again") {
            const tried = this.side().tried;
            if (rhAgain(this.chat)) {
                this.showing = {};
                void this.reply(tried, true, true);
            }
        }
        else if (k === "bigger") {
            const p = this.last().model;
            if (rhAgain(this.chat))
                void this.reply(p ? [p] : ["flex"], true, true);
        }
        else if (k === "ai") {
            if (rhAgain(this.chat))
                void this.reply([], true, true);
        }
        else if (k === "pick") {
            const o = this.side().zap?.options.find((o) => o.id === x), all = [...rzOwnEntries(h.own), ...h.business(), ...h.pack], e = o && all.find((e) => e.id === x);
            if (o && e) {
                const l = this.last();
                l.text = e.a ?? "";
                this.side().zap = { kind: e.a === null ? "sign_in" : "sure", from: o.from, id: e.id, q: o.q, a: e.a, source: e.source, options: [], next: this.side().next };
            }
        }
        else if (k === "keep") {
            const q = this.question();
            if (q && !this.later.includes(q))
                this.later.push(q);
            this.note = t("rn_kept_later");
        }
        else if (k === "person")
            h.person();
        else if (k === "help")
            h.help();
        else if (k === "change") {
            const l = this.chat.turns[Number(x)];
            if (l?.who === "person" && !rhWriting(this.chat)) {
                this.changing = Number(x);
                this.text = l.text;
            }
        }
        else if (k === "nochange") {
            this.changing = null;
            this.text = "";
        }
        else if (k === "version") {
            const [n, v] = x.split(".").map(Number);
            this.showing[n] = v;
        }
        else if (k === "new" || k === "private") {
            this.leave();
            this.chat = this.fresh(k === "new");
            this.text = "";
            this.screen = "chat";
        }
        else if (k === "own") {
            if (h.me.role === "owner")
                h.shop?.act(x);
        }
        else if (k === "go") {
            h.shop?.leave();
            this.screen = x;
            this.note = "";
            this.ask = "";
        }
        else if (k === "open")
            this.open(x);
        else if (k === "ask") {
            this.ask = this.ask === x ? "" : x;
            this.typed = x === "title" ? this.chat.title : "";
        }
        else if (k === "rename") {
            if (rhRename(this.chat, h.me.id, this.typed))
                this.ask = "";
        }
        else if (k === "delete") {
            this.leave();
            rhDelete(h.stores, this.chat.id, h.me.id);
            this.chat = this.fresh(true);
            this.screen = "chat";
        }
        else if (k === "wrong") {
            const l = this.side(), r = rzOwnPropose(h.own, h.me.id, l.zap?.q ?? this.question(), this.typed, h.day(), l.zap?.id ?? null);
            if (r.ok) {
                if (h.me.role === "owner")
                    rzOwnDecide(h.own, h.me.id, "owner", r.id, true);
                this.ask = "";
                this.note = t("rn_wrong_sent");
            }
            else
                this.note = t("rn_why_empty");
        }
        else if (k === "dg")
            this.digest.act(x);
        else if (k === "photouse") {
            const p = this.photo;
            this.photo = null;
            if (p)
                p.got(p.name, { ...p.file, text: rpText(p.rows, p.answers) });
        }
        else if (k === "photono")
            this.photo = null;
        else if (k === "mic") {
            if (this.mic === "on")
                void this.micStop();
            else if (!this.mic)
                void this.micStart();
        }
        else if (k === "micdrop")
            this.micDrop();
        else if (k === "file")
            this.pick((name, f) => { if (!f.ok) {
                this.note = t(`rn_doc_${f.why}`);
                h.change();
                return;
            } const r = rhFile(this.chat, name, f.text); this.note = r.ok ? t(r.left_out ? "rn_file_part" : "rn_file_added", { name }) : t(r.why === "orders" ? "rn_file_bad" : r.why === "too_many" ? "rn_file_many" : "rn_file_empty", { n: RIAN_CHAT.files.max }); if (r.ok && f.left_out)
                this.note += ` ${t("rn_doc_part", { n: f.pages })}`; h.change(); });
        else if (k === "cruxfile")
            this.pick((name, f) => { if (f.ok) {
                const own = this.crux.docs.trim();
                this.crux.docs = `${own ? `${own}\n\n` : ""}${name}\n${f.text}`;
                this.crux.why = null;
                this.note = f.left_out ? t("rn_doc_part", { n: f.pages }) : "";
            }
            else
                this.note = t(`rn_doc_${f.why}`); h.change(); });
        else if (k === "into") {
            const kind = x, said = this.chat.turns.filter((l) => l.who === "person").map((l) => l.text).join("\n"), d = rhTurnInto(this.chat, kind, h.offer(kind, said), {});
            this.draft = { kind, saved: false, fields: Object.fromEntries(Object.keys(RIAN_ZAP.forms.kinds[kind]).map((f) => [f, d.fields[f]?.value ?? ""])) };
            this.ask = "";
        }
        else if (k === "task")
            this.startTask(x);
        else if (k === "read") {
            const [i, v] = x.split(".").map(Number), l = this.chat.turns[i];
            if (l?.who === "assistant") {
                this.aloud.press(x, [...l.before, l.text][v] ?? "", h.lang);
                return true;
            }
        }
        else if (k === "easy")
            easyAct("ra-easy");
        else if (k === "save") {
            const l = this.chat.turns[Number(x)];
            if (l?.who === "person") {
                this.ask = "save";
                this.keeping = Number(x);
                this.typed = Array.from(l.text.replace(/\s+/g, " ")).slice(0, 40).join("").trim();
                this.share = false;
                this.note = "";
            }
        }
        else if (k === "share")
            this.share = !this.share;
        else if (k === "saveit") {
            const l = this.chat.turns[this.keeping], r = l?.who === "person" ? rzTaskSave(this.saved(), h.plan, h.me.id, this.typed, l.text, this.share && !this.alone) : null;
            if (r?.ok) {
                this.ask = "";
                this.note = t("rn_file_added", { name: this.typed.trim() });
            }
            else if (r)
                this.note = t(r.why === "plan_full" ? "rn_ts_full" : r.why === "same_title" ? "rn_ts_same" : "rn_why_empty", { n: String(RIAN_ZAP.tasks.saved[h.plan] ?? "") });
        }
        else if (k === "mine") {
            const s = this.saved()[Number(x)];
            if (s && (s.shared || s.by === h.me.id))
                void this.send(s.ask);
        }
        else if (k === "unsave") {
            const all = this.saved(), s = all[Number(x)];
            if (s && (s.by === h.me.id || h.me.role === "owner"))
                all.splice(Number(x), 1);
        }
        else if (k === "simpler")
            void this.simpler();
        else if (k === "cmp")
            this.pair.act(x);
        else if (k === "tk") {
            if (x === "close")
                this.task = null;
            else
                this.task?.act(x);
        }
        else if (k === "nodraft")
            this.draft = null;
        else if (k === "confirm") {
            const d = this.draft;
            if (d && Object.values(d.fields).every((v) => v.trim())) {
                d.saved = true;
                h.onDraft({ kind: d.kind, fields: { ...d.fields } });
            }
        }
        else if (k === "here")
            this.onlyHere = !this.onlyHere;
        else if (k === "on")
            rcControl(h.rules, h.plan, h.me.role, "on", h.rules.on === false);
        else if (k === "role" || k === "subject") {
            const name = k === "role" ? "roles_off" : "subjects_off", had = h.rules[name] ?? [];
            rcControl(h.rules, h.plan, h.me.role, name, had.includes(x) ? had.filter((v) => v !== x) : [...had, x]);
        }
        else if (k === "see") {
            this.crux.why = null;
            const p = riPreview(this.crux.q, this.docs(), "business_computer");
            if (!p.ok)
                this.crux.why = p.why;
            else if (this.onServer() && !this.cruxLeft())
                this.crux.why = RIAN_CHOICE.plans[h.plan].crux_month ? "month_used" : "plan";
            else
                this.crux.step = "see";
        }
        else if (k === "start") {
            this.cruxPack = riNewPack("crux_30");
            void this.work();
        }
        else if (k === "cruxnew") {
            this.crux = { ...this.crux, q: "", job: null, step: "ask", why: null };
        }
        h.change();
        return true;
    }
    kept = [];
    saved() { return this.h.saved ?? this.kept; }
    /** A quick start: worked out from the records when they are there, a form for a new invoice or booking, else asked like any question. */
    startTask(kind) {
        const h = this.h, form = kind === "new_invoice" ? "invoice" : kind === "new_booking" ? "booking" : null;
        this.task = null;
        this.draft = null;
        if (form)
            this.draft = { kind: form, saved: false, fields: Object.fromEntries(Object.keys(RIAN_ZAP.forms.kinds[form]).map((f) => [f, ""])) };
        else if (h.tasks && rkCan(kind, { tasks: h.tasks }))
            this.task = new RkTask({ ...h, tasks: h.tasks }, kind);
        else
            void this.send(h.t(`rn_task_${kind}`));
    }
    /** Typing never redraws the box being typed in; true when the host should draw again. */
    input(name, value) {
        if (name === "rn:text") {
            this.text = value;
            return false;
        }
        if (name === "rn:typed") {
            this.typed = value;
            return false;
        }
        if (name === "rn:cruxq") {
            this.crux.q = value;
            return false;
        }
        if (name === "rn:cruxdocs") {
            this.crux.docs = value;
            return false;
        }
        if (name.startsWith("rn:tk") && this.task)
            return this.task.input(name.slice(3), value);
        if (name.startsWith("rn:cmp")) {
            this.pair.input(name.slice(3), value);
            return false;
        }
        if (name.startsWith("rn:ph:") && this.photo) {
            this.photo.answers[name.slice(6)] = value;
            return false;
        }
        if (name.startsWith("rn:own:")) {
            if (this.h.me.role === "owner")
                this.h.shop?.input(name.slice(7), value);
            return false;
        }
        if (name === "rn:search") {
            this.search = value;
            return true;
        }
        if (name === "rn:limit") {
            const v = value.trim();
            rcControl(this.h.rules, this.h.plan, this.h.me.role, "person_day", v === "" ? null : /^[0-9]{1,5}$/.test(v) ? Number(v) : NaN);
            return false;
        }
        if (name.startsWith("rn:f:") && this.draft) {
            this.draft.fields[name.slice(5)] = value;
            return false;
        }
        return false;
    }
    // ---- drawing ----
    /** A person's own chat, outside any business: no team, no drafts for a business, nobody to send a correction to. */
    get alone() { return this.h.me.role === "person"; }
    b(act, word, o = {}) { return `<button type="button" class="${o.cls ?? ""}" data-act="rn:${esc(act)}"${o.off ? " disabled" : ""}${o.pressed === undefined ? "" : ` aria-pressed="${o.pressed}"`}>${o.icon ? this.ic(o.icon) : ""}<span>${esc(this.h.t(word, o.vars))}</span></button>`; }
    ic(id) { return `<span class="ic" aria-hidden="true">${this.h.icon(id)}</span>`; }
    iconB(act, icon, word, cls = "") { return `<button type="button" class="rn-icon ${cls}" data-act="rn:${act}" aria-label="${esc(this.h.t(word))}" title="${esc(this.h.t(word))}">${this.ic(icon)}</button>`; }
    say(text, cls = "", icon = "ui-info") { return `<p class="rn-note ${cls}" role="status">${this.ic(icon)}<span>${esc(text)}</span></p>`; }
    field(name, word, hint, value, o = {}) {
        const id = o.id ?? "rn-" + name.replace(/\W/g, "-"), at = `data-in="rn:${name}" autocomplete="off"${o.off ? ' disabled data-why="shown"' : ""}`, example = esc(hint);
        return `<div class="rn-field${o.need ? " need" : ""}"><label for="${id}">${esc(word)}</label>${o.area ? `<textarea id="${id}" ${at} placeholder="${example}" rows="${o.area}" data-draft="rn-${name}">${esc(value)}</textarea>` : `<input id="${id}" ${at} placeholder="${example}" value="${esc(value)}"${o.mode ? ` inputmode="${o.mode}"` : ""}>`}</div>`;
    }
    html() {
        const t = this.h.t, s = this.screen, wide = this.sideHtml();
        return `<div class="rn"><header class="rn-head">${s === "chat" ? this.h.picture("header") : this.iconB("go:chat", "ui-arrow-left", "rn_back")}<div class="rn-name"><strong>${esc(s === "chat" ? "LynkAssist" : s === "own" ? this.h.shop?.title ?? "" : t(s === "history" ? "rn_open_history" : s === "use" ? "rn_open_use" : s === "controls" ? "rn_controls" : s === "compare" ? "rn_cmp" : s === "digest" ? "rn_dg" : "rn_crux"))}</strong>${s === "chat" ? `<span>${esc(t("ch_id_not_person"))}</span>` : ""}</div>
      ${s === "chat" ? this.iconB("go:history", "ui-clock", "rn_open_history", "rn-only-small") + this.iconB("new", "ui-plus", "rn_new", "rn-only-small") + this.iconB("go:use", "ui-settings", "rn_open_use", "rn-only-wide") : ""}</header>
      <div class="rn-main"><aside class="rn-side" aria-label="${esc(t("rn_open_history"))}">${wide}</aside>${this.photo ? `<div class="rn-page"><div class="rn-in">${this.photoHtml()}</div></div>` : s === "chat" ? this.talkHtml() : `<div class="rn-page"><div class="rn-in">${s === "history" ? wide + this.b("go:use", "rn_open_use", { icon: "ui-settings" }) : s === "use" ? this.useHtml() : s === "own" ? this.ownHtml() : s === "controls" ? this.controlsHtml() : s === "compare" ? this.pair.html() : s === "digest" ? this.digest.html() : this.cruxHtml()}</div></div>`}</div></div>`;
    }
    sideHtml() {
        const t = this.h.t, all = rhHistory(this.h.stores.chats, this.h.me.id, this.h.plan, this.h.day()), found = rhHistory(this.h.stores.chats, this.h.me.id, this.h.plan, this.h.day(), this.search), id = this.screen === "history" ? "rn-search" : "rn-search-side";
        return `<div class="rn-row">${this.b("new", "rn_new", { icon: "ui-plus", cls: "rn-go" })}${this.b("private", "rn_private", { cls: "rn-plain" })}</div>${all.length ? this.field("search", t("rn_search"), t("rn_search_hint"), this.search, { id }) : ""}
      ${found.length ? `<ul class="rn-list" data-order="fixed" data-why="time_size">${found.map((c) => `<li><button type="button" data-act="rn:open:${esc(c.id)}"${c.id === this.chat.id ? ' aria-current="true"' : ""}><span>${esc(c.title)}</span><time datetime="${c.day}">${esc(this.h.dayText(c.day))}</time></button></li>`).join("")}</ul>` : `<p class="rn-dim">${esc(t(all.length ? "rn_none_found" : "rn_no_chats"))}</p>`}`;
    }
    // ---- speaking instead of typing ----
    get micShown() { return !!this.h.ear && rjMayHear(this.h.lang); }
    async micStart() {
        this.mic = "ask";
        const s = await this.h.ear.listen();
        if (!s) {
            this.mic = "";
            this.note = this.h.t("rn_mic_none");
            this.h.change();
            return;
        }
        this.sound = s;
        this.mic = "on";
        this.note = "";
        this.heard = [];
        this.micEnd = setTimeout(() => void this.micStop(), RJ_SECONDS * 1000);
        this.h.change();
    }
    micDrop() { if (this.micEnd)
        clearTimeout(this.micEnd); this.sound?.drop(); this.sound = null; this.mic = ""; }
    /** What was heard goes into the box for the person to read; it is never sent by itself. */
    async micStop() {
        const s = this.sound;
        if (!s || this.mic !== "on")
            return;
        if (this.micEnd)
            clearTimeout(this.micEnd);
        this.sound = null;
        this.mic = "work";
        this.h.change();
        const r = await this.h.ear.hear(await s.stop(), this.h.lang).catch(() => ({ ok: false, text: "" })), said = r.ok ? (r.text ?? "").trim() : "";
        this.mic = "";
        if (said) {
            this.text = this.text.trim() ? `${this.text.trim()} ${said}` : said;
            this.heard = rjLookAt(said).map(([a, b]) => said.slice(a, b));
        }
        else
            this.note = this.h.t("rn_mic_no");
        this.h.change();
    }
    micHtml() {
        const t = this.h.t;
        if (this.mic === "on")
            return `<div class="rn-row">${this.say(t("rn_mic_on"), "", "ui-mic")}${this.b("micdrop", "rn_back", { cls: "rn-plain" })}</div>`;
        if (this.mic === "work")
            return this.say(t("rn_mic_work"), "", "ui-mic");
        return this.heard.length && this.text ? this.say(t("rn_mic_check", { list: this.heard.join(" · ") })) : "";
    }
    talkHtml() {
        const t = this.h.t, c = this.chat, empty = !c.turns.length, busy = rhWriting(c), tasks = rzTasksFor(this.h.trade, this.h.me.role, this.h.canRead).slice(0, 6);
        const hello = `<div class="rn-hello"><h2>${esc(t("rn_welcome"))}</h2><p class="rn-dim">${esc(t("rn_welcome_note"))}</p></div>${this.alone ? "" : `<div class="rn-field"><span class="rn-lab">${esc(t("rn_tasks"))}</span><div class="rn-chips" data-order="fixed" data-why="most_used">${tasks.map((k) => `<button type="button" class="rn-chip" data-act="rn:task:${k}">${esc(t(`rn_task_${k}`))}</button>`).join("")}${this.b("go:crux", "rn_crux", { cls: "rn-chip", icon: "ui-doc" })}</div></div>`}${this.savedHtml()}<div class="rn-chips">${this.b("go:digest", "rn_dg", { cls: "rn-chip", icon: "ui-doc" })}${this.b("go:compare", "rn_cmp", { cls: "rn-chip", icon: "ui-doc" })}</div>`;
        const top = `${c.kept ? "" : this.say(t("rn_not_kept"), "", "ui-lock")}${this.onlyHere ? this.say(t("rn_only_here_note"), "", "ui-lock") : ""}`;
        return `<section class="rn-talk"><div class="rn-log" id="rn-log" role="log" aria-live="polite"><div class="rn-in">${top}${empty ? (this.task ? "" : hello) : `${this.titleHtml()}${c.turns.map((x, i) => (x.who === "person" ? this.meHtml(x.text, i, busy) : this.itHtml(x, i))).join("")}`}${this.task ? this.task.html() : ""}${this.draft ? this.draftHtml() : ""}</div></div>
      ${this.task?.kind === "price_change" ? "" : `<div class="rn-foot">${this.note ? this.say(this.note) : ""}${this.micShown ? this.micHtml() : ""}${this.changing !== null ? `<div class="rn-row"><span class="rn-dim">${esc(t("rn_change_note"))}</span>${this.b("nochange", "rn_back", { cls: "rn-plain" })}</div>` : ""}${c.files.length ? `<div class="rn-files">${c.files.map((f) => `<span>${this.ic("ui-doc")}${esc(f.name)}</span>`).join("")}</div>` : ""}
      <div class="rn-write">${this.iconB("file", "ui-plus", "rn_add_file")}<textarea id="rn-text" data-in="rn:text" rows="1" aria-label="${esc(t("rn_text_hint"))}" placeholder="${esc(t(this.alone ? "rn_text_hint" : "rn_hint"))}" data-draft="rn-text">${esc(this.text)}</textarea>${this.micShown && !busy ? `<button type="button" class="rn-icon rn-mic" data-act="rn:mic" aria-pressed="${this.mic === "on"}" aria-label="${esc(t("rn_mic"))}" title="${esc(t("rn_mic"))}"${this.mic === "work" || this.mic === "ask" ? " disabled" : ""}>${this.ic("ui-mic")}</button>` : ""}${busy ? this.b("stop", "rn_stop") : `<button type="button" class="rn-go rn-send" data-act="rn:send" aria-label="${esc(t("rn_send"))}">${this.ic("ui-arrow-left")}</button>`}</div><p class="rn-tiny">${esc(t("rn_can_be_wrong"))}</p></div>`}</section>`;
    }
    titleHtml() {
        const t = this.h.t;
        if (!this.chat.kept)
            return "";
        if (this.ask === "title")
            return `<div class="rn-card">${this.field("typed", t("rn_title"), t("rn_title_hint"), this.typed)}<div class="rn-row">${this.b("rename", "rn_save_title", { cls: "rn-go" })}${this.b("ask:title", "rn_back", { cls: "rn-plain" })}</div></div>`;
        if (this.ask === "delete")
            return `<div class="rn-card"><p>${esc(t("rn_delete_note"))}</p><div class="rn-row">${this.b("delete", "rn_delete", { icon: "ui-trash" })}${this.b("ask:delete", "rn_back", { cls: "rn-plain" })}</div></div>`;
        return `<div class="rn-row"><strong style="flex:1">${esc(this.chat.title)}</strong>${this.iconB("ask:title", "ui-edit", "rn_title")}${this.iconB("ask:delete", "ui-trash", "rn_delete")}</div>`;
    }
    meHtml(text, i, busy) {
        const t = this.h.t, card = this.ask === "save" && this.keeping === i ? `<div class="rn-card">${this.field("typed", t("rn_ts_save"), t("rn_title_hint"), this.typed)}${this.alone ? "" : `<label class="rn-tick" for="rn-share"><input type="checkbox" id="rn-share" data-act="rn:share"${this.share ? " checked" : ""}><span>${esc(t("rn_ts_share"))}</span></label>`}<div class="rn-row">${this.b("saveit", "rn_ts_save", { cls: "rn-go" })}${this.b("ask:save", "rn_back", { cls: "rn-plain" })}</div></div>` : "";
        return `<div class="rn-me">${busy ? "" : this.iconB(`save:${i}`, "ui-bolt", "rn_ts_save") + this.iconB(`change:${i}`, "ui-edit", "rn_change")}<p dir="auto">${esc(text)}</p></div>${card}`;
    }
    /** What this person saved, and what the team shares: one tap asks it again. */
    savedHtml() {
        const me = this.h.me, rows = this.saved().map((s, i) => ({ s, i })).filter(({ s }) => s.shared || s.by === me.id);
        if (!rows.length)
            return "";
        return `<div class="rn-chips" data-order="fixed" data-why="most_used">${rows.map(({ s, i }) => `<span class="rn-kept"><button type="button" class="rn-chip" data-act="rn:mine:${i}">${esc(s.title)}</button>${s.by === me.id || me.role === "owner" ? this.iconB(`unsave:${i}`, "ui-trash", "rn_ts_remove") : ""}</span>`).join("")}</div>`;
    }
    itHtml(x, i) {
        const t = this.h.t, b = this.side(i), last = i === this.chat.turns.length - 1, z = b.zap, versions = [...x.before, x.text], v = this.showing[i] ?? versions.length - 1, old = v < versions.length - 1, out = [];
        if (x.state === "help")
            return `<div class="rn-it">${this.h.picture("message")}<div class="rn-col"><p class="rn-text">${esc(t("rn_help"))}</p><div class="rn-row">${this.b("help", "rn_help_go", { cls: "rn-go" })}${this.b("person", "rn_person")}</div></div></div>`;
        if (z?.q && (z.kind === "sure" || z.kind === "sign_in"))
            out.push(`<strong>${esc(z.q)}</strong>`);
        if (versions[v])
            out.push(easyReading() && x.state !== "writing" ? `<div class="rn-easy" dir="auto">${easyHtml(t, esc, versions[v].split("\n"))}</div>` : `<p class="rn-text" dir="auto">${esc(versions[v])}</p>`);
        const key = `${i}.${v}`, reading = this.aloud.reading === key;
        out.push(readAloudNote(t, this.aloud, key));
        if (x.state === "writing")
            out.push(`<span class="rn-dots" role="img" aria-label="${esc(t("rn_writing"))}"><i></i><i></i><i></i></span>`);
        if (z?.kind === "sign_in")
            out.push(this.say(t("rn_sign_in"), "", "ui-lock"));
        if (z?.kind === "close")
            out.push(`<p>${esc(t("rn_mean"))}</p><div class="rn-chips" data-order="fixed" data-why="most_used">${z.options.map((o) => `<button type="button" data-act="rn:pick:${esc(o.id)}">${esc(o.q)}</button>`).join("")}${last ? this.b("ai", "rn_ask_ai", { cls: "rn-plain" }) : ""}</div>`);
        if (b.back)
            out.push(`<p>${esc(t("rn_back_q"))}</p>`);
        if (x.state === "held")
            out.push(this.say(t("rn_held"), "warn", "ui-warning"));
        if (x.state === "stopped" && !b.why)
            out.push(this.say(t("rn_stopped")));
        if (b.why)
            out.push(this.say(t(`rn_why_${b.why}`), "", "ui-info"));
        if (b.why && last)
            out.push(`<div class="rn-chips">${b.next.includes("keep") ? this.b("keep", "rn_keep") : ""}${b.next.includes("person") ? this.b("person", "rn_person") : ""}</div>`);
        if (x.state !== "writing" && versions[v] && !b.why) {
            const from = z ? (z.from === "own" ? "rn_from_own" : z.from === "business" ? "rn_from_records" : "rn_from_pack") : `rn_from_${x.place ?? "device"}`, fig = !z && /\p{N}/u.test(x.text);
            out.push(`<div class="rn-src">${old ? "" : `<span>${esc(t(from))}</span>`}${!old && fig && x.check === "checked" ? `<span class="rn-ok">${this.ic("ui-check")}${esc(t("rn_checked"))}</span>` : !old && fig && x.check === "not_checked" ? `<span>${this.ic("ui-warning")}${esc(t("rn_not_checked"))}</span>` : ""}${versions.length > 1 ? `<span>${esc(t("rn_version", { n: v + 1, all: versions.length }))}</span>` : ""}</div>`);
        }
        if (x.state !== "writing" && !z && versions[v] && !this.h.ruleKnown?.() && rsTopic(this.chat.turns[i - 1]?.text ?? "", this.h.lang))
            out.push(this.say(t("at_unconfirmed"), "warn", "ui-warning"));
        if (x.state !== "writing" && last && (versions[v] || x.state === "held" || x.state === "stopped"))
            out.push(`<div class="rn-acts">${versions.length > 1 && v > 0 ? this.iconB(`version:${i}.${v - 1}`, "ui-arrow-left", "rn_back") : ""}${old ? this.iconB(`version:${i}.${v + 1}`, "ui-chevron-right", "rn_try_again") : ""}${copyIconHtml(this.h.t, { name: "LynkAssist", value: x.text })}${versions[v] ? this.b("ask:read", "rn_reading", { cls: "rn-plain", pressed: this.ask === "read" }) : ""}${z ? "" : this.iconB("again", "ui-sync", "rn_try_again")}${x.model === "flex" ? this.b("bigger", "rn_try_bigger", { icon: "ui-bolt", cls: "rn-plain" }) : ""}${this.alone ? "" : this.b("ask:into", "rn_turn_into", { icon: "ui-doc", cls: "rn-plain" }) + this.b("ask:wrong", "rn_wrong", { icon: "ui-edit", cls: "rn-plain" })}</div>`);
        if (last && x.state !== "writing" && versions[v] && (this.ask === "read" || reading))
            out.push(`<div class="rn-chips">${this.b(`read:${key}`, reading ? "ra_stop" : "ra_read", { pressed: reading }) + this.b("easy", "ra_easy", { pressed: easyReading() }) + (old ? "" : this.b("simpler", "rn_simpler"))}</div>`);
        if (last && this.ask === "into")
            out.push(`<div class="rn-chips" data-order="alpha">${["booking", "invoice", "order", "task"].map((k) => this.b(`into:${k}`, `rn_into_${k}`)).join("")}</div>`);
        if (last && this.ask === "wrong")
            out.push(`<div class="rn-card">${this.field("typed", t("rn_wrong_what"), t("rn_wrong_hint"), this.typed, { area: 2 })}<div class="rn-row">${this.b("wrong", "rn_wrong_send", { cls: "rn-go" })}${this.b("ask:wrong", "rn_back", { cls: "rn-plain" })}</div></div>`);
        return `<div class="rn-it">${this.h.picture("message")}<div class="rn-col">${out.join("")}</div></div>`;
    }
    draftHtml() {
        const t = this.h.t, d = this.draft, need = Object.keys(d.fields).filter((f) => !d.fields[f].trim());
        return `<section class="rn-card"><h3>${esc(t("rn_draft"))}: ${esc(t(`rn_into_${d.kind}`))}</h3>${d.saved ? this.say(t("rn_confirmed"), "good", "ui-check") : `<p class="rn-dim">${esc(t("rn_draft_note"))}</p><div class="rn-grid">${Object.entries(RIAN_ZAP.forms.kinds[d.kind]).map(([f, of]) => this.field(`f:${f}`, t(`rn_f_${f}`), of === "day" ? "2027-01-31" : of === "time" ? "09:30" : of === "number" ? "20" : t(RN_HINT[f] ?? "rn_h_item"), d.fields[f], { need: need.includes(f), mode: of === "number" ? "decimal" : "text" })).join("")}</div>${need.length ? `<p class="rn-dim">${esc(t("rn_missing", { what: need.map((f) => t(`rn_f_${f}`)).join(", ") }))}</p>` : ""}<div class="rn-row">${this.b("confirm", "rn_confirm", { cls: "rn-go" })}${this.b("nodraft", "rn_back", { cls: "rn-plain" })}</div>`}</section>`;
    }
    useHtml() {
        const t = this.h.t, n = this.h.number, word = { volt: "rn_model_volt", crux: "rn_model_crux", crux_extra: "rn_model_extra" };
        return `<section class="rn-card"><h3>${esc(t("rn_use"))}</h3>${rcMeter(this.h.meter, this.h.plan, this.h.day()).map((r) => `<div class="rn-use"><div><span>${esc(t(word[r.what]))}</span><span>${esc(t("rn_left", { n: n(String(r.left)) }))}</span></div>${r.limit ? `<div class="rn-bar" aria-hidden="true"><i style="inline-size:${Math.min(100, Math.round(100 * r.used / r.limit))}%"></i></div><p class="rn-dim">${esc(t("rn_used_of", { used: n(String(r.used)), limit: n(String(r.limit)) }))} · ${esc(t(r.renews === "day" ? "rn_renews_day" : "rn_renews_month"))}</p>` : ""}</div>`).join("")}</section>
      <section class="rn-card"><label class="rn-tick" for="rn-here"><input type="checkbox" id="rn-here" data-act="rn:here"${this.onlyHere ? " checked" : ""}><span><strong>${esc(t("rn_only_here"))}</strong><span class="rn-dim">${esc(t("rn_only_here_note"))}</span></span></label></section>${this.alone ? "" : this.b("go:controls", "rn_controls", { icon: "ui-settings" })}${this.h.shop && this.h.me.role === "owner" && RIAN_CHOICE.plans[this.h.plan].own_computers !== 0 ? `<button type="button" data-act="rn:go:own">${this.ic("ui-settings")}<span>${esc(this.h.shop.title)}</span></button>` : ""}`;
    }
    ownHtml() {
        const o = this.h.shop, limit = RIAN_CHOICE.plans[this.h.plan].own_computers;
        if (!o || this.h.me.role !== "owner")
            return this.say(this.h.t("rn_team_only_owner"), "", "ui-lock");
        return o.html(limit === null ? "" : this.h.t("rn_used_of", { used: this.h.number(String(o.used())), limit: this.h.number(String(limit)) }));
    }
    controlsHtml() {
        const t = this.h.t, r = this.h.rules, holds = RIAN_CHOICE.plans[this.h.plan].controls, own = this.h.me.role === "owner", tick = (act, on, word, id) => `<label class="rn-tick" for="rn-${id}"><input type="checkbox" id="rn-${id}" data-act="rn:${act}"${on ? " checked" : ""}${own ? "" : ' disabled data-why="shown"'}><span>${esc(t(word))}</span></label>`;
        return `<p class="rn-dim">${esc(t("rn_controls_note"))}</p>${own ? "" : this.say(t("rn_team_only_owner"), "", "ui-lock")}<section class="rn-card">${tick("on", r.on !== false, "rn_everyone", "on")}${holds.includes("person_day") ? this.field("limit", t("rn_limit"), t("rn_limit_hint"), r.person_day == null ? "" : String(r.person_day), { mode: "numeric", off: !own }) + `<p class="rn-dim">${esc(t("rn_limit_none"))}</p>` : ""}</section>
      ${holds.includes("roles_off") ? `<section class="rn-card"><h3>${esc(t("rn_roles"))}</h3><div class="rn-ticks">${RN_ROLES.map((x) => tick(`role:${x}`, !r.roles_off?.includes(x), `rn_role_${x}`, `role-${x}`)).join("")}</div></section>` : ""}${holds.includes("subjects_off") ? `<section class="rn-card"><h3>${esc(t("rn_subjects"))}</h3><div class="rn-ticks">${RN_SUBJECTS.map((x) => tick(`subject:${x}`, !r.subjects_off?.includes(x), `rn_subject_${x}`, `subject-${x}`)).join("")}</div></section>` : ""}`;
    }
    cruxHtml() {
        const t = this.h.t, n = this.h.number, x = this.crux, why = x.why ? this.say(t(x.why === "question_needed" || x.why === "documents_needed" ? "rn_why_empty" : `rn_why_${x.why}`), "warn", "ui-warning") : "";
        if (x.step === "ask")
            return `<p class="rn-dim">${esc(t("rn_crux_lead"))}</p><section class="rn-card">${this.field("cruxq", t("rn_crux_q"), t("rn_crux_hint"), x.q, { area: 2 })}${this.field("cruxdocs", t("rn_crux_docs"), t("rn_crux_docs_hint"), x.docs, { area: 7 })}<div class="rn-row">${this.b("cruxfile", "rn_add_file", { cls: "rn-plain", icon: "ui-plus" })}</div>${this.note ? this.say(this.note, "warn", "ui-warning") : ""}${why}<div class="rn-row">${this.b("see", "rn_crux_see", { cls: "rn-go" })}</div></section>`;
        if (x.step === "see")
            return `<section class="rn-card"><h3>${esc(x.q)}</h3><p>${esc(this.onServer() ? t("rn_crux_left", { n: n(String(this.cruxLeft() - 1)) }) : t("rn_crux_free"))}</p>${why}<div class="rn-row">${this.b("start", "rn_start", { cls: "rn-go" })}${this.b("cruxnew", "rn_back", { cls: "rn-plain" })}</div></section>`;
        if (x.step === "work") {
            const j = x.job, at = !j.asks ? 0 : j.state === "reading" ? 1 : j.asks.some((a) => a.outcome === null && a.tries.length < 2) ? 2 : 3;
            return `<section class="rn-card"><h3>${esc(x.q)}</h3><ol class="rn-steps">${["plan", "read", "sum", "check"].map((s, i) => `<li class="${i < at ? "done" : i === at ? "now" : ""}"><i>${i < at ? this.ic("ui-check") : ""}</i><span>${esc(t(`rn_step_${s}`))}</span></li>`).join("")}</ol><div class="rn-row">${this.b("stop", "rn_stop")}</div></section>`;
        }
        const a = riAnswer(x.job), got = a.asks.some((r) => r.outcome === "answered" || r.outcome === "not_in_documents");
        return `${a.asks.map((r) => `<section class="rn-card"><p class="rn-dim">${esc(r.ask)}</p>${r.outcome === "answered" && r.value !== undefined ? `<p class="rn-big">${esc(n(r.value))}${r.unit ? ` <small>${esc(r.unit)}</small>` : ""}</p>${r.facts.length > 1 ? `<div class="rn-field"><span class="rn-lab">${esc(t("rn_how_worked"))}</span><span class="rn-sum" dir="ltr">${esc(r.sum.replace(/F(\d+)/g, (m) => n(r.facts.find((f) => f.id === m).value)).replace(/\*/g, "×").replace(/ - /g, " − ").replace(/\//g, "÷"))} = ${esc(n(r.value))}</span></div>` : ""}<div class="rn-field"><span class="rn-lab">${esc(t("rn_figures_from"))}</span><ul class="rn-figs">${r.facts.map((f) => `<li><strong>${esc(f.name)}</strong><strong>${esc(n(f.value))}</strong><span>${esc(rnLine(x.job.passages[f.passage - 1].text, f.value))}</span></li>`).join("")}</ul></div>${this.say(t("rn_agreed", { n: n(String(r.agreed)) }), "good", "ui-check")}`
            : r.outcome === "answered" ? `<p>${esc(r.say || r.quote)}</p><span class="rn-sum">“${esc(r.quote)}”</span>${this.say(t("rn_agreed", { n: n(String(r.agreed)) }), "good", "ui-check")}` : `<h3>${esc(t(r.outcome === "not_in_documents" ? "rn_not_in" : "rn_unsure"))}</h3><p>${esc(t(r.outcome === "not_in_documents" ? "rn_not_in_note" : r.why === "stopped" ? "rn_stopped" : r.why === "rate_side" ? "rn_rate_side" : r.why === "same_answer" ? "rn_twice" : "rn_unsure_note"))}</p>`}</section>`).join("")}${a.left_out.length ? this.say(t("rn_file_bad"), "warn", "ui-warning") : ""}${why}${got || !this.onServer() ? "" : this.say(t("rn_crux_none"))}<div class="rn-row">${this.b("cruxnew", "rn_ask_again", { cls: "rn-go" })}</div><p class="rn-dim">${esc(t("rn_can_be_wrong"))}</p>`;
    }
}
