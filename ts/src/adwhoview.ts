/** Who sees an ad outside LynkOmni, drawn inside its form (ADS piece 3): age, women or men, interests and habits, work, ready to buy, words searched
 *  for, people who know the business, people similar to a list, people left out, devices, YouTube channels and topics. A choice shows only where the
 *  register has it for one of the platforms chosen; what a platform takes only a part of is said with the part. Rules: ts/src/adchoices.ts. Words adp_se_. */
import type { AdoLook } from "./adoutview.js";
import { AD_PEOPLE, adChannel, adChoices, adHints, adOffered, adPeopleWrong, adTurn } from "./adchoices.js";
import type { AdLess } from "./adchoices.js";
import { adDigits } from "./adwhere.js";

/** What is chosen about people, as typed. open: the parts on the screen. */
export interface AdPeopleSet { from: string; to: string; gender: string; interests: string[]; jobs: string[]; ready: string[]; words: string; knows: string[]; days: string; similar: string[]; leave: string[]; devices: string[]; systems: string[]; channels: string; never: string; topics: string }
export const adNobody = (): AdPeopleSet => ({ from: "18", to: "", gender: "", interests: [], jobs: [], ready: [], words: "", knows: [], days: "30", similar: [], leave: [], devices: [], systems: [], channels: "", never: "", topics: "" });
const awpLines = (s: string): string[] => [...new Set(s.split(/\r\n|\r|\n/).map((x) => x.trim()).filter(Boolean))];
/** The chosen ones as the fields of the register; what is not chosen is not there. */
export function adPeopleWho(p: AdPeopleSet): Record<string, unknown> {
  const from = Number(adDigits(p.from)), to = p.to ? Number(adDigits(p.to)) : null, days = Number(adDigits(p.days).trim() || "0"), list = (f: string, v: string[]): Record<string, unknown> => (v.length ? { [f]: v } : {}), ch = awpLines(p.channels), no = awpLines(p.never), tidy = (x: string): string => adChannel(x) || x;
  return { ...(from > AD_PEOPLE.age[0] || to !== null ? { age: [from, to] } : {}), ...(p.gender ? { gender: [p.gender] } : {}), ...list("interests", p.interests), ...list("jobs", p.jobs), ...list("ready", p.ready), ...list("words", awpLines(p.words)), ...(p.knows.length ? { knows: { how: p.knows, days } } : {}), ...list("similar", p.similar), ...list("devices", p.devices), ...list("systems", p.systems),
    ...(ch.length || no.length ? { channels: { ...(ch.length ? { in: ch.map(tidy) } : {}), ...(no.length ? { out: no.map(tidy) } : {}) } } : {}), ...list("topics", awpLines(p.topics)) };
}
export interface AdWhoHost { get: () => AdPeopleSet; set: (x: Partial<AdPeopleSet>) => void; platforms: () => string[]; goal: () => string; lands: () => string[]; who: () => Record<string, unknown>; name: (platform: string) => string; /** a home, a job or a loan: what shuts somebody out does not show */ closed?: () => boolean; /** the platforms whose own tag does not stand on the business's website */ tagless?: () => string[]; lists: () => readonly { id: string; name: string; platform: string; kind: string; ready: boolean }[] }
const AWP_WORD: Readonly<Record<string, string>> = { interests: "adp_se_interests", jobs: "adp_se_jobs", ready: "adp_se_ready", words: "adp_se_words", knows: "adp_se_knows", similar: "adp_se_similar", left_out: "adp_se_leave", devices: "adp_se_devices", channels: "adp_se_channels", topics: "adp_se_topics" };
const AWP_SUBJECT: Readonly<Record<string, string>> = { food: "adp_su_food", fashion: "adp_su_fashion", beauty: "adp_su_beauty", home: "adp_su_home", electronics: "adp_su_electronics", games: "adp_su_games", sport: "adp_su_sport", music: "adp_su_music", films: "adp_su_films", travel: "adp_su_travel", cars: "adp_su_cars", books: "adp_su_books", pets: "adp_su_pets", business: "adp_su_business", shops_online: "adp_su_shops_online", travels: "adp_su_travels", moved: "adp_su_moved", wedding: "adp_su_wedding", new_job: "adp_su_new_job",
  management: "adp_su_management", sales: "adp_su_sales", marketing: "adp_su_marketing", finance: "adp_su_finance", it: "adp_su_it", engineering: "adp_su_engineering", construction: "adp_su_construction", manufacturing: "adp_su_manufacturing", transport: "adp_su_transport", farming: "adp_su_farming", legal: "adp_su_legal",
  video: "adp_su_video", follows: "adp_su_follows", form: "adp_su_form", website: "adp_su_website", wrote: "adp_su_wrote", phone: "adp_su_phone", tablet: "adp_su_tablet", computer: "adp_su_computer", tv: "adp_su_tv", women: "adp_se_women", men: "adp_se_men" };
const AWP_SYSTEM: Readonly<Record<string, string>> = { android: "Android", ios: "iPhone, iPad" };

export class AdWhoPage {
  open: string[] = [];
  constructor(private h: AdWhoHost) {}
  fresh(): void { this.open = []; }
  private has(k: string): boolean { const p = this.h.get(); return k === "left_out" ? p.leave.length > 0 : k === "channels" ? Boolean(p.channels.trim() || p.never.trim()) : k === "words" || k === "topics" ? Boolean(p[k].trim()) : k === "devices" ? p.devices.length + p.systems.length > 0 : (p[k as "interests"] as string[]).length > 0; }
  private part(L: AdoLook, [c, why, left]: AdLess): string {
    const { t } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n);
    if (c === "age") { const [a, b] = left as [number, number | null]; return `${t("adp_se_age")} ${b === null ? `${num(a)}+` : `${num(a)} – ${num(b)}`}`; }
    if (Array.isArray(left)) return left.map((x) => (AWP_SUBJECT[x as string] ? t(AWP_SUBJECT[x as string]!) : String(x))).join(", ");
    return `${t(AWP_WORD[c] ?? "adp_wh_title")}${why === "most" && typeof left === "number" ? `: ${num(left)}` : ""}`;
  }
  /** What each platform takes only as a hint, only a part of, or not at all. */
  note(L: AdoLook): string {
    const who = this.h.who(), goal = this.h.goal(), all = this.h.platforms(), name = (k: string): string => (k === "lynkomni" ? "LynkOmni" : this.h.name(k)), why = (p: string): string => { const c = p === "lynkomni" ? "" : adTurn(p, who, goal)[2].find(([x]) => people.has(x))?.[0]; return c ? ` (${L.t(c === "age" ? "adp_se_age" : AWP_WORD[c] ?? "adp_who")})` : ""; }, list = (x: string[], more = (_: string): string => ""): string => new Intl.ListFormat(L.locale, { style: "long", type: "conjunction" }).format(x.map((p) => name(p) + more(p))), line = (s: string): string => `<p class="sv-note">${L.esc(s)}</p>`, people = new Set(adChoices().filter((c) => c.kind === "who").map((c) => c.id));
    if (![...people].some((c) => who[adChoices().find((x) => x.id === c)!.field] && !(Array.isArray(who[adChoices().find((x) => x.id === c)!.field]) && !(who[adChoices().find((x) => x.id === c)!.field] as unknown[]).length))) return "";
    const own = all.map((p) => [p, adTurn(p, who, goal)] as const), no = own.filter(([, x]) => x[2].some(([c]) => people.has(c))).map(([p]) => p), hint = all.filter((p) => !no.includes(p) && adHints(p, who, goal).some((c) => people.has(c)));
    return `${no.length ? line(L.t("adp_ch_no", { name: list(no, why) })) : ""}${hint.length ? line(L.t("adp_ch_hint", { name: list(hint) })) : ""}${own.flatMap(([p, x]) => { const l = x[1].filter(([c]) => people.has(c)); return l.length ? [line(L.t("adp_se_part", { name: name(p), n: l.map((y) => this.part(L, y)).join("; ") }))] : []; }).join("")}`;
  }
  redraw(L: AdoLook): void { const n = typeof document === "undefined" ? null : document.getElementById("adoCh_people"); if (n) n.innerHTML = this.note(L); }

  html(L: AdoLook): string {
    const { t, esc } = L, p = this.h.get(), out = this.h.platforms().filter((x) => x !== "lynkomni"), can = Object.fromEntries(Object.entries(adOffered(out, this.h.goal(), this.h.lands())).filter(([c]) => !this.h.closed?.() || !["age", "gender", "similar", "left_out"].includes(c))) as ReturnType<typeof adOffered>, num = (n: number): string => new Intl.NumberFormat(L.locale, { useGrouping: false }).format(n);
    const chip = (act: string, on: boolean, text: string): string => `<button type="button" class="${L.btn.secondary}" aria-pressed="${on}" data-act="adp:${act}">${esc(text)}</button>`, chips = (k: string, ids: readonly string[], on: readonly string[]): string => `<div class="sv-chips" role="group" aria-label="${esc(t(AWP_WORD[k]!))}">${ids.map((x) => chip(`o_se_tick:${k}~${x}`, on.includes(x), t(AWP_SUBJECT[x]!))).join("")}</div>`;
    const area = (id: string, k: string, v: string, hint: string, label: string, dir = ""): string => `<label class="sv-field" for="${id}"><span>${esc(label)}</span><textarea id="${id}" rows="2" data-in="adp:o_se_${k}" data-draft="adp:o_se_${k}"${dir} placeholder="${esc(hint)}">${esc(v)}</textarea></label>`, years = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);
    const lists = (k: string, kind: string, on: readonly string[]): string => { const l = this.h.lists().filter((x) => x.kind === kind); return l.some((x) => x.ready) ? `<div class="sv-chips" role="group" aria-label="${esc(t(AWP_WORD[k]!))}">${l.filter((x) => x.ready).map((x) => chip(`o_se_tick:${k}~${x.id}`, on.includes(x.id), `${x.name}: ${this.h.name(x.platform)}`)).join("")}</div>` : `<p class="sv-note">${esc(t("adp_se_no_list"))}</p>`; };
    const body: Readonly<Record<string, () => string>> = {
      interests: () => chips("interests", [...AD_PEOPLE.interests, ...AD_PEOPLE.habits], p.interests), jobs: () => chips("jobs", AD_PEOPLE.jobs, p.jobs), ready: () => chips("ready", AD_PEOPLE.interests, p.ready), words: () => area("adoSeWords", "words", p.words, t("adp_su_books"), t("adp_se_lines")),
      knows: () => `${chips("knows", AD_PEOPLE.knows, p.knows)}<label class="sv-field ad-km" for="adoSeDays"><span>${esc(t("adp_se_days"))}</span><input class="text" id="adoSeDays" data-in="adp:o_se_days" inputmode="numeric" placeholder="30" value="${esc(p.days)}" autocomplete="off"></label>${p.knows.includes("website") && this.h.tagless?.().length ? `<p class="sv-note">${esc(t("adp_ws_need", { name: new Intl.ListFormat(L.locale, { style: "long", type: "conjunction" }).format(this.h.tagless().map(this.h.name)) }))}</p>` : ""}`,
      similar: () => lists("similar", "show", p.similar), left_out: () => lists("left_out", "leave", p.leave), devices: () => `${chips("devices", AD_PEOPLE.devices, p.devices)}${can["systems"] ? `<div class="sv-chips" role="group" aria-label="${esc(t("adp_se_devices"))}">${AD_PEOPLE.systems.map((x) => chip(`o_se_tick:systems~${x}`, p.systems.includes(x), AWP_SYSTEM[x]!)).join("")}</div>` : ""}`,
      channels: () => `${area("adoSeIn", "channels", p.channels, "@bakery.tv", t("adp_se_lines"), ' dir="ltr"')}${area("adoSeNever", "never", p.never, "@bakery.tv", t("adp_wh_leave"), ' dir="ltr"')}`, topics: () => area("adoSeTopics", "topics", p.topics, t("adp_su_music"), t("adp_se_lines")) };
    const some = adChoices().filter((c) => body[c.id] && (can[c.id] || this.has(c.id))).map((c) => c.id), shown = some.filter((k) => this.open.includes(k) || this.has(k)), more = some.filter((k) => !shown.includes(k)); if (!out.length && !some.length) return "";
    const age = can["age"] || p.from !== "18" || p.to ? `<div class="ad-two"><label class="sv-field" for="adoSeFrom"><span>${esc(t("adp_se_from"))}</span><select id="adoSeFrom" data-in="adp:o_se_from">${years(AD_PEOPLE.age[0], AD_PEOPLE.age[1]).map((n) => `<option value="${n}"${String(n) === p.from ? " selected" : ""}>${num(n)}</option>`).join("")}</select></label><label class="sv-field" for="adoSeTo"><span>${esc(t("adp_se_to"))}</span><select id="adoSeTo" data-in="adp:o_se_to"><option value="">${esc(t("adp_se_no_end"))}</option>${years(AD_PEOPLE.age[0], AD_PEOPLE.age[1] - 1).map((n) => `<option value="${n}"${String(n) === p.to ? " selected" : ""}>${num(n)}</option>`).join("")}</select></label></div>` : "";
    return `<p class="sv-note">${esc(t("adp_se_only_out"))}</p>${age}${can["gender"] || p.gender ? `<div class="sv-chips" role="group" aria-label="${esc(t("adp_who"))}">${chip("o_se_gender:", !p.gender, t("adp_l_all"))}${AD_PEOPLE.genders.map((g) => chip(`o_se_gender:${g}`, p.gender === g, t(AWP_SUBJECT[g]!))).join("")}</div>` : ""}
      ${shown.map((k) => `<div class="ad-who" role="group" aria-label="${esc(t(AWP_WORD[k]!))}"><div class="ad-who-top"><strong>${esc(t(AWP_WORD[k]!))}</strong><button type="button" class="${L.btn.secondary}" data-act="adp:o_se_off:${k}" aria-label="${esc(t("adp_take", { name: t(AWP_WORD[k]!) }))}">${esc(t("adp_c_remove"))}</button></div>${body[k]!()}</div>`).join("")}
      ${more.length ? `<label class="sv-field" for="adoSeMore"><span>${esc(t("adp_se_more"))}</span><select id="adoSeMore" data-in="adp:o_se_more"><option value="">${esc(t("adp_se_one"))}</option>${more.map((k): [string, string] => [k, t(AWP_WORD[k]!)]).sort((a, b) => a[1].localeCompare(b[1], L.locale)).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join("")}</select></label>` : ""}<div id="adoCh_people" aria-live="polite">${this.note(L)}</div>`;
  }
  input(w: string, v: string): "redraw" | "typed" {
    const k = w.slice(5); if (k === "more") { if (v) this.open.push(v); return "redraw"; } if (k === "from" || k === "to") { this.h.set({ [k]: v }); return "redraw"; }
    if (["words", "days", "channels", "never", "topics"].includes(k)) this.h.set({ [k]: v }); return "typed";
  }
  act(w: string, v: string): void {
    const p = this.h.get();
    if (w === "o_se_gender") this.h.set({ gender: v }); else if (w === "o_se_tick") { const [k, x] = v.split("~") as [string, string], f = (k === "left_out" ? "leave" : k) as "jobs", on = p[f] ?? []; this.h.set({ [f]: on.includes(x) ? on.filter((y) => y !== x) : [...on, x] }); if (!this.open.includes(k === "systems" ? "devices" : k)) this.open.push(k === "systems" ? "devices" : k); }
    else if (w === "o_se_off") { this.open = this.open.filter((x) => x !== v); const e = adNobody(); this.h.set(v === "left_out" ? { leave: [] } : v === "devices" ? { devices: [], systems: [] } : v === "channels" ? { channels: "", never: "" } : { [v]: e[v as "jobs"], ...(v === "knows" ? { days: e.days } : {}) }); }
  }
  /** What is wrong, each beside its own box. */
  wrong(t: AdoLook["t"]): { field: string; text: string }[] {
    const p = this.h.get(), bad = adPeopleWrong(adPeopleWho(p)), out: { field: string; text: string }[] = [], ch = [...awpLines(p.channels), ...awpLines(p.never)].find((x) => !adChannel(x));
    if (bad.includes("age")) out.push({ field: "adoSeTo", text: t("adp_se_e_age") }); if (bad.includes("words")) out.push({ field: "adoSeWords", text: t("adp_se_e_words", { n: AD_PEOPLE.words, a: AD_PEOPLE.letters }) }); if (bad.includes("topics")) out.push({ field: "adoSeTopics", text: t("adp_se_e_words", { n: AD_PEOPLE.topics, a: AD_PEOPLE.letters }) });
    if (bad.includes("knows")) out.push({ field: "adoSeDays", text: t("adp_se_e_days", { a: AD_PEOPLE.days[0], b: AD_PEOPLE.days[1] }) }); if (bad.includes("channels")) out.push({ field: awpLines(p.channels).some((x) => x === ch) || !ch ? "adoSeIn" : "adoSeNever", text: t("adp_se_e_channel", { name: ch ?? "" }) }); return out;
  }
}
