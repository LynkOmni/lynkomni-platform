/** LynkCCTV on a basic phone (core/channels.py cam_start, cam_page and cam_step are the reference, contract/vectors/channels.v1.json proves
 *  the two agree): the alarms of the site, and open or closed. Opening the site and calling an alarm nothing need the PIN every time;
 *  closing only protects more, so it needs none. No picture is ever sent to a basic phone. Words: web/cctv (cv_b_). */
import { CH_MORE, CH_PER_PAGE } from "./channels.js";
export const CB_MENU = ["alarms", "open", "closed"];
export const cbStart = () => ({ screen: "menu", want: "", id: "", off: 0 });
export function cbPage(s, ctx) {
    const back = ["ch_back", { n: 0 }], calm = [["ga_r_calm", {}], back], pick = (n, name) => ["ch_s_choice", { n, name }];
    switch (s.screen) {
        case "menu": return [["cv_b_title", { place: ctx.place }], ["cv_b_now", { mode: ctx.names[ctx.mode] }], ...CB_MENU.map((k, i) => pick(i + 1, ctx.names[k])), ["ch_end", { n: 0 }]];
        case "alarms": return ctx.alarms.length ? [...ctx.alarms.slice(s.off, s.off + CH_PER_PAGE).map((x, i) => pick(i + 1, x[1])), ...(ctx.alarms.length > s.off + CH_PER_PAGE ? [["ch_more", { n: CH_MORE }]] : []), back] : calm;
        case "one": {
            const now = ctx.alarms.find((x) => x[0] === s.id);
            return now ? [["cv_b_alarm", { text: now[1] }], pick(1, ctx.names.go), pick(2, ctx.names.nothing), back] : calm;
        }
        case "pin": return [["ppl_door_pin", {}], back];
        case "open":
        case "closed": return [["cv_b_now", { mode: ctx.names[s.screen] }]];
        default: return [["ch_bye", {}]];
    }
}
export function cbStep(state, text, ctx) {
    const s = { ...state }, t = (text ?? "").trim();
    if (s.screen === "menu") {
        if (t === "0")
            return [{ ...s, screen: "bye" }, true, null];
        const want = /^[1-3]$/.test(t) ? CB_MENU[Number(t) - 1] : undefined;
        if (want === "closed")
            return [{ ...s, screen: "closed" }, true, { mode: "closed" }];
        return [want ? { ...s, want, off: 0, screen: want === "open" ? "pin" : "alarms" } : s, false, null];
    }
    if (s.screen === "pin") {
        if (t === "0")
            return [cbStart(), false, null];
        const duress = ctx.pinDuress?.(t) ?? false, opens = s.want === "open";
        if (!duress && !ctx.pinOk(t))
            return [cbStart(), false, null]; // a wrong PIN changes nothing
        return [{ ...s, screen: opens ? "open" : "bye" }, true, { ...(opens ? { mode: "open" } : { nothing: s.id }), ...(duress ? { duress: true } : {}) }];
    }
    if (t === "00")
        return [cbStart(), false, null];
    if (s.screen === "alarms") {
        if (t === "0")
            return [s.off ? { ...s, off: s.off - CH_PER_PAGE } : cbStart(), false, null];
        if (t === CH_MORE && ctx.alarms.length > s.off + CH_PER_PAGE)
            return [{ ...s, off: s.off + CH_PER_PAGE }, false, null];
        const row = /^\d+$/.test(t) && Number(t) >= 1 && Number(t) <= CH_PER_PAGE ? ctx.alarms[s.off + Number(t) - 1] : undefined;
        return [row ? { ...s, id: row[0], screen: "one" } : s, false, null];
    }
    if (s.screen === "one") {
        if (t === "0")
            return [{ ...s, screen: "alarms", off: 0 }, false, null];
        if (!ctx.alarms.some((x) => x[0] === s.id))
            return [s, false, null];
        return t === "1" ? [{ ...s, screen: "bye" }, true, { go: s.id }] : [t === "2" ? { ...s, want: "nothing", screen: "pin" } : s, false, null];
    }
    return [s, true, null];
}
