/** LynkSupport as a business's own help desk (SUPPORT, owner locked 2026-12-25; claude/lynkomni-support-chat-plans.md): what each plan
 *  holds, moving between plans without losing a ticket, and "Your look", the business's own name, colours, words and footer. The limits
 *  live in catalog/support-plans.v1.json; prices live only in services/billing.py. LynkOmni's own help for its users has no plan and no
 *  limit. Names here start with sp. */
import { SUPPORT_PLANS } from "./supportplans.generated.js";
import { palette, parseColour } from "./branding.js";
const SP_TIERS = ["free", "plus", "pro", "max"];
/** A limit of this plan; null: no limit. */
export const spLimit = (tier, id) => SUPPORT_PLANS.limits[id][tier];
export const spHas = (tier, feature) => { const from = SUPPORT_PLANS.features[feature]; return from !== undefined && SP_TIERS.indexOf(tier) >= SP_TIERS.indexOf(from); };
/** What is on every plan and never sold as an extra. */
export const spAlways = (feature) => SUPPORT_PLANS.every_plan.includes(feature);
/** Where the month stands. A customer can always write and is always answered: a limit only tells the owner. */
export function spMonth(tier, used) {
    const limit = spLimit(tier, "tickets_a_month");
    return { state: limit === null || used * 100 < limit * SUPPORT_PLANS.tell_owner_pct ? "ok" : used <= limit ? "soon" : "over", limit, answered: true };
}
/** Helpers above those the plan includes, and what they add to the bill in whole cents. The price of one comes from billing. */
export function spExtraHelpers(tier, helpers, eachCents) {
    const extra = Math.max(0, helpers - spLimit(tier, "helpers"));
    return extra > 0 && eachCents === null ? null : { extra, cents: extra * (eachCents ?? 0) };
}
/** Moving down: every open ticket stays with its helper until it is solved, everything stays readable, and the owner is told what is over. */
export function spMove(from, to, now, open) {
    const over = Object.keys(now).map((id) => ({ id, have: now[id], may: spLimit(to, id) })).filter((x) => x.may !== null && x.have > x.may).sort((a, b) => (a.id < b.id ? -1 : 1));
    return { keeps_open: open, reads_all: true, over, look_kept_months: SUPPORT_PLANS.look.kept_months, features_off: Object.keys(SUPPORT_PLANS.features).filter((f) => spHas(from, f) && !spHas(to, f)).sort() };
}
const spWord = (s) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[01345$!|]/g, (c) => ({ "0": "o", "1": "l", "3": "e", "4": "a", "5": "s", $: "s", "!": "l", "|": "l" })[c]).replace(/[^\p{L}\p{N}]/gu, "").replace(/i/g, "l");
/** A name nobody may use as their own: LynkOmni's own names, look-alikes, and a name another business has proven is theirs. */
export const spTaken = (name, proven) => { const n = spWord(name); return SUPPORT_PLANS.look.never_names.some((x) => n.includes(spWord(x))) || proven.some((x) => spWord(x) === n); };
/** The look as it will be shown, with every reason it cannot be saved. A colour that cannot be read is moved until it can. */
export function spLook(tier, x, proven = []) {
    const bad = [], ready = SUPPORT_PLANS.look.ready_colours;
    if (x.name.trim() === "")
        bad.push("name_empty");
    else if (spTaken(x.name, proven))
        bad.push("name_taken");
    const rgb = parseColour(x.colour);
    if (!rgb)
        bad.push("colour");
    else if (!spHas(tier, "any_colour") && !ready.includes(x.colour.toUpperCase()))
        bad.push("colour_plan");
    if (x.assistant && !spHas(tier, "assistant_name"))
        bad.push("assistant_plan");
    if (x.assistant && spTaken(x.assistant, proven))
        bad.push("name_taken");
    if (x.team && !spHas(tier, "own_team_name"))
        bad.push("team_plan");
    if (x.team && spTaken(x.team, proven))
        bad.push("name_taken");
    if (!x.powered && !spHas(tier, "remove_powered_by"))
        bad.push("powered_plan");
    if (x.address && !spHas(tier, "own_address"))
        bad.push("address_plan");
    if (Object.values(x.welcome).some((w) => w.trim() === ""))
        bad.push("welcome_empty");
    const max = spLimit(tier, "footer_links");
    if (max !== null && x.footer.length > max)
        bad.push("footer_plan");
    const colours = rgb ? palette(x.colour) : null;
    return { bad: [...new Set(bad)], colours, moved: !!colours && colours.light.fill.toUpperCase() !== x.colour.toUpperCase() };
}
/** One brand's page in one language, made only from that brand's own look. Nothing falls back to another brand. */
export function spPage(looks, brand, lang, business) {
    const x = looks.find((l) => l.brand === brand);
    if (!x)
        return null;
    return { brand, title: x.name, welcome: x.welcome[lang] ?? x.welcome["en"] ?? "", footer: [...x.footer], address: x.address, assistant: x.assistant, not_a_person: true, powered: x.powered, behind: business };
}
