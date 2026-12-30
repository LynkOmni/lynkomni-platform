/** LynkAcademy with the tools an organisation already has (build section 11; catalog/academy.v1.json standards): a course as a package other
 *  learning systems open (SCORM 1.2), results as statements they read (xAPI 1.0.3), and questions both ways (QTI). Works on the person's own
 *  device; nothing is sent. An exam and its questions never leave, a statement never carries a name, and a question brought in is a draft. */
import { ACADEMY_RULES } from "./academy.generated.js";
import { COURSE_RUN } from "./academyrun.generated.js";
import { acNumber, acPrint, acTidy } from "./academy.js";
import type { AcQuestion } from "./academy.js";
import type { AcLesson, LiveAcademy } from "./academylive.js";
import { stXml } from "./statements.js";

const AS = ACADEMY_RULES.standards;
export interface AsWords { next: string; back: string; send: string; yes: string; no: string; passed: string; again: string; dir: "ltr" | "rtl"; lang: string }
export interface AsPackage { ok: boolean; why?: string; files: [string, string][]; left: string[]; questions: number }
const asX = (s: unknown): string => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const asId = (...x: readonly unknown[]): string => { const h = acPrint("lynkomni-academy", ...x); return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h[16]!, 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`; };
const asSmall = (s: string): string => s.replace(/<\//g, "<\\/").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

const AS_CSS = "body{font:1.0625rem/1.6 system-ui,sans-serif;margin:0;padding:1.5rem;color:CanvasText;background:Canvas}main{max-inline-size:44rem;margin-inline:auto;outline:0}fieldset{border:1px solid GrayText;border-radius:.5rem;margin-block:1rem;padding:1rem}label{display:block;padding-block:.5rem}label input{margin-inline-end:.6rem}input:not([type=radio]):not([type=checkbox]){font:inherit;min-block-size:2.75rem;inline-size:100%;max-inline-size:20rem;box-sizing:border-box}button{font:inherit;min-block-size:3rem;padding-inline:1.25rem}.row{display:flex;gap:.75rem;flex-wrap:wrap}";

const AS_S = ["scr", "ipt"].join("");   // written in two parts: a page never holds the whole word inside its own code
const asCan = (q: AcQuestion): boolean => !q.retired && (AS.package.questions as readonly string[]).includes(q.kind);
/** A published course as one package. say: sample words in the reader's language. Lessons that only work in LynkAcademy are named, never dropped silently. */
export function asPackage(X: LiveAcademy, by: string, id: string, w: AsWords, say: (s: string) => string = (s) => s): AsPackage {
  const no = (why: string): AsPackage => ({ ok: false, why, files: [], left: [], questions: 0 }), c = X.course(id), v = c && X.version(c);
  if (!X.may(by, "builds")) return no("role"); if (!c) return no("course"); if (!v) return no("not_published");
  const text = (l: AcLesson): string => l.text[w.lang] ?? Object.values(l.text)[0] ?? "", left: string[] = [], pages: unknown[] = []; let n = 0;
  for (const l of v.lessons) {
    if (l.kind === "quiz") {
      const used = new Set<string>(), qs = (l.picks ?? []).flatMap((p) => c.bank.filter((q) => asCan(q) && q.bank === p.bank && (p.level === null || q.level === p.level) && !used.has(q.id)).slice(0, p.n).map((q) => { used.add(q.id); return q; }));
      if (!qs.length || qs.length < (l.picks ?? []).reduce((a, p) => a + p.n, 0)) { left.push(l.title); continue; }
      n += qs.length; pages.push({ title: say(l.title), text: [], pass: l.pass ?? ACADEMY_RULES.marks.pass_default, questions: qs.map((q) => ({ id: q.id, kind: q.kind, points: q.points, text: say(q.text), options: q.kind === "yes_no" ? [w.yes, w.no] : (q.options ?? []).map(say), right: q.right ?? [], words: (q.words ?? []).map(say), number: q.number ?? null })) });
    } else if ((AS.package.lessons as readonly string[]).includes(l.kind) && say(text(l)).trim()) pages.push({ title: say(l.title), text: say(text(l)).split(/\n+/).filter((x) => x.trim()), pass: 0, questions: [] });
    else left.push(l.title);
  }
  if (!pages.length) return no("nothing_fits");
  const key = `LYNK-${acPrint(X.org, id).slice(0, 12)}`, title = say(c.title), pass = Math.floor(ACADEMY_RULES.marks.pass_default / 100);
  const manifest = `<?xml version="1.0" encoding="UTF-8"?>\n<manifest identifier="${key}" version="${v.n}" xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">\n <metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata>\n <organizations default="${key}-O"><organization identifier="${key}-O"><title>${asX(title)}</title><item identifier="${key}-I" identifierref="${key}-R"><title>${asX(title)}</title>${n ? `<adlcp:masteryscore>${pass}</adlcp:masteryscore>` : ""}</item></organization></organizations>\n <resources><resource identifier="${key}-R" type="webcontent" adlcp:scormtype="sco" href="index.html"><file href="index.html"/><file href="course.js"/><file href="run.js"/></resource></resources>\n</manifest>\n`;
  const page = `<!DOCTYPE html><html lang="${asX(w.lang)}" dir="${w.dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${asX(title)}</title><style>${AS_CSS}</style></head><body><main id="page" tabindex="-1"></main><${AS_S} src="course.js"></${AS_S}><${AS_S} src="run.js"></${AS_S}></body></html>`;
  return { ok: true, left, questions: n, files: [["imsmanifest.xml", manifest], ["index.html", page], ["course.js", `window.COURSE = ${asSmall(JSON.stringify({ pages, words: { next: w.next, back: w.back, send: w.send, passed: w.passed, again: w.again } }))};\n`], ["run.js", COURSE_RUN]] };
}

/** Results between two days as statements. The person is only this organisation's own code for them, the same each time; the same result has the same id, so another system keeps it once. */
export function asStatements(X: LiveAcademy, by: string, from: string, to: string, say: (s: string) => string = (s) => s): { ok: boolean; why?: string; list: Record<string, unknown>[] } {
  if (!X.may(by, "approves")) return { ok: false, why: "role", list: [] }; if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) return { ok: false, why: "due", list: [] };
  const home = AS.statements.home, list: Record<string, unknown>[] = [], inside = (d: string | null): d is string => d !== null && from <= d && d <= to;
  const put = (person: string, verb: keyof typeof AS.statements.verbs, object: string, name: string, day: string, result?: Record<string, unknown>, key: unknown = ""): void => { list.push({ id: asId(X.org, person, verb, object, day, key), actor: { objectType: "Agent", account: { homePage: home, name: acPrint(X.org, person).slice(0, 20) } }, verb: { id: AS.statements.verbs[verb], display: { en: verb } }, object: { objectType: "Activity", id: object, definition: { name: { und: name }, type: `http://adlnet.gov/expapi/activities/${object.includes("/lesson/") ? "lesson" : "course"}` } }, ...(result ? { result } : {}), timestamp: `${day}T00:00:00Z` }); };
  for (const [person, all] of X.enrols) for (const e of all) {
    const c = X.course(e.course)!, course = `${home}/course/${acPrint(X.org, c.id).slice(0, 16)}`;
    for (const l of X.lessonsOf(e)) {
      const at = `${course}/lesson/${acPrint(l.id).slice(0, 12)}`; let marked = false;
      for (const t of e.tries) if (t.lesson === l.id && t.sent !== null && !t.void && t.mark && !t.mark.open.length && !t.flags.some((f) => !f.settled)) { marked = true; if (inside(t.day)) put(person, t.mark.passed ? "passed" : "failed", at, say(l.title), t.day, { success: t.mark.passed, score: { scaled: t.mark.bp / 10000 } }, t.id); }
      if (!marked && inside(e.lessons[l.id] ?? null)) put(person, "completed", at, say(l.title), e.lessons[l.id]!, { completion: true });
    }
    if (inside(e.done)) put(person, "completed", course, say(c.title), e.done, { completion: true }, e.id);
  }
  return { ok: true, list };
}

/** The course's questions as QTI 2.1 items. Questions used by an exam stay; kinds the standard form cannot carry exactly are counted, not bent. */
export function asQuestionsOut(X: LiveAcademy, by: string, id: string, yes: string, no: string, say: (s: string) => string = (s) => s): { ok: boolean; why?: string; files: [string, string][]; left: number } {
  const c = X.course(id); if (!X.may(by, "builds")) return { ok: false, why: "role", files: [], left: 0 }; if (!c) return { ok: false, why: "course", files: [], left: 0 };
  const exam = [...c.lessons, ...c.versions.flatMap((v) => v.lessons)].filter((l) => l.kind === "exam").flatMap((l) => l.picks ?? []), shut = (q: AcQuestion): boolean => exam.some((p) => p.bank === q.bank && (p.level === null || p.level === q.level));
  const live = c.bank.filter((q) => !q.retired), fit = live.filter((q) => !shut(q) && (AS.questions_out as readonly string[]).includes(q.kind)); if (!fit.length) return { ok: false, why: "nothing_fits", files: [], left: live.length };
  const files = fit.map((q, i): [string, string] => {
    const opts = q.kind === "yes_no" ? [yes, no] : (q.options ?? []).map(say), pick = opts.length > 0, base = pick ? "identifier" : q.kind === "number" ? "float" : "string", right = pick ? (q.right ?? []).map((n) => `C${n}`) : q.kind === "number" ? [q.number!.is] : (q.words ?? []).map(say);
    const map = q.kind === "short" ? `<mapping defaultValue="0">${right.map((r) => `<mapEntry mapKey="${asX(r)}" mappedValue="${q.points}"/>`).join("")}</mapping>` : "";
    return [`q${i + 1}.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<assessmentItem xmlns="http://www.imsglobal.org/xsd/imsqti_v2p1" identifier="Q${i + 1}" title="${asX(say(q.text).slice(0, 80))}" adaptive="false" timeDependent="false">\n <responseDeclaration identifier="RESPONSE" cardinality="${q.kind === "many" ? "multiple" : "single"}" baseType="${base}"><correctResponse>${(q.kind === "short" ? right.slice(0, 1) : right).map((r) => `<value>${asX(r)}</value>`).join("")}</correctResponse>${map}</responseDeclaration>\n <outcomeDeclaration identifier="SCORE" cardinality="single" baseType="float"/><outcomeDeclaration identifier="MAXSCORE" cardinality="single" baseType="float"><defaultValue><value>${q.points}</value></defaultValue></outcomeDeclaration>\n <itemBody>${pick ? `<choiceInteraction responseIdentifier="RESPONSE" shuffle="false" maxChoices="${q.kind === "many" ? 0 : 1}"><prompt>${asX(say(q.text))}</prompt>${opts.map((o, n) => `<simpleChoice identifier="C${n}">${asX(o)}</simpleChoice>`).join("")}</choiceInteraction>` : `<p>${asX(say(q.text))}</p><p><textEntryInteraction responseIdentifier="RESPONSE"/></p>`}</itemBody>\n</assessmentItem>\n`];
  });
  const res = files.map(([n], i) => `<resource identifier="R${i + 1}" type="imsqti_item_xmlv2p1" href="${n}"><file href="${n}"/></resource>`).join("");
  return { ok: true, left: live.length - fit.length, files: [["imsmanifest.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<manifest identifier="LYNK-${acPrint(X.org, id, "q").slice(0, 12)}" xmlns="http://www.imsglobal.org/xsd/imscp_v1p1"><metadata><schema>IMS Content</schema><schemaversion>1.1</schemaversion></metadata><organizations/><resources>${res}</resources></manifest>\n`], ...files] };
}

export type AsLeft = { name: string; why: (typeof AS.left_reasons)[number] };
/** Comments, scripts and styles out, again and again until nothing is left to take: what stands around a part that was taken out can form a new one. */
const asBare = (s: string): string => { for (let was = ""; was !== s;) { was = s; s = s.replace(/<[!]--[\s\S]*?-->|<(scrip[t]|style)\b[\s\S]*?<\/\1>/gi, ""); } return s; };
const asPlain = (s: string): string => stXml(asBare(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;")).replace(/<[^>]*>/g, " ").replace(/&#x([0-9a-f]{1,6});/gi, (_, h: string) => asChar(parseInt(h, 16))).replace(/&#(\d{1,7});/g, (_, d: string) => asChar(Number(d)))).replace(/\s+/g, " ").trim();
const asChar = (n: number): string => (n > 31 && n < 0x110000 && !(n >= 0xD800 && n < 0xE000) ? String.fromCodePoint(n) : " ");
const asAttr = (tag: string, name: string): string => new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag)?.slice(1).find((x) => x !== undefined) ?? "";
/** Questions from another system's files (QTI 2 or 3), read as text only: nothing in them runs. What cannot be read exactly is left out with its reason. */
export function asQuestionsIn(files: Readonly<Record<string, string>>): { good: Omit<AcQuestion, "id">[]; left: AsLeft[] } {
  const good: Omit<AcQuestion, "id">[] = [], left: AsLeft[] = [];
  for (const [file, raw] of Object.entries(files)) {
    const text = raw.replace(/<(\/?)(?:[a-z][\w.]*:)?qti-([a-z-]+)/gi, (_, s: string, n: string) => `<${s}${n.replace(/-([a-z])/g, (__, c: string) => c.toUpperCase())}`).replace(/\s(response-identifier|max-choices|base-type|map-key|mapped-value)=/g, (_, n: string) => ` ${n.replace(/-([a-z])/g, (__, c: string) => c.toUpperCase())}=`);
    for (const m of text.matchAll(/<assessmentItem\b([^>]*)>([\s\S]*?)<\/assessmentItem>/g)) {
      const body = /<itemBody\b[^>]*>([\s\S]*?)<\/itemBody>/.exec(m[2]!)?.[1] ?? "", name = stXml(asAttr(` ${m[1]}`, "title") || asAttr(` ${m[1]}`, "identifier")) || file, no = (why: AsLeft["why"]): void => { left.push({ name: name.slice(0, 80), why }); };
      if (good.length >= AS.most_questions) { no("too_many"); continue; }
      const kinds = [...body.matchAll(/<([a-zA-Z]+Interaction)\b([^>]*)/g)]; if (kinds.length !== 1) { no("kind"); continue; }
      if (/<(img|object|audio|video|math)\b/i.test(body)) { no("picture"); continue; }
      const kind = kinds[0]![1]!; if (!["choiceInteraction", "textEntryInteraction", "extendedTextInteraction"].includes(kind)) { no("kind"); continue; }
      const decl = /<responseDeclaration\b([^>]*)>([\s\S]*?)<\/responseDeclaration>/.exec(m[2]!), right = [...(/<correctResponse\b[^>]*>([\s\S]*?)<\/correctResponse>/.exec(decl?.[2] ?? "")?.[1] ?? "").matchAll(/<value\b[^>]*>([\s\S]*?)<\/value>/g)].map((x) => asPlain(x[1]!));
      const max = /<outcomeDeclaration\b[^>]*identifier\s*=\s*["']MAXSCORE["'][^>]*>[\s\S]*?<value\b[^>]*>([\s\S]*?)<\/value>/.exec(m[2]!)?.[1]?.trim() ?? "1", pts = /^\d+(\.0+)?$/.test(max) ? parseInt(max, 10) : 0; if (pts < 1 || pts > ACADEMY_RULES.questions.max_points) { no("points"); continue; }
      const words = asPlain(body.replace(/<(choiceInteraction)\b[^>]*>([\s\S]*?)<\/\1>/g, (_, __, x: string) => ` ${/<prompt\b[^>]*>([\s\S]*?)<\/prompt>/.exec(x)?.[1] ?? ""} `)); if (!words) { no("empty"); continue; }
      const q = { bank: "main", level: "middle" as const, points: pts, text: words };
      if (kind === "extendedTextInteraction") { good.push({ ...q, kind: "open" }); continue; }
      if (!right.length) { no("no_answer"); continue; }
      if (kind === "choiceInteraction") {
        const opts = [...body.matchAll(/<simpleChoice\b([^>]*)>([\s\S]*?)<\/simpleChoice>/g)].map((x) => ({ id: asAttr(` ${x[1]}`, "identifier"), text: asPlain(x[2]!) })), at = right.map((r) => opts.findIndex((o) => o.id === r));
        if (opts.length < 2 || opts.some((o) => !o.text) || new Set(opts.map((o) => acTidy(o.text))).size !== opts.length || at.includes(-1)) { no("no_answer"); continue; }
        good.push({ ...q, kind: asAttr(` ${decl![1]}`, "cardinality") === "multiple" ? "many" : "one", options: opts.map((o) => o.text), right: at }); continue;
      }
      if (kind === "textEntryInteraction") {
        if (/^(float|integer)$/.test(asAttr(` ${decl![1]}`, "baseType"))) { if (right.length !== 1 || !acNumber(right[0])) no("no_answer"); else good.push({ ...q, kind: "number", number: { is: right[0]!, within: "0" } }); continue; }
        const more = [...(decl?.[2] ?? "").matchAll(/<mapEntry\b([^>]*)/g)].filter((x) => Number(asAttr(` ${x[1]}`, "mappedValue")) > 0).map((x) => stXml(asAttr(` ${x[1]}`, "mapKey"))); good.push({ ...q, kind: "short", words: [...new Set([...right, ...more])] });
      }
    }
  }
  return { good, left };
}

/** What this organisation's devices send for other tools (services/academy.py take): the fields of the register and nothing else; a person is only the organisation's own code. at: when it was so. */
export function asCloud(X: LiveAcademy, at: number, say: (s: string) => string = (s) => s): { at: number; kind: keyof typeof AS.cloud.records; fields: Record<string, unknown> }[] {
  const code = (p: string): string => acPrint(X.org, p).slice(0, 20), out: ReturnType<typeof asCloud> = [];
  for (const c of X.courses) out.push({ at, kind: "course", fields: { id: c.id, title: say(c.title).slice(0, 200), state: c.state, version: c.versions.length, langs: c.langs, lessons: c.lessons.length } });
  for (const [person, all] of X.enrols) for (const e of all) {
    const p = X.progress(e); out.push({ at, kind: "enrol", fields: { id: e.id, course: e.course, learner: code(person), started: e.started, done: e.done, lessons_done: p.done, lessons_all: p.all } });
    for (const t of e.tries) if (t.sent !== null && !t.void && t.mark && !t.mark.open.length && !t.flags.some((f) => !f.settled)) out.push({ at, kind: "result", fields: { id: t.id, course: e.course, learner: code(person), lesson: say(X.lessonsOf(e).find((l) => l.id === t.lesson)!.title).slice(0, 200), mark_bp: t.mark.bp, passed: t.mark.passed, day: t.day } });
  }
  for (const c of X.certs) out.push({ at, kind: "certificate", fields: { id: c.id, course: c.course, learner: code(c.person), day: c.day, until: c.until, code: c.code, state: c.withdrawn ? "withdrawn" : "valid" } });
  return out;
}
