/** What each permission takes and gives, and the answers of a practice place: the port of core/api_fields.py (shared cases:
 *  contract/vectors/developers.v1.json fields; python3 tools/developers_vectors.py). One check for real and practice, whole numbers only. */
import { DEVELOPERS } from "./developers.generated.js";
import { shaHex, sha256 } from "./sha256.js";
import { ST_APP, stAppShown, stAppWrites, stAsApp, stRowShown } from "./studioapi.js";
import { LiveStudio, stProblems, stShaped } from "./studiolive.js";
const RFX = DEVELOPERS.fields;
const RFX_DAY = 86400, rfxObj = (v) => !!v && typeof v === "object" && !Array.isArray(v), rfxWhole = (v) => Number.isSafeInteger(v), rfxOwn = (d, k) => (Object.hasOwn(d, k) ? d[k] : undefined);
const rfxDay = (v) => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(Date.parse(v)).toISOString().slice(0, 10) === v;
const RFX_IS = { text: (v) => typeof v === "string", day: rfxDay, whole: rfxWhole, money: rfxWhole, yesno: (v) => typeof v === "boolean", list: Array.isArray, object: rfxObj }, RFX_A = { text: "text", day: "a day such as 2027-01-31", whole: "a whole number", money: "a whole number", yesno: "true or false", list: "a list", object: "an object" };
/** A ready request body for a permission: what the documentation, the try page and the tools send, and what every practice shop accepts. */
export const devSample = (scope, changing = false) => rfxOwn(RFX.samples, changing ? `${scope} change` : scope) ?? null;
export const devTakes = (scope, changing = false) => rfxOwn(changing ? RFX.changes : RFX.takes, scope) ?? null;
export const devLines = (name) => rfxOwn(RFX.inside, name) ?? null;
export const devChoices = (name) => rfxOwn(RFX.choices, name) ?? null;
function rfxOf(want, body, name) {
    const out = [];
    for (const [k, kind] of Object.entries(want)) {
        const v = rfxOwn(body, k), t = kind.replace("?", ""), pick = devChoices(`${name} ${k}`);
        if (v === undefined || v === null || v === "") {
            if (!kind.endsWith("?"))
                out.push(`${k} is needed`);
        }
        else if (!RFX_IS[t](v))
            out.push(`${k} is not ${RFX_A[t]}`);
        else if (pick && !pick.includes(v))
            out.push(`${k} is one of ${pick.join(", ")}`);
    }
    return [...out, ...Object.keys(body).filter((k) => !Object.hasOwn(want, k)).sort().map((k) => `${k} is not known here`)];
}
/** Every wrong field of a request, each in a few words; empty when it fits, null when this permission has no list yet. */
export function devWrong(scope, body, changing = false) {
    const want = devTakes(scope, changing);
    if (!want)
        return null;
    if (!rfxObj(body) || !Object.keys(body).length)
        return ["send an object with fields"];
    const out = rfxOf(want, body, scope);
    for (const k of Object.keys(want)) {
        const inside = devLines(`${scope} ${k}`), v = body[k];
        if (!inside || !Array.isArray(v))
            continue;
        if (!v.length && !want[k].endsWith("?"))
            out.push(`${k} is empty`);
        v.forEach((x, i) => out.push(...(rfxObj(x) ? rfxOf(inside, x, `${scope} ${k}`) : ["is not an object"]).map((w) => `${k} ${i + 1}: ${w}`)));
    }
    return out.slice(0, 20);
}
const rfxRound = (a, b, d) => { const n = BigInt(a) * BigInt(b), m = BigInt(d), q = (2n * (n < 0n ? -n : n) + m) / (2n * m); return Number(n < 0n ? -q : q); };
const rfxInt = (v) => (rfxWhole(v) ? v : 0), rfxNo = (id) => Number(id.split("-")[1]);
function rfxInvoice(p, r, now) {
    const f = r.fields, lines = (f["lines"] ?? []), taxes = (f["taxes"] ?? []), nets = lines.map((l) => rfxRound(l["quantity_thousandths"], l["unit_minor"], 1000) - (l["discount_minor"] || 0)), net = nets.length ? nets.reduce((a, b) => a + b, 0) : rfxInt(f["total_minor"]);
    const each = (kinds) => (nets.length ? nets : [net]).reduce((a, n) => a + taxes.filter((x) => kinds.includes(x.kind)).reduce((b, x) => b + rfxRound(n, x.rate_bp, 10000), 0), 0), tax = each(RFX.added_taxes), held = each(["withholding"]);
    const credited = p.records.filter((x) => x.kind === "invoicing.credit_notes" && x.fields["invoice"] === r.id).reduce((a, x) => a + rfxInt(x.fields["amount_minor"]), 0), owed = net + tax - held - credited, due = r.at + (rfxInt(f["due_days"]) || 14) * RFX_DAY;
    return { number: `P${1 + p.records.filter((x) => x.kind === r.kind && rfxNo(x.id) < rfxNo(r.id)).length}`, state: owed === 0 && credited ? "credited" : now > due ? "overdue" : "issued", net_minor: net, tax_minor: tax, total_minor: net + tax, paid_minor: 0, credited_minor: credited, owed_minor: owed, issued_at: r.at, due_at: due };
}
const rfxTold = (p, conv) => p.records.filter((x) => x.kind === "chat.messages" && x.fields["conversation"] === conv && x.fields["kind"] !== "note");
/** A practice conversation: the customer wrote once; what the app wrote back is in the practice messages. Its clock is always open. */
function rfxTalk(p, r, now) {
    const f = r.fields, told = rfxTold(p, r.id).length > 0, state = f["state"] || (told ? "open" : "new"), pri = f["priority"] || "normal", at = Math.floor(r.at / 60), t = RFX.chat.targets[pri], n = Math.floor(now / 60) - at;
    const reply = told || state === "solved" || state === "closed" ? null : n > t ? "missed" : state === "pending" ? "paused" : n * 10000 >= t * RFX.chat.at_risk_bp ? "at_risk" : "running";
    return { lang: f["lang"] || "en", state, priority: pri, queue: "standard", unanswered: told ? 0 : 1, opened_at: at * 60, last_at: at * 60, reply, reply_due_at: reply === "running" || reply === "at_risk" ? (at + t) * 60 : null };
}
/** The own apps of a practice place, on the same engine as a real business's. A plan that is none is left out. */
function rfxOwnApps(p) {
    const kinds = { customer: "crm.contacts", invoice: "invoicing.invoices", item: "pos.catalog", project: "projects.projects" }, x = new LiveStudio({ list: (k) => p.records.filter((r) => r.kind === kinds[k]).map((r) => ({ id: r.id, name: r.id })) }), count = new Map();
    for (const r of p.records) {
        const def = { tables: r.fields["tables"] };
        if (r.kind === "ops.apps" && stShaped(def) && !stProblems(def).length)
            x.apps.push({ id: r.id, name: String(r.fields["name"] || r.id), icon: "", versions: [{ n: 1, state: "live", def, by: "", approved: "", tried: "" }] });
        if (r.kind === "hr.staff")
            x.people.push({ id: r.id, name: r.id, role: "staff", teams: [] });
    }
    for (const r of p.records) {
        const f = r.fields, a = r.kind === "ops.records" ? x.app(f["app"]) : undefined, t = a?.versions[0].def.tables.find((y) => y.id === f["table"]);
        if (!a || !t)
            continue;
        const k = `${a.id} ${t.id}`, n = (count.get(k) ?? 0) + 1, w = f["fields"], v = (w && typeof w === "object" && !Array.isArray(w) ? { ...w } : {});
        count.set(k, n);
        x.rows.push({ id: r.id, app: a.id, table: t.id, no: n, by: ST_APP, at: r.at, step: f["step"] || t.steps[0]?.id || "", rev: r.history.length, gone: false, v, revs: Object.fromEntries(Object.keys(v).map((y) => [y, 1])) });
    }
    return stAsApp(x);
}
const rfxWaysOf = (f) => { const w = f["ways"]; return (rfxOwn(RFX.ways_of, String(f["category"])) ?? []).filter((x) => !w?.length || w.includes(x)); };
/** The number under a product's barcode is right: 8, 12, 13 or 14 digits and the last one checks the others (core/market.py product_code). */
function rfxBar(text) { const n = [...text.normalize("NFKC")].filter((c) => c !== " " && c !== "-").join(""); return [8, 12, 13, 14].includes(n.length) && /^[0-9]+$/.test(n) && Number(n) > 0 && [...n].reverse().reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0; }
const rfxHold = (r, now) => ({ state: r.fields["state"] || (now >= r.at + 900 ? "released" : "held"), ends_at: r.at + 900 });
/** Why a product cannot be sold like this: the same limits as the tills' own product events. */
function rfxProduct(f) {
    const name = f["name"], price = rfxInt(f["price_minor"]), code = (k, re) => (f[k] ?? null) === null || re.test(f[k]);
    return !name.trim() || [...name].length > 120 ? "a product has a name of 1 to 120 characters" : price < 0 || price > 1e15 ? "a price is nothing or more" : !code("barcode", /^[0-9A-Za-z-]{4,32}$/) ? "a barcode has 4 to 32 letters, digits and dashes" : !code("sku", /^[0-9A-Za-z._-]{1,32}$/) ? "a sku has 1 to 32 letters, digits, dashes, dots and underscores" : null;
}
/** Why an item cannot be listed, in the shop's own order of checks. */
const rfxListing = (f) => (f["barcode"] && !rfxBar(f["barcode"]) ? "this is not a product's barcode number: check each digit" : !f["name"].trim() || f["price_minor"] < 0 ? "a listing has a name and a whole price" : rfxInt(f["on_hand_thousandths"]) < 0 ? "a count is nothing or more" : !rfxWaysOf(f).length ? "say how this item is received" : null);
const RFX_WORKS = {
    "trace.shipments": (_, r) => ({ step: "created", changed_at: r.at }), "property.repairs": (_, r) => ({ state: "received", haste: RFX.urgent.includes(String(r.fields["kind"])) ? "urgent" : r.fields["haste"] || "normal" }),
    "devices.connections": (_p, r) => ({ state: r.fields["state"] ?? "connected" }), "ops.apps": (p, r) => { const x = rfxOwnApps(p), a = x.app(r.id); return a ? stAppShown(x, a) : {}; }, "ops.records": (p, r) => { const x = rfxOwnApps(p), y = x.rows.find((z) => z.id === r.id); return y ? stRowShown(x, y) : {}; },
    "pos.orders": (p, r, now) => {
        const lines = (r.fields["lines"] ?? []).map((l) => ({ product: l.product, name: p.records.find((x) => x.kind === "pos.catalog" && x.id === l.product)?.fields["name"] ?? "", quantity_thousandths: l.quantity_thousandths, unit_minor: l.unit_minor, total_minor: rfxRound(l.quantity_thousandths, l.unit_minor, 1000) }));
        const end = r.at + RFX.order_answer_s, state = r.fields["state"] || (now >= end ? "lapsed" : "placed");
        return { state, answer_by: state === "placed" ? end : null, lines, total_minor: lines.reduce((a, l) => a + l.total_minor, 0) };
    },
    "stock.holds": (_, r, now) => rfxHold(r, now), "queue.tickets": () => ({ number: "", state: "asked" }), "storefront.listings": (_, r) => ({ live: r.fields["live"] !== false, ways: rfxWaysOf(r.fields) }), "voting.votes": () => ({ state: "set_up" }), "documents.documents": (_, r) => ({ what: "document_request", state: r.fields["state"] || "asked" }),
    "chat.conversations": rfxTalk, "trace.passes": (_, r) => ({ goods: `https://shop.lynkomni.com/track/practice-${r.id}`, state: r.fields["step"] || "created", check: "passed", lines: r.history.length, holder: "@practice" }),
    "check.codes": (_, r) => ({ issuer: "@practice", state: r.fields["state"] || "valid" }), "map.places": (_, r) => ({ version: r.history.length }), "map.areas": (_, r) => ({ state: r.fields["state"] || "on", version: r.history.length, currency: r.fields["currency"] ?? null }),
    "invoicing.invoices": rfxInvoice, "documents.files": () => ({ version: 1 }), "stock.stock": (_, r) => ({ below_nothing: rfxInt(r.fields["quantity_thousandths"]) < 0 }), "projects.projects": (_, r) => ({ method: r.fields["method"] || "list" }), "pos.catalog": (_, r) => ({ unit: r.fields["unit"] || "each", tracks_stock: r.fields["tracks_stock"] ?? true }),
    "checkout.paylinks": (_, r, now) => { const ends = r.at + (rfxInt(r.fields["days"]) || 30) * RFX_DAY; return { total_minor: r.fields["amount_minor"] ?? null, made_at: r.at, ends_at: ends, state: r.fields["state"] || (now >= ends ? "ended" : "open") }; },
    "pos.sales": (_, r) => { const f = r.fields, q = f["quantity_thousandths"], total = rfxInt(f["total_minor"]); return Array.isArray(f["lines"]) && f["lines"].length ? {} : { lines: f["product"] && rfxWhole(q) && q > 0 ? [{ product: f["product"], quantity_thousandths: q, unit_minor: rfxRound(total, 1000, q), total_minor: total }] : [] }; },
    "hr.leave": (_, r) => ({ kind: RFX.open_leave.includes(r.fields["kind"]) ? r.fields["kind"] : "other", state: r.fields["state"] || "asked" }), "projects.tasks": (_, r) => ({ state: r.fields["state"] || "todo", priority: r.fields["priority"] || "normal", days: r.fields["days"] ?? 1 }),
};
const RFX_EMPTY = { text: "", money: 0, whole: 0, yesno: false, list: [], object: {} };
/** A practice record as a real business's API gives it: exactly the published fields. Null when this kind has no list yet. */
export function devLike(p, r, now) {
    const gives = rfxOwn(RFX.gives, `${r.kind.replace(".", ":")}.read`);
    if (!gives)
        return null;
    const have = { currency: p.currency || RFX.currency, ...Object.fromEntries(Object.entries(r.fields).filter(([, v]) => v !== null)), made_at: r.at, changed_at: r.history.at(-1).at, id: r.id, ...RFX_WORKS[r.kind]?.(p, r, now) };
    return Object.fromEntries(Object.entries(gives).map(([k, t]) => [k, rfxOwn(have, k) ?? (t.endsWith("?") ? null : t === "time" ? r.at : t === "day" ? new Date(r.at * 1000).toISOString().slice(0, 10) : RFX_EMPTY[t])]));
}
function rfxBytes(s) { if (typeof s !== "string" || s.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(s))
    return null; const b = atob(s); return Uint8Array.from(b, (c) => c.charCodeAt(0)); }
function rfxType(b) {
    const head = shaHex(b.slice(0, 16));
    if (RFX.blocked.some((x) => head.startsWith(x)))
        return null;
    for (const [n, m] of Object.entries(RFX.allowed))
        if (m && head.startsWith(m))
            return n;
    try {
        return [...new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(b)].every((c) => "\t\n\r".includes(c) || (c >= " " && c !== "\x7f")) ? "text" : null;
    }
    catch {
        return null;
    }
}
const rfxSpot = (x) => Math.abs(x.latitude_udeg) <= 90_000_000 && Math.abs(x.longitude_udeg) <= 180_000_000;
/** True when an area's edge crosses itself or it has no size (core/map_rules.py area_crosses): exact, on whole numbers. */
function rfxCrosses(pts) {
    if (pts.length < 3 || !pts.every(rfxSpot))
        return true;
    const o = pts[0], turnOver = (d) => ((((d + 180_000_000) % 360_000_000) + 360_000_000) % 360_000_000) - 180_000_000;
    const rel = pts.map((p) => [BigInt(p.latitude_udeg - o.latitude_udeg), BigInt(turnOver(p.longitude_udeg - o.longitude_udeg))]), n = rel.length;
    const turn = (a, b, c) => { const x = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); return x > 0n ? 1 : x < 0n ? -1 : 0; };
    if (rel.reduce((s, a, i) => { const b = rel[(i + 1) % n]; return s + a[0] * b[1] - b[0] * a[1]; }, 0n) === 0n)
        return true;
    for (let i = 0; i < n; i++)
        for (let j = i + 2; j < n; j++) {
            if (i === 0 && j === n - 1)
                continue;
            const a = rel[i], b = rel[i + 1], c = rel[j], d = rel[(j + 1) % n];
            if (turn(a, b, c) * turn(a, b, d) <= 0 && turn(c, d, a) * turn(c, d, b) <= 0)
                return true;
        }
    return false;
}
function rfxMap(scope, body, was) {
    const f = { ...was?.fields, ...Object.fromEntries(Object.entries(body).filter(([, v]) => v !== null)) }, named = [...f["name"].trim()].length, name = named > 0 && named <= 80;
    if (scope === "map:places.write")
        return !rfxSpot(f) ? "place" : !name ? "name" : was && body["version"] !== was.history.length ? "changed" : null;
    const pts = f["points"], cur = f["currency"], minor = f["price_minor"], priced = rfxWhole(minor) && minor >= 0 && typeof cur === "string" && /^[A-Z]{3}$/.test(cur);
    return !name ? "name" : pts.length < 3 || pts.length > 200 || rfxCrosses(pts) ? "points" : (f["kind"] === "delivery") !== priced || (!priced && ((minor ?? null) !== null || (cur ?? null) !== null)) ? "price" : null;
}
const rfxChars = (l) => l.reduce((a, x) => a + [...x].length, 0);
/** What a real service would refuse although every field is right, in its own words. */
export function devRefuses(p, scope, body, id) {
    const find = (kind, i) => p.records.find((x) => x.kind === kind && x.id === i), no = (status, why) => ({ status, why });
    if (scope === "assistant:drafts.write") {
        const v = find("invoicing.invoices", body["invoice"]), n = body["instalments"];
        if (!v)
            return no(404, "there is no such invoice");
        if (n != null && (n < 2 || n > 12))
            return no(422, "a plan has 2 to 12 instalments");
        if (devLike(p, v, v.at)["owed_minor"] <= 0)
            return no(422, "nothing is owed on this invoice");
    }
    if (scope === "invoicing:credit_notes.write") {
        const v = find("invoicing.invoices", body["invoice"]);
        if (!v)
            return no(404, "there is no such invoice");
        const n = body["amount_minor"];
        if (n <= 0 || n > devLike(p, v, v.at)["owed_minor"])
            return no(422, "a credit note cannot exceed what is still owed");
    }
    if (scope === "accounting:journal.draft") {
        const l = body["lines"];
        if (l.reduce((a, x) => a + x.debit_minor - x.credit_minor, 0) || l.some((x) => x.debit_minor < 0 || x.credit_minor < 0 || !!x.debit_minor === !!x.credit_minor))
            return no(422, "a journal must balance and name real accounts");
    }
    if (scope === "projects:tasks.write") {
        if (!id) {
            if (!find("projects.projects", body["project"]))
                return no(404, "there is no such project");
        }
        else if (!RFX.moves[find("projects.tasks", id)?.fields["state"] || "todo"].includes(body["state"]))
            return no(422, "a task cannot move that way");
    }
    if (scope === "storefront:listings.write") {
        const w = rfxListing({ ...(id ? find("storefront.listings", id)?.fields : {}), ...Object.fromEntries(Object.entries(body).filter(([, v]) => v !== null)) });
        if (w)
            return no(422, w);
    }
    if (scope === "pos:catalog.write") {
        const f = { ...(id ? find("pos.catalog", id)?.fields : {}), ...Object.fromEntries(Object.entries(body).filter(([, v]) => v !== null)) }, w = rfxProduct(f) ?? (f["barcode"] && p.records.some((x) => x.kind === "pos.catalog" && x.id !== id && x.fields["barcode"] === f["barcode"]) ? "another product has this barcode" : null);
        if (w)
            return no(422, w);
    }
    if (scope === "pos:orders.write") {
        if (id)
            return ["placed", "cancelled"].includes(RFX_WORKS["pos.orders"](p, find("pos.orders", id), p.records.at(-1).at)["state"]) ? null : no(422, "the shop has this order already: ask the shop");
        const l = body["lines"], ok = (k) => { const x = body[k]; return !!x.trim() && [...x].length <= 60; };
        const w = !ok("channel") || !ok("number") ? "a channel and an order number have 1 to 60 characters" : l.length < 1 || l.length > RFX.order_lines ? `an order has 1 to ${RFX.order_lines} lines` : l.some((x) => x.quantity_thousandths <= 0 || x.unit_minor < 0) ? "each line has a quantity above nothing and a price of nothing or more" : null;
        if (w)
            return no(422, w);
        if (l.some((x) => !find("pos.catalog", x.product)))
            return no(404, "there is no such product");
        if (p.records.some((x) => x.kind === "pos.orders" && x.fields["channel"] === body["channel"] && x.fields["number"] === body["number"]))
            return no(422, "this channel sent this number already");
    }
    if (scope === "stock:holds.write" && !id) {
        const q = body["quantity_thousandths"], of = body["product"];
        if (!find("pos.catalog", of))
            return no(404, "there is no such product");
        if (q <= 0)
            return no(422, "a quantity is a positive whole number of thousandths");
        const now = Math.max(...p.records.map((x) => x.at)), sum = (kind, live) => p.records.filter((x) => x.kind === kind && x.fields["product"] === of && live(x)).reduce((a, x) => a + rfxInt(x.fields["quantity_thousandths"]), 0), free = sum("stock.stock", () => true) - sum("stock.holds", (x) => rfxHold(x, now).state === "held");
        if (free < q)
            return no(422, `not enough is free: ${Math.max(0, free)} thousandths`);
    }
    if (scope === "translation:texts.write") {
        const from = body["source"] || "en", to = body["to"], l = body["texts"];
        if (!RFX.languages.includes(to) || !RFX.languages.includes(from))
            return no(422, "source and to are LynkOmni's languages, such as en or fr");
        if (from === to)
            return no(422, "source and to are two different languages");
        if (l.length < 1 || l.length > 100 || !l.every((x) => typeof x === "string" && x.trim()) || rfxChars(l) > 20_000)
            return no(422, "1 to 100 texts, 20,000 characters together");
    }
    if (scope === "survey:surveys.write") {
        const c = body["contact"];
        if (!c.includes("@") && c.replace(/[^0-9]/g, "").length < 6)
            return no(422, "a survey goes to an email address or a phone number");
    }
    if (scope === "queue:tickets.write") {
        const at = find("queue.places", body["place"]);
        if (!at)
            return no(404, "there is no such place");
        if (!(at.fields["sections"] ?? []).includes(body["section"]))
            return no(422, RFX.queue_says["section"]);
        if (p.records.some((x) => x.kind === "queue.tickets" && ["place", "section", "contact"].every((k) => x.fields[k] === body[k])))
            return no(422, RFX.queue_says["one_waiting_ticket_per_phone"]);
        const c = body["contact"];
        if (!c.includes("@") && c.replace(/[^0-9]/g, "").length < 6)
            return no(422, RFX.queue_says["contact"]);
    }
    if (scope === "voting:votes.write") {
        const l = body["choices"];
        if (l.length < 2 || new Set(l).size !== l.length || !l.every((x) => typeof x === "string" && x.trim()))
            return no(422, "at least two different choices");
    }
    if (scope === "documents:documents.write" && id) {
        const was = find("documents.documents", id)?.fields["state"];
        if (was || body["state"] === "checked")
            return no(422, was ? `this request is ${String(was)}` : "a document is checked only after it arrived");
    }
    if (scope === "hr:leave.write" && !find("hr.staff", body["staff"]))
        return no(404, "there is no such person");
    if (scope === "documents:files.write") {
        const b = rfxBytes(body["data"]);
        if (!b)
            return no(422, "data is the file in base64");
        if (!rfxType(b))
            return no(422, "this type of file is not kept");
    }
    if (scope === "checkout:paylinks.write" && !id) {
        const d = (body["days"] ?? 30);
        if ((body["kind"] === "pay_link" && rfxInt(body["amount_minor"]) <= 0) || d < 1 || d > 90)
            return no(422, "a link needs an amount above nothing and lasts 1 to 90 days");
    }
    if (scope === "projects:projects.write" && id && !/^\ufeff?BEGIN:VCALENDAR\r?\n/.test(body["calendar"]))
        return no(422, "this is not a calendar file");
    if (scope === "trace:passes.write") {
        const says = RFX.pass_says, given = (k) => (body[k] ?? null) !== null, step = body["step"];
        if (given("record") || given("epcis"))
            return no(422, says["practice"]);
        if (!id) {
            const g = (k) => (body[k] ?? null), lo = g("cold_low_tenths"), hi = g("cold_high_tenths"), most = (n, m) => n === null || (n >= 1 && n <= m);
            if (!most(g("pieces"), 1_000_000) || !most(g("weight_g"), 1_000_000_000) || (lo === null) !== (hi === null) || (lo !== null && hi !== null && (lo < -2000 || hi > 2000 || lo > hi)))
                return no(422, says["shape"]);
        }
        else {
            if (!step)
                return no(422, "step is needed");
            const was = find("trace.passes", id)?.fields["step"];
            if (was && RFX.pass_ends.includes(was))
                return no(422, says["after_end"]);
            if (given("to") !== (step === "handed_over"))
                return no(422, says["line"]);
        }
    }
    if (scope === "ops:records.write") {
        const r = stAppWrites(rfxOwnApps(p), body, id);
        return r.ok ? null : no(r.status, r.why);
    }
    if (scope === "devices:connections.write" && !id && !find("devices.devices", body["device"]))
        return no(404, "there is no such record");
    if (scope === "chat:statuses.write")
        return !find("hr.staff", body["person"]) ? no(404, "there is no such record") : (body["custom"] ?? null) !== null ? no(422, RFX.chat.says["custom"]) : null;
    if (scope === "chat:notices.write")
        return !find("hr.staff", body["person"]) ? no(404, "there is no such record") : String(body["about"] ?? "").trim() ? null : no(422, RFX.chat.says["empty"]);
    if (scope === "chat:messages.write" || scope === "chat:conversations.write") {
        const talk = find("chat.conversations", id ?? body["conversation"]), state = talk && rfxTalk(p, talk, talk.at)["state"], told = scope === "chat:messages.write", w = (k) => String(body[k] ?? "").trim();
        if (told && !talk)
            return no(404, "there is no such record");
        const why = !id ? (!w("text") ? "empty" : !told ? null : /\{\w+\}/.test(w("text")) ? "placeholder" : state === "closed" ? "closed" : null) : state === "closed" ? "closed" : body["state"] === "closed" && state !== "solved" ? "solve_first" : body["group"] ? (w("note") ? "group" : "note") : null;
        if (why)
            return no(422, RFX.chat.says[why]);
    }
    if (scope === "check:codes.write" && !id && !/^[0-9a-f]{64}$/.test(body["sha256"]))
        return no(422, RFX.seal_says["sha256"]);
    if (scope === "map:places.write" || scope === "map:areas.write") {
        const w = rfxMap(scope, body, id ? find(scope === "map:places.write" ? "map.places" : "map.areas", id) : undefined);
        if (w)
            return no(422, RFX.map_says[w]);
    }
    return null;
}
/** An answer's plain reason with what is wrong in it: the named fields, or the service's own words. The same sentence as the cloud's. */
export function devReason(m, e) { return e.fields?.length ? `${m} ${e.fields.join("; ")}.` : e.code === "refused" && e.message ? `${e.message[0].toUpperCase()}${e.message.slice(1)}.` : m; }
/** What a practice place keeps: a file's mark, size and type, never the file; an own app's record with the fields it had. */
export function devKept(scope, body, was) { if (scope === "ops:records.write" && was)
    return (body["step"] ?? null) !== null ? { step: body["step"] } : { fields: { ...was.fields["fields"], ...body["fields"] } }; if (scope !== "documents:files.write")
    return body; const { data, ...rest } = body, b = rfxBytes(data); return { ...rest, type: rfxType(b), size: b.length, sha256: shaHex(sha256(b)) }; }
/** What a request that made or changed something gets back. */
export function devReply(p, scope, r, now) {
    const want = rfxOwn(RFX.answers, scope), x = devLike(p, r, now);
    if (!want)
        return x;
    if (scope === "projects:projects.write") {
        const first = r.history.length === 1;
        return { ...x, added: first ? null : [...String(r.fields["calendar"]).matchAll(/BEGIN:V(?:TODO|EVENT)/g)].length, already: first ? null : 0, unused: first ? null : 0 };
    }
    if (scope === "translation:texts.write") {
        const f = r.fields, l = f["texts"], to = f["to"];
        return { source: f["source"] || "en", to, texts: l.map((y) => ({ text: `[${to}] ${y}`, translated: true, why: null })), characters: rfxChars(l) };
    }
    if (scope === "assistant:assist.ask")
        return { question: r.fields["question"], parts: RFX.asked_parts[r.fields["question"]].map(([part, source, money]) => ({ part, count: 0, ...(money ? { total_minor: 0 } : {}), source })), left_out: [], label: "from the records" };
    if (scope === "assistant:drafts.write") {
        const o = devLike(p, p.records.find((y) => y.id === r.fields["invoice"]), r.at)["owed_minor"], n = r.fields["instalments"] ?? 3;
        return { invoice: r.fields["invoice"], owed_minor: o, instalments: Array.from({ length: n }, (_, i) => ({ number: i + 1, amount_minor: Math.floor(o / n) + (i < o % n ? 1 : 0) })), state: "suggestion" };
    }
    if (scope === "survey:surveys.write")
        return { survey: "practice", code: `PRACTICE-${r.id}` };
    if (scope === "check:codes.write")
        return { ...x, code: r.history.length === 1 ? `PRACTICE-${r.id}` : null };
    if (scope === "checkout:paylinks.write")
        return r.history.length === 1 ? { ...x, url: `https://pay.lynkomni.com/link#practice-${r.id}` } : x;
    if (scope === "chat:notices.write")
        return { id: r.fields["about"], person: r.fields["person"], state: p.records.some((x) => x.kind === "chat.notices" && x.id !== r.id && ["person", "kind", "about"].every((k) => x.fields[k] === r.fields[k])) ? "told_before" : "taken" };
    if (scope === "chat:messages.write")
        return { id: r.id, conversation: r.fields["conversation"], answered: rfxTold(p, r.fields["conversation"])[0]?.id === r.id ? 1 : 0, hidden: [] };
    const have = { ...r.fields, id: r.id, state: "awaiting_approval" };
    if (scope === "invoicing:credit_notes.write")
        have["owed_minor"] = devLike(p, p.records.find((y) => y.id === r.fields["invoice"]), r.at)["owed_minor"];
    return Object.fromEntries(Object.keys(want).map((k) => [k, have[k]]));
}
