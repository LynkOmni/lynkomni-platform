#!/usr/bin/env python3
"""Shared vectors for the Partner Hub Connect screen (PROVIDER DIRECTORY UPDATE, master blueprint 105; build table 105.7):
services/partner_connections.py is the reference and ts/src/partnerhub.ts must agree on every scripted case (steps, refusals,
approvals, what the screen may show). Also writes the step and word rules into ts/src/partnerhub.generated.ts.
  python3 tools/partnerhub_vectors.py          writes contract/vectors/partnerhub.v1.json and ts/src/partnerhub.generated.ts
  python3 tools/partnerhub_vectors.py --check  fails when either file is out of date (tests/test_partner_hub.py)"""
import json, os, sys
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from providers import connect, directory, ways  # noqa: E402
from services import partner_connections as P  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "partnerhub.v1.json")
TS = os.path.join(ROOT, "ts", "src", "partnerhub.generated.ts")

# A refusal is reported by a short code, the same in both languages; the screen says it in the reader's language.
CODES = [("only Partner Hub staff", "not_staff"), ("was unplugged", "unplugged"), ("is not a key this connector uses", "unknown_key"),
         ("is empty", "empty_key"), ("must pass before the contract", "test_first"), ("filed in LynkFiles", "contract_ref_missing"),
         ("record the signed contract first", "contract_first"), ("live keys must pass", "live_test_first"),
         ("every needed paper", "papers_first"), ("different person", "same_person"), ("say why", "reason_missing"), ("is not in the right form", "bad_value"), ("not connected that way", "wrong_way"), ("steps must be built", "mapping_first"), ("nothing may be offered", "not_offered"), ("does not provide", "not_provided"), ("does not cover", "not_covered")]


def code_of(exc):
    msg = str(exc)
    for words, code in CODES:
        if words in msg:
            return code
    raise exc


def run(script):
    """Runs a script through the reference. A test call answers what the script says (the screen's sandbox does the same)."""
    hub = P.PartnerConnections(clock=lambda: 1_800_000_000)
    out, cid = [], None
    for st in script["steps"]:
        op = st["op"]
        try:
            if op == "start":
                r = hub.start(st["staff"], st["role"], st["provider"], st["slot"], st["country"])
                cid = r["connection"]
                r = {"step": r["step"], "keys_needed": r["keys_needed"]}
            elif op == "add_keys":
                r = hub.add_keys(st["staff"], st["role"], cid, st["env"], {k: st.get("values", {}).get(k, "sample-value") if k not in st.get("empty", []) else "" for k in st["keys"]})
                r = {"step": r["step"], "keys": r["keys"]}
            elif op == "test":
                ans = {"ok": st["ok"], "detail": "ok" if st["ok"] else "provider_said_no"}
                with mock.patch.object(connect.Connector, "health", lambda self: ans), mock.patch.object(ways, "check", lambda *a, **k: ans):
                    r = hub.test(st["staff"], st["role"], cid, st.get("env", "test"))
            elif op == "add_provider":
                r = hub.add_provider(st["staff"], st["role"], st["name"], st["docs"], st["slot"], st["country"])
            elif op == "choose_way":
                r = hub.choose_way(st["staff"], st["role"], cid, st["way"], st.get("auth"))
            elif op == "contract":
                r = hub.contract(st["staff"], st["role"], cid, st["ref"])
                r = {"step": r["step"]}
            elif op == "approve":
                r = hub.approve(st["staff"], st["role"], cid)
                r = {"step": r["step"], "approvals": r["approvals"]}
            elif op == "unplug":
                r = hub.unplug(st["staff"], st["role"], cid, st["reason"])
                r = {"step": r["step"], "revoked": len(r["revoke"])}
            else:
                raise ValueError(op)
        except (ValueError, PermissionError, KeyError) as e:
            r = {"error": code_of(e)}
        view = hub.view(cid) if cid else None
        out.append({"result": r, "view": {k: view[k] for k in ("step", "keys", "test_ok", "live_ok", "contract", "approvals", "way", "built")} if view else None,
                    "audit": [a["action"] for a in hub.audit(cid)] if cid else []})
    return out


A = {"staff": "ana", "role": "partner_manager"}
B = {"staff": "ben", "role": "security_reviewer"}
SCRIPTS = [
    {"name": "the whole way: request, keys, test, contract, live keys tested, two different people, live, unplug",
     "steps": [{"op": "start", **A, "provider": "pawapay", "slot": "momo_mtn", "country": "RW"},
               {"op": "add_keys", **A, "env": "test", "keys": ["made_up_key"]},
               {"op": "add_keys", **A, "env": "test", "keys": ["api_token"], "empty": ["api_token"]},
               {"op": "add_keys", **A, "env": "test", "keys": ["api_token"]},
               {"op": "contract", **A, "ref": "LODOC-SAMPLE"},
               {"op": "test", **A, "ok": False},
               {"op": "test", **A, "ok": True},
               {"op": "approve", **A},
               {"op": "contract", **A, "ref": ""},
               {"op": "contract", **A, "ref": "LODOC-SAMPLE"},
               {"op": "approve", **A},
               {"op": "add_keys", **A, "env": "live", "keys": ["api_token"]},
               {"op": "test", **A, "env": "live", "ok": True},
               {"op": "approve", **A},
               {"op": "approve", **A},
               {"op": "approve", **B},
               {"op": "unplug", **B, "reason": ""},
               {"op": "unplug", **B, "reason": "contract ended"},
               {"op": "add_keys", **A, "env": "test", "keys": ["api_token"]}]},
    {"name": "only Partner Hub staff may act",
     "steps": [{"op": "start", "staff": "cleo", "role": "support", "provider": "pawapay", "slot": "momo_mtn", "country": "RW"}]},
    {"name": "a provider without a ready-made connector is connected by its own way, and goes live only once the service steps are built",
     "steps": [{"op": "start", **A, "provider": "wave", "slot": "momo_mtn", "country": "SN"},
               {"op": "test", **A, "ok": True},
               {"op": "add_keys", **A, "env": "test", "keys": ["base_url"], "values": {"base_url": "http://api.example.com"}},
               {"op": "add_keys", **A, "env": "test", "keys": ["base_url"], "values": {"base_url": "https://127.0.0.1/x"}},
               {"op": "add_keys", **A, "env": "test", "keys": ["base_url", "test_path", "secret_key", "signing_secret"], "values": {"base_url": "https://api.example.com", "test_path": "/v1/ping"}},
               {"op": "add_keys", **A, "env": "test", "keys": ["base_url", "test_path", "secret_key"], "values": {"base_url": "https://api.example.com", "test_path": "/v1/ping"}},
               {"op": "choose_way", **A, "way": "sftp"},
               {"op": "test", **A, "ok": True},
               {"op": "contract", **A, "ref": "LODOC-SAMPLE"},
               {"op": "add_keys", **A, "env": "live", "keys": ["base_url", "test_path", "secret_key"], "values": {"base_url": "https://api.example.com", "test_path": "/v1/ping"}},
               {"op": "test", **A, "env": "live", "ok": True},
               {"op": "approve", **A}]},
    {"name": "a provider that is not in the directory is added by name and connected by files, then by API",
     "steps": [{"op": "add_provider", "staff": "cleo", "role": "support", "name": "City Water", "docs": "https://water.example.com", "slot": "collection_partners", "country": "RW"},
               {"op": "add_provider", **A, "name": " ", "docs": "https://water.example.com", "slot": "collection_partners", "country": "RW"},
               {"op": "add_provider", **A, "name": "City Water", "docs": "water", "slot": "collection_partners", "country": "RW"},
               {"op": "add_provider", **A, "name": "City Water", "docs": "https://water.example.com", "slot": "collection_partners", "country": "KP"},
               {"op": "add_provider", **A, "name": "City Water", "docs": "https://water.example.com", "slot": "collection_partners", "country": "RW"},
               {"op": "add_provider", **B, "name": "city water", "docs": "https://water.example.com", "slot": "collection_partners", "country": "RW"},
               {"op": "start", **A, "provider": "own-1", "slot": "collection_partners", "country": "UG"},
               {"op": "start", **A, "provider": "own-1", "slot": "collection_partners", "country": "RW"},
               {"op": "choose_way", **A, "way": "files"},
               {"op": "add_keys", **A, "env": "test", "keys": ["file_url"], "values": {"file_url": "https://water.example.com/list.csv"}},
               {"op": "test", **A, "ok": True},
               {"op": "choose_way", **A, "way": "api", "auth": "made_up"},
               {"op": "choose_way", **A, "way": "api", "auth": "basic"},
               {"op": "add_keys", **A, "env": "test", "keys": ["secret_key"]},
               {"op": "contract", **A, "ref": "LODOC-SAMPLE"}]},
    {"name": "new live keys need their own test again",
     "steps": [{"op": "start", **A, "provider": "pawapay", "slot": "momo_mtn", "country": "RW"},
               {"op": "add_keys", **A, "env": "test", "keys": ["api_token"]}, {"op": "test", **A, "ok": True},
               {"op": "add_keys", **A, "env": "live", "keys": ["api_token"]}, {"op": "test", **A, "env": "live", "ok": True},
               {"op": "contract", **A, "ref": "LODOC-SAMPLE"}, {"op": "add_keys", **A, "env": "live", "keys": ["api_token"]},
               {"op": "approve", **B}]},
]


def boxes():
    """Good and bad values for every form, the same in both languages."""
    cases = {"https": ["https://a.example.com", "https://a.example.com:8443/x", "https://a.example.com:99999", "http://a.example.com", "https://u:p@a.example.com", "https://localhost", "https://10.0.0.1/a", "https://a.example.com/x?y=1", ""],
             "wss": ["wss://a.example.com/s", "https://a.example.com"], "host": ["a.example.com", "10.0.0.1", "localhost", "a..com", "-a.com"], "port": ["22", "65535", "65536", "0", "2a"],
             "path": ["/v1/ping", "v1", "/a b"], "name": ["com.example.app", "0088:12", " a", ""], "doc": ["LODOC-4820-5137-3967", "LODOC-1"], "secret": ["-----BEGIN\nx", ""]}
    return [{"kind": k, "value": v, "ok": ways.good(k, v)} for k, vs in cases.items() for v in vs]


def build():
    return {"version": 1, "description": "Partner Hub Connect: the connection steps of services/partner_connections.py run on scripts; ts/src/partnerhub.ts must agree.",
            "scripts": [{**s, "expect": run(s)} for s in SCRIPTS],
            "forms": boxes(),
            "messages": [message(*x) for x in (("pawapay", "momo_mtn", "RW"), ("stripe", "card_acquirer", "DE"), ("twilio", "sms_otp", "BR"))]}


def message(pid, slot, country):
    """The ready request message (directory.request_pack) with what the screen gets to build it."""
    p, item = directory.provider(pid), directory.slots()[slot]
    pack = directory.request_pack(pid, slot, country)
    return {"provider": {"name": p["name"], "ask": p["ask_for"]}, "slot": {"name": item["name"], "needs": item.get("needed_from_provider", [])},
            "country": country, "expect": {"asks": pack["ask_for"], "message": pack["message"]}}


def ts_text():
    d = directory.directory()
    rules = {"steps": list(P.STEPS), "roles": list(P.ROLES), "routes": list(d["routes"]), "gap_reasons": list(d["gap_reasons"]),
             "ways": [{k: v for k, v in w.items() if k != "covers"} for w in ways.register()["ways"]], "auth": ways.register()["auth"], "forms": ways.FORMS,
             "sandbox": d["values"]["sandbox"], "cost": d["values"]["cost"], "codes": [c for _, c in CODES]}
    return ("// GENERATED by tools/partnerhub_vectors.py from services/partner_connections.py and providers/directory.v1.json. Do not edit by hand.\n"
            "import type { HubRules } from \"./partnerhub.js\";\n"
            f"export const HUB_RULES: HubRules = {json.dumps(rules, ensure_ascii=False, separators=(',', ':'))};\n")


def main(check=False):
    vec = json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"
    ts = ts_text()
    if check:
        bad = [p for p, want in ((OUT, vec), (TS, ts)) if not os.path.isfile(p) or open(p, encoding="utf-8").read() != want]
        if bad:
            print("out of date: " + ", ".join(bad) + " (run python3 tools/partnerhub_vectors.py)"); return 1
        print("partner hub vectors are current"); return 0
    for p, txt in ((OUT, vec), (TS, ts)):
        with open(p, "w", encoding="utf-8") as f: f.write(txt)
    print(f"wrote {OUT} and {TS}"); return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv))
