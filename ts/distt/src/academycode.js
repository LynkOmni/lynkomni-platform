/** LynkAcademy's coding practice (build section 7, blueprint 78; catalog/academy.v1.json code): LynkOmni's own small runner for the basics
 *  of Python, inside the page. It knows only its own values: no files, no network, no page, no clock and no way out, and it stops
 *  by itself after most_steps. Never eval, never a script from anywhere. What it does not know it says plainly, with the line.
 *  tests: contract/vectors/academy-code.v1.json holds what real Python prints for the same programs. */
import { ACADEMY_RULES } from "./academy.generated.js";
const ACR = ACADEMY_RULES.code;
class AcStop extends Error {
    why;
    line;
    what;
    constructor(why, line, what = "") {
        super(why);
        this.why = why;
        this.line = line;
        this.what = what;
    }
}
class AcFloat {
    n;
    constructor(n) {
        this.n = n;
    }
}
class AcDict {
    m = new Map();
}
class AcTuple {
    v;
    constructor(v) {
        this.v = v;
    }
}
class AcFn {
    name;
    args;
    less;
    body;
    constructor(name, args, less, body) {
        this.name = name;
        this.args = args;
        this.less = less;
        this.body = body;
    }
}
const AC_KEYS = new Set(["if", "elif", "else", "while", "for", "in", "not", "and", "or", "def", "return", "break", "continue", "pass", "True", "False", "None", "is"]);
const AC_UNKNOWN = new Set(["import", "from", "class", "with", "try", "except", "raise", "lambda", "yield", "async", "await", "global", "nonlocal", "del", "assert", "exec", "eval", "open", "__import__"]);
const AC_OPS = ["**=", "//=", "**", "//", "==", "!=", "<=", ">=", "+=", "-=", "*=", "/=", "%=", "+", "-", "*", "/", "%", "<", ">", "=", "(", ")", "[", "]", "{", "}", ",", ":", "."];
function acTokens(src) {
    const out = [], stack = [0];
    let deep = 0;
    src.replace(/\r\n?/g, "\n").split("\n").forEach((raw, i) => {
        const line = i + 1;
        let p = 0;
        if (deep === 0) {
            if (/^\s*(#.*)?$/.test(raw))
                return;
            const lead = /^[ \t]*/.exec(raw)[0];
            if (lead.includes("\t") && lead.includes(" "))
                throw new AcStop("indent", line);
            const w = lead.length;
            p = w;
            if (w > stack[stack.length - 1]) {
                stack.push(w);
                out.push({ k: "in", v: "", line });
            }
            while (w < stack[stack.length - 1]) {
                stack.pop();
                out.push({ k: "out", v: "", line });
            }
            if (w !== stack[stack.length - 1])
                throw new AcStop("indent", line);
        }
        while (p < raw.length) {
            const c = raw[p];
            if (c === " " || c === "\t") {
                p += 1;
                continue;
            }
            if (c === "#")
                break;
            let m = /^(?:\d[\d_]*\.\d*|\.\d+|\d[\d_]*)(?:e[+-]?\d+)?/i.exec(raw.slice(p));
            if (m) {
                out.push({ k: "n", v: m[0].replace(/_/g, ""), line });
                p += m[0].length;
                continue;
            }
            m = /^(f?)(["'])/.exec(raw.slice(p));
            if (m) {
                let q = p + m[0].length, s = "";
                for (;;) {
                    if (q >= raw.length)
                        throw new AcStop("words", line, m[2]);
                    const ch = raw[q];
                    if (ch === m[2])
                        break;
                    if (ch === "\\" && q + 1 < raw.length) {
                        const e = raw[q + 1];
                        s += e === "n" ? "\n" : e === "t" ? "\t" : e === "\\" || e === "'" || e === '"' ? e : `\\${e}`;
                        q += 2;
                    }
                    else {
                        s += ch;
                        q += 1;
                    }
                }
                out.push({ k: m[1] ? "f" : "s", v: s, line });
                p = q + 1;
                continue;
            }
            m = /^[\p{L}_][\p{L}\p{M}\p{N}_]*/u.exec(raw.slice(p));
            if (m) {
                if (AC_UNKNOWN.has(m[0]))
                    throw new AcStop("unknown", line, m[0]);
                out.push({ k: "id", v: m[0], line });
                p += m[0].length;
                continue;
            }
            const op = AC_OPS.find((o) => raw.startsWith(o, p));
            if (!op)
                throw new AcStop("words", line, c);
            if ("([{".includes(op))
                deep += 1;
            else if (")]}".includes(op))
                deep = Math.max(0, deep - 1);
            out.push({ k: "op", v: op, line });
            p += op.length;
        }
        if (deep === 0)
            out.push({ k: "nl", v: "", line });
    });
    const last = out.length ? out[out.length - 1].line : 1;
    if (deep)
        throw new AcStop("words", last, ")");
    while (stack.length > 1) {
        stack.pop();
        out.push({ k: "out", v: "", line: last });
    }
    out.push({ k: "end", v: "", line: last });
    return out;
}
class AcParser {
    k;
    p = 0;
    deep = 0;
    constructor(k) {
        this.k = k;
    }
    get c() { return this.k[this.p]; }
    bad() { throw new AcStop(this.c.k === "in" || this.c.k === "out" ? "indent" : "words", this.c.line, this.c.v); }
    is(v) { return (this.c.k === "op" || this.c.k === "id") && this.c.v === v; }
    eat(v) { if (this.is(v)) {
        this.p += 1;
        return true;
    } return false; }
    need(v) { if (!this.eat(v))
        this.bad(); }
    name() { if (this.c.k !== "id" || AC_KEYS.has(this.c.v))
        this.bad(); return this.k[this.p++].v; }
    program() { const out = []; while (this.c.k !== "end")
        out.push(this.stmt()); return out; }
    block() {
        this.need(":");
        if (this.c.k !== "nl")
            return [this.simple()];
        this.p += 1;
        if (this.c.k !== "in")
            throw new AcStop("indent", this.c.line);
        this.p += 1;
        const out = [];
        while (this.c.k !== "out" && this.c.k !== "end")
            out.push(this.stmt());
        if (this.c.k === "out")
            this.p += 1;
        return out;
    }
    stmt() {
        const line = this.c.line;
        if (this.eat("if")) {
            const arms = [[this.ex(), this.block()]];
            let other = [];
            while (this.eat("elif"))
                arms.push([this.ex(), this.block()]);
            if (this.eat("else"))
                other = this.block();
            return { t: "if", line, arms, other };
        }
        if (this.eat("while"))
            return { t: "while", line, test: this.ex(), body: this.block() };
        if (this.eat("for")) {
            const to = [this.name()];
            while (this.eat(","))
                to.push(this.name());
            this.need("in");
            return { t: "for", line, to, over: this.list(), body: this.block() };
        }
        if (this.eat("def")) {
            const name = this.name(), args = [], less = [];
            this.need("(");
            while (!this.eat(")")) {
                args.push(this.name());
                if (this.eat("="))
                    less.push(this.ex());
                else if (less.length)
                    this.bad();
                if (!this.eat(",") && !this.is(")"))
                    this.bad();
            }
            return { t: "def", line, name, args, less, body: this.block() };
        }
        return this.simple();
    }
    simple() {
        const line = this.c.line;
        let s;
        if (this.eat("return"))
            s = { t: "return", line, v: this.c.k === "nl" || this.c.k === "end" ? null : this.list() };
        else if (this.eat("break"))
            s = { t: "break", line };
        else if (this.eat("continue"))
            s = { t: "continue", line };
        else if (this.eat("pass"))
            s = { t: "pass", line };
        else {
            const a = this.list(), op = this.c.k === "op" ? this.c.v : "";
            if (op === "=") {
                const to = [a];
                while (this.eat("="))
                    to.push(this.list());
                const v = to.pop();
                to.forEach((x) => this.target(x));
                s = { t: "set", line, to, v };
            }
            else if (/^(\+|-|\*|\/|%|\*\*|\/\/)=$/.test(op)) {
                this.p += 1;
                if (a.t === "tuple")
                    this.bad();
                this.target(a);
                s = { t: "aug", line, to: a, op: op.slice(0, -1), v: this.list() };
            }
            else
                s = { t: "ex", line, v: a };
        }
        if (this.c.k !== "nl" && this.c.k !== "end")
            this.bad();
        if (this.c.k === "nl")
            this.p += 1;
        return s;
    }
    target(x) { if (x.t === "tuple")
        x.v.forEach((y) => this.target(y));
    else if (x.t !== "name" && x.t !== "at")
        throw new AcStop("words", x.line, "="); }
    list() { const line = this.c.line, a = this.ex(); if (!this.is(","))
        return a; const v = [a]; while (this.eat(",")) {
        if (this.c.k === "nl" || ["=", ":", ")", "]"].some((o) => this.is(o)))
            break;
        v.push(this.ex());
    } return { t: "tuple", line, v }; }
    ex() {
        if (++this.deep > ACR.most_depth)
            throw new AcStop("too_deep", this.c.line);
        const line = this.c.line;
        let a = this.or();
        if (this.eat("if")) {
            const test = this.or();
            this.need("else");
            a = { t: "pick", line, a, test, b: this.ex() };
        }
        this.deep -= 1;
        return a;
    }
    or() { let a = this.and(); while (this.is("or")) {
        const line = this.c.line;
        this.p += 1;
        a = { t: "or", line, a, b: this.and() };
    } return a; }
    and() { let a = this.not(); while (this.is("and")) {
        const line = this.c.line;
        this.p += 1;
        a = { t: "and", line, a, b: this.not() };
    } return a; }
    not() { const line = this.c.line; return this.eat("not") ? { t: "not", line, a: this.not() } : this.cmp(); }
    cmp() {
        const a = this.add(), line = this.c.line, rest = [];
        for (;;) {
            let op = "";
            for (const o of ["==", "!=", "<=", ">=", "<", ">"])
                if (this.is(o))
                    op = o;
            if (op)
                this.p += 1;
            else if (this.eat("in"))
                op = "in";
            else if (this.is("not") && this.k[this.p + 1]?.v === "in") {
                this.p += 2;
                op = "not in";
            }
            else if (this.eat("is"))
                op = this.eat("not") ? "is not" : "is";
            else
                break;
            rest.push([op, this.add()]);
        }
        return rest.length ? { t: "cmp", line, a, rest } : a;
    }
    add() { let a = this.mul(); while (this.is("+") || this.is("-")) {
        const { line, v } = this.k[this.p++];
        a = { t: "bin", line, op: v, a, b: this.mul() };
    } return a; }
    mul() { let a = this.neg(); while (["*", "/", "%", "//"].some((o) => this.is(o))) {
        const { line, v } = this.k[this.p++];
        a = { t: "bin", line, op: v, a, b: this.neg() };
    } return a; }
    neg() { const line = this.c.line; if (this.eat("-"))
        return { t: "neg", line, a: this.neg() }; if (this.eat("+"))
        return this.neg(); return this.pow(); }
    pow() { const a = this.post(); if (!this.is("**"))
        return a; const line = this.c.line; this.p += 1; return { t: "bin", line, op: "**", a, b: this.neg() }; }
    post() {
        let a = this.atom();
        for (;;) {
            const line = this.c.line;
            if (this.eat("(")) {
                const args = [], named = [];
                while (!this.eat(")")) {
                    if (this.c.k === "id" && this.k[this.p + 1]?.v === "=" && this.k[this.p + 1]?.k === "op") {
                        const n = this.name();
                        this.need("=");
                        named.push([n, this.ex()]);
                    }
                    else
                        args.push(this.ex());
                    if (!this.eat(",") && !this.is(")"))
                        this.bad();
                }
                a = { t: "call", line, f: a, args, named };
            }
            else if (this.eat("[")) {
                let from = null, to = null, step = null, cut = false;
                if (!this.is(":"))
                    from = this.list();
                if (this.eat(":")) {
                    cut = true;
                    if (!this.is("]") && !this.is(":"))
                        to = this.ex();
                    if (this.eat(":") && !this.is("]"))
                        step = this.ex();
                }
                this.need("]");
                a = cut ? { t: "cut", line, a, from, to, step } : { t: "at", line, a, i: from };
            }
            else if (this.eat("."))
                a = { t: "dot", line, a, name: this.name() };
            else
                return a;
        }
    }
    atom() {
        const { k, v, line } = this.c;
        if (k === "n") {
            this.p += 1;
            return { t: "lit", line, v: /[.e]/i.test(v) ? new AcFloat(Number(v)) : BigInt(v) };
        }
        if (k === "s" || k === "f") {
            const parts = [];
            while (this.c.k === "s" || this.c.k === "f") {
                const c = this.k[this.p++];
                if (c.k === "s")
                    parts.push({ t: "lit", line, v: c.v });
                else
                    parts.push(...this.fstring(c));
            }
            return parts.length === 1 && parts[0].t === "lit" ? parts[0] : { t: "join", line, parts };
        }
        if (this.eat("(")) {
            if (this.eat(")"))
                return { t: "tuple", line, v: [] };
            const a = this.list();
            this.need(")");
            return a;
        }
        if (this.eat("[")) {
            if (this.eat("]"))
                return { t: "list", line, v: [] };
            const a = this.ex();
            if (this.eat("for")) {
                const to = [this.name()];
                while (this.eat(","))
                    to.push(this.name());
                this.need("in");
                const over = this.or(), tests = [];
                while (this.eat("if"))
                    tests.push(this.or());
                this.need("]");
                return { t: "each", line, a, to, over, tests };
            }
            const v = [a];
            while (this.eat(",")) {
                if (this.is("]"))
                    break;
                v.push(this.ex());
            }
            this.need("]");
            return { t: "list", line, v };
        }
        if (this.eat("{")) {
            const v = [];
            while (!this.eat("}")) {
                const key = this.ex();
                this.need(":");
                v.push([key, this.ex()]);
                if (!this.eat(",") && !this.is("}"))
                    this.bad();
            }
            return { t: "dict", line, v };
        }
        if (k === "id") {
            if (this.eat("True"))
                return { t: "lit", line, v: true };
            if (this.eat("False"))
                return { t: "lit", line, v: false };
            if (this.eat("None"))
                return { t: "lit", line, v: null };
            return { t: "name", line, v: this.name() };
        }
        return this.bad();
    }
    fstring(c) {
        const out = [];
        let s = "", i = 0;
        while (i < c.v.length) {
            const ch = c.v[i];
            if ((ch === "{" || ch === "}") && c.v[i + 1] === ch) {
                s += ch;
                i += 2;
                continue;
            }
            if (ch === "}")
                throw new AcStop("words", c.line, "}");
            if (ch !== "{") {
                s += ch;
                i += 1;
                continue;
            }
            const end = c.v.indexOf("}", i);
            if (end < 0)
                throw new AcStop("words", c.line, "{");
            const inside = c.v.slice(i + 1, end), at = inside.lastIndexOf(":"), spec = at >= 0 && /^:(,|\.\d+f|,?\.\d+f|0?\d+d?)$/.test(inside.slice(at)) ? inside.slice(at + 1) : null;
            if (s) {
                out.push({ t: "lit", line: c.line, v: s });
                s = "";
            }
            const p = new AcParser(acTokens(spec === null ? inside : inside.slice(0, at)).map((x) => ({ ...x, line: c.line })));
            const a = p.list();
            if (p.c.k !== "nl")
                throw new AcStop("words", c.line, p.c.v);
            out.push({ t: "show", line: c.line, a, spec });
            i = end + 1;
        }
        if (s || !out.length)
            out.push({ t: "lit", line: c.line, v: s });
        return out;
    }
}
const AC_FNS = new Set(["print", "len", "range", "input", "int", "float", "str", "bool", "list", "abs", "min", "max", "sum", "round", "sorted", "enumerate", "zip", "type"]);
class AcSignal {
    k;
    v;
    constructor(k, v = null) {
        this.k = k;
        this.v = v;
    }
}
const acNum = (v) => typeof v === "bigint" || typeof v === "boolean" || v instanceof AcFloat;
const acF = (v) => (v instanceof AcFloat ? v.n : typeof v === "boolean" ? Number(v) : Number(v));
const acI = (v) => (typeof v === "boolean" ? BigInt(v) : v);
const acTrue = (v) => (v === null ? false : typeof v === "boolean" ? v : typeof v === "bigint" ? v !== 0n : v instanceof AcFloat ? v.n !== 0 : typeof v === "string" ? v !== "" : Array.isArray(v) ? v.length > 0 : v instanceof AcTuple ? v.v.length > 0 : v instanceof AcDict ? v.m.size > 0 : true);
function acFloatText(n) {
    if (Number.isNaN(n))
        return "nan";
    if (!Number.isFinite(n))
        return n > 0 ? "inf" : "-inf";
    if (Object.is(n, -0))
        return "-0.0";
    const a = Math.abs(n);
    if (a !== 0 && (a >= 1e16 || a < 1e-4)) {
        const [m, e] = n.toExponential().split("e"), x = Number(e);
        return `${m}e${x < 0 ? "-" : "+"}${String(Math.abs(x)).padStart(2, "0")}`;
    }
    const s = String(n);
    return /[.e]/.test(s) ? s : `${s}.0`;
}
class AcMachine {
    typed;
    out = "";
    steps = 0;
    depth = 0;
    seen = 0;
    glob = new Map();
    constructor(typed) {
        this.typed = typed;
    }
    tick(line) { if (++this.steps > ACR.most_steps)
        throw new AcStop("too_long", line); }
    room(n, line) { if (n > ACR.most_items)
        throw new AcStop("too_much", line); }
    text(v, line, inside = false, deep = 0) {
        if (deep > 20)
            throw new AcStop("too_deep", line);
        this.tick(line);
        if (typeof v === "string")
            return inside ? (v.includes("'") && !v.includes('"') ? `"${v.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/\t/g, "\\t")}"` : `'${v.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/\t/g, "\\t").replace(/'/g, "\\'")}'`) : v;
        if (v === null)
            return "None";
        if (v === true)
            return "True";
        if (v === false)
            return "False";
        if (typeof v === "bigint")
            return v.toString();
        if (v instanceof AcFloat)
            return acFloatText(v.n);
        if (Array.isArray(v))
            return `[${v.map((x) => this.text(x, line, true, deep + 1)).join(", ")}]`;
        if (v instanceof AcTuple)
            return `(${v.v.map((x) => this.text(x, line, true, deep + 1)).join(", ")}${v.v.length === 1 ? "," : ""})`;
        if (v instanceof AcDict)
            return `{${[...v.m.values()].map(([k, x]) => `${this.text(k, line, true, deep + 1)}: ${this.text(x, line, true, deep + 1)}`).join(", ")}}`;
        return `<function ${v instanceof AcFn ? v.name : v.b}>`;
    }
    key(v, line) { if (typeof v === "string")
        return `s${v}`; if (acNum(v)) {
        const n = acF(v);
        return v instanceof AcFloat && !Number.isInteger(n) ? `f${n}` : `n${v instanceof AcFloat ? BigInt(n) : acI(v)}`;
    } if (v === null)
        return "0"; if (v instanceof AcTuple)
        return `t${JSON.stringify(v.v.map((x) => this.key(x, line)))}`; throw new AcStop("kind", line); }
    same(a, b, line) {
        this.tick(line);
        if (acNum(a) && acNum(b))
            return a instanceof AcFloat || b instanceof AcFloat ? acF(a) === acF(b) : acI(a) === acI(b);
        const la = Array.isArray(a) ? a : null, lb = Array.isArray(b) ? b : null, ta = a instanceof AcTuple ? a.v : null, tb = b instanceof AcTuple ? b.v : null, x = la && lb ? [la, lb] : ta && tb ? [ta, tb] : null;
        if (x)
            return x[0].length === x[1].length && x[0].every((v, i) => this.same(v, x[1][i], line));
        if (a instanceof AcDict && b instanceof AcDict)
            return a.m.size === b.m.size && [...a.m].every(([k, v]) => b.m.has(k) && this.same(v[1], b.m.get(k)[1], line));
        return a === b;
    }
    less(a, b, line) {
        this.tick(line);
        if (acNum(a) && acNum(b)) {
            if (a instanceof AcFloat || b instanceof AcFloat)
                return Math.sign(acF(a) - acF(b));
            const x = acI(a), y = acI(b);
            return x < y ? -1 : x > y ? 1 : 0;
        }
        if (typeof a === "string" && typeof b === "string") {
            const x = [...a], y = [...b];
            for (let i = 0; i < x.length && i < y.length; i++)
                if (x[i] !== y[i])
                    return x[i].codePointAt(0) < y[i].codePointAt(0) ? -1 : 1;
            return Math.sign(x.length - y.length);
        }
        const x = Array.isArray(a) && Array.isArray(b) ? [a, b] : a instanceof AcTuple && b instanceof AcTuple ? [a.v, b.v] : null;
        if (x) {
            const [p, q] = x;
            for (let i = 0; i < p.length && i < q.length; i++)
                if (!this.same(p[i], q[i], line))
                    return this.less(p[i], q[i], line);
            return Math.sign(p.length - q.length);
        }
        throw new AcStop("kind", line);
    }
    bin(op, a, b, line) {
        if (acNum(a) && acNum(b)) {
            if (op === "/") {
                if (acF(b) === 0)
                    throw new AcStop("zero", line);
                return new AcFloat(acF(a) / acF(b));
            }
            if (a instanceof AcFloat || b instanceof AcFloat || (op === "**" && acI(b) < 0n)) {
                const x = acF(a), y = acF(b);
                if ((op === "//" || op === "%") && y === 0)
                    throw new AcStop("zero", line);
                if (op === "**" && x === 0 && y < 0)
                    throw new AcStop("zero", line);
                const mod = () => { let r = x % y; if (r !== 0 && r < 0 !== y < 0)
                    r += y; return r === 0 ? (y < 0 ? -0 : 0) : r; };
                return new AcFloat(op === "+" ? x + y : op === "-" ? x - y : op === "*" ? x * y : op === "**" ? x ** y : op === "%" ? mod() : Math.round((x - mod()) / y));
            }
            const x = acI(a), y = acI(b), bits = (n) => n.toString(16).length * 4;
            if (op === "+")
                return x + y;
            if (op === "-")
                return x - y;
            if (op === "*") {
                this.room((bits(x) + bits(y)) / 8, line);
                return x * y;
            }
            if (op === "**") {
                if (y > 100000n || bits(x) * Number(y) > ACR.most_items * 8) {
                    if (x !== 0n && x !== 1n && x !== -1n)
                        throw new AcStop("too_much", line);
                }
                return x === 1n || y === 0n ? 1n : x === 0n ? 0n : x === -1n ? (y % 2n ? -1n : 1n) : x ** y;
            }
            if (y === 0n)
                throw new AcStop("zero", line);
            const q = x / y, r = x % y, down = r !== 0n && r < 0n !== y < 0n;
            return op === "%" ? (down ? r + y : r) : down ? q - 1n : q;
        }
        if (op === "+") {
            if (typeof a === "string" && typeof b === "string") {
                this.room(a.length + b.length, line);
                return a + b;
            }
            if (Array.isArray(a) && Array.isArray(b)) {
                this.room(a.length + b.length, line);
                return [...a, ...b];
            }
            if (a instanceof AcTuple && b instanceof AcTuple)
                return new AcTuple([...a.v, ...b.v]);
        }
        if (op === "*") {
            const [s, n] = typeof a === "bigint" ? [b, a] : [a, b];
            if (typeof n === "bigint" && (typeof s === "string" || Array.isArray(s))) {
                const k = n < 0n ? 0 : Number(n);
                this.room(s.length * k, line);
                if (typeof s === "string")
                    return s.repeat(k);
                const o = [];
                for (let i = 0; i < k; i++)
                    o.push(...s);
                return o;
            }
        }
        throw new AcStop("kind", line, op);
    }
    each(v, line) { if (typeof v === "string")
        return [...v]; if (Array.isArray(v))
        return v; if (v instanceof AcTuple)
        return v.v; if (v instanceof AcDict)
        return [...v.m.values()].map((x) => x[0]); throw new AcStop("kind", line); }
    index(v, n, line) { if (typeof v !== "bigint")
        throw new AcStop("kind", line); const i = v < 0n ? Number(v) + n : Number(v); if (i < 0 || i >= n)
        throw new AcStop("index", line); return i; }
    bind(to, v, env, line) {
        if (typeof to === "string") {
            env.set(to, v);
            return;
        }
        if (to.t === "name")
            env.set(to.v, v);
        else if (to.t === "tuple") {
            const t = to.v, x = this.each(v, line);
            if (x.length !== t.length)
                throw new AcStop("value", line);
            const c = [...x];
            t.forEach((y, i) => this.bind(y, c[i], env, line));
        }
        else {
            const a = this.ev(to.a, env), i = this.ev(to.i, env);
            if (Array.isArray(a))
                a[this.index(i, a.length, line)] = v;
            else if (a instanceof AcDict) {
                a.m.set(this.key(i, line), [a.m.get(this.key(i, line))?.[0] ?? i, v]);
                this.room(a.m.size, line);
            }
            else
                throw new AcStop("kind", line);
        }
    }
    bindAll(to, v, env, line) { if (to.length === 1) {
        env.set(to[0], v);
        return;
    } const x = this.each(v, line); if (x.length !== to.length)
        throw new AcStop("value", line); to.forEach((n, i) => env.set(n, x[i])); }
    run(body, env) {
        for (const s of body) {
            this.tick(s.line);
            switch (s.t) {
                case "ex":
                    this.ev(s.v, env);
                    break;
                case "set": {
                    const v = this.ev(s.v, env);
                    for (const x of s.to)
                        this.bind(x, v, env, s.line);
                    break;
                }
                case "aug": {
                    const to = s.to, a = this.ev(to, env), b = this.ev(s.v, env);
                    if (s.op === "+" && Array.isArray(a)) {
                        const more = this.each(b, s.line);
                        this.room(a.length + more.length, s.line);
                        a.push(...more);
                    }
                    else
                        this.bind(to, this.bin(s.op, a, b, s.line), env, s.line);
                    break;
                }
                case "def":
                    env.set(s.name, new AcFn(s.name, s.args, s.less.map((x) => this.ev(x, env)), s.body));
                    break;
                case "return": return new AcSignal("return", s.v ? this.ev(s.v, env) : null);
                case "break": return new AcSignal("break");
                case "continue": return new AcSignal("continue");
                case "if": {
                    let done = false;
                    for (const [test, arm] of s.arms)
                        if (acTrue(this.ev(test, env))) {
                            const r = this.run(arm, env);
                            if (r)
                                return r;
                            done = true;
                            break;
                        }
                    if (!done) {
                        const r = this.run(s.other, env);
                        if (r)
                            return r;
                    }
                    break;
                }
                case "while":
                    while (acTrue(this.ev(s.test, env))) {
                        this.tick(s.line);
                        const r = this.run(s.body, env);
                        if (r?.k === "break")
                            break;
                        if (r?.k === "return")
                            return r;
                    }
                    break;
                case "for": {
                    const over = this.ev(s.over, env), x = this.each(over, s.line);
                    for (let i = 0; i < x.length; i++) {
                        this.tick(s.line);
                        this.bindAll(s.to, x[i], env, s.line);
                        const r = this.run(s.body, env);
                        if (r?.k === "break")
                            break;
                        if (r?.k === "return")
                            return r;
                    }
                    break;
                }
            }
        }
        return null;
    }
    ev(e, env) {
        this.tick(e.line);
        const L = e.line, get = (k) => this.ev(e[k], env);
        switch (e.t) {
            case "lit": return e.v;
            case "name": {
                const n = e.v;
                if (env.has(n))
                    return env.get(n);
                if (this.glob.has(n))
                    return this.glob.get(n);
                if (AC_FNS.has(n))
                    return { b: n };
                throw new AcStop("name", L, n);
            }
            case "list": return e.v.map((x) => this.ev(x, env));
            case "tuple": return new AcTuple(e.v.map((x) => this.ev(x, env)));
            case "dict": {
                const d = new AcDict();
                for (const [k, v] of e.v) {
                    const key = this.ev(k, env);
                    d.m.set(this.key(key, L), [key, this.ev(v, env)]);
                }
                return d;
            }
            case "join": {
                const s = e.parts.map((p) => this.text(this.ev(p, env), L)).join("");
                this.room(s.length, L);
                return s;
            }
            case "show": return this.format(get("a"), e.spec, L);
            case "each": {
                const inner = new Map(env), out = [];
                for (const x of this.each(get("over"), L)) {
                    this.tick(L);
                    this.bindAll(e.to, x, inner, L);
                    if (e.tests.every((t) => acTrue(this.ev(t, inner))))
                        out.push(this.ev(e.a, inner));
                    this.room(out.length, L);
                }
                return out;
            }
            case "pick": return acTrue(get("test")) ? get("a") : get("b");
            case "or": {
                const a = get("a");
                return acTrue(a) ? a : get("b");
            }
            case "and": {
                const a = get("a");
                return acTrue(a) ? get("b") : a;
            }
            case "not": return !acTrue(get("a"));
            case "neg": {
                const a = get("a");
                if (a instanceof AcFloat)
                    return new AcFloat(-a.n);
                if (acNum(a))
                    return -acI(a);
                throw new AcStop("kind", L, "-");
            }
            case "bin": return this.bin(e.op, get("a"), get("b"), L);
            case "cmp": {
                let a = get("a");
                for (const [op, x] of e.rest) {
                    const b = this.ev(x, env);
                    if (!this.test(op, a, b, L))
                        return false;
                    a = b;
                }
                return true;
            }
            case "at": {
                const a = get("a"), i = get("i");
                if (a instanceof AcDict) {
                    const v = a.m.get(this.key(i, L));
                    if (!v)
                        throw new AcStop("key", L, this.text(i, L, true));
                    return v[1];
                }
                if (typeof a === "string") {
                    const c = [...a];
                    return c[this.index(i, c.length, L)];
                }
                const x = Array.isArray(a) ? a : a instanceof AcTuple ? a.v : null;
                if (!x)
                    throw new AcStop("kind", L);
                return x[this.index(i, x.length, L)];
            }
            case "cut": return this.cut(get("a"), e.from ? get("from") : null, e.to ? get("to") : null, e.step ? get("step") : null, L);
            case "dot":
                get("a");
                throw new AcStop("unknown", L, e.name);
            case "call": return this.call(e, env);
        }
        throw new AcStop("words", L);
    }
    test(op, a, b, L) {
        if (op === "==")
            return this.same(a, b, L);
        if (op === "!=")
            return !this.same(a, b, L);
        if (op === "is" || op === "is not") {
            const s = a === b;
            return op === "is" ? s : !s;
        }
        if (op === "in" || op === "not in") {
            let has;
            if (typeof b === "string") {
                if (typeof a !== "string")
                    throw new AcStop("kind", L);
                has = b.includes(a);
            }
            else if (b instanceof AcDict)
                has = b.m.has(this.key(a, L));
            else
                has = this.each(b, L).some((x) => this.same(a, x, L));
            return op === "in" ? has : !has;
        }
        const c = this.less(a, b, L);
        return op === "<" ? c < 0 : op === ">" ? c > 0 : op === "<=" ? c <= 0 : c >= 0;
    }
    cut(a, f, t, st, L) {
        const x = typeof a === "string" ? [...a] : Array.isArray(a) ? a : a instanceof AcTuple ? a.v : null;
        if (!x)
            throw new AcStop("kind", L);
        const n = x.length, s = st === null ? 1 : Number(acI(st));
        if (s === 0)
            throw new AcStop("value", L);
        const at = (v, d) => { if (v === null)
            return d; if (typeof v !== "bigint")
            throw new AcStop("kind", L); let i = v < -1000000n ? -1000000 : v > 1000000n ? 1000000 : Number(v); if (i < 0)
            i += n; return s > 0 ? Math.min(Math.max(i, 0), n) : Math.min(Math.max(i, -1), n - 1); };
        const out = [];
        for (let i = at(f, s > 0 ? 0 : n - 1), e = at(t, s > 0 ? n : -1); s > 0 ? i < e : i > e; i += s)
            out.push(x[i]);
        return typeof a === "string" ? out.join("") : Array.isArray(a) ? out : new AcTuple(out);
    }
    /** A number to so many places, rounded on its exact value with halves to the even digit, the way Python does. */
    fixed(n, places) {
        if (!Number.isFinite(n))
            return acFloatText(n);
        let top = Math.abs(n), down = 1n;
        while (!Number.isInteger(top)) {
            top *= 2;
            down *= 2n;
        }
        const scaled = BigInt(top) * 10n ** BigInt(places), q = scaled / down, r = (scaled % down) * 2n, up = r > down || (r === down && q % 2n === 1n) ? q + 1n : q, s = up.toString().padStart(places + 1, "0");
        return `${n < 0 || Object.is(n, -0) ? "-" : ""}${places ? `${s.slice(0, -places)}.${s.slice(-places)}` : s}`;
    }
    format(v, spec, L) {
        if (spec === null)
            return this.text(v, L);
        const group = spec.startsWith(","), m = /\.(\d+)f$/.exec(spec), w = /^(0?)(\d+)d?$/.exec(spec);
        if (!acNum(v)) {
            if (w && typeof v === "string" && !spec.endsWith("d"))
                return v.padEnd(Number(w[2]));
            throw new AcStop("kind", L);
        }
        if (m && Number(m[1]) > 50)
            throw new AcStop("too_much", L);
        let s = m ? this.fixed(acF(v), Number(m[1])) : this.text(v instanceof AcFloat ? v : acI(v), L);
        if (group) {
            const [i, f] = s.split(".");
            s = i.replace(/\B(?=(\d{3})+$)/g, ",") + (f === undefined ? "" : `.${f}`);
        }
        if (w) {
            const n = Number(w[2]);
            this.room(n, L);
            s = w[1] ? (s.startsWith("-") ? `-${s.slice(1).padStart(n - 1, "0")}` : s.padStart(n, "0")) : s.padStart(n);
        }
        return s;
    }
    call(e, env) {
        const L = e.line, f = e.f, args = e.args.map((x) => this.ev(x, env)), named = new Map(e.named.map(([k, x]) => [k, this.ev(x, env)]));
        if (f.t === "dot")
            return this.method(this.ev(f.a, env), f.name, args, named, L);
        const fn = this.ev(f, env);
        if (fn instanceof AcFn) {
            if (this.depth >= ACR.most_depth)
                throw new AcStop("too_deep", L);
            const mine = new Map();
            if (args.length > fn.args.length)
                throw new AcStop("value", L, fn.name);
            fn.args.forEach((n, i) => { const d = i - (fn.args.length - fn.less.length); if (i < args.length)
                mine.set(n, args[i]);
            else if (named.has(n))
                mine.set(n, named.get(n));
            else if (d >= 0)
                mine.set(n, fn.less[d]);
            else
                throw new AcStop("value", L, fn.name); });
            for (const n of named.keys())
                if (!fn.args.includes(n))
                    throw new AcStop("value", L, n);
            this.depth += 1;
            const r = this.run(fn.body, mine);
            this.depth -= 1;
            return r?.k === "return" ? r.v : null;
        }
        if (fn && typeof fn === "object" && "b" in fn)
            return this.builtin(fn.b, args, named, L);
        throw new AcStop("kind", L);
    }
    sort(x, named, L) { if (named.has("key"))
        throw new AcStop("unknown", L, "key"); const down = acTrue(named.get("reverse") ?? false), o = x.map((v, i) => ({ v, i })); o.sort((a, b) => { const c = this.less(a.v, b.v, L); return (down ? -c : c) || a.i - b.i; }); return o.map((y) => y.v); }
    builtin(n, a, named, L) {
        const one = a[0], need = (lo, hi = lo) => { if (a.length < lo || a.length > hi)
            throw new AcStop("value", L, n); };
        switch (n) {
            case "print": {
                const sep = named.get("sep") ?? " ", end = named.get("end") ?? "\n";
                this.out += a.map((x) => this.text(x, L)).join(this.text(sep, L)) + this.text(end, L);
                if (this.out.length > ACR.most_letters)
                    throw new AcStop("too_much", L);
                return null;
            }
            case "input": {
                need(0, 1);
                if (a.length)
                    this.out += this.text(one, L);
                if (this.seen >= this.typed.length)
                    throw new AcStop("value", L, "input");
                return this.typed[this.seen++];
            }
            case "len":
                need(1);
                if (acNum(one) || one === null)
                    throw new AcStop("kind", L);
                return BigInt(this.each(one, L).length);
            case "range": {
                need(1, 3);
                if (a.some((x) => typeof x !== "bigint"))
                    throw new AcStop("kind", L);
                const [f, t] = a.length === 1 ? [0n, a[0]] : [a[0], a[1]], s = a[2] ?? 1n;
                if (s === 0n)
                    throw new AcStop("value", L);
                const count = s > 0n ? (t - f + s - 1n) / s : (f - t - s - 1n) / -s;
                this.room(count > 1n << 40n ? 1 << 30 : Number(count), L);
                const out = [];
                for (let i = f; s > 0n ? i < t : i > t; i += s)
                    out.push(i);
                return out;
            }
            case "int": {
                need(1);
                if (one instanceof AcFloat) {
                    if (!Number.isFinite(one.n))
                        throw new AcStop("value", L);
                    return BigInt(Math.trunc(one.n));
                }
                if (acNum(one))
                    return acI(one);
                if (typeof one === "string") {
                    if (!/^\s*[+-]?\d+\s*$/.test(one))
                        throw new AcStop("value", L, this.text(one, L, true));
                    return BigInt(one.trim().replace(/^\+/, ""));
                }
                throw new AcStop("kind", L);
            }
            case "float": {
                need(1);
                if (acNum(one))
                    return new AcFloat(acF(one));
                if (typeof one === "string") {
                    if (!/^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*$/i.test(one))
                        throw new AcStop("value", L, this.text(one, L, true));
                    return new AcFloat(Number(one));
                }
                throw new AcStop("kind", L);
            }
            case "str":
                need(0, 1);
                return a.length ? this.text(one, L) : "";
            case "bool":
                need(0, 1);
                return a.length ? acTrue(one) : false;
            case "list":
                need(0, 1);
                return a.length ? [...this.each(one, L)] : [];
            case "abs":
                need(1);
                if (one instanceof AcFloat)
                    return new AcFloat(Math.abs(one.n));
                if (acNum(one)) {
                    const x = acI(one);
                    return x < 0n ? -x : x;
                }
                throw new AcStop("kind", L);
            case "min":
            case "max": {
                const x = a.length === 1 ? this.each(one, L) : a;
                if (!x.length)
                    throw new AcStop("value", L, n);
                return x.reduce((m, v) => { const c = this.less(v, m, L); return (n === "min" ? c < 0 : c > 0) ? v : m; });
            }
            case "sum":
                need(1, 2);
                return this.each(one, L).reduce((m, v) => { if (!acNum(v))
                    throw new AcStop("kind", L); return this.bin("+", m, v, L); }, a[1] ?? 0n);
            case "round": {
                need(1, 2);
                if (!acNum(one))
                    throw new AcStop("kind", L);
                const p = a.length > 1 && a[1] !== null ? Number(acI(a[1])) : null;
                if (!(one instanceof AcFloat)) {
                    if (p !== null && p < 0)
                        throw new AcStop("unknown", L, "round");
                    return acI(one);
                }
                if (p === null)
                    return BigInt(this.fixed(one.n, 0));
                if (p < 0 || p > 50)
                    throw new AcStop("unknown", L, "round");
                return new AcFloat(Number(this.fixed(one.n, p)));
            }
            case "sorted":
                need(1);
                return this.sort([...this.each(one, L)], named, L);
            case "enumerate": {
                need(1, 2);
                let i = (a[1] ?? named.get("start") ?? 0n);
                return this.each(one, L).map((v) => new AcTuple([i++, v]));
            }
            case "zip": {
                const x = a.map((v) => this.each(v, L)), k = Math.min(...x.map((v) => v.length));
                return x.length ? Array.from({ length: k }, (_, i) => new AcTuple(x.map((v) => v[i]))) : [];
            }
            default: throw new AcStop("unknown", L, n);
        }
    }
    method(o, n, a, named, L) {
        const s = (i) => { const v = a[i]; if (typeof v !== "string")
            throw new AcStop("kind", L); return v; };
        this.tick(L);
        if (typeof o === "string")
            switch (n) {
                case "upper": return o.toUpperCase();
                case "lower": return o.toLowerCase();
                case "strip":
                    if (a.length)
                        break;
                    return o.trim();
                case "startswith": return o.startsWith(s(0));
                case "endswith": return o.endsWith(s(0));
                case "replace": {
                    const r = s(0) === "" ? null : o.split(s(0)).join(s(1));
                    if (r === null)
                        break;
                    this.room(r.length, L);
                    return r;
                }
                case "split": {
                    if (!a.length)
                        return o.trim() ? o.trim().split(/\s+/) : [];
                    if (s(0) === "")
                        throw new AcStop("value", L);
                    return o.split(s(0));
                }
                case "join": {
                    const r = this.each(a[0], L).map((x) => { if (typeof x !== "string")
                        throw new AcStop("kind", L); return x; }).join(o);
                    this.room(r.length, L);
                    return r;
                }
                case "count":
                    if (s(0) === "")
                        break;
                    return BigInt(o.split(s(0)).length - 1);
                case "find": {
                    const i = o.indexOf(s(0));
                    return BigInt(i < 0 ? -1 : [...o.slice(0, i)].length);
                }
                case "isdigit": return /^\p{Nd}+$/u.test(o);
                case "isalpha": return /^\p{L}+$/u.test(o);
                case "title": return o.toLowerCase().replace(/\p{L}+/gu, (w) => w[0].toUpperCase() + w.slice(1));
                case "capitalize": return o ? o[0].toUpperCase() + o.slice(1).toLowerCase() : "";
            }
        else if (Array.isArray(o))
            switch (n) {
                case "append":
                    o.push(a[0]);
                    this.room(o.length, L);
                    return null;
                case "extend":
                    o.push(...this.each(a[0], L));
                    this.room(o.length, L);
                    return null;
                case "pop": {
                    if (!o.length)
                        throw new AcStop("index", L);
                    return o.splice(a.length ? this.index(a[0], o.length, L) : o.length - 1, 1)[0];
                }
                case "insert": {
                    if (typeof a[0] !== "bigint")
                        throw new AcStop("kind", L);
                    o.splice(Number(a[0]), 0, a[1]);
                    this.room(o.length, L);
                    return null;
                }
                case "remove":
                case "index": {
                    const i = o.findIndex((x) => this.same(x, a[0], L));
                    if (i < 0)
                        throw new AcStop("value", L);
                    if (n === "index")
                        return BigInt(i);
                    o.splice(i, 1);
                    return null;
                }
                case "count": return BigInt(o.filter((x) => this.same(x, a[0], L)).length);
                case "reverse":
                    o.reverse();
                    return null;
                case "clear":
                    o.length = 0;
                    return null;
                case "copy": return [...o];
                case "sort": {
                    const r = this.sort(o, named, L);
                    o.splice(0, o.length, ...r);
                    return null;
                }
            }
        else if (o instanceof AcDict)
            switch (n) {
                case "keys": return [...o.m.values()].map((x) => x[0]);
                case "values": return [...o.m.values()].map((x) => x[1]);
                case "items": return [...o.m.values()].map((x) => new AcTuple([x[0], x[1]]));
                case "get": return o.m.get(this.key(a[0], L))?.[1] ?? a[1] ?? null;
                case "pop": {
                    const k = this.key(a[0], L), v = o.m.get(k);
                    if (!v) {
                        if (a.length > 1)
                            return a[1];
                        throw new AcStop("key", L, this.text(a[0], L, true));
                    }
                    o.m.delete(k);
                    return v[1];
                }
            }
        throw new AcStop("unknown", L, n);
    }
}
/** Runs a learner's program with what they typed, and gives back what it printed or, in a word, what went wrong and on which line. */
export function acRun(src, typed = []) {
    const m = new AcMachine([...typed]);
    try {
        if (src.length > ACR.most_letters)
            throw new AcStop("too_much", 1);
        const p = new AcParser(acTokens(src)).program();
        const r = m.run(p, m.glob);
        if (r)
            throw new AcStop("words", 1, r.k);
        return { ok: true, out: m.out, steps: m.steps };
    }
    catch (e) {
        if (e instanceof AcStop)
            return { ok: false, out: m.out, why: e.why, line: e.line, what: e.what, steps: m.steps };
        if (e instanceof RangeError)
            return { ok: false, out: m.out, why: "too_deep", line: 1, steps: m.steps }; // the page's own stack
        throw e;
    }
}
/** The exercise's own tests, shown one by one: what was printed beside what was asked. It is practice, never a mark. */
export function acTry(src, tests) {
    const tidy = (s) => s.split("\n").map((l) => l.trimEnd()).join("\n").trimEnd();
    return tests.map((t) => { const run = acRun(src, t.typed); return { right: run.ok && tidy(run.out) === tidy(t.prints), run }; });
}
