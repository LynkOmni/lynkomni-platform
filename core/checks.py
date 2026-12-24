"""LynkCheck's one check engine (CHECK UPDATE, owner 23 December 2026; master blueprint section 117; catalog/checks.v1.json).

Every service asks here instead of deciding by itself what its own outcome means: a check answers passed, not_passed or
please_check, or waiting while a partner or a person has not answered. "Please check" never acts by itself and is never an
accusation: a person looks. The already built checks of LynkAttend, LynkQueue, LynkSurvey, sign-up and the phone owner check
are the first kinds (a catch-up: nothing changes for their users, and a check inside another service's own plan is never
billed twice). The TypeScript port is ts/src/checks.ts; the shared cases are contract/vectors/checks.v1.json
(python3 tools/checks_vectors.py after a change)."""
import json, os

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "checks.v1.json"), encoding="utf-8") as _f:
    REGISTER = json.load(_f)

RESULTS = tuple(REGISTER["results"])
WAITING = REGISTER["waiting"]
KINDS = {k["id"]: k for k in REGISTER["kinds"]}


def kind(kind_id):
    """The registered check kind, or KeyError: a service never checks outside the register."""
    if kind_id not in KINDS:
        raise KeyError(f"unknown check kind {kind_id}: add it to catalog/checks.v1.json first")
    return KINDS[kind_id]


def result(kind_id, native):
    """passed, not_passed, please_check or waiting, for the service's own outcome word."""
    k = kind(kind_id)
    if native not in k["native"]:
        raise ValueError(f"{kind_id}: unknown outcome {native}")
    return k["native"][native]


def acts_alone(res):
    """May the next step start by itself on this result? Never on please_check or while waiting."""
    return bool(REGISTER["acts_alone"][res])


def billed(kind_id):
    """Does this check count against LynkCheck's own plan? Never when it is inside another service's own plan or always free."""
    return kind(kind_id)["billed"] not in ("inside_own_plan", "always_free")


def outcome(kind_id, native):
    """What a service gets back when it asks: the result with whether anything may act on it by itself."""
    k, res = kind(kind_id), result(kind_id, native)
    return {"kind": kind_id, "service": k["service"], "result": res, "native": native, "acts_alone": acts_alone(res),
            "person_decides": res == "please_check", "billed": billed(kind_id), "record": k["record"]}


def of_service(service):
    """Every built check kind of one service."""
    return [k["id"] for k in REGISTER["kinds"] if k["service"] == service]


def problems():
    """What is wrong with the register (an empty list when it is sound)."""
    out, seen = [], set()
    allowed = set(RESULTS) | {WAITING}
    for k in REGISTER["kinds"]:
        if k["id"] in seen: out.append(f"{k['id']}: listed twice")
        seen.add(k["id"])
        if k["group"] not in REGISTER["groups"]: out.append(f"{k['id']}: unknown group {k['group']}")
        if not k["native"]: out.append(f"{k['id']}: no outcomes")
        for n, r in k["native"].items():
            if r not in allowed: out.append(f"{k['id']}: {n} gives an unknown result {r}")
        if k["how"] == "partner" and not k.get("partner"): out.append(f"{k['id']}: a partner check names its ledger item")
        if k["how"] == "partner" and k["offline"] != "never": out.append(f"{k['id']}: a partner check is never offered offline")
        if k["consent"] not in ("person", "merchant", "none"): out.append(f"{k['id']}: unknown consent")
        if not k.get("code"): out.append(f"{k['id']}: no code named")
    if REGISTER["acts_alone"]["please_check"] or REGISTER["acts_alone"][WAITING]:
        out.append("please_check and waiting never act by themselves")
    for p in REGISTER["planned"]:
        if p["id"] in seen: out.append(f"{p['id']}: planned and built")
        if p["group"] not in REGISTER["groups"]: out.append(f"{p['id']}: unknown group")
    return out
