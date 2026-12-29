/** LynkDev's desk (build section 11): keys that are named, narrowed and looked after, every request with its filters, its groups and its whole
 *  story, and a server address with each of its notices. Drawn inside ts/src/devview.ts, on the engine of ts/src/devlive.ts. */
import { copyFieldHtml } from "./copyfield.js";
import { DEVELOPERS } from "./developers.generated.js";
import { devWrites } from "./devrules.js";
import type { DevApp, DevHook, DevKey, DevReq, DevSeek, DevSend, LiveDev } from "./devlive.js";
import { noticeHtml } from "./errorbox.js";

export interface DkHost {
  readonly X: LiveDev; f: Record<string, string>; ticks: Set<string>; t(k: string, v?: Record<string, string | number>): string; esc(s: unknown): string; when(at: number | null): string; day(at: number): string; num(n: number): string;
  btn(act: string, word: string, cls?: string): string; box(title: string, body: string, rule?: string): string; field(id: string, key: string, label: string, hint: string, mode?: string): string; table(head: string[], rows: string[][]): string;
  pick(id: string, key: string, label: string, opts: readonly (readonly [string, string])[], fixed?: boolean): string; scope(s: string): string; why(code: string): string; place(a: DevApp, id: string): string; readonly me: string;
}
const DK_TIMES: readonly (readonly [string, string])[] = [["24", "dp_col_day"], ["168", "hf_week"], ["720", "hf_month"]];
/** Ready choices of what a key may do; "own" shows each permission with its own box. */
export const DK_USES: readonly (readonly [string, string])[] = [["read", "dp_reads"], ["all", "dp_use_all"], ["own", "dp_use_own"]];
export const dkScopes = (a: DevApp, use: string, own: readonly string[]): string[] => (use === "all" ? a.scopes : use === "own" ? a.scopes.filter((s) => own.includes(s)) : a.scopes.filter((s) => !devWrites(s)));
export const dkCareful = (scopes: readonly string[]): string[] => scopes.filter((s) => (DEVELOPERS.keys.careful as readonly string[]).includes(s));

export class DkDesk {
  /** Which key is being changed or replaced, which request and which notice is open. */
  edit = ""; rolling = ""; req = ""; send = ""; hook = ""; gone = "";
  constructor(private readonly h: DkHost) {}
  close(): void { this.edit = this.rolling = this.req = this.send = this.hook = this.gone = ""; }
  private code(s: string): string { return `<code dir="ltr" data-names="off">${this.h.esc(s)}</code>`; }
  private json(v: unknown): string { return `<pre class="dp-code" dir="ltr" data-names="off" tabindex="0">${this.h.esc(JSON.stringify(v, null, 2))}</pre>`; }
  keyName(k: DevKey): string { return `${k.name ? `<strong data-names="off">${this.h.esc(k.name)}</strong> ` : ""}<span class="of-why">${this.h.esc(this.h.t(`dp_env_${k.env}`))}</span> ${this.code(`…${k.hint}`)}`; }
  private careful(scopes: readonly string[]): string { const l = dkCareful(scopes); return l.length ? noticeHtml(this.h.t, { level: "warning", text: this.h.t("dp_careful") }) + `<ul class="rows dp-list" data-order="alpha">${l.map((s) => `<li data-label="${this.h.esc(s)}">${this.h.scope(s)}</li>`).join("")}</ul>` : ""; }
  private ticksOf(a: DevApp, p: string): string { const h = this.h; return `<fieldset class="dp-ticks"><legend>${h.esc(h.t("dp_permissions"))}</legend>${a.scopes.map((s) => { const v = `${p}|${s}`; return `<label class="dp-tick"><input type="checkbox" data-act="of:dp:tick:${h.esc(v)}"${h.ticks.has(v) ? " checked" : ""}>${h.scope(s)}</label>`; }).join("")}</fieldset>`; }

  /** A short list: what it is, what it means, when, and its whole story opened in its own place. */
  private list(head: readonly string[], l: readonly { id: string; bad: boolean; top: string; under: string; end: string; open: string; more?: string }[]): string {
    return `<ul class="ddk-list" data-order="fixed" data-why="time_size" data-out-head="${this.h.esc(head.map((k) => this.h.t(k)).join("|"))}">${l.map((x) => `<li${x.bad ? ' class="bad"' : ""}><div class="ddk-row"><div><p data-out>${x.top}</p><p class="of-why" data-out>${x.under}</p><p class="of-why" data-out>${x.end}</p></div>${x.open}</div>${x.more ?? ""}</li>`).join("")}</ul>`;
  }

  // ---- keys
  keys(a: DevApp): string {
    const h = this.h;
    const cards = a.keys.map((k) => {
      if (this.edit === k.id) return this.change(a, k);
      const ok = h.X.works(k), unused = ok ? h.X.neverUsed(a.id, k.id) : [], act = ok ? `${h.btn(`keyedit:${k.id}`, "bu_change")}${h.btn(`keyroll:${k.id}`, "dp_roll")}${h.btn(`stop:${k.id}`, "ag_stop")}` : "";
      const facts: [string, string][] = [["of_col_state", h.esc(h.t(ok ? "dp_works" : k.stopped ? "ag_state_stopped" : "dp_ended"))], ["dp_ends", h.esc(h.day(k.ends))], ["dp_used", h.esc(h.when(k.used))], ...(k.place ? [["dp_place", `<span data-names="off">${h.esc(h.place(a, k.place))}</span>`] as [string, string]] : []), ...(k.networks.length ? [["dp_networks", this.code(k.networks.join(", "))] as [string, string]] : []), ...(k.note ? [["acl_f_note", `<span data-names="off">${h.esc(k.note)}</span>`] as [string, string]] : [])];
      return `<section class="of-form ddk-key"><h3>${this.keyName(k)}</h3><dl class="ddk-facts">${facts.map(([n, v]) => `<div><dt>${h.esc(h.t(n))}</dt><dd>${v}</dd></div>`).join("")}</dl><p class="ddk-may">${k.scopes.map((s) => h.scope(s)).join("")}</p>
        ${unused.length ? `<div class="ddk-unused"><p>${h.esc(h.t("dp_unused"))}</p><p class="ddk-may">${unused.map((s) => h.scope(s)).join("")}</p><div class="acl-acts">${h.btn(`keytrim:${k.id}`, "dp_trim")}</div></div>` : ""}<div class="acl-acts">${h.btn(`keyreqs:${k.id}`, "of_page_dev_requests")}${act}</div>${this.rolling === k.id ? this.roll() : ""}</section>`;
    }).join("");
    return `${cards || `<p class="note">${h.esc(h.t("dp_no_keys"))}</p>`}${this.make(a)}`;
  }
  private roll(): string {
    const h = this.h; h.f["keyhours"] ||= "24"; const opts = DEVELOPERS.keys.roll_overlap_hours.map((n) => [String(n), n === 0 ? h.t("gr_when_now") : n < 72 ? h.t("of_hours", { n: h.num(n) }) : h.t("so_days", { n: h.num(n / 24) })] as const);
    return `<div class="acl-form">${h.pick("dkHours", "keyhours", "dp_old_for", opts, true)}</div><div class="acl-acts">${h.btn("rollgo", "dp_roll", "primary")}${h.btn("keyback", "dp_cancel")}</div>`;
  }
  private change(a: DevApp, k: DevKey): string {
    const h = this.h, now = a.scopes.filter((s) => h.ticks.has(`ked|${s}`));
    return `<section class="of-form" data-form="dkEdit"><h2>${this.keyName(k)}</h2><div class="acl-form">${h.field("dkEName", "ename", "crl_f_name", h.t("of_grid_eg", { x: "Nightly report" }))}${h.field("dkENote", "enote", "acl_f_note", h.t("of_grid_eg", { x: "Server 2" }))}${h.field("dkENet", "enet", "dp_networks", "203.0.113.0/24", ' dir="ltr"')}</div>${this.ticksOf(a, "ked")}${this.careful(now)}<div class="acl-acts">${h.btn("keysave", "acl_save", "primary")}${h.btn("keyback", "dp_cancel")}</div></section>`;
  }
  private make(a: DevApp): string {
    const h = this.h, use = h.f["keyuse"] || "read", days = [["7", "7"], ["30", "30"], ["90", "90"], ["365", "365"]].map(([v, n]) => [v!, h.t("so_days", { n: h.num(Number(n)) })] as const); h.f["keydays"] ||= "90";
    const own = a.scopes.filter((s) => h.ticks.has(`knew|${s}`)), may = dkScopes(a, use, own);
    return h.box("dp_make_key", `<div class="acl-form">${h.field("dkName", "kname", "crl_f_name", h.t("of_grid_eg", { x: "Nightly report" }))}${h.field("dkNote", "knote", "acl_f_note", h.t("of_grid_eg", { x: "Server 2" }))}${h.pick("dkUse", "keyuse", "dp_permissions", DK_USES.map(([v, w]) => [v, h.t(w)] as const), true)}${h.pick("dkDays", "keydays", "dp_ends", days, true)}${h.field("dpNet", "net", "dp_networks", "203.0.113.0/24", ' dir="ltr"')}</div>${use === "own" ? this.ticksOf(a, "knew") : `<p class="ddk-may">${may.map((s) => h.scope(s)).join("")}</p>`}${this.careful(may)}<p class="note">${h.esc(h.t("dp_networks_rule"))}</p><div class="acl-acts">${h.btn("key:test", "dp_new_test", "primary")}${h.btn("key:live", "dp_new_live")}</div>`);
  }

  // ---- requests
  seek(): DevSeek {
    const f = this.h.f, s = (k: string): string => f[k] ?? ""; return { hours: Number(s("rqhours") || "168"), bad: s("rqres") === "bad", ...(s("rqmethod") ? { method: s("rqmethod") } : {}), ...(s("rqscope") ? { scope: s("rqscope") } : {}), ...(s("rqcode") ? { code: s("rqcode") } : {}), ...(s("rqkey") ? { key: s("rqkey") } : {}), ...(s("rqshop") ? { business: s("rqshop") } : {}), ...(s("rqabout") ? { about: s("rqabout") } : {}) };
  }
  clear(): void { for (const k of ["rqres", "rqmethod", "rqscope", "rqcode", "rqkey", "rqshop", "rqabout"]) this.h.f[k] = ""; this.req = ""; }
  private bars(a: DevApp, hours: number): string {
    const h = this.h, parts = hours === 24 ? 24 : hours === 168 ? 7 : 30, g = h.X.graph(a.id, hours, parts), all = g.reduce((n, x) => n + x.good + x.bad, 0), bad = g.reduce((n, x) => n + x.bad, 0), top = Math.max(1, ...g.map((x) => x.good + x.bad)), told = g.reduce((n, x) => n + x.told, 0), lost = g.reduce((n, x) => n + x.lost, 0);
    return `<p>${h.esc(h.t("dp_day", { n: h.num(all), bad: h.num(bad) }))}</p><div class="ddk-bars" role="img" aria-label="${h.esc(h.t("dp_day", { n: h.num(all), bad: h.num(bad) }))}">${g.map((x) => `<span title="${h.esc(h.when(x.from))}"><i class="bad" style="block-size:${Math.round((x.bad * 100) / top)}%"></i><i style="block-size:${Math.round((x.good * 100) / top)}%"></i></span>`).join("")}</div><p class="ddk-ends"><span>${h.esc(h.when(g[0]!.from))}</span><span>${h.esc(h.when(h.X.now()))}</span></p>${told + lost ? `<p>${h.esc(h.t("of_page_dev_notices"))}: ${h.esc(h.num(told + lost))} · ${h.esc(h.t("bu_p_failed"))}: ${h.esc(h.num(lost))}</p>` : ""}`;
  }
  requests(a: DevApp): string {
    const h = this.h, q = this.seek(), hours = q.hours ?? 168; h.f["rqhours"] ||= "168"; const l = h.X.seek(a.id, q).slice(0, 50), known = h.X.requests(a.id), uniq = (x: (string | null)[]): string[] => [...new Set(x.filter((y): y is string => !!y))].sort(), any = ["", h.t("cc_any")] as const;
    const groups = h.X.groups(a.id, hours), busy = Object.entries(q).some(([k, v]) => k !== "hours" && !!v);
    const pick = (id: string, key: string, label: string, opts: readonly (readonly [string, string])[]): string => h.pick(id, key, label, [any, ...opts]);
    const seek = `<div class="acl-form ddk-seek">${h.pick("dkHoursOf", "rqhours", "gl_col_period", DK_TIMES.map(([v, w]) => [v, h.t(w)] as const), true)}${h.pick("dkRes", "rqres", "dp_answer", [any, ["bad", h.t("dp_only_bad")]])}${pick("dkMethod", "rqmethod", "of_col_method", uniq(known.map((r) => r.method)).map((x) => [x, x] as const))}${pick("dkScope", "rqscope", "dp_permission", uniq(known.map((r) => r.scope)).map((x) => [x, x] as const))}${pick("dkCode", "rqcode", "acl_f_reason", uniq(known.map((r) => r.code)).map((x) => [x, x] as const))}${pick("dkKey", "rqkey", "dp_key", a.keys.map((k) => [k.id, `${k.name || h.t(`dp_env_${k.env}`)} …${k.hint}`] as const))}${pick("dkShop", "rqshop", "of_entity_business", uniq(known.map((r) => r.place ?? r.business)).map((x) => [x, h.place(a, x)] as const))}${h.field("dkAbout", "rqabout", "dk_number", h.t("of_grid_eg", { x: "sample-1" }), ' dir="ltr"')}</div><div class="acl-acts">${h.btn("rqgo", "tc_find", "primary")}${busy ? h.btn("rqclear", "dp_all") : ""}</div>`;
    return `${h.box("of_page_stat_overview", this.bars(a, hours))}
      ${groups.length ? h.box("dp_failed_by", this.list(["dp_request", "acl_f_reason", "dr_f_time"], groups.map((g) => ({ id: `${g.code}${g.method}${g.scope}`, bad: true, top: `<strong>${this.code(g.code)}</strong> ${this.code(`${g.method} ${g.scope}`)}`, under: `${h.esc(h.why(g.code))}`, end: `${h.esc(h.t("bd_unit_count"))}: ${h.esc(h.num(g.times))} · ${h.esc(h.when(g.last))}`, open: h.btn(`rqgroup:${g.code}:${g.method}:${g.scope}`, "dp_open") })))) : ""}
      ${h.box("of_page_dev_requests", `${seek}${l.length ? this.list(["dp_request", "dp_answer", "dr_f_time"], l.map((r) => ({ id: r.id, bad: !!r.code, top: `<strong>${h.esc(r.status)}</strong> ${this.code(`${r.method} ${r.scope}`)}`, under: h.esc(r.code ? h.why(r.code) : h.t(r.again ? "dp_same" : "dp_fine")), end: `<span data-names="off">${h.esc(h.place(a, r.place ?? r.business))}</span> · ${h.esc(h.when(r.at))}`, open: this.req === r.id ? "" : h.btn(`rqopen:${r.id}`, "dp_open"), more: this.req === r.id ? this.request(a, r) : "" }))) : `<p class="note">${h.esc(h.t(known.length ? "dp_no_match" : "dp_no_requests"))}</p>`}`)}`;
  }
  private said(r: DevReq): string { const h = this.h; return `<strong>${h.esc(r.status)}</strong> <span class="of-why">${h.esc(r.code ? h.why(r.code) : h.t(r.again ? "dp_same" : "dp_fine"))}</span>`; }
  /** Everything about one request; its number is what support asks for. A key or a card number is never in what was kept. */
  private request(a: DevApp, r: DevReq): string {
    const h = this.h, k = a.keys.find((x) => x.id === r.key), facts: [string, string][] = [["dr_f_time", h.esc(h.when(r.at))], ["dp_answer", this.said(r)], ["dp_key", k ? this.keyName(k) : "–"], ["of_entity_business", h.esc(h.place(a, r.place ?? r.business))], ["crl_f_address", this.code(r.address || "–")], ["gl_col_version", this.code(r.version || a.version)]];
    return `<div class="ddk-one">${copyFieldHtml(h.t, { name: h.t("dk_number"), value: r.id })}<dl class="ddk-facts">${facts.map(([n, v]) => `<div><dt>${h.esc(h.t(n))}</dt><dd>${v}</dd></div>`).join("")}</dl>${r.sent === null || r.sent === undefined ? "" : `<h3>${h.esc(h.t("bd_deliveries"))}</h3>${this.json(r.sent)}`}${r.got === null || r.got === undefined ? "" : `<h3>${h.esc(h.t("dp_answer"))}</h3>${this.json(r.got)}`}<div class="acl-acts">${h.btn(`rqtry:${r.scope}`, "of_page_dev_try", "primary")}${r.record && r.place ? h.btn(`rqrec:${r.place}:${r.record}`, "of_page_dev_record") : ""}${h.btn("rqclose", "gr_close")}</div></div>`;
  }

  // ---- server addresses and their notices
  hooks(a: DevApp): string { return a.hooks.map((x) => this.one(a, x)).join(""); }
  private one(a: DevApp, x: DevHook): string {
    const h = this.h, bad = x.sends.some((s) => s.state === "failed"), state = h.t(x.on === "on" ? "ag_state_on" : x.on === "off" ? "dp_off" : "ag_state_stopped"), want = h.f[`nt_${x.id}`] ?? "", kinds = [...new Set(x.sends.map((s) => s.type))].sort();
    const l = x.sends.filter((s) => (!want || s.type === want) && (h.f[`ns_${x.id}`] !== "failed" || s.state === "failed" || s.log.some((y) => !/^2\d\d$/.test(y.said)))).slice(-20).reverse();
    const seek = x.sends.length > 1 ? `<div class="acl-form">${h.pick(`dkT${x.id}`, `nt_${x.id}`, "sc_col_event", [["", h.t("cc_any")], ...kinds.map((k) => [k, k] as const)])}${h.pick(`dkS${x.id}`, `ns_${x.id}`, "of_col_state", [["", h.t("cc_any")], ["failed", h.t("dp_only_bad")]])}</div>` : "";
    return `<section class="of-form"><h2><code dir="ltr" data-names="off" class="dp-url">${h.esc(x.url)}</code></h2>${x.note ? `<p data-names="off">${h.esc(x.note)}</p>` : ""}<p>${h.esc(`${h.t(`dp_env_${x.env}`)} · ${state}`)}</p><p class="ddk-may">${x.events.map((e) => this.code(e)).join(" ")}</p>${x.on === "stopped" ? noticeHtml(h.t, { level: "error", text: h.t("dp_hook_stopped"), how: h.t("dp_hook_fix") }) : ""}
      ${seek}${x.sends.length ? (l.length ? this.list(["sc_col_event", "of_col_state", "fb_col_tries"], l.map((s) => ({ id: s.id, bad: s.state === "failed", top: `<strong>${h.esc(s.n)}</strong> ${this.code(s.type)}`, under: h.esc(h.t(`st_${s.state}`)), end: h.esc(s.next !== null && s.tries ? h.t("dp_next", { n: s.tries, when: h.when(s.next) }) : h.t("dp_tries", { n: s.tries })), open: this.send === s.id ? "" : h.btn(`ntopen:${x.id}:${s.id}`, "dp_open"), more: this.send === s.id ? this.notice(x, s) : "" }))) : `<p class="note">${h.esc(h.t("dp_no_match"))}</p>`) : `<p class="note">${h.esc(h.t("dp_no_notices"))}</p>`}
      ${this.hook === x.id ? this.changeHook(a, x) : ""}${this.gone === x.id ? `<p>${h.esc(h.t("dp_hook_sure"))}</p><div class="acl-acts">${h.btn(`hookgone:${x.id}`, "gl_delete_record", "primary")}${h.btn("hookback", "dp_cancel")}</div>` : ""}
      <div class="acl-acts">${bad ? h.btn(`resend:${x.id}`, "dp_resend", "primary") : ""}${h.btn(`hookedit:${x.id}`, "bu_change")}${h.btn(`secret:${x.id}`, "dp_roll_secret")}${h.btn(`hook:${x.id}`, x.on === "on" ? "dp_turn_off" : "dp_turn_on")}${this.gone === x.id ? "" : h.btn(`hooksure:${x.id}`, "gl_delete_record")}</div></section>`;
  }
  private notice(x: DevHook, s: DevSend): string {
    const h = this.h, said = (v: string): string => (/^\d+$/.test(v) ? v : h.why(v) === `dp_x_${v}` ? v : h.why(v));
    return `<div class="ddk-one">${this.json(JSON.parse(s.body))}${s.log.length ? h.table(["dr_f_time", "dp_answer"], s.log.map((y) => [h.esc(h.when(y.at)), `<strong>${h.esc(said(y.said))}</strong>`])) : ""}<div class="acl-acts">${h.btn(`ntagain:${x.id}:${s.id}`, "ei_send_again", "primary")}${h.btn("ntclose", "gr_close")}</div></div>`;
  }
  private changeHook(a: DevApp, x: DevHook): string {
    const h = this.h; return `<div class="ddk-one"><div class="acl-form">${h.field("dkHNote", "hnote", "acl_f_desc", h.t("of_grid_eg", { x: "Server 2" }))}</div><fieldset class="dp-ticks"><legend>${h.esc(h.t("dp_events"))}</legend>${h.X.eventsFor(a).map((e) => `<label class="dp-tick"><input type="checkbox" data-act="of:dp:tick:hev|${h.esc(e)}"${h.ticks.has(`hev|${e}`) ? " checked" : ""}>${this.code(e)}</label>`).join("")}</fieldset><div class="acl-acts">${h.btn("hookall:hev", "acl_choose_all")}${h.btn(`hooksave:${x.id}`, "acl_save", "primary")}${h.btn("hookback", "dp_cancel")}</div></div>`;
  }

  /** What was pressed: null when it is not this desk's, false when it was refused with a reason said by the page. */
  act(a: DevApp, k: string, v: string, more: readonly string[], say: (r: { ok: boolean; why?: string }, word: string) => boolean, prove: (what: string) => void): boolean | null {
    const h = this.h, X = h.X, me = h.me, chosen = (p: string): string[] => [...h.ticks].filter((x) => x.startsWith(`${p}|`)).map((x) => x.slice(p.length + 1)), clear = (p: string): void => { for (const x of [...h.ticks]) if (x.startsWith(`${p}|`)) h.ticks.delete(x); };
    switch (k) {
      case "keyedit": { const key = a.keys.find((x) => x.id === v); if (!key) return true; this.close(); this.edit = v; clear("ked"); for (const s of key.scopes) h.ticks.add(`ked|${s}`); h.f["ename"] = key.name; h.f["enote"] = key.note; h.f["enet"] = key.networks.join(", "); return true; }
      case "keyroll": this.close(); this.rolling = v; return true;
      case "keyback": this.edit = this.rolling = ""; return true;
      case "keysave": this.save(a, false, say, prove); return true;
      case "keytrim": { const key = a.keys.find((x) => x.id === v), drop = X.neverUsed(a.id, v); if (key) say(X.editKey(a.id, me, v, false, { scopes: key.scopes.filter((s) => !drop.includes(s)) }), "dp_saved"); return true; }
      case "keyreqs": this.clear(); h.f["rqkey"] = v; h.f["rqhours"] = "720"; return true;
      case "rqgo": return true;
      case "rqclear": this.clear(); return true;
      case "rqgroup": this.clear(); h.f["rqcode"] = v; h.f["rqmethod"] = more[0] ?? ""; h.f["rqscope"] = more.slice(1).join(":"); h.f["rqres"] = "bad"; return true;
      case "rqopen": this.req = v; return true;
      case "rqclose": this.req = ""; return true;
      case "ntopen": this.send = more[0] ?? ""; return true;
      case "ntclose": this.send = ""; return true;
      case "ntagain": if (say(X.resendOne(a.id, me, v, more[0] ?? ""), "pa_ok_delivered")) X.deliver(); return true;
      case "hookedit": { const x = a.hooks.find((y) => y.id === v); if (!x) return true; this.close(); this.hook = v; clear("hev"); for (const e of x.events) h.ticks.add(`hev|${e}`); h.f["hnote"] = x.note; return true; }
      case "hookback": this.hook = this.gone = ""; return true;
      case "hookall": for (const e of X.eventsFor(a)) h.ticks.add(`${v}|${e}`); return true;
      case "hooksave": if (say(X.setEvents(a.id, me, v, chosen("hev")), "dp_saved")) { X.noteHook(a.id, me, v, h.f["hnote"] ?? ""); this.hook = ""; } return true;
      case "hooksure": this.close(); this.gone = v; return true;
      case "hookgone": if (say(X.removeHook(a.id, me, v), "gl_ok_deleted")) this.gone = ""; return true;
      default: return null;
    }
  }
  /** The change of a key; more for a live key asks for the proof first. */
  save(a: DevApp, proved: boolean, say: (r: { ok: boolean; why?: string }, word: string) => boolean, prove: (what: string) => void): void {
    const h = this.h, r = h.X.editKey(a.id, h.me, this.edit, proved, { name: h.f["ename"] ?? "", note: h.f["enote"] ?? "", scopes: a.scopes.filter((s) => h.ticks.has(`ked|${s}`)), networks: (h.f["enet"] ?? "").split(/[\s,;]+/).filter(Boolean) });
    if (!r.ok && r.why === "prove") return prove("keysave"); if (say(r, "dp_saved")) this.edit = "";
  }
}
