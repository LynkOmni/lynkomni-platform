/** Promises in emails: what somebody here said they would do, and what others said to them. They are found with plain rules on the device's own server, never by sending the words anywhere, and they rather miss one than make one up. */
import { one, shape, type Row, type Sql } from "./store.js";
import { DAY, momentOf, wallOf } from "./when.js";
import { randomName } from "./bytes.js";

export interface Vow { words: string; /** The day it is promised for, as the start of that day on the wall, or null. */ day: number | null }
export interface Promised { id: string; thread: number; family: string; mine: boolean; name: string; address: string; words: string; due: number | null; made: number; state: "open" | "kept" | "dropped"; late: boolean }

// ---- the days people write -------------------------------------------------------------------------------------------------------------
const flat = (s: string): string => s.normalize("NFKD").replace(/\p{M}+/gu, "").replace(/[\u2018\u2019\u02bc`]/g, "'").toLowerCase();
const WEEK = [["sunday", "dimanche", "sonntag", "domingo", "domenica", "zondag"], ["monday", "lundi", "montag", "lunes", "segunda-feira", "lunedi", "maandag"], ["tuesday", "mardi", "dienstag", "martes", "terca-feira", "martedi", "dinsdag"], ["wednesday", "mercredi", "mittwoch", "miercoles", "quarta-feira", "mercoledi", "woensdag"], ["thursday", "jeudi", "donnerstag", "jueves", "quinta-feira", "giovedi", "donderdag"], ["friday", "vendredi", "freitag", "viernes", "sexta-feira", "venerdi", "vrijdag"], ["saturday", "samedi", "samstag", "sonnabend", "sabado", "sabato", "zaterdag"]];
const MONTH = ["january|janvier|januar|enero|janeiro|gennaio|januari|jan", "february|fevrier|februar|febrero|fevereiro|febbraio|februari|feb", "march|mars|marz|marzo|marco|maart", "april|avril|abril|aprile|apr", "may|mai|mayo|maio|maggio|mei", "june|juin|juni|junio|junho|giugno", "july|juillet|juli|julio|julho|luglio", "august|aout|agosto|augustus|aug", "september|septembre|septiembre|setembro|settembre|sept|sep", "october|octobre|oktober|octubre|outubro|ottobre|oct|okt", "november|novembre|noviembre|novembro|nov", "december|decembre|dezember|diciembre|dezembro|dicembre|dec|dez"];
const NUMBER = ["", "one|un|une|einem|ein|eine|einer|uno|una|um|uma|een", "two|deux|zwei|dos|dois|duas|due|twee", "three|trois|drei|tres|tre|drie", "four|quatre|vier|cuatro|quatro|quattro", "five|cinq|funf|cinco|cinque|vijf", "six|sechs|seis|sei|zes", "seven|sept|sieben|siete|sete|sette|zeven", "eight|huit|acht|ocho|oito|otto", "nine|neuf|neun|nueve|nove|negen", "ten|dix|zehn|diez|dez|dieci|tien"];
const word = (s: string): RegExp => new RegExp(`(?<![\\p{L}\\p{N}])(?:${s})(?![\\p{L}\\p{N}])`, "u"), MONTHS = MONTH.join("|"), COUNT = NUMBER.slice(1).join("|");
const numberOf = (s: string): number => /^\d+$/.test(s) ? Number(s) : NUMBER.findIndex((n) => n && word(n).test(s)), monthOf = (s: string): number => MONTH.findIndex((m) => word(m).test(s)), start = (t: number): number => Math.floor(t / DAY) * DAY;
const working = (from: number, n: number): number => { let d = from; for (let k = 0; k < n;) { d += DAY; const w = new Date(d).getUTCDay(); if (w && w < 6) k++; } return d; };
/** The day a sentence names, counted from the day it was written. Everything is wall time. A date that can be read two ways (03/04) is left alone. */
export function dayIn(said: string, wall: number): number | null {
  const s = flat(said), today = start(wall), now = new Date(today), dow = now.getUTCDay(); let m: RegExpExecArray | null;
  const at = (d: number, mo: number, y?: number): number | null => { if (mo < 0 || d < 1 || d > 31) return null; let t = Date.UTC(y ?? now.getUTCFullYear(), mo, d); if (y === undefined && t < today) t = Date.UTC(now.getUTCFullYear() + 1, mo, d); return new Date(t).getUTCDate() === d && t >= today && t < today + 400 * DAY ? t : null; };
  if (m = /(?<!\d)(20\d\d)-(\d\d)-(\d\d)(?!\d)/.exec(s)) return at(Number(m[3]), Number(m[2]) - 1, Number(m[1])); if (m = /(?<![\d.])(\d{1,2})\.(\d{1,2})\.(20\d\d|\d\d)?(?!\d)/.exec(s)) return at(Number(m[1]), Number(m[2]) - 1, m[3] ? 2000 + Number(m[3]) % 100 : undefined);
  if (m = new RegExp(`(?<!\\d)(\\d{1,2})(?:st|nd|rd|th|er|\\.|º)? ?(?:of |de |di |d')?(${MONTHS})(?!\\p{L})(?:,? (20\\d\\d))?`, "u").exec(s)) return at(Number(m[1]), monthOf(m[2]!), m[3] ? Number(m[3]) : undefined); if (m = new RegExp(`(?<!\\p{L})(${MONTHS})\\.? (\\d{1,2})(?:st|nd|rd|th)?(?!\\d)(?:,? (20\\d\\d))?`, "u").exec(s)) return at(Number(m[2]), monthOf(m[1]!), m[3] ? Number(m[3]) : undefined);
  if (m = /(?:by|on|until|before) the (\d{1,2})(?:st|nd|rd|th)(?!\p{L})/u.exec(s)) { const d = Number(m[1]), t = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + (d < now.getUTCDate() ? 1 : 0), d); return new Date(t).getUTCDate() === d ? t : null; }
  if (word("day after tomorrow|apres-demain|ubermorgen|pasado manana|depois de amanha|dopodomani|overmorgen").test(s)) return today + 2 * DAY; if (word("tomorrow|demain|domani|amanha").test(s) || /(?<!\p{L})manana(?!\p{L})/u.test(s) && !/(?:por|de|esta) la manana/.test(s) || /(?<!\p{L})morgen(?!\p{L})/u.test(s) && !/(?:guten|goede|heute|am|jeden) morgen/.test(s)) return today + DAY;
  if (word("today|tonight|this (?:morning|afternoon|evening)|aujourd'hui|ce (?:soir|matin)|cet apres-midi|heute|hoy|esta (?:tarde|noche)|hoje|oggi|stasera|vandaag|vanavond").test(s)) return today;
  if (m = new RegExp(`(?:within|in|under|dans|sous|innerhalb von|binnen|en|dentro de|em|entro|tra|fra) (?:the next |les |max(?:imal)?\\.? )?(\\d{1,2}|${COUNT}) (working |business )?(days?|jours?|tagen?|werktagen?|dias?|giorni|giorno|dagen|werkdagen|weeks?|semaines?|wochen?|semanas?|settimane|settimana|weken)(?: (ouvres|ouvrables|habiles|laborables|uteis|lavorativi))?(?!\\p{L})`, "u").exec(s)) { const n = numberOf(m[1]!), unit = m[3]!; if (n > 0) return /^(week|semain|woche|semana|settiman|weken)/.test(unit) ? today + n * 7 * DAY : m[2] || m[4] || /^werk/.test(unit) ? working(today, n) : today + n * DAY; }
  const day = WEEK.findIndex((l) => l.some((x) => word(x).test(s))); if (day >= 0) return today + ((day - dow + 7) % 7 || 7) * DAY;
  if (word("end of (?:the )?month|fin (?:du mois|de mes|do mes)|ende des monats|fine mese|eind van de maand").test(s)) return Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0); const friday = today + ((5 - dow + 7) % 7) * DAY;
  if (word("next week|la semaine prochaine|nachste(?:r|n)? woche|la proxima semana|la semana que viene|na proxima semana|semana que vem|la prossima settimana|volgende week").test(s)) return today + ((8 - dow) % 7 || 7) * DAY + 4 * DAY;
  if (word("this week|end of (?:the )?week|cette semaine|fin de (?:la )?semaine|diese(?:r)? woche|ende der woche|esta semana|fin de semana|fim da semana|questa settimana|fine settimana|deze week|eind van de week").test(s)) return friday; return null;
}

// ---- the promises ----------------------------------------------------------------------------------------------------------------------
const DOES = "send|share|call|ring|get back|come back|reply|respond|answer|check|pay|transfer|deliver|ship|confirm|let you know|prepare|bring|finish|complete|update|forward|sign|book|order|fix|follow up|look into|write|provide|submit|return|refund|have (?:it|this|that|them) (?:ready|done)|make sure|give you|find out|arrange|review|upload|attach|email|post";
const VOWS = [
  `(?:i|we)(?:'ll| will| shall|'m going to| am going to|'re going to| are going to)(?: \\p{L}+){0,3}? (?:${DOES})`, "you(?:'ll| will) (?:have|get|receive|hear)",
  "(?:je|nous)(?: \\p{L}+| [\\p{L}]'?\\p{L}+){0,2} (?:\\p{L}'){0,2}(?:enverr|repondr|reviendr|transmettr|rappeller|confirmer|donner|preparer|paier|payer|livrer|partager|appeller|verifier|signer|ferai|ferons|tiendr)(?:ai|ons)?", "(?:je|nous) (?:vais|allons)(?: \\p{L}+| \\p{L}'){0,2} ?(?:envoyer|repondre|revenir|transmettre|rappeler|confirmer|donner|preparer|payer|livrer|partager|appeler|verifier|signer|faire)",
  "(?:ich werde|wir werden|werde ich|werden wir)(?=.*(?<!\\p{L})(?:schicken|senden|antworten|melden|zusenden|anrufen|bestatigen|vorbereiten|bezahlen|uberweisen|liefern|teilen|prufen|klaren|geben|bringen|unterschreiben|erledigen)(?!\\p{L}))", "(?:ich|wir) (?:schicken?|senden?|melden?|liefern?|uberweisen?|bezahlen?|rufen?)(?= .*)", "(?:schicke|sende|melde|liefere|uberweise|bezahle|rufe) ich",
  "(?:\\p{L}+ ){0,2}(?:enviare|mandare|respondere|confirmare|llamare|pagare|preparare|entregare|compartire|revisare|firmare|avisare)(?:mos)?", "(?:voy|vamos) a (?:enviar|mandar|responder|confirmar|llamar|pagar|preparar|entregar|compartir|revisar|firmar|avisar)\\p{L}*",
  "(?:enviarei|mandarei|responderei|confirmarei|ligarei|pagarei|prepararei|entregarei|partilharei|avisarei|enviaremos|mandaremos|responderemos|confirmaremos|ligaremos|pagaremos|prepararemos|entregaremos)", "(?:vou|vamos) (?:enviar|mandar|responder|confirmar|ligar|pagar|preparar|entregar|partilhar|avisar)\\p{L}*",
  "(?:\\p{L}+ ){0,2}(?:invier|mander|risponder|confermer|chiamer|pagher|preparer|consegner|condivider|firmer|far)(?:o|emo)", "(?:ik|wij|we) (?:zal|zullen|ga|gaan)(?=.*(?<!\\p{L})(?:sturen|antwoorden|bellen|bevestigen|betalen|leveren|delen|nakijken|laten weten|terugkomen)(?!\\p{L}))",
].map((x) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${x})(?!\\p{L})`, "u"));
/** These need a day beside them: without one they are how people talk ("Ich schicke Grüße"). */ const LOOSE = new Set([5, 6]);
const DOUBT = word("not|never|cannot|can't|won't|don't|if|unless|would|could|might|maybe|perhaps|should|whether|jamais|pas|si|peut-etre|nicht|nie|falls|wenn|vielleicht|nunca|quizas|tal vez|talvez|se|nao|non|mai|forse|niet|nooit|als|misschien");
/** What the person wrote now: without the older emails under it. */
export function freshWords(text: string): string {
  const out: string[] = []; for (const l of text.split(/\r?\n/)) { const t = l.trim(); if (/^>/.test(t)) continue; if (/^(?:-{2,} ?(?:original|forwarded|urspr|message d'origine|mensaje|messaggio|oorspronkelijk)|_{10,}$)/i.test(t) || /^(?:on|le|am|el|em|il|op) .{6,120}(?:wrote|a écrit|schrieb|escribió|escreveu|ha scritto|schreef)\s?:?$/iu.test(t) || t === "--") break; out.push(l); }
  return out.join("\n");
}
/** The promises somebody makes in these words, the ones with a day first, at most three. */
export function vowsIn(text: string, wall: number): Vow[] {
  const all = freshWords(text).slice(0, 20_000).replace(/([^\n.!?:;])\n(?=\p{Ll})/gu, "$1 ").match(/[^\n!?]+?(?:[!?]+|\.(?=\s|$)|\n|$)/gu) ?? [], out: Vow[] = [];
  for (const raw of all) {
    const said = raw.trim().replace(/\s+/g, " "); if (said.length < 8 || said.length > 400 || said.endsWith("?")) continue; const s = flat(said), k = VOWS.findIndex((v) => v.test(s)); if (k < 0 || DOUBT.test(s)) continue;
    const day = dayIn(said, wall); if (day === null && LOOSE.has(k)) continue; const words = said.replace(/^(?:hi|hello|dear|hey|good (?:morning|afternoon|evening)|bonjour|bonsoir|cher|chère|hallo|guten (?:tag|morgen)|liebe[rs]?|hola|buenos días|estimad[oa]|olá|ola|bom dia|car[oa]|ciao|buongiorno|hoi|beste)(?: [^,]{1,40})?, +(?=\S{1,}\s)/iu, "").replace(/[.\s]+$/, "").slice(0, 200); if (!out.some((v) => v.words === words)) out.push({ words, day });
  }
  return out.sort((a, b) => Number(a.day === null) - Number(b.day === null)).slice(0, 3);
}

// ---- keeping them ----------------------------------------------------------------------------------------------------------------------
/** A promise that says "I'll come back to you" is kept by any answer; one for a file or a price needs more than "thank you". */
const ANSWERS = word("get back|come back|reply|respond|answer|let you know|follow up|hear|reviendr\\p{L}*|revenir|repondr\\p{L}*|repondre|antworten|melden?|responder\\p{L}*|avisar\\p{L}*|risponder\\p{L}*|antwoorden|laten weten|terugkomen");
const CLOCK = 17 * 3_600_000, MORNING = 8 * 3_600_000;
export class Vows {
  constructor(private s: Sql) { shape(s, "vows", [["CREATE TABLE vows (id TEXT PRIMARY KEY, thread INTEGER NOT NULL, family TEXT NOT NULL, mine INTEGER NOT NULL, name TEXT NOT NULL, address TEXT NOT NULL, words TEXT NOT NULL, due INTEGER, ring INTEGER, made INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'open', at INTEGER NOT NULL)", "CREATE INDEX vows_open ON vows (state, due)", "CREATE INDEX vows_thread ON vows (thread)", "CREATE INDEX vows_ring ON vows (ring) WHERE ring IS NOT NULL"]]); }
  private vow(r: Row, now: number): Promised { return { id: r["id"] as string, thread: r["thread"] as number, family: r["family"] as string, mine: r["mine"] === 1, name: r["name"] as string, address: r["address"] as string, words: r["words"] as string, due: r["due"] as number | null, made: r["made"] as number, state: r["state"] as Promised["state"], late: r["state"] === "open" && r["due"] !== null && (r["due"] as number) < now }; }
  /** An email came or went: it may keep an older promise of the same writer, and make new ones. */
  met(x: { thread: number; family: string; mine: boolean; name: string; address: string; words: string; files: boolean; now: number; zone: string }): void {
    const fresh = freshWords(x.words), more = x.files || /https?:\/\//.test(fresh); for (const r of this.s.all<{ id: string; words: string }>("SELECT id, words FROM vows WHERE thread = ? AND mine = ? AND state = 'open' AND family != ? AND (mine = 1 OR address = ?)", x.thread, x.mine ? 1 : 0, x.family, x.address)) if (more || ANSWERS.test(flat(r.words))) this.s.run("UPDATE vows SET state = 'kept', ring = NULL, at = ? WHERE id = ?", x.now, r.id);
    const wall = wallOf(x.now, x.zone); for (const v of vowsIn(x.words, wall)) {
      const due = v.day === null ? null : momentOf(v.day + CLOCK, x.zone); let ring: number | null = null; if (v.day !== null) { ring = momentOf(x.mine ? v.day + MORNING : v.day + DAY + MORNING, x.zone); if (ring <= x.now) ring = x.mine && due! - 7_200_000 > x.now ? due! - 7_200_000 : null; }
      this.s.run("INSERT INTO vows (id, thread, family, mine, name, address, words, due, ring, made, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", randomName(8), x.thread, x.family, x.mine ? 1 : 0, x.name, x.address, v.words, due, ring, x.now, x.now);
    }
  }
  /** What is still open with somebody, both ways. */
  with(addresses: string[]): { mine: boolean; words: string; due: number | null; family: string }[] { return this.s.all<Row>(`SELECT mine, words, due, family FROM vows WHERE state = 'open' AND address IN (${addresses.map(() => "?").join(", ")}) ORDER BY due IS NULL, due, made LIMIT 20`, ...addresses).map((r) => ({ mine: r["mine"] === 1, words: r["words"] as string, due: r["due"] as number | null, family: r["family"] as string })); }
  open(now: number, most = 200): Promised[] { return this.s.all<Row>("SELECT * FROM vows WHERE state = 'open' ORDER BY due IS NULL, due, made LIMIT ?", most).map((r) => this.vow(r, now)); }
  of(thread: number, now: number): Promised[] { return this.s.all<Row>("SELECT * FROM vows WHERE thread = ? AND state = 'open' ORDER BY due IS NULL, due, made LIMIT 20", thread).map((r) => this.vow(r, now)); }
  set(id: string, state: Promised["state"], now: number): boolean { return this.s.run("UPDATE vows SET state = ?, ring = NULL, at = ? WHERE id = ?", state, now, id) > 0; }
  /** Another day for it, or none. Whoever promised is reminded that morning. */
  move(id: string, day: number | null, zone: string, now: number): boolean { const r = one<{ mine: number }>(this.s, "SELECT mine FROM vows WHERE id = ? AND state = 'open'", id); if (!r) return false; const d = day === null ? null : start(day), ring = d === null ? null : momentOf(r.mine ? d + MORNING : d + DAY + MORNING, zone); this.s.run("UPDATE vows SET due = ?, ring = ?, at = ? WHERE id = ?", d === null ? null : momentOf(d + CLOCK, zone), ring !== null && ring > now ? ring : null, now, id); return true; }
  rings(now: number): { id: string; family: string }[] { const l = this.s.all<{ id: string; family: string; ring: number }>("SELECT id, family, ring FROM vows WHERE ring IS NOT NULL AND ring <= ? LIMIT 200", now); for (const r of l) this.s.run("UPDATE vows SET ring = NULL WHERE id = ?", r.id); return l.filter((r) => now - r.ring < DAY).map(({ id, family }) => ({ id, family })); }
  nextRing(): number | null { return one<{ t: number | null }>(this.s, "SELECT min(ring) t FROM vows WHERE ring IS NOT NULL")!.t; }
  join(keep: number, from: number): void { this.s.run("UPDATE vows SET thread = ? WHERE thread = ?", keep, from); }
  clear(): void { this.s.run("DELETE FROM vows"); }
  gone(family: string): void { this.s.run("DELETE FROM vows WHERE family = ?", family); }
  tidy(now: number): void { this.s.run("DELETE FROM vows WHERE state != 'open' AND at < ?", now - 60 * DAY); this.s.run("DELETE FROM vows WHERE state = 'open' AND coalesce(due, made) < ?", now - 180 * DAY); }
}
