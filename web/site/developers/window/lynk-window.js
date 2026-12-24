/* LynkOmni in its own window, over your page. Your customer stays on your website while they pay, chat, track or check.
 *
 *   <a href="https://pay.lynkomni.com/link#..." data-lynk>Pay</a>
 *   <script src="https://lynkomni.com/developers/window/lynk-window.js" integrity="..." crossorigin="anonymous" defer></script>
 *
 * Every link still works without this file: it then opens the page in the usual way. The file sets no cookie, keeps nothing, sends
 * nothing and changes nothing on your page. When the window closes, the link gets the event "lynk:closed". That event only says the
 * window is closed, never that anything was paid: ask the API, or wait for the signed notice, before you hand anything over. */
(() => {
  "use strict";
  const HOSTS = ["lynkomni.com", "shop.lynkomni.com", "pay.lynkomni.com", "vote.lynkomni.com"], WIDTH = 460, HEIGHT = 760, EVERY_MS = 400;
  let open = null;
  const ours = (a) => { try { const u = new URL(a.href, location.href); return u.protocol === "https:" && HOSTS.includes(u.host) && !u.username && !u.password; } catch { return false; } };
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;             // a new tab stays the person's own choice
    const a = e.target instanceof Element ? e.target.closest("a[data-lynk]") : null; if (!a) return;
    if (!ours(a)) { console.warn("data-lynk is only for LynkOmni's own addresses:", a.href); return; }                  // the link itself still works
    if (open && !open.win.closed && open.a !== a) open.win.close();
    const w = Math.min(WIDTH, screen.availWidth), h = Math.min(HEIGHT, screen.availHeight), left = Math.max(0, Math.round((window.screenX || 0) + (window.outerWidth - w) / 2)), top = Math.max(0, Math.round((window.screenY || 0) + (window.outerHeight - h) / 2));
    const win = window.open(a.href, "lynkomni", `popup=yes,width=${w},height=${h},left=${left},top=${top}`);
    if (!win) return;                                                                                                   // the browser said no: the link opens in the usual way
    e.preventDefault(); win.focus(); if (open) clearInterval(open.timer);
    const mine = { a, win, timer: setInterval(() => { if (!win.closed) return; clearInterval(mine.timer); if (open === mine) open = null; if (a.isConnected) { a.focus({ preventScroll: true }); a.dispatchEvent(new CustomEvent("lynk:closed", { bubbles: true, detail: { href: a.href } })); } }, EVERY_MS) };
    open = mine;
  });
})();
