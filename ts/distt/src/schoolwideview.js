/** Shifts and houses, after school, and official letters with the lists for national exams, on screen (build section 9B;
 *  catalog/school.v1.json wide), drawn with the parts of ts/src/schoolview.ts from ts/src/schoolwide.ts. Words live in web/office (prefix sch_j_). */
import { LiveSchoolWide } from "./schoolwide.js";
import { noticeHtml } from "./errorbox.js";
import { srvClock, srvMin } from "./schoolrotaview.js";
import { shAdd, shEsc, shInt } from "./schoolview.js";
export const SWV_PAGES = ["sch_shifts", "sch_after", "sch_letters"];
export const SWV_KIND = { study: "sch_j_k_study", trade: "sch_j_k_trade", work: "sch_j_k_work", own_business: "sch_j_k_own", other: "sch_j_k_other" };
export const SWV_STATE = { open: "sch_j_s_open", sent: "sch_j_s_sent", offer: "sch_j_s_offer", refused: "sch_j_s_no", taken: "sch_j_s_taken", dropped: "sch_j_s_drop" };
const SWV_LETTER = { enrolled: "sch_j_l_here", visa: "sch_j_l_visa", leaving: "sch_j_l_left" };
const SWV_MISS = { paper: "sch_j_m_paper", few: "sch_j_m_few", many: "sch_j_m_many", left: "sch_j_m_left", twice: "sch_j_m_twice" };
/** Commas as people type them in every script. */
export const swvParts = (s) => s.split(/[,;\u060C\u3001\uFF0C\u1363]/).map((x) => x.trim()).filter(Boolean);
export class SchoolWideView {
    v;
    W;
    nth = 0;
    letter = "";
    list = "";
    found = null;
    constructor(v) {
        this.v = v;
        const T = v.more.T;
        this.W = new LiveSchoolWide(v.E, () => this.code(), (s) => (T.now()?.lessons ?? []).filter((l) => this.W.shiftOf(l.cls)?.id === s), (l) => v.kin.F.merits.filter((m) => m.learner === l && !m.back).reduce((n, m) => n + m.points, 0));
        T.shiftOf = (c) => this.W.shiftOf(c)?.id ?? "";
    }
    t = (k, x) => this.v.t(k, x);
    /** The page's own codes; a real letter's code comes from the cloud's random codes. */
    code() { const A = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; let x = (++this.nth * 2_246_822_519 + this.v.E.now()) >>> 0, out = ""; for (let i = 0; i < 12; i++) {
        x = (Math.imul(x, 1_103_515_245) + 12_345) >>> 0;
        out += A[(x >>> 16) % A.length];
    } return out.replace(/(.{4})(?=.)/g, "$1-"); }
    why(w) { const W = { missing: "sch_j_why_missing", languages: "sch_j_why_langs", papers: "sch_j_why_papers", one_taken: "sch_j_why_one", no_house: "sch_j_why_house" }; return W[w] ?? null; }
    none() { return `<p class="note">${shEsc(this.t("so_none"))}</p>`; }
    day(d) { return `<bdi class="sch-day">${shEsc(d)}</bdi>`; }
    kids(all = false) { return this.v.E.learners.filter((l) => all || l.state === "enrolled").map((l) => [l.id, `${l.name} · ${this.v.E.cls(l.cls ?? "")?.name ?? "–"}`]); }
    who(l) { return `<strong><bdi>${shEsc(this.v.name(l))}</bdi></strong>`; }
    shiftsPage() {
        const v = this.v, W = this.W, today = v.E.today(), clash = W.between().map((x) => noticeHtml(this.t, { level: "warning", text: x.why === "rest" ? this.t("sch_j_rest", { name: v.name(x.who), n: Math.max(0, x.gap) }) : this.t("sch_j_room", { room: x.who }), how: this.t("sch_j_change") })).join("");
        const rows = W.shifts.map((s) => { const n = Math.max(1, ...v.more.T.now()?.lessons.filter((l) => s.classes.includes(l.cls)).map((l) => l.period + 1) ?? []); return [`<strong dir="auto">${shEsc(s.name)}</strong>`, `<bdi dir="ltr">${srvClock(s.from)}</bdi>`, `<bdi dir="ltr">${Array.from({ length: n }, (_, p) => W.clock(s.id, p)).map((c) => `${srvClock(c.from)}–${srvClock(c.to)}`).join(", ")}</bdi>`, `<span dir="auto">${shEsc(s.classes.map((c) => v.E.cls(c)?.name ?? "").join(", ") || "–")}</span>`]; });
        const shifts = `${clash}${rows.length ? v.table(["sch_j_shift", "sch_j_bell", "sch_j_times", "sch_class"], rows) : this.none()}${W.shifts.length ? `<div class="acl-form">${v.select("sjC", "jcls", "sch_class", v.classes())}${v.select("sjT", "jto", "sch_j_shift", W.shifts.map((s) => [s.id, s.name]))}</div><div class="acl-acts">${v.btn("jput", "sch_j_put_class")}</div>` : ""}
      <h3>${shEsc(this.t("sch_j_add_shift"))}</h3><div class="acl-form">${v.field("sjN", "jname", "crl_f_name", this.t("sch_j_shift_eg"))}${v.field("sjB", "jbell", "sch_j_bell", "07:30")}${v.field("sjM", "jlen", "sch_j_len", "45", "numeric")}${v.field("sjP", "jpause", "sch_j_pause", "5", "numeric")}</div><div class="acl-acts">${v.btn("jshift", "acl_save", "primary")}</div>`;
        const H = W.points(), houses = `${H.length ? `${v.table(["sch_j_house", "of_page_sch_learners", "pl_col_points"], H.map((h) => [`<strong dir="auto">${shEsc(h.name)}</strong>`, String(h.learners), h.points === null ? shEsc(this.t("sch_u_few")) : String(h.points)]), [1, 2])}<div class="acl-acts">${v.btn("jfill", "sch_j_fill")}</div><div class="acl-form">${v.select("sjL", "jkid", "sch_learner", this.kids())}${v.select("sjH", "jhouse", "sch_j_house", W.houses.map((h) => [h.id, h.name]))}</div><div class="acl-acts">${v.btn("jmove", "sch_j_put_house")}</div>` : this.none()}
      <h3>${shEsc(this.t("sch_j_add_house"))}</h3><div class="acl-form">${v.field("sjO", "jhname", "crl_f_name", this.t("sch_j_house_eg"))}</div><div class="acl-acts">${v.btn("jhouse", "acl_save")}</div>`;
        const L = W.leaders.filter((x) => !x.ended && x.until >= today), lead = `${L.length ? v.table(["sch_learner", "of_col_role", "of_col_state", "of_col_action"], L.map((x) => [this.who(x.learner), `<span dir="auto">${shEsc(x.role)}</span>`, !x.approved ? shEsc(this.t("sch_j_wait_head")) : !x.yes ? shEsc(this.t("sch_v_ask")) : shEsc(this.t("sch_j_leads", { day: x.until })), `<div class="acl-acts">${x.approved ? "" : v.btn(`jlok:${x.id}`, "of_do_approve")}${v.btn(`jlend:${x.id}`, "sch_j_end")}</div>`])) : this.none()}
      <div class="acl-form">${v.select("sjK", "jlead", "sch_learner", this.kids())}${v.field("sjR", "jrole", "of_col_role", this.t("sch_j_role_eg"))}${v.field("sjU", "juntil", "acl_f_to", shAdd(today, 90))}</div><div class="acl-acts">${v.btn("jname", "sch_j_propose")}</div>`;
        return `${v.top("sch_shifts")}${v.section(this.t("sch_j_shifts"), shifts)}${v.section(this.t("sch_j_houses"), houses)}${v.section(this.t("sch_j_leaders"), lead)}`;
    }
    afterPage() {
        const v = this.v, W = this.W, today = v.E.today(), mine = W.plans.filter((p) => W.plansFor(v.who, p.learner).length), seen = new Set(mine.map((p) => p.id));
        const soon = W.soon().filter((x) => seen.has(x.plan.id)).map((x) => noticeHtml(this.t, { level: "warning", text: `${this.t(x.past ? "sch_x_late" : "sch_j_soon")} ${v.name(x.plan.learner)}, ${x.plan.place}, ${x.plan.due}.${x.missing.length ? ` ${this.t("sch_j_still", { list: x.missing.join(", ") })}` : ""}`, how: this.t("sch_j_ask_family") })).join("");
        const card = (p) => v.section(`${v.name(p.learner)} · ${p.place}`, `<p><strong>${shEsc(this.t(SWV_STATE[p.state]))}</strong> · ${shEsc(this.t(SWV_KIND[p.kind]))}</p><p class="note">${shEsc(`${this.t("sch_j_by")}: `)}${this.day(p.due)}</p>${p.papers.length ? `<ul class="rows">${p.papers.map((x, i) => `<li><span><bdi>${shEsc(x.name)}</bdi></span>${x.in ? `<span>${this.day(x.in)}</span>` : p.state === "open" ? v.btn(`jpaper:${p.id}:${i}`, "sch_j_here") : ""}</li>`).join("")}</ul>` : ""}
      ${p.word ? `<h3>${shEsc(this.t("sch_j_word"))}</h3><p dir="auto">${shEsc(p.word.text)}</p>${p.word.approved ? `<p class="note">${shEsc(this.t("sch_approved_by", { name: v.name(p.word.approved) }))}</p>` : `<div class="acl-acts">${v.btn(`jwok:${p.id}`, "of_do_approve", "primary")}</div>`}` : p.state === "open" || p.state === "sent" ? `<div class="acl-form">${v.field(`sjw${p.id}`, `jw-${p.id}`, "sch_j_word", this.t("sch_j_word_eg"))}</div><div class="acl-acts">${v.btn(`jword:${p.id}`, "sch_j_write")}</div>` : ""}`);
        return `${v.top("sch_after")}${soon}${mine.length ? [...mine].reverse().map(card).join("") : this.none()}
      ${v.section(this.t("sch_j_add"), `<div class="acl-form">${v.select("sjA", "jpkid", "sch_learner", this.kids())}${v.select("sjE", "jkind", "acl_col_journal_kind", Object.keys(SWV_KIND).map((k) => [k, this.t(SWV_KIND[k])]))}${v.field("sjW", "jplace", "sch_j_where", this.t("sch_j_where_eg"))}${v.field("sjD", "jdue", "sch_j_by", shAdd(today, 30))}${v.field("sjQ", "jpapers", "sch_j_papers", this.t("sch_j_papers_eg"))}</div><div class="acl-acts">${v.btn("jplan", "acl_save", "primary")}</div>`)}`;
    }
    /** The letter's own words in one language: only what the record holds. */
    words(x, lang) { const f = x.facts, say = this.v.c.say ?? ((_, k, vars) => this.t(k, vars)); return `${say(lang, x.kind === "leaving" ? "sch_j_t_left" : "sch_j_t_here", { name: f.name, since: f.since, left: f.left, cls: f.cls || "–" })} ${say(lang, "sch_j_valid", { day: x.until })}`; }
    lettersPage() {
        const v = this.v, W = this.W, today = v.E.today(), langs = v.c.langs?.() ?? [], kid = v.f["jlkid"] ?? "", L = W.letters.find((x) => x.id === this.letter), said = this.found ? noticeHtml(this.t, this.found.ok ? { level: "success", text: this.found.text } : { level: "warning", text: this.found.text }) : "", pick = v.select("sjI", "jlkid", "sch_learner", this.kids(true)), l = v.f["jlkid"] || kid;
        const gs = v.E.learner(l)?.adult ? [[l, v.name(l)]] : v.E.guardians.filter((g) => g.learner === l && g.limit === "none").map((g) => [g.person, g.person]), two = langs.map((x) => [x.code, x.name]);
        const rows = [...W.letters].reverse().map((x) => [`${this.who(x.learner)}<br><span class="note">${shEsc(this.t(SWV_LETTER[x.kind]))}</span>`, shEsc(x.stopped ? this.t("fw_run_stopped") : x.approved ? this.t("sch_approved_by", { name: v.name(x.approved) }) : this.t("sch_j_wait_head")), this.day(x.until), `<div class="acl-acts">${v.btn(`jshow:${x.id}`, "sc_show")}${x.approved || x.stopped ? "" : v.btn(`jleok:${x.id}`, "of_do_approve")}${x.stopped ? "" : v.btn(`jstop:${x.id}`, "sch_j_stop")}</div>`]);
        const show = L ? L.langs.map((g) => { const n = langs.find((y) => y.code === g); return `<div class="sch-card" lang="${shEsc(g)}" dir="${n?.dir ?? "auto"}"><p>${shEsc(this.words(L, g))}</p></div>`; }).join("") : "";
        const letters = `${rows.length ? v.table(["sch_learner", "of_col_state", "bo_valid_until", "of_col_action"], rows) : this.none()}${show}<h3>${shEsc(this.t("sch_j_make"))}</h3><div class="acl-form">${pick}${v.select("sjJ", "jlkind", "acl_col_journal_kind", Object.keys(SWV_LETTER).map((k) => [k, this.t(SWV_LETTER[k])]))}${v.select("sjG", "jask", "sch_asked_by", gs.length ? gs : [["", "–"]])}${two.length ? `${v.select("sjX", "jla", "crl_f_lang", two)}${v.select("sjY", "jlb", "sch_j_lang2", [["", "–"], ...two])}` : ""}</div><div class="acl-acts">${v.btn("jletter", "acl_save", "primary")}</div>
      <div class="acl-form">${v.field("sjZ", "jcode", "sch_code_f", "K7QM-2XWP-9DRT")}</div><div class="acl-acts">${v.btn("jcheck", "sch_k_check")}</div>${said}`;
        const lists = W.lists, S = lists.find((x) => x.id === this.list) ?? lists.at(-1), miss = S ? W.missing(S.id) : [], open = !!S && !S.approved;
        const one = !S ? this.none() : `<p><strong dir="auto">${shEsc(S.name)}</strong> · ${shEsc(S.approved ? this.t("sch_approved_by", { name: v.name(S.approved) }) : this.t("gr_state_draft"))} · ${shEsc(`${this.t("sch_j_by")}: `)}${this.day(S.due)}</p>${S.rows.length ? v.table(["sch_learner", "sch_subject", "of_col_state", "of_col_action"], S.rows.map((r) => { const m = miss.filter((x) => x.learner === r.learner), res = Object.entries(r.results).map(([a, b]) => `${a}: ${b}`).join(", "); return [`<strong><bdi>${shEsc(r.name)}</bdi></strong>`, `<span dir="auto">${shEsc(r.subjects.join(", ") || "–")}</span>`, r.number ? `${shEsc(this.t("sch_j_number"))}: <bdi>${shEsc(r.number)}</bdi>${res ? `<br><span class="note" dir="auto">${shEsc(res)}</span>` : ""}` : m.length ? shEsc(m.map((x) => this.t(SWV_MISS[x.why])).join(", ")) : shEsc(this.t("sch_j_ready")), open ? `<div class="acl-acts">${r.seen ? "" : v.btn(`jsaw:${S.id}:${r.learner}`, "sch_j_saw")}${v.btn(`jout:${S.id}:${r.learner}`, "gl_remove")}</div>` : "–"]; })) : this.none()}
      ${open ? `<div class="acl-acts">${v.btn(`jsok:${S.id}`, "of_do_approve", "primary")}</div><h3>${shEsc(this.t("sch_j_put"))}</h3><div class="acl-form">${v.select("sk1", "jekid", "sch_learner", this.kids())}${v.field("sk2", "jename", "sch_j_as_name", v.name(v.f["jekid"] ?? ""))}${v.field("sk3", "jesubs", "sch_j_subs", `${this.t("sch_maths")}, ${this.t("sch_science")}`)}</div><div class="acl-acts">${v.btn(`jenter:${S.id}`, "sch_j_put")}</div>` : lists.some((x) => x.replaces === S.id) ? "" : `<div class="acl-acts">${v.btn(`jagain:${S.id}`, "sch_j_new")}</div>`}`;
        const pickList = lists.length > 1 ? `<div class="acl-form">${v.select("sk4", "jlist", "sch_j_lists", [...lists].reverse().map((x) => [x.id, `${x.name} · ${x.due}`]))}</div>` : "";
        return `${v.top("sch_letters")}${v.section(this.t("sch_j_letters"), letters)}${v.section(this.t("sch_j_lists"), `<p class="note">${shEsc(this.t("sch_j_board"))}</p>${pickList}${one}<h3>${shEsc(this.t("sch_j_add_list"))}</h3><div class="acl-form">${v.field("sk5", "jsname", "crl_f_name", this.t("sch_j_list_eg"))}${v.field("sk6", "jsdue", "sch_j_by", shAdd(today, 30))}${v.field("sk7", "jleast", "sch_j_least", "2", "numeric")}${v.field("sk8", "jmost", "sch_j_most", "8", "numeric")}</div><div class="acl-acts">${v.btn("jlistadd", "acl_save")}</div>`)}`;
    }
    draw(page) { if (this.v.f["jlist"] && this.W.lists.some((x) => x.id === this.v.f["jlist"]))
        this.list = this.v.f["jlist"]; return page === "sch_shifts" ? this.shiftsPage() : page === "sch_after" ? this.afterPage() : this.lettersPage(); }
    act(rest) {
        const [k = "", a = "", b = ""] = rest.split(":"), v = this.v, f = v.f, W = this.W, did = (r) => v.said(r, "acl_ok_kept"), wipe = (...x) => { for (const y of x)
            f[y] = ""; }, today = v.E.today(), day = (x, n) => (f[x] ?? "").trim() || shAdd(today, n), num = (x) => shInt(f[x] ?? "");
        const acts = {
            jshift: () => { if (did(W.addShift(v.who, { name: f["jname"] ?? "", from: srvMin(f["jbell"] ?? ""), minutes: num("jlen"), pause: num("jpause"), classes: [] })))
                wipe("jname", "jbell", "jlen", "jpause"); }, jput: () => did(W.putClass(v.who, f["jto"] ?? "", f["jcls"] ?? "")),
            jhouse: () => { if (did(W.addHouse(v.who, f["jhname"] ?? "")))
                wipe("jhname"); }, jfill: () => did(W.fill(v.who)), jmove: () => did(W.move(v.who, f["jkid"] ?? "", f["jhouse"] ?? "")),
            jname: () => { if (did(W.name(v.who, { learner: f["jlead"] ?? "", role: f["jrole"] ?? "", until: day("juntil", 90) })))
                wipe("jrole", "juntil"); }, jlok: () => did(W.approveLeader(v.who, a)), jlend: () => did(W.endLeader(v.who, a, this.t("sch_j_end"))),
            jplan: () => { if (did(W.addPlan(v.who, { learner: f["jpkid"] ?? "", kind: (f["jkind"] ?? "study"), place: f["jplace"] ?? "", due: day("jdue", 30), papers: swvParts(f["jpapers"] ?? "") })))
                wipe("jplace", "jdue", "jpapers"); }, jpaper: () => did(W.paperIn(v.who, a, W.plans.find((p) => p.id === a)?.papers[Number(b)]?.name ?? "")), jword: () => { if (did(W.recommend(v.who, a, f[`jw-${a}`] ?? "")))
                wipe(`jw-${a}`); }, jwok: () => did(W.approveWord(v.who, a)),
            jletter: () => { const two = v.c.langs?.().length ? [f["jla"] ?? "", f["jlb"] ?? ""].filter(Boolean) : ["en"], r = W.letter(v.who, { learner: f["jlkid"] ?? "", kind: (f["jlkind"] ?? "enrolled"), langs: f["jla"] && f["jla"] === f["jlb"] ? [two[0], two[0]] : two, asked: f["jask"] ?? "" }); if (v.said(r, "sch_code_once", { code: r.code ?? "" }))
                this.letter = r.id; },
            jshow: () => { this.letter = this.letter === a ? "" : a; }, jleok: () => did(W.approveLetter(v.who, a)), jstop: () => did(W.stopLetter(v.who, a, this.t("sch_j_stop"))),
            jcheck: () => { const c = W.check(f["jcode"] ?? ""); this.found = c.real && c.valid ? { ok: true, text: `${this.t("sch_j_real")} ${this.t(SWV_LETTER[c.kind])}. ${this.t("sch_j_valid", { day: c.until })}` } : { ok: false, text: this.t(c.real ? "sch_j_over" : "sch_j_unreal") }; },
            jlistadd: () => { const r = W.addList(v.who, { name: f["jsname"] ?? "", due: day("jsdue", 30), least: num("jleast"), most: num("jmost") }); if (did(r)) {
                this.list = f["jlist"] = r.id;
                wipe("jsname", "jsdue", "jleast", "jmost");
            } }, jagain: () => { const o = W.lists.find((x) => x.id === a), r = o ? W.addList(v.who, { name: o.name, due: o.due < today ? today : o.due, ...o.subjects }, a) : { ok: false, why: "state" }; if (did(r))
                this.list = f["jlist"] = r.id; },
            jenter: () => { if (did(W.enter(v.who, a, f["jekid"] ?? "", (f["jename"] ?? "").trim() || v.name(f["jekid"] ?? ""), swvParts(f["jesubs"] ?? ""))))
                wipe("jename", "jesubs"); }, jsaw: () => did(W.sawPaper(v.who, a, b)), jout: () => did(W.out(v.who, a, b)), jsok: () => did(W.approveList(v.who, a)),
        };
        const go = Object.hasOwn(acts, k) ? acts[k] : undefined;
        if (!go)
            return false;
        v.note = null;
        this.found = null;
        go();
        return true;
    }
    /** The labelled sample: a morning shift, two houses, a class speaker who waits for the family, a plan with a paper missing, a letter and a list that is not ready. */
    sample(s) {
        const W = this.W, t = this.t, d = this.v.E.today(), M = t("sch_maths"), R = t("sch_science");
        W.addShift("omar", { name: t("sch_j_shift_eg"), from: 450, minutes: 45, pause: 5, classes: [s.a, s.b] });
        W.addHouse("omar", t("sch_j_house_eg"));
        W.addHouse("omar", t("sch_j_house_eg2"));
        W.fill("omar");
        const l = W.name("tia", { learner: s.zoe, role: t("sch_j_role_eg"), until: shAdd(d, 90) }).id;
        W.approveLeader("ama", l);
        W.name("tia", { learner: s.lea, role: t("sch_j_role_eg"), until: shAdd(d, 90) });
        const p = W.addPlan("Nadia", { learner: s.zoe, kind: "study", place: t("sch_j_where_eg"), due: shAdd(d, 10), papers: swvParts(t("sch_j_papers_eg")) }).id;
        W.paperIn("Nadia", p, swvParts(t("sch_j_papers_eg"))[0]);
        W.recommend("tia", p, t("sch_j_word_eg"));
        const g = W.letter("omar", { learner: s.zoe, kind: "visa", langs: ["en", "fr"], asked: "Nadia" });
        if (g.id)
            W.approveLetter("ama", g.id);
        const x = W.addList("omar", { name: t("sch_j_list_eg"), due: shAdd(d, 30), least: 2, most: 8 }).id;
        W.enter("omar", x, s.zoe, this.v.name(s.zoe), [M, R]);
        W.sawPaper("omar", x, s.zoe);
        W.enter("omar", x, s.kai, this.v.name(s.kai), [M]);
    }
}
