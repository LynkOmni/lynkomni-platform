#!/usr/bin/env python3
"""Generates every platform's tokens from design/tokens.v1.json. Run: python3 design/generate.py   (add --check to verify nothing is stale)."""
import json, os, re, sys
import pathlib
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
SRC = json.loads(pathlib.Path(os.path.join(HERE, "tokens.v1.json")).read_text())
OUT = {"design/generated/tokens.css": None, "design/generated/tailwind.preset.cjs": None, "ts/src/tokens.ts": None,
       "android/core/src/main/kotlin/com/lynkomni/core/Tokens.kt": None, "ios/Sources/LynkCore/Tokens.swift": None}
HEADER = "GENERATED from design/tokens.v1.json by design/generate.py. Do not edit by hand."

def resolved(theme):
    """A theme's full token map. High-contrast themes inherit from the matching base theme."""
    base = {"contrast-light": "light", "contrast-dark": "dark"}.get(theme, theme)
    out = {k: v[0] for k, v in SRC["common"].items()}
    out.update({k: v[0] for k, v in SRC["themes"][base].items()})
    if theme != base: out.update({k: v[0] for k, v in SRC["themes"][theme].items()})
    return out
def rgba(v):
    m = re.match(r"rgba\((\d+), (\d+), (\d+), ([\d.]+)\)", v)
    if m: return int(m[1]), int(m[2]), int(m[3]), round(float(m[4]) * 255)
    return int(v[1:3], 16), int(v[3:5], 16), int(v[5:7], 16), 255
def camel(n): p = n.split("-"); return p[0] + "".join(x.capitalize() for x in p[1:])
def block(sel, m, only=None):
    items = [(k, v) for k, v in m.items() if only is None or k in only]
    return sel + " {\n" + "\n".join(f"  --{k}: {v};" for k, v in items) + "\n}\n"

def rtl_rule():
    """Right-to-left languages come from design/fonts/scripts.v1.json (the language and script registry)."""
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "fonts", "scripts.v1.json"), encoding="utf-8") as f:
        reg = json.load(f)
    rtl = [k for k, v in reg["languages"].items() if reg["scripts"][v["script"]]["dir"] == "rtl"]
    return ", ".join(f"html:lang({l})" for l in rtl) + ", [dir=\"rtl\"] { direction: rtl; }"

def css():
    F = SRC["fonts"]; L, D = resolved("light"), resolved("dark"); CL, CD = SRC["themes"]["contrast-light"], SRC["themes"]["contrast-dark"]
    dark_only = {k: v for k, v in D.items() if L.get(k) != v}
    cl = {k: v[0] for k, v in CL.items()}; cd = {k: v[0] for k, v in CD.items()}
    s = f"/* {HEADER} */\n:root {{\n  color-scheme: light;\n  --font-heading: {F['heading']};\n  --font-body: {F['body']};\n  --font-mono: {F['mono']};\n  --font-feature-tabular: {F['feature_tabular']};\n"
    s += f"  --touch-target: {SRC['modes']['touch_target_px'] / 16}rem;\n"
    s += "".join(f"  --radius-{k[7:-3]}: {v / 16 if v < 999 else v}{'rem' if v < 999 else 'px'};\n" for k, v in SRC["shape"].items() if k.startswith("radius_"))
    s += "".join(f"  --text-{px}: {px / 16}rem;\n" for px in F["scale_px"])
    s += "".join(f"  --{k}: {v};\n" for k, v in L.items()) + "}\n"
    # Type and spacing per device class (DEVICE, 48.17): the decision function sets data-device-class on the root of every screen.
    for cls, v in F.get("device_classes", {}).items():
        s += (f"[data-device-class=\"{cls}\"] {{ --type-factor: {v['type_factor']}; --space-factor: {v['space_factor']}; "
              f"--min-text: {v['min_text_px'] / 16}rem; font-size: {round(v['type_factor'] * 100, 3)}%; }}\n")
    s += block(".dark", dark_only).replace(".dark {\n", ".dark {\n  color-scheme: dark;\n", 1)
    # A screen marked .light stays light inside a page that follows a dark system theme: the theme the person chose wins
    # (owner 2026-11-29, one theme at a time), and its logo, drawn for the light theme, keeps its contrast.
    s += block(".light", {k: L[k] for k in dark_only}).replace(".light {\n", ".light {\n  color-scheme: light;\n", 1)
    s += "@media (prefers-color-scheme: dark) {\n" + block(":root:not(.light):not(.dark)", dark_only).replace("\n", "\n  ").replace(":root:not(.light):not(.dark) {\n", "  :root:not(.light):not(.dark) {\n  color-scheme: dark;\n", 1).rstrip(" ") + "}\n"
    s += "/* High contrast (sunlight mode): set data-contrast=\"high\" on <html>, or the device asks for it. */\n"
    s += block("[data-mode=\"sunlight\"]", cl) + block(".dark[data-mode=\"sunlight\"]", cd)
    s += block("[data-contrast=\"high\"]", cl) + block(".dark[data-contrast=\"high\"]", cd)
    s += "@media (prefers-contrast: more) {\n" + block(":root:not([data-contrast])", cl).replace("\n", "\n  ").rstrip(" ").replace("  :root", ":root", 0) + block(":root.dark:not([data-contrast])", cd).replace("\n", "\n  ").rstrip(" ") + "}\n"
    s += "@media (forced-colors: active) {\n  :root, .dark { --brand-primary: Highlight; --brand-ink: LinkText; --logo-ink: CanvasText; --text-primary: CanvasText; --bg-base: Canvas; --bg-surface: Canvas; --border-input: CanvasText; --focus-ring: Highlight; }\n}\n"
    s += """body { background-color: var(--bg-base); color: var(--text-primary); font-family: var(--font-body); font-weight: 400; line-height: 1.5; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
h1, h2, h3, h4, h5, h6, .font-heading { font-family: var(--font-heading); font-weight: 600; letter-spacing: -0.01em; }
.badge-label, .micro-chip { font-family: var(--font-heading); font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; }
table, .financial-ledger, .numeric-data { font-family: var(--font-body); font-feature-settings: var(--font-feature-tabular); }
pre, code, kbd, samp, .code { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 2px; }
:disabled, [aria-disabled="true"] { color: var(--text-muted); }
::placeholder { color: var(--text-secondary); }
input, select, textarea { border: 1px solid var(--border-input); }
input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), select, textarea { border-radius: var(--radius-control); }
@@RTL@@
button, [role="button"], a.btn, input:not([type="checkbox"]):not([type="radio"]), select { min-height: var(--touch-target); min-width: var(--touch-target); }
html { font-size: 100%; }
[data-mode="lite"] { --font-heading: var(--font-body); --font-body: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif; }
[data-mode="lite"] *, [data-mode="lite"] *::before, [data-mode="lite"] *::after { animation: none !important; transition: none !important; }
[data-mode="lite"] .lite-hide, [data-mode="lite"] img[data-decorative] { display: none !important; }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; } }
"""
    s = s.replace("@@RTL@@", rtl_rule())
    for k, v in SRC["states"].items():
        s += f".state-{k} {{ color: var(--status-{v['tone']}-text); background: var(--status-{v['tone']}-bg); border: 1px solid var(--status-{v['tone']}-border); }}\n"
    return s
def tailwind():
    names = sorted(set(resolved("light")) | set(resolved("dark")))
    colors = ",\n".join(f"        '{k}': 'var(--{k})'" for k in names)
    return f"/* {HEADER} */\nmodule.exports = {{\n  darkMode: 'class',\n  theme: {{ extend: {{\n    fontFamily: {{ heading: ['var(--font-heading)'], body: ['var(--font-body)'], mono: ['var(--font-mono)'] }},\n    colors: {{\n{colors}\n    }},\n    fontSize: {{ {', '.join(f'{chr(39)}t{px}{chr(39)}: {chr(39)}{px / 16}rem{chr(39)}' for px in SRC['fonts']['scale_px'])} }},\n  }} }},\n  plugins: [],\n}};\n"
def ts():
    def obj(m): return "{\n" + ",\n".join(f'    "{k}": "{v}"' for k, v in m.items()) + "\n  }"
    s = f"// {HEADER}\nexport const tokens = {{\n"
    s += f"  fonts: {json.dumps({k: v for k, v in SRC['fonts'].items()})},\n"
    for t in ("light", "dark", "contrast-light", "contrast-dark"): s += f'  "{t}": {obj(resolved(t))},\n'
    s += f"  states: {json.dumps(SRC['states'])},\n  modes: {json.dumps(SRC['modes'])},\n"
    s += f"  sounds: {json.dumps({k: v for k, v in SRC['sounds'].items() if k != 'note'})},\n"
    return s + "} as const;\nexport type ThemeName = \"light\" | \"dark\" | \"contrast-light\" | \"contrast-dark\";\n"
def kotlin():
    def obj(t): return f"    val {camel(t)}: Map<String, Long> = mapOf(\n" + ",\n".join(f'        "{k}" to 0x{a:02X}{r:02X}{g:02X}{b:02X}L' for k, v in resolved(t).items() for r, g, b, a in [rgba(v)]) + "\n    )"
    return f"// {HEADER}\npackage com.lynkomni.core\n\n/** Colours as ARGB longs. Fonts: Montserrat headings, Inter body, bundled in the app so they work offline. */\nobject Tokens {{\n" + "\n".join(obj(t) for t in ("light", "dark", "contrast-light", "contrast-dark")) + "\n" + "    val states: Map<String, Triple<String, String, String>> = mapOf(\n" + ",\n".join(f'        "{k}" to Triple("{v["label"]}", "{v["icon"]}", "{v["tone"]}")' for k, v in SRC["states"].items()) + "\n    )\n}\n"
def swift():
    def obj(t): return f"    public static let {camel(t)}: [String: UInt32] = [\n" + ",\n".join(f'        "{k}": 0x{a:02X}{r:02X}{g:02X}{b:02X}' for k, v in resolved(t).items() for r, g, b, a in [rgba(v)]) + "\n    ]"
    return f"// {HEADER}\n/// Colours as ARGB values. Fonts: Montserrat headings, Inter body, bundled in the app so they work offline.\npublic enum Tokens {{\n" + "\n".join(obj(t) for t in ("light", "dark", "contrast-light", "contrast-dark")) + "\n" + "    public static let states: [String: (label: String, icon: String, tone: String)] = [\n" + ",\n".join(f'        "{k}": ("{v["label"]}", "{v["icon"]}", "{v["tone"]}")' for k, v in SRC["states"].items()) + "\n    ]\n}\n"
def sounds_ts():
    snd = {k: v for k, v in SRC["sounds"].items() if k != "note"}
    return (f"// {HEADER}\n/** The shared key tones and press vibrations (design/tokens.v1.json sounds), small on purpose so a light emulator such as\n"
            f" *  the button phone can play them without the whole token or emulator register. */\nexport const SOUNDS = {json.dumps(snd)} as const;\n")
def map_ts():
    """The five map styles (MAP, owner 2026-12-24) with the brand's accessible violet for the route, the person and what is chosen."""
    styles = {k: {**v, "mine": resolved(v["theme"])["brand-ink"]} for k, v in SRC["map_styles"]["styles"].items()}
    return f"// {HEADER}\n/** LynkMap's five map styles (design/tokens.v1.json map_styles). mine: the violet for the route, the person and what is chosen. */\nexport const MAP_STYLES = {json.dumps(styles)} as const;\n"
def build(): return {"ts/src/mapstyle.generated.ts": map_ts(), "ts/src/sounds.generated.ts": sounds_ts(), "design/generated/tokens.css": css(), "design/generated/tailwind.preset.cjs": tailwind(), "ts/src/tokens.ts": ts(),
                     "android/core/src/main/kotlin/com/lynkomni/core/Tokens.kt": kotlin(), "ios/Sources/LynkCore/Tokens.swift": swift()}
if __name__ == "__main__":
    stale = []
    for rel, text in build().items():
        p = os.path.join(ROOT, rel)
        if "--check" in sys.argv:
            if not os.path.exists(p) or pathlib.Path(p).read_text() != text: stale.append(rel)
        else:
            os.makedirs(os.path.dirname(p), exist_ok=True); pathlib.Path(p).write_text(text)
    if stale: print("stale:", stale); sys.exit(1)
    print("ok")
