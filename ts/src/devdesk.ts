/** LynkDev's desk (build section 11): keys that are named, narrowed and looked after, every request with its filters, its groups and its whole
 *  story, and a server address with each of its notices. Drawn inside ts/src/devview.ts, on the engine of ts/src/devlive.ts. */
import { DevSafe, dvSteps } from "./devsafe.js";
import { copyFieldHtml } from "./copyfield.js";
import { DEVELOPERS } from "./developers.generated.js";
import { devWrites } from "./devrules.js";
import { cliWords, DevCli } from "./devcli.js";
import type { DevMore } from "./devmore.js";
import { DkMore } from "./devmoreview.js";
import type { CliOut } from "./devcli.js";
import type { DevAlert, DevApp, DevHook, DevKey, DevReq, DevSeek, DevSend, LiveDev } from "./devlive.js";
import { noticeHtml } from "./errorbox.js";

export interface DkHost {
  readonly X: LiveDev; f: Record<string, string>; ticks: Set<string>; t(k: string, v?: Record<string, string | number>): string; esc(s: unknown): string; when(at: number | null): string; day(at: number): string; num(n: number): string;
  btn(act: string, word: string, cls?: string): string; box(title: string, body: string, rule?: string): string; field(id: string, key: string, label: string, hint: string, mode?: string): string; table(head: string[], rows: string[][]): string;
  pick(id: string, key: string, label: string, opts: readonly (readonly [string, string])[], fixed?: boolean): string; scope(s: string): string; why(code: string): string; place(a: DevApp, id: string): string; readonly me: string; show(what: "secret" | "pass", value: string): void; readonly more: DevMore; /** The documentation for the command box, in the reader's language. */ readonly docsIn: (asked: readonly string[]) => { ok: boolean; text: string; json: unknown };
}
export interface DkRow { id: string; bad: boolean; top: string; under: string; end: string; open: string; more?: string; plain?: boolean }
const DK_TIMES: readonly (readonly [string, string])[] = [["24", "dp_col_day"], ["168", "hf_week"], ["720", "hf_month"], ["own", "dp_own_time"]];
/** Ready choices of what a key may do; "own" shows each permission with its own box. */
export const DK_USES: readonly (readonly [string, string])[] = [["read", "dp_reads"], ["all", "dp_use_all"], ["own", "dp_use_own"]];
export const dkScopes = (a: DevApp, use: string, own: readonly string[]): string[] => (use === "all" ? a.scopes : use === "own" ? a.scopes.filter((s) => own.includes(s)) : a.scopes.filter((s) => !devWrites(s)));
export const dkCareful = (scopes: readonly string[]): string[] => scopes.filter((s) => (DEVELOPERS.keys.careful as readonly string[]).includes(s));

/** The request in a language whose own library is enough: no package to add. Empty for a language written elsewhere. */
export function dkCode(lang: string, m: string, url: string, k: string, once: string, body: string | null): string {
  const text = JSON.stringify(body ?? "");      // the body as one written text: the same marks work in Go, Java and C#
  if (lang === "Go") return `package main\n\nimport (\n\t"fmt"\n\t"io"\n\t"net/http"${body !== null ? `\n\t"strings"` : ""}\n)\n\nfunc main() {\n\tq, _ := http.NewRequest("${m}", ${JSON.stringify(url)}, ${body !== null ? `strings.NewReader(${text})` : "nil"})\n\tq.Header.Set("Authorization", "Bearer ${k}")${once ? `\n\tq.Header.Set("Idempotency-Key", "${once}")` : ""}\n\ta, err := http.DefaultClient.Do(q)\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\tb, _ := io.ReadAll(a.Body)\n\tfmt.Println(a.StatusCode, string(b))\n}`;
  if (lang === "Java") return `import java.net.URI;\nimport java.net.http.*;\n\nclass Ask {\n  public static void main(String[] a) throws Exception {\n    var q = HttpRequest.newBuilder(URI.create(${JSON.stringify(url)}))\n      .header("Authorization", "Bearer ${k}")${once ? `\n      .header("Idempotency-Key", "${once}")` : ""}\n      .method("${m}", HttpRequest.BodyPublishers.${body !== null ? `ofString(${text})` : "noBody()"}).build();\n    var r = HttpClient.newHttpClient().send(q, HttpResponse.BodyHandlers.ofString());\n    System.out.println(r.statusCode() + " " + r.body());\n  }\n}`;
  if (lang === "C#") return `using var web = new HttpClient();\nvar q = new HttpRequestMessage(new HttpMethod("${m}"), ${JSON.stringify(url)});\nq.Headers.Add("Authorization", "Bearer ${k}");${once ? `\nq.Headers.Add("Idempotency-Key", "${once}");` : ""}${body !== null ? `\nq.Content = new StringContent(${text}, System.Text.Encoding.UTF8, "application/json");` : ""}\nvar a = await web.SendAsync(q);\nConsole.WriteLine($"{(int)a.StatusCode} {await a.Content.ReadAsStringAsync()}");`;
  if (lang === "Ruby") return `require "net/http"\n\nat = URI('${url}')\nq = Net::HTTP::${m[0]}${m.slice(1).toLowerCase()}.new(at, "Authorization" => "Bearer ${k}"${once ? `, "Idempotency-Key" => "${once}"` : ""})${body !== null ? `\nq.body = '${(body ?? "").replace(/[\\']/g, "\\$&")}'` : ""}\na = Net::HTTP.start(at.host, at.port, use_ssl: at.scheme == "https") { |web| web.request(q) }\nputs a.code, a.body`;
  return "";
}

const STEP: Record<string, string> = { key: "dp_key", network: "dp_networks", scope: "dp_permission", yes: "dp_step_yes", repeat: "", limit: "of_page_dev_usage", answer: "dp_answer" };
export class DkDesk {
  /** Which key is being changed or replaced, which request and which notice is open. */
  edit = ""; rolling = ""; req = ""; send = ""; hook = ""; gone = ""; net = ""; secret = ""; about = ""; private wide = false;
  private cli: DevCli | null = null; private said_: { line: string; out: CliOut }[] = [];
  readonly more: DkMore;
  constructor(private readonly h: DkHost) { this.more = new DkMore(h, () => h.more, (head, l) => this.list(head, l)); }
  close(): void { this.edit = this.rolling = this.req = this.send = this.hook = this.gone = this.net = this.secret = this.about = ""; }
  private code(s: string): string { return `<code dir="ltr" data-names="off">${this.h.esc(s)}</code>`; }
  private json(v: unknown): string { return `<pre class="dp-code" dir="ltr" data-names="off" tabindex="0">${this.h.esc(JSON.stringify(v, null, 2))}</pre>`; }
  keyName(k: DevKey): string { return `${k.name ? `<strong data-names="off">${this.h.esc(k.name)}</strong> ` : ""}<span class="of-why">${this.h.esc(this.h.t(`dp_env_${k.env}`))}</span> ${this.code(`…${k.hint}`)}`; }
  private careful(scopes: readonly string[]): string { const l = dkCareful(scopes); return l.length ? noticeHtml(this.h.t, { level: "warning", text: this.h.t("dp_careful") }) + `<ul class="rows dp-list" data-order="alpha">${l.map((s) => `<li data-label="${this.h.esc(s)}">${this.h.scope(s)}</li>`).join("")}</ul>` : ""; }
  private ticksOf(a: DevApp, p: string): string { const h = this.h; return `<fieldset class="dp-ticks"><legend>${h.esc(h.t("dp_permissions"))}</legend>${a.scopes.map((s) => { const v = `${p}|${s}`; return `<label class="dp-tick"><input type="checkbox" data-act="of:dp:tick:${h.esc(v)}"${h.ticks.has(v) ? " checked" : ""}>${h.scope(s)}</label>`; }).join("")}</fieldset>`; }

  /** A short list: what it is, what it means, when, and its whole story opened in its own place. */
  private list(head: readonly string[], l: readonly DkRow[]): string {
    return `<ul class="ddk-list" data-order="fixed" data-why="time_size" data-out-head="${this.h.esc(head.map((k) => this.h.t(k)).join("|"))}">${l.map((x) => `<li${x.bad ? ' class="bad"' : x.plain ? ' class="plain"' : ""}><div class="ddk-row"><div><p data-out>${x.top}</p>${x.under ? `<p class="of-why" data-out>${x.under}</p>` : ""}${x.end ? `<p class="of-why" data-out>${x.end}</p>` : ""}</div>${x.open}</div>${x.more ?? ""}</li>`).join("")}</ul>`;
  }

  // ---- keys
  keys(a: DevApp): string {
    const h = this.h;
    const cards = a.keys.map((k) => {
      if (this.edit === k.id) return this.change(a, k);
      const ok = h.X.works(k), unused = ok ? h.X.neverUsed(a.id, k.id) : [], act = ok ? `${h.btn(`keyedit:${k.id}`, "bu_change")}${h.btn(`keyroll:${k.id}`, "dp_roll")}${h.btn(`stop:${k.id}`, "ag_stop")}` : "";
      const facts: [string, string][] = [["of_col_state", h.esc(h.t(ok ? "dp_works" : k.stopped ? "ag_state_stopped" : "dp_ended"))], ["dp_ends", h.esc(h.day(k.ends))], ["dp_used", h.esc(h.when(k.used))], ...(k.place ? [["dp_place", `<span data-names="off">${h.esc(h.place(a, k.place))}</span>`] as [string, string]] : []), ...(h.X.nets(a, k).length ? [["dp_networks", `${this.netName(a, k.net)}${this.code(h.X.nets(a, k).join(", "))}`] as [string, string]] : []), ...(k.note ? [["acl_f_note", `<span data-names="off">${h.esc(k.note)}</span>`] as [string, string]] : [])];
      return `<section class="of-form ddk-key"><h3>${this.keyName(k)}</h3><dl class="ddk-facts">${facts.map(([n, v]) => `<div><dt>${h.esc(h.t(n))}</dt><dd>${v}</dd></div>`).join("")}</dl><p class="ddk-may">${k.scopes.map((s) => h.scope(s)).join("")}</p>
        ${unused.length ? `<div class="ddk-unused"><p>${h.esc(h.t("dp_unused"))}</p><p class="ddk-may">${unused.map((s) => h.scope(s)).join("")}</p><div class="acl-acts">${h.btn(`keytrim:${k.id}`, "dp_trim")}</div></div>` : ""}<div class="acl-acts">${h.btn(`keyreqs:${k.id}`, "of_page_dev_requests")}${act}</div>${this.rolling === k.id ? this.roll() : ""}</section>`;
    }).join("");
    return `${this.safe(a)}${cards || `<p class="note">${h.esc(h.t("dp_no_keys"))}</p>`}${this.make(a)}${this.pass(a)}${this.lists(a)}${this.blocked(a)}`;
  }
  /** A pass from one key: chosen permissions of that key, for a short time. */
  private pass(a: DevApp): string {
    const h = this.h, l = a.keys.filter((k) => h.X.works(k) && !a.agents.some((g) => g.id === k.id)); if (!l.length) return "";
    h.f["passfor"] ||= String(DEVELOPERS.watch.pass.usual); const pick = h.pick("dkPassKey", "passkey", "dp_key", l.map((k) => [k.id, `${k.name || h.t(`dp_env_${k.env}`)} …${k.hint}`] as const)), k = l.find((x) => x.id === h.f["passkey"]) ?? l[0]!;
    return h.box("dp_pass", `<p>${h.esc(h.t("dp_pass_rule"))}</p><div class="acl-form">${pick}${h.pick("dkPassFor", "passfor", "sn_f_minutes", DEVELOPERS.watch.pass.minutes.map((n) => [String(n), h.num(n)] as const), true)}</div><fieldset class="dp-ticks"><legend>${h.esc(h.t("dp_permissions"))}</legend>${k.scopes.map((s) => `<label class="dp-tick"><input type="checkbox" data-act="of:dp:tick:pass|${h.esc(s)}"${h.ticks.has(`pass|${s}`) ? " checked" : ""}>${h.scope(s)}</label>`).join("")}</fieldset><div class="acl-acts">${h.btn("passgo", "dp_pass")}</div>`);
  }
  /** The request log at the developer's own server or cloud: one address, what became of the last batch, and off again. */
  private away(a: DevApp): string {
    const h = this.h, o = a.out;
    const now = o ? `<dl class="ddk-facts"><div><dt>${h.esc(h.t("crl_f_address"))}</dt><dd>${this.code(o.url)}</dd></div><div><dt>${h.esc(h.t("of_col_state"))}</dt><dd>${h.esc(`${h.t(`dp_env_${o.env}`)} · ${h.t(o.on === "on" ? "ag_state_on" : "ag_state_stopped")}`)}</dd></div><div><dt>${h.esc(h.t("gr_col_sent"))}</dt><dd>${h.esc(h.num(o.sent))}</dd></div>${o.said ? `<div><dt>${h.esc(h.t("dp_answer"))}</dt><dd>${this.code(o.said)}</dd></div>` : ""}</dl>${o.now ? `<p>${h.esc(h.t("dp_tries", { n: o.tries }))}</p>` : ""}<div class="acl-acts">${o.on === "stopped" ? h.btn("logon", "dp_turn_on", "primary") : ""}${h.btn("lognow", "of_send_now")}${h.btn("logoff", "gl_delete_record")}</div>`
      : `<div class="acl-form">${h.field("dkLogAt", "logat", "dp_url", ["https:", "", "example.com", "log"].join("/"), ' dir="ltr" inputmode="url"')}${h.pick("dkLogEnv", "logenv", "of_page_dev_requests", [["test", h.t("of_page_dev_places")], ["live", h.t("dp_env_live")]])}</div><p class="note">${h.esc(h.t("dp_url_cloud"))}</p><div class="acl-acts">${h.btn("logset", "ex_add_line")}</div>`;
    return h.box("dp_log_out", `<p>${h.esc(h.t("dp_log_rule"))}</p>${now}`);
  }
  /** Every change to the app, its keys, team and addresses, the newest first. */
  changes(a: DevApp): string {
    const h = this.h, NAME: Record<string, string> = { app: "dp_app", blocked: "dp_blocked_list", hooks: "of_page_dev_notices", keys: "of_page_dev_keys", log: "dp_log_out", nets: "dp_nets", scopes: "dp_permissions", team: "dp_team" }, HOW: Record<string, string> = { made: "gl_col_made", changed: "fw_log_edited", replaced: "fw_log_superseded", stopped: "ag_log_stopped", deleted: "pt_ps_removed", on: "ag_state_on", off: "dp_off" };
    const any = ["", h.t("cc_any")] as const, people = [...new Set(a.did.map((x) => x.by))].sort(), l = h.X.watcher.changes(a, h.f["didwhat"] ?? "", h.f["didwho"] ?? "").slice(0, 30);
    return h.box("dp_did", `<p>${h.esc(h.t("dp_did_rule"))}</p><div class="acl-form ddk-seek">${h.pick("dkDidWhat", "didwhat", "of_col_what", [any, ...DEVELOPERS.watch.changes.what.map((x) => [x, h.t(NAME[x]!)] as const)])}${h.pick("dkDidWho", "didwho", "of_col_who", [any, ...people.map((x) => [x, `@${x}`] as const)])}</div><div class="acl-acts">${h.btn("didgo", "tc_find")}</div>${l.length ? this.list(["of_col_what", "cm_details", "gl_col_when"], l.map((d, i) => ({ id: `did${i}`, bad: false, plain: true, top: `<strong>${h.esc(`${h.t(NAME[d.what]!)}: ${h.t(HOW[d.how]!)}`)}</strong>`, under: d.about ? this.code(d.about) : "", end: `<span data-names="off">@${h.esc(d.by)}</span> · ${h.esc(h.when(d.at))}`, open: "" }))) : `<p class="note">${h.esc(h.t("dp_no_match"))}</p>`}`);
  }
  /** What is not safe yet about the live keys, each with the button that puts it right. */
  private safe(a: DevApp): string {
    const h = this.h; if (!a.keys.some((k) => k.env === "live" && h.X.works(k))) return ""; const l = new DevSafe(h.X).look(a.id);
    return h.box("dp_safe", l.length ? this.list(["dp_key", "acl_f_reason", "of_col_action"], l.map((x) => ({ id: `${x.key}${x.risk}`, bad: true, top: this.keyName(a.keys.find((k) => k.id === x.key)!), under: h.esc(h.t(`dp_safe_${x.risk}`, { n: h.num(x.n) })), end: "", open: x.risk === "networks" ? h.btn(`keyedit:${x.key}`, "bu_change") : x.risk === "idle" ? h.btn(`stop:${x.key}`, "ag_stop") : `<div class="acl-acts">${h.btn(`keyreqs:${x.key}`, "of_page_dev_requests")}${h.btn(`keyroll:${x.key}`, "dp_roll")}</div>` }))) : `<p>${h.esc(h.t("dp_safe_ok"))}</p>`);
  }
  private blocked(a: DevApp): string {
    const h = this.h; if (h.X.role(a, h.me) !== "owner") return "";
    return h.box("dp_blocked_list", `<p>${h.esc(h.t("dp_block_rule"))}</p>${a.blocked.length ? this.list(["crl_f_address", "of_col_action"], a.blocked.map((n) => ({ id: n, bad: false, top: this.code(n), under: "", end: "", open: h.btn(`unblock:${n}`, "gl_delete_record") }))) : ""}<div class="acl-form">${h.field("dkBlock", "blockat", "crl_f_address", "203.0.113.7", ' dir="ltr"')}</div><div class="acl-acts">${h.btn("blockadd", "ex_add_line")}</div>`);
  }
  private netName(a: DevApp, id: string | null): string { const n = a.nets.find((x) => x.id === id); return n ? `<strong data-names="off">${this.h.esc(n.name)}</strong> ` : ""; }
  private netPick(a: DevApp, id: string, key: string): string { return a.nets.length ? this.h.pick(id, key, "dp_nets", [["", "–"], ...a.nets.map((n) => [n.id, n.name] as const)]) : ""; }
  /** Lists of addresses that several keys use, and the one every new live key starts with. */
  private lists(a: DevApp): string {
    const h = this.h, ok = h.X.role(a, h.me) === "owner"; if (!ok) return "";
    const rows = a.nets.map((n) => ({ id: n.id, bad: false, top: `<strong data-names="off">${h.esc(n.name)}</strong>`, under: this.code(n.networks.join(", ")), end: h.esc(`${h.t("of_page_dev_keys")}: ${h.num(a.keys.filter((k) => k.net === n.id && h.X.works(k)).length)}${a.first === n.id ? ` · ${h.t("dp_net_first")}` : ""}`), open: `<div class="acl-acts">${h.btn(`netedit:${n.id}`, "bu_change")}${h.btn(`netgone:${n.id}`, "gl_delete_record")}</div>` }));
    return h.box("dp_nets", `${rows.length ? this.list(["crl_f_name", "dp_networks", "of_page_dev_keys"], rows) : ""}<div class="acl-form">${h.field("dkNetName", "nname", "crl_f_name", h.t("of_grid_eg", { x: "Office" }))}${h.field("dkNetAt", "nnets", "dp_networks", "203.0.113.0/24", ' dir="ltr"')}</div><label class="dp-tick"><input type="checkbox" data-act="of:dp:tick:nfirst|yes"${h.ticks.has("nfirst|yes") ? " checked" : ""}>${h.esc(h.t("dp_net_first"))}</label><div class="acl-acts">${h.btn("netsave", this.net ? "acl_save" : "ex_add_line")}${this.net ? h.btn("netback", "dp_cancel") : ""}</div>`);
  }
  private roll(): string {
    const h = this.h; h.f["keyhours"] ||= "24"; const opts = this.hours(DEVELOPERS.keys.roll_overlap_hours);
    return `<div class="acl-form">${h.pick("dkHours", "keyhours", "dp_old_for", opts, true)}</div><div class="acl-acts">${h.btn("rollgo", "dp_roll", "primary")}${h.btn("keyback", "dp_cancel")}</div>`;
  }
  private change(a: DevApp, k: DevKey): string {
    const h = this.h, now = a.scopes.filter((s) => h.ticks.has(`ked|${s}`));
    return `<section class="of-form" data-form="dkEdit"><h2>${this.keyName(k)}</h2><div class="acl-form">${h.field("dkEName", "ename", "crl_f_name", h.t("of_grid_eg", { x: "Nightly report" }))}${h.field("dkENote", "enote", "acl_f_note", h.t("of_grid_eg", { x: "Server 2" }))}${h.field("dkENet", "enet", "dp_networks", "203.0.113.0/24", ' dir="ltr"')}${this.netPick(a, "dkEList", "elist")}</div>${this.ticksOf(a, "ked")}${this.careful(now)}<div class="acl-acts">${h.btn("keysave", "acl_save", "primary")}${h.btn("keyback", "dp_cancel")}</div></section>`;
  }
  private make(a: DevApp): string {
    const h = this.h, use = h.f["keyuse"] || "read", days = [["7", "7"], ["30", "30"], ["90", "90"], ["365", "365"]].map(([v, n]) => [v!, h.t("so_days", { n: h.num(Number(n)) })] as const); h.f["keydays"] ||= "90";
    const own = a.scopes.filter((s) => h.ticks.has(`knew|${s}`)), may = dkScopes(a, use, own);
    return h.box("dp_make_key", `<div class="acl-form">${h.field("dkName", "kname", "crl_f_name", h.t("of_grid_eg", { x: "Nightly report" }))}${h.field("dkNote", "knote", "acl_f_note", h.t("of_grid_eg", { x: "Server 2" }))}${h.pick("dkUse", "keyuse", "dp_permissions", DK_USES.map(([v, w]) => [v, h.t(w)] as const), true)}${h.pick("dkDays", "keydays", "dp_ends", days, true)}${h.field("dpNet", "net", "dp_networks", "203.0.113.0/24", ' dir="ltr"')}${this.netPick(a, "dkList", "klist")}</div>${use === "own" ? this.ticksOf(a, "knew") : `<p class="ddk-may">${may.map((s) => h.scope(s)).join("")}</p>`}${this.careful(may)}<p class="note">${h.esc(h.t("dp_networks_rule"))}</p><div class="acl-acts">${h.btn("key:test", "dp_new_test", "primary")}${h.btn("key:live", "dp_new_live")}</div>`);
  }

  // ---- requests
  seek(): DevSeek {
    const f = this.h.f, s = (k: string): string => f[k] ?? ""; const w = this.more.time(); return { hours: w.hours, ...(w.own ? { from: w.from, to: w.to } : {}), bad: s("rqres") === "bad", ...(s("rqmethod") ? { method: s("rqmethod") } : {}), ...(s("rqscope") ? { scope: s("rqscope") } : {}), ...(s("rqcode") ? { code: s("rqcode") } : {}), ...(s("rqkey") ? { key: s("rqkey") } : {}), ...(s("rqshop") ? { business: s("rqshop") } : {}), ...(s("rqabout") ? { about: /[?&]view=([\w-]+)/.exec(s("rqabout"))?.[1] ?? s("rqabout") } : {}) };
  }
  clear(): void { for (const k of ["rqres", "rqmethod", "rqscope", "rqcode", "rqkey", "rqshop", "rqabout"]) this.h.f[k] = ""; this.req = ""; }
  private bars(a: DevApp, hours: number): string {
    const h = this.h, w = this.more.time(), parts = w.own ? 24 : hours === 24 ? 24 : hours === 168 ? 7 : 30, g = h.X.graph(a.id, hours, parts, w.to), all = g.reduce((n, x) => n + x.good + x.bad, 0), bad = g.reduce((n, x) => n + x.bad, 0), top = Math.max(1, ...g.map((x) => x.good + x.bad)), told = g.reduce((n, x) => n + x.told, 0), lost = g.reduce((n, x) => n + x.lost, 0);
    return `<p>${h.esc(h.t("dp_day", { n: h.num(all), bad: h.num(bad) }))}</p><div class="ddk-bars" role="img" aria-label="${h.esc(h.t("dp_day", { n: h.num(all), bad: h.num(bad) }))}">${g.map((x) => `<span title="${h.esc(h.when(x.from))}"><i class="bad" style="block-size:${Math.round((x.bad * 100) / top)}%"></i><i style="block-size:${Math.round((x.good * 100) / top)}%"></i></span>`).join("")}</div><p class="ddk-ends"><span>${h.esc(h.when(g[0]!.from))}</span><span>${h.esc(h.when(w.to))}</span></p>${told + lost ? `<p>${h.esc(h.t("of_page_dev_notices"))}: ${h.esc(h.num(told + lost))} · ${h.esc(h.t("bu_p_failed"))}: ${h.esc(h.num(lost))}</p>` : ""}`;
  }
  requests(a: DevApp): string {
    const h = this.h, q = this.seek(), hours = q.hours ?? 168; h.f["rqhours"] ||= "168"; const l = h.X.seek(a.id, q).slice(0, 50), known = h.X.requests(a.id), uniq = (x: (string | null)[]): string[] => [...new Set(x.filter((y): y is string => !!y))].sort(), any = ["", h.t("cc_any")] as const;
    const groups = h.X.groups(a.id, hours, q), busy = Object.entries(q).some(([k, v]) => !["hours", "from", "to"].includes(k) && !!v);
    const pick = (id: string, key: string, label: string, opts: readonly (readonly [string, string])[]): string => h.pick(id, key, label, [any, ...opts]);
    const seek = `<div class="acl-form ddk-seek">${h.pick("dkHoursOf", "rqhours", "gl_col_period", DK_TIMES.map(([v, w]) => [v, h.t(w)] as const), true)}${this.more.timeFields()}${h.pick("dkRes", "rqres", "dp_answer", [any, ["bad", h.t("dp_only_bad")]])}${pick("dkMethod", "rqmethod", "of_col_method", uniq(known.map((r) => r.method)).map((x) => [x, x] as const))}${pick("dkScope", "rqscope", "dp_permission", uniq(known.map((r) => r.scope)).map((x) => [x, x] as const))}${pick("dkCode", "rqcode", "acl_f_reason", uniq(known.map((r) => r.code)).map((x) => [x, x] as const))}${pick("dkKey", "rqkey", "dp_key", a.keys.map((k) => [k.id, `${k.name || h.t(`dp_env_${k.env}`)} …${k.hint}`] as const))}${pick("dkShop", "rqshop", "of_entity_business", uniq(known.map((r) => r.place ?? r.business)).map((x) => [x, h.place(a, x)] as const))}${h.field("dkAbout", "rqabout", "dk_number", h.t("of_grid_eg", { x: "sample-1" }), ' dir="ltr"')}</div><div class="acl-acts">${h.btn("rqgo", "tc_find", "primary")}${busy ? h.btn("rqclear", "dp_all") : ""}</div>`;
    return `${this.more.timeWrong()}${h.box("of_page_stat_overview", this.bars(a, hours))}${this.more.speed(a)}
      ${groups.length ? h.box("dp_failed_by", this.list(["dp_request", "acl_f_reason", "dr_f_time"], groups.map((g) => ({ id: `${g.code}${g.method}${g.scope}`, bad: true, top: `<strong>${this.code(g.code)}</strong> ${this.code(`${g.method} ${g.scope}`)}`, under: `${h.esc(h.why(g.code))}`, end: `${h.esc(h.t("bd_unit_count"))}: ${h.esc(h.num(g.times))} · ${h.esc(h.when(g.last))}`, open: h.btn(`rqgroup:${g.code}:${g.method}:${g.scope}`, "dp_open") })))) : ""}
      ${this.away(a)}${h.box("of_page_dev_requests", `${seek}${l.length ? this.list(["dp_request", "dp_answer", "dr_f_time"], l.map((r) => ({ id: r.id, bad: !!r.code, top: `<strong>${h.esc(r.status)}</strong> ${this.code(`${r.method} ${r.scope}`)}`, under: h.esc(r.code ? h.why(r.code) : h.t(r.again ? "dp_same" : "dp_fine")), end: `<span data-names="off">${h.esc(h.place(a, r.place ?? r.business))}</span> · ${h.esc(h.when(r.at))}`, open: this.req === r.id ? "" : h.btn(`rqopen:${r.id}`, "dp_open"), more: this.req === r.id ? this.request(a, r) : "" }))) : `<p class="note">${h.esc(h.t(known.length ? "dp_no_match" : "dp_no_requests"))}</p>`}`)}${this.more.events(a)}`;
  }
  private said(r: DevReq): string { const h = this.h; return `<strong>${h.esc(r.status)}</strong> <span class="of-why">${h.esc(r.code ? h.why(r.code) : h.t(r.again ? "dp_same" : "dp_fine"))}</span>`; }
  /** The address of one request: it opens for the app's own team and nobody else. Pasted where a number goes, it finds the request too. */
  link(r: DevReq): string { return `${["https:", "", "app.lynkomni.com", "developers"].join("/")}?view=${r.id}`; }
  /** Everything about one request; its number is what support asks for. A key or a card number is never in what was kept. */
  private request(a: DevApp, r: DevReq): string {
    const h = this.h, k = a.keys.find((x) => x.id === r.key), facts: [string, string][] = [["dr_f_time", h.esc(h.when(r.at))], ["dp_answer", this.said(r)], ["dp_key", k ? this.keyName(k) : "–"], ["of_entity_business", h.esc(h.place(a, r.place ?? r.business))], ["crl_f_address", this.code(r.address || "–")], ["gl_col_version", this.code(r.version || a.version)]];
    return `<div class="ddk-one">${copyFieldHtml(h.t, { name: h.t("dk_number"), value: r.id })}${copyFieldHtml(h.t, { name: h.t("gl_col_link"), value: this.link(r) })}<dl class="ddk-facts">${facts.map(([n, v]) => `<div><dt>${h.esc(h.t(n))}</dt><dd>${v}</dd></div>`).join("")}</dl>${r.sent === null || r.sent === undefined ? "" : `<h3>${h.esc(h.t("bd_deliveries"))}</h3>${this.json(r.sent)}`}${r.got === null || r.got === undefined ? "" : `<h3>${h.esc(h.t("dp_answer"))}</h3>${this.json(r.got)}`}<h3>${h.esc(h.t("dp_steps"))}</h3><ol class="rows dp-list" data-order="fixed" data-why="steps">${dvSteps(r).map((s) => `<li><span>${h.esc(STEP[s.step] ? h.t(STEP[s.step]!) : "Idempotency-Key")}</span> <span class="of-why">${h.esc(h.t(s.state === "passed" ? "dp_fine" : s.state === "stopped" ? "bu_p_failed" : "dp_step_not"))}</span></li>`).join("")}</ol>${this.more.beside(a, r.record)}<div class="acl-acts">${r.address && r.key && h.X.role(a, h.me) === "owner" && !a.blocked.includes(r.address) ? h.btn(`block:${r.address}`, "dp_block") : ""}${h.btn(`rqtry:${r.scope}`, "of_page_dev_try", "primary")}${r.record && r.place ? h.btn(`rqrec:${r.place}:${r.record}`, "of_page_dev_record") : ""}${h.btn("rqclose", "gr_close")}</div></div>`;
  }

  // ---- server addresses and their notices
  hooks(a: DevApp): string { return `${a.hooks.length > 1 ? this.all(a) : ""}${a.hooks.map((x) => this.one(a, x)).join("")}`; }
  /** The notices of every address together, the newest first. */
  private all(a: DevApp): string {
    const h = this.h, f = h.f, l = a.hooks.flatMap((x) => x.sends.map((s) => ({ x, s }))), about = (f["naabout"] ?? "").trim(), any = ["", h.t("cc_any")] as const, uniq = (x: string[]): string[] => [...new Set(x)].sort();
    const hit = l.filter(({ s }) => (!f["natype"] || s.type === f["natype"]) && (!f["nastate"] || s.state === f["nastate"]) && (!about || s.about === about || s.event === about)).sort((p, q) => q.s.first - p.s.first || q.s.n - p.s.n).slice(0, 20);
    return l.length ? h.box("of_page_dev_notices", `<div class="acl-form ddk-seek">${h.pick("dkNaType", "natype", "sc_col_event", [any, ...uniq(l.map(({ s }) => s.type)).map((x) => [x, x] as const)])}${h.pick("dkNaState", "nastate", "of_col_state", [any, ...uniq(l.map(({ s }) => s.state)).map((x) => [x, h.t(`st_${x}`)] as const)])}${h.field("dkNaAbout", "naabout", "of_col_record", h.t("of_grid_eg", { x: "sample-1" }), ' dir="ltr"')}</div><div class="acl-acts">${h.btn("nafind", "tc_find")}</div>${hit.length ? this.list(["sc_col_event", "of_col_state", "dr_f_time"], hit.map(({ x, s }) => ({ id: `all${s.id}`, bad: s.state === "failed", top: `${this.code(s.type)} ${this.code(s.about)}`, under: h.esc(h.t(`st_${s.state}`)), end: `${this.code(x.url)} · ${h.esc(h.when(s.first))}`, open: this.wide && this.send === s.id ? "" : h.btn(`ntopen:${x.id}:${s.id}:all`, "dp_open"), more: this.wide && this.send === s.id ? this.notice(x, s) : "" }))) : `<p class="note">${h.esc(h.t("dp_no_match"))}</p>`}`) : "";
  }
  private one(a: DevApp, x: DevHook): string {
    const h = this.h, bad = x.sends.some((s) => s.state === "failed"), state = h.t(x.on === "on" ? "ag_state_on" : x.on === "off" ? "dp_off" : "ag_state_stopped"), want = h.f[`nt_${x.id}`] ?? "", kinds = [...new Set(x.sends.map((s) => s.type))].sort();
    const l = x.sends.filter((s) => (!want || s.type === want) && (h.f[`ns_${x.id}`] !== "failed" || s.state === "failed" || s.log.some((y) => !/^2\d\d$/.test(y.said)))).slice(-20).reverse();
    const seek = x.sends.length > 1 ? `<div class="acl-form">${h.pick(`dkT${x.id}`, `nt_${x.id}`, "sc_col_event", [["", h.t("cc_any")], ...kinds.map((k) => [k, k] as const)])}${h.pick(`dkS${x.id}`, `ns_${x.id}`, "of_col_state", [["", h.t("cc_any")], ["failed", h.t("dp_only_bad")]])}</div>` : "";
    return `<section class="of-form"><h2><code dir="ltr" data-names="off" class="dp-url">${h.esc(x.url)}</code></h2>${x.note ? `<p data-names="off">${h.esc(x.note)}</p>` : ""}<p>${h.esc(`${h.t(`dp_env_${x.env}`)} · ${state} · ${h.t("gl_col_version")} `)}${this.code(a.version)}</p><p class="ddk-may">${x.events.map((e) => this.code(e)).join(" ")}</p>${x.on === "stopped" ? noticeHtml(h.t, { level: "error", text: h.t("dp_hook_stopped"), how: h.t("dp_hook_fix") }) : ""}
      ${seek}${x.sends.length ? (l.length ? this.list(["sc_col_event", "of_col_state", "fb_col_tries"], l.map((s) => ({ id: s.id, bad: s.state === "failed", top: `<strong>${h.esc(s.n)}</strong> ${this.code(s.type)}`, under: h.esc(h.t(`st_${s.state}`)), end: h.esc(s.next !== null && s.tries ? h.t("dp_next", { n: s.tries, when: h.when(s.next) }) : h.t("dp_tries", { n: s.tries })), open: !this.wide && this.send === s.id ? "" : h.btn(`ntopen:${x.id}:${s.id}`, "dp_open"), more: !this.wide && this.send === s.id ? this.notice(x, s) : "" }))) : `<p class="note">${h.esc(h.t("dp_no_match"))}</p>`) : `<p class="note">${h.esc(h.t("dp_no_notices"))}</p>`}
      ${this.hook === x.id ? this.changeHook(a, x) : ""}${this.secret === x.id ? this.newSecret() : ""}${this.gone === x.id ? `<p>${h.esc(h.t("dp_hook_sure"))}</p><div class="acl-acts">${h.btn(`hookgone:${x.id}`, "gl_delete_record", "primary")}${h.btn("hookback", "dp_cancel")}</div>` : ""}
      <div class="acl-acts">${bad ? h.btn(`resend:${x.id}`, "dp_resend", "primary") : ""}${h.btn(`hookedit:${x.id}`, "bu_change")}${h.btn(`secret:${x.id}`, "dp_roll_secret")}${h.btn(`hook:${x.id}`, x.on === "on" ? "dp_turn_off" : "dp_turn_on")}${this.gone === x.id ? "" : h.btn(`hooksure:${x.id}`, "gl_delete_record")}</div></section>`;
  }
  private hours(l: readonly number[]): (readonly [string, string])[] { const h = this.h; return l.map((n) => [String(n), n === 0 ? h.t("gr_when_now") : n < 72 ? h.t("of_hours", { n: h.num(n) }) : h.t("so_days", { n: h.num(n / 24) })] as const); }
  private newSecret(): string { const h = this.h; h.f["sechours"] ||= "24"; return `<div class="ddk-one"><div class="acl-form">${h.pick("dkSecHours", "sechours", "dp_secret_for", this.hours(DEVELOPERS.webhooks.roll_overlap_hours), true)}</div><div class="acl-acts">${h.btn("secretgo", "dp_roll_secret", "primary")}${h.btn("secretback", "dp_cancel")}</div></div>`; }

  // ---- what needs the developer, the list before going live, the app itself
  health(a: DevApp): string {
    const h = this.h, l = [...h.X.check(a.id)].reverse(), on = l.filter((x) => x.ended === null), was = l.filter((x) => x.ended !== null);
    return h.box("cs_col_health", `${on.length ? this.list(["of_col_what", "acl_f_reason", "pa_col_since"], on.map((x) => this.alert(a, x))) : `<p>${h.esc(h.t("dp_calm"))}</p>`}${was.length ? `<h3>${h.esc(h.t("ct_history"))}</h3>${this.list(["of_col_what", "acl_f_reason", "pa_col_since"], was.slice(0, 10).map((x) => ({ ...this.alert(a, x), bad: false, open: "" })))}` : ""}`);
  }
  /** One line of what needs the developer, for the list over all apps. */
  need(a: DevApp, x: DevAlert): string { const l = this.alert(a, x); return `${l.top} · ${l.under}`; }
  private alert(a: DevApp, x: DevAlert): { id: string; bad: boolean; top: string; under: string; end: string; open: string } {
    const h = this.h, k = a.keys.find((y) => y.id === x.about), w = a.hooks.find((y) => y.id === x.about), day = h.X.health(a.id), limit = DEVELOPERS.plans[h.X.plan];
    const [top, under, open]: [string, string, string] = x.kind === "failing" ? [h.esc(h.t("dp_failed_by")), h.esc(`${h.t("dp_day", { n: h.num(day.calls), bad: h.num(day.bad) })} ${h.why(x.code)}`), h.btn(`rqshow:${x.code}`, "dp_open")]
      : x.kind === "own" ? [this.more.alarmName(a, x.about), h.esc(`${h.t("bu_p_failed")}: ${h.num(x.n)}`), h.btn(x.code === "notices" ? "goto:dev_notices" : `rqshow:${x.code === "any" ? "" : x.code}`, "dp_open")]
      : x.kind === "limit" ? [h.esc(h.t("of_page_dev_usage")), h.esc(h.t("dp_used_of", { n: h.num(x.n), limit: h.num(limit ?? 0) })), h.btn("goto:dev_usage", "dp_open")]
      : x.kind === "address" ? [w ? this.code(w.url) : h.esc(h.t("of_page_dev_notices")), h.esc(x.code ? `${h.t("dp_hook_stopped")} ${h.t("dp_hook_fix")}` : `${h.t("bu_p_failed")}: ${h.num(x.n)}`), h.btn("goto:dev_notices", "dp_open")]
      : [k ? this.keyName(k) : h.esc(h.t("dp_key")), h.esc(x.kind === "blocked" ? h.t("dp_blocked") : `${h.t("dp_ends")}: ${k ? h.day(k.ends) : "–"}`), k ? (x.kind === "blocked" ? h.btn(`keyreqs:${k.id}`, "of_page_dev_requests") : h.btn(`keyroll:${k.id}`, "dp_roll")) : ""];
    return { id: x.id, bad: true, top: `<strong>${top}</strong>`, under, end: h.esc(x.ended === null ? h.when(x.at) : `${h.when(x.at)} – ${h.when(x.ended)}`), open };
  }
  before(a: DevApp): string {
    const h = this.h, w = { tried: ["of_page_dev_try", "dev_try"], key: ["dp_new_live", "dev_keys"], networks: ["dp_networks", "dev_keys"], notices: ["dp_add_hook", "dev_notices"], team: ["dp_team", "dev_apps"] } as const, l = h.X.ready(a); if (l.every((x) => x.done)) return "";
    return h.box("gv_before_live", this.list(["of_col_what", "of_col_state", "of_col_action"], l.map((x) => ({ id: x.what, bad: false, plain: !x.done, top: h.esc(h.t(w[x.what][0])), under: h.esc(h.t(x.done ? "of_done" : "of_to_do")), end: "", open: x.done || x.what === "team" ? "" : h.btn(`goto:${w[x.what][1]}`, "dp_open") }))));
  }
  /** The name of the app, and the app gone. */
  itself(a: DevApp): string {
    const h = this.h; if (this.about !== a.id) return "";
    return `<section class="of-form"><h2 data-names="off">${h.esc(a.name)}</h2><div class="acl-form">${h.field("dkAppName", "appname", "crl_f_name", h.t("of_grid_eg", { x: "Till Reports" }))}</div><div class="acl-acts">${h.btn("appsave", "acl_save", "primary")}${h.btn("appback", "dp_cancel")}</div>${this.more.hand(a)}<p>${h.esc(h.t("dp_app_sure", { name: a.name }))}</p><div class="acl-acts">${h.btn("appgone", "gl_delete_record")}</div></section>`;
  }
  // ---- commands typed on the page: the very ones of lynkdev on a computer
  shell(a: DevApp): string {
    const h = this.h, l = this.tips(a);
    return h.box("dp_shell", `${this.said_.map((x) => `<div class="ddk-one"><p>${this.code(`$ lynkdev ${x.line}`)}</p><pre class="dp-code" dir="ltr" lang="en" data-names="off" tabindex="0">${h.esc(x.out.text)}</pre></div>`).join("")}<div class="acl-form">${h.field("dkCmd", "cmd", "dp_shell", h.t("of_grid_eg", { x: l[1] ?? "help" }), ' dir="ltr" autocapitalize="off" autocomplete="off" spellcheck="false"')}</div><div class="acl-acts">${h.btn("cmdgo", "gl_run", "secondary")}${this.said_.length ? h.btn("cmdclear", "sc_scr_clear") : ""}</div><div class="acl-acts ddk-tips">${l.map((x, i) => `<button type="button" class="secondary" data-act="of:dp:cmdtip:${i}">${this.code(x)}</button>`).join("")}</div>`);
  }
  tip(a: DevApp, i: number): string { return this.tips(a)[i] ?? "help"; }
  private tips(a: DevApp): string[] { const r = a.scopes.find((s) => !devWrites(s)), get = r ? `get ${r.slice(0, r.lastIndexOf(".")).replace(":", "/")}` : "scopes"; return ["key", get, "log --errors", "places", "docs errors", "help"]; }
  /** Runs one line on what the page shows. The words of the tool are those of the command line, so they stay in English. */
  type(a: DevApp, place: string, line: string): string {
    const h = this.h, w = line.trim().replace(/^lynkdev\s+/, ""); if (!w) return a.id; this.cli ??= new DevCli(null, h.X.now); this.cli.docs = h.docsIn; const c = this.cli.on(h.X, h.me, a.id, place), out = c.run(cliWords(w)); this.said_ = [...this.said_, { line: w, out }].slice(-8); return c.where.app || a.id;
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
      case "block": say(new DevSafe(h.X).block(a.id, h.me, [v]), "dp_saved"); return true;
      case "blockadd": if (say(new DevSafe(h.X).block(a.id, h.me, (h.f["blockat"] ?? "").split(/[,\s]+/)), "dp_saved")) h.f["blockat"] = ""; return true;
      case "unblock": say(new DevSafe(h.X).unblock(a.id, h.me, v), "gl_ok_deleted"); return true;
      case "keyedit": { const key = a.keys.find((x) => x.id === v); if (!key) return true; this.close(); this.edit = v; clear("ked"); for (const s of key.scopes) h.ticks.add(`ked|${s}`); h.f["ename"] = key.name; h.f["enote"] = key.note; h.f["enet"] = key.networks.join(", "); h.f["elist"] = key.net ?? ""; return true; }
      case "keyroll": this.close(); this.rolling = v; return true;
      case "passgo": this.givePass(a, false, say, prove); return true;
      case "logset": { const r = X.watcher.setOut(a.id, me, h.f["logenv"] === "live" ? "live" : "test", h.f["logat"] ?? ""); if (say(r, "dp_saved") && r.ok) { h.show("secret", r.secret); h.f["logat"] = ""; } return true; }
      case "logoff": say(X.watcher.stopOut(a.id, me), "gl_ok_deleted"); return true;
      case "logon": say(X.watcher.again(a.id, me), "dp_saved"); return true;
      case "lognow": X.watcher.send(X.server); return true;
      case "didgo": return true;
      case "keyback": this.edit = this.rolling = ""; return true;
      case "keysave": this.save(a, false, say, prove); return true;
      case "keytrim": { const key = a.keys.find((x) => x.id === v), drop = X.neverUsed(a.id, v); if (key) say(X.editKey(a.id, me, v, false, { scopes: key.scopes.filter((s) => !drop.includes(s)) }), "dp_saved"); return true; }
      case "keyreqs": this.clear(); h.f["rqkey"] = v; h.f["rqhours"] = "720"; return true;
      case "netedit": { const n = a.nets.find((x) => x.id === v); if (!n) return true; this.net = v; h.f["nname"] = n.name; h.f["nnets"] = n.networks.join(", "); clear("nfirst"); if (a.first === v) h.ticks.add("nfirst|yes"); return true; }
      case "netback": this.net = ""; h.f["nname"] = h.f["nnets"] = ""; clear("nfirst"); return true;
      case "netsave": this.saveNet(a, false, say, prove); return true;
      case "netgone": say(X.dropNet(a.id, me, v), "gl_ok_deleted"); return true;
      case "nafind": return true;
      case "secret": this.close(); this.secret = v; return true;
      case "secretback": this.secret = ""; return true;
      case "appedit": this.close(); this.about = v; h.f["appname"] = X.app(v)?.name ?? ""; return true;
      case "appback": this.about = ""; return true;
      case "appsave": if (say(X.rename(a.id, me, h.f["appname"] ?? ""), "dp_saved")) this.about = ""; return true;
      case "cmdclear": this.said_ = []; return true;
      case "rqgo": return true;
      case "rqclear": this.clear(); return true;
      case "rqgroup": this.clear(); h.f["rqcode"] = v; h.f["rqmethod"] = more[0] ?? ""; h.f["rqscope"] = more.slice(1).join(":"); h.f["rqres"] = "bad"; return true;
      case "rqopen": this.req = v; return true;
      case "rqclose": this.req = ""; return true;
      case "ntopen": this.send = more[0] ?? ""; this.wide = more[1] === "all"; return true;
      case "ntclose": this.send = ""; return true;
      case "ntagain": if (say(X.resendOne(a.id, me, v, more[0] ?? ""), "pa_ok_delivered")) X.deliver(); return true;
      case "hookedit": { const x = a.hooks.find((y) => y.id === v); if (!x) return true; this.close(); this.hook = v; clear("hev"); for (const e of x.events) h.ticks.add(`hev|${e}`); h.f["hnote"] = x.note; return true; }
      case "hookback": this.hook = this.gone = ""; return true;
      case "hookall": for (const e of X.eventsFor(a)) h.ticks.add(`${v}|${e}`); return true;
      case "hooksave": if (say(X.setEvents(a.id, me, v, chosen("hev")), "dp_saved")) { X.noteHook(a.id, me, v, h.f["hnote"] ?? ""); this.hook = ""; } return true;
      case "hooksure": this.close(); this.gone = v; return true;
      case "hookgone": if (say(X.removeHook(a.id, me, v), "gl_ok_deleted")) this.gone = ""; return true;
      default: return this.more.act(a, k, v, say, prove);
    }
  }
  givePass(a: DevApp, proved: boolean, say: (r: { ok: boolean; why?: string }, word: string) => boolean, prove: (what: string) => void): void {
    const h = this.h, kid = h.f["passkey"] ?? "", k = a.keys.find((x) => x.id === kid), r = h.X.watcher.give(a.id, h.me, kid, (k?.scopes ?? []).filter((s) => h.ticks.has(`pass|${s}`)), Number(h.f["passfor"] || 15), proved); if (!r.ok && r.why === "prove") return prove("pass");
    if (say(r, "dp_pass_ready") && r.ok) { h.show("pass", r.pass); for (const x of [...h.ticks]) if (x.startsWith("pass|")) h.ticks.delete(x); }
  }
  saveNet(a: DevApp, proved: boolean, say: (r: { ok: boolean; why?: string }, word: string) => boolean, prove: (what: string) => void): void {
    const h = this.h, r = h.X.setNet(a.id, h.me, this.net || null, h.f["nname"] ?? "", (h.f["nnets"] ?? "").split(/[\s,;]+/).filter(Boolean), proved); if (!r.ok && r.why === "prove") return prove("netsave");
    if (say(r, "dp_saved") && r.ok) { const yes = h.ticks.has("nfirst|yes"); if (yes || a.first === r.net.id) h.X.firstNet(a.id, h.me, yes ? r.net.id : null); this.net = ""; h.f["nname"] = h.f["nnets"] = ""; h.ticks.delete("nfirst|yes"); }
  }
  /** The change of a key; more for a live key asks for the proof first. */
  save(a: DevApp, proved: boolean, say: (r: { ok: boolean; why?: string }, word: string) => boolean, prove: (what: string) => void): void {
    const h = this.h, r = h.X.editKey(a.id, h.me, this.edit, proved, { name: h.f["ename"] ?? "", note: h.f["enote"] ?? "", scopes: a.scopes.filter((s) => h.ticks.has(`ked|${s}`)), networks: (h.f["enet"] ?? "").split(/[\s,;]+/).filter(Boolean), net: h.f["elist"] || null });
    if (!r.ok && r.why === "prove") return prove("keysave"); if (say(r, "dp_saved")) this.edit = "";
  }
}
