"""LynkOmni brand assets (logo, wordmark, emblem) as the platform uses them.

The artwork is made in the lynkomni-icons repo and published as @lynkomni/icons. `python -m brand.sync` copies a
release into brand/vendor and records every file's SHA-256 in brand.lock.json. Everything here reads only that
vendored copy, never the network, so the logo works offline, and every read is checked against the lock.

Rules: code asks for an asset by id and variant (brand.asset("logo", "light")). It never builds a file path or
writes a brand colour itself. See brand/check.py for the gates that enforce this."""
import base64, hashlib, json, os
from dataclasses import dataclass

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HERE = os.path.dirname(os.path.abspath(__file__))
VENDOR = os.path.join(HERE, "vendor")
LOCK = os.path.join(ROOT, "brand.lock.json")
STATE = os.path.join(HERE, "state.json")
THEMES = ("light", "dark", "contrast-light", "contrast-dark")
VARIANTS = THEMES + ("mono",)


class BrandNotSynced(RuntimeError):
    """No @lynkomni/icons release has been vendored yet. Run the brand-sync workflow or `python -m brand.sync`."""


class BrandTampered(RuntimeError):
    """A vendored file does not match brand.lock.json."""


def _load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def is_synced(state_path=None):
    return bool(_load(state_path or STATE).get("synced"))


def lock(lock_path=None, state_path=None):
    if not is_synced(state_path):
        raise BrandNotSynced("brand has not been synced from @lynkomni/icons yet")
    return _load(lock_path or LOCK)


def _file(rel, vendor=None, lock_path=None, state_path=None):
    """Path of a vendored file, re-checked against the lock every time it is used."""
    lk = lock(lock_path, state_path)
    if rel not in lk["files"]:
        raise KeyError(f"{rel} is not part of the brand lock")
    path = os.path.join(vendor or VENDOR, *rel.split("/"))
    if not os.path.isfile(path) or sha256_file(path) != lk["files"][rel]:
        raise BrandTampered(f"{rel} does not match brand.lock.json")
    return path


def manifest(**kw):
    with open(_file("brand.json", **kw), encoding="utf-8") as f:
        return json.load(f)


@dataclass(frozen=True)
class Asset:
    id: str
    variant: str
    rel: str            # path inside the package, e.g. "svg/lynkomni-logo-light.svg"
    path: str           # absolute path of the vendored file
    sha256: str
    min_width_px: int
    accessible_name: str
    view_box: tuple


def asset(asset_id, variant, **kw):
    m = manifest(**kw)
    if asset_id not in m["assets"]:
        raise KeyError(f"unknown brand asset {asset_id!r}")
    a = m["assets"][asset_id]
    if variant not in a["variants"]:
        raise KeyError(f"unknown variant {variant!r} for {asset_id}")
    rel = a["variants"][variant]["svg"]
    path = _file(rel, **kw)
    return Asset(asset_id, variant, rel, path, sha256_file(path), a["minWidthPx"], a["accessibleName"], tuple(a["viewBox"]))


@dataclass(frozen=True)
class Icon:
    id: str
    group: str            # states, ui or products
    path: str             # absolute path of the vendored SVG
    sha256: str
    accessible_name: str


def icon(icon_id, **kw):
    """A product mark, status icon or core UI icon by id (e.g. "status-queued"). One colour: it takes the text colour
    (currentColor). Product names are always written as text beside a product mark, never drawn."""
    m = manifest(**kw).get("icons", {})
    if icon_id not in m:
        raise KeyError(f"unknown icon {icon_id!r}")
    e = m[icon_id]
    path = _file(e["svg"], **kw)
    return Icon(icon_id, e["group"], path, sha256_file(path), e["accessibleName"])


# The five states a user is ever shown (CLAUDE.md): queued, sent, accepted, confirmed, failed.
STATUS_ICONS = {state: "status-" + state for state in ("queued", "sent", "accepted", "confirmed", "failed")}


def status_icon(state, **kw):
    if state not in STATUS_ICONS:
        raise ValueError(f"{state!r} is not a user-facing state; use queued, sent, accepted, confirmed or failed")
    return icon(STATUS_ICONS[state], **kw)


def icon_svg(icon_id, **kw):
    with open(icon(icon_id, **kw).path, encoding="utf-8") as f:
        return f.read()


def theme_variant(theme):
    if theme not in THEMES:
        raise KeyError(f"unknown theme {theme!r}")
    return theme


def for_theme(asset_id, theme, **kw):
    return asset(asset_id, theme_variant(theme), **kw)


def svg_text(asset_id, variant, **kw):
    with open(asset(asset_id, variant, **kw).path, encoding="utf-8") as f:
        return f.read()


def data_uri(asset_id, variant, **kw):
    """For an <img src> in an HTML email or a PDF. Needs `img-src data:` in the page's content security policy."""
    raw = svg_text(asset_id, variant, **kw).encode("utf-8")
    return "data:image/svg+xml;base64," + base64.b64encode(raw).decode("ascii")


def raster(rel, **kw):
    """A generated PNG/ICO such as "email/logo-light.png". Returns its verified path."""
    if not (rel.startswith("email/") or rel.startswith("web/")):
        raise KeyError("only email/ and web/ files are rasters")
    return _file(rel, **kw)


# What an invoice shows for each LynkInv branding tier (billing.FEATURES invoice_branding).
INVOICE_BRANDING = {
    "lynkomni": {"show_lynkomni": True, "asset": "logo", "screen": "light", "print": "mono", "merchant_logo": False},
    "logo": {"show_lynkomni": False, "asset": None, "screen": None, "print": None, "merchant_logo": True},
    "full": {"show_lynkomni": False, "asset": None, "screen": None, "print": None, "merchant_logo": True},
}


def invoice_brand(tier):
    """Which logos an invoice carries. Only the LynkOmni tier shows the LynkOmni logo; the merchant's own logo
    (uploaded as PNG, JPEG or WebP, never SVG) is handled outside this module."""
    if tier not in INVOICE_BRANDING:
        raise ValueError(f"unknown invoice branding tier {tier!r}")
    return dict(INVOICE_BRANDING[tier])


def verify(vendor=None, lock_path=None, state_path=None):
    """Returns a list of problems; empty means every vendored file matches the lock and nothing extra is present."""
    problems = []
    if not is_synced(state_path):
        return problems
    if not os.path.isfile(lock_path or LOCK):
        return ["state says synced but brand.lock.json is missing"]
    lk = _load(lock_path or LOCK)
    vdir = vendor or VENDOR
    found = set()
    for base, _, names in os.walk(vdir):
        for n in names:
            if n == ".gitkeep":
                continue
            found.add(os.path.relpath(os.path.join(base, n), vdir).replace(os.sep, "/"))
    for rel, digest in lk["files"].items():
        p = os.path.join(vdir, *rel.split("/"))
        if rel not in found:
            problems.append(f"missing vendored file {rel}")
        elif sha256_file(p) != digest:
            problems.append(f"checksum mismatch for {rel}")
    for rel in sorted(found - set(lk["files"])):
        problems.append(f"vendored file {rel} is not in brand.lock.json")
    return problems

# ---- Placement: which asset goes where --------------------------------------------------------------------
SURFACES_PATH = os.path.join(HERE, "surfaces.v1.json")
# Screens where a "Powered by" badge must never appear (same family as the ad rules in CLAUDE.md).
NO_BADGE_SCREENS = frozenset({"payment", "refund", "void", "cash-count", "fiscal", "private-chat"})
_BADGE_TIERS = ("required", "removable")


def surfaces(path=None):
    return _load(path or SURFACES_PATH)["surfaces"]


def surface(surface_id, path=None):
    for s in surfaces(path):
        if s["id"] == surface_id:
            return s
    raise KeyError(f"unknown brand surface {surface_id!r}")


def choose_asset(surface_id, width_px=None, path=None):
    """The asset id a place should show. The first entry of `choose` whose minimum width fits wins; with no known
    width the first (preferred) entry is used. The last entry never has a minimum, so something always fits."""
    rules = surface(surface_id, path)["choose"]
    if width_px is None:
        return rules[0]["asset"]
    for r in rules:
        if width_px >= r.get("minWidthPx", 0):
            return r["asset"]
    return rules[-1]["asset"]


def for_surface(surface_id, theme, width_px=None, printing=False, path=None, **kw):
    """The one call product code makes. Picks the asset by place and available width, and the variant by theme.
    One-colour places and print use `mono` (it takes the surrounding text colour)."""
    s = surface(surface_id, path)
    asset_id = choose_asset(surface_id, width_px, path)
    theme_variant(theme)
    if s.get("colour") == "mono" or (printing and s.get("print") == "mono"):
        variant = "mono"
    else:
        variant = theme
    allowed = {v for u in s["uses"] if u["asset"] == asset_id for v in u["variants"]}
    if variant not in allowed:
        raise KeyError(f"surface {surface_id} does not allow {asset_id} in {variant}")
    if s.get("small"):
        return small_asset(asset_id, variant, **kw)
    return asset(asset_id, variant, **kw)


def small_asset(asset_id, variant, **kw):
    """The small-size version of an asset (the same artwork with the gaps opened slightly so they stay visible at
    16 to 24 px). Only places marked "small" in surfaces.v1.json use it (the browser tab icon). A release without a
    small-size version gives the normal asset."""
    m = manifest(**kw)
    sm = m.get("small", {}).get(asset_id)
    if not sm or variant not in sm["variants"]:
        return asset(asset_id, variant, **kw)
    a = m["assets"][asset_id]
    rel = sm["variants"][variant]["svg"]
    path = _file(rel, **kw)
    return Asset(asset_id, variant, rel, path, sha256_file(path), a["minWidthPx"], a["accessibleName"], tuple(sm["viewBox"]))


@dataclass(frozen=True)
class Picture:
    id: str             # "assistant" or "support"
    theme: str          # the theme it was asked for
    small: bool         # the small-size version
    rel: str
    path: str
    sha256: str
    accessible_name: str


PICTURE_FILL = 0.8      # the emblem fills 80% of the LynkSupport circle (blueprint 119.3)


def picture(surface_id, theme, size_px, path=None, **kw):
    """A profile picture by place, theme and circle size (CHAT IDENTITY, blueprint 119): `assistant-profile-picture` (LynkAssist,
    the same in every theme; its small-size version at or below the release's smallAtOrBelowPx) or `support-profile-picture`
    (LynkSupport: the emblem on a disc, each theme its own; the small-size emblem where the emblem inside would be under its
    own minimum width). Product code asks for the place, never for a file."""
    s = surface(surface_id, path)
    who = s.get("picture")
    if not who:
        raise KeyError(f"surface {surface_id} is not a profile picture")
    theme_variant(theme)
    if not isinstance(size_px, int) or size_px not in s["sizesPx"]:
        raise KeyError(f"surface {surface_id} is not shown at {size_px!r} px; its sizes are {s['sizesPx']}")
    m = manifest(**kw)
    pics = m.get("pictures")
    if not pics or who not in pics:
        raise KeyError(f"this brand release has no {who} profile picture")
    e = pics[who]
    if who == "assistant":
        small = size_px <= pics["smallAtOrBelowPx"]
        rel = e["small"] if small else e["svg"]
    else:
        small = size_px * PICTURE_FILL < m["assets"]["emblem"]["minWidthPx"]
        base = "dark" if theme.endswith("dark") else "light"
        rel = (e["small"] if small else e["variants"])[base]
    p = _file(rel, **kw)
    return Picture(who, theme, small, rel, p, sha256_file(p), e["accessibleName"])


def picture_svg(surface_id, theme, size_px, **kw):
    with open(picture(surface_id, theme, size_px, **kw).path, encoding="utf-8") as f:
        return f.read()


def powered_by(badge_tier, screen, merchant_removed=False):
    """Whether the small 'Powered by LynkOmni' wordmark shows. `badge_tier` is the powered_by value in
    billing.FEATURES ('required' on the free tier, 'removable' on paid tiers). Never on money-critical screens."""
    if badge_tier not in _BADGE_TIERS:
        raise ValueError(f"unknown powered_by tier value {badge_tier!r}")
    if screen in NO_BADGE_SCREENS:
        return False
    return True if badge_tier == "required" else not merchant_removed
