"""Sign-up, sign-in, the ways to prove it's you, the account protections, the Can't sign in? hub and every reset (section 4C
points 3 and 5, master blueprint section 87): the rules only, read from catalog/ways-in.v1.json. The account service that
uses them is identity/account.py; ts/src/waysin.ts is the TypeScript port and contract/vectors/ways-in.v1.json keeps the two
the same (python3 tools/waysin_vectors.py after a change). Email, phone number and password are the standard way in, with passkeys, 2FA and recovery codes added (PASSWORD UPDATE,
owner 2026-12-02, master blueprint section 107); no outside company proves who someone is here."""
import json, os, re, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "ways-in.v1.json"), encoding="utf-8") as f:
    W = json.load(f)
SIGN_UP, BASIC, SIGN_IN, OFFLINE = W["sign_up"], W["basic_phone_sign_up"], W["sign_in"], W["offline_sign_in"]
OUTSIDE = W["outside_sign_in"]
OUTSIDE_IDS = tuple(p["id"] for p in OUTSIDE["providers"])
OUTSIDE_BY_ID = {p["id"]: p for p in OUTSIDE["providers"]}
WAYS = {w["id"]: w for w in W["ways"]}
PROTECT, RECOVERY = W["protections"], W["recovery"]
RESETS = {r["what"]: r for r in W["resets"]}
PASSWORD, STEP_UP = W["password"], W["step_up"]
with open(os.path.join(ROOT, "catalog", "common-passwords.v1.json"), encoding="utf-8") as f:
    COMMON = json.load(f)
HOUR, DAY = 3600, 86400


# ---- sign-up ------------------------------------------------------------------------------------------------------------
def sign_up_steps(start=None):
    """The sign-up steps for how the person started: email (the fixed order), phone (the phone and its code before the email and
    its code) or one of the outside sign-ins (Check your details in place of the legal name, display name and email; the email
    code only when the provider's word does not count as proof)."""
    steps = list(SIGN_UP["steps"])
    if start == "phone":
        i = steps.index("email")
        steps = steps[:i] + ["phone", "phone_code", "email", "email_code"] + [x for x in steps[i:] if x not in ("email", "email_code", "phone", "phone_code")]
    elif start in OUTSIDE_IDS:
        steps = list(OUTSIDE["steps"])
    return steps


def sign_up_next(done, start=None):
    """The next sign-up step after the steps already done (in the order for how the person started), or None when every step is done."""
    for s in sign_up_steps(start):
        if s not in done:
            return s
    return None


# ---- Continue with Google, Microsoft and Apple (OUTSIDE SIGN-IN UPDATE, blueprint 101) -------------------------------------
def outside_shown(device_kind):
    """The three buttons show after "or" under the main options everywhere a person uses their own device; never on a shared
    staff device or a button phone."""
    return device_kind not in OUTSIDE["never_on"]


def email_needs_code(provider, email_verified):
    """Google's and Apple's verified address counts as proof; Microsoft, and any address the provider has not verified, get
    LynkOmni's own email code. No provider ever skips the phone code."""
    p = OUTSIDE_BY_ID.get(provider)
    return not (p and p["email_proof"] == "verified_counts" and email_verified is True)


_NAME_KEEP = {"Lu", "Ll", "Lt", "Lm", "Lo", "Mn", "Mc", "Me", "Zs"}


def _name_clean(text):
    text = unicodedata.normalize("NFC", text or "")
    out = "".join(c if (unicodedata.category(c) in _NAME_KEEP or c in "-'’.") else " " for c in text)
    return " ".join(out.split())


def provider_name(given=None, family=None, full=None):
    """The name a provider sent, set out in LynkOmni's format for Check your details: given name then family name (or the full
    name when that is all there is), letters, marks, spaces, hyphens, apostrophes and full stops only, single spaces, capitals
    kept exactly as sent. The person confirms or corrects it before going on; the display name starts from the given name."""
    g, f = _name_clean(given), _name_clean(family)
    legal = " ".join(x for x in (g, f) if x) or _name_clean(full)
    legal = legal[:SIGN_UP["legal_name"]["max"]].strip()
    return {"legal": legal, "display": display_name_start(legal) if legal else "", "problem": legal_name_problem(legal) if legal else "empty"}


def may_start_sign_up(online, device_hour, network_hour):
    """Sign-up is online only and limited per device and per network each hour; no picture puzzles. Returns (ok, why)."""
    if not online:
        return False, SIGN_UP["offline_says"]
    if device_hour >= SIGN_UP["abuse"]["per_device_hour"]:
        return False, "device_limit"
    if network_hour >= SIGN_UP["abuse"]["per_network_hour"]:
        return False, "network_limit"
    return True, None


def _leap(y):
    return y % 4 == 0 and (y % 100 != 0 or y % 400 == 0)


def _days_in(y, m):
    return 29 if m == 2 and _leap(y) else (31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)[m - 1]


def age_check(year, month, day, today, min_age):
    """The neutral age gate (owner approved 2026-11-26): the person types a birth date without being told the age needed and
    the device works out "adult" or "under" against min_age (18 or the country's higher age); the date is then forgotten and
    only adult yes and the day it was checked are kept. "no_such_date" for a date that does not exist, lies in the future or
    is more than oldest_years ago. today is (year, month, day). A 29 February birthday counts from 1 March in other years."""
    A = SIGN_UP["age"]
    ty, tm, td = today
    if not all(isinstance(x, int) and not isinstance(x, bool) for x in (year, month, day)):
        return "no_such_date"
    if not (1 <= month <= 12) or not (1 <= day <= _days_in(year, month)) or year < 1:
        return "no_such_date"
    if (year, month, day) > (ty, tm, td) or ty - year > A["oldest_years"]:
        return "no_such_date"
    bm, bd = (3, 1) if (month, day) == (2, 29) and not _leap(ty) else (month, day)
    age = ty - year - (1 if (tm, td) < (bm, bd) else 0)
    return "adult" if age >= min_age else "under"


def age_blocked(refused_at, cleared_at=None):
    """True while someone who came out under age is blocked on that device, network or number. There is no retry by
    retyping and no wait that ends by itself: only the licensed partner's ID check clears it (cleared after the refusal)."""
    return refused_at is not None and (cleared_at is None or cleared_at < refused_at)


def legal_name_problem(name):
    """None when the legal name (as on the ID document) is acceptable, else why. Kept apart from the display name."""
    n = " ".join((name or "").split())
    if len(n) < SIGN_UP["legal_name"]["min"]:
        return "too_short"
    if len(n) > SIGN_UP["legal_name"]["max"]:
        return "too_long"
    if any(ch.isdecimal() for ch in n):
        return "no_digits"
    return None


# ---- display names (REAL NAME UPDATE, blueprint 103) ---------------------------------------------------------------------
DISPLAY = W["display_name"]
NAME_HELP = W["name_help"]
LEGAL_USES = {u["id"]: u for u in W["legal_name_uses"]}
_CONTACT = re.compile(r"\d[\d\s().-]{5,}\d|[^\s@]+@[^\s@]+\.[^\s@]+|https?://|www\.|\b[a-z0-9-]+\.(?:com|net|org|app|io)\b", re.I)


def display_name_tidy(name):
    """The display name as kept: exactly as typed, only runs of spaces made one and the ends trimmed."""
    return " ".join((name or "").split())


def display_name_problem(name, checked=()):
    """None when a display name may be used, else why (catalog/ways-in.v1.json display_name refused). Any script is fine and
    the name is kept as typed. checked: display names of accounts whose identity is checked, which nobody else may copy."""
    n = display_name_tidy(name)
    if len(n) < DISPLAY["min"]:
        return "empty"
    if len(n) > DISPLAY["max"]:
        return "too_long"
    if _CONTACT.search(n) or sum(ch.isdecimal() for ch in n) >= 7:
        return "contact"
    if not any(unicodedata.category(ch)[0] in "LN" for ch in n):
        return "emoji_only"
    from core import usernames as U
    words = [w for w in re.split(r"[^\w]+", n.lower()) if w]
    brand = {U.skeleton(w) for w in U.RESERVED if w.startswith(("lynk", "cruxomni"))}   # LynkOmni's own names
    if U.skeleton("".join(words)) in U._RESERVED_SKELETONS or any(U.skeleton(w) in brand for w in words):
        return "reserved"   # the whole name may not be a reserved username, and no word of it LynkOmni's own brand
    if n.lower() in {display_name_tidy(c).lower() for c in checked}:
        return "copies_checked"
    return None


def display_name_start(legal_name):
    """What the display name box starts with: the given name (the first word of the legal name)."""
    parts = (legal_name or "").split()
    return parts[0] if parts else ""


def display_change_allowed(changed_at, now):
    """At most changes.max changes within changes.window_days (the first name chosen at sign-up does not count)."""
    window = DISPLAY["changes"]["window_days"] * DAY
    return sum(1 for t in changed_at if now - t < window) < DISPLAY["changes"]["max"]


def was_called(history, now):
    """The earlier display name shown as "was called" for was_called_days after a change; history is [(name, at)] oldest
    first. None when there is nothing to show."""
    if len(history) < 2:
        return None
    name, at = history[-1][0], history[-1][1]
    return history[-2][0] if now - at < DISPLAY["was_called_days"] * DAY and history[-2][0] != name else None


def legal_name_use(use):
    """The registered use of the legal name (receiver and reason), or None: anything not listed is refused by the gate."""
    return LEGAL_USES.get(use)


def basic_phone_allows(act, has_email):
    """An account opened on a basic phone (phone number and PIN only) is limited until an email is added."""
    return has_email or act not in BASIC["limited"]


# ---- sign-in ------------------------------------------------------------------------------------------------------------
def identifier_kind(text):
    """username, email or phone, read from what the person typed (the same box takes all three)."""
    t = (text or "").strip()
    if "@" in t:
        return "email"
    digits = sum(ch.isdecimal() for ch in t)
    if t.startswith("+") or (digits >= 6 and digits >= len(t.replace(" ", "")) - 1):
        return "phone"
    return "username"


def sign_in_ways(has, strongest=False):
    """The ways this person can sign in with, strongest first; strongest protection mode keeps only passkeys and keys.
    Codes by email or text come last and never alone open a new device (an extra check follows)."""
    order = [w for w in W["ways"] if w["kind"] in ("sign_in", "code") and w["id"] in has]
    if any(w["id"] in W["free_first"]["free_ways"] for w in order):
        order = [w for w in order if w["id"] != "text_code"]    # a text code only when no free way exists (owner, 2026-11-26)
    if strongest:
        order = [w for w in order if w["id"] in PROTECT["strongest_mode"]["only"]]
    return [w["id"] for w in sorted(order, key=lambda w: -w["strength"])]


def extra_checks(has):
    """The extra checks a person has turned on, strongest first."""
    return [w["id"] for w in sorted((w for w in W["ways"] if w["kind"] == "extra" and w["id"] in has), key=lambda w: -w["strength"])]


def code_valid(sent_at, now, asking_device, device):
    """A code by email or text lasts 5 minutes and only works on the device that asked for it."""
    c = SIGN_IN["codes"]
    return now - sent_at <= c["lifetime_s"] and (not c["only_asking_device"] or asking_device == device)


def offline_sign_in(known_device, role, days_offline):
    """Offline sign-in only on a device already signed in online with that account, within its role's days. (ok, why)"""
    if not known_device:
        return False, "sign_in_online_first"
    if days_offline > OFFLINE["back_online_days"].get(role, 7):
        return False, "go_online"
    return True, None


# ---- protections --------------------------------------------------------------------------------------------------------
def unusual(history, attempt, tries=0):
    """Why a sign-in looks unusual: a new country, a journey too fast between two countries, or many tries. history is a
    list of {country, at} of earlier sign-ins, attempt the new one. Places are countries only, never positions."""
    u = PROTECT["unusual"]
    out = []
    seen = {h["country"] for h in history}
    if history and attempt["country"] not in seen:
        out.append("new_country")
    last = max(history, key=lambda h: h["at"]) if history else None
    if last and last["country"] != attempt["country"] and attempt["at"] - last["at"] < u["journey_hours"] * HOUR:
        out.append("impossible_journey")
    if tries >= u["many_tries"]:
        out.append("many_tries")
    return out


def country_allowed(lock, country):
    """The optional country lock: an empty lock allows every country."""
    return not lock or country in lock


def old_device(last_used, now):
    """A device unused for 90 days is signed out."""
    return now - last_used >= PROTECT["old_devices_days"] * DAY


def session_hours(remember):
    """Remember this device keeps the session for 30 days; otherwise 12 hours (shared computers)."""
    r = PROTECT["remember_device"]
    return r["remembered_days"] * 24 if remember else r["not_remembered_hours"]


def anti_phishing_problem(word):
    w = (word or "").strip()
    a = PROTECT["anti_phishing_word"]
    if len(w) < a["min"]:
        return "too_short"
    if len(w) > a["max"]:
        return "too_long"
    return None


def backup_codes_left_note(left):
    """'make_new' once only remind_at or fewer codes are left, 'none_left' at zero, else None."""
    if left <= 0:
        return "none_left"
    return "make_new" if left <= W["backup_codes"]["remind_at"] else None


def checkup(have):
    """The security checkup: every item still missing, in the register's order, each with its fix."""
    return [i for i in PROTECT["checkup"]["items"] if not have.get(i)]


# ---- recovery -----------------------------------------------------------------------------------------------------------
def recovery_ways(has):
    """The ways back in this person actually has, strongest first, each with its wait in hours."""
    return [dict(w) for w in RECOVERY["ways"] if w["id"] in has]


def never_allowed(way):
    return way in RECOVERY["never"]


def restricted(act, recovered_at, now):
    """For 24 hours after a recovery: no payouts, payout changes, downloads, card changes or contact changes."""
    return recovered_at is not None and act in RECOVERY["restricted"] and now - recovered_at < RECOVERY["restricted_h"] * HOUR


def contacts_confirmed(confirmations, contacts):
    """Recovery contacts: enough different people on the person's own list have confirmed."""
    ok = {c for c in confirmations if c in contacts}
    return len(ok) >= W["recovery_contacts"]["confirm_min"]


def contacts_problem(contacts):
    n = len(set(contacts))
    rc = W["recovery_contacts"]
    if n < rc["min"]:
        return "too_few"
    if n > rc["max"]:
        return "too_many"
    return None


def to_strongest(failed):
    """Repeated failed recovery attempts move the account into the strongest protection mode for a time."""
    return failed >= RECOVERY["failed_attempts_to_strongest"]


# ---- resets -------------------------------------------------------------------------------------------------------------
def may_reset(what, by, own=False, online=True):
    """Who may reset what, online or offline. by is self, owner, manager, shop, agent_point, card_issuer, key_owner,
    another_admin, lynkomni_staff_with_agreement, successor or election_rules. Returns (ok, why)."""
    r = RESETS.get(what)
    if r is None:
        return False, "unknown"
    if r.get("never"):
        return False, "never"
    if by not in r["who"]:
        return False, "not_allowed"
    if r.get("never_own") and own:
        return False, "not_own"
    if not online and r["where"] == "online":
        return False, "go_online"
    return True, None


# ---- point 4: the phone owner check (only where deep identity is needed) -----------------------------------------------
OWNER = W["phone_owner"]


def owner_check_needed(activity):
    """Only the activities in the register need the real owner of the number; everyday use never does."""
    return activity in OWNER["activities"]


def owner_payer(activity):
    """Who pays for the check: "partner" (the licensed partner's own identity check, at its own cost) or "requester" (the one who
    asks for it). Never LynkOmni and never the person being checked (owner, 2026-11-26)."""
    return OWNER["payers"][activity]


def owner_check_method(network_ready, business=False, registered_name_supported=False, payer="requester"):
    """Which check applies: for a partner's service, the partner's own identity check; otherwise the mobile network where it offers
    the check (a business by its registered name where supported), else the identity partner's ID document check (for a business,
    the owner's own), paid by the one who asks."""
    if payer == "partner":
        return "partner"
    if network_ready and (not business or registered_name_supported):
        return "registered_name" if business else "network"
    return "owner_id_document" if business else "id_document"


def owner_check_outcome(answer, sim_changed_at, now):
    """What the network's answer means. A recent SIM change makes the activity wait, whatever the answer.
    Returns {"result": go | fix | stop | wait, "fixes": [...], "until": time or None}."""
    wait = OWNER["sim_swap_wait_hours"] * HOUR
    if sim_changed_at is not None and now - sim_changed_at < wait:
        return {"result": "wait", "fixes": [], "until": sim_changed_at + wait}
    result = OWNER["answers"].get(answer)
    if result is None:
        raise ValueError("unknown answer")
    fixes = OWNER["partial_fixes"] if result == "fix" else OWNER["no_match_fixes"] if result == "stop" else []
    return {"result": result, "fixes": list(fixes), "until": None}


def owner_match_valid(matched_at, now, number_changed=False, sim_changed_at=None):
    """A match is kept for a time for the same number; a new number or a SIM change since the match asks again."""
    if matched_at is None or number_changed:
        return False
    if sim_changed_at is not None and sim_changed_at > matched_at:
        return False
    return now - matched_at < OWNER["match_valid_days"] * DAY


# ---- PASSWORD UPDATE (owner 2026-12-02, master blueprint section 107; NIST SP 800-63B-4) -----------------------------------
# Length is what makes a password strong: no forced mix of letters, digits and symbols, spaces and every script allowed, paste
# and password managers welcome. Common and compromised passwords are refused; the person's own details are flagged.
_COMMON_WORDS = frozenset(COMMON["words"])
_RUNS = ("abcdefghijklmnopqrstuvwxyz", "0123456789") + tuple(COMMON["keyboard_rows"])
_TAIL = re.compile(r"^[0-9!@#$%^&*.?_-]+|[0-9!@#$%^&*.?_-]+$")


def password_norm(password):
    """The form every check compares: NFC, lower case, spaces removed."""
    return "".join(unicodedata.normalize("NFC", password or "").lower().split())


def password_length(password):
    """Characters after Unicode NFC, in any script (an accent typed on its own still counts once)."""
    return len(unicodedata.normalize("NFC", password or ""))


def password_min(two_factor=False):
    return PASSWORD["min_with_two_factor"] if two_factor else PASSWORD["min_alone"]


def password_common(password):
    """True for a password on the common list (also with digits or symbols only added before or after), one short part
    repeated, or a straight run along the alphabet, the digits or a keyboard row (either way)."""
    n = password_norm(password)
    if not n:
        return True                                              # nothing but spaces
    if n in _COMMON_WORDS or _TAIL.sub("", n) in _COMMON_WORDS:
        return True
    if re.fullmatch(r"(.{1,4})\1+", n, re.S):
        return True
    return any(n in run or n in run[::-1] for run in _RUNS)


def password_personal(password, personal=()):
    """True when the password holds the person's own details: username, the part of the email before @, a part of the name,
    or six or more digits of the phone number."""
    n = password_norm(password)
    for part in personal or ():
        p = password_norm(part)
        if not p:
            continue
        if "@" in p:
            p = p.split("@", 1)[0]
        digits = "".join(ch for ch in p if ch.isdecimal())
        if digits and len(digits) >= 6 and len(digits) >= len(p) - 1:
            if digits[-6:] in "".join(ch for ch in n if ch.isdecimal()):
                return True
            continue
        if len(p) >= 3 and p in n:
            return True
    return False


def password_meter(password, problems=(), personal=False):
    """weak, fair, strong or very_strong: refused passwords are weak; then length decides, and the person's own details or
    very few different characters keep it at fair at most."""
    if problems:
        return "weak"
    n, length = password_norm(password), password_length(password)
    distinct = len(set(n))
    if length >= PASSWORD["very_strong_from"] and distinct >= PASSWORD["very_strong_distinct"]:
        level = "very_strong"
    elif length >= PASSWORD["min_alone"]:
        level = "strong"
    elif length >= PASSWORD["min_with_two_factor"]:
        level = "fair"
    else:
        level = "weak"
    if (personal or distinct < 4) and level in ("strong", "very_strong"):
        level = "fair"
    return level


def password_check(password, confirm=None, personal=(), two_factor=False, compromised=False):
    """Everything the screen and the cloud need: the problems that refuse it (too_short, too_long, common, compromised,
    mismatch), the flags that only warn (personal), the meter and the minimum for this account."""
    length, problems = password_length(password), []
    if length < password_min(two_factor):
        problems.append("too_short")
    if length > PASSWORD["max"]:
        problems.append("too_long")
    if password_common(password):
        problems.append("common")
    if compromised:
        problems.append("compromised")
    if confirm is not None and unicodedata.normalize("NFC", confirm) != unicodedata.normalize("NFC", password or ""):
        problems.append("mismatch")
    flags = ["personal"] if password_personal(password, personal) else []
    strength = [p for p in problems if p != "mismatch"]
    return {"ok": not problems, "problems": problems, "flags": flags, "min": password_min(two_factor), "max": PASSWORD["max"],
            "meter": password_meter(password, strength, bool(flags)), "meets_alone": not strength and length >= PASSWORD["min_alone"]}


def change_password_address(path):
    """Where a password manager is sent when a person asks it to change a password: the standard address opens the account's own page,
    which asks for the step-up card before anything changes. Any other address is not answered here."""
    a = PASSWORD["change_address"]
    return a["opens"] if path == a["well_known"] else None


def password_wait(tries):
    """Seconds to wait after this many wrong passwords in a row: never a wipe and never locked for good."""
    w = PASSWORD["wrong_tries"]
    if tries >= w["long_wait_after"]:
        return w["long_wait_s"]
    if tries >= w["wait_after"]:
        return w["wait_s"]
    return 0


def two_factor_off_allowed(meets_alone):
    """Turning 2FA off keeps the account safe only when the password is long enough on its own (15 or more)."""
    return bool(meets_alone)


# ---- step-up: crucial actions ask again, even when signed in (owner 2026-12-02) -----------------------------------------
def step_up_needed(action):
    return action in STEP_UP["actions"]


def step_up_options(has):
    """All three options, always in the same order; each says whether this person has it ready. Any one ready option is
    enough; one that is not set up yet still shows, with how to add it."""
    have = set(has or ())
    ready = {"password": "password" in have, "passkey": "passkey" in have,
             "two_factor": any(w in have for w in STEP_UP["two_factor_ways"])}
    return [{"option": o, "ready": ready[o], "via": [w for w in STEP_UP["two_factor_ways"] if w in have] if o == "two_factor" else [o]}
            for o in STEP_UP["options"]]


def step_up_valid(passed_at, passed_for, action, now):
    """A step-up counts for the action it was asked for, for a short time only."""
    if passed_at is None or now - passed_at > STEP_UP["valid_s"] or now < passed_at:
        return False
    return passed_for == action or not STEP_UP["per_action"]
