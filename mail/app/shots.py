"""Looks at the mail screens in a real browser: phone, tablet and computer, light and dark. It keeps a picture of each, and fails when something is cut off,
runs over the edge, or a button is too small to touch. Usage: python3 mail/app/shots.py [folder for the pictures] [chromium, webkit or firefox]. WebKit is what Safari is made from, Chromium what Chrome,
Edge, Opera and Samsung Internet are made from. These are the engines on a computer that pretends the size: not a real phone."""
import pathlib, sys, struct, zlib
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]; PAGES = {"": (ROOT / "mail/dist/page/index.html").as_uri(), "second colours ": (ROOT / "mail/dist/page/second.html").as_uri()}; PAGE = PAGES[""]; ENGINE = sys.argv[2] if len(sys.argv) > 2 else "chromium"; OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/mail-shots"); OUT.mkdir(parents=True, exist_ok=True)
SIZES = {"phone": (390, 844), "small-phone": (320, 640), "usual-phone": (360, 780), "phone-sideways": (844, 390), "fold": (673, 841), "tablet": (820, 1180), "tablet-sideways": (1180, 820), "computer": (1440, 900), "wide": (1920, 1080)}
if len(sys.argv) > 3: k, n = map(int, sys.argv[3].split("/")); SIZES = {x: SIZES[x] for x in list(SIZES)[k - 1::n]}         # GitHub looks at the sizes in parts side by side
CHECK = r"""() => { const bad = [], W = innerWidth, H = innerHeight, seen = (e) => { if (e.closest('details:not([open])') && !e.closest('summary')) return false; const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0' && r.right > 0 && r.left < W && r.bottom > 0 && r.top < H; }, says = (e) => `${e.className?.baseVal ?? e.className} ${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 40)}`;
 if (document.documentElement.scrollWidth > W + 1) bad.push('the page scrolls sideways'); const top = document.querySelector('.pop.up') || document.querySelector('.mail');
 for (const e of top.querySelectorAll('button, input:not([type=file]):not([type=checkbox]), select, h1, h2, p, b, small, time, .chip, .note')) { if (!seen(e) || e.closest('.off')) continue; const r = e.getBoundingClientRect(); const own = e.closest('.paper[tabindex="0"], .tabs, .tgrid, .wide'); if ((r.left < -1 || r.right > W + 1) && !(own && own.scrollWidth > own.clientWidth && own.getBoundingClientRect().right <= W)) bad.push(`over the edge: ${says(e)}`);
  if (e.matches('button, select') && !e.closest('.quick') && (r.height < 24 || r.width < 24)) bad.push(`too small: ${says(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  if (e.matches('.btn, .fab, .write, .seg button, h2, legend') && e.scrollWidth > e.clientWidth + 1 && e.clientWidth) bad.push(`cut: ${says(e)}`); }
 for (const o of top.querySelectorAll('[data-open], [aria-expanded]')) for (const q of o.querySelectorAll('svg path')) { if (!/^M6 (9l6 6 6-6|15l6-6 6 6)/.test(q.getAttribute('d') ?? '') || q.closest('[data-open], [aria-expanded]') !== o || !seen(o)) continue; const m = q.getScreenCTM(), y = (at) => q.getPointAtLength(at).matrixTransform(m).y, up = y(q.getTotalLength() / 2) < y(0), open = (o.dataset.open ?? o.getAttribute('aria-expanded')) === 'true'; if (up !== open) bad.push(`an arrow points the wrong way: ${says(o)}`); }
 const room = (e) => { let b = e; while (getComputedStyle(b).display.startsWith('inline') && b.parentElement) b = b.parentElement; const s = getComputedStyle(b); return b.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); };
 const words = [...top.querySelectorAll('*')].filter((e) => seen(e) && !e.closest('.off, .quick, .side, .toast:not(.up)') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())), lay = (e) => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()].find((x) => x.width > 0 && x.height > 0) ?? r.getBoundingClientRect(); }, holds = (r) => { const x = Math.min(Math.max(r.left + r.width / 2, 1), W - 2), y = r.top + r.height / 2; return y > 0 && y < H ? document.elementFromPoint(x, y) : null; };
 for (const e of words) for (const n of e.childNodes) if (n.nodeType === 3) for (const m of [...n.textContent.matchAll(/[^\s\-\u2010-\u2015\/@._,:;()+=&?#%\u00ad]{2,24}/g)].slice(0, 60)) { if (/[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u9fff\uac00-\ud7af]/.test(m[0])) continue; const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const parts = [...r.getClientRects()].filter((x) => x.width > 0), tops = new Set(parts.map((x) => Math.round(x.top / 4))); if (Math.max(...tops) - Math.min(...tops) > 2 && parts.reduce((a, x) => a + x.width, 0) <= Math.min(room(e), W - 48)) { bad.push(`a word broken in two: ${m[0]} in ${says(e)}`); break; } }
 const rgb = (c) => { const m = c.match(/[\d.]+/g).map(Number); return /^color\(/.test(c) ? [m[0] * 255, m[1] * 255, m[2] * 255, m[3] ?? 1] : [m[0], m[1], m[2], m[3] ?? 1]; }, lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
 for (const e of words) { const c = [e, ...function* () { for (let b = e; b && b !== document.body; b = b.parentElement) if (getComputedStyle(b).overflowX !== 'visible' || getComputedStyle(b).overflowY !== 'visible') yield b; }()].reduce((a, b, i) => { const x = i ? b.getBoundingClientRect() : lay(e); return { left: Math.max(a.left, x.left), right: Math.min(a.right, x.right), top: Math.max(a.top, x.top), bottom: Math.min(a.bottom, x.bottom) }; }, { left: 0, right: W, top: 0, bottom: H }), r = { left: c.left, top: c.top, width: c.right - c.left, height: c.bottom - c.top }; if (r.width < 4 || r.height < 6) continue; const at = holds(r); if (at && !e.contains(at) && !at.contains(e) && !at.matches('input') && getComputedStyle(e).pointerEvents !== 'none') { const over = at.closest('.win, .toast, .fab, .addfab, .answer, .ats, .bar, .gut, .thead, .top, .menu, .sheet, .side, .shade, .shut'); if (!over || over.contains(e)) bad.push(`covered: ${says(e)} by ${says(at)}`); }
  let back = [0, 0, 0, 0]; for (let b = e; b && back[3] < 1; b = b.parentElement) { const c = rgb(getComputedStyle(b).backgroundColor), a = back[3]; if (getComputedStyle(b).backgroundImage !== 'none') { back = null; break; } back = [0, 1, 2].map((i) => back[i] * 1 + c[i] * c[3] * (1 - a)).concat(a + c[3] * (1 - a)); } if (back) { const f = rgb(getComputedStyle(e).color), A = lum(f.slice(0, 3)), B = lum(back.slice(0, 3)), k = (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); if (k < 4.45) bad.push(`hard to read: ${says(e)} ${k.toFixed(1)}`); } }
 return [...new Set(bad)]; }"""
# the measured layout in words: what stands where, for the main parts of a screen
PLAN = """() => [...document.querySelectorAll('.top, .rail, .wing, .full, .agenda .ahead, .ev, .find, .logo img, .side, .write, .field, .bar, .bar h1, .row, .row .who, .row .sub, .row .snip, .row time, .row .star, .row .marks .chip, .talk, .head h1, .way, .mhead, .mhead b, .msg > time, .acts, .text, .files .file, .answer .btn, .note, .win, .win .line, .win .area, .win footer > *, .win footer .btn, .menu, .sheet, .menu button, .seg button, .fab, .toast.up, .end > *, .me, .card, .card h1, .card .btn, .lf-in, .pick2, .choice, .tickb, .signed, .seen, .lines li, .folk .face, .photo')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height && r.top < innerHeight && r.bottom > 0 && r.right > 0 && r.left < innerWidth && getComputedStyle(e).visibility !== 'hidden'; }).slice(0, 70).map((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return `${(e.className?.baseVal ?? e.className ?? '').toString().split(' ').slice(0, 2).join('.') || e.tagName.toLowerCase()} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)} ${s.fontSize} ${e.children.length ? '' : (e.textContent || '').trim().slice(0, 30)}`; }).join(' | ')"""
# every picture: a name and what to do first
STEPS = [("inbox", []), ("reading", ["row"]), ("designed", ["back", "designed"]), ("wide-email", ["back", "parcel"]), ("newsletter", ["back", "sale"]), ("details", ["d-open"]), ("security-details", ["d-safe"]), ("unsubscribe", ["d-stop"]), ("fake", ["reset", "fake"]), ("menu", ["back", "drawer"]), ("tab-offers", ["reset", "tab-offers"]), ("snooze", ["reset", "row", "more"]), ("aloud", ["reset", "row", "aloud"]), ("tidy", ["reset", "tidy"]), ("newsletters", ["y-news", "y_stop"]), ("clear-out", ["y_back", "y-clear"]), ("one-sender", ["y_sender"]), ("all-files", ["reset", "tidy", "y-files"]), ("searches", ["y_back", "y-searches"]), ("steps", ["y_back", "y-steps"]), ("one-step", ["y_step"]), ("sorting", ["reset", "tidy", "y-sorting"]), ("important-first", ["y_first"]), ("money", ["reset", "o-money"]), ("money-file", ["o-file"]), ("money-answer", ["reset", "o-money", "o-answer"]), ("waiting", ["reset", "o-waits"]), ("no-answer", ["o-late"]), ("in-a-file", ["reset", "o-found"]), ("many-list", ["reset", "write", "o-list"]), ("many-written", ["o-written"]), ("many-look", ["o-look"]), ("many-ways", ["reset", "tools", "o-ways"]), ("hidden", ["reset", "tools", "o-hidden"]), ("hidden-new", ["o-hide"]), ("stop-list", ["reset", "firm", "o-stops"]), ("stop-page", ["o-stop"]), ("settings", ["reset", "settings"]), ("setting", ["s-pick"]), ("settings-end", ["s-end"]), ("help", ["reset", "s-help"]), ("purchases", ["reset", "s-buys"]), ("outbox", ["s-out"]), ("reactions", ["reset", "n-plan"]), ("react", ["n-faces"]), ("read-question", ["reset", "n-asks"]), ("take-back", ["reset", "n-back"]), ("taken-back", ["n-went"]), ("name-behind-at", ["reset", "write", "n-at"]), ("simple-mode", ["reset", "e-on"]), ("simple-reading", ["e-read"]), ("simple-writing", ["e-write"]), ("simple-menu", ["e-menu"]), ("days-kept", ["e-off", "reset", "i-days"]), ("no-internet", ["i-off"]), ("waiting", ["i-list"]), ("trash", ["i-on", "reset", "s-trash"]), ("delete-for-good", ["s-forever"]), ("sent-link", ["reset", "m-sent"]), ("change-sent-file", ["m-mend"]), ("menu-end", ["reset", "drawer", "s-side"]), ("write", ["reset", "write"]), ("ready", ["ready"]), ("word-look", ["reset", "write", "w-look"]), ("link", ["w-link"]), ("table", ["w-table"]), ("own-time", ["w-time"]), ("tools", ["reset", "tools"]), ("labels", ["t-labels"]), ("rule", ["t-rule"]), ("away", ["t-auto"]), ("signs", ["t-signs"]), ("sign", ["t-sign"]), ("sign-more", ["t-down"]), ("mailbox", ["t-box"]), ("photo", ["t-photo"]), ("links", ["t-links"]), ("ask-files", ["t-ask"]), ("contacts", ["reset", "folk"]), ("contact", ["c-one"]), ("contact-edit", ["c-edit"]), ("contacts-doubles", ["c-doubles"]), ("contacts-groups", ["c-groups"]), ("contacts-bring", ["c-bring"]), ("printed", ["reset", "row", "print"]), ("code", ["reset", "code"]), ("new-sender", ["reset", "door"]), ("company", ["reset", "firm"]), ("people", ["f-people"]), ("many-people", ["f-many"]), ("person", ["f-back", "f-person"]), ("one-mailbox", ["f-box"]), ("domain", ["f-domain"]), ("follow", ["follow"]), ("tickets", ["reset", "desk"]), ("note", ["note"]), ("give", ["reset", "desk", "give"]), ("spam-why", ["reset", "why"]), ("group-address", ["reset", "firm", "f-team"]), ("company-signs", ["reset", "firm", "f-masters"]), ("company-sign", ["f-master"]), ("sign-given", ["reset", "firm", "f-masters", "f-give", "tools", "t-given"]), ("record", ["reset", "firm", "r:record"]), ("record-sent-on", ["r:onward"]), ("roles", ["reset", "firm", "r:roles"]), ("role-new", ["r-role"]), ("mail-flow", ["reset", "firm", "r:flows"]), ("mail-flow-new", ["r-flow"]), ("mail-stays", ["reset", "firm", "r:keeping"]), ("mail-stays-new", ["r-keep"]), ("reports", ["reset", "firm", "r:report"]), ("take-back", ["reset", "firm", "r:pull", "r-pull"]), ("handing-over", ["reset", "firm", "f-people", "f-person", "r-leaves"]), ("handed", ["reset", "sales"]), ("still-open", ["r-open"]), ("helpers", ["reset", "tools", "r-help"]), ("team", ["reset", "sales", "row"]), ("file-table", ["reset", "f-sheet"]), ("file-words", ["f-doc"]), ("every", ["reset", "every"]), ("weak", ["reset", "weak"]), ("below", ["below"]), ("quiet", ["quiet"]), ("empty", ["reset", "none"]), ("picked", ["reset", "pick"]), ("side-calendar", ["reset", "k-cal"]), ("calendar-week", ["k-full", "k:view:week"]), ("calendar-day", ["k:view:day"]), ("calendar-month", ["k:view:month"]), ("calendar-list", ["k:view:list"]), ("event", ["k-event"]), ("event-change", ["k-edit"]), ("event-which", ["k-save"]), ("event-tell", ["k-next"]), ("event-new", ["reset", "k-cal", "k-new"]), ("calendars", ["reset", "k-cal", "k-full", "k-cals"]), ("calendar-share", ["k-one"]), ("tasks", ["reset", "k-tasks"]), ("task", ["k-task"]), ("notes", ["reset", "k-jots"]), ("note-open", ["k-jot"]), ("invitation", ["reset", "k-invite"]), ("sign-in", ["gate"]), ("sign-in-password", ["g-name"]), ("sign-in-wrong", ["g-wrong"]), ("sign-in-code", ["g-pass"]), ("lost", ["gate", "g-lost"]), ("first", ["g-first"]), ("second-step", ["g-make"]), ("app", ["g-app"]), ("codes", ["g-codes"]), ("security", ["g-in", "security"]), ("your-data", ["data"]), ("your-copy", ["data-go"]), ("sure", ["data-back", "sure"]), ("files", ["v-files"]), ("files-locked", ["v-locked"]), ("files-door", ["v-door"])]
def png(w, h):
    """A small picture made here: one half dark, one half light."""
    part = lambda k, d: struct.pack(">I", len(d)) + k + d + struct.pack(">I", zlib.crc32(k + d)); rows = b"".join(b"\0" + bytes([40, 90, 140]) * (w // 2) + bytes([230, 200, 120]) * (w - w // 2) for _ in range(h))
    return b"\x89PNG\r\n\x1a\n" + part(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + part(b"IDAT", zlib.compress(rows)) + part(b"IEND", b"")
BIG = False       # in large letters, on the narrowest phones
def do(p, x, size):
    act = lambda js: p.evaluate(js); app = "document.querySelector('.mail')"
    if x == "row": p.locator(".list .row .see").first.click()
    elif x in ("k-cal", "k-tasks", "k-jots"): act("(document.querySelector('.side .wgo[data-v=" + x[2:] + "]') ?? document.querySelector('.rail [data-v=" + x[2:] + "]')).click()"); p.locator({"k-cal": ".agenda .ev", "k-tasks": ".chores li", "k-jots": ".jot"}[x]).first.wait_for()
    elif x == "k-full": act("document.querySelector('.wing [data-act=full]')?.click()"); p.locator(".full .ev, .full .dotsm i").first.wait_for()
    elif x.startswith("k:view:"): act("document.querySelector('.full [data-act=view][data-v=" + x[7:] + "]').click()"); p.wait_for_timeout(500)
    elif x == "k-event": p.locator(".full .ev", has_text="Morning round").first.click(); p.locator(".folks li").first.wait_for()
    elif x == "k-edit": p.locator(".tools2 [data-act=edit]").click(); p.locator("#ev_title").wait_for()
    elif x == "k-save": p.locator(".tools2 [data-act=save]").click(); p.locator(".tools2 [data-act=scope]").first.wait_for()
    elif x == "k-next": p.locator(".tools2 [data-act=next]").click(); p.locator("#ev_note").wait_for()
    elif x == "k-new": p.locator(".agenda [data-act=new]").first.click(); p.locator("#ev_title").wait_for()
    elif x == "k-cals": p.locator(".agenda [data-act=manage]").first.click(); p.locator(".tools2 .lines li").first.wait_for()
    elif x == "k-one": p.locator(".tools2 [data-act=one]").first.click(); p.locator("#cs_name").wait_for()
    elif x == "k-task": p.locator(".chores .goto", has_text="summer party").first.click(); p.locator("#tk_title").wait_for()
    elif x == "k-jot": p.locator(".jot").first.click(); p.locator("#jt_text").wait_for()
    elif x == "k-invite": p.locator(".row", has_text="Prices for the spring order").first.locator(".see").click(); p.locator(".invite").wait_for()
    elif x == "back": p.locator(".read [data-act=close]").click()
    elif x.startswith("tab-"): act("document.querySelector('[data-act=tab][data-v=" + x[4:] + "]').click()")
    elif x == "designed": do(p, "tab-updates", size); p.locator(".row", has_text="check in is open").locator(".see").click(); p.locator("[data-act=pics]").click()
    elif x == "parcel": do(p, "tab-updates", size); p.locator(".row", has_text="parcel arrives tomorrow").locator(".see").click(); assert p.evaluate("[...document.querySelectorAll('.read .paper')].every((e) => e.scrollWidth <= e.clientWidth + 1 || (e.firstElementChild.style.zoom === '0.5' && e.tabIndex === 0))"), "an email wider than its paper"
    elif x == "sale": do(p, "tab-offers", size); p.locator(".row", has_text="Winter sale").locator(".see").click(); p.locator("[data-act=unlist]").wait_for()
    elif x == "d-open": act("[...document.querySelectorAll('.read .to[data-act=details]')].at(-1).click()"); p.locator(".det").wait_for()
    elif x == "d-safe": p.locator("[data-act=safe]").click(); p.locator(".proofs").first.wait_for()
    elif x == "d-stop": p.locator("[data-act=unlist]").click(); p.locator("[data-act=unlist_go]").wait_for()
    elif x == "fake": do(p, "tab-main", size); p.locator(".row", has_text="confirm your account").locator(".see").click()
    elif x == "drawer": p.locator("[data-act=drawer]").first.click()
    elif x == "more": p.locator(".read [data-act=more]").click()
    elif x == "settings": act("document.querySelector('.top [data-act=settings]').click()")
    elif x == "s-pick": act("document.querySelector('.prefs [data-act=choose][data-v=text]').click()"); p.locator(".pickone [aria-checked=true]").wait_for()
    elif x == "s-end": act("document.querySelector('.pop [data-act=shut]').click()"); act("(() => { const a = document.querySelector('.prefs .in'); a.scrollTop = a.scrollHeight; })()")
    elif x == "s-help": act("document.querySelector('.top [data-act=settings]').click()"); act("document.querySelector('.prefs [data-act=helpme]').click()"); act("document.querySelector('.helpq').setAttribute('open', '')"); p.locator(".helpq").first.wait_for()
    elif x == "n-plan": p.locator(".row", has_text="Friday's plan").locator(".see").click(); act("while (document.querySelector('.read .msg.shut .mhead')) document.querySelector('.read .msg.shut .mhead').click()"); p.locator(".nod").first.wait_for()
    elif x == "n-faces": act("[...document.querySelectorAll('.read [data-act=nods]')].at(-1).click()"); p.locator(".faces #nd_own").wait_for()
    elif x == "n-asks": p.locator(".row", has_text="Visit in April").first.locator(".see").click(); p.locator(".sawit").wait_for()
    elif x == "n-back": act("document.querySelector('.side [data-act=rest][aria-expanded=false]')?.click()"); act("document.querySelector('.side [data-act=go][data-v=sent]').click()"); p.locator(".row", has_text="Keys for the new office").locator(".see").click(); p.locator(".read [data-act=more]").click(); p.locator(".pop [data-act=recall]").click(); p.locator("[data-act=recall_go]").wait_for()
    elif x == "n-went": p.locator("[data-act=recall_go]").click(); p.locator(".whos .back").wait_for()
    elif x == "n-at": p.locator(".win .area").click(); p.keyboard.press("End"); p.keyboard.type(" Best, @ko"); p.locator(".ats [aria-selected=true]").wait_for(); assert p.evaluate("(() => { const a = document.querySelector('.ats').getBoundingClientRect(), w = document.querySelector('.win').getBoundingClientRect(); return a.left >= w.left && a.right <= w.right + 1 && a.bottom <= w.bottom + 1; })()"), "the names stand outside the email"
    elif x == "e-on": act("document.querySelector('.top [data-act=settings]').click()"); p.locator(".prefs [data-act=fewer]").click(); p.locator(".mail.simple .row").first.wait_for(); act("document.querySelector('.toast [data-act=untoast]').click()")
    elif x == "e-read": p.locator(".row .see").first.click(); p.locator(".answer.few").wait_for()
    elif x == "e-write": p.locator(".read [data-act=reply]").click(); p.locator(".win .word").wait_for()
    elif x == "e-menu": p.locator(".win [data-act=shutwin]").click(); p.locator(".read [data-act=close]").click(); act("document.querySelector('.mail:not([data-size=computer]) .top [data-act=drawer]')?.click()"); p.locator(".side [data-act=fewer]").wait_for()
    elif x == "e-off": p.locator(".side [data-act=fewer]").click(); act("document.querySelector('.toast [data-act=untoast]').click()")
    elif x == "m-sent": act("document.querySelector('.side [data-act=rest][aria-expanded=false]')?.click()"); act("document.querySelector('.side [data-act=go][data-v=sent]').click()"); act("[...document.querySelectorAll('.row')].find((r) => r.textContent.includes('Thank you for yesterday')).querySelector('.see').click()"); p.locator("[data-act=mend]").wait_for()
    elif x == "m-mend": p.locator("[data-act=mend]").click(); p.locator(".pop [data-act=mend_back]").wait_for()
    elif x == "i-days": act("document.querySelector('.top [data-act=settings]').click()"); act("document.querySelector('.prefs [data-act=keptpick]').click()"); p.locator("[data-act=keptset][data-v='90']").wait_for()
    elif x == "i-off": p.locator("[data-act=keptset][data-v='30']").click(); p.locator("[data-act=keptfiles]").wait_for(); act("document.querySelector('.pop [data-act=shut]').click()"); act("Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true }); dispatchEvent(new Event('offline'))"); p.locator(".stay .btn").wait_for()
    elif x == "i-list": p.locator("[data-act=keptlist]").click(); p.locator(".whos [data-act=keptback]").wait_for()
    elif x == "i-on": p.locator(".pop .btn.main").click(); act("Object.defineProperty(navigator, 'onLine', { get: () => true, configurable: true }); dispatchEvent(new Event('online'))"); assert not p.evaluate("!!document.querySelector('.stay')"), "the note about no internet stays"
    elif x == "s-trash": act("document.querySelector('.side [data-act=rest][aria-expanded=false]')?.click()"); act("document.querySelector('.side [data-act=go][data-v=trash]').click()"); p.locator(".binsay").wait_for(); p.locator(".row .see").first.click()
    elif x == "s-forever": p.locator(".read .bar [data-v=delete]").click(); p.locator("[data-act=forever]").wait_for()
    elif x in ("s-buys", "s-out"): act("document.querySelector('.side [data-act=rest][aria-expanded=false]')?.click()"); act("document.querySelector('.side [data-act=go][data-v=" + x[2:] + "]').click()"); p.locator({"s-buys": ".row", "s-out": ".empty"}[x]).first.wait_for()
    elif x == "s-side": act("(() => { const a = document.querySelector('.side .scroll'); a.scrollTop = a.scrollHeight; })()")
    elif x == "write": act("document.querySelector('.fab').click()"); p.locator(".win [data-add=to]").fill("nad"); p.locator(".win [data-act=who]").first.click(); p.locator(".win [data-field=subject]").fill("The price for the labels"); p.locator(".win .area").click(); p.keyboard.type("Hello Nadia, 38 mm is no problem. I will send the new price today.")
    elif x == "sales": act("document.querySelector('.side [data-act=box][data-v=sales]').click()")
    elif x == "weak": do(p, "tab-updates", size); act("document.querySelector('.top [data-act=settings]').click()"); act("for (const [k, v] of [['data', 'on'], ['text', 'huge']]) { document.querySelector(`[data-act=choose][data-v=${k}]`).click(); document.querySelector(`[data-act=set][data-v='${k}:${v}']`).click(); } document.querySelector('.pop [data-act=shut]').click(); [...document.querySelectorAll('.row')].find((r) => r.textContent.includes('Your trip on Friday')).querySelector('.see').click()"); p.locator("[data-act=weigh]").click(); p.locator(".read [data-act=pics]").wait_for()
    elif x == "below": act("document.querySelector('.top [data-act=settings]').click(); document.querySelector('[data-act=choose][data-v=pane]')?.click(); document.querySelector(\"[data-act=set][data-v='pane:below']\")?.click(); document.querySelector('.pop [data-act=shut]').click()")
    elif x == "quiet": act("document.querySelector('.top [data-act=settings]').click(); document.querySelector(\"[data-act=set][data-v='quiet:1']\").click(); for (const [k, d] of [['quiet_from', 22], ['quiet_to', 1]]) { const s = document.querySelector(`select[data-hour=${k}]`); s.value = String((new Date().getHours() + d) % 24); s.dispatchEvent(new Event('change', { bubbles: true })); }"); act("document.querySelector('.pop [data-act=shut]').click(); document.querySelector('.side [data-act=go]').click(); document.querySelector('[data-act=tab][data-v=main]')?.click()"); p.locator(".hush").wait_for()
    elif x in ("f-sheet", "f-doc"): act("(() => { const k = '" + x[2:] + "', r = [...document.querySelectorAll('.row')].find((r) => r.textContent.includes(k === 'sheet' ? '.xlsx' : '.pdf')); if (document.querySelector('.peek')) document.querySelector('.peek [data-act=shut]').click(); if (k === 'doc') { document.querySelector('.read [data-act=close]')?.click(); [...document.querySelectorAll('.row')].find((r) => r.textContent.includes('Cards, both sides.pdf')).querySelector('.see').click(); } else if (document.querySelector('.peek')) document.querySelector('.peek [data-act=shut]').click(); else r.querySelector('.see').click(); [...document.querySelectorAll('.read .msg.shut .mhead')].forEach((b) => b.click()); })()"); act("document.querySelector('.read .file." + x[2:] + "').click()"); p.locator(".peek .in p, .peek table").first.wait_for()
    elif x == "desk": act("document.querySelector('.side [data-act=box][data-v=sales]').click()"); p.locator(".row", has_text="deliver on Saturdays").locator(".see").click(); p.locator(".head .chip.no").wait_for()
    elif x == "why": act("document.querySelector('.side [data-act=rest]')?.click()"); act("document.querySelector('.side [data-act=go][data-v=spam]').click()"); p.locator(".row", has_text="won a phone").locator(".see").click(); p.locator(".signs li").first.wait_for()
    elif x == "every": act("document.querySelector(\".side [data-act=box][data-v='*']\").click()"); p.locator(".chip.inbox").first.wait_for()
    elif x == "w-look": p.locator(".win [data-act=wordlook]").click(); p.locator(".looks2").wait_for()
    elif x == "w-link": p.locator("[data-act=link_new]").click(); p.locator("#ln_to").fill("shop.example"); p.locator("#ln_text").fill("Our shop")
    elif x == "w-table": p.locator("[data-act=link_go]").click(); p.locator(".win .area a").wait_for(); p.locator(".win [data-act=wordlook]").click(); p.locator("[data-act=table_new]").click(); p.locator("[data-act=table_go]").click(); p.locator(".win .area td").first.wait_for()
    elif x == "w-time": p.locator(".win [data-act=sendmore]").click(); p.locator(".owntime [data-act=own_time]").wait_for()
    elif x == "ready": p.locator(".win [data-act=ready]").click(); p.wait_for_selector(".pop [data-act=readyone]")
    elif x == "tools": act("document.querySelector('.top [data-act=settings]').click()"); p.locator(".toolsgo").click(); p.wait_for_selector(".tools2")
    elif x == "t-labels": p.locator("[data-act=to][data-v=labels]").click(); p.locator(".tools2 .lines .dot2").first.wait_for()
    elif x == "t-rule": p.locator("[data-act=to][data-v=home]").click(); p.locator("[data-act=to][data-v=rules]").click(); p.locator("[data-act=rule_new]").click(); p.locator("[data-act=when_add]").click(); p.locator("#w_0").fill("nadia"); p.locator("[data-act=does][data-v=label]").click()
    elif x == "t-auto": p.locator("[data-act=to][data-v=rules]").first.click(); p.locator("[data-act=to][data-v=home]").click(); p.locator("[data-act=to][data-v=auto]").click(); p.locator("[data-act=auto_on][data-v='1']").click()
    elif x == "t-given": p.locator("[data-act=to][data-v=signs]").click(); p.locator(".tools2 #x_phone").wait_for()
    elif x == "t-signs": p.locator("header [data-act=to][data-v=home]").click(); p.locator("[data-act=to][data-v=signs]").click(); p.locator(".tools2 .signs .paper").first.wait_for()
    elif x == "t-sign": p.locator("[data-act=sign_new][data-v=button]").click(); p.locator(".seen table").wait_for()
    elif x == "t-box": p.locator("header [data-act=to][data-v=signs]").click(); p.locator("header [data-act=to][data-v=home]").click(); p.locator("[data-act=to][data-v=mailbox]").click(); p.locator("[data-act=mail_door]").wait_for()
    elif x == "t-photo": p.locator("[data-pick=photo]").set_input_files({"name": "me.png", "mimeType": "image/png", "buffer": png(120, 80)}); p.locator(".crop .frame").wait_for()
    elif x == "t-links": p.locator("[data-act=crop_off]").click(); p.locator("header [data-act=to][data-v=home]").click(); p.locator("[data-act=to][data-v=files]").click(); p.locator("[data-act=ask_new]").wait_for()
    elif x == "t-ask": p.locator("[data-act=ask_new]").click()
    elif x == "door": act("document.querySelector('.side [data-v=door]').click()"); p.locator(".list .row .see").first.click(); p.locator(".first").wait_for()
    elif x == "folk": act("document.querySelector('.side [data-act=contacts]').click()"); p.locator(".folk li").first.wait_for()
    elif x == "c-one": p.locator(".tools2 [data-act=person][data-v='1']").click()
    elif x == "c-edit": p.locator(".tools2 [data-act=edit]").click(); p.locator(".tools2 [data-act=add][data-v=emails]").click()
    elif x == "c-doubles": p.locator("header [data-act=to]").click(); p.locator("header [data-act=to]").click(); p.locator("[data-act=to][data-v=doubles]").click()
    elif x in ("c-groups", "c-bring"): p.locator("header [data-act=to]").click(); p.locator(f"[data-act=to][data-v={x[2:]}]").click()
    elif x == "print":
        act("window.print = () => 0"); p.locator(".read [data-act=more]").click(); p.locator("[data-act=print]").click(); p.emulate_media(media="print"); got = p.evaluate("[document.querySelector('.printout').offsetHeight > 100, document.querySelector('.mail').offsetHeight, document.querySelector('.printout').scrollWidth <= innerWidth + 1]"); p.screenshot(path=str(OUT / f"{size}-paper.png")); p.emulate_media(media="screen"); act("dispatchEvent(new Event('afterprint'))"); assert got == [True, 0, True], f"on paper: {got}"; assert p.locator(".printout").count() == 0
    elif x == "tidy": act("document.querySelector('.side [data-act=tidy][data-v=home]').click()"); p.locator(".tools2 [data-act=to][data-v=news]").wait_for()
    elif x.startswith("y-"): p.locator(f".tools2 [data-act=to][data-v={x[2:]}]").click(); p.locator({"news": "[data-act=stop]", "clear": "[data-act=sender]", "files": ".tools2 .files li", "steps": "[data-act=step_new]", "sorting": "[data-act=how]", "searches": "[data-act=search_new]"}[x[2:]]).first.wait_for()
    elif x == "y_back": p.locator(".tools2 header [data-act=to]").click()
    elif x == "y_stop": p.locator("[data-act=stop]").first.click(); p.locator(".tools2 .ok").first.wait_for()
    elif x == "y_sender": p.locator("[data-act=sender]").first.click(); p.locator("[data-act=clean]").first.wait_for()
    elif x == "y_step": p.locator("[data-act=step_new]").click(); p.locator("[data-act=does][data-v=label]").click(); p.locator("[data-act=end][data-v=snooze]").click()
    elif x == "y_first": p.locator("[data-act=how][data-v=first]").click(); p.locator("[data-act=how][data-v=first][aria-pressed=true]").wait_for(); p.locator(".tools2 header button[data-act=shut]").click(); p.locator(".rows .part").first.wait_for()
    elif x == "note": p.locator(".beside [data-act=note]").click(); p.locator("[data-act=note_who][data-v=team]").click(); p.locator("#nb_text").fill("Please offer it for free above $200.")
    elif x == "give": p.locator(".given [data-act=give]").click(); p.locator("[data-act=giveto]").first.wait_for()
    elif x == "o-money": p.locator(".row", has_text="our new account").locator(".see").click(); p.locator(".note.money").wait_for()
    elif x == "o-file": p.locator(".read .file").first.click(); p.locator("[data-act=file_anyway]").wait_for()
    elif x == "o-answer": p.locator(".answer [data-act=reply]").click(); p.locator(".win .area").click(); p.keyboard.type("Thank you, I will pay today."); p.locator(".win footer [data-act=send]").click(); p.locator(".win .ask").wait_for()
    elif x == "o-waits": act("document.querySelector('.side [data-act=rest]')?.click()"); act("document.querySelector('.side [data-act=go][data-v=waits]').click()"); p.locator(".row .see").first.wait_for()
    elif x == "o-late": p.locator(".row", has_text="Thank you for yesterday").locator(".see").click(); p.locator("[data-act=nudge_off]").wait_for()
    elif x == "o-found": act("(() => { const f = document.querySelector('#find'); f.value = 'elevator'; f.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('.find').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); })()"); p.locator(".row").first.wait_for()
    elif x == "o-list": p.locator(".win [data-act=sendmore]").click(); p.locator(".menu [data-act=crowd]").click(); p.locator("#ma_typed").wait_for()
    elif x == "o-written": p.locator("[data-pick=crowd]").set_input_files({"name": "Customers.csv", "mimeType": "text/csv", "buffer": b"Name,Email,Shop\nNadia Rahman,nadia@harbourfoods.example,Riverside\n"}); p.locator(".win .crowd").wait_for(); p.locator(".win [data-act=hole]").first.click()
    elif x == "o-look": p.locator(".win footer [data-act=send]").click(); p.locator(".tools2 [data-act=start]").wait_for()
    elif x == "o-ways": p.locator("[data-act=mass]").click(); p.locator(".crowds progress").first.wait_for()
    elif x == "o-hidden": p.locator("[data-act=to][data-v=hidden]").click(); p.locator(".veils").wait_for()
    elif x == "o-hide": p.locator("[data-act=hidden_new]").click(); p.locator("#h_label").fill("The book club"); p.locator("[data-act=hidden_go]").click(); p.locator(".made").wait_for()
    elif x == "o-stops": p.locator("[data-act=to][data-v=stops]").click(); p.locator("#e_at").wait_for()
    elif x == "o-stop": p.goto("about:blank"); p.goto(PAGE + "#stop=x"); p.locator("[data-act=stop]").wait_for()
    elif x == "aloud": p.locator(".read [data-act=more]").click(); p.locator("[data-act=aloud]").click(); p.locator(".aloud .say").first.wait_for()
    elif x == "code": p.locator(".row", has_text="Your sign-in code").locator(".see").click(); p.locator(".codebig").wait_for()
    elif x == "f-masters": p.locator("[data-act=to][data-v=masters]").click(); p.locator(".starts").wait_for()
    elif x == "f-master": p.locator("[data-act=master]").first.click(); p.locator("[data-act=look][data-v=dark]").click(); p.locator(".paper.turned img").wait_for()
    elif x == "f-give": p.locator("select[data-pick='everyone:']").select_option(index=1, force=True); p.wait_for_timeout(900); p.locator(".tools2 button[data-act=shut]").click()
    elif x == "firm": p.locator(".top [data-act=boxes]").click(); p.locator("[data-act=firm]").click(); p.locator("[data-act=to][data-v=people]").wait_for()
    elif x == "follow": p.locator("header [data-act=to]").click(); p.locator("header [data-act=to]").click(); p.locator("[data-act=to][data-v=follow]").click(); p.locator("#w_ours").fill("sales@group.example"); p.locator("#w_other").fill("nadia@harbourfoods.example"); p.locator("[data-act=follow_go]").click(); p.locator(".ways li").first.wait_for()
    elif x.startswith("r:"): p.locator(f"[data-act=to][data-v={x[2:]}]").first.click(); p.locator({"record": ".deeds", "onward": "#o_url", "roles": "[data-act=role_new]", "flows": "[data-act=flow]", "keeping": "[data-act=keep_one]", "report": ".bars", "pull": "#u_from"}[x[2:]]).first.wait_for()
    elif x == "r-role": p.locator("[data-act=role_new]").click(); p.locator("#r_name").fill("Front desk"); p.locator("[data-act=area]").first.click()
    elif x == "r-flow": p.locator("[data-act=flow_new][data-v=out]").click(); p.locator("[data-act=cond_add]").click(); p.locator("[data-act=flow_do][data-v=copy]").click()
    elif x == "r-keep": p.locator("[data-act=keep_new]").click(); p.locator("#k_days").wait_for()
    elif x == "r-pull": p.locator("#u_from").fill("parcel@bad.example"); p.locator("[data-act=pull_look]").click(); p.locator("[data-act=pull_go]").wait_for()
    elif x == "r-leaves": p.locator("[data-act=devices]").click(); p.locator("[data-act=device_out]").first.wait_for(); p.locator("[data-act=leaving]").click()
    elif x == "r-open": p.locator("[data-act=handed]").click(); p.locator(".tools2 [data-act=hand_seen]").wait_for()
    elif x == "r-help": p.locator("[data-act=to][data-v=help]").click(); p.locator("#g_until").fill("2031-01-01"); p.locator("[data-act=help_go]").wait_for()
    elif x == "f-people": p.locator("[data-act=to][data-v=people]").click()
    elif x == "f-team": p.locator("[data-act=to][data-v=teams]").click(); p.locator(".tools2 [data-act=team]").first.click(); p.locator("[data-act=fill]").first.click()
    elif x == "f-many": p.locator("[data-act=many]").click(); p.locator("[data-pick=people_file]").set_input_files({"name": "people.csv", "mimeType": "text/csv", "buffer": b"Name\nEfua"}); p.locator(".news li").first.wait_for()
    elif x == "f-back": p.locator("header [data-act=to]").click()
    elif x == "f-person": p.locator("[data-act=person][data-v=kofi]").click()
    elif x == "f-box": p.locator("header [data-act=to]").click(); p.locator("header [data-act=to]").click(); p.locator("[data-act=to][data-v=boxes]").click(); p.locator(".tools2 [data-act=box][data-v=sales]").click()
    elif x == "f-domain": p.locator("header [data-act=to]").click(); p.locator("header [data-act=to]").click(); p.locator("[data-act=to][data-v=domains]").click(); p.locator("[data-act=domain]").nth(1).click(); p.locator(".rec").first.wait_for()
    elif x == "t-down": act("(() => { const a = document.querySelector('.tools2 .in'); a.scrollTop = a.scrollHeight; })()")
    elif x == "none": p.locator("#find").fill("zzzz"); p.keyboard.press("Enter")
    elif x == "pick": act("document.querySelectorAll('.row [data-act=pick]')[0].click()"); act("[...document.querySelectorAll('.row')][2].querySelector('[data-act=pick]').click()")
    elif x == "gate": p.goto("about:blank"); p.goto(PAGE + "#gate"); p.wait_for_selector(".card")
    elif x == "g-name": p.locator("#name").fill("ama@group.example"); p.locator("[data-act=next]").click()
    elif x == "g-wrong": p.locator("#pass").fill("short"); p.locator("[data-act=enter]").click(); p.wait_for_selector(".ebx")
    elif x == "g-pass": p.locator("#pass").fill("four plain words here"); p.locator("[data-act=enter]").click(); p.wait_for_selector("#code")
    elif x == "g-lost": p.locator("[data-act=lost]").click()
    elif x == "g-first": p.goto("about:blank"); p.goto(PAGE + "#first=00." + "0" * 48); p.locator("#pw").fill("four plain words here"); p.locator("#pw2").fill("four plain words here")
    elif x == "g-make": p.locator("[data-act=make]").click(); p.wait_for_selector("[data-act=add_app]")
    elif x == "g-app": p.locator("[data-act=add_app]").click(); p.wait_for_selector(".qr")
    elif x == "g-codes": p.locator("#code").fill("246810"); p.locator("[data-act=app_done]").click(); p.wait_for_selector(".codes")
    elif x == "g-in": p.locator("[data-act=go_in]").click(); p.wait_for_selector(".row")
    elif x == "security": p.locator(".top [data-act=boxes]").click(); p.locator("[data-act=security]").click(); p.wait_for_selector(".lines")
    elif x == "data": p.locator(".security [data-act=data]").click()
    elif x == "data-go": p.locator("[data-act=data_go]").click(); p.locator("#pass").fill("four plain words here"); p.locator("[data-act=prove]").click(); p.locator("[data-act=data_demo]").first.wait_for()
    elif x == "data-back": p.locator(".security [data-act=cancel]").click(); p.locator(".security [data-act=codes]").wait_for()
    elif x == "sure": p.locator(".security [data-act=codes]").click(); p.wait_for_selector("[data-act=prove]")
    elif x.startswith("v-"): p.goto("about:blank"); p.goto(PAGE + "#file=" + x[2:]); p.wait_for_selector("[data-step]:not([data-step=visit-opening])")
    elif x == "reset":
        p.goto(PAGE); p.wait_for_selector(".row")
        if BIG: act("document.querySelector('.top [data-act=settings]').click()"); act("document.querySelector('[data-act=choose][data-v=text]').click()"); act("document.querySelector(\"[data-act=set][data-v='text:huge']\").click()"); act("document.querySelector('.pop [data-act=shut]').click()")
    else: raise ValueError(f"no such step: {x}")
bad = []
with sync_playwright() as pw:
    b = getattr(pw, ENGINE).launch()
    for which, PAGE in PAGES.items():
        for size, (w, h) in SIZES.items():
            if which and size not in ("phone", "tablet", "computer"): continue
            for theme in ("light", "dark"):
                c = b.new_context(viewport={"width": w, "height": h}, locale="es-ES" if w <= 360 else "en-GB", color_scheme=theme, reduced_motion="reduce", has_touch=w < 1200); p = c.new_page(); p.set_default_timeout(4000); at = f"{ENGINE} {which}{size} {theme}"; p.on("pageerror", lambda e: bad.append(f"{at}: {e}")); p.goto(PAGE); p.wait_for_selector(".row")
                for name, steps in STEPS:
                    try:
                        for s in steps: do(p, s, size)
                        p.wait_for_timeout(60); bad += [f"{at} {name}: {x}" for x in p.evaluate(CHECK)]
                    except Exception as e: bad.append(f"{at} {name}: {str(e).splitlines()[0]}"); p.goto(PAGE)
                    if not which and ENGINE == "chromium" and (size, theme) in (("phone", "light"), ("phone-sideways", "light"), ("computer", "light")): print(f"PLAN {size} {name}: {p.evaluate(PLAN)}")
                    p.screenshot(path=str(OUT / f"{which.replace(' ', '-')}{size}-{theme}-{name}.png"))
                if not which and w <= 360 and theme == "light":                # every screen once more in the largest letters: a name beside buttons must never break
                    BIG = True
                    for name, steps in STEPS[next(i for i, (_n, l) in enumerate(STEPS) if l[:1] == ["reset"]):]:
                        try:
                            for s in steps: do(p, s, size)
                            p.wait_for_timeout(60); bad += [f"{at} large {name}: {x}" for x in p.evaluate(CHECK)]
                        except Exception as e: bad.append(f"{at} large {name}: {str(e).splitlines()[0]}"); do(p, "reset", size)
                        p.screenshot(path=str(OUT / f"{size}-{theme}-large-{name}.png"))
                    BIG = False
                # turned while writing: what was typed stays
                if not which and theme == "light" and size in ("phone", "tablet"):
                    do(p, "reset", size); do(p, "write", size); p.set_viewport_size({"width": h, "height": w}); p.wait_for_timeout(120); t = p.locator(".win .area").inner_text()
                    if "38 mm is no problem" not in t: bad.append(f"{at}: turning lost what was typed")
                    bad += [f"{at} turned: {x}" for x in p.evaluate(CHECK)]
                c.close()
    b.close()
(OUT / "found.txt").write_text("\n".join(bad)); print("\n".join(bad) or "screens: ok"); sys.exit(1 if bad else 0)
