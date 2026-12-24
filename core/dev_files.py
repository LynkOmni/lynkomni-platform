"""An app's settings as one file, and many requests from one file (build section 11, LynkDev; catalog/developers.v1.json file and batch).
Pure rules, the same as ts/src/devfile.ts (shared cases: contract/vectors/developers.v1.json files). A file is checked whole, with every
problem named by its place; nothing is done before the person has seen the steps."""
import hashlib, json, re
from core import api_fields as AF, developers as D, practice as P

F, B = D.REG["file"], D.REG["batch"]
PERSON = re.compile(r"(?!\.)(?!.*\.\.)[a-z0-9._]{3,30}(?<!\.)")
def canon(v): return json.dumps(v, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def read(text, app):
    """The file for this app: (what it says, its problems). A problem names where it is and why, in one word of a fixed list."""
    if len(text) > F["longest"]: return None, [["", "too_big"]]
    try: d = json.loads(text)
    except ValueError: return None, [["", "not_json"]]
    if not isinstance(d, dict) or d.get("lynkdev") != 1 or isinstance(d.get("lynkdev"), bool): return None, [["lynkdev", "not_settings"]]
    bad = [[k, "unknown"] for k in d if k not in ("lynkdev", "app", *F["sections"])]
    if d.get("app") != app: bad.append(["app", "other_app"])
    out = {}
    if "permissions" in d:
        v = d["permissions"]
        if not isinstance(v, list) or not v: bad.append(["permissions", "list"])
        else:
            for i, x in enumerate(v):
                if not isinstance(x, str) or not D.known_scope(x): bad.append([f"permissions[{i}]", "permission"])
                elif x in v[:i]: bad.append([f"permissions[{i}]", "twice"])
            out["permissions"] = sorted({x for x in v if isinstance(x, str)})
    if "team" in d:
        v = d["team"]
        if not isinstance(v, dict): bad.append(["team", "list"])
        else:
            for k, r in v.items():
                if not PERSON.fullmatch(k): bad.append([f"team.{k}", "person"])
                elif r not in ("developer", "viewer"): bad.append([f"team.{k}", "role"])
            out["team"] = {k: v[k] for k in sorted(v)}
    if "places" in d:
        v = d["places"]
        if not isinstance(v, list): bad.append(["places", "list"])
        else:
            seen, out["places"] = set(), []
            for i, x in enumerate(v):
                if not isinstance(x, dict) or set(x) - {"name", "sample"} or not isinstance(x.get("name"), str) or not 1 <= len(x["name"].strip()) <= 50: bad.append([f"places[{i}]", "name"]); continue
                if x.get("sample", "shop") not in P.P["samples"]: bad.append([f"places[{i}]", "sample"])
                if x["name"].strip().lower() in seen: bad.append([f"places[{i}]", "twice"])
                seen.add(x["name"].strip().lower()); out["places"].append({"name": x["name"].strip(), "sample": x.get("sample", "shop")})
            if len(v) > P.P["per_app"]: bad.append(["places", "many"])
    if "notices" in d:
        v = d["notices"]
        if not isinstance(v, list): bad.append(["notices", "list"])
        else:
            seen, out["notices"] = set(), []
            for i, x in enumerate(v):
                at = f"notices[{i}]"
                if not isinstance(x, dict) or set(x) - {"to", "for", "events", "on"} or not isinstance(x.get("to"), str): bad.append([at, "address"]); continue
                env = {"practice": "test", "live": "live"}.get(x.get("for", "practice") if isinstance(x.get("for", "practice"), str) else "")
                if not env: bad.append([at, "for"])
                if not D.destination(x["to"]) and D.endpoint_problem(x["to"]): bad.append([at, "address"])
                ev = x.get("events")
                if not isinstance(ev, list) or not ev or any(not isinstance(e, str) or e not in D.EVENTS for e in ev): bad.append([at, "events"]); ev = []
                if not isinstance(x.get("on", True), bool): bad.append([at, "on"])
                if (env, x["to"]) in seen: bad.append([at, "twice"])
                seen.add((env, x["to"])); out["notices"].append({"for": env, "to": x["to"], "events": sorted(set(ev)), "on": x.get("on", True)})
            if len(v) > D.REG["webhooks"]["per_app"]: bad.append(["notices", "many"])
    if "monthly_limit_cents" in d:
        v = d["monthly_limit_cents"]
        if v is not None and (type(v) is not int or not 0 <= v <= 2**53 - 1): bad.append(["monthly_limit_cents", "cents"])
        out["monthly_limit_cents"] = v
    return out, bad


def plan(doc, now, remove=False):
    """The steps from how the app is to what the file says, in the order they are done; what the file does not name is left, or removed when asked.
    now has every section. Returns {steps, left, problems, mark}: the mark holds the steps to the state they were shown for."""
    steps, left, bad = [], [], []
    def put(do, what, name, to=None): steps.append({"do": do, "what": what, "name": name, "to": to})
    def gone(what, name, to=None): (steps if remove else left).append({"do": "remove", "what": what, "name": name, "to": to})
    perms = doc.get("permissions", now["permissions"]); have = set(perms) | (set() if remove else set(now["permissions"]))
    for x in perms:
        if x not in now["permissions"]: put("add", "permission", x)
    for k, r in doc.get("team", {}).items():
        if now["team"].get(k) != r: put("change" if k in now["team"] else "add", "person", k, r)
    names = {x.lower() for x in now["places"]}
    for x in doc.get("places", []):
        if x["name"].lower() not in names: put("add", "place", x["name"], x["sample"])
    old = {(x["for"], x["to"]): x for x in now["notices"]}
    for i, x in enumerate(doc.get("notices", [])):
        if any(D.full(D.EVENTS[e]["api"], D.EVENTS[e]["scope"]) not in have for e in x["events"]): bad.append([f"notices[{i}]", "events"])
        o = old.get((x["for"], x["to"]))
        if not o: put("add", "notice", x["to"], x)
        elif o["events"] != x["events"] or o["on"] != x["on"]: put("change", "notice", x["to"], x)
    if "monthly_limit_cents" in doc and doc["monthly_limit_cents"] != now["monthly_limit_cents"]: put("change", "limit", "", doc["monthly_limit_cents"])
    if "notices" in doc:
        for x in now["notices"]:
            if not any((y["for"], y["to"]) == (x["for"], x["to"]) for y in doc["notices"]): gone("notice", x["to"], x["for"])
    if "places" in doc:
        for x in now["places"]:
            if x.lower() not in {y["name"].lower() for y in doc["places"]}: gone("place", x)
    if "team" in doc:
        for k in now["team"]:
            if k not in doc["team"]: gone("person", k)
    if "permissions" in doc:
        for x in now["permissions"]:
            if x not in doc["permissions"]: gone("permission", x)
    return {"steps": steps, "left": left, "problems": bad, "mark": hashlib.sha256(canon([now, steps]).encode()).hexdigest()}
def owner_only(steps): return any(x["what"] in ("person", "limit") or (x["what"], x["do"]) == ("permission", "remove") for x in steps)
def write(app, now):
    """The app's settings as the file, ready to keep: never a key, a secret or a person's details beyond the username."""
    d = {"lynkdev": 1, "app": app, "permissions": now["permissions"], "team": now["team"], "places": [{"name": x} for x in now["places"]],
         "notices": [{"to": x["to"], "for": "live" if x["for"] == "live" else "practice", "events": x["events"], "on": x["on"]} for x in now["notices"]], "monthly_limit_cents": now["monthly_limit_cents"]}
    return json.dumps(d, indent=1, ensure_ascii=False) + "\n"


def lines(text):
    """The requests of a batch file, one JSON object a line: (requests, problems by line). Every line is looked at before any is sent."""
    if len(text) > B["longest"]: return [], [[0, "too_big"]]
    out, bad, seen = [], [], set()
    rows = [(i, x) for i, x in enumerate(text.split("\n"), 1) if x.strip()]
    if not rows: return [], [[0, "nothing"]]
    if len(rows) > B["lines"]: return [], [[0, "many"]]
    for i, x in rows:
        try: d = json.loads(x)
        except ValueError: bad.append([i, "not_json"]); continue
        if not isinstance(d, dict) or set(d) - {"ref", "do", "in", "record", "fields"}: bad.append([i, "unknown"]); continue
        ref = d.get("ref")
        if not isinstance(ref, str) or not re.fullmatch(r"[\w.:-]{1,64}", ref, re.ASCII): bad.append([i, "ref"]); continue
        if ref in seen: bad.append([i, "twice"]); continue
        seen.add(ref); do, at = d.get("do"), d.get("in"); m = re.fullmatch(r"([a-z]+)/([a-z_]+)", at) if isinstance(at, str) else None
        scope = next((f"{m[1]}:{y}" for y in (D.APIS[m[1]]["scopes"] if m and m[1] in D.APIS else []) if y.rsplit(".", 1)[0] == m[2] and D.is_write(f"{m[1]}:{y}") == (do != "read")), None)
        if do not in ("read", "make", "change"): bad.append([i, "do"]); continue
        if not scope: bad.append([i, "in"]); continue
        rec = d.get("record")
        if (rec is None) != (do == "make") or (rec is not None and not (isinstance(rec, str) and re.fullmatch(r"[\w.:-]{1,80}", rec, re.ASCII))): bad.append([i, "record"]); continue
        why = None if do == "read" and "fields" not in d else "fields" if do == "read" else P.fields_problem(d.get("fields", {}))
        if not why and do != "read" and AF.wrong(scope, d.get("fields"), do == "change"): why = "wrong_fields"
        if why: bad.append([i, why]); continue
        out.append({"line": i, "ref": ref, "scope": scope, "method": {"read": "GET", "make": "POST", "change": "PATCH"}[do], "path": f"/v1/{at}" + (f"/{rec}" if rec else ""), "fields": d.get("fields")})
    return out, bad
