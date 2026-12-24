"""LynkDriver: one driver pack for every kind of hardware (catalog/drivers.v1.json; TypeScript port ts/src/drivers.ts, shared
vectors contract/vectors/drivers.v1.json). Pure rules:
  update_state(installed, now)   current, available (with its deadline), or overdue (hardware paused, virtual devices on)
  needs_install(kinds, installed) the attached kinds that need the pack, so the app asks to install it at once
  fallback(kind)                 the virtual device that stands in while the hardware is paused or missing
A sale is never blocked by a driver: overdue hardware pauses and its virtual device takes over (fiscal devices excepted: they
have no stand-in, so the screen says the fiscal device is waiting for the update, and the sale is still recorded)."""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "drivers.v1.json"), encoding="utf-8") as _f:
    REGISTER = json.load(_f)
PACK, DAYS, KINDS = REGISTER["pack"], REGISTER["update_days"], {k["id"]: k for k in REGISTER["kinds"]}
DAY = 86400


def _v(s):
    return tuple(int(x) for x in s.split("."))


def releases():
    """Every release newer than nothing, newest last: the previous ones and the current pack."""
    return sorted(REGISTER["previous"] + [{"version": PACK["version"], "kind": PACK["kind"], "released_at": PACK["released_at"]}], key=lambda r: _v(r["version"]))


def update_state(installed, now):
    """installed: the version on the device (None = not installed). The strictest missing release sets the deadline."""
    if installed is None:
        return {"state": "not_installed", "latest": PACK["version"], "deadline": None, "hardware": "virtual"}
    missing = [r for r in releases() if _v(r["version"]) > _v(installed)]
    if not missing:
        return {"state": "current", "latest": PACK["version"], "deadline": None, "hardware": "on"}
    deadline = min(r["released_at"] + DAYS[r["kind"]] * DAY for r in missing)
    kind = min(missing, key=lambda r: r["released_at"] + DAYS[r["kind"]] * DAY)["kind"]
    if now >= deadline:
        return {"state": "overdue", "latest": PACK["version"], "deadline": deadline, "kind": kind, "hardware": "virtual"}
    return {"state": "available", "latest": PACK["version"], "deadline": deadline, "kind": kind, "hardware": "on"}


def needs_install(kinds, installed):
    """The attached hardware kinds that need LynkDriver while it is not installed (empty when it is)."""
    if installed is not None:
        return []
    return [k for k in kinds if k in KINDS]


def role_kind(role):
    """The hardware kind that fills a role (D43: screens ask for a role, never a device)."""
    return REGISTER["roles"][role]["kind"]


def ladder_next(step):
    """The next way in when a step of the ladder fails (D18); None after the last."""
    L = REGISTER["ladder"]
    i = L.index(step)
    return L[i + 1] if i + 1 < len(L) else None


def role_status(role, condition):
    """What a device shows for one piece of hardware in one condition (DRIVER UPDATE D12, D13, D18): its state, any warning, and
    the stand-in that takes over (or that none can, so the work goes on by hand). A sale is never blocked by any of them."""
    kind = role_kind(role)
    c = REGISTER["conditions"][condition]
    down = c["state"] in REGISTER["stand_in_states"]
    v = REGISTER["roles"][role].get("stand_in") or KINDS[kind]["virtual"]
    return {"role": role, "kind": kind, "state": c["state"], "warning": c["warning"], "stand_in": v if down else None,
            "next": (("stand_in" if v else "by_hand") if down else None)}


def conditions_for(role):
    """The conditions a tester can give this piece: paper only runs out in printers, a battery only runs low in wireless ones."""
    k = KINDS[role_kind(role)]
    out = []
    for c, v in REGISTER["conditions"].items():
        if "kinds" in v and k["id"] not in v["kinds"]: continue
        if "connections" in v and not set(v["connections"]) & set(k["connections"]): continue
        out.append(c)
    return out


FIX = REGISTER["fix"]


def fix_steps(role, condition):
    """The plain steps behind Fix this for one piece in one condition (D30, D76), in order. Every step is done by the person's own hands;
    none opens anything or changes a setting that touches money."""
    return _steps(role_kind(role), condition)


def _steps(kind, condition):
    out = []
    for step in FIX["steps"].get(condition, []):
        out.append(step)
        for x, e in FIX["extra"].items():
            if e["after"] == step and condition in e["conditions"] and kind in e["kinds"]: out.append(x)
    return out


def _can_have(kind, condition):
    v = REGISTER["conditions"][condition]
    return ("kinds" not in v or kind in v["kinds"]) and ("connections" not in v or bool(set(v["connections"]) & set(KINDS[kind]["connections"])))


def help_page(kind):
    """The help page of one kind of hardware (D77), made only from the register: connections, open standards by their published names, the
    stand-in or the rule where none may stand in, the file and paper form that can take over, and the guide."""
    k = KINDS[kind]
    std = [REGISTER["standard_labels"][s] for s in k["standards"] if s in REGISTER["standard_labels"]]
    steps = []
    if kind not in FIX["installer"] and kind not in FIX["no_steps"]:
        steps = [x for c in ("broken", "paper_out", "battery_low") if _can_have(kind, c) for x in _steps(kind, c)]
    f = k.get("file_instead")
    return {"id": kind, "connections": list(k["connections"]), "standards": list(dict.fromkeys(std)), "partner": bool(set(k["standards"]) & set(REGISTER["standard_plain"]["partner"])),
            "stand_in": k.get("virtual"), "rule": None if k.get("virtual") else NO_SHORTCUT[kind], "file": f if f and f != "never" else None, "paper": paper_form(kind),
            "installer": kind in FIX["installer"], "steps": steps}


def problem_report(role, condition, device, tried):
    """The facts of Report a problem (D25): the piece, its condition, the driver version, the kind of device (never the name its owner gave it) and the steps tried, never personal data."""
    steps = fix_steps(role, condition) if role in REGISTER["roles"] else []
    if not steps: raise ValueError("no such hardware problem")
    return {"role": role, "condition": condition, "driver": REGISTER["pack"]["version"], "device": device, "tried": [x for x in steps if x in set(tried)]}


def _device_kinds():
    with open(os.path.join(ROOT, "catalog", "emulators.v1.json"), encoding="utf-8") as f: return {e["id"] for e in json.load(f)["emulators"]}


def report_problems(report):
    """Why a problem report is refused by the cloud: a fact that is not on the list, a missing one, or one that is not real."""
    if set(report) != set(FIX["report_fields"]): return ["fields"]
    out = []
    if report["role"] not in REGISTER["roles"] or not fix_steps(report["role"], report["condition"]): return ["hardware"]
    if report["driver"] not in [REGISTER["pack"]["version"]] + [p["version"] for p in REGISTER["previous"]]: out.append("driver")
    if report["device"] not in _device_kinds(): out.append("device")
    if [x for x in fix_steps(report["role"], report["condition"]) if x in report["tried"]] != report["tried"]: out.append("tried")
    return out


# ---- DRIVER UPDATE part C: the ladder moving work, files, paper forms, memory (D18 to D24, D59) ------------------------------------------
LADDER_CAME_IN, BY_HAND, NO_SHORTCUT = REGISTER["ladder_came_in"], REGISTER["by_hand"], REGISTER["no_shortcut"]
FILES, PAPER, TOUCHES = REGISTER["files"], REGISTER["paper_forms"], REGISTER["touches"]


def paper_form(kind):
    """The paper form LynkFiles prints for this kind in a long outage (D21), or None."""
    for form, kinds in PAPER.items():
        if form != "rule" and kind in kinds: return form
    return None


def ladder_walk(role, have):
    """The first step of the ladder that can take the work right now (D18). have: which of hardware, same_kind and nearby_device are
    working (stand_in and by_hand may be set False when they fail too). Returns the step, how the record will say it came in (D59), what a person must add, and, where nothing may stand in,
    the rule that applies instead (D24). Never blocks a sale: card payments move to the other ways, cash always among them."""
    kind = role_kind(role)
    k = KINDS[kind]
    stand_in = REGISTER["roles"][role].get("stand_in") or k["virtual"]
    for step in REGISTER["ladder"]:
        if step in ("hardware", "same_kind", "nearby_device"):
            ok = bool(have.get(step))
        elif step == "stand_in":
            ok = bool(stand_in) and have.get("stand_in", True)
        elif step == "by_hand":
            ok = kind not in BY_HAND["never"] and have.get("by_hand", True)
        else:
            ok = k.get("file_instead") not in (None, "never") or paper_form(kind) is not None
        if not ok: continue
        needs = []
        if step == "by_hand":
            needs.append("reason")
            if TOUCHES.get(kind): needs.append("second_person")
            if kind in BY_HAND["pin_kinds"]: needs.append("manager_pin")
        out = {"role": role, "kind": kind, "step": step, "came_in": LADDER_CAME_IN[step], "needs": needs,
               "stand_in": stand_in if step == "stand_in" else None, "rule": NO_SHORTCUT.get(kind)}
        if step == "file_or_paper":
            out["file"] = k.get("file_instead") if k.get("file_instead") not in (None, "never") else None
            out["paper"] = paper_form(kind)
        return out
    return {"role": role, "kind": kind, "step": None, "came_in": None, "needs": [], "stand_in": None, "rule": NO_SHORTCUT.get(kind)}


def by_hand_problems(kind, entry):
    """What still stops a typed entry from joining (D18 step 5, D24): empty when it may join. entry: reason, by, checked_by, pin_role."""
    out = []
    if kind in BY_HAND["never"]: return ["never_by_hand"]
    if entry.get("reason") not in BY_HAND["reasons"]: out.append("reason_missing")
    if TOUCHES.get(kind):
        if not entry.get("checked_by"): out.append("second_person_missing")
        elif entry.get("checked_by") == entry.get("by"): out.append("second_person_is_same")
    if kind in BY_HAND["pin_kinds"] and entry.get("pin_role") not in BY_HAND["pin_roles"]: out.append("manager_pin_missing")
    return out


def sniff(data):
    """A file's type from its bytes, never its name (D20): png, jpeg, webp, pdf, mp4, json, csv, or program, archive, unknown (refused)."""
    b = bytes(data)
    if b[:8] == b"\x89PNG\r\n\x1a\n": return "png"
    if b[:3] == b"\xff\xd8\xff": return "jpeg"
    if b[:4] == b"RIFF" and b[8:12] == b"WEBP": return "webp"
    if b[:5] == b"%PDF-": return "pdf"
    if b[4:8] == b"ftyp": return "mp4"
    if b[:2] == b"MZ" or b[:4] == b"\x7fELF" or b[:2] == b"#!" or b[:4] in (b"\xcf\xfa\xed\xfe", b"\xce\xfa\xed\xfe", b"\xca\xfe\xba\xbe"): return "program"
    if b[:4] == b"PK\x03\x04" or b[:3] == b"\x1f\x8b\x08" or b[:6] == b"7z\xbc\xaf\x27\x1c" or b[:4] == b"Rar!": return "archive"
    if not b or b"\x00" in b: return "unknown"
    try:
        text = b.decode("utf-8")
    except UnicodeDecodeError:
        return "unknown"
    s = text.lstrip("\ufeff \t\r\n")
    if s[:1] in ("{", "["): return "json"
    if "<" in s[:200] and ">" in s[:200]: return "unknown"          # markup is never a count or a clock file
    return "csv" if s else "unknown"


def _whole(v):
    return isinstance(v, int) and not isinstance(v, bool)


def check_file(kind, came_in, data, rows):
    """The check report of one file, photo or paper form (D20, D21), like Move in: its type, every error with its fix, the rows that may
    join and whether a second person must check them. Nothing joins while errors is not empty. rows: what was read from the file or typed
    from the photo, each {at, seq?, ...}; numbers are whole (ids may be text), floats are refused (D69)."""
    k = KINDS[kind]
    t = sniff(data)
    errors = []
    allowed = []
    if came_in == "paper":
        if paper_form(kind) is None: errors.append({"code": "no_paper_form"})
        allowed = FILES["photo_types"]
    elif came_in == "file":
        fi = k.get("file_instead")
        if fi == "never": errors.append({"code": "never_by_file"})
        elif fi is None: errors.append({"code": "no_file_for_kind"})
        else: allowed = FILES["types"][fi]
    else:
        errors.append({"code": "not_an_intake"})
    if t in FILES["refused"]: errors.append({"code": "type_refused", "type": t})
    elif allowed and t not in allowed: errors.append({"code": "type_not_allowed", "type": t})
    if len(bytes(data)) > FILES["max_bytes"]: errors.append({"code": "too_big"})
    if not rows: errors.append({"code": "no_rows"})
    seen = set()
    for i, r in enumerate(rows or []):
        if not _whole(r.get("at")) or r["at"] < 0: errors.append({"code": "row_time", "row": i + 1})
        if "seq" in r:
            if not _whole(r["seq"]) or r["seq"] < 0: errors.append({"code": "row_seq", "row": i + 1})
            elif (r.get("device"), r["seq"]) in seen: errors.append({"code": "row_repeated", "row": i + 1})
            else: seen.add((r.get("device"), r["seq"]))
        for key, v in r.items():
            if key in ("at", "seq", "device", "what"): continue
            if isinstance(v, (float, bool)) or not isinstance(v, (int, str)): errors.append({"code": "row_not_whole", "row": i + 1, "field": key}); break
    needs_second = bool(TOUCHES.get(kind))
    return {"kind": kind, "came_in": came_in, "type": t, "errors": errors, "rows": len(rows or []),
            "accepted": 0 if errors else len(rows), "needs_second": needs_second, "touches": TOUCHES.get(kind, [])}


def may_join(report, sent_by, checked_by=None):
    """True once a checked file may join: no errors, and a second person who is not the sender checked money and stock rows."""
    if report["errors"]: return False
    if report["needs_second"]: return bool(checked_by) and checked_by != sent_by
    return True


def join_memory(seen, records):
    """D22: records a device kept while cut off (or sent in a file) join once by device and sequence number. seen: the (device, seq) pairs
    already in the log. Returns the records that join, in sequence order, and how many were already there."""
    have = {(d, s) for d, s in seen}
    joined, dup = [], 0
    for r in sorted(records, key=lambda r: (str(r["device"]), r["seq"])):
        key = (r["device"], r["seq"])
        if key in have: dup += 1; continue
        have.add(key); joined.append(r)
    return {"joined": joined, "duplicates": dup}


def fallback(kind):
    return KINDS[kind]["virtual"]


def validate():
    problems = []
    for k in REGISTER["kinds"]:
        for c in k["connections"]:
            if c not in REGISTER["connections"]: problems.append(f"{k['id']}: unknown connection {c}")
    for r in releases():
        if r["kind"] not in DAYS: problems.append(f"{r['version']}: unknown kind {r['kind']}")
    if set(DAYS) != {"security", "required", "normal"}: problems.append("update kinds must be security, required and normal")
    so = REGISTER.get("software_only") or {}
    if so.get("supplied_by") != "user" or so.get("lynkomni_hardware") != "only_when_ordered":
        problems.append("software only: hardware comes from the user and LynkOmni hardware only when ordered")
    for r in REGISTER["roles"]:                                   # every warning carries its own steps (D76), and no step opens anything or touches money (D30)
        for c in conditions_for(r) if role_kind(r) in KINDS else ():
            if REGISTER["conditions"][c]["warning"] and not fix_steps(r, c): problems.append(f"{r} {c}: a warning without its Fix this steps")
    plain = {x for k, v in REGISTER["standard_plain"].items() if k != "rule" for x in v}
    for k in REGISTER["kinds"]:                                   # every kind can make its help page (D77)
        for x in k.get("standards", []):
            if (x in REGISTER["standard_labels"]) == (x in plain): problems.append(f"{k['id']}: the standard {x} has one published name, or is said not to have one")
        if not k.get("virtual") and k["id"] not in REGISTER["no_shortcut"]: problems.append(f"{k['id']}: a help page needs its stand-in or its rule")
    if set(FIX["installer"]) & set(FIX["no_steps"]) or (set(FIX["installer"]) | set(FIX["no_steps"])) - set(KINDS): problems.append("installer and no_steps name kinds once")
    used = {x for v in FIX["steps"].values() for x in v} | set(FIX["extra"])
    if used & set(FIX["never_steps"]): problems.append("Fix this never opens anything or changes a setting that touches money")
    for k in REGISTER["kinds"]:                                   # a stand-in on a phone or screen, or the written reason why not
        if not k.get("virtual") and not k.get("no_stand_in"): problems.append(f"{k['id']}: needs a stand-in or a reason why it has none")
        if not k.get("standards"): problems.append(f"{k['id']}: needs its open standards (D2)")
        if "file_instead" not in k: problems.append(f"{k['id']}: says what can be sent instead, or null (D19)")
    for role, r in REGISTER.get("roles", {}).items():                # roles, not devices (D43): every role is filled by a known kind
        if r["kind"] not in KINDS: problems.append(f"role {role}: unknown kind {r['kind']}")
    if REGISTER.get("ladder") != ["hardware", "same_kind", "nearby_device", "stand_in", "by_hand", "file_or_paper"]:
        problems.append("the ladder must keep its fixed order (D18)")
    for kind in ("ballot_scanner", "security_key", "card_reader", "fiscal_device"):   # money, law and identity never come from a file
        if KINDS.get(kind, {}).get("file_instead") not in (None, "never"): problems.append(f"{kind}: may never be replaced by a file")
    used = set()
    for fam, kinds in list(REGISTER.get("services", {}).items()) + [(f, v["kinds"]) for f, v in REGISTER.get("planned_services", {}).items()]:
        for k in kinds:
            if k not in KINDS: problems.append(f"{fam}: unknown hardware kind {k}")
            used.add(k)
    for k in KINDS:                                               # every kind belongs to a service, now or planned (D58)
        if REGISTER.get("services") and k not in used: problems.append(f"{k}: used by no service")
    for c, v in REGISTER.get("conditions", {}).items():
        if v["state"] not in REGISTER["states"]: problems.append(f"condition {c}: unknown state {v['state']}")
    if REGISTER.get("came_in") != ["hardware", "stand_in", "by_hand", "file", "paper"]: problems.append("came_in must be the five ways in (D59)")
    for fi in {k.get("file_instead") for k in REGISTER["kinds"]} - {None, "never"}:
        if fi not in REGISTER["files"]["types"]: problems.append(f"file {fi}: needs its accepted types (D20)")
    for form, kinds in REGISTER["paper_forms"].items():
        if form != "rule":
            for k in kinds:
                if k not in KINDS: problems.append(f"paper form {form}: unknown kind {k}")
    for k in list(REGISTER["by_hand"]["never"]) + list(REGISTER["by_hand"]["pin_kinds"]) + [x for x in REGISTER["touches"] if x != "rule"] + REGISTER["memory"]["kinds"]:
        if k not in KINDS: problems.append(f"unknown kind {k} in the ladder rules")
    for k in ("card_reader", "fiscal_device", "ballot_scanner", "security_key"):
        if k not in REGISTER["by_hand"]["never"] or k not in REGISTER["no_shortcut"]: problems.append(f"{k}: never by hand, and its own rule (D24)")
    t = REGISTER.get("speed_targets_ms", {})
    for m in ("find_first_device", "pair", "scan_to_screen", "print_after_confirmed", "stand_in_switch", "reconnect", "keeper_takeover", "app_ready"):
        if not isinstance(t.get(m), int) or t[m] <= 0: problems.append(f"speed target {m} missing (D41)")
    return problems
