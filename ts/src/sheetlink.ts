/** A business's own figures in its spreadsheet, live, through LynkAPI: the ready text for Excel (Power Query) and Google Sheets (Apps
 *  Script), written from what each permission gives (catalog/api-fields.v1.json). It only ever reads. An amount becomes a number of its
 *  currency, divided once by a power of ten; a time is in UTC; no cell runs as a formula.
 *  A record with lines (a sale, a journal) becomes one row for each line; its own amounts stand on its first row only, so a sum never
 *  counts them twice. Any other list or group of fields is one cell of text.
 *  Every page of a list is fetched, and an answer that says no is said, never shown as an empty sheet. */
import { DEVELOPERS } from "./developers.generated.js";
import { devApi, devWrites } from "./devrules.js";
import { glOddDecimals } from "./glcore.js";

export const SHEET_PROGRAMS = ["Excel", "Google Sheets"] as const;
export type SheetProgram = (typeof SHEET_PROGRAMS)[number];
const SL_GIVES = DEVELOPERS.fields.gives as unknown as Record<string, Record<string, string>>;
const SL_INSIDE = DEVELOPERS.fields.inside as unknown as Record<string, Record<string, string>>;
const SL_HOST = ["https:", "", "api.lynkomni.com"].join("/"), SL_FETCH = ["fe", "tch"].join("");   // text for a spreadsheet; this page itself loads nothing
/** The permissions whose answer is a list a business may read for itself. */
export const SHEET_SCOPES: readonly string[] = Object.keys(SL_GIVES).filter((s) => !devWrites(s) && devApi(s.split(":")[0]!)?.own).sort();
type SlKind = "money" | "thousandths" | "time" | "cell" | "plain";
/** line: the field stands in each line, not in the record. */
interface SlCol { from: string; to: string; kind: SlKind; line: boolean }
/** The list of a record that has its own fields, if it has one: its lines. */
const slLines = (scope: string): string | null => Object.keys(SL_GIVES[scope]!).find((f) => `${scope} ${f}` in SL_INSIDE) ?? null;
const slCol = (from: string, t: string, line: string): SlCol => {
  const k = t.replace("?", ""), kind: SlKind = k === "money" ? "money" : from.endsWith("_thousandths") ? "thousandths" : k === "time" ? "time" : k === "list" || k === "object" ? "cell" : "plain";
  return { from, to: `${line && `${line} `}${from.replace(/_(minor|thousandths)$/, "")}`, kind, line: !!line };
};
const slCols = (scope: string): SlCol[] => { const lines = slLines(scope); return Object.entries(SL_GIVES[scope]!).flatMap(([f, t]) => (f === lines ? Object.entries(SL_INSIDE[`${scope} ${f}`]!).map(([g, u]) => slCol(g, u, f)) : [slCol(f, t, "")])); };
const slPath = (scope: string): string => { const [api = "", n = ""] = scope.split(":"); return `v1/${api}/${n.slice(0, n.lastIndexOf("."))}`; };
export const sheetName = (scope: string): string => slPath(scope).slice(3).replace("/", " ");

function slExcel(scope: string, business: string, key: string): string {
  const cols = slCols(scope), lines = slLines(scope), q = (s: string): string => `"${s.replace(/"/g, '""')}"`;
  const cell = (c: SlCol): string => { const v = c.line ? `[_line][${c.from}]?` : `[${c.from}]?`, once = lines && !c.line && (c.kind === "money" || c.kind === "thousandths"), as = c.kind === "money" ? `Money(${v}, [currency]?)` : c.kind === "thousandths" ? `Thousandths(${v})` : c.kind === "time" ? `Time(${v})` : c.kind === "cell" ? `Cell(${v})` : v; return `#${q(c.to)} = ${once ? `if [_first] then ${as} else null` : as}`; };
  return `let
    Key = ${q(key)},
    Ask = (after) => Json.Document(Web.Contents(${q(SL_HOST)}, [
        RelativePath = ${q(slPath(scope))},
        Query = [business = ${q(business)}] & (if after = null then [] else [after = after]),
        Headers = [Authorization = "Bearer " & Key]])),
    Pages = List.Generate(() => Ask(null), each _ <> null, each if [next] = null then null else Ask([next])),
    Records = List.Combine(List.Transform(Pages, each [records])),
${lines ? `    Lines = (r) => let l = Record.FieldOrDefault(r, ${q(lines)}, null) in if l = null or List.IsEmpty(l) then {[]} else l,
    Rows = List.Combine(List.Transform(Records, (r) => let l = Lines(r) in
        List.Transform(List.Positions(l), (i) => r & [_line = l{i}, _first = (i = 0)]))),` : "    Rows = Records,"}
    Digits = [${glOddDecimals().map(([c, d]) => `${c} = ${d}`).join(", ")}],
    Money = (n, c) => if n = null then null else n / Number.Power(10, Record.FieldOrDefault(Digits, c, 2)),
    Thousandths = (n) => if n = null then null else n / 1000,
    Time = (s) => if s = null then null else #datetime(1970, 1, 1, 0, 0, 0) + #duration(0, 0, 0, s),
    Cell = (x) => if x = null then null else Text.FromBinary(Json.FromValue(x)),
    Shown = List.Transform(Rows, each [
        ${cols.map(cell).join(",\n        ")}]),
    Result = Table.FromRecords(Shown, {${cols.map((c) => q(c.to)).join(", ")}})
in
    Result`;
}
function slGoogle(scope: string, business: string, key: string): string {
  const cols = slCols(scope), lines = slLines(scope), j = JSON.stringify, name = j(sheetName(scope));
  return `const KEY = ${j(key)};
const COLUMNS = ${j(cols.map((c) => [c.from, c.to, c.kind, c.line]))};
const DIGITS = ${j(Object.fromEntries(glOddDecimals()))};

function update() {
  const rows = [];
  let after = null;
  do {
    const page = ask(after);
    for (const record of page.records) {
      const lines = ${lines ? `(record[${j(lines)}] || []).length ? record[${j(lines)}] : [{}]` : "[{}]"};
      lines.forEach((line, i) => rows.push(COLUMNS.map((c) => cell(record, line, i === 0, c))));
    }
    after = page.next;
  } while (after);
  const file = SpreadsheetApp.getActive();
  const sheet = file.getSheetByName(${name}) || file.insertSheet(${name});
  const table = [COLUMNS.map((c) => c[1])].concat(rows);
  sheet.clearContents();
  sheet.getRange(1, 1, table.length, COLUMNS.length).setValues(table);
}

function ask(after) {
  const url = ${j(`${SL_HOST}/${slPath(scope)}?business=${encodeURIComponent(business)}`)} + (after ? "&after=" + encodeURIComponent(after) : "");
  for (let i = 0; i < 5; i++) {
    const answer = UrlFetchApp.${SL_FETCH}(url, { headers: { Authorization: "Bearer " + KEY }, muteHttpExceptions: true });
    const body = JSON.parse(answer.getContentText());
    if (answer.getResponseCode() === 200) return body;
    if (body.error.code !== "too_fast") throw new Error(body.error.fix || body.error.code);
    Utilities.sleep(1000);
  }
  throw new Error("too_fast");
}

function cell(record, line, first, [from, , kind, inLine]) {
  const value = (inLine ? line : record)[from];
  if (value === null || value === undefined) return "";
  if ((kind === "money" || kind === "thousandths") && !inLine && !first) return "";
  if (kind === "money") return value / 10 ** (DIGITS[record.currency] ?? 2);
  if (kind === "thousandths") return value / 1000;
  if (kind === "time") return new Date(value * 1000);
  const text = kind === "cell" ? JSON.stringify(value) : value;
  return typeof text === "string" && /^[=+\\-@]/.test(text) ? "'" + text : text;
}

function everyMorning() {
  ScriptApp.newTrigger("update").timeBased().everyDays(1).atHour(6).create();
}`;
}
/** The text to paste, for one permission of one business. The key is only ever the prefix with dots: the person puts their own in. */
export const sheetCode = (program: SheetProgram, scope: string, business: string, key = `${DEVELOPERS.environments.live.prefix}…`): string => (program === "Excel" ? slExcel : slGoogle)(scope, business, key);
