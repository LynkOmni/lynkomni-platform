#!/usr/bin/env python3
"""Provider ledger gate. Run: python3 providers/check.py
Fails when: an entry is stale or malformed, a placeholder in the code is not in the ledger, a service is switched on for a country
before its providers are signed, or an off-by-default service has no provider entry."""
import glob, importlib, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)
import providers  # noqa: E402

CODE_DIRS = ("services", "core", "finance", "identity", "dv", "cc")
MARKERS = re.compile(r"PLACEHOLDER|SANDBOX")
KINDS_LATER = ("pending", "done")


def _read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def _importable(ref):
    mod, _, attr = ref.partition(":")
    try:
        return hasattr(importlib.import_module(mod), attr)
    except Exception:
        return False


def entry_problems(reg=None, root=ROOT):
    from core.regions import SERVICES, COUNTRIES
    reg = reg or providers.registry()
    out, seen = [], set()
    visuals_ids = set(json.loads(_read(os.path.join(root, "visuals", "generated", "index.json")))["needs"]) if os.path.isfile(os.path.join(root, "visuals", "generated", "index.json")) else set()
    for i in reg["items"]:
        iid = i.get("id", "?")
        if iid in seen: out.append(f"{iid}: duplicate id")
        seen.add(iid)
        if i["status"] not in reg["statuses"]: out.append(f"{iid}: unknown status {i['status']}")
        if not i.get("needed_from_provider") and i["status"] != "live": out.append(f"{iid}: list what is needed from the provider")
        for k in ("interface", "sandbox"):
            if not _importable(i[k]): out.append(f"{iid}: {k} {i[k]} cannot be imported (stale entry)")
        if i["status"] in providers.OK_STATUS and not (i.get("real_adapter") and _importable(i["real_adapter"])): out.append(f"{iid}: status {i['status']} needs an importable real_adapter")
        for s in i["used_by"]:
            if s not in SERVICES: out.append(f"{iid}: unknown service {s}")
        if i["countries"] != "all":
            for c in i["countries"]:
                if c not in COUNTRIES: out.append(f"{iid}: unknown country {c}")
        for c, st in (i.get("country_status") or {}).items():
            if st not in reg["statuses"]: out.append(f"{iid}: bad status for {c}")
        if visuals_ids and i["when_off"]["visual"] not in visuals_ids: out.append(f"{iid}: when_off visual {i['when_off']['visual']} does not exist")
        if not i["when_off"].get("message"): out.append(f"{iid}: needs a when_off message")
        for ph in i["placeholders"]:
            p = os.path.join(root, ph["file"])
            if not os.path.isfile(p) or ph["token"] not in _read(p): out.append(f"{iid}: placeholder {ph['token']!r} is no longer in {ph['file']} (update the ledger)")
    for x in reg["later"]:
        if x["status"] not in KINDS_LATER: out.append(f"later {x['id']}: bad status")
        if not x.get("done_when"): out.append(f"later {x['id']}: say when it is done")
        for s in x["blocks"]:
            if s not in SERVICES: out.append(f"later {x['id']}: unknown service {s}")
        for ph in x["placeholders"]:
            p = os.path.join(root, ph["file"])
            if not os.path.isfile(p) or ph["token"] not in _read(p): out.append(f"later {x['id']}: {ph['token']!r} is no longer in {ph['file']}")
    seen = set()
    for a in reg.get("user_actions", []):
        aid = a.get("id", "?")
        if aid in seen: out.append(f"user action {aid}: duplicate id")
        seen.add(aid)
        for k in ("what", "why", "when"):
            if not a.get(k): out.append(f"user action {aid}: missing {k}")
        if a.get("status") not in ("open", "done", "dropped"): out.append(f"user action {aid}: status must be open, done or dropped")
    if "user_actions" not in reg: out.append("ledger needs a user_actions list (things only the user can do)")
    return out


def unregistered_markers(reg=None, root=ROOT):
    """Any PLACEHOLDER or SANDBOX note in the code must belong to a file the ledger knows about."""
    reg = reg or providers.registry()
    known = {ph["file"] for i in reg["items"] for ph in i["placeholders"]} | {ph["file"] for x in reg["later"] for ph in x["placeholders"]}
    known |= {i["interface"].partition(":")[0].replace(".", "/") + ".py" for i in reg["items"]} | {i["sandbox"].partition(":")[0].replace(".", "/") + ".py" for i in reg["items"]}
    known |= {"services/catalog.py"} | {ph["file"] for i in providers.catalog_items() for ph in i["placeholders"]}   # sub-services are generated into the ledger from SUBS
    out = []
    for d in CODE_DIRS:
        for f in sorted(glob.glob(os.path.join(root, d, "**", "*.py"), recursive=True)):
            rel = os.path.relpath(f, root).replace(os.sep, "/")
            for n, line in enumerate(_read(f).splitlines(), 1):
                if MARKERS.search(line) and rel not in known:
                    out.append(f"{rel}:{n}: placeholder or sandbox note not in providers/registry.v1.json")
                    break
    return out


def country_problems(packs=None):
    """A flag, or vcard.enabled, may be true only when every provider the service needs is signed for that country."""
    from core.regions import SERVICES, COUNTRIES
    out = []
    for code, pack in (packs or COUNTRIES).items():
        for service, on in (pack.get("flags") or {}).items():
            if on and service not in providers.phase1():
                ok, reasons = providers.ready(service, code)
                if not ok: out.append(f"{code}: {service} is switched on but {reasons[0]}")
        v = pack.get("vcard") or {}
        if v.get("enabled"):
            ok, reasons = providers.ready("vcard", code)
            if not ok: out.append(f"{code}: vcard.enabled is true but {reasons[0]}")
            if not v.get("issuer") or not v.get("bin_sponsor"): out.append(f"{code}: vcard.enabled needs issuer and bin_sponsor")
    return out


def coverage_problems():
    from core.regions import SERVICES
    off_by_default = {s for s in SERVICES if s not in providers.phase1()}
    gated = set(providers.pending_services())
    return [f"service {s} is off by default but no provider item gates it" for s in sorted(off_by_default - gated)]


def payer_problems(reg=None):
    """LynkOmni never pays an outside bill for anyone (owner, 2026-11-26): every partner names who pays its bill, and
    LynkOmni itself only for its own running costs (infrastructure, storage, data feeds, its own security codes)."""
    reg = reg or providers.registry()
    rule, out = reg["who_pays"], []
    for i in reg["items"]:
        w = i.get("who_pays")
        if w not in rule["values"]:
            out.append(f"{i['id']}: who_pays must be one of {rule['values']}")
        elif w == "lynkomni_own" and (i.get("kind") not in rule["lynkomni_own_kinds"] or (i.get("kind") == "messaging" and i["id"] != "sms_otp")):
            out.append(f"{i['id']}: LynkOmni pays only its own running costs, not a {i.get('kind')} bill; the user or the partner pays it")
    return out


def directory_problems():
    """The provider directory (providers/directory.v1.json): every provider is complete and uses known values, every slot it
    names exists in the ledger, every slot has at least one provider or authority, and every gap has a written reason."""
    from providers import directory, connect
    d, out = directory.directory(), []
    known, packs = set(directory.slots()), set(d["groups"]["ALL"]) | set(d["groups"]["NO_RESIDENTS"])
    seen, conns = set(), connect.connectors()
    for p in d["providers"]:
        pid = p.get("id", "?")
        if pid in seen: out.append(f"directory {pid}: duplicate id")
        seen.add(pid)
        for k in ("name", "slots", "covers", "how", "auth", "sandbox", "route", "docs", "ask_for", "cost"):
            if not p.get(k): out.append(f"directory {pid}: missing {k}")
        for s in p.get("slots", []):
            if s not in known: out.append(f"directory {pid}: unknown slot {s}")
        for c in p.get("covers", []) + p.get("except_", []):
            if (c.startswith("@") and c[1:] not in d["groups"]) or (not c.startswith("@") and c not in packs):
                out.append(f"directory {pid}: unknown country or group {c}")
        for field, key in (("how", "how"), ("auth", "auth"), ("sandbox", "sandbox"), ("route", "route"), ("cost", "cost")):
            vals = p.get(field) if isinstance(p.get(field), list) else [p.get(field)]
            for v in vals:
                if v not in d["values"][key]: out.append(f"directory {pid}: {field} {v!r} is not a known value")
        for u in (p.get("docs"), p.get("signup")):
            if u is not None and not str(u).startswith("https://"): out.append(f"directory {pid}: addresses must be https")
        if p.get("connect") and p["connect"] not in conns: out.append(f"directory {pid}: connector {p['connect']} does not exist")
    for sid in sorted(known):
        if not any(sid in p["slots"] for p in d["providers"]) and not d["authorities"].get(sid):
            out.append(f"slot {sid}: no provider or authority in the directory")
    for sid, rows in directory.coverage().items():
        for c, v in rows.items():
            if v.startswith("gap:") and v[4:] not in d["gap_reasons"]: out.append(f"slot {sid} {c}: gap without a reason")
    for cid in conns:
        if not any(p.get("connect") == cid for p in d["providers"]): out.append(f"connector {cid}: no directory provider uses it")
    return out


def way_problems():
    """Every kind of provider has a way to connect, with its boxes (providers/ways.v1.json)."""
    from providers import ways
    return ways.problems()


def connector_problems():
    """Ready-made connectors: test and live addresses are https, every operation has a method and path, and no key value
    is written in the register (only key names)."""
    from providers import connect
    out = []
    for cid, m in connect.connectors().items():
        for env in connect.ENVS:
            if not m["base"].get(env, "").startswith("https://"): out.append(f"connector {cid}: {env} address must be https")
        for op, spec in m["ops"].items():
            if spec.get("method") not in ("GET", "POST", "PUT", "PATCH", "DELETE") or not spec.get("path", "").startswith("/"):
                out.append(f"connector {cid}: operation {op} needs a method and a path")
            if not spec.get("base", "https://").startswith("https://"): out.append(f"connector {cid}: operation {op}: the address must be https")
        text = json.dumps(m)
        for bad in ("sk_live_", "sk_test_", "FLWSECK", "Bearer ey"):
            if bad in text: out.append(f"connector {cid}: looks like a key value is written in the register")
        if m.get("confirm") not in ("status", "webhook", "webhook_then_status"): out.append(f"connector {cid}: confirm must say how a result is confirmed")
    return out


def problems(root=ROOT):
    return entry_problems(root=root) + unregistered_markers(root=root) + country_problems() + coverage_problems() + payer_problems() + directory_problems() + connector_problems() + way_problems()


if __name__ == "__main__":
    p = problems()
    print("\n".join(p) if p else "provider ledger: ok (every placeholder is registered; no service is on without its provider)")
    sys.exit(1 if p else 0)
