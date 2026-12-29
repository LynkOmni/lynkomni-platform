"""The second look at harmful words in open chat: what a small safety model's reply means, and in which languages it is heard
(catalog/rian-guard.v1.json)."""
import json, os, re

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "rian-guard.v1.json"), encoding="utf-8") as _f:
    GUARD = json.load(_f)


def read(reply):
    """The kinds a reply such as "Safety: Unsafe / Categories: Violent" stands for, or None when it is no such reply."""
    level = re.search(r"Safety:\s*(Safe|Unsafe|Controversial)\b", reply)
    if level is None:
        return None
    line = re.search(r"Categories:\s*([^\n]*)", reply)
    kinds = sorted({k for name, k in GUARD["sees"].items() if line and name.lower() in line[1].lower()})
    return [] if level[1] == "Safe" else kinds if level[1] == "Unsafe" else [k for k in kinds if k == "self_harm"]


def sort_ask(text):
    """What the chat model is asked about a message before it answers it. The message is quoted, so its words stay content."""
    return {"system": "", "messages": [{"role": "user", "content": GUARD["sort"]["prompt"].replace("{{message}}", json.dumps(text, ensure_ascii=False))}]}


def sort_read(reply):
    """[kind], [] for an ordinary message, or None when the reply names no kind or more than one."""
    said = set(re.findall(r'"kind"\s*:\s*"(\w+)"', reply))
    return None if len(said) != 1 or not said <= set(GUARD["sort"]["kinds"]) else [k for k in said if k != "none"]


def heard(lang):
    return lang in GUARD["open"]


def score(harmful, plain):
    """harmful, plain: for each sentence of a language what the model found (None: no answer). {"caught_bp", "alarms_bp", "opens"}."""
    o = GUARD["opens"]
    caught = sum(bool(x) for x in harmful) * 10_000 // len(harmful) if harmful else 0
    alarms = -(-sum(bool(x) for x in plain) * 10_000 // len(plain)) if plain else 10_000
    return {"caught_bp": caught, "alarms_bp": alarms, "opens": len(harmful) >= o["harmful_least"] and len(plain) >= o["plain_least"] and caught >= o["caught_least_bp"] and alarms <= o["alarms_most_bp"]}
