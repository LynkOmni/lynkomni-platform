/** LynkChat's CHAT pages for the team (locked 25 December 2026; catalog/chat-world.v1.json): side chats beside a customer's chat, chat
 *  paths built without code, news and offers, and today's chats. They add to ts/src/cwview.ts and use only LynkChat's own engines
 *  (ts/src/chatteam.ts, chattrust.ts) on the team inbox of ts/src/inboxlive.ts. Words live in web/office (prefix cw_). */
import { CHAT_WORLD } from "./chatworld.generated.js";
import type { CwPlan } from "./chatreach.js";
import { localTime } from "./chatdeal.js";
import { Senders } from "./chattrust.js";
import { ChatPaths, SideThreads, answerBy, openAtClose, week } from "./chatteam.js";
import type { ChatPath, PathStep, SideKind } from "./chatteam.js";
import { emailCheck, emailFieldHtml } from "./emailfield.js";
import { EMAIL_DOMAINS } from "./phone.generated.js";
import { CwView, cwEsc } from "./cwview.js";

const CW_STEP: Record<PathStep["kind"], string> = { say: "cw_st_say", choose: "cw_st_choose", ask: "cw_st_ask", person: "ca_person", end: "cw_st_end" };
const CW_HELD: Record<string, string> = { no_yes: "cw_no_yes", once: "sd_why_state", weekly: "cw_weekly", child: "cw_no_yes", plan: "cw_why_plan", held: "sd_why_state" };
/** The sample people who may follow the business (sample names, never translated), each in their own place in the world. */
const CW_FANS: readonly [string, string][] = [["Aline", "Africa/Kigali"], ["Jonas", "America/New_York"], ["Mei", "Asia/Tokyo"]];
const CW_BUILDER = "builder", CW_OTHER = "other";

export class CwMore extends CwView {
  side = new SideThreads("max"); paths = new ChatPaths("max"); senders = new Senders(); private made = 0; private walk: string[] = []; private offers = 0;
  private sent: { person: string; at: number }[] = []; private held: Record<string, number> = {};
  private from(): Senders { const S = this.senders; if (!S.all.has("me")) { S.add("me", [], this.c.now()); for (const [n, zone] of CW_FANS) S.person({ person: n, zone }, this.c.now()); } return S; }
  private path(): ChatPath | undefined { return this.paths.all[0]; }
  private when(at: number, zone = "UTC"): string { const l = localTime(at, zone), m = (n: number): string => String(n).padStart(2, "0"); return `${l.day} ${m(Math.floor(l.minute / 60))}:${m(Math.floor(l.minute % 60))}`; }

  /** A customer by name; a guest without an account by their number, never by an internal key. The first words stand in for a missing subject. */
  protected who(c: { id: string; seq: number; customer: string; subject: string }): [string, string] { const first = this.c.inbox().of(c.id).find((m) => m.fromCustomer)?.text ?? ""; return [/^gu-\d+$/.test(c.customer) ? this.reach.guestName(c.customer) || `${this.t("of_customer")} ${c.seq + 1}` : c.customer, c.subject || first]; }

  /** The conversations that are not closed, by name. */
  protected chats(): [string, string][] { return this.c.inbox().convs.filter((c) => c.state !== "closed").map((c) => [c.id, this.who(c).filter(Boolean).join(" · ")]); }

  protected override more(page: string): string { switch (page) { case "cht_side": return this.sidePage(); case "cht_paths": return this.pathsPage(); case "cht_news": return this.newsPage(); case "cht_day": return this.dayPage(); default: return ""; } }

  // ---- 36. side chats ------------------------------------------------------------------------------------------------------------
  private sidePage(): string {
    const names = this.chats();
    if (!names.length) return `${this.top("cht_side")}${this.section("cc_conversations", this.noChats())}`;
    const conv = names.some(([id]) => id === this.f["conv"]) ? this.f["conv"]! : names[0]![0], who = (k: string): string => k === "email" ? `${this.t("of_kind_supplier")} · ${this.t("of_send_way_email")}` : this.t(k === "supplier" ? "of_kind_supplier" : "cw_colleague"), mail = this.f["with"] === "email";
    const form = `<div class="acl-form">${this.select("conv", "cc_console", names)}${this.select("with", "cw_with", [["team", who("team")], ["supplier", who("supplier")], ["email", who("email")]])}${mail ? emailFieldHtml({ t: this.t }, { id: "cw_sidemail", label: this.t("of_send_to"), text: this.f["sidemail"] ?? "", dataIn: "of:cw:f:sidemail" }) : ""}${this.field("line", "gw_fld_message", this.t("cw_hint_what"))}</div>${mail ? `<p class="note">${cwEsc(this.t("cw_side_only_this"))}</p>` : ""}<div class="acl-acts">${this.btn(`side:${conv}`, "cw_ask_side", "primary")}</div>`;
    const all = [...this.side.all.values()].reverse().map((s) => `<section class="of-form"><h2>${cwEsc(who(s.with.kind))}</h2>${s.with.kind === "email" ? `<p class="note" dir="ltr">${cwEsc(s.with.id)}</p>` : ""}<p class="note">${cwEsc(names.find(([id]) => id === s.conv)?.[1] ?? "")}</p>${s.lines.map((l) => `<p><strong>${cwEsc(l.by)}</strong><br>${cwEsc(l.text)}</p>`).join("")}<div class="acl-acts">${this.btn(`sideback:${s.id}`, "cw_reply_sample")}</div></section>`);
    return `${this.top("cht_side")}${this.section("cw_ask_side", form)}${all.join("")}`;
  }

  // ---- 41. chat paths ------------------------------------------------------------------------------------------------------------
  /** Each new step comes after one that is there, so a path can never run in a circle and every step is reached. */
  private pathsPage(): string {
    const p = this.path(), label = (s: PathStep, i: number): string => `${i + 1}. ${s.text || this.t(CW_STEP[s.kind])}`, open = (p?.steps ?? []).filter((s) => s.kind === "choose" || ((s.kind === "say" || s.kind === "ask") && !s.next)), num = (id: string | undefined): string => { const i = p!.steps.findIndex((s) => s.id === id); return i < 0 ? "" : String(i + 1); };
    const after = open.find((s) => s.id === this.f["after"]) ?? open.at(-1), kinds = CHAT_WORLD.team.path_kinds.filter((k) => p || k === "say" || k === "choose" || k === "ask").map((k) => [k, this.t(CW_STEP[k])] as [string, string]);
    if (after) this.f["after"] = after.id;
    const add = p && !open.length ? "" : `<div class="acl-form">${open.length ? this.select("after", "cw_f_after", open.map((s) => [s.id, label(s, p!.steps.indexOf(s))])) : ""}${after?.kind === "choose" ? this.field("choice", "cw_f_choice", this.t("acl_yes")) : ""}${this.select("kind", "crl_f_kind", kinds)}${this.field("says", "gw_fld_message", this.t("cw_hint_welcome"))}</div><div class="acl-acts">${this.btn("step", "fw_add_step", "primary")}</div>`;
    const rows = (p?.steps ?? []).map((s, i) => [cwEsc(i + 1), `<strong>${cwEsc(this.t(CW_STEP[s.kind]))}</strong>${s.text ? `<br>${cwEsc(s.text)}` : ""}`, s.choices ? s.choices.map((c) => `${cwEsc(c.label)}: ${cwEsc(num(c.to))}`).join("<br>") : cwEsc(num(s.next))]);
    const st = p ? (p.live === ChatPaths.print(p) ? "cw_ok_on" : p.tried ? "cw_ok_try" : "of_state_draft") : "", acts = p ? `<p class="note">${cwEsc(this.t(st))}</p><div class="acl-acts">${this.btn("trypath", "fw_try")}${this.btn("pathon", "cw_on_other")}${this.btn("pathnew", "cw_start_again")}</div>` : "";
    return `${this.top("cht_paths")}${this.section("ex_col_steps", (rows.length ? this.table(["pl_f_step", "gw_fld_message", "bu_col_next"], rows) : this.none()) + acts)}${add ? this.section("fw_add_step", add) : ""}${p?.tried ? this.section("cw_preview", this.walked(p)) : ""}`;
  }
  /** The path as a customer meets it: nothing is sent. */
  private walked(p: ChatPath): string {
    const w = ChatPaths.walk(p, this.walk), at = p.steps.find((s) => s.id === w.steps.at(-1)), says = w.steps.map((id) => p.steps.find((s) => s.id === id)!).filter((s) => s.text).map((s) => `<p class="cw-look-say">${cwEsc(s.text)}</p>`).join("");
    const ask = w.ends !== "waiting" ? `<p class="note">${cwEsc(this.t(w.ends === "person" ? "ca_person" : "cw_st_end"))}</p>${this.btn("walk0", "cw_start_again")}` : (at?.choices ?? [{ label: this.t("dp_answer"), to: "" }]).map((c, i) => `<button class="secondary" data-act="of:cw:walk:${i}">${cwEsc(c.label)}</button>`).join("") + this.btn("walk:person", "ca_person");
    return `<div class="cw-look">${says}</div><div class="acl-acts">${ask}</div>`;
  }

  // ---- 44, 45 and 57. news and offers ---------------------------------------------------------------------------------------------
  private newsPage(): string {
    this.from().planTick("max", this.c.now()); const S = this.from(), tap = (p: string, w: "news" | "offers", on: boolean): string => `${cwEsc(this.t(on ? "acl_yes" : "acl_no"))} ${this.btn(`says:${p}:${w}`, on ? "cw_says_no" : "cw_says_yes", "link")}`;
    const rows = [...S.people.values()].map((p) => [cwEsc(p.person), tap(p.person, "news", p.news.has("me")), tap(p.person, "offers", p.offers.has("me"))]);
    const later = this.f["pl_when"] === "later", x = (w: string): string => cwEsc(this.t(w)), box = (id: string, key: string, word: string, type: "date" | "time", hint: string): string => `<label class="of-field" for="${id}"><span>${x(word)}</span><input id="${id}" type="${type}" placeholder="${hint}" data-in="of:cw:f:${key}" value="${cwEsc(this.f[key] ?? "")}"></label>`;
    const ST: Record<string, string> = { waiting: "sd_col_waiting", going: "cw_pl_going", sent: "of_state_issued", stopped: "bu_run_withdrawn" }, plans = S.plans.slice().reverse().map((p) => [`${x(p.what === "news" ? "pt_pkind_news" : "pt_col_offers")}<br><span class="note"><bdi>${cwEsc(p.text)}</bdi></span>`, cwEsc(this.when(p.wall, "UTC")), `${x(ST[p.state]!)}<br><span class="note">${cwEsc(this.t("cw_pl_reached", { n: p.sent }))}</span>`, p.state === "waiting" || p.state === "going" ? this.btn(`plstop:${p.id}`, "of_cancel", "link") : ""]);
    const form = `<div class="acl-form">${this.select("what_send", "crl_f_kind", [["news", this.t("pt_pkind_news")], ["offers", this.t("pt_col_offers")]])}${this.field("post", "gw_fld_message", this.t("cw_hint_welcome"))}${this.select("pl_when", "gl_col_when", [["now", this.t("gr_when_now")], ["later", this.t("bu_later")]])}${later ? box("cwPlDay", "pl_day", "sc_f_day", "date", "2027-12-31") + box("cwPlAt", "pl_at", "dr_f_time", "time", "09:00") : ""}</div>${later ? `<p class="note">${x("cw_pl_rule")}</p>` : ""}<div class="acl-acts">${this.btn("post", "of_send_open", "primary")}</div>`;
    const zone = (n: string): string => S.people.get(n)!.zone, out = [...this.sent].reverse().map((x) => [cwEsc(x.person), cwEsc(this.when(x.at, zone(x.person)))]), kept = Object.entries(this.held).map(([k, n]) => [cwEsc(this.t(CW_HELD[k] ?? "sd_why_state")), cwEsc(n)]);
    return `${this.top("cht_news")}<p class="of-sample">${this.c.icon("ui-info")}<span>${cwEsc(this.t("of_sample_note"))}</span></p>${this.section("of_send_open", form)}${plans.length ? this.section("sd_visit_planned", this.table(["gw_fld_message", "gl_col_when", "of_col_state", "of_col_action"], plans)) : ""}${out.length ? this.section("of_state_issued", this.table(["gl_col_person", "cw_col_arrives"], out)) : ""}${kept.length ? this.section("ei_none", this.table(["of_credit_reason", "cc_people"], kept, [1])) : ""}${this.section("cw_yes_title", this.table(["gl_col_person", "pt_pkind_news", "pt_col_offers"], rows))}${S.posts.length ? this.section("pt_pkind_news", S.posts.slice().reverse().map((x) => `<p>${cwEsc(x.text)}</p>`).join("")) : ""}`;
  }

  // ---- 56, 58 and 73. today ------------------------------------------------------------------------------------------------------
  protected override answerAt(): number | null {
    const I = this.c.inbox(), took = I.convs.map((c) => { const a = I.firstAnswer(c.id); return a === null ? null : Math.max(1, a - c.opened); }).filter((x): x is number => x !== null), on = I.agents.filter((a) => !a.gone && a.role !== "observer" && a.status === "online"), places = on.reduce((s, a) => s + (a.capacity.chat ?? 0), 0);
    return took.length && places ? answerBy({ ahead: I.convs.filter((c) => I.unanswered(c.id).length > 0).length, people: 1, atOnce: places, minutes: Math.round(took.reduce((s, x) => s + x, 0) / took.length), cal: I.calendars[0]! }, this.c.now()) : null;
  }
  private dayPage(): string {
    const I = this.c.inbox(), now = this.c.now(), start = now - (now % 1440), rows = I.convs.map((c) => ({ id: c.id, state: c.state, last: c.last, waiting: I.unanswered(c.id).length > 0 }));
    const left = openAtClose(rows, start, start + 1440).map((id) => { const c = I.conv(id)!; return [...this.who(c).map(cwEsc), cwEsc(this.when(c.last).slice(11))]; });
    const by = this.answerAt();
    const w = week(I.convs.filter((c) => c.opened > now - 7 * 1440).map((c) => ({ person: c.customer, topic: this.who(c)[1], lost: false, missing: null, waited: 0, promised: 0 }))).top.map((x) => [cwEsc(x.topic), cwEsc(x.people)]);
    return `${this.top("cht_day")}${this.section("cw_waiting_title", left.length ? this.table(["of_customer", "ca_f_title", "sd_col_last"], left) : this.none())}${this.section("cw_answer_title", by === null ? `<p class="note">${cwEsc(this.t("sd_none"))}</p>` : `<p><strong>${cwEsc(this.t("cw_answer_at", { time: `${this.when(by)} UTC` }))}</strong></p>`)}${this.section("cw_ask_week", w.length ? this.table(["ca_f_title", "cc_people"], w, [1]) : this.none(), "cw_under5")}`;
  }

  // ---- actions -------------------------------------------------------------------------------------------------------------------
  override act(a: string): boolean {
    if (!a.startsWith("of:cw:")) return false; const [, , k = "", v = "", w = ""] = a.split(":"), f = this.f, now = this.c.now(), text = (n: string): string => (f[n] ?? "").trim();
    if (!["side", "sideback", "step", "trypath", "pathon", "pathnew", "walk", "walk0", "says", "post", "plstop"].includes(k)) return super.act(a); this.note = null;
    if (k === "side") {
      const line = text("line"), kind = (f["with"] ?? "team") as SideKind, to = kind === "email" ? text("sidemail").toLowerCase() : kind; this.side.plan = (f["plan"] as CwPlan | undefined) ?? "max"; if (!line) { this.said({ ok: false, why: "empty" }, ""); return true; }
      if (kind === "email" && emailCheck(EMAIL_DOMAINS, to).state !== "ok") { this.said({ ok: false, why: "email" }, ""); return true; }
      const had = this.side.forStaff(v).find((s) => s.with.kind === kind && s.with.id === to), r = had ? { ok: true, id: had.id } : this.side.open(v, { kind, id: to }); if (this.said(r.ok ? this.side.write(r.id!, "staff", this.c.business(), line, now) : r, "cw_ok_side")) f["line"] = "";
    }
    else if (k === "sideback") { const s = this.side.all.get(v); if (s) this.said(this.side.write(v, s.with, this.t(s.with.kind === "team" ? "cw_colleague" : "of_kind_supplier"), this.t("acl_yes"), now), "cw_ok_side"); }
    else if (k === "step") this.addStep(text("says"), text("choice"));
    else if (k === "trypath") { const p = this.path(); this.walk = []; if (p) this.said(this.paths.try(p.id), "cw_ok_try"); }
    else if (k === "pathon") { const p = this.path(); if (p) this.said(this.paths.switchOn(p.id, CW_OTHER), "cw_ok_on"); }
    else if (k === "pathnew") { this.paths = new ChatPaths("max"); this.walk = []; }
    else if (k === "walk0") this.walk = [];
    else if (k === "walk") { const p = this.path(), at = p?.steps.find((s) => s.id === ChatPaths.walk(p, this.walk).steps.at(-1)); this.walk.push(v === "person" ? v : at?.choices?.[Number(v)]?.label ?? "-"); }
    else if (k === "plstop") this.said(this.from().stopPlan("me", v), "fw_ok_saved");
    else if (k === "post" && f["pl_when"] === "later") {
      const S = this.from(), day = Date.parse(`${f["pl_day"] ?? ""}T00:00:00Z`) / 60_000, at = /^(\d{2}):(\d{2})$/.exec(f["pl_at"] ?? ""), here = this.c.ownZone?.() || "", m0 = here ? localTime(now, here) : null, own = m0 ? Date.parse(`${m0.day}T00:00:00Z`) / 60_000 + m0.minute : now;
      const r = S.planLater("me", f["what_send"] === "offers" ? "offers" : "news", text("post"), Number.isFinite(day) && at ? day + Number(at[1]) * 60 + Number(at[2]) : 0, own);
      if (r.ok) { this.note = { ok: true, text: this.t("fw_ok_saved") }; f["post"] = ""; } else if (r.why === "past" || r.why === "far") this.note = { ok: false, text: this.t(`cc_lt_${r.why}`, { n: CHAT_WORLD.team.planned.days_max }) }; else if (r.why === "many" || r.why === "long") this.note = { ok: false, text: this.t(r.why === "many" ? "cw_pl_many" : "cw_why_notice", { n: r.why === "many" ? CHAT_WORLD.team.planned.max : CHAT_WORLD.team.planned.chars }) }; else this.said(r, "");
    }
    else if (k === "says") { const S = this.from(), what = w as "news" | "offers"; this.said(S.follow(v, "me", what, !S.people.get(v)?.[what].has("me")), "fw_ok_saved"); }
    else { const S = this.from(), m = text("post"); if (!m) this.said({ ok: false, why: "empty" }, ""); else if ((f["what_send"] ?? "news") === "news") { const r = S.post("me", m, now); if (r.ok) { this.note = { ok: true, text: this.t("cw_ok_sent", { n: r.readers! }) }; f["post"] = ""; } else this.said(r, ""); } else { const r = S.offer("me", `of-${++this.offers}`, "max", now); this.sent = r.send; this.held = r.why; this.note = { ok: true, text: this.t("cw_ok_sent", { n: r.send.length }) }; f["post"] = ""; } }
    return true;
  }
  private addStep(says: string, choice: string): void {
    const p = this.path(), kind = (this.f["kind"] ?? "say") as PathStep["kind"], steps: PathStep[] = (p?.steps ?? []).map((s) => ({ ...s, ...(s.choices ? { choices: [...s.choices] } : {}) })), from = steps.find((s) => s.id === this.f["after"]);
    if (kind !== "person" && kind !== "end" && !says) { this.said({ ok: false, why: "empty" }, ""); return; } if (from?.kind === "choose" && !choice) { this.said({ ok: false, why: "empty" }, ""); return; }
    if (p && !from) { this.said({ ok: false, why: "missing" }, ""); return; } if (from?.choices?.some((c) => c.label === choice)) { this.said({ ok: false, why: "choice" }, ""); return; }
    const id = `s${++this.made}`; if (from?.kind === "choose") from.choices!.push({ label: choice, to: id }); else if (from) from.next = id;
    steps.push({ id, kind, text: says, ...(kind === "choose" ? { choices: [] } : {}) }); if (this.said(this.paths.save({ ...(p ? { id: p.id } : {}), name: this.t("of_page_cht_paths"), start: steps[0]!.id, steps }, CW_BUILDER), "cw_ok_step")) { this.f["says"] = ""; this.f["choice"] = ""; if (kind === "choose") this.f["after"] = id; this.walk = []; }
  }
}
