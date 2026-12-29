/* A LynkAcademy course inside another learning system (SCORM 1.2): it shows the pages, marks the questions by LynkAcademy's own rule on exact points, and tells
   that system how it went. `python3 tools/academy_register.py` puts it into ts/src/academyrun.generated.ts after a change. */
(function () {
  "use strict";
  var C = window.COURSE, W = C.words, api = null, at = 0, w = window, given = {}, done = false;
  for (var i = 0; i < 9 && !api; i++) { try { if (w.API) api = w.API; } catch (e) { break; } if (w.parent === w) break; w = w.parent; }
  if (!api) { try { if (window.opener && window.opener.API) api = window.opener.API; } catch (e) { api = null; } }
  function tell(k, v) { if (api) api.LMSSetValue(k, String(v)); }
  function keep() { if (api) api.LMSCommit(""); }
  if (api) { api.LMSInitialize(""); var was = api.LMSGetValue("cmi.core.lesson_status"); done = was === "passed" || was === "completed"; if (!done) tell("cmi.core.lesson_status", "incomplete"); at = Math.min(C.pages.length - 1, parseInt(api.LMSGetValue("cmi.core.lesson_location"), 10) || 0); }
  function el(tag, text) { var e = document.createElement(tag); if (text !== undefined) { e.textContent = text; e.dir = "auto"; } return e; }
  function tidy(s) { return String(s).normalize("NFKC").toLowerCase().replace(/[\s\u00a0]+/g, " ").replace(/^[\s.,;:!?'"\u201c\u201d\u2018\u2019()]+|[\s.,;:!?'"\u201c\u201d\u2018\u2019()]+$/g, "").trim(); }
  function whole(s) { var m = /^([+-]?)(\d*)(?:[.,](\d*))?$/.exec(String(s).normalize("NFKC").replace(/[\s\u00a0\u202f]/g, "").replace(/\u2212/g, "-")); if (!m || (!m[2] && !m[3])) return null; var f = m[3] || "", n = BigInt((m[2] || "0") + f); return [m[1] === "-" ? -n : n, BigInt(10) ** BigInt(f.length)]; }
  function share(q, a) {
    if (q.kind === "one" || q.kind === "yes_no") return [a.length === 1 && a[0] === q.right[0] ? 1 : 0, 1];
    if (q.kind === "many") { var n = 0; a.forEach(function (x) { n += q.right.indexOf(x) >= 0 ? 1 : -1; }); return [Math.max(0, n), Math.max(1, q.right.length)]; }
    if (q.kind === "short") return [q.words.some(function (x) { return tidy(x) === tidy(a) && tidy(a) !== ""; }) ? 1 : 0, 1];
    var g = whole(a), is = whole(q.number.is), wi = whole(q.number.within); if (!g || !is || !wi) return [0, 1];
    var d = g[0] * is[1] - is[0] * g[1]; if (d < 0) d = -d; return [d * wi[1] <= wi[0] * g[1] * is[1] ? 1 : 0, 1];
  }
  function mark(p) { var top = BigInt(0), down = BigInt(1), all = 0; p.questions.forEach(function (q) { var f = share(q, given[q.id] || (q.kind === "short" || q.kind === "number" ? "" : [])); top = top * BigInt(f[1]) + BigInt(q.points * f[0]) * down; down *= BigInt(f[1]); all += q.points; }); var full = BigInt(10000), z = down * BigInt(all); return { bp: Number(top * full / z), passed: top * full >= BigInt(p.pass) * z }; }
  function end(bp, passed) { if (done) return; if (bp !== null) { tell("cmi.core.score.min", 0); tell("cmi.core.score.max", 100); tell("cmi.core.score.raw", Math.floor(bp / 100)); } tell("cmi.core.lesson_status", bp === null ? "completed" : passed ? "passed" : "failed"); if (bp === null || passed) done = true; keep(); }
  function go(n) { at = n; tell("cmi.core.lesson_location", at); keep(); draw(); }
  function button(text, act, off) { var b = el("button", text); b.type = "button"; b.disabled = !!off; b.onclick = act; return b; }
  function question(q) {
    var f = el("fieldset"), l = el("legend", q.text); f.appendChild(l);
    if (q.kind === "short" || q.kind === "number") { var i = el("input"); i.setAttribute("aria-label", q.text); i.value = given[q.id] || ""; i.oninput = function () { given[q.id] = i.value; }; f.appendChild(i); return f; }
    q.options.forEach(function (o, n) { var b = el("label"), x = el("input"), s = el("span", o); x.type = q.kind === "many" ? "checkbox" : "radio"; x.name = q.id; x.checked = (given[q.id] || []).indexOf(n) >= 0; x.onchange = function () { var had = given[q.id] || []; given[q.id] = q.kind === "many" ? (x.checked ? had.concat(n) : had.filter(function (y) { return y !== n; })) : [n]; }; b.appendChild(x); b.appendChild(s); f.appendChild(b); }); return f;
  }
  function draw() {
    var p = C.pages[at], m = document.getElementById("page"), last = at === C.pages.length - 1; m.textContent = ""; m.appendChild(el("h1", p.title));
    p.text.forEach(function (x) { m.appendChild(el("p", x)); }); p.questions.forEach(function (q) { m.appendChild(question(q)); });
    var said = el("p"); said.setAttribute("role", "status"); m.appendChild(said); var r = el("p"); r.className = "row"; m.appendChild(r);
    r.appendChild(button(W.back, function () { go(at - 1); }, at === 0));
    if (p.questions.length) r.appendChild(button(W.send, function () { var k = mark(p); p.passed = k.passed; var n = Math.floor(k.bp / 100); said.textContent = k.passed ? W.passed.replace("{p}", n) : W.again + " (" + n + "%)"; if (last) end(k.bp, k.passed && C.pages.every(function (x) { return !x.questions.length || x.passed; })); }));
    if (!last) r.appendChild(button(W.next, function () { go(at + 1); })); else if (!C.pages.some(function (x) { return x.questions.length; })) end(null, true); else if (!p.questions.length && C.pages.every(function (x) { return !x.questions.length || x.passed; })) end(10000, true);
    m.focus();
  }
  window.addEventListener("pagehide", function () { if (api) { keep(); api.LMSFinish(""); api = null; } });
  draw();
})();
