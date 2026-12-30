/** A business's help page as its customers use it: every press works on the real desk, a customer meets only their own tickets, and the page never says more than it may. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHAT } from "../src/chat.generated.js";
import { OwnHelpDesk, ohStrict } from "../src/ownhelp.js";
import { OwnLooks, newOlMore, olForms } from "../src/ownlook.js";
import { newOwpState, owpMayHtml, ownPageAct, ownPageHtml, ownPageInput, ownPageSay } from "../src/ownpageview.js";
import type { OwpLook, OwpState } from "../src/ownpageview.js";
import type { ChatRegister } from "../src/chat.js";

const AT = Date.UTC(2027, 0, 4, 9) / 60_000, t = (k: string, v: Record<string, string | number> = {}): string => [k, ...Object.values(v)].join(" "), esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const L: OwpLook = { t, esc, lang: "en", dir: "ltr", num: String, when: String, dayAt: (x) => String(Math.floor(x / 1440)), reg: CHAT as unknown as ChatRegister, chat: { t, icon: () => "", chip: () => "", clock: String, reducedMotion: true } as OwpLook["chat"] };
const look = (brand: string, name: string) => ({ brand, name, colour: "#0F766E", welcome: { en: `Hello from ${name}` }, footer: [], address: "", powered: true, assistant: "" });
function start(): OwpState { const D = new OwnHelpDesk("max", { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Shop", offset: 0 }), more = newOlMore(); more.questions = [{ id: "q1", ask: { en: "What is it?" }, kind: "choice", choices: ["Order", "Other"], must: true }, { id: "q2", ask: { en: "Order number?" }, kind: "number", choices: [], must: true, after: { id: "q1", is: "Order" } }]; const st = newOwpState(D, new OwnLooks("max", [{ look: look("main", "Kivu"), more }]), AT); st.me = { id: "jean", name: "Jean" }; return st; }
const page = (st: OwpState): string => ownPageHtml(L, st);
test("from the questions to the rating: what is missing is said at its box, the answers reach only the helpers, and the business is named", () => {
  const st = start(), press = (a: string): boolean => ownPageAct(L, st, a); assert.equal(page(st).includes("Order number?"), false); press("owp:send"); assert.deepEqual(st.bad, ["q1", "text"]); assert.ok(page(st).includes("owp_q1")); assert.equal(st.D.tickets.length, 0);
  assert.equal(ownPageInput(st, "owp:q:q1", "Order"), "chosen"); assert.ok(page(st).includes("Order number?")); ownPageInput(st, "owp:q:q2", "2101"); ownPageInput(st, "owp:text", "Late <script>"); press("owp:send"); const T = st.D.tickets[0]!; assert.equal(st.open, T.id); assert.equal(T.way, "help_page"); assert.deepEqual(T.messages.filter((m) => m.from === "note").map((m) => m.text), ["What is it? Order\nOrder number? 2101"]);
  let h = page(st); assert.equal(h.includes("2101"), false); assert.equal(h.includes("<script>"), false); assert.ok(h.includes("sow_behind Kivu")); assert.equal(h.includes("LynkSupport"), false); assert.equal(h.includes("owp:rate"), false);
  st.D.say("ama", T.id, "It leaves now", AT + 1, 9); st.D.solve("ama", T.id, AT + 2); h = page(st); assert.ok(h.includes("It leaves now")); assert.ok(h.includes("owp_reopen")); press("owp:rate:4"); assert.equal(T.stars, 4); assert.ok(page(st).includes("owp_thanks")); assert.equal(page(st).includes("owp:rate"), false);
  st.now = AT + 60; assert.equal(ownPageSay(st, "Still late").ok, true); assert.equal(T.step === "solved", false);
});
test("nobody reads another customer's ticket, another brand's, or anything without an account", () => {
  const st = start(); st.D.open({ customer: "kofi", name: "Kofi", way: "chat", text: "My secret order", lang: "en", at: AT }); const id = st.D.tickets[0]!.id; ownPageAct(L, st, `owp:open:${id}`); assert.equal(st.open, ""); st.open = id; assert.equal(page(st).includes("My secret order"), false);
  st.open = ""; st.D.open({ customer: "jean", name: "Jean", way: "chat", text: "Hill question", lang: "en", at: AT, brand: "b2" }); assert.equal(page(st).includes("Hill question"), false); const b = st.looks.addBrand("main", "Hill").id!; st.D.tickets[1]!.brand = b; st.brand = b; assert.ok(page(st).includes("Hill question")); assert.ok(page(st).includes("sow_behind Kivu"));
  st.brand = "main"; st.me = null; const h = page(st); assert.equal(h.includes("owp_cases"), false); assert.ok(h.includes("svEmail")); assert.ok(h.includes("owp:signin")); assert.equal(ownPageAct(L, st, "owp:send"), false); assert.equal(ownPageSay(st, "x").ok, false); assert.equal(st.D.tickets.length, 2);
});
test("help articles: only shown ones, found by the customer's words, each answered once", () => {
  const st = start(); assert.equal(page(st).includes("owpFind"), false); st.D.tier = "pro"; const a = st.D.addArticle("ama", { title: { en: "Late delivery" }, text: { en: "Wait <b>two</b> days" }, live: true }, AT).id!; st.D.addArticle("ama", { title: { en: "Late secret" }, text: { en: "Hidden" }, live: false }, AT);
  ownPageInput(st, "owp:find", "delivery late"); assert.equal(page(st).includes("<b>two"), false); assert.ok(page(st).includes(`owp:read:${a}`)); ownPageAct(L, st, `owp:read:${a}`); assert.ok(page(st).includes("&lt;b>two")); const h = page(st); assert.ok(h.includes("Late delivery")); assert.equal(h.includes("Late secret"), false); assert.equal(h.includes("<b>two"), false); ownPageAct(L, st, `owp:yes:${a}`); ownPageAct(L, st, `owp:no:${a}`); ownPageAct(L, st, "owp:close"); assert.deepEqual([st.D.articles[0]!.yes, st.D.articles[0]!.no], [1, 0]); ownPageInput(st, "owp:find", "zebra"); assert.ok(page(st).includes("owp_nomatch"));
  st.D.strict = ohStrict({ warn: true }); assert.ok(page(st).includes("ohx_warn_text"));
});
test("a time the helper promised is the time the customer reads, and never a later one than the desk's own", () => {
  const st = start(); st.D.open({ customer: "jean", name: "Jean", way: "help_page", text: "Late", lang: "en", at: AT }); const T = st.D.tickets[0]!; T.brand = st.brand; st.D.setOnline("ama", true, AT); st.D.assign(AT); assert.equal(T.helper, "ama"); st.open = T.id; assert.ok(page(st).includes(`owp_by ${T.promise}`));
  assert.ok(st.D.giveWord("ama", T.id, AT + 60, AT).ok); assert.ok(page(st).includes(`owp_by ${Math.min(AT + 60, T.promise)}`));
});
test("the ring on a business's own page: it turns only while somebody is looked for, and says who is there only when they are", () => {
  const st = start(), D = st.D, on = (id: string, x: boolean): void => { D.setOnline(id, x, AT); }, state = (): string => /data-who="business"(?: data-state="([a-z]*)")?/.exec(page(st))?.[1] ?? "none"; D.addPerson("ama", { id: "ben", name: "Ben", role: "helper", teams: ["t1"], langs: ["en"] }, AT); on("ama", false); on("ben", false);
  D.open({ customer: "jean", name: "Jean", way: "help_page", text: "Late", lang: "en", at: AT, brand: st.brand }); const T = D.tickets[0]!; st.open = T.id;
  assert.equal(state(), "none"); on("ben", true); assert.equal(state(), "next"); D.assign(AT); assert.equal(state(), "reading"); D.say("ben", T.id, "Hello", AT + 1, 9); assert.equal(state(), "online"); assert.ok(page(st).includes("ch_id_live Ben")); assert.equal(page(st).includes("LynkSupport"), false);
  D.dropped("ben", AT + 2); assert.equal(state(), "back"); D.back("ben"); st.online = false; assert.equal(state(), "offline"); st.online = true; D.write("jean", T.id, "And?", AT + 3); D.dropped("ben", AT + 3); on("ama", true); D.tick(AT + 9); assert.equal(state(), "lost"); D.assign(AT + 9); assert.equal(state(), "reading");
  D.say("ama", T.id, "I have it", AT + 10, 9); D.solve("ama", T.id, AT + 11); assert.equal(state(), "solved"); D.write("jean", T.id, "Still late", AT + 12); on("ama", false); const night = AT + 14 * 60; st.now = night; assert.equal(state(), "closed"); assert.ok(page(st).includes(`ch_find_closed ${AT + 24 * 60}`));
});
test("a time instead of waiting: the free times by day, chosen, moved and given back; a time taken meanwhile is said and nothing is lost", () => {
  const st = start(), press = (a: string): boolean => ownPageAct(L, st, a), take = (): boolean => press(/owp:time:take-\d+/.exec(page(st))![0]); st.D.setOnline("ama", false, AT); const id = st.D.open({ customer: "jean", name: "Jean", way: "help_page", text: "Help", lang: "en", at: AT, brand: "main" }).id!; press(`owp:open:${id}`);
  assert.ok(page(st).includes("owp:time:pick")); assert.equal(page(st).includes("owp:time:take-"), false); press("owp:time:pick"); let h = page(st); assert.ok(h.includes("ohc_rule")); assert.ok(h.includes("data-send")); assert.ok(h.includes("aria-expanded=\"true\""));
  const free = st.D.freeTimes("jean", id, AT), other = st.D.open({ customer: "kofi", name: "Kofi", way: "chat", text: "x", lang: "en", at: AT }).id!; assert.equal(ownPageInput(st, "owp:time:at", String(free[1])), "chosen"); page(st); st.D.chooseTime("kofi", other, free[1]!, AT);
  press(`owp:time:take-${free[1]}`); assert.equal(st.D.later(st.D.find(id)!, AT), false); assert.ok(page(st).includes("ohc_gone")); assert.equal(page(st).includes(`owp:time:take-${free[1]}"`), false); take();
  assert.equal(st.D.later(st.D.find(id)!, AT), true); h = page(st); assert.ok(h.includes("ohc_yours")); assert.ok(h.includes("ohc_change")); assert.equal(h.includes("owp:time:take-"), false); assert.equal(h.includes("Ama"), false);
  const days = [...new Set(free.map((x) => String(Math.floor(x / 1440))))]; press("owp:time:pick"); ownPageInput(st, "owp:time:day", days[1]!); take(); assert.equal(Math.floor(st.D.find(id)!.time!.at / 1440), Number(days[1]));
  press("owp:time:back"); assert.equal(st.D.later(st.D.find(id)!, AT), false); assert.ok(page(st).includes("ohc_pick")); st.D.setOnline("ama", true, AT); st.D.assign(AT); assert.equal(page(st).includes("owp:time:"), false);
});
test("a customer finds their own tickets, says it is solved, writes with the stars and changes them, and sees a merged one", () => {
  const st = start(), D = st.D, press = (a: string): boolean => ownPageAct(L, st, a), ask = (text: string, m: number): string => { const id = D.open({ customer: st.me!.id, name: "Jean", way: "help_page", text, lang: "en", at: AT + m }).id!; D.assign(AT + m); return id; }; D.tier = "pro"; D.addArticle("ama", { title: { en: "Late parcels" }, text: { en: "They come on Monday" }, live: true }, AT);
  assert.equal(owpMayHtml(L, st), ""); st.text = "my parcels are late"; assert.ok(page(st).includes("They come on Monday")); st.text = ""; const a = ask("Late parcel", 1); assert.equal(page(st).includes("owpMine"), false); const b = ask("Late again", 2); ask("A broken lamp", 3); ask("An invoice", 4);
  assert.equal(ownPageInput(st, "owp:mine", "LAMP"), "typed"); assert.ok(page(st).includes("A broken lamp")); assert.equal(page(st).includes("An invoice"), false); st.mine = ""; press("owp:which:solved"); assert.ok(page(st).includes("ohw_none")); press("owp:which:all");
  D.merge("ama", a, b, AT + 5); press(`owp:open:${b}`); assert.ok(page(st).includes(`owp:open:${a}`)); assert.equal(page(st).includes("owp:solved"), false); press(`owp:open:${a}`); press("owp:solved"); assert.equal(D.find(a)!.step, "solved"); press("owp:rate:2"); press("owp:word"); assert.ok(page(st).includes("sud_empty"));
  ownPageInput(st, "owp:word", "It took long"); press("owp:word"); assert.equal(D.find(a)!.said, "It took long"); press("owp:again"); press("owp:rate:5"); assert.deepEqual([D.find(a)!.stars, D.find(a)!.said], [5, "It took long"]);
});

test("several forms: the customer chooses one first, sees only its questions, and the helpers read which one it was", () => {
  const st = start(), m = st.looks.now.get("main")!.more, press = (a: string): boolean => ownPageAct(L, st, a); m.forms = [{ id: "f1", name: { en: "Send it back" } }, { id: "f2", name: { en: "Something else" } }]; m.questions = [{ id: "q1", ask: { en: "Which day?" }, kind: "text", choices: [], must: true, form: "f1" }];
  st.text = "It is broken"; press("owp:send"); assert.deepEqual(st.bad, ["_form"]); assert.equal(st.D.tickets.length, 0); assert.equal(page(st).includes("Which day?"), false); ownPageInput(st, "owp:q:_form", "f1"); assert.ok(page(st).includes("Which day?")); press("owp:send"); assert.deepEqual(st.bad, ["q1"]);
  ownPageInput(st, "owp:q:q1", "Monday"); press("owp:send"); const T = st.D.tickets[0]!; assert.equal(T.messages.find((x) => x.from === "note")!.text, "Send it back\nWhich day? Monday"); assert.equal(page(st).includes("Which day? Monday"), false);
});

test("own questions for a day, yes or no and several from a list", () => {
  const st = start(), m = st.looks.now.get("main")!.more, press = (a: string): boolean => ownPageAct(L, st, a); m.questions = [{ id: "q1", ask: { en: "Which parts?" }, kind: "several", choices: ["Lid", "Box", "Cable"], must: true }, { id: "q2", ask: { en: "Since when?" }, kind: "day", choices: [], must: true }, { id: "q3", ask: { en: "Is it on?" }, kind: "yes", choices: [], must: false }];
  st.text = "It is broken"; press("owp:send"); assert.deepEqual(st.bad, ["q1", "q2"]); press("owp:tick:q1:2"); press("owp:tick:q1:0"); press("owp:tick:q1:1"); press("owp:tick:q1:1"); assert.equal(st.said["q1"], "Lid\nCable"); ownPageInput(st, "owp:q:q2", "2027-02-30"); press("owp:send"); assert.deepEqual(st.bad, ["q2"]); ownPageInput(st, "owp:q:q2", "2027-01-03"); ownPageInput(st, "owp:q:q3", "no"); press("owp:send");
  assert.equal(st.D.tickets[0]!.messages.find((x) => x.from === "note")!.text, "Which parts? Lid, Cable\nSince when? 2027-01-03\nIs it on? owp_no");
});
test("somebody the customer lets in: asked by username, seen only after their yes, writing under their own name, and gone at one press", () => {
  const st = start(), D = st.D, me = st.me!; st.account = (u) => (u === "mia.k" ? "p2" : ""); D.open({ customer: "jean", name: "Jean", way: "help_page", text: "Late", lang: "en", at: AT, brand: st.brand }); const T = D.tickets[0]!, as = (id: string, name: string): void => { st.me = { id, name }; st.open = ""; };
  ownPageAct(L, st, `owp:open:${T.id}`); ownPageAct(L, st, "owp:mate"); assert.ok(page(st).includes("owpMate")); assert.equal(ownPageInput(st, "owp:mate", " @Mia.K "), "typed"); ownPageAct(L, st, "owp:letin"); let h = page(st); assert.ok(h.includes("sup_mate_sent")); assert.ok(h.includes("@mia.k")); assert.equal(h.includes("p2"), false);
  as("p3", "Zoe"); assert.equal(page(st).includes("sup_mate_from"), false); as("p2", "Mia"); h = page(st); assert.ok(h.includes("sup_mate_from Jean")); assert.equal(h.includes("Late"), false); ownPageAct(L, st, `owp:open:${T.id}`); assert.equal(st.open, "");
  ownPageAct(L, st, `owp:in:${T.id}`); h = page(st); assert.ok(h.includes("Late")); assert.ok(h.includes("sup_mate_of Jean")); for (const x of ["owp:solved", "owp:mate", "owp:rate"]) assert.equal(h.includes(x), false, x); assert.equal(ownPageSay(st, "I saw it").ok, true);
  st.me = me; st.open = T.id; assert.ok(/ch-who[^>]*data-who="customer"[^]*?Mia/.test(page(st))); ownPageAct(L, st, "owp:leave:mia.k"); assert.ok(page(st).includes("Mia")); as("p2", "Mia"); assert.equal(page(st).includes("Late"), false); assert.equal(ownPageSay(st, "again").ok, false);
});
test("two languages on one ticket: each reads in their own with the original one press away, and what did not translate stands as written", () => {
  const st = start(), D = st.D; st.two.door = (x, from, to) => (x === "On vient le 14" && from === "fr" && to === "en" ? "We come on the 14th" : x === "Appelez 555" ? "Call us" : undefined); D.open({ customer: "jean", name: "Jean", way: "help_page", text: "Late", lang: "en", at: AT, brand: st.brand }); const T = D.tickets[0]!; D.setOnline("ama", true, AT); D.assign(AT);
  assert.ok(D.say("ama", T.id, "On vient le 14", AT, 1, undefined, "fr").ok); assert.equal(T.messages.at(-1)!.lang, "fr"); assert.ok(D.say("ama", T.id, "See you", AT, 2, undefined, "en-GB").ok); assert.equal(T.messages.at(-1)!.lang, undefined); ownPageAct(L, st, `owp:open:${T.id}`);
  let h = page(st); assert.ok(h.includes("We come on the 14th")); assert.ok(h.includes("translated_from French")); assert.equal(h.includes("On vient"), false); ownPageAct(L, st, `owp:turn:${T.id}-1`); h = page(st); assert.ok(h.includes("On vient le 14")); assert.ok(h.includes("cw_translation"));
  assert.ok(D.say("ama", T.id, "Appelez 555", AT, 3, undefined, "fr").ok); h = page(st); assert.ok(h.includes("Appelez 555")); assert.ok(h.includes("could_not_translate"));
});
test("a form the helper sent: the customer fills it in on the ticket, what is missing is said at its box, and the answers are the customer's own message", () => {
  const st = start(), press = (a: string): boolean => ownPageAct(L, st, a); ownPageInput(st, "owp:q:q1", "Other"); ownPageInput(st, "owp:text", "Late"); press("owp:send"); const T = st.D.find(st.open)!, more = st.looks.now.get("main")!.more, f = olForms(more, "en", "Question")[0]!;
  assert.deepEqual([f.name, f.asks.length, olForms(newOlMore(), "en", "Question").length], ["Question", 2, 0]); assert.equal(page(st).includes("owp:fill"), false); assert.ok(st.D.sendForm("ama", T.id, f, AT + 1, 9).ok);
  assert.ok(page(st).includes("owp_aq1")); assert.equal(page(st).includes("owp_aq2"), false); press("owp:fill"); assert.equal(st.badFill, "q1"); assert.ok(page(st).includes("sud_pick"));
  assert.equal(ownPageInput(st, "owp:a:q1", "Order"), "chosen"); assert.ok(page(st).includes("owp_aq2")); ownPageInput(st, "owp:a:q2", "2101"); press("owp:fill"); assert.equal(T.messages.at(-1)!.text, "What is it?: Order\nOrder number?: 2101"); assert.equal(T.messages.at(-1)!.from, "customer"); assert.equal(page(st).includes("owp:fill"), false); assert.deepEqual(st.fill, {});
});
test("a known problem at the top of the page: one press makes one ticket of the customer's own, and a visitor is asked to sign in where the business wants it", () => {
  const st = start(), press = (a: string): boolean => ownPageAct(L, st, a), D = st.D, m = D.open({ customer: "kofi", name: "Kofi", way: "chat", text: "No water", lang: "en", at: AT }).id!; assert.ok(D.setKnown("ama", "", { text: { en: "No water <today>" }, main: m }, AT).ok);
  assert.ok(page(st).includes("No water &lt;today")); assert.equal(page(st).includes("<today>"), false); press(`owp:too:${D.known[0]!.id}`); assert.equal(D.find(st.open)!.main, m); press("owp:back"); assert.equal(page(st).includes("owp:too"), false); assert.ok(page(st).includes("owp:open")); assert.equal(D.tickets.length, 2);
  st.me = null; assert.ok(page(st).includes("sv:text")); D.setBasic("ama", "signed_in", true, AT); assert.equal(page(st).includes("sv:text"), false); assert.ok(page(st).includes("owp:signin"));
});
test("another business: the customer reads which one and which words, a no keeps everything here, a yes sends only the first words", () => {
  const st = start(), press = (a: string): boolean => ownPageAct(L, st, a), D = st.D, gone: unknown[] = []; st.went = (g) => gone.push(g); ownPageInput(st, "owp:q:q1", "Other"); ownPageInput(st, "owp:text", "My <pump>"); press("owp:send"); const T = D.find(st.open)!; D.say("ama", T.id, "Wait", AT, 9);
  assert.ok(D.offer("ama", T.id, "goma", "Goma Repairs", AT).ok); assert.ok(page(st).includes("ohz_ask Goma Repairs") && page(st).includes("My &lt;pump")); press("owp:gono"); assert.equal(page(st).includes("ohz_ask"), false); assert.equal(gone.length, 0); assert.ok(D.offer("ama", T.id, "goma", "Goma Repairs", AT).ok);
  press("owp:goyes"); assert.deepEqual(gone, [{ to: "goma", text: "My <pump>", lang: "en" }]); assert.equal(T.step, "solved"); assert.ok(page(st).includes("ohz_sent Goma Repairs"));
});
test("articles on the page: a helpers' article is never there, one for signed-in customers only for them, and a file only after its check", () => {
  const st = start(), D = st.D, a = D.addArticle("ama", { title: { en: "Refunds" }, text: { en: "Call us. {{Hours}}" }, live: true }, AT).id!; Object.assign(D.articles[0]!, { live: true }); D.setBlock("ama", "", "Hours", { en: "Open 8 to 17" }, AT); ownPageAct(L, st, `owp:read:${a}`); assert.ok(page(st).includes("Open 8 to 17"));
  D.addArticleFile("ama", a, "f1", "guide.pdf", 9, AT); assert.equal(page(st).includes("guide.pdf"), false); D.articleFileChecked(a, "f1", "safe"); assert.ok(page(st).includes("owp:artfile:f1")); D.setReaders("ama", a, "signed", AT); assert.ok(page(st).includes("guide.pdf")); st.me = null; assert.equal(page(st).includes("Refunds"), false); st.me = { id: "jean", name: "Jean" }; D.setReaders("ama", a, "team", AT); assert.equal(page(st).includes("Refunds"), false);
});
test("a long article begins with its contents, others about the same thing stand below it, and no file button where the desk takes none", () => {
  const st = start(), D = st.D, add = (title: string, text: string): string => { const id = D.addArticle("ama", { title: { en: title }, text: { en: text }, live: true }, AT).id!; Object.assign(D.articles.at(-1)!, { live: true }); return id; }, a = add("Reader stopped", "## Light <b>\nLook\n## Cable\nPush\n## Paper\nAdd"), b = add("New reader", "Order one"), c = add("Opening", "From eight");
  ownPageAct(L, st, `owp:read:${a}`); const h = page(st); assert.ok(h.includes("otc_contents") && h.includes('data-act="owp:to:2"') && h.includes('id="oatH2"')); assert.equal(h.includes("<b>"), false); assert.ok(h.includes(`owp:read:${b}`)); assert.equal(h.includes(`owp:read:${c}`), false); ownPageAct(L, st, `owp:read:${b}`); assert.equal(page(st).includes("otc_contents"), false);
  ownPageAct(L, st, "owp:close"); assert.ok(page(st).includes("owpAskFile")); D.setBasic("ama", "files", "none", AT); assert.equal(page(st).includes("owpAskFile"), false);
});
