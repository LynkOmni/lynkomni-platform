#!/usr/bin/env python3
"""Everything an emulator needs from the rest of LynkOmni, printed as JSON for web/build.mjs.
Logos and icons come from the brand module, pictures from the visuals module, words from the design tokens, the country
from the country pack and the on/off state from the provider ledger. Nothing here is typed by hand."""
import functools, json, os, re, sys
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
import brand, providers, visuals  # noqa: E402
from services import billing, translation  # noqa: E402
from core import build_sections, health_rules  # noqa: E402
from core.money import CURRENCIES, USD_RATES  # noqa: E402

SAMPLE = "XX"                                     # the neutral sample pack: the emulator opens on it, never on a real country (Step 0, blueprint 42 A)
METHOD_ITEMS = {"mobile_money": ["momo_mtn", "airtel_money"], "card": ["card_acquirer"]}


def svg(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


# Shared word packs: an emulator that imports the module carries the folder's words too (one translation, used everywhere).
SHARED_WORDS = (("ts/src/orbitsite.js", os.path.join("web", "saver")), ("ts/src/planspage.js", os.path.join("web", "saver")), ("ts/src/savertoolview.js", os.path.join("web", "saver")), ("ts/src/switchview.js", os.path.join("web", "switches")), ("ts/src/maintview.js", os.path.join("web", "switches")), ("occupancylive", os.path.join("web", "occupancy")), ("ts/src/essentialview.js", os.path.join("web", "essential")), ("ts/src/providerphone.js", os.path.join("web", "essential")), ("ts/src/officeview.js", os.path.join("web", "essential")), ("ts/src/officeview.js", os.path.join("web", "betting")), ("ts/src/betself.js", os.path.join("web", "betting")), ("ts/src/peopleview.js", os.path.join("web", "people")), ("ts/src/voteview.js", os.path.join("web", "vote")), ("ts/src/myvotes.js", os.path.join("web", "vote")), ("ts/src/shell.js", os.path.join("web", "shell")), ("ts/src/deviceshell.js", os.path.join("web", "shell")), ("ts/src/queuedesk.js", os.path.join("web", "shell")), ("ts/src/surveydesk.js", os.path.join("web", "shell")), ("ts/src/trackview.js", os.path.join("web", "tracking")), ("ts/src/emulator.js", os.path.join("web", "pos")), ("ts/src/ads.js", os.path.join("web", "pos")), ("ts/src/placeholder.js", os.path.join("web", "wait")), ("ts/src/sharedview.js", os.path.join("web", "shared")), ("ts/src/mychecks.js", os.path.join("web", "check")), ("ts/src/mychecks.js", os.path.join("web", "office")), ("ts/src/mychecks.js", os.path.join("web", "work")), ("ts/src/checkpage.js", os.path.join("web", "check")), ("ts/src/checkpage.js", os.path.join("web", "office")), ("ts/src/checkpage.js", os.path.join("web", "work")), ("ts/src/scanview.js", os.path.join("web", "check")), ("ts/src/checkphone.js", os.path.join("web", "check")), ("ts/src/scanview.js", os.path.join("web", "office")), ("ts/src/scanview.js", os.path.join("web", "work")), ("ts/src/scanview.js", os.path.join("web", "person")), ("ts/src/officeview.js", os.path.join("web", "check")), ("ts/src/officeview.js", os.path.join("web", "academy")), ("ts/src/academylearn.js", os.path.join("web", "academy")), ("ts/src/mycards.js", os.path.join("web", "cards")), ("ts/src/mywallet.js", os.path.join("web", "wallet")), ("ts/src/myrewards.js", os.path.join("web", "rewards")), ("ts/src/officeview.js", os.path.join("web", "rewards")), ("ts/src/officeview.js", os.path.join("web", "person")), ("ts/src/hints.js", os.path.join("web", "shell")), ("ts/src/footer.js", os.path.join("web", "footer")), ("ts/src/appshell.js", os.path.join("web", "navigation")), ("ts/src/queryview.js", os.path.join("web", "query")), ("ts/src/queryview.js", os.path.join("web", "querychecks")), ("ts/src/chatview.js", os.path.join("web", "chat")), ("ts/src/assistview.js", os.path.join("web", "assist")), ("ts/src/wrongview.js", os.path.join("web", "assist")), ("ts/src/qualityview.js", os.path.join("web", "assist")), ("ts/src/checkdeskview.js", os.path.join("web", "assist")), ("ts/src/officeview.js", os.path.join("web", "office")), ("ts/src/officeview.js", os.path.join("web", "alerts")), ("ts/src/officeview.js", os.path.join("web", "rian")), ("ts/src/deskdemo.js", os.path.join("web", "market")), ("ts/src/cartdemo.js", os.path.join("web", "checkout")), ("ts/src/officeview.js", os.path.join("web", "portal")), ("ts/src/officeview.js", os.path.join("web", "devdocs")), ("ts/src/workview.js", os.path.join("web", "work")), ("ts/src/waysview.js", os.path.join("web", "waysin")), ("ts/src/fields.js", os.path.join("web", "fields")), ("ts/src/emailfield.js", os.path.join("web", "fields")), ("ts/src/surveydesk.js", os.path.join("web", "fields")), ("ts/src/partnerhub.js", os.path.join("web", "shell")), ("ts/src/history.js", os.path.join("web", "shell")), ("ts/src/emkit.js", os.path.join("web", "shell")))   # the device kit's settings words (emk_) live in the shell words   # Partner Hub Connect shows the shell's staff PIN pad


def uses_shell(emulator):
    """An emulator built on the shared shell (ts/src/shell.ts) also carries the shell's own words (web/shell)."""
    with open(os.path.join(ROOT, "web", "emulators", emulator, "app.ts"), encoding="utf-8") as f:
        return "ts/src/shell.js" in f.read()


# Word folders a page carries when it uses the module anywhere, even through another shared part (the footer and the
# shell use ts/src/names.ts): every Lynk name a page shows must carry its plain word (catalog/names.v1.json).
DEEP_WORDS = (("jobsui", os.path.join("web", "jobs")), ("jobspage", os.path.join("web", "jobopen")), ("jobsassist", os.path.join("web", "jobhelp")), ("jobsnote", os.path.join("web", "jobhelp")), ("jobsphone", os.path.join("web", "jobphone")), ("jobsdesk", os.path.join("web", "jobsdesk")), ("votestationview", os.path.join("web", "votestation")), ("voteview", os.path.join("web", "vote")), ("schoolkiosk", os.path.join("web", "schoolkiosk")), ("rentkiosk", os.path.join("web", "schoolkiosk")), ("classroomview", os.path.join("web", "classroom")), ("classroomview", os.path.join("web", "academy")), ("saverline", os.path.join("web", "checkout")), ("ownroles", os.path.join("web", "ownroles")), ("realhere", os.path.join("web", "realhere")), ("mapwall", os.path.join("web", "mapwall")), ("screenplan", os.path.join("web", "screenplan")), ("scansteps", os.path.join("web", "scansteps")), ("scansteps", os.path.join("web", "tracking")), ("arriveboard", os.path.join("web", "arriveboard")), ("placechat", os.path.join("web", "placechat")), ("placechat", os.path.join("web", "chat")), ("trackhere", os.path.join("web", "trackhere")), ("trackhere", os.path.join("web", "tracking")), ("askhere", os.path.join("web", "askhere")), ("visitend", os.path.join("web", "visitend")), ("visitorlive", os.path.join("web", "visits")), ("soundview", os.path.join("web", "sounds")), ("noticedevice", os.path.join("web", "notice")), ("noticecards", os.path.join("web", "notice")), ("noticemore", os.path.join("web", "notice")), ("noticeinstall", os.path.join("web", "notice")), ("notify", os.path.join("web", "notice")), ("screenshow", os.path.join("web", "screenshow")), ("orderboard", os.path.join("web", "orderboard")), ("errorbox", os.path.join("web", "fields")), ("alertcard", os.path.join("web", "alerts")), ("medtodo", os.path.join("web", "todo")), ("reportform", os.path.join("web", "reportform")), ("statussay", os.path.join("web", "statusline")), ("statusview", os.path.join("web", "statusline")), ("names", os.path.join("web", "names")), ("nameinfo", os.path.join("web", "nameinfo")), ("plans", os.path.join("web", "plans")), ("outlink", os.path.join("web", "outlink")), ("permissions", os.path.join("web", "permissions")), ("mapframe", os.path.join("web", "map")), ("passview", os.path.join("web", "passes")), ("workapps", os.path.join("web", "permissions")), ("workapps", os.path.join("web", "waysin")), ("portalbuyer", os.path.join("web", "portal")), ("supplierpage", os.path.join("web", "portal")), ("suggestview", os.path.join("web", "suggest")), ("adpagesview", os.path.join("web", "advert")), ("blogview", os.path.join("web", "blog")), ("ideasview", os.path.join("web", "ideas")), ("menuorder", os.path.join("web", "menuorder")), ("personframe", os.path.join("web", "person")), ("personframe", os.path.join("web", "navigation")), ("checkoutview", os.path.join("web", "checkout")), ("savedposts", os.path.join("web", "blog")), ("marketview", os.path.join("web", "market")), ("mapview", os.path.join("web", "map")), ("mapphone", os.path.join("web", "map")), ("bookhouse", os.path.join("web", "bookhouse")), ("bookhouse", os.path.join("web", "office")), ("bookcust", os.path.join("web", "bookcust")), ("bookcust", os.path.join("web", "office")), ("docsview", os.path.join("web", "devdocs")), ("hwview", os.path.join("web", "hardware")), ("rianview", os.path.join("web", "rian")), ("gateview", os.path.join("web", "gate")), ("camview", os.path.join("web", "cctv")), ("camview", os.path.join("web", "gate")), ("cambasic", os.path.join("web", "cctv")), ("cambasic", os.path.join("web", "gate")), ("gatepass", os.path.join("web", "gate")), ("gatephone", os.path.join("web", "gate")), ("xcphone", os.path.join("web", "exchange")), ("adphone", os.path.join("web", "advert")), ("exchangephone", os.path.join("web", "exchange")), ("xcboard", os.path.join("web", "exchange")))


def imported_modules(emulator):
    """The names of every ts/src module the emulator imports, directly or through another module."""
    import re
    return set(re.findall(r'^import\s+(?!type\b)[^;]*?from\s+"[./]*(?:ts/src/)?([a-z]+)\.js";', imported_sources(emulator), re.M))


# Pages that draw a chat only in their later part (LynkChat's team inbox in the owner's browser; ts/src/later.ts): the chat's words
# and the two profile pictures travel with them too, although the first part never names the chat.
LATE_CHAT = ("owner-web",)
# The same for LIVE ALERTS: sea, air, stock and project pages draw an alert only in the later part (tests/test_alerts.py checks every page).
LATE_ALERTS = ("owner-web", "merchant-phone")
# LynkExchange for a business (ts/src/xcdesk.ts) is drawn in the later part of the owner's browser and the Business app: its words travel too.
LATE_EXCHANGE = ("owner-web", "merchant-phone")
# The same for the maps inside the office pages (ts/src/placemap.ts on the one map frame, MAP).
LATE_MAPS = ("owner-web", "merchant-phone", "booking-page")


def map_frame_words():
    """Every word the one map frame shows (ts/src/mapframe.ts, ts/src/fleetmap.ts): a page whose maps are in its later part carries them."""
    import re
    with open(os.path.join(ROOT, "catalog", "map.v1.json"), encoding="utf-8") as f:
        out = {f"mp_r_{k}" for k in json.load(f)["reports"]["kinds"]}          # road news, each kind by its name
    for name in ("mapframe", "fleetmap", "maptools"):
        with open(os.path.join(ROOT, "ts", "src", f"{name}.ts"), encoding="utf-8") as f:
            out |= set(re.findall(r'"(mp_[a-z0-9_]+|pm_[a-z0-9_]+)"', f.read()))
    return out


def shared_folders(emulator):
    with open(os.path.join(ROOT, "web", "emulators", emulator, "app.ts"), encoding="utf-8") as f:
        src = f.read()
    mods = imported_modules(emulator)
    deep = [folder for module, folder in DEEP_WORDS if module in mods]
    return list(dict.fromkeys([folder for module, folder in SHARED_WORDS if module in src and os.path.isdir(os.path.join(ROOT, folder))] + deep + ([os.path.join("web", "chat")] if emulator in LATE_CHAT else []) + ([os.path.join("web", "exchange")] if emulator in LATE_EXCHANGE else []) + ([os.path.join("web", "alerts")] if emulator in LATE_ALERTS else []) + ([os.path.join("web", "map")] if emulator in LATE_MAPS else [])))


def _packs(base):
    """English from strings.en.json plus every pack in i18n/ that was made from that exact English.
    A missing or out-of-date pack is left out here (the screen falls back to English) and fails tests/test_translation_packs.py."""
    with open(os.path.join(base, "strings.en.json"), encoding="utf-8") as f:
        source = json.load(f)
    fresh = translation.build_pack(source, "en")["source_sha256"]
    out = {}
    for lang in translation.languages():
        if lang == "en":
            pack = translation.build_pack(source, "en")
        else:
            path = os.path.join(base, "i18n", f"{lang}.json")
            if not os.path.isfile(path):
                continue
            with open(path, encoding="utf-8") as f:
                pack = json.load(f)
            if pack.get("source_sha256") != fresh:
                continue
        out[lang] = {"native": pack["native"], "dir": pack["dir"], "texts": pack["texts"]}
    return out


# The MASTER UPDATE section 1 parts (the bell, sign-in parts, LynkAssist, breadcrumbs): their words travel only in a file that
# shows them, so a device that does not import them never carries their words (size budget).
PART_MODULES = ("queuevideo.ts", "tillpart.ts", "tablepart.ts", "adsalesview.ts", "legaldeskview.ts", "lookreviewview.ts", "checktrustview.ts", "checkreport.ts", "explain.ts", "supportmail.ts", "sentme.ts", "devicekit.ts", "signin.ts", "notify.ts", "assist.ts", "breadcrumbs.ts", "attenddesk.ts", "queuedesk.ts", "surveydesk.ts", "peoplehub.ts", "afterpay.ts", "officeview.ts", "workview.ts", "waysview.ts", "ads.ts", "hints.ts", "emkit.ts", "placeholder.ts", "brandview.ts", "meshview.ts",
                "queryask.ts", "queryown.ts", "queryhist.ts", "queryhard.ts", "querynews.ts", "querysee.ts", "querymore.ts", "querysite.ts", "querydesk.ts", "queryauto.ts", "querycheck.ts", "querycontent.ts", "queryembed.ts", "queryfile.ts", "querylinks.ts", "querylive.ts", "queryrank.ts", "queryrivals.ts", "querysearch.ts", "querysample.ts", "queryview.ts", "queryweb.ts", "querywords.ts")   # ads and hints: their words travel only with pages that import them
PART_WORDS = {"queuevideo.ts": ("qv_",), "tillpart.ts": ("tp_",), "tablepart.ts": ("tb_",), "explain.ts": ("ex_",), "learn.ts": ("ln_",), "checkreport.ts": ("ctr_",), "supportmail.ts": ("spm_",), "sentme.ts": ("sme_",), "signin.ts": ("pin_", "match_"), "notify.ts": ("ntf_", "msg_"), "assist.ts": ("as_",), "breadcrumbs.ts": ("crumbs",), "peopleparts.ts": ("ppl_",),
              "attenddesk.ts": ("ppl_at_",), "timecardview.ts": ("ppl_tc_",), "visitdesk.ts": ("ppl_vk_",), "attendinsideview.ts": ("ppl_ai_",), "attendplanview.ts": ("ppl_ap_",), "queuedesk.ts": ("ppl_qu_",), "queuerulesview.ts": ("ppl_ql_",), "queuecounterview.ts": ("ppl_qn_",), "queuemanageview.ts": ("ppl_qm_", "ppl_qn_done"), "surveydesk.ts": ("ppl_sv_",),   # build section 3B: each desk's own words travel only with that desk
              "emkit.ts": ("emk_",), "meshview.ts": ("mh_",), "emulatorpanel.ts": ("emp_",),
              "appshell.ts": ("nv_",), "chatview.ts": ("ch_",), "assistview.ts": ("at_",), "wrongview.ts": ("aw_",), "officeview.ts": ("of_",), "workview.ts": ("wk_",), "waysview.ts": ("wy_",),
              "fields.ts": ("fd_country", "fd_example", "fd_long", "fd_short", "fd_range", "fd_ok"), "emailfield.ts": ("fd_email",), "errorbox.ts": ("fd_error", "fd_warning", "fd_info", "fd_success", "fd_our_side", "fd_ref", "fd_try_again", "fd_contact_support", "fd_one_to_fix", "fd_things_to_fix", "fd_go_to", "fd_owner_", "fd_choose_other", "fd_type_again", "fd_wait_", "fd_ask_manager", "fd_check_retry", "fd_go_online", "fd_match_retry", "fd_use_", "fd_needs_approval", "fd_sign_in", "fd_smaller_amount", "fd_enter_cash", "fd_add_item"),
              "codefield.ts": ("fd_code",), "history.ts": ("hi_",), "brandview.ts": ("bd_",), "rianownview.ts": ("rn_own_",)}   # section 4C: each field part's words travel only with pages that use it                                                                   # section 4 step B2: the menu words travel only with the app shell                                  # build section 3A: the Emulator Panel's device side and the panel


def with_late(src, path):
    """A page's code with the parts it takes from its later half read as imports: the page reaches them through ts/src/later.ts, so
    app.ts names only their types (late<typeof X>("X")), yet every word they show travels with the page (web/build.mjs LATER_ROOTS)."""
    import re
    if not path.endswith("app.ts"):
        return src
    later = set(re.findall(r'\blate<[^()"]*>\("(\w+)"\)', src))
    return re.sub(r'^import type (?=\{([^}]*)\}|[^;]*/(?:docs(?:live|view)|meshdemo)\.js";)',
                  lambda m: "import " if m[1] is None or later & set(re.findall(r"\w+", m[1])) or re.match(r'[^;]*/(?:docs(?:live|view)|riandemo)\.js";', src[m.end():]) else m[0], src, flags=re.M)


STEP_UP_ONLY = ("control-center",)          # screens that draw only the step-up card of ts/src/waysview.ts, never its sign-up or sign-in pages
def step_up_word(k): return k.startswith(("wy_su_", "wy_pw_")) or k == "wy_cancel"


def part_words_left_out(emulator):
    """The word prefixes of the parts this emulator does not import (true for every emulator, the full-shell ones included)."""
    # the hardware line's words are the device kit's own (emk_): a page that shows hardware without the whole kit needs them too
    return tuple(p for m, prefixes in PART_WORDS.items() if not (imports_part(emulator, m) or (m == "emkit.ts" and imports_part(emulator, "hardware.ts"))) for p in prefixes)


def imported_sources(emulator):
    """The emulator's app.ts and every TypeScript module it imports, directly or through another module."""
    import re
    seen, todo, out = set(), [os.path.join(ROOT, "web", "emulators", emulator, "app.ts")], []
    while todo:
        path = todo.pop()
        if path in seen or not os.path.isfile(path):
            continue
        seen.add(path)
        with open(path, encoding="utf-8") as f:
            src = with_late(f.read(), path)
        out.append(src)
        todo += [os.path.join(ROOT, "ts", "src", f"{n}.ts") for n in re.findall(r'^import\s+(?!type\b)[^;]*?from\s+"[./]*(?:ts/src/)?([a-z]+)\.js";', src, re.M)]
    return "\n".join(out)


def imported_literals(emulator):
    """Every word-name-like string written in the code this emulator really includes (tests/test_words_guard.py checks the same)."""
    import re
    return set(re.findall(r"[\"'`]([a-z][a-z0-9]*_[a-z0-9_]+)[\"'`]", imported_sources(emulator)))


def imports_part(emulator, module):
    """True when the emulator's app.ts imports the part, directly or through a shared module it imports (the device kit and the
    device shell bring the bell, LynkAssist, breadcrumbs and the PIN pad to every Business app device, build section 3)."""
    import re
    seen, todo = set(), [os.path.join(ROOT, "web", "emulators", emulator, "app.ts")]
    while todo:
        path = todo.pop()
        if path in seen or not os.path.isfile(path):
            continue
        seen.add(path)
        with open(path, encoding="utf-8") as f:
            src = with_late(f.read(), path)
        for name in re.findall(r'^import\s+(?!type\b)[^;]*?from\s+"[./]*(?:ts/src/)?([a-z]+)\.js";', src, re.M):
            todo.append(os.path.join(ROOT, "ts", "src", f"{name}.ts"))
    return os.path.join(ROOT, "ts", "src", module) in seen


def used_keys(emulator, keys):
    """The shared POS words an emulator can show: every key written as a string in its app.ts or in the shared TypeScript it
    bundles, and every key under a prefix it builds at run time (t(`svc_${...}`)). Only those travel in its file (size budget)."""
    import re
    src = ""
    for path in [os.path.join(ROOT, "web", "emulators", emulator, "app.ts")] + [os.path.join(ROOT, "ts", "src", f) for f in os.listdir(os.path.join(ROOT, "ts", "src"))
                 if f.endswith(".ts") and not f.endswith(".generated.ts") and (f not in PART_MODULES or imports_part(emulator, f))]:
        with open(path, encoding="utf-8") as f: src += f.read()
    literal = set(re.findall(r"[\"'`]([a-z][a-z0-9_]*)[\"'`]", src))
    prefixes = set(re.findall(r"`([a-z][a-z0-9_]*_)\$\{", src))
    return {k for k in keys if k in literal or any(k.startswith(p) for p in prefixes)}



def storefront_plans():
    """Storefront plans for My Storefront (services/billing.py, locked) and the minimum account age (core/workspaces.py)."""
    from services import billing
    from core import workspaces
    return {"tiers": list(billing.STOREFRONT_TIERS), "prices_usd": dict(zip(billing.STOREFRONT_TIERS, billing.STOREFRONT_PRICES)),
            "share_bps": dict(zip(billing.STOREFRONT_TIERS, billing.STOREFRONT_SHARE_BPS)), "min_age": workspaces.minimum_age()}

def people_plans():
    """What each plan of the three services allows, merged up to the tier, with its locked monthly price in USD."""
    from services import billing
    out = {}
    for short, family in (("attend", "lynkattend"), ("queue", "lynkqueue"), ("survey", "lynksurvey")):
        tiers, prices = billing.FAMILIES[family][2], billing.FAMILIES[family][3]
        out[short] = {}
        for i, tier in enumerate(tiers):
            ent = {}
            for d in billing.FEATURES[family][: i + 1]:
                ent.update(d)
            out[short][tier] = {"price_usd": prices[i], **{k: (list(v) if isinstance(v, tuple) else v) for k, v in ent.items()}}
    out["fees"] = {k: v for k, v in billing.SERVICE_FEES.items() if k.startswith(("queue_", "survey_"))}
    out["bundle_discount_bps"] = billing.PEOPLE_BUNDLE_DISCOUNT_BPS
    return out


def market_words(emulator, texts):
    """LynkMarket's words a page can show: the shop page's are all but the seller's desk's; the Business app's are those the desk names."""
    import re
    named, desk = imported_literals(emulator), set()
    with open(os.path.join(ROOT, "web", "emulators", emulator, "app.ts"), encoding="utf-8") as f:
        if "ts/src/deskdemo.js" in f.read():                      # reached through the page's later part (ts/src/later.ts)
            for m in ("marketdesk.ts", "deskdemo.ts", "outsideview.ts", "marketpublic.ts"):
                with open(os.path.join(ROOT, "ts", "src", m), encoding="utf-8") as g:
                    desk |= set(re.findall(r"[\"'`](mkd?_[a-z0-9_]+)[\"'`]", g.read()))
    buyer = "marketview" in imported_modules(emulator)
    return {k for k in texts if k in named or k in desk or (buyer and not k.startswith("mkd_"))}


def essential_words(emulator, words):
    """The words of Pay a provider this page can show: at a counter or a kiosk nothing of anybody's own, in an account no cash, and in the
    Business app only the list for many people (ts/src/essentialbulk.ts)."""
    import re
    if imports_part(emulator, "providerphone.ts"):                    # a basic phone: the menu's own words, no page words
        with open(os.path.join(ROOT, "ts", "src", "providerphone.ts"), encoding="utf-8") as f: src = f.read()
        return set(re.findall(r'"(es_[a-z_]+)"', src)) | imported_literals(emulator) | {k for k in words if k.startswith(("es_s_", "es_c_", "es_t_", "es_n_", "es_d_"))}
    if not imports_part(emulator, "essentialview.ts"):
        with open(os.path.join(ROOT, "ts", "src", "essentialbulk.ts"), encoding="utf-8") as f: return set(re.findall(r'"((?:es|of_page)_[a-z_]+)"', f.read())) | {"es_sample"}
    till = ("es_home", "es_low", "es_b_", "es_save", "es_name", "es_remind", "es_make_regular", "es_regular", "es_how_often", "es_e_", "es_most", "es_start", "es_split", "es_people", "es_shared", "es_bills", "es_due", "es_pay_it", "es_waits", "es_mine",
            "es_see", "es_remove", "es_find", "es_none", "es_show_all", "es_plan", "es_g_", "es_t_approval", "es_sample", "of_page")
    return {k for k in words if not k.startswith(("es_b_", "es_cash", "es_commission", "of_page") if emulator == "account-site" else till)}


def betting_words(emulator, words):
    """LynkBet's words a page can show: the office has its own (bx_), the board of ts/src/betself.ts only what it names, and a kiosk or an
    account the customer's screens."""
    import re
    if not imports_part(emulator, "betself.ts"): return {k for k in words if not k.startswith("bf_")}
    with open(os.path.join(ROOT, "ts", "src", "betself.ts"), encoding="utf-8") as f: src = f.read()
    board = set(re.findall(r'"(bf_[a-z_]+)"', src[src.index("export function bfBoardHtml"):])) | {"bf_home", "bf_draw", "bf_away"}
    with open(os.path.join(ROOT, "web", "emulators", emulator, "app.ts"), encoding="utf-8") as f: whole = "BetSelfView" in f.read()
    if not whole: return board
    if emulator == "shop-page": return {k for k in words if k.startswith(("bf_shop_", "bf_a_", "bf_typed", "bf_help")) or k in ("bf_licence", "bf_ahead", "bf_age", "bf_check", "bf_prepare", "bf_needs_net", "bf_coming")}
    own = ("bf_keep", "bf_tell", "bf_paper", "bf_none", "bf_drop", "bf_until", "bf_limit", "bf_break", "bf_stop_betting", "bf_sure", "bf_operator_keeps", "bf_mine")
    return {k for k in words if k.startswith("bf_") and k not in ("bf_starts", "bf_results", "bf_odds_move", "bf_board_offline") and not (emulator != "account-site" and k in own) and not k.startswith("bf_shop_") and k not in ("bf_licence", "bf_ahead")}


def checkout_words(emulator, texts):
    """LynkCart's words a page can show: the pay page's are all but the seller's; the Business app's are those the seller's side (ts/src/cartdesk.ts) names."""
    import re
    if "checkoutview" in imported_modules(emulator): return {k for k in texts if not k.startswith("ckd_")}
    if "cartdesk" not in imported_modules(emulator): return {k for k in texts if k in imported_literals(emulator)}          # LynkMarket says only what LynkSaver took off
    with open(os.path.join(ROOT, "ts", "src", "cartdesk.ts"), encoding="utf-8") as f: src = f.read()
    named = set(re.findall(r"[\"'`](ckd?_[a-z0-9_]+)[\"'`]", src)) | {f"ck_c_every_{e}" for e in ("week", "two_weeks", "month")} | imported_literals(emulator)
    return {k for k in texts if k in named}


ONE_TRACKER = {"shop-page": "market_order"}          # pages that draw a single kind of tracker and never the control tower, scans or own steps (size budget)


@functools.lru_cache(None)
def tracker_words(kind):
    """The words one kind of tracker can show to the person it is for."""
    with open(os.path.join(ROOT, "catalog", "tracking.v1.json"), encoding="utf-8") as f: k = next(x for x in json.load(f)["kinds"] if x["id"] == kind)
    return frozenset({f"trk_{s['id']}" for s in k["steps"]} | {f"trk_k_{kind}", "trk_eta", "trk_late", "trk_late_short", "trk_progress", "tl_cancel"})


def item_slugs():
    """The sample items' readable names in each language, as the cloud makes them for real ones (core/readable.py)."""
    from core.readable import readable
    keys, out = {"p_chicken", "p_juice", "p_rice", "p_rice_plate", "p_oil", "p_soap", "sh_headphones", "sh_lesson", "sh_book"}, {}
    for folder in (os.path.join("web", "pos"), os.path.join("web", "emulators", "shop-page")):
        for lang, v in _packs(os.path.join(ROOT, folder)).items(): out.setdefault(lang, {}).update({k: readable(x) for k, x in v["texts"].items() if k in keys})
    return out


def account_leaves(word):
    """The words of the business's Brand look page and of the public ideas board: the account site shares those parts' code for a
    person's own picture and ideas, but never draws these pages (size budget; tests/test_words_guard.py reads the same rule)."""
    mine = ("bd_me", "bd_rule", "bd_why_", "bd_fix_", "bd_ask", "bd_how_ask", "bd_marked", "bd_add", "bd_change", "bd_remove", "bd_sample", "bd_use_sample", "bd_zoom", "bd_save")
    board = ("fk_board", "fk_lead", "fk_search", "fk_search_hint", "fk_status", "fk_sort", "fk_filter_all", "fk_coming", "fk_none", "fk_sort_most_voted", "fk_sort_newest", "fk_sort_recently_done")
    if word.startswith("sg_"): return True   # LynkFiles' answers to a sender (ts/src/signlive.ts): Documents says it in its own words
    if word.startswith(("ex_why_", "wf_why_", "wf_ok_", "pay_why_")):   # the expense engine's answers to a manager or to finance: My expenses shows only its own (ts/src/myexpenses.ts XP_WHY)
        import re
        with open(os.path.join(ROOT, "ts", "src", "myexpenses.ts"), encoding="utf-8") as f: return word not in set(re.findall(r'"([a-z]+_why_[a-z_]+)"', f.read()))
    return (word.startswith("bd_") and not word.startswith(mine)) or word in board


def language_packs(emulator):
    """The emulator's own words, plus the shared shell's or POS devices' words when it uses them (one translation, used everywhere)."""
    own = _packs(os.path.join(ROOT, "web", "emulators", emulator))
    for folder in shared_folders(emulator):
        shared = _packs(os.path.join(ROOT, folder))
        if folder.endswith("pos") or (folder.endswith("shell") and emulator not in ("browser-frame", "account-site")):   # devices carry only the shell words they can show
            keep = used_keys(emulator, shared.get("en", {}).get("texts", {}).keys())
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in keep}} for lang, v in shared.items()}
        if folder.endswith("tracking") and emulator in ONE_TRACKER:
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in tracker_words(ONE_TRACKER[emulator])}} for lang, v in shared.items()}
        if folder.endswith(os.path.join("web", "map")) and not imports_part(emulator, "mapview.ts"):   # a page with only LynkMap's help near you carries only those words
            keep = imported_literals(emulator) | (map_frame_words() if emulator in LATE_MAPS or imports_part(emulator, "maptools.ts") else set())
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in keep}} for lang, v in shared.items()}
        if "bookcust" in imported_modules(emulator) and folder.endswith("office"):   # LynkBooking's customer page: only the booking words its own code names (size budget)
            keep = imported_literals(emulator) | {f"bo_s_{x}" for x in ("held", "asked", "confirmed", "checked_in", "cancelled", "no_show")}
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in keep}} for lang, v in shared.items()}
        if "bookhouse" in imported_modules(emulator) and folder.endswith(("office", "bookhouse")) and not imports_part(emulator, "officeview.ts"):   # LynkBooking's devices carry only the booking words their own code names (size budget)
            keep = imported_literals(emulator)
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in keep}} for lang, v in shared.items()}
        if folder in (os.path.join("web", "jobs"), os.path.join("web", "jobhelp")):   # LynkJobs' pages share these words: each carries only those its own code names, whole or by their beginning (`jo_k_${kind}`)
            import re
            whole, begins = imported_literals(emulator), tuple(set(re.findall(r"`(j[ohfc]_[a-z0-9_]*)\$\{", imported_sources(emulator))) | set(re.findall(r'"(j[of]_[a-z0-9]+_)"', imported_sources(emulator))))
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in whole or (begins and k.startswith(begins)) or (k.endswith("_hint") and k[:-5] in whole)}} for lang, v in shared.items()}
        if folder.endswith("blog"):   # LynkBlog's pages carry the blog's words, Saved posts (ts/src/savedposts.ts) only its own: neither carries the other's (size budget)
            texts = shared.get("en", {}).get("texts", {})
            keep = set(texts)
            if "blogview" not in imported_modules(emulator):   # the words its own code names, and those of the sample posts it shows
                import re
                with open(os.path.join(ROOT, "ts", "src", "savedsample.generated.ts"), encoding="utf-8") as f:
                    keep &= imported_literals(emulator) | set(re.findall(r'"(lb_[a-z0-9_]+)"', f.read()))
            if not imports_part(emulator, "savedposts.ts"):
                keep = {k for k in keep if not k.startswith("lb_sv_") or k in imported_literals(emulator)}
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in keep}} for lang, v in shared.items()}
        if folder.endswith(("check", "person", "office", "work")):   # a page that borrows a few words of these folders carries only those (size budget): My checks its own, a check page and the scanner theirs
            import re
            with open(os.path.join(ROOT, "web", "emulators", emulator, "app.ts"), encoding="utf-8") as f: app = f.read()
            office, mine, page = ("ts/src/officeview.js" in app), ("ts/src/mychecks.js" in app), ("ts/src/checkpage.js" in app)
            phone = "ts/src/checkphone.js" in app   # a basic phone carries the answers only
            scan, inspect = "ts/src/scanview.js" in app or phone, "ts/src/inspectview.js" in app   # LynkCheck on a staff phone, a kiosk or a screen (table 117.16)
            if (office and folder.endswith("person")) or (not office and (mine or page or scan) and not folder.endswith("person")) or (scan and not page and not mine and folder.endswith("person")):
                parts, named = (["scanview.ts"] if office or page or (scan and not phone) else []) + (["inspectview.ts", "inspectlive.ts"] if inspect else []) + (["checkpage.ts", "checktrustlive.ts", "marketview.ts"] if page else []) + (["mychecks.ts", "outputs.ts", "yesno.ts"] if mine else []) + (["myexpenses.ts"] if imports_part(emulator, "myexpenses.ts") else []) + (["mydocuments.ts"] if imports_part(emulator, "mydocuments.ts") else []) + (["mywork.ts"] if imports_part(emulator, "mywork.ts") else []), imported_literals(emulator) if scan and not page else set()
                for m in parts:
                    with open(os.path.join(ROOT, "ts", "src", m), encoding="utf-8") as f: named |= set(re.findall(r'"([a-z]+_[a-z0-9_]+)"', f.read()))
                begins = (("mc_", "mm_", "of_out_", "yn_q_") if mine else ()) + (("ex_st_", "ex_cat_") if imports_part(emulator, "myexpenses.ts") else ()) + (("wk_leave_", "wk_step_", "wf_lv_") if imports_part(emulator, "mywork.ts") else ()) + (("kc_r_", "kc_h_", "kt_k_", "mc_s_") if page else ("kc_r_", "kc_h_") if scan else ()) + (("of_grid_", "of_col_action") if imports_part(emulator, "datagrid.ts") else ())
                shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in named or k.startswith(begins)}} for lang, v in shared.items()}
        if folder.endswith("schoolkiosk") and emulator == "property-home":   # a tenant's page makes the code only (size budget)
            import re
            with open(os.path.join(ROOT, "web", "emulators", emulator, "app.ts"), encoding="utf-8") as f: named = set(re.findall(r'"(kg_[a-z0-9_]+)"', f.read()))
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in named}} for lang, v in shared.items()}
        if folder.endswith("academy") and emulator in ("account-site", "lynk-kiosk", "lynk-dscreen"):   # My learning carries only the learner's words, a class on a screen its sample's (size budget)
            import re
            with open(os.path.join(ROOT, "ts", "src", "academylearn.ts"), encoding="utf-8") as f: src = f.read()
            named, begins = set(re.findall(r'"(ac_[a-z0-9_]+)"', src)) | imported_literals(emulator), tuple(re.findall(r"`(ac_[a-z]+_)\$\{", src)) + ("ac_s_",)
            if emulator == "lynk-dscreen": named, begins = imported_literals(emulator), ()
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in named or k.startswith(begins)}} for lang, v in shared.items()}
        if folder.endswith("rewards") and emulator == "account-site":   # a member's page carries only the member's words (size budget)
            import re
            with open(os.path.join(ROOT, "ts", "src", "myrewards.ts"), encoding="utf-8") as f: named = set(re.findall(r'"(rw_[a-z0-9_]+)"', f.read())) | imported_literals(emulator)
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in named or k.startswith(("rw_why_", "rw_club_", "rw_s_"))}} for lang, v in shared.items()}
        if emulator in STEP_UP_ONLY and folder.endswith("waysin"):   # only the step-up card is on this screen (size budget)
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if step_up_word(k)}} for lang, v in shared.items()}
        if emulator != "account-site" and folder.endswith("waysin"):   # Your names (ts/src/mynames.ts) is on the account site alone (size budget)
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if not k.startswith("wy_nm_")}} for lang, v in shared.items()}
        if emulator != "account-site" and folder.endswith("ideas"):   # a person's own Ideas and ratings page (ts/src/myown.ts) is on the account site alone (size budget)
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if not k.startswith(("fk_my_", "fk_early", "fk_menus", "fk_leave"))}} for lang, v in shared.items()}
        if emulator == "account-site" and folder.endswith(("shell", "ideas")):   # a person's own picture and ideas: not the business's Brand look words, nor the public ideas board's (size budget)
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if not account_leaves(k)}} for lang, v in shared.items()}
        if folder.endswith("vote") and "voteview" not in imported_modules(emulator):   # My votes carries only its own words (size budget)
            import re
            named = set()
            for m in ("myvotes.ts", "votehost.generated.ts"):
                with open(os.path.join(ROOT, "ts", "src", m), encoding="utf-8") as f: named |= set(re.findall(r'"(vt_[a-z0-9_]+)"', f.read()))
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in named}} for lang, v in shared.items()}
        if folder.endswith("permissions") and not imports_part(emulator, "workapps.ts"):   # the owner's Work apps page: its words travel only with pages that have it
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if not k.startswith("pm_wa_")}} for lang, v in shared.items()}
        if folder.endswith("market"):   # LynkMarket's words: the shop page carries the buyer's, the seller's desk (ts/src/marketdesk.ts) its own and the ones it borrows
            keep = market_words(emulator, shared.get("en", {}).get("texts", {}))
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in keep}} for lang, v in shared.items()}
        if folder.endswith(os.path.join("web", "advert")) and not imports_part(emulator, "adpagesview.ts") and imports_part(emulator, "adphone.ts"):   # the button phone carries only the few words of its own menu
            keep = imported_literals(emulator)
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in keep}} for lang, v in shared.items()}
        if folder.endswith((os.path.join("web", "gate"), os.path.join("web", "cctv"))):   # each LynkGate and LynkCCTV screen carries only the words it can show
            keep = imported_literals(emulator) | {"role_guard"}
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in keep}} for lang, v in shared.items()}
        if folder.endswith(os.path.join("web", "exchange")):   # a person's phone and the business's pages each carry only their own words
            keep = imported_literals(emulator)
            if imports_part(emulator, "xcphone.ts"):          # the phone builds some names as it draws (its tabs, "I pay" or "must arrive"), so it carries all of its own
                keep |= {k for k in shared.get("en", {}).get("texts", {}) if k.startswith(("xc_", "xp_"))}
            if emulator in LATE_EXCHANGE:
                import re
                for part in ("xcdesk", "xcboard", "xcpartner"):          # the business pages and the parts they draw
                    with open(os.path.join(ROOT, "ts", "src", f"{part}.ts"), encoding="utf-8") as f: keep |= set(re.findall(r'"([a-z][a-z0-9]*_[a-z0-9_]+)"', f.read()))
                keep |= {k for k in shared.get("en", {}).get("texts", {}) if k.startswith(("xd_p_", "xd_paper_", "of_page_xd_"))}
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in keep}} for lang, v in shared.items()}
        if folder.endswith(os.path.join("web", "betting")):   # LynkBet: the office pages, the customer's own screens and the board each carry their own words
            keep = betting_words(emulator, shared.get("en", {}).get("texts", {}))
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in keep}} for lang, v in shared.items()}
        if folder.endswith(os.path.join("web", "essential")):   # Pay a provider: a person's page, a counter or kiosk, and a business's list each carry their own words
            keep = essential_words(emulator, shared.get("en", {}).get("texts", {}))
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in keep}} for lang, v in shared.items()}
        if folder.endswith("checkout"):
            keep = checkout_words(emulator, shared.get("en", {}).get("texts", {}))
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if k in keep}} for lang, v in shared.items()}
        if folder.endswith(("shell", "assist")) and part_words_left_out(emulator):
            out = part_words_left_out(emulator)
            # a word the page's own code uses always stays, even under another part's prefix (owner report 2026-11-19: the queue
            # page borrowed two LynkAttend words, ppl_at_way_whatsapp and ppl_at_way_lynkchat, and showed their raw names)
            needed = imported_literals(emulator)
            if imports_part(emulator, "hwview.ts"):          # the Hardware page names each device by its role, in the words the device kit already has
                from core import hardware
                needed |= {f"emk_hw_{r}" for r in hardware.REGISTER["tests"]} | {f"emk_hwc_{c}" for c in ("connected", "broken", "battery_low")}
            shared = {lang: {**v, "texts": {k: x for k, x in v["texts"].items() if not k.startswith(out) or k in needed}} for lang, v in shared.items()}
        own = {lang: {**own[lang], "texts": {**shared[lang]["texts"], **own[lang]["texts"]}} for lang in own if lang in shared}
    with open(os.path.join(ROOT, "catalog", "help.v1.json"), encoding="utf-8") as f:
        helpreg = json.load(f)
    level = helpreg["offline"]["pages"].get(emulator)
    if level:                                                        # LynkFAQ's public articles, built into the pages the register names
        want = {f"hp_a_{a['id']}_{x}" for a in helpreg["articles"] if a["audience"] == "everyone" and (level != "safety" or a["topic"] == "safety") for x in ["t", "s"] + (["w"] if level == "full" else []) + ([f"b{i + 1}" for i in range(a["body"])] if level != "short" else [])}
        arts = _packs(os.path.join(ROOT, helpreg["articles_from"]))
        own = {lang: {**own[lang], "texts": {**{k: x for k, x in arts[lang]["texts"].items() if k in want}, **own[lang]["texts"]}} for lang in own}
    if imports_part(emulator, "explain.ts"):                          # the device's help opens "Working without internet" in place (build section 6)
        arts = _packs(os.path.join(ROOT, helpreg["articles_from"]))
        own = {lang: {**own[lang], "texts": {**{k: x for k, x in arts[lang]["texts"].items() if k in ("hp_a_offline_s", "hp_a_offline_b1")}, **own[lang]["texts"]}} for lang in own}
    if imports_part(emulator, "ideasqr.ts") and os.path.join("web", "ideas") not in shared_folders(emulator):          # the code to the suggestion form brings its one line (FEEDBACK UPDATE 115.2)
        ideas = _packs(os.path.join(ROOT, "web", "ideas"))
        own = {lang: {**own[lang], "texts": {"fk_qr": ideas[lang]["texts"]["fk_qr"], **own[lang]["texts"]}} for lang in own}
    if imports_part(emulator, "readaloud.ts"):                        # Read this aloud travels with every page that has it (build section 6)
        shell = _packs(os.path.join(ROOT, "web", "shell"))
        own = {lang: {**own[lang], "texts": {**{k: x for k, x in shell[lang]["texts"].items() if k.startswith("ra_")}, **own[lang]["texts"]}} for lang in own}
    if imports_part(emulator, "checkreport.ts"):                      # LynkCheck's yearly report brings its own words to a page without the shell's (table 117.16)
        shell = _packs(os.path.join(ROOT, "web", "shell"))
        own = {lang: {**own[lang], "texts": {**{k: x for k, x in shell[lang]["texts"].items() if k.startswith("ctr_")}, **own[lang]["texts"]}} for lang in own}
    if imports_part(emulator, "supportownview.ts"):                   # a business's own help desk chooses its logo with the shared picture rules (SUPPORT)
        shell = _packs(os.path.join(ROOT, "web", "shell")); logo = ("bd_logo", "bd_add", "bd_change", "bd_remove", "bd_rules", "bd_rule_best", "bd_rule_min", "bd_rule_max", "bd_rule_file", "bd_rule_types", "bd_rule_logo_shape", "bd_rule_clean_logo", "bd_ask_check", "bd_how_ask", "bd_marked", "bd_me_wait", "bd_from_logo")
        own = {lang: {**own[lang], "texts": {**{k: x for k, x in shell[lang]["texts"].items() if k in logo or k.startswith(("bd_why_", "bd_fix_"))}, **own[lang]["texts"]}} for lang in own}
    typed = [m for m in ("datagrid.ts", "outputs.ts") if imports_part(emulator, m)]
    if typed and os.path.join("web", "office") not in shared_folders(emulator):          # the editable table and the outputs row bring only their own words
        keys = tuple(("of_grid_", "of_col_action") if m == "datagrid.ts" else ("of_out_",) for m in typed); keys = tuple(k for x in keys for k in x)
        office = _packs(os.path.join(ROOT, "web", "office"))
        own = {lang: {**own[lang], "texts": {**{k: x for k, x in office.get(lang, {}).get("texts", {}).items() if k.startswith(keys)}, **own[lang]["texts"]}} for lang in own}
    if (imports_part(emulator, "schoolcare.ts") or imports_part(emulator, "propertycare.ts") or imports_part(emulator, "propertyhomes.ts") or imports_part(emulator, "schoolpublic.ts")) and os.path.join("web", "office") not in shared_folders(emulator):   # LynkSchool's own devices: exactly the school words they name, and LynkProperty's the property words (section 9B)
        named, office = imported_literals(emulator), _packs(os.path.join(ROOT, "web", "office"))
        own = {lang: {**own[lang], "texts": {**{k: x for k, x in office.get(lang, {}).get("texts", {}).items() if k in named}, **own[lang]["texts"]}} for lang in own}
    if imports_part(emulator, "hardwarehelp.ts"):                     # the hardware pages' own shared words, exactly those they name (DRIVER UPDATE D77)
        import re
        with open(os.path.join(ROOT, "ts", "src", "hardwarehelp.ts"), encoding="utf-8") as f:
            named = set(re.findall(r'"([a-z][a-z0-9_]*)"', f.read()))
        shell = _packs(os.path.join(ROOT, "web", "shell"))
        own = {lang: {**own[lang], "texts": {**{k: x for k, x in shell[lang]["texts"].items() if k in named}, **own[lang]["texts"]}} for lang in own}
    carried = [m for m in ("devicenote.ts", "keyboard.ts") if imports_part(emulator, m)]
    if carried:                                                      # the panel's plain lines and the drawn keyboard travel with every page that shows them
        import re
        keys = set()
        for m in carried:
            with open(os.path.join(ROOT, "ts", "src", m), encoding="utf-8") as f:
                keys |= set(re.findall(r'"([a-z][a-z0-9_]*)"', f.read()))
        pos = _packs(os.path.join(ROOT, "web", "pos"))
        own = {lang: {**own[lang], "texts": {**{k: x for k, x in pos.get(lang, {}).get("texts", {}).items() if k in keys}, **own[lang]["texts"]}} for lang in own}
    return own


# The services shown in the merchant app's Business tab: (service in core.regions, product family name, icon).
# Every service has its own product mark (@lynkomni/icons 1.10.0, section 4).
SERVICES = [("pos", "LynkPOS", "product-pos"), ("accountant", "LynkAcc", "product-acc"), ("invoicing", "LynkInv", "product-inv"),
            ("crm", "LynkCRM", "product-crm"), ("inventory", "LynkStock", "product-stock"),
            ("dashboard", "LynkStat", "product-stat"), ("intelligence", "LynkGrow", "product-grow"), ("chat", "LynkChat", "product-chat"),
            ("payments", "LynkMPay", "product-mpay"), ("paylinks", "LynkCart", "product-checkout"), ("loyalty", "LynkRewards", "product-rewards"),
            ("recovery", "LynkRecover", "product-recover"), ("vcard", "LynkVCard", "product-vcard"),
            ("movement", "LynkMotion", "product-motion"), ("movement", "LynkTrace", "product-trace"), ("movement", "LynkGuard", "product-guard"),
            ("movement", "LynkSentry", "product-sentry"),     # LOCATION UPDATE (2026-11-26): four products on the one "movement" service
            ("attendance", "LynkAttend", "product-attend"), ("queue", "LynkQueue", "product-queue"), ("survey", "LynkSurvey", "product-survey")]   # NEW UPDATE 4
# Where a launcher place opens when it is not /<service> (catalog/products.v1.json app place).
HREF = {"LynkMotion": "/motion", "LynkTrace": "/tracking", "LynkGuard": "/guard", "LynkSentry": "/protection"}




# The brand places the screens ask for (brand/surfaces.v1.json): each place lists its choices in order with the smallest
# width each needs, so the screen picks by the room it has (ts/src/brand.ts markFor). Screens never name a logo file.
BRAND_PLACES = ("app-top-bar", "web-header", "side-menu", "auth-onboarding", "customer-welcome", "web-footer", "email-header", "web-showcase", "placeholder-picture", "placeholder-cover")   # the last two: the LynkOmni placeholders (one colour, PROFILE AND BRAND UPDATE)


def brand_places():
    out = {}
    for sid in BRAND_PLACES:
        s = brand.surface(sid)
        out[sid] = [{"asset": c["asset"], "minWidthPx": c.get("minWidthPx", 0),
                     **{th: svg(brand.asset(c["asset"], "mono" if s.get("colour") == "mono" else th).path) for th in ("light", "dark")}} for c in s["choose"]]
    return out


def identity_pictures():
    """The two profile pictures a chat shows (CHAT IDENTITY, blueprint 119), from the brand places assistant-profile-picture and
    support-profile-picture: the full and the small-size drawing of each, LynkSupport's in both themes. The size at which the
    small one takes over is worked out by the brand module, so the screen never decides it."""
    def small_until(sid):
        sizes = sorted(brand.surface(sid)["sizesPx"])
        return max([z for z in sizes if brand.picture(sid, "light", z).small] or [0])
    a, sp = "assistant-profile-picture", "support-profile-picture"
    big = max(brand.surface(a)["sizesPx"])
    tiny = min(brand.surface(a)["sizesPx"])
    return {"assistant": {"full": svg(brand.picture(a, "light", big).path), "small": svg(brand.picture(a, "light", tiny).path),
                          "smallAtOrBelowPx": brand.manifest()["pictures"]["smallAtOrBelowPx"], "name": brand.picture(a, "light", big).accessible_name},
            "support": {**{th: {"full": svg(brand.picture(sp, th, big).path), "small": svg(brand.picture(sp, th, tiny).path)} for th in ("light", "dark")},
                        "smallAtOrBelowPx": small_until(sp), "name": brand.picture(sp, "light", big).accessible_name}}


def entitlement(family, tier):
    out = {}
    for d in billing.FEATURES[family][: billing.SERVICES[family].index(tier) + 1]:
        out.update(d)
    return out


def plan_limits():
    """The limits the shared plans-and-limits page counts (CONNECT UPDATE 71.3), per tier from billing FEATURES; None is no limit."""
    out = {}
    for fam, key in (("lynkinv", "invoices_per_month"), ("lynkcrm", "customers")):
        out[fam] = {}
        for i, tier in enumerate(billing.FAMILIES[fam][2]):
            ent = {}
            for d in billing.FEATURES[fam][: i + 1]: ent.update(d)
            out[fam][tier] = {key: ent.get(key)}
    return out


def assist_limits():
    """LynkAssist's questions a month by tier, from billing FEATURES (None is no limit), for the usage meter."""
    out, ent = {}, {}
    for i, tier in enumerate(billing.FAMILIES["lynkassist"][2]):
        ent.update(billing.FEATURES["lynkassist"][i]); out[tier] = ent.get("ai_questions")
    return out


def consent_links():
    """The links between services that need the business's consent (catalog/connections.v1.json), for the consent page."""
    with open(os.path.join(ROOT, "catalog", "connections.v1.json"), encoding="utf-8") as f:
        return [{"id": l["id"], "from": l["from"], "to": l["to"]} for l in json.load(f)["links"] if l["consent"] == "merchant"]


def auto_system():
    """The numbers of the automation system the owner sees (catalog/automations.v1.json "system", CONNECT UPDATE 71.2)."""
    with open(os.path.join(ROOT, "catalog", "automations.v1.json"), encoding="utf-8") as f:
        sy = json.load(f)["system"]
    return {"days": sy["try_on_past"]["days"], "maxPerDay": sy["limits"]["max_per_day"], "afterHours": sy["escalation"]["after_hours"]}


def automations(section):
    """The automations of a build section as the owner's control panel lists them (catalog/automations.v1.json is the register)."""
    with open(os.path.join(ROOT, "catalog", "automations.v1.json"), encoding="utf-8") as f:
        reg = json.load(f)["automations"]
    return [{"id": a["id"], "level": a["level"], "assist": a.get("assist"), "trigger": a["trigger"], "min_tier": a.get("min_tier"), "default": a.get("default", "on")} for a in reg if a["build_section"] == section]


def business_app():
    """The Business app register (catalog/business-app.v1.json: every screen, its items and its address), the section 3
    automations and the LynkPOS standard prices from billing (locked prices) for the plans screen."""
    with open(os.path.join(ROOT, "catalog", "business-app.v1.json"), encoding="utf-8") as f:
        reg = json.load(f)
    return {"screens": [{"id": s["id"], "path": s["path"], "items": s["items"]} for s in reg["screens"]],
            "plans": list(billing.FAMILIES["lynkpos"][3]), "automations": [{"id": a["id"], "level": a["level"]} for a in automations(3)],
            "workspaces": json.load(open(os.path.join(ROOT, "catalog", "workspaces.v1.json"), encoding="utf-8"))}


def cards():
    """The LynkVCard faces and backs (visuals/cards.py, approved spec) and the tier limits, labelled placeholders, from billing."""
    out = {}
    for tier, face in zip(billing.FAMILIES["lynkvcard"][2], ("edge", "hub", "core", "omni")):
        f, b = visuals.get(f"vcard-{face}", "light"), visuals.get(f"vcard-{face}-back", "light")
        out[tier] = {"face": face, "front": svg(f.path), "front_alt": f.alt, "back": svg(b.path), "back_alt": b.alt, "price_usd": billing.FAMILIES["lynkvcard"][3][billing.FAMILIES["lynkvcard"][2].index(tier)],
                     "limits": entitlement("lynkvcard", tier)}
    near = visuals.get("vcard-core-near-limit", "light")
    samples = {}                      # the twelve sample cards (MASTER UPDATE 61): four faces in three groups, fronts and backs
    for face in ("edge", "hub", "core", "omni"):
        for group in ("prepaid", "debit", "credit"):
            f, b = visuals.get(f"vcard-{face}-{group}", "light"), visuals.get(f"vcard-{face}-{group}-back", "light")
            samples[f"{face}-{group}"] = {"front": svg(f.path), "front_alt": f.alt, "back": svg(b.path), "back_alt": b.alt}
    return {"cards": out, "nearLimit": {"svg": svg(near.path), "alt": near.alt}, "samples": samples}


def icons_used(emulator):
    """Only the icons an emulator can show go into its file (size budget): every id written in its sources and in the shared
    TypeScript it bundles, plus the five status icons and the product marks, which screens pick by name at run time."""
    import re
    text = ""
    for folder in (os.path.join(ROOT, "web", "emulators", emulator), os.path.join(ROOT, "ts", "src")):
        for name in os.listdir(folder):
            if name.endswith((".ts", ".html")) and not name.endswith(".generated.ts"):
                with open(os.path.join(folder, name), encoding="utf-8") as f:
                    text += f.read()
    if imports_part(emulator, "chatview.ts"):   # the join, transfer, waiting and exit lines take their icons from the chat register, which no source file names
        with open(os.path.join(ROOT, "catalog", "chat.v1.json"), encoding="utf-8") as f:
            text += "".join(f'"{x["icon"]}"' for x in json.load(f)["identity"]["lines"].values())
    if "bookcust" in imported_modules(emulator):   # LynkBooking's 16 services name their icons in catalog/booking-find.v1.json
        with open(os.path.join(ROOT, "ts", "src", "bookfind.generated.ts"), encoding="utf-8") as f:
            text += f.read()
    all_ids = [i["id"] if isinstance(i, dict) else i for i in brand.manifest()["icons"]]
    return sorted(i for i in all_ids if i.startswith(("status-", "product-")) or re.search(r"[\"'`/:]" + re.escape(i) + r"[\"'`@]", text))


def _phone(r):
    if not r: return None
    kind = lambda k: {"lengths": k["lengths"], "groups": k["groups"], "sample": k["sample"]}
    return {"code": r["code"], "prefix": r["prefix"], "main": r["main"], "mobile": kind(r["mobile"]), "any": kind(r["any"])}


def country_packs(phone=True, safety=False, health=False):
    """Every country pack as the emulator's country chooser sees it, the sample pack first. What works in a country is read
    from the provider ledger, so a pack alone never switches a partner-backed method or service on."""
    ITEMS = {i["id"]: i for i in providers.items()}
    off = providers.when_off("payments")
    packs_dir = os.path.join(ROOT, "contract", "country-packs")
    out = {}
    for name in sorted(os.listdir(packs_dir)):
        with open(os.path.join(packs_dir, name), encoding="utf-8") as f:
            pack = json.load(f)
        code = pack["code"]
        # Every country (247 ISO countries plus the sample) travels in each emulator, so the data is kept compact: the service
        # catalog is listed once (serviceCatalog) and a pack carries only its state letters; web/build.mjs inflates them back
        # into pack.services and pack.ready before the app starts. Country names in the person's language come from the
        # browser's own Intl.DisplayNames at run time (no 26-language name table in the file).
        out[code] = {
            "code": code, "name": pack["name"], "currency": pack["currency"], "tz": pack["tz"], "locale": pack.get("locale", "en"), "ui": pack.get("ui_language", "en"),
            "sample": code == SAMPLE,
            "ok": "".join("1" if all(providers.item_status(ITEMS[i], code) in providers.OK_STATUS for i in items) else "0" for items in METHOD_ITEMS.values()),
            "st": "".join("a" if providers.availability(sv, code)["state"] == "available" else "c" for sv, _, _ in SERVICES),
            # the payment methods the footer lists for this country (section 26 D: only what its pack supports)
            "card_networks": pack.get("card_networks") or [], "wallets": pack.get("wallets") or [], "providers": pack.get("providers") or [],
            # phone numbering rules (section 4C point 1, tools/country_phone.py): dialling code, lengths, groups and sample
            **({"ph": _phone(pack.get("phone"))} if phone else {}),
            # emergency numbers read from an official source (tools/country_safety.py), only on pages with the report form
            # the health answers this country's lawyer confirmed (tools/country_health.py), only on the health pages
            **({"hl": x} if health and (x := health_rules.law(pack.get("health"))) else {}),
            **({"em": pack["safety"]["emergency"]} if safety and pack["safety"]["confirmed"] else {}),
        }
    return {SAMPLE: out.pop(SAMPLE), **out}


def health_parts():
    """The parts of LynkMedix open to real patients in each country, for LynkStatus: only where its health lawyer confirmed the answers."""
    from tools.health_desk_register import open_parts
    codes = sorted(x[:-5] for x in os.listdir(os.path.join(ROOT, "contract", "country-packs")) if x.endswith(".json"))
    return {c: p for c in codes if (p := open_parts(c))}


def tax_rates():
    """Each country's sales tax as whole basis points (core/books.py rate_bp: read exactly, never as a float), for the office pages."""
    from core.books import rate_bp
    packs_dir = os.path.join(ROOT, "contract", "country-packs")
    out = {}
    for name in sorted(os.listdir(packs_dir)):
        with open(os.path.join(packs_dir, name), encoding="utf-8") as f:
            pack = json.load(f)
        out[pack["code"]] = rate_bp(pack.get("tax_rate") or 0)
    return out


def launcher():
    with open(os.path.join(ROOT, "catalog", "products.v1.json"), encoding="utf-8") as f:
        products = json.load(f)["products"]
    return [{"family": p["family"], "name": billing.FAMILIES[p["family"]][1], "app": p.get("app") or ""} for p in products]


def plan_features(family):
    """What each plan of a product gives (billing FEATURES: each tier its own additions), for the plan cards and Compare every
    feature, or None while any feature or word value of the product still has no words in web/plans (pf_<feature>, pv_<value>);
    a value that is a product's family id shows as its Lynk name."""
    with open(os.path.join(ROOT, "web", "plans", "strings.en.json"), encoding="utf-8") as f:
        words = json.load(f)
    tiers = billing.FEATURES.get(family)
    if not tiers:
        return None
    out = []
    for d in tiers:
        row = []
        for k, v in d.items():
            vals = list(v) if isinstance(v, tuple) else [v]
            if not ({f"pf_{k}", f"pf_no_{k}"} & set(words)) or any(isinstance(x, str) and x not in billing.FAMILIES and f"pv_{x}" not in words for x in vals):
                return None
            row.append([k, list(v) if isinstance(v, tuple) else v])   # pairs keep billing's order through sorted JSON
        out.append(row)
    return out


def _gone_paths():
    """Website addresses removed for good (catalog/addresses.v1.json system gone): they answer with the designed gone page."""
    with open(os.path.join(ROOT, "catalog", "addresses.v1.json"), encoding="utf-8") as f:
        return list(json.load(f)["system"].get("gone", {}).get("paths", []))


def _vote_facts():
    """The numbers LynkVote's public pages say, from its register (catalog/vote.v1.json) and the agreed size of its board."""
    with open(os.path.join(ROOT, "catalog", "vote.v1.json"), encoding="utf-8") as f:
        v = json.load(f)
    with open(os.path.join(ROOT, "catalog", "site.v1.json"), encoding="utf-8") as f:
        board = json.load(f)["vote_board"]
    return {"trustees": [v["trustees"]["min"], v["trustees"]["max"]], "small": v["small_group_min"], "board": [board["min"], board["max"]], "host": "vote.lynkomni.com"}


def _ad_policy():
    """The kinds of ad by rule and how many businesses' reports pause one (catalog/ads.v1.json), for the ad policy page."""
    with open(os.path.join(ROOT, "catalog", "ads.v1.json"), encoding="utf-8") as f:
        a = json.load(f)
    return {"categories": {k: a["categories"][k] for k in ("blocked", "age_sensitive", "regulated")}, "reports": a["caps"]["reports_before_pause"]}


def _emulator_needs():
    """What every built emulator needs from a device (catalog/emulators.v1.json), for the website's Will It Work? page."""
    with open(os.path.join(ROOT, "catalog", "emulators.v1.json"), encoding="utf-8") as f:
        ems = json.load(f)["emulators"]
    return [{"id": e["id"], "service": e["service"], "touch": e["checks"]["touch"] is True, "min_short_side_px": e["needs"]["min_short_side_px"], "outputs": e["needs"]["outputs"]}
            for e in ems if not e["planned"]]


def _track_numbers():
    """The numbers the public tracking page opens and its host (catalog/addresses.v1.json shop_paths): never typed in a page."""
    with open(os.path.join(ROOT, "catalog", "addresses.v1.json"), encoding="utf-8") as f:
        paths = json.load(f)["shop_paths"]
    return {"base": "https://shop.lynkomni.com/track/", "kinds": sorted(p[len("/track/{"):-1] for p in paths if re.fullmatch(r"/track/\{LO[A-Z]+\}", p))}


def jobs_plan(tier):
    """What a LynkJobs plan holds, only from services/billing.py: open jobs and letters to people a month. None: no limit is set."""
    held = {}
    for part in billing.FEATURES["lynkjobs"][:("free", "plus", "pro", "max").index(tier) + 1]:
        held.update(part)
    return {"openJobs": held["open_jobs"], "contacts": held.get("profile_contacts")}


def map_page():
    """LynkMap's page (MAP): its plans and API prices from billing, never typed in the page."""
    full, short, tiers, prices = billing.FAMILIES["lynkmap"][:4]
    feats = plan_features("lynkmap")
    p, free = billing.API_PRICES, billing.API_FREE_MONTHLY["map_tiles"]
    with open(os.path.join(ROOT, "catalog", "site.v1.json"), encoding="utf-8") as f:
        best = json.load(f)["recommended_tier"]["tier"]
    return {"map": {"currency": billing.PRICE_CURRENCY, "tiers": list(tiers), "cents": [int(x * 100) for x in prices], "features": feats, "yearMonths": billing.YEARLY_MONTHS, "best": best,
                    "apiFree": free, "api": [["tiles", p["map_tiles_per_1000_cents"]], ["find", p["geocoding_per_1000_cents"]], ["route", p["routing_per_1000_cents"]]]}}


def _api_families():
    """The families that have an API (catalog/apis.v1.json), for the website's developer pages."""
    with open(os.path.join(ROOT, "catalog", "apis.v1.json"), encoding="utf-8") as f:
        return sorted({a["family"] for a in json.load(f)["apis"] if a.get("family")})


def _assist_quality():
    """The bars LynkAssist must pass, for its public quality page (catalog/assist-trust.v1.json quality)."""
    with open(os.path.join(ROOT, "catalog", "assist-trust.v1.json"), encoding="utf-8") as f:
        q = json.load(f)["quality"]
    return {"samples": q["language_bar"]["min_samples"], "solved": q["language_bar"]["solved_alone_min_bp"], "wrong": q["language_bar"]["wrong_max_bp"], "runs": q["new_skill"]["act_after"]["runs"], "accepted": q["new_skill"]["act_after"]["accepted_min_bp"]}


def _map_countries():
    """What LynkMap knows of each country (catalog/map.v1.json geo, catalog/map-countries.v1.json), for the website's What the map covers page."""
    with open(os.path.join(ROOT, "catalog", "map.v1.json"), encoding="utf-8") as f:
        m = json.load(f)
    with open(os.path.join(ROOT, "catalog", "map-countries.v1.json"), encoding="utf-8") as f:
        c = json.load(f)
    return {"left": m["geo"]["drives_left"], "mph": m["geo"]["speed_mph"], "power": c["power"]["countries"], "shared": c["shared_transport"]["countries"], "credit": m["credit"]}


def _device_models():
    """The makers' models that were checked (catalog/device-models.v1.json, written by the cloud before the pages are built): maker and model beside the kind."""
    with open(os.path.join(ROOT, "catalog", "device-models.v1.json"), encoding="utf-8") as f: return [{"kind": m["kind"], "name": f"{m['maker']} {m['model']}"} for m in json.load(f)["models"]]


def _hardware_kinds():
    """Works with LynkOmni: every kind of hardware a product uses, how it connects and its standards (catalog/drivers.v1.json)."""
    with open(os.path.join(ROOT, "catalog", "drivers.v1.json"), encoding="utf-8") as f:
        d = json.load(f)
    used = {k["id"]: [fam for fam, kinds in d["services"].items() if k["id"] in kinds and fam in billing.FAMILIES] for k in d["kinds"]}
    return [{"id": k["id"], "by": k["connections"], "std": k["standards"], "used": used[k["id"]]} for k in d["kinds"] if used[k["id"]] and k["id"] != "mesh_relay"]   # the relay is a LynkOmni device, not hardware to buy


def _site_contacts():
    """The email address each website page shows (catalog/contacts.v1.json shown_on): never typed in a page."""
    with open(os.path.join(ROOT, "catalog", "contacts.v1.json"), encoding="utf-8") as f:
        c = json.load(f)
    out = {}
    for e in c["inbound"]:
        if str(e.get("shown_on", "")).startswith("/"):
            out.setdefault(e["shown_on"], []).append(e["address"])
    return out


def saver_plans():
    """The plans of LynkOmni's own products for the LynkSaver page (SAVER 10.6), in whole US cents from services/billing.py; the
    demo shows them in US dollars, the currency billing uses where it has no rate."""
    from decimal import Decimal
    with open(os.path.join(ROOT, "catalog", "products.v1.json"), encoding="utf-8") as f:
        products = json.load(f)["products"]
    with open(os.path.join(ROOT, "catalog", "navigation.v1.json"), encoding="utf-8") as f:
        group_of = {fam: g["label_key"] for g in json.load(f)["groups"] for fam in g["families"]}
    return {"saverPlans": [{"family": p["family"], "name": billing.FAMILIES[p["family"]][1], "group": group_of.get(p["family"], ""), "tiers": list(billing.FAMILIES[p["family"]][2]),
                            "cents": [int(Decimal(str(x)) * 100) for x in billing.FAMILIES[p["family"]][3]], **({} if build_sections.built(p["family"]) else {"soon": True})} for p in products]}


def saver_short():
    """The sample owner's LynkSaver for the basic phone (services/plans.py short), worked out here from billing and the plan clock."""
    from datetime import date
    from core.plan_clock import PlanClock
    k = PlanClock({f: {t: int(float(c) * 100 + .5) for t, c in zip(billing.FAMILIES[f][2], billing.FAMILIES[f][3]) if t != "free"} for f in ("lynkpos", "lynkinv", "lynkacc", "lynkcrm")}, billing.PLAN_DEALS, includes=billing.INCLUDES)
    for day, f, t in ((date(2026, 8, 3), "lynkpos", "pro"), (date(2026, 8, 20), "lynkinv", "plus"), (date(2026, 9, 12), "lynkacc", "plus"), (date(2026, 10, 1), "lynkcrm", "plus")):
        k.buy(day, f, t)
    now = date(2026, 11, 25)
    k.run(now)
    look, n = k.look(now), len(k.bills)
    k.run(min(p["end"] for p in k.plans.values()))
    b = k.bills[n]
    return {"saverShort": {"count": look["count"], "saved": look["saved"], "percent": look["percent"], "up_to": k.steps[-1][1] // 100, "next_day": b["day"].isoformat(), "next_amount": b["amount"]}}


def site():
    """The website (build section 5, catalog/site.v1.json): every product with its page, Lynk name, menu group, plans and prices in
    whole US cents (services/billing.py FAMILIES), its picture in both themes, and its availability gate; the pages built so far."""
    from decimal import Decimal
    with open(os.path.join(ROOT, "catalog", "site.v1.json"), encoding="utf-8") as f:
        reg = json.load(f)
    with open(os.path.join(ROOT, "catalog", "products.v1.json"), encoding="utf-8") as f:
        products = json.load(f)["products"]
    with open(os.path.join(ROOT, "catalog", "navigation.v1.json"), encoding="utf-8") as f:
        groups = json.load(f)["groups"]
    with open(os.path.join(ROOT, "catalog", "search.v1.json"), encoding="utf-8") as f:
        pages = [p for p in json.load(f)["pages"] if urlparse(p["url"]).hostname == "lynkomni.com"]   # the website by whole host name
    group_of = {fam: g["id"] for g in groups for fam in g["families"]}
    out = []
    for p in products:
        fam = p["family"]
        full, short, tiers, prices = billing.FAMILIES[fam][:4]
        out.append({"family": fam, "name": short, "page": p["page"], "group": group_of.get(fam, ""), "tiers": list(tiers),
                    "cents": [int(Decimal(str(x)) * 100) for x in prices], "gate": reg["gates"].get(fam), **({} if build_sections.built(fam) else {"soon": True}),
                    "picture": {th: svg(visuals.get(p["illustration"], th).path) for th in ("light", "dark")}})
        if fam in reg.get("placeholder_prices", {}).get("families", []):
            out[-1]["placeholder"] = True
        feats = plan_features(fam)
        if feats:
            out[-1]["features"] = feats
    built = set(reg["built"]) | {p["breadcrumb"][-1] for p in pages if p["kind"] in reg["built_kinds"]}
    gates = sorted({g for k, g in reg["gates"].items() if k != "rule"} | {"payments", "phone_owner_match", "hr_checks", "tenant_screening", "supplier_screening"})   # the last five: Where checks work
    codes = list(country_packs(phone=False))
    open_ = {c: [g for g in gates if providers.availability(g, c)["state"] == "available"] for c in codes}
    chart = {th: {"svg": svg(visuals.get("chart-pricing-ladder", th).path), "alt": visuals.get("chart-pricing-ladder", th).alt} for th in ("light", "dark")}
    packs_dir = os.path.join(ROOT, "contract", "country-packs")
    with open(os.path.join(ROOT, "design", "fonts", "scripts.v1.json"), encoding="utf-8") as f:
        reg_langs = json.load(f)["languages"]
    langs = len([v for v in reg_langs.values() if not v.get("form_of")])   # Serbian Latin is a written form of Serbian, not another language
    counts = {"products": len(out), "languages": langs, "packs": len(reg_langs), "countries": len([x for x in os.listdir(packs_dir) if x.endswith(".json") and x != "XX.json"])}
    return {"site": {"open": open_, "counts": counts, "recommended": reg["recommended_tier"]["tier"], "yearlyMonths": billing.YEARLY_MONTHS, "chart": chart, "products": out, "groups": [{"id": g["id"], "label": g["label_key"], "families": g["families"]} for g in groups],
                     "pages": [{k: v for k, v in p.items() if k in ("url", "kind", "title_key", "description_key", "breadcrumb", "langs")} for p in pages if p["breadcrumb"][-1] in built],
                     "planned": sorted(p["breadcrumb"][-1] for p in pages if p["breadcrumb"][-1] not in built),
                     "gone": _gone_paths(), "solutions": reg["solutions"]["pages"], "contacts": _site_contacts(), "apis": _api_families(), "comparisons": {k: v for k, v in reg["comparisons"].items() if k != "rule"}, "quality": _assist_quality(), "company": {k: v for k, v in reg["company"].items() if k != "rule"}, "track": _track_numbers(), "tools": reg["tools"]["list"], "templates": reg["templates"]["list"], "industries": reg["industries"]["pages"], "glossary": reg["glossary"]["terms"], "adPolicy": _ad_policy(), "vote": _vote_facts(), "runs": _emulator_needs(), "map": _map_countries(), "hardware": _hardware_kinds(), "models": _device_models(), "guides": {k: {th: svg(visuals.get(f"guide-connect-{k}", th).path) for th in ("light", "dark")} for k in ("usb", "bluetooth", "network")}, "deliveryShareBps": billing.SERVICE_FEES["delivery_share_bps"], "api": {"prices": dict(billing.API_PRICES), "free": dict(billing.API_FREE_MONTHLY), "discount_bps": billing.API_BUSINESS_DISCOUNT_BPS, "family": "lynkdev", "discount_tier": "business"}, "sales": {k: reg["sales"][k] for k in ("larger_buyer", "hand_over_page", "next_pages")},
                     "storage": _storage_lite()}}


def _storage_lite():
    """What the Cookies page lists (catalog/storage.v1.json through core/storage.py): every item, the three kinds and the never list."""
    from core import storage as ST
    return {"kinds": list(ST.KINDS), "never": list(ST.R["never"]),
            "items": [{k: i[k] for k in ("id", "place", "kind", "keep", "synced")} for i in ST.R["items"]]}



def _bare(url):
    """A provider's address shown as text for staff to type into their own browser: the page never links to or loads it."""
    return url.split("://", 1)[-1] if url else url


def partner_hub():
    """The Partner Hub Connect screen's directory (PROVIDER DIRECTORY UPDATE 105): every provider the screen may show, and for
    every slot which countries each ordered list of providers covers (widest coverage first), else the country's authority,
    else the gap's reason. Countries are packed as two-letter codes run together, values as provider positions; no key or price."""
    import providers
    from providers import directory as D, connect as K, ways as WY
    d = D.directory()
    packs = set(d["groups"]["ALL"]) | set(d["groups"]["NO_RESIDENTS"])
    order = {p["id"]: i for i, p in enumerate(d["providers"])}
    auths, slots = [], []
    for sid, item in D.slots().items():
        inv = {}
        for c in sorted(packs):
            if not providers.applies(item, c):
                continue
            cand = D.candidates(sid, c)
            if cand:
                v = ".".join(str(order[p["id"]]) for p in cand)
            else:
                a = D.authority(sid, c)
                if a:
                    name = a["name"] if isinstance(a, dict) else str(a)
                    if name not in auths:
                        auths.append(name)
                    v = f"A{auths.index(name)}"
                else:
                    v = "G:" + D.gap_reason(sid, c)
            inv.setdefault(v, []).append(c)
        slots.append({"id": sid, "name": item["name"], "who_pays": item.get("who_pays", "user"), "needs": item.get("needed_from_provider", []), "built": bool(item.get("real_adapter")),
                      "cells": {k: "".join(v) for k, v in inv.items()}})
    provs = [{"id": p["id"], "name": p["name"], "slots": p["slots"], "countries": len(D.countries_of(p)), "route": p["route"], "sandbox": p["sandbox"],
              "cost": p["cost"], "signup": _bare(p.get("signup")), "docs": _bare(p["docs"]), "connector": p.get("connect"),
              "keys": K.key_names(p["connect"]) if p.get("connect") else [], "ask": p["ask_for"], "ways": WY.ways_of(p["how"]), "auth": p["auth"]} for p in d["providers"]]
    return {"partnerHub": {"providers": provs, "slots": slots, "authorities": auths, "tally": D.tally(), "sections": hub_sections()}}


def hub_sections():
    """The portal's sections (providers/sections.v1.json): each service under its Lynk name, and general use."""
    with open(os.path.join(ROOT, "providers", "sections.v1.json"), encoding="utf-8") as f:
        secs = json.load(f)["sections"]
    with open(os.path.join(ROOT, "catalog", "names.v1.json"), encoding="utf-8") as f:
        name = {q: n["name"] + (" " + q.rsplit("_", 1)[1].capitalize() if len(n.get("families", [])) > 1 else "") for n in json.load(f)["names"] for q in (n.get("families") or [n.get("family")]) if q}
    return [{"id": s["id"], "name": None if s["id"] == "general" else name[s["id"]], "slots": s["slots"]} for s in secs]

def main(emulator):
    with open(os.path.join(ROOT, "design", "tokens.v1.json"), encoding="utf-8") as f:
        states = json.load(f)["states"]
    icons = {i: brand.icon_svg(i) for i in icons_used(emulator)}
    src = open(os.path.join(ROOT, "web", "emulators", emulator, "app.ts"), encoding="utf-8").read()
    packs = country_packs(phone="ts/src/fields.js" in src, safety=imports_part(emulator, "reportform.ts"), health="ts/src/medcare.js" in src)
    off = providers.when_off("payments")
    pic = {th: visuals.get(off["visual"], th) for th in ("light", "dark")}
    # every screen state's picture (blueprint 41 B: every state is designed), in both themes and the sunlight contrast set
    state_pics = {}
    for need_id in ("state-offline", "state-error", "state-not-found", "state-no-results", "state-success", "state-permission", "state-maintenance", "state-sync-pending", "state-coming-soon"):
        state_pics[need_id] = {}
        for th in ("light", "dark"):
            v = visuals.get(need_id, th)
            state_pics[need_id][th] = {"svg": svg(v.path), "alt": v.alt}
            if th == "light":                                   # sunlight is a light mode: its contrast set rides on the light picture
                state_pics[need_id][th]["contrast"] = svg(visuals.get(need_id, th, "sunlight").path)
    with open(os.path.join(ROOT, "catalog", "addresses.v1.json"), encoding="utf-8") as f:
        addresses = json.load(f)
    out = {
        "icons": icons,
        "brand": {"body": svg(brand.for_surface("device-body", "light").path),
                  "receipt": svg(brand.for_surface("receipt-header", "light", printing=True).path),
                  "places": brand_places(),
                  # the browser tab icon (brand surface "favicon"): the light-theme emblem for light browsers, the dark-theme emblem for dark ones
                  "favicon": {th: svg(brand.for_surface("favicon", th).path) for th in ("light", "dark")},
                  # LynkAssist's and LynkSupport's profile pictures, on the pages that draw a chat (CHAT IDENTITY, blueprint 119)
                  **({"identity": identity_pictures()} if imports_part(emulator, "chatview.ts") or "setIdentityPictures(DATA" in imported_sources(emulator) or emulator in LATE_CHAT else {})},
        "pictures": {"offLight": svg(pic["light"].path), "offDark": svg(pic["dark"].path), "offAlt": pic["light"].alt,
                     # the LynkLetter picture fills the newsletter box of the main footer (no empty space), on pages that draw it
                     **({"newsLight": svg(visuals.get("spot-newsletter", "light").path), "newsDark": svg(visuals.get("spot-newsletter", "dark").path)} if "footer" in imported_modules(emulator) else {})},
        "states": {k: {"label": v["label"], "meaning": v["meaning"]} for k, v in states.items()},
        **({"healthParts": health_parts()} if emulator == "status-page" else {}),
        "packs": packs, "packOrder": list(packs),   # the country chooser: the sample pack first, then every real pack
        "serviceCatalog": [{"service": sv, "id": nm.lower(), "name": nm, "icon": ic, "href": HREF.get(nm, f"/{sv}")} for sv, nm, ic in SERVICES], "methods": list(METHOD_ITEMS), "offMessage": off["message"],
        # what each LynkPOS plan allows (billing FEATURES merged up to the tier) and the PLACEHOLDER rates behind the second-currency estimate (core/money.py, ledger fx_rates)
        "entitlements": {tier: entitlement("lynkpos", tier) for tier in billing.FAMILIES["lynkpos"][2]}, "checkout": {tier: entitlement("lynkcheckout", tier) for tier in billing.SERVICES["lynkcheckout"]},
        "fx": {k: float(v) for k, v in USD_RATES.items()}, "fxDecimals": {k: CURRENCIES[k] for k in USD_RATES},
        **(cards() if emulator == "vcard-card" else {}),
        **(site() if emulator in ("website", "blog-desk") else {}),
        # LynkBlog's picture (visuals spot-blog) in both themes, on the pages that draw the blog
        **({"blogArt": {th: svg(visuals.get("spot-blog", th).path) for th in ("light", "dark")}} if imports_part(emulator, "blogview.ts") else {}),
        **(partner_hub() if emulator == "partner-hub" else {}),
        **(map_page() if emulator == "map-app" else {}),
        **({"jobsShareBp": billing.JOBS_FREELANCE_SHARE_BPS} if emulator in ("jobs-person", "jobs-desk", "job-page") else {}),
        **({"jobsPlan": jobs_plan("plus")} if emulator == "jobs-desk" else {}),
        **({"deliveryShareBps": billing.SERVICE_FEES["delivery_share_bps"], "slugs": item_slugs()} if emulator == "shop-page" else {}),
        **({"automations": automations(3), "taxBp": tax_rates(), "autoSystem": auto_system()} if emulator == "owner-web" else {}),
        **(saver_short() if emulator == "button-phone" else {}),
        **(saver_plans() if emulator in ("owner-web", "merchant-phone") else {}),
        **({"planLimits": plan_limits(), "consentLinks": consent_links()} if emulator in ("owner-web", "merchant-phone") else {}),
        **({"assistLimits": assist_limits(), "taxBp": tax_rates()} if emulator == "merchant-phone" else {}),
        **({"taxBp": tax_rates()} if emulator == "pay-page" else {}),
        **({"storefront": storefront_plans()} if emulator in ("account-site", "merchant-phone") else {}),
        **(business_app() if emulator == "merchant-phone" else {}),
        # LynkAttend, LynkQueue and LynkSurvey plan numbers (billing FAMILIES and FEATURES, locked), for every device that runs their engine
        **({"people": people_plans()} if imports_part(emulator, "peopleparts.ts") else {}),
        # the agent point picture on the agent home (visuals need agent-point), in both themes; its text alternative is a translated screen text
        **({"adPhoto": svg(visuals.get("product-essential", "light").path)} if emulator == "control-center" else {}),   # the photo of a sample advert
        **({"agentPicture": {th: svg(visuals.get("agent-point", th).path) for th in ("light", "dark")}} if emulator == "merchant-phone" else {}),
        # the launcher of the app shell (INTERFACE UPDATE 73.5): every product's short name and app address, from the catalog and billing
        **({"launcher": launcher()} if imports_part(emulator, "appshell.ts") else {}),
        # suggested connections (catalog/suggest.v1.json): each product's Lynk name and its lowest paid monthly price in whole US cents, from billing
        **({"sgFamilies": {f: {"name": v[1], "from_cents": billing._price_cents(f, "plus")} for f, v in billing.FAMILIES.items()}} if imports_part(emulator, "suggestview.ts") else {}),
        "statePictures": state_pics,
        "addresses": {k: addresses[k] for k in ("hosts", "website_paths", "app_paths", "account_paths", "pay_paths", "shop_paths", "staff_paths", "redirects")},
        "i18n": language_packs(emulator),
    }
    json.dump(out, sys.stdout, ensure_ascii=False, sort_keys=True)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "pos-terminal")
