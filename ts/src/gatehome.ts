/** The screens of what a person looks after at their gate (master blueprint 90; claude/lynkomni-options-lynkgate.md piece 2): inviting for
 *  any day and hours, a delivery, every week or a key for family; sending a pass; saying yes or no when somebody stands at the gate; own
 *  and hired vehicles; a company's own vehicles; a note for visitors; a parking space kept ahead; trips as a file. The rules are
 *  ts/src/gatehomelive.ts. Acts gh:…; typing data-in gh:…; words ga_h_ (web/gate). */
import { GATE_RULES } from "./gate.generated.js";
import type { GtPass } from "./gatelive.js";
import type { LiveGateHome, HoKind } from "./gatehomelive.js";
import type { GsKind } from "./gatespotslive.js";
import { emailCheck, emailFieldHtml, type EmailCtx } from "./emailfield.js";
import { EMAIL_DOMAINS } from "./phone.generated.js";
import { noticeHtml } from "./errorbox.js";
import { deliverOutput, OUTPUT_KINDS, outputsHtml, type DocCell, type OutDoc, type OutputKind } from "./outputs.js";

const GHV = GATE_RULES.home, GH_FIX = 'data-order="fixed" data-why="most_used"', GH_TIME = 'data-order="fixed" data-why="time_size"';
const GH_KIND: Record<HoKind, string> = { visitor: "ga_h_k_visitor", delivery: "ga_h_k_delivery", weekly: "ga_h_k_weekly", family: "ga_h_k_family" };
const GH_SPACE: Record<GsKind, string> = { any: "ga_st_k_any", wide: "ga_st_k_wide", family: "ga_st_k_family", charging: "ga_r_bays", motorbike: "ga_st_k_moto", bicycle: "ga_st_k_bike" };
export interface GhHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number) => string; money: (n: number) => string; decimals: () => number; clock: (s: number) => string; date: (s: number) => string; hours: (minute: number) => string; weekday: (d: number) => string; long: (hours: number) => string; chip: (s: "queued" | "sent") => string;
  online: () => boolean; siteName: (id: string) => string; /** Where the person lives or works, their account there, and where they park. */ home: () => { site: string; account: string }; park: () => string; email: EmailCtx; out: () => { lang: string; dir: "ltr" | "rtl" }; redraw: () => void; H: () => LiveGateHome;
}
export function gateHome(h: GhHost) {
  const { t, esc, num } = h; let kind: HoKind = "visitor", day: "today" | "tomorrow" | "other" = "today", days = new Set<number>(), made = "", send = "", email = "", ask = "", done = "", bad: { at: string; word: string; how: string } | null = null; const sent = new Map<string, "queued" | "sent">(), F: Record<string, string> = {};
  const wipe = (...k: string[]): void => { for (const x of k) delete F[x]; };
  const btn = (a: string, word: string, main = false, cloud = true): string => `<button type="button" class="${main ? "primary" : "ghost"}" data-act="gh:${a}"${cloud && !h.online() ? ` disabled data-why="${esc(t("fd_go_online"))}"` : ""}>${esc(t(word))}</button>`, small = (a: string, word: string, about: string): string => `<button type="button" class="ghost" data-act="gh:${a}" aria-label="${esc(`${t(word)}: ${about}`)}"${h.online() ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`}>${esc(t(word))}</button>`;
  const press = (a: string, words: string, on: boolean): string => `<button type="button" class="ghost" aria-pressed="${on}" data-act="gh:${a}">${esc(words)}</button>`, group = (word: string, inside: string, order = GH_FIX): string => `<p id="gh_l_${word}">${esc(t(word))}</p><div class="gp-acts" role="group" aria-labelledby="gh_l_${word}" ${order}>${inside}</div>`;
  const field = (k: string, word: string, hint: string, more = ""): string => `<label class="gp-f" for="gh_${k}"><span>${esc(t(word))}</span><input id="gh_${k}" data-in="gh:${k}" value="${esc(F[k] ?? "")}" placeholder="${esc(hint)}" autocomplete="off"${more}></label>`;
  const pick = (k: string, word: string, value: string, opts: readonly (readonly [string, string])[], order = GH_TIME): string => `<label class="gp-f" for="gh_${k}"><span>${esc(t(word))}</span><select id="gh_${k}" data-pick="gh:${k}" ${order}>${opts.map(([v, w]) => `<option value="${esc(v)}"${v === (F[k] ?? value) ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></label>`;
  const card = (title: string, inside: string, id = title): string => `<section class="gp-card" aria-labelledby="gh_${id}"><h3 id="gh_${id}">${esc(t(title))}</h3>${inside}</section>`, say = (at: string, id: string): string => (bad?.at === at ? noticeHtml(t, { level: "error", text: t(bad.word), field: id, how: t(bad.how) }) : "");
  const WHY: Record<string, readonly [string, string]> = { name_missing: ["ga_st_need_name", "ga_need_how"], plate: ["ga_st_p_plate", "ga_need_how"], times: ["ga_h_times", "ga_need_how"], too_long: ["ga_h_times", "ga_need_how"], too_many: ["ga_h_keys_full", "ga_h_keys_how"], no_room: ["ga_h_no_room", "fd_ask_manager"], tenant_full: ["ga_h_no_room", "fd_ask_manager"], already_there: ["ga_st_p_twice", "fd_type_again"], full: ["ga_h_full", "ga_h_times"], no_spot: ["ga_h_full", "ga_h_times"], too_late: ["ga_h_too_late", "fd_ask_manager"] };
  const ok = (at: string, r: { ok: boolean; why?: string }): boolean => { if (r.ok) return true; const [word, how] = WHY[r.why ?? ""] ?? ["ga_p_not_done", "fd_ask_manager"]; bad = { at, word, how }; return false; };
  const half = (): [string, string][] => Array.from({ length: 49 }, (_, i): [string, string] => [String(i * 30), h.hours(i === 48 ? 1_439 : i * 30)]);
  const dayPick = (): string => `${group("ga_st_days", (["today", "tomorrow", "other"] as const).map((d) => press(`day:${d}`, t(d === "today" ? "ga_p_today" : d === "tomorrow" ? "ga_p_tomorrow" : "ga_h_other"), day === d)).join(""))}${day === "other" ? `<label class="gp-f" for="gh_date"><span>${esc(t("ga_h_other"))}</span><input id="gh_date" type="date" placeholder="${esc(h.date(h.H().dayStart(2)))}" min="${new Date((h.H().dayStart(0) + h.H().m.g.offset) * 1000).toISOString().slice(0, 10)}" data-in="gh:date" value="${esc(F["date"] ?? "")}"></label>` : ""}`;
  /** The start of the chosen day at the gate, or null while no day is chosen. */
  const dayAt = (): number | null => { if (day !== "other") return h.H().dayStart(day === "tomorrow" ? 1 : 0); const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(F["date"] ?? ""); return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 1000 - h.H().m.g.offset : null; };
  const min = (k: string, was: number): number => Number(F[k] ?? was), hoursPick = (a: string, b: string): string => `<div class="gh-two">${pick("from", "ga_st_from", a, half())}${pick("to", "ga_st_to", b, half())}</div>`;

  /** The kinds this site allows. */
  const kinds = (): HoKind[] => (Object.keys(GH_KIND) as HoKind[]).filter((k) => (k !== "weekly" && k !== "family") || h.H().m.g.longest(h.home().site, k) >= (k === "weekly" ? 7 * GHV.weeks[0] : 1));
  function invite(): string {
    const g = h.H().m.g, most = (k: "weekly" | "family"): number => g.longest(h.home().site, k); return `${say("visit", "gh_name")}${field("name", "ga_p_name", "Esi Owusu")}${group("ga_h_what", kinds().map((k) => press(`kind:${k}`, t(GH_KIND[k]), kind === k)).join(""))}
      ${kind === "family" ? pick("long", "ga_st_long", "7", GHV.days.filter((n) => n <= most("family")).map((n) => [String(n), t("ga_st_n_days", { n: num(n) })] as const)) : kind === "weekly" ? `${group("ga_st_days", [0, 1, 2, 3, 4, 5, 6].map((d) => press(`wd:${d}`, h.weekday(d), days.has(d))).join(""), GH_TIME)}${hoursPick("480", "1080")}${pick("weeks", "ga_st_long", "4", GHV.weeks.filter((n) => n * 7 <= most("weekly")).map((n) => [String(n), t("ga_h_weeks", { n: num(n) })] as const))}` : `${dayPick()}${hoursPick("0", "1440")}`}
      ${field("plate", "ga_h_plate", "LK 317 B")}<p class="sub">${esc(t("ga_h_plate_how"))}</p>${btn("make", "ga_p_make", true)}`;
  }
  const when = (p: GtPass): string => (p.weekly ? `${p.weekly.days.map((d) => h.weekday(d)).join(", ")}: ${h.hours(p.weekly.from_min)} – ${h.hours(Math.min(1_439, p.weekly.to_min))}` : p.family ? t("ga_p_until", { date: h.date(p.until) }) : "");
  const words = (p: GtPass): string => { const c = h.H().m.g.shortCode(p.id) ?? "", n = h.H().notes[h.H().m.me]; return [t("ga_h_text", { name: p.name, site: h.siteName(p.site), code: `${c.slice(0, 4)} ${c.slice(4)}` }), when(p) || `${h.date(p.from)}, ${h.clock(p.from)} – ${h.clock(p.until)}`, n ?? ""].filter(Boolean).join("\n"); };
  /** Under the code of a pass: sending it, by email or with what the phone itself offers. */
  function share(p: GtPass): string { const s = sent.get(p.id), own = typeof navigator !== "undefined" && typeof navigator.share === "function"; return `${s ? `<p role="status">${h.chip(s)}</p>` : ""}${send === p.id ? `${say("send", "ghEmail")}${emailFieldHtml(h.email, { id: "ghEmail", label: t("ga_h_email"), text: email, dataIn: "gh:email" })}<div class="gp-acts">${btn(`mail:${p.id}`, "send", true)}${btn("send:", "cancel", false, false)}</div>` : btn(`send:${p.id}`, "ga_h_send")}${own ? btn(`own:${p.id}`, "ga_h_own", false, false) : ""}`; }

  function gate(): string {
    const H = h.H(), { site, account } = h.home(), W = H.waiting(), firm = H.m.h.tenants.find((x) => x.people.includes(H.m.me) && x.site === site), mine = H.cars(account), room = H.room(account), out: string[] = [];
    for (const a of W) out.push(`<section class="gp-card" role="status"><h3>${esc(t("ga_h_ask", { name: a.name }))}</h3><p>${esc(h.siteName(a.site))} · ${esc(h.clock(a.t))}</p><div class="gp-acts gp-yn">${btn(`yes:${a.id}`, "ga_h_yes")}${btn(`no:${a.id}`, "ga_h_no")}</div><p class="sub">${esc(t("ga_h_ask_how"))}</p></section>`);
    for (const x of H.desk.toldNow(site)) out.push(noticeHtml(t, { level: "info", text: `${t("ga_x_news", { site: h.siteName(site) })}: ${x.text}` }));
    for (const x of H.news()) out.push(noticeHtml(t, { level: "info", text: t("ga_h_came", { name: x.name, time: h.clock(x.t) }) }));
    out.push(card("ga_h_told", `<div class="gp-acts">${press("tell:on", t("ga_h_tell_on"), H.tell)}${press("tell:off", t("ga_h_tell_off"), !H.tell)}</div>`));
    out.push(card("ga_h_cars", `${say("car", "gh_cplate")}${mine.map((c) => `<div class="gp-row"><div><strong>${esc(t("ga_plate"))} <bdi>… ${esc(c.mark)}</bdi></strong>${c.until ? `<span class="sub">${esc(t("ga_p_until", { date: h.date(c.until) }))}</span>` : ""}</div>${small(`cargone:${c.i}`, "ga_st_remove", `… ${c.mark}`)}</div>`).join("")}<p class="sub">${esc(t("ga_h_room", { n: num(room) }))}</p>${room ? `${field("cplate", "ga_plate", "LK 317 B")}${pick("clong", "ga_st_long", "0", [["0", t("ga_st_no_end")], ...GHV.days.map((n) => [String(n), t("ga_h_hired", { n: num(n) })] as const)])}${btn("car", "ga_st_car_add", true)}` : ""}<p class="sub">${esc(t("ga_st_plate_kept"))}</p>`));
    if (firm) { const own = H.m.h.ofTenant(H.m.me).vehicles; out.push(`<section class="gp-card" aria-labelledby="gh_firm"><h3 id="gh_firm"><bdi>${esc(firm.name)}</bdi></h3>${say("firm", "gh_fname")}<p class="sub">${esc(t("ga_st_firm_n", { n: num(own.length), m: num(firm.vehicles) }))} · ${esc(t("ga_st_firm_v", { n: num(firm.visitors_day) }))}</p>${own.map((id) => { const a = H.m.g.account(id)!; return `<div class="gp-row"><div><strong><bdi>${esc(a.name)}</bdi></strong></div>${small(`firmgone:${id}`, "ga_st_remove", a.name)}</div>`; }).join("")}${own.length < firm.vehicles ? `${field("fname", "ga_st_name", t("ga_h_van"))}${field("fplate", "ga_plate", "LK 317 B")}${btn("firmcar", "ga_st_car_add", true)}` : ""}</section>`); }
    const note = H.notes[H.m.me] ?? ""; F["note"] ??= note; out.push(card("ga_h_note", `${field("note", "ga_h_note", t("ga_h_note_eg"), ' maxlength="120"')}<p class="sub">${esc(t("ga_h_note_how"))}</p>${btn("note", "save", F["note"] !== note)}`, "note_t"));
    return `${done ? noticeHtml(t, { level: "success", text: done }) : ""}${out.join("")}`;
  }
  function park(): string {
    const H = h.H(), l = H.kept(); if (!H.b) return ""; const kinds = GATE_RULES.spots.kinds.filter((k) => H.b!.spots.some((s) => s.site === h.park() && s.kind === k));
    return card("ga_h_keep_new", `${say("keep", "gh_kplate")}${l.map((b) => `<div class="gp-row"><div><strong>${esc(h.date(b.from))}</strong><span class="sub">${esc(t("ga_window", { a: h.clock(b.from), b: h.clock(b.until) }))} · ${esc(h.siteName(b.site))}</span></div>${b.state === "booked" ? `<div class="gp-end">${b.from <= H.m.g.now() ? small(`late:${b.id}`, "ga_h_late", h.date(b.from)) : ""}${small(`unkeep:${b.id}`, "cancel", h.date(b.from))}</div>` : ""}</div>`).join("")}${ask === "keep" ? `${dayPick()}<div class="gh-two">${pick("kfrom", "ga_st_from", "540", half().slice(0, 48))}${pick("khours", "ga_st_long", "2", GHV.book_hours.map((n) => [String(n), h.long(n)] as const))}</div>${kinds.length > 1 ? pick("kkind", "ga_st_forwhom", kinds[0]!, kinds.map((k) => [k, t(GH_SPACE[k])] as const), GH_FIX) : ""}${field("kplate", "ga_plate", "LK 317 B")}${btn("keep", "ga_h_keep_new", true)}${btn("ask:", "cancel", false, false)}` : btn("ask:keep", "ga_h_keep_new", false, false)}`);
  }
  const doc = (): OutDoc => { const M = h.H().m, cell = (n: number): DocCell => ({ text: h.money(n), minor: n, decimals: h.decimals() }); return { title: t("ga_p_trips"), about: [h.date(M.g.now()), t("ga_p_month", { amount: h.money(M.month()) })], sections: [{ heading: t("ga_p_trips"), table: { head: [t("ga_h_c_day"), t("ga_h_c_place"), t("ga_h_c_time"), t("ga_st_price"), t("ga_h_c_back")], num: [3, 4], rows: M.trips().map((p) => [h.date(p.t), h.siteName(p.site), t(p.dir === "in" ? "ga_l_in" : "ga_l_out", { time: h.clock(p.t) }), cell(p.price), cell(M.dispute(p.id)?.back ?? 0)]) } }], ...h.out(), file: t("ga_p_trips") }; };
  const trips = (): string => (h.H().m.trips().length ? `<section class="gp-card" aria-label="${esc(t("of_out_label"))}">${outputsHtml(t, esc, "gh:out", "ghost")}</section>` : "");

  function act(a: string): boolean {
    if (!a.startsWith("gh:")) return false; const [, k = "", v = ""] = a.split(":"), H = h.H(), { site, account } = h.home(); bad = null; done = "";
    if (k === "kind") kind = v as HoKind; else if (k === "day") day = v as typeof day; else if (k === "wd") { const d = Number(v); if (!days.delete(d)) days.add(d); } else if (k === "ask") ask = v; else if (k === "send") { send = v; email = ""; }
    else if (k === "make") { const at = dayAt(); if (kind !== "weekly" && kind !== "family" && at === null) bad = { at: "visit", word: "ga_h_times", how: "ga_need_how" }; else { const all = kind === "visitor" || kind === "delivery", r = H.visit(site, { kind, name: F["name"] ?? "", day: at ?? 0, from_min: min("from", all ? 0 : 480), to_min: min("to", all ? 1_440 : 1_080), days: [...days], weeks: Number(F["weeks"] ?? 4), long: Number(F["long"] ?? 7), ...(F["plate"] ? { plate: F["plate"] } : {}) }); if (ok("visit", r)) { made = r.id!; wipe("name", "plate", "from", "to", "date"); days = new Set(); day = "today"; } } }
    else if (k === "mail") { if (!h.online() || emailCheck(EMAIL_DOMAINS, email).state !== "ok") bad = { at: "send", word: "fd_email_format", how: "ga_need_how" }; else { sent.set(v, "queued"); send = ""; email = ""; } }
    else if (k === "own") { const p = H.m.invited().find((q) => q.id === v); if (p) void navigator.share({ text: words(p) }).catch(() => undefined); }
    else if (k === "yes" || k === "no") { if (ok("ask", H.answer(v, k === "yes"))) done = t(k === "yes" ? "ga_h_let_in" : "ga_st_saved"); } else if (k === "tell") { H.tell = v === "on"; }
    else if (k === "car") { const d = Number(F["clong"] ?? 0); if (ok("car", H.car(account, F["cplate"] ?? "", d || null))) { wipe("cplate", "clong"); done = t("ga_st_saved"); } } else if (k === "cargone") { if (ok("car", H.carGone(account, Number(v)))) done = t("ga_st_saved"); }
    else if (k === "firmcar") { if (!(F["fname"] ?? "").trim()) bad = { at: "firm", word: "ga_st_need_name", how: "ga_need_how" }; else if (ok("firm", H.m.h.tenantVehicle(F["fname"]!, F["fplate"] ?? "", H.m.me))) { wipe("fname", "fplate"); done = t("ga_st_saved"); } } else if (k === "firmgone") { if (ok("firm", H.m.h.tenantRemove(v, H.m.me))) done = t("ga_st_saved"); }
    else if (k === "note") { H.note(F["note"] ?? ""); wipe("note"); done = t("ga_st_saved"); }
    else if (k === "keep") { const at = dayAt(), kinds = (Object.keys(GH_SPACE) as GsKind[]); if (at === null) bad = { at: "keep", word: "ga_h_times", how: "ga_need_how" }; else if (ok("keep", H.keep(h.park(), (kinds.includes(F["kkind"] as GsKind) ? F["kkind"] : "any") as GsKind, at, min("kfrom", 540), Number(F["khours"] ?? 2), F["kplate"] ?? ""))) { ask = ""; wipe("kplate", "kfrom", "khours", "kkind", "date"); day = "today"; } }
    else if (k === "unkeep") ok("keep", H.b!.cancel(v, H.m.me)); else if (k === "late") ok("keep", H.b!.late(v, H.m.me));
    else if (k === "out" && (OUTPUT_KINDS as readonly string[]).includes(v)) deliverOutput(doc(), v as OutputKind);
    return true;
  }
  /** Typed or chosen; true when the screen must be drawn again. */
  function input(k: string, v: string): boolean { if (k === "email") email = v; else F[k] = v.slice(0, 120); return false; }
  /** What was made last, so that its code opens by itself. */
  const fresh = (): string => { const m = made; made = ""; return m; };
  /** The cloud took the email; only it writes this. */
  const taken = (): boolean => { let any = false; if (h.online()) for (const [id, s] of sent) if (s === "queued") { sent.set(id, "sent"); any = true; } return any; };
  return { invite, share, gate, park, trips, when, act, input, fresh, taken, alone: (): number => h.H().waiting().length + h.H().news().length, reset: (): void => { kind = "visitor"; day = "today"; days = new Set(); made = send = email = ask = done = ""; bad = null; sent.clear(); wipe(...Object.keys(F)); } };
}
