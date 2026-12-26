/** LynkCheck's two pages for confirming everyone on a list (CHECK UPDATE, blueprint 117.18; section 9): the round for the office, and the
 *  counter where people come with their letter. Drawn only here from ts/src/checkrounds.ts, in the browser and the Business app. Words live in
 *  web/check (prefix kr_); acts and inputs are of:kd:rn:... */
import { LiveConfirm, RN_DAYS, RN_KINDS, RN_PAPERS, RN_WAYS } from "./checkrounds.js";
import type { RnSaid } from "./checkrounds.js";
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { planPreviewHtml } from "./placeholder.js";

export interface RnLook { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; lang: () => string; now: () => number; day: (seconds: number) => string; tier?: () => string }
const rnEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** What to do after a refusal; the rest is put right in the form itself. */
const RN_FIX: Record<string, string> = { role: "fd_ask_manager", two_people: "fd_ask_manager", not_your_own: "fd_ask_manager", store: "kr_fix_store", law: "kr_fix_law" };
/** Answers whose words LynkOmni already has. */
const RN_SAID: Record<string, string> = { ok_added: "ex_ok_line", ok_saved: "fb_ok_saved", role: "kd_err_role", code: "kc_a_code" };
type RnSeat = { id: string; name: string };

export class RnDesk {
  X: LiveConfirm; note: RnSaid | null = null; private f: Record<string, string> = {}; private ways = new Set<string>(["phone", "agent"]); private knows = false; private letters = false;
  private grid = new DataGrid("rng", [{ key: "area", label: "gv_col_area", kind: "text", hint: "of_region_north" }, { key: "people", label: "of_people", kind: "amount", hint: "kr_eg_people" }]);
  constructor(private readonly l: RnLook, private readonly seats: readonly RnSeat[], private readonly role: (who: string) => string) { this.X = this.fresh(false); }
  private fresh(sample: boolean): LiveConfirm { return new LiveConfirm(() => this.l.now(), this.role, () => sample, () => sample); }
  reset(): void { this.note = null; }
  clear(): void { this.X = this.fresh(false); this.f = {}; }
  private t = (k: string, v?: Record<string, string | number>): string => this.l.t(k, v);
  private num = (n: number): string => new Intl.NumberFormat(/^[a-z]{2,3}(-|$)/.test(this.l.lang()) && !/^xx/.test(this.l.lang()) ? this.l.lang() : "en").format(n);
  private b(act: string, word: string, cls = "secondary"): string { return `<button type="button" class="${cls}" data-act="of:kd:rn:${rnEsc(act)}">${rnEsc(this.t(word))}</button>`; }
  private field(id: string, key: string, label: string, hint: string | null, digits = false): string { return `<label class="of-field" for="rn${id}"><span>${rnEsc(this.t(label))}</span><input id="rn${id}" data-in="of:kd:rn:${key}" autocomplete="off"${digits ? ' inputmode="numeric"' : ""} value="${rnEsc(this.f[key] ?? "")}" ${hint === null ? "data-sensitive" : `placeholder="${rnEsc(this.t("of_grid_eg", { x: hint }))}"`}></label>`; }
  private select(id: string, key: string, label: string, opts: readonly (readonly [string, string])[]): string { const v = this.f[key] ?? opts[0]?.[0] ?? ""; return `<label class="of-field" for="rn${id}"><span>${rnEsc(this.t(label))}</span><select id="rn${id}" data-in="of:kd:rn:${key}">${opts.map(([a, x]) => `<option value="${rnEsc(a)}"${a === v ? " selected" : ""}>${rnEsc(x)}</option>`).join("")}</select></label>`; }
  private table(heads: string[], rows: string[][]): string { return `<div class="dg-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${heads.map((h) => `<th>${rnEsc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td data-label="${rnEsc(heads[i]!)}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
  private facts(rows: readonly (readonly [string, string])[]): string { return `<dl class="kc-facts">${rows.map(([k, v]) => `<div><dt>${rnEsc(k)}</dt><dd>${rnEsc(v)}</dd></div>`).join("")}</dl>`; }
  private part(title: string, body: string): string { return `<section class="of-form"><h2>${rnEsc(this.t(title))}</h2>${body}</section>`; }
  private told(): string {
    const n = this.note; if (!n) return "";
    return n.ok ? noticeHtml(this.t, { level: n.word === "ok_held" ? "warning" : "success", text: `${this.t(RN_SAID[n.word] ?? `kr_${n.word}`)}${n.key ? ` ${this.t("kr_view_key", { key: n.key })}` : ""}`, ...(n.word === "ok_held" ? { how: this.t("kr_serve_on") } : {}) }) : noticeHtml(this.t, { level: "error", text: this.t(RN_SAID[n.why] ?? `kr_err_${n.why}`), how: this.t(RN_FIX[n.why] ?? "acl_fix_and_save") });
  }
  private plan(): string | null { return (this.l.tier?.() ?? "free") === "max" ? null : planPreviewHtml(this.t, "kr_plan", "kr_plan_what"); }
  private sampleBtn(): string { return `<div class="acl-acts">${this.b("sample", "so_load_sample")}</div>`; }

  /** The office: a new round, or how the open one goes, who needs a look, the letters and the inspector's view. */
  office(): string {
    const no = this.plan(), R = this.X.round; if (no && !R) return `${no}${this.sampleBtn()}`;
    const rule = `${this.told()}<p class="note">${rnEsc(this.t("kr_rule"))}</p>`;
    if (!R) return `${rule}${this.part("kr_new", `<div class="acl-form">${this.field("Name", "name", "kr_name", this.t("kr_eg"))}${this.field("Days", "days", "kr_days", this.num(90), true)}${this.field("Share", "share", "kr_share", this.num(5), true)}${this.select("Keep", "keep", "kr_keep", [["country", this.t("kr_keep_country")], ["region", this.t("kr_keep_region")]])}</div>
      <fieldset class="kh-needs"><legend>${rnEsc(this.t("kr_ways"))}</legend>${RN_WAYS.map((w) => `<label class="of-check"><input type="checkbox" data-act="of:kd:rn:way:${w}"${this.ways.has(w) ? " checked" : ""}><span>${rnEsc(this.t(`kr_w_${w}`))}</span></label>`).join("")}</fieldset>
      ${this.grid.html((k, v) => (k === "kr_eg_people" ? this.num(50_000) : this.t(k, v)), rnEsc, "of:kd:rn", [])}<div class="acl-acts">${this.b("start", "kr_start", "primary")}</div>`)}${this.sampleBtn()}`;
    const c = this.X.counts(), a = this.X.areas(), held = this.X.held(), t = this.t;
    const goes = this.part("kr_progress", `<p><strong><bdi>${rnEsc(R.name)}</bdi></strong></p><p class="note">${rnEsc(t(this.X.closed ? "kr_closed" : "kr_closes", { day: this.l.day(R.closes) }))}</p>${this.facts([[t("of_people"), this.num(R.people)], ...R.ways.map((w): [string, string] => [t(`kr_w_${w}`), this.num(c[w as "phone"])]), [t("kd_please"), this.num(c.please_check)], ...(c.not_confirmed ? [[t("kr_not"), this.num(c.not_confirmed)] as [string, string]] : []), [t("kr_open"), this.num(c.waiting)]])}
      ${Object.keys(a.areas).length ? this.table([t("gv_col_area"), t("of_people"), t("kr_confirmed"), t("kr_open")], Object.entries(a.areas).map(([n, x]) => [`<bdi>${rnEsc(n)}</bdi>`, this.num(x.people), this.num(x.confirmed), this.num(x.open)])) : ""}${a.hidden ? `<p class="note">${rnEsc(t("kr_hidden", { n: a.hidden }))}</p>` : ""}<p class="note">${rnEsc(t("kr_stop_rule"))}</p>`);
    const look = this.part("kr_held", held.length ? `${this.field("Why", "reason", "acl_f_reason", t("kr_eg_reason"))}<ul class="mc-steps">${held.map((h) => `<li><span><strong>${rnEsc(t("kr_no", { n: String(h.n) }))}</strong> ${rnEsc(t(`kr_why_${h.why}`))}</span> <span class="acl-acts">${this.b(`yes:${h.n}`, "kr_confirmed", "primary")}${this.b(`no:${h.n}`, "kr_not")}</span></li>`).join("")}</ul>` : `<p class="note">${rnEsc(t("kr_none_held"))}</p>`);
    const mail = this.part("kr_letters", `<p class="note">${rnEsc(t("kr_letters_rule"))}</p>${this.letters ? this.table([t("kr_number"), t("kr_code")], R.codes.slice(0, 10).map((x, i) => [String(i + 1), `<bdi>${rnEsc(x)}</bdi>`])) : ""}<div class="acl-acts">${this.b("letters", this.letters ? "vg_hide" : "kr_show")}</div>`);
    const seen = this.part("kr_view", `<p class="note">${rnEsc(t("kr_view_rule"))}</p>${this.X.views.length ? this.table([t("crl_f_name"), t("of_col_state")], this.X.views.map((v, i) => [`<bdi>${rnEsc(v.name)}</bdi>`, v.on && this.l.now() < v.until ? `${rnEsc(t("kr_until", { day: this.l.day(v.until) }))} ${this.b(`end:${i}`, "kr_end")}` : rnEsc(t("ct_st_terminated"))])) : ""}<div class="acl-form">${this.field("View", "view", "kr_view_name", t("kr_eg_view"))}${this.field("ViewDays", "viewdays", "kr_days", this.num(30), true)}</div><div class="acl-acts">${this.b("give", "kr_give", "primary")}</div>`);
    return `${rule}${goes}${look}${mail}${seen}`;
  }
  /** The counter: the letter and a paper, or two trusted people, and who may serve. */
  point(): string {
    const no = this.plan(), R = this.X.round, t = this.t; if (no && !R) return `${no}${this.sampleBtn()}`; if (!R) return `<div class="of-empty"><p>${rnEsc(t("kr_none"))}</p>${this.sampleBtn()}</div>`;
    const on = this.X.agents.filter((a) => a.on), sure = this.X.vouchers.filter((v) => v.state === "trusted"), letter = (p: string): string => `${this.field(`${p}No`, "n", "kr_number", this.num(31), true)}${this.field(`${p}Code`, "code", "kr_code", null, true)}`;
    const serve = on.length ? this.part("kr_serve", `<div class="acl-form">${this.select("Agent", "agent", "kr_point", on.map((a) => [a.id, a.name] as const))}${letter("A")}${this.select("Paper", "paper", "kr_paper", RN_PAPERS.map((p) => [p, t(`kr_p_${p}`)] as const))}</div><div class="acl-acts">${this.b("serve", "kr_serve", "primary")}</div>`) : "";
    const vouch = sure.length ? this.part("kr_vouch", `<p class="note">${rnEsc(t("kr_vouch_rule"))}</p><div class="acl-form">${this.select("Voucher", "voucher", "kr_trusted_one", sure.map((v) => [v.id, v.name] as const))}${letter("V")}</div><label class="of-check"><input type="checkbox" data-act="of:kd:rn:knows"${this.knows ? " checked" : ""}><span>${rnEsc(t("kr_knows"))}</span></label><div class="acl-acts">${this.b("vouch", "kr_vouch", "primary")}</div>`) : "";
    const points = this.part("kr_points", `${this.X.agents.length ? this.table([t("crl_f_name"), t("acl_col_journal_kind"), t("dp_today"), t("of_col_state")], this.X.agents.map((a) => [`<bdi>${rnEsc(a.name)}</bdi>`, rnEsc(t(`kr_w_${a.kind}`)), rnEsc(t("vg_of_all", { n: this.num(this.X.today(a)), all: this.num(a.limit) })), a.on ? this.b(`stop:${a.id}`, "ag_stop") : rnEsc(t("ag_state_stopped"))])) : ""}
      <div class="acl-form">${this.field("AName", "aname", "crl_f_name", t("kr_eg_point"))}${this.select("AKind", "akind", "acl_col_journal_kind", (["agent", "home"] as const).filter((k) => R.ways.includes(k)).map((k) => [k, t(`kr_w_${k}`)] as const))}${this.field("ALimit", "alimit", "kr_limit", this.num(120), true)}</div><div class="acl-acts">${this.b("addpoint", "kr_add_point")}</div>`);
    const trusted = R.ways.includes("vouched") ? this.part("kr_trusted", `${this.X.vouchers.length ? this.table([t("crl_f_name"), t("acl_col_journal_kind"), t("kr_year"), t("of_col_state")], this.X.vouchers.map((v) => [`<bdi>${rnEsc(v.name)}</bdi>`, rnEsc(t(`kr_k_${v.kind}`)), rnEsc(t("vg_of_all", { n: this.num(v.for.length), all: this.num(v.limit) })), v.state === "asked" ? `${rnEsc(t("kr_asked"))} ${this.b(`trust:${v.id}`, "kr_trust")}` : v.state === "trusted" ? this.b(`stop:${v.id}`, "ag_stop") : rnEsc(t("ag_state_stopped"))])) : ""}
      <div class="acl-form">${this.field("VName", "vname", "crl_f_name", "Ana K.")}${this.select("VKind", "vkind", "acl_col_journal_kind", RN_KINDS.map((k) => [k, t(`kr_k_${k}`)] as const))}${this.field("VLimit", "vlimit", "kr_year_limit", this.num(50), true)}</div><div class="acl-acts">${this.b("addtrusted", "kr_add_trusted")}</div>`) : "";
    return `${this.told()}${serve}${vouch}${points}${trusted}`;
  }
  private int(k: string, dflt = NaN): number { const v = (this.f[k] ?? "").trim(); return v ? Number(v) : dflt; }
  /** The sample: 240 people in three areas, most confirmed, two who need a look, one trusted person who waits for a second yes. */
  loadSample(): void {
    this.X = this.fresh(true); const X = this.X; X.start("u-owner", this.t("kr_eg"), { people: 243, areas: [["Kivu", 120], ["Lubo", 80], ["Mara", 40], ["Sesse", 3]], ways: ["phone", "agent", "home", "vouched"], open_days: RN_DAYS.least + 76, share_bp: 500 }, "country"); const R = X.round!, code = (n: number): string => R.codes[n - 1]!;
    X.addAgent("u-owner", "Post office", "agent", 60); X.addAgent("u-owner", "Town hall", "agent", 3); X.addAgent("u-owner", "Paul N.", "home", 20); const [a, b, h] = X.agents.map((x) => x.id) as [string, string, string];
    for (let n = 1; n <= 150; n += 1) if (n % 4) R.state[n - 1] = 1; for (let n = 4; n <= 120; n += 4) X.inPerson(a, n, code(n), "national_id"); for (const n of [201, 202, 203, 204]) X.inPerson(b, n, code(n), "voter_card"); for (const n of [210, 211]) X.inPerson(h, n, code(n), "passport"); X.inPerson(b, 8, code(8), "passport");
    for (const [name, kind] of [["Rose A.", "village_head"], ["Idris M.", "school_head"], ["Lea M.", "aid_worker"]] as const) X.addVoucher("u-owner", name, kind, null, 50); const v = X.vouchers.map((x) => x.id); X.trust("jean", v[0]!); X.trust("jean", v[1]!); for (const n of [180, 181, 182]) { X.vouch(v[0]!, n, code(n), true); X.vouch(v[1]!, n, code(n), true); }
    this.f = { n: "31", code: code(31) }; if (R.state[30] === 1) { this.f = { n: "152", code: code(152) }; }
  }
  get sampleOn(): boolean { return !!this.X.round && this.X.law(); }
  act(who: string, a: string): void {
    this.note = null; const X = this.X, [k = "", v = ""] = a.split(":"), wipe = (...ks: string[]): void => { if (this.note?.ok) for (const x of ks) delete this.f[x]; };
    if (this.grid.act(a) >= 0) return;
    if (k === "sample") this.loadSample(); else if (k === "way") { if (!this.ways.delete(v)) this.ways.add(v); } else if (k === "knows") this.knows = !this.knows; else if (k === "letters") this.letters = !this.letters;
    else if (k === "start") { const areas = this.grid.filled().map((r): [string, number] => [r["area"]!.trim(), Number(r["people"]!.replace(/[\s,.’']/g, ""))]); this.note = X.start(who, this.f["name"] ?? "", { people: areas.reduce((s, [, n]) => s + n, 0), areas, ways: RN_WAYS.filter((w) => this.ways.has(w)), open_days: this.int("days", 90), share_bp: this.int("share", [...this.ways].some((w) => w !== "phone") ? 5 : 0) * 100 }, (this.f["keep"] ?? "country") as "country"); wipe("name", "days", "share"); }
    else if (k === "serve") { this.note = X.inPerson(this.f["agent"] ?? X.agents.find((x) => x.on)?.id ?? "", this.int("n"), this.f["code"] ?? "", this.f["paper"] ?? RN_PAPERS[0]!); wipe("n", "code"); }
    else if (k === "vouch") { this.note = X.vouch(this.f["voucher"] ?? X.vouchers.find((x) => x.state === "trusted")?.id ?? "", this.int("n"), this.f["code"] ?? "", this.knows); if (this.note.ok && this.note.word !== "ok_one_more") wipe("n", "code"); if (this.note.ok) this.knows = false; }
    else if (k === "addpoint") { this.note = X.addAgent(who, this.f["aname"] ?? "", (this.f["akind"] ?? X.round?.ways.find((w) => w === "agent" || w === "home") ?? "agent") as "agent", this.int("alimit", 120)); wipe("aname", "alimit"); }
    else if (k === "addtrusted") { this.note = X.addVoucher(who, this.f["vname"] ?? "", this.f["vkind"] ?? RN_KINDS[0]!, null, this.int("vlimit", 50)); wipe("vname", "vlimit"); }
    else if (k === "trust") this.note = X.trust(who, v); else if (k === "stop") this.note = X.stop(who, v); else if (k === "end") this.note = X.end(who, Number(v));
    else if (k === "yes" || k === "no") { this.note = X.decide(who, this.seats.find((s) => s.id === who)?.name ?? "", Number(v), k === "yes", this.f["reason"] ?? ""); wipe("reason"); }
    else if (k === "give") { this.note = X.give(who, this.f["view"] ?? "", this.int("viewdays", 30)); wipe("view", "viewdays"); }
  }
  input(k: string, v: string): void { if (/^\w+$/.test(k)) this.f[k] = v; else this.grid.input(k, v); }
}
