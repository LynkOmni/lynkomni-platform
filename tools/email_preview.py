"""One page to look at every email as it is really made: python3 tools/email_preview.py OUT.html [languages]. For people reviewing
the look; the emails come from core/emails.py, with a sample secret word and sample facts."""
import base64
import html
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import emails as E                                     # noqa: E402

DARK = "@media (prefers-color-scheme:dark)"


def main(out, langs="en,fr,ar,sw"):
    langs, kinds, pics, pages = langs.split(","), [k for k in E.KINDS if E.has_words(k)], {}, {}
    E.REG["postal_address"] = E.REG["postal_address"] or "(the company's postal address)"
    for lang in langs:
        for k in kinds:
            m = E.compose(k, lang, 2026, word="Mango", lines=["Sample: Android, 21:14"] if E.KINDS[k]["basis"] == "security" else [],
                          stop_url="https://account.lynkomni.com/notifications" if E.KINDS[k]["basis"] == "opt_in" else None)
            for p in m.walk():
                if p.get_content_type() == "image/png":
                    pics[p["Content-ID"].strip("<>")] = "data:image/png;base64," + base64.b64encode(p.get_payload(decode=True)).decode()
            pages[f"{lang}|{k}"] = next(p for p in m.walk() if p.get_content_type() == "text/html").get_content()
    data = json.dumps({"pages": pages, "pics": pics, "dark": DARK}, ensure_ascii=False).replace("</", "<\\/")
    opt = "".join(f'<option value="{k}">{html.escape(E.words("en")["em_" + k])}</option>' for k in kinds)
    lang = "".join(f'<option value="{x}">{html.escape(E._SCRIPTS["languages"][x]["native"])}</option>' for x in langs)
    with open(out, "w", encoding="utf-8") as f:
        f.write(f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LynkOmni emails (draft)</title>
<style>body{{margin:0;font:16px/1.4 system-ui,sans-serif;background:#F4F4F5;color:#18181B}}main{{max-width:760px;margin:auto;padding:16px}}h1{{font-size:20px;margin:0 0 12px}}.r{{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}}select{{font:inherit;min-height:48px;border-radius:12px;padding:0 12px;border:1px solid #71717A;background:#fff;color:inherit;max-width:100%;flex:1 1 140px}}iframe{{width:100%;height:640px;border:1px solid #E4E4E7;border-radius:16px;background:#fff}}</style></head>
<body><main><h1>LynkOmni emails, draft for the owner</h1><div class="r"><select id="k" aria-label="Email">{opt}</select><select id="l" aria-label="Language">{lang}</select><select id="t" aria-label="Theme"><option value="light">Light</option><option value="dark">Dark</option></select></div><iframe id="f" title="The email" sandbox></iframe></main>
<script>const D={data};const $=i=>document.getElementById(i);function show(){{let h=D.pages[$("l").value+"|"+$("k").value];for(const c in D.pics)h=h.split("cid:"+c).join(D.pics[c]);h=h.replace(D.dark,$("t").value==="dark"?"@media all":"@media not all");$("f").srcdoc=h}}for(const i of["k","l","t"])$(i).onchange=show;show()</script></body></html>""")
    print(f"{len(pages)} emails in {out}")


if __name__ == "__main__":
    main(*sys.argv[1:])
