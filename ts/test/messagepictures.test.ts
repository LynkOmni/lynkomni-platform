/** The two pictures outside the chat, and one conversation for both sides (CHAT IDENTITY, blueprint 119; build section 6). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { plainDrawing, setIdentityPictures } from "../src/identitymark.js";
import { banner, bell, mailPart, messagesList } from "../src/notify.js";
import { supportMail } from "../src/supportmail.js";
import { MESSAGES } from "../src/parts.generated.js";

const t = (k: string, v: Record<string, string | number> = {}): string => [k, ...Object.values(v)].join(" "), icon = (id: string): string => `[${id}]`;
const pics = { assistant: { full: "<svg>AF</svg>", small: "<svg>AS</svg>", smallAtOrBelowPx: 24, name: "LynkAssist" }, support: { light: { full: "<svg>LF</svg>", small: "<svg>LS</svg>" }, dark: { full: "<svg>DF</svg>", small: "<svg>DS</svg>" }, smallAtOrBelowPx: 28, name: "LynkSupport" } };
const list = (kind: string): string => bell([{ nid: "1", kind, title: "x", at: 5 }], { filter: "all", lastOpened: 0, areas: [] }, t, icon, () => "");

test("a line from LynkAssist or LynkSupport carries its picture; every other line keeps its icon", () => {
  setIdentityPictures(pics);
  assert.match(list("assist_needs_confirm"), /data-who="assistant"[^>]*><svg>AF/);
  assert.match(list("support_answered"), /data-who="support"[^>]*><span class="on-light"><svg>LS<\/svg><\/span><span class="on-dark"><svg>DS/);
  assert.doesNotMatch(list("stock_low"), /idpic/); assert.match(list("stock_low"), /\[product-stock\]/);
  assert.doesNotMatch(banner({ nid: "1", kind: "staff_request", title: "x", at: 1 }, t, icon), /idpic/);
  setIdentityPictures(null); assert.match(list("assist_needs_confirm"), /\[product-assist\]/);       // a page built without them still says it with its icon
});
test("the three support messages, by hand: the answer itself never leaves the chat", () => {
  const f = { id: "LOCASE-1", when: "Mon 10:00", helper: "Ana", days: 14, lang: "en", dir: "ltr" as const };
  assert.deepEqual(supportMail("received", f, t).mail.lines, ["spm_number LOCASE-1 Mon 10:00"]);
  const a = supportMail("answered", f, t); assert.deepEqual([a.kind, a.title, a.mail.lines, a.mail.from], ["support_answered", "spm_answered Ana", [], { who: "support", agent: "Ana" }]);
  assert.deepEqual([supportMail("solved", f, t).mail.lines, supportMail("solved", f, t).mail.from], [["spm_again 14"], { who: "support" }]);
  for (const s of ["received", "answered", "solved"] as const) assert.equal(MESSAGES.kinds[supportMail(s, f, t).kind]?.speaker, "support");
});
test("an email names who speaks: a helper by display name, LynkAssist as an assistant, nobody else", () => {
  setIdentityPictures(pics);
  const f = { id: "LOCASE-1", when: "", helper: "Ana", days: 14, lang: "en", dir: "ltr" as const }, m = supportMail("answered", f, t).mail;
  assert.match(mailPart(m, "", t), /<strong>Ana · LynkSupport<\/strong>/);
  assert.match(mailPart({ ...m, from: { who: "assistant" } }, "", t), /<svg>AF<\/svg><\/span><span><strong>LynkAssist<\/strong><span>msg_assistant/);
  const { from: _f, ...plain } = m; assert.doesNotMatch(mailPart(plain, "", t), /idpic|mfrom/);
  assert.match(messagesList([{ id: "1", channel: "email", sender: "s", title: "x", at: 1, state: "sent", who: "support" }], t, icon, () => ""), /idpic/);
});
test("a picture is taken only when it is a plain drawing", () => {
  assert.ok(plainDrawing('<svg viewBox="0 0 1 1"><circle fill="url(#g)" r="1"/></svg>'));
  for (const bad of ["", "text", "<img src=x onerror=alert(1)>", "<svg><script>1</script></svg>", '<svg onload="x"></svg>', '<svg><a href="x"></a></svg>', '<svg><image href="https://x"/></svg>', '<svg><rect fill="url(https://x)"/></svg>', "<svg></svg><b>"]) assert.ok(!plainDrawing(bad), bad);
  assert.throws(() => setIdentityPictures({ ...pics, assistant: { ...pics.assistant, full: "<b>x</b>" } }), /plain drawing/);
});
