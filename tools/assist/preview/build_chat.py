"""Builds the open chat preview: the real screens and rules (ts/src/rianview.ts) with sample replies, in one page.  python3 tools/assist/preview/build_chat.py OUT.html"""
import base64, json, os, re, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, "..", "..", ".."); sys.path.insert(0, ROOT)
import brand  # noqa: E402


def read(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return f.read()


def font(name):
    with open(os.path.join(ROOT, "design", "fonts", name), "rb") as f:
        return "data:font/woff2;base64," + base64.b64encode(f.read()).decode()


words = {**json.loads(read("web", "rian", "strings.en.json")), "ch_id_not_person": json.loads(read("web", "chat", "strings.en.json"))["ch_id_not_person"]}
icons = {i: brand.icon_svg(i) for i in sorted(set(re.findall(r'"(ui-[a-z-]+)"', read("ts", "src", "rianview.ts"))))}
place = "assistant-profile-picture"
data = {"words": words, "icons": icons, "pictures": {"full": brand.picture_svg(place, "light", 44), "small": brand.picture_svg(place, "light", 28)}, "pack": json.loads(read("contract", "vectors", "rian-zap.v1.json"))["packs"]["en"]}
app = subprocess.run(["npx", "--yes", "esbuild@0.25.0", os.path.join(HERE, "chat.ts"), "--bundle", "--format=iife", "--target=es2022", "--minify-whitespace"], capture_output=True, text=True, check=True).stdout
out = read("tools", "assist", "preview", "chat.html")
for k, v in {"@@INTER@@": font("inter-latin.woff2"), "@@MONT@@": font("montserrat-latin.woff2"), "@@STYLE@@": read("design", "generated", "tokens.css") + ".ch-pic{display:inline-flex;flex:none;border-radius:50%;overflow:hidden}.ch-pic svg{inline-size:100%;block-size:100%}" + read("web", "shell", "rian.css"),
             "@@APP@@": ("const DATA=" + json.dumps(data, ensure_ascii=False) + ";" + app).replace("</script", "<\\/script")}.items():
    out = out.replace(k, v)
with open(sys.argv[1], "w", encoding="utf-8") as f:
    f.write(out)
print(sys.argv[1], len(out) // 1024, "KB")
