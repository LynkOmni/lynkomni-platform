#!/usr/bin/env python3
"""LynkOmni's own training examples for LynkRian (improvement 10): made only from LynkOmni's approved help texts and from invented shops, never from
a person's chat. Each example is the very prompt the model gets in use, with an answer LynkOmni already checked. It writes files and trains
nothing: training needs a machine, and a trained version serves only after core/rian_release.py lets it.

- Prices are left out, because they change; the model reads them from the records.
- A figure that must be worked out stands as a sum between double braces, so the model learns to write the sum and not the result.
- Nothing close to a question of the tests goes in, otherwise the tests would prove nothing.
- One example in ten is held back by its own fingerprint, always the same ones.
  python3 tools/assist/examples.py FOLDER [LANG,LANG]"""
import hashlib, json, os, random, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from core import rian_chat, rian_choice, rian_safe, rian_zap  # noqa: E402
from services.rian_server import clean  # noqa: E402
from tools.assist import knowledge_pack as K  # noqa: E402

DAY, LEFT_OUT, NEAR_BP = "2026-12-25", {"price"}, 7000
GOODS = ["rice", "beans", "sugar", "soap", "candles", "notebooks", "cement", "paint", "tiles", "lamps"]
CUSTOMERS = ["Contoso", "Fabrikam", "Northwind", "Tailspin", "Wingtip"]


def group(n):
    return f"{n:,}"


def shop(r):
    """One invented shop's question: (records, question, answer with its sum, the figure worked by the same numbers in Python)."""
    a, b = r.sample(GOODS, 2)
    n, m, p, q = r.randrange(3, 90), r.randrange(3, 90), r.randrange(4, 400) * 50, r.randrange(4, 400) * 50
    who, late, owed = r.choice(CUSTOMERS), r.randrange(2, 60), r.randrange(10, 900) * 500
    text = f"Records of today: {a} {n} left at {group(p)} RWF each; {b} {m} left at {group(q)} RWF each; {who} owes {group(owed)} RWF, {late} days late."
    kind = r.randrange(5)
    if kind == 0:
        return text, f"What is all the {a} we have left worth?", f"The {a} is worth {{{{{n} * {p}}}}} RWF.", n * p
    if kind == 1:
        return text, f"What are the {a} and the {b} worth together?", f"Together they are worth {{{{{n} * {p} + {m} * {q}}}}} RWF.", n * p + m * q
    if kind == 2:
        k = r.randrange(2, min(n, 12) + 1)
        return text, f"A customer takes {k} {a}. What do they pay?", f"They pay {{{{{k} * {p}}}}} RWF.", k * p
    if kind == 3:
        paid = owed // 1000 * 500
        return text, f"{who} pays {group(paid)} RWF today. What is still owed?", f"{who} still owes {{{{{owed} - {paid}}}}} RWF.", owed - paid
    return text, f"How late is {who}?", f"{who} is {late} days late and owes {group(owed)} RWF.", None


def tests():
    """The words of every question the tests ask."""
    out = []
    for name in ("crux_tasks.v1.json", "chat_tasks.v1.json"):
        with open(os.path.join(ROOT, "tools", "assist", name), encoding="utf-8") as f:
            d = json.load(f)
        for t in d.get("tasks", d.get("questions")):
            out += [set(rian_zap.words(q)) for q in ([t["question"]] if "question" in t else t["says"])]
    return [w for w in out if w]


def near(question, asked):
    w = set(rian_zap.words(question))
    return any(len(w & a) * 10_000 >= NEAR_BP * len(w | a) for a in asked)


def one(lang, lang_name, source, passage, question, answer):
    """One example in the form of real use, or None when it may not go in."""
    if clean(question + "\n" + answer + "\n" + passage) != question + "\n" + answer + "\n" + passage or rian_safe.act(question) or rian_safe.act(answer):
        return None
    chat = rian_chat.new_chat("example", "nobody", DAY)
    if not rian_chat.say(chat, question, DAY, True)["ok"]:
        return None
    p = rian_chat.prompt(chat, lang_name, [{"name": source, "text": passage}])
    body = {"lang": lang, "source": source, "messages": [{"role": "system", "content": p["system"]}, *p["messages"], {"role": "assistant", "content": answer}]}
    return {"id": hashlib.sha256(json.dumps([lang, question, passage, answer], ensure_ascii=False).encode("utf-8")).hexdigest(), **body}


def make(langs, shops, seed=1):
    """({"train", "held"}, how many were left out and why)."""
    asked, out, left, seen = tests(), {"train": [], "held": []}, {"near_a_test": 0, "not_allowed": 0, "wrong_sum": 0, "twice": 0}, set()

    def put(lang, name, source, passage, question, answer):
        if near(question, asked):
            left["near_a_test"] += 1
            return
        x = one(lang, name, source, passage, question, answer)
        if x is None or x["id"] in seen:
            left["not_allowed" if x is None else "twice"] += 1
            return
        seen.add(x["id"])
        out["held" if int(x["id"][:8], 16) % 10 == 0 else "train"].append(x)
    for lang in langs:
        with open(os.path.join(ROOT, "web", "shell", "i18n", f"{lang}.json"), encoding="utf-8") as f:
            name = json.load(f).get("native", lang)
        for e in K.build(DAY, lang)["entries"]:
            if e["topic"] not in LEFT_OUT and not e["id"].startswith("where-"):
                for q in [e["q"], *e.get("also", [])]:
                    put(lang, name, "LynkOmni help", e["a"], q, e["a"])
    r = random.Random(seed)
    for _ in range(shops if "en" in langs else 0):
        text, q, a, value = shop(r)
        got = rian_choice.check(a, [{"name": "records", "text": text}, {"name": "you", "text": q}], "records")
        if got["state"] != "checked" or value is not None and f"{value}" not in "".join(c for c in got["show"] if c.isdigit() or c == " "):
            left["wrong_sum"] += 1
            continue
        put("en", "English", "invented shop", text, q, a)
    return out, left


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    langs = sys.argv[2].split(",") if len(sys.argv) == 3 else K.LANGS
    parts, left = make(langs, 2000)
    os.makedirs(sys.argv[1], exist_ok=True)
    note = {"langs": langs, "left_out": left, "files": {}}
    for part, rows in parts.items():
        data = "".join(json.dumps(x, ensure_ascii=False) + "\n" for x in rows).encode("utf-8")
        with open(os.path.join(sys.argv[1], part + ".jsonl"), "wb") as f:
            f.write(data)
        note["files"][part] = {"examples": len(rows), "sha256": hashlib.sha256(data).hexdigest()}
    with open(os.path.join(sys.argv[1], "about.json"), "w", encoding="utf-8") as f:
        json.dump(note, f, indent=1)
    print(json.dumps(note))
