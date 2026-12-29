#!/usr/bin/env python3
"""Tries a free vision model as a second reader of photographed bills beside LynkRian's own reader (Tesseract, read twice). Every bill is made here from
known figures, in several fonts, tilted, blurred, shaded and noisy, so each figure can be counted. Testing only.
  python3 tools/assist/bill_try.py PORT COUNT REPORT.json     or     fetch REPO FOLDER"""
import base64, collections, io, json, math, os, random, re, sys, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from core import rian_photo as P  # noqa: E402
from services import rian_reader as R  # noqa: E402

WORDS = {"en": ("INVOICE", "Item", "Count", "Price", "Amount", "Tax", "Total", ("Rice 25 kg", "Cooking oil", "Sugar", "Soap", "Flour 10 kg", "Tea", "Batteries", "Paper")),
         "fr": ("FACTURE", "Article", "Quantité", "Prix", "Montant", "Taxe", "Total", ("Riz 25 kg", "Huile", "Sucre", "Savon", "Farine 10 kg", "Thé", "Piles", "Papier")),
         "sw": ("ANKARA", "Bidhaa", "Idadi", "Bei", "Kiasi", "Kodi", "Jumla", ("Mchele kilo 25", "Mafuta", "Sukari", "Sabuni", "Unga kilo 10", "Chai", "Betri", "Karatasi"))}
FIGURE = re.compile(r"\d[\d.,]*\d|\d")


def fonts():
    found = [os.path.join(d, f) for d, _, fs in os.walk("/usr/share/fonts") for f in fs if re.match(r"(DejaVuSans|DejaVuSerif|DejaVuSansMono|LiberationSans-Regular|LiberationSerif-Regular|LiberationMono-Regular|LiberationSansNarrow-Regular)\.ttf$", f)]
    return sorted(found)


def bill(n, rnd):
    """(the picture, its language, its figures as they stand on it, how hard it is)."""
    from PIL import Image, ImageDraw, ImageFilter, ImageFont
    lang, hard = ("en", "fr", "sw")[n % 3], ("clear", "phone", "poor", "crumpled")[n // 3 % 4]
    w, size = WORDS[lang], 30
    font = ImageFont.truetype(rnd.choice(fonts()), size)
    form = (lambda v: f"{v:,}") if lang != "fr" else (lambda v: f"{v:,}".replace(",", "."))
    lines, total = [], 0
    for item in rnd.sample(w[7], rnd.randint(3, 6)):
        count, price = rnd.randint(2, 48), rnd.choice((50, 100, 250, 500)) * rnd.randint(3, 190)
        lines.append((item, str(count), form(price), form(count * price)))
        total += count * price
    tax = total * 18 // 100
    lines += [(w[5], "", "", form(tax)), (w[6], "", "", form(total + tax))]
    im = Image.new("L", (1000, 260 + 62 * len(lines)), 246)
    d = ImageDraw.Draw(im)
    d.text((50, 30), w[0], font=font, fill=25)
    for x, t in zip((50, 430, 590, 790), w[1:5]):
        d.text((x, 110), t, font=font, fill=25)
    for i, row in enumerate(lines):
        for x, t in zip((50, 430, 590, 790), row):
            d.text((x, 175 + 62 * i), t, font=font, fill=25)
    if hard == "crumpled":                                                   # the paper is not flat, and faded in places
        a, b, c = rnd.uniform(5, 9), rnd.uniform(90, 170), rnd.uniform(0, 6)
        mesh = [((x, 0, x + 20, im.height), (x, a * math.sin(x / b + c), x, im.height + a * math.sin(x / b + c), x + 20, im.height + a * math.sin((x + 20) / b + c), x + 20, a * math.sin((x + 20) / b + c))) for x in range(0, im.width, 20)]
        im = im.transform(im.size, Image.MESH, mesh, Image.BICUBIC, fillcolor=246)
        for _ in range(4):
            x, y = rnd.randint(0, 700), rnd.randint(90, im.height - 60)
            im.paste(im.crop((x, y, x + 260, y + 40)).point(lambda v: 150 + v * 96 // 246), (x, y))
    if hard != "clear":
        im = im.rotate(rnd.uniform(-2.5, 2.5), resample=Image.BICUBIC, fillcolor=246, expand=True)
        shade = Image.linear_gradient("L").resize(im.size).point(lambda v: 150 + v * 105 // 255)
        im = Image.composite(im, im.point(lambda v: v * 6 // 10), shade)
        if hard in ("poor", "crumpled"):
            im = im.resize((im.width * 55 // 100, im.height * 55 // 100), Image.BILINEAR)
        im = im.filter(ImageFilter.GaussianBlur(1.1 if hard == "phone" else 0.9))
        noise = Image.effect_noise(im.size, 26 if hard == "phone" else 34)
        im = Image.blend(im, noise, 0.10 if hard == "phone" else 0.16)
        back = io.BytesIO()
        im.save(back, "JPEG", quality=60 if hard == "phone" else 38)
        im = Image.open(back).convert("L")
    return im, lang, [f for item, *rest in lines for t in (item, *rest) for f in FIGURE.findall(t)], hard


def ask(port, im):
    data = io.BytesIO()
    im.convert("RGB").save(data, "PNG")
    body = {"messages": [{"role": "user", "content": [{"type": "image_url", "image_url": {"url": "data:image/png;base64," + base64.b64encode(data.getvalue()).decode()}}, {"type": "text", "text": "OCR:"}]}], "temperature": 0, "max_tokens": 900}
    q = urllib.request.Request(f"http://127.0.0.1:{port}/v1/chat/completions", json.dumps(body).encode(), {"Content-Type": "application/json"})
    with urllib.request.urlopen(q, timeout=600) as r:
        return json.load(r)["choices"][0]["message"]["content"]


def value(t):
    v = P.value(t)
    return t if v is None else v


def fetch(repo, out):
    from huggingface_hub import HfApi, hf_hub_download
    info = HfApi().model_info(repo, files_metadata=True)
    if getattr(info.card_data, "license", None) != "apache-2.0" or info.gated:
        sys.exit(f"refused: licence {getattr(info.card_data, 'license', None)!r}, asks for an account: {info.gated}")
    files = {s.rfilename: s.size for s in info.siblings if s.rfilename.endswith(".gguf")}
    print(repo, info.sha, files, flush=True)
    eye = next(f for f in files if "mmproj" in f.lower())
    for name, f in (("mmproj.gguf", eye), ("model.gguf", next(f for f in files if f != eye))):
        os.replace(hf_hub_download(repo, f, revision=info.sha, local_dir=out), os.path.join(out, name))


def main(port, count, path):
    rnd, sums, rows = random.Random(int(os.environ.get("SEED", "2912"))), collections.defaultdict(collections.Counter), []
    print("fonts", len(fonts()), "languages of the first reader", sorted(R.installed() & set(WORDS)), flush=True)
    for n in range(int(count)):
        im, lang, truth, hard = bill(n, rnd)
        want, s = collections.Counter(map(value, truth)), sums[hard]
        t0 = time.time()
        got = R.read_photo(im.width, im.height, im.tobytes(), lang)
        t1 = time.time()
        text = ask(port, im)
        t2 = time.time()
        second = collections.Counter(map(value, FIGURE.findall(text)))
        joined = P.with_second(got["rows"], text) if got["ok"] else []
        both, still = collections.Counter(), 0
        for row in joined:
            for x in row:
                for f in FIGURE.findall(x["text"]):
                    if x["why"] == "check":
                        still += 1
                    else:
                        both[value(f)] += 1
        s.update({"joined used": sum(both.values()), "joined used wrong": sum((both - want).values()), "joined asks the person": still})
        if both - want:
            print(f"   bill {n} {lang} {hard}: joined used wrong {dict(both - want)}", flush=True)
        used, doubt = collections.Counter(), collections.Counter()
        for row in got.get("rows", []):
            for x in row:
                for f in FIGURE.findall(x["text"]):
                    (doubt if x["why"] == "check" else used)[value(f)] += 1
        settled = doubt & (second - used)                                    # figures the first reader doubts and the second one sees as well
        s.update({"figures": sum(want.values()), "first refused": not got["ok"], "first used": sum(used.values()), "first used wrong": sum((used - want).values()), "first asks the person": sum(doubt.values()),
                  "second right": sum((second & want).values()), "second wrong": sum((second - want).values()), "settled by both": sum(settled.values()), "settled wrong": sum((settled - (want - used)).values()),
                  "first seconds": round(t1 - t0), "second seconds": round(t2 - t1), "bills": 1})
        rows.append({"n": n, "lang": lang, "hard": hard, "truth": truth, "first": got, "second": text})
        if (second - want) or (used - want):
            print(f"   bill {n} {lang} {hard}: used wrong {dict(used - want)}, second wrong {dict(second - want)}, missing there {dict(want - second)}", flush=True)
    for hard, s in sums.items():
        print("BILLS", hard, dict(s), flush=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(rows, f, ensure_ascii=False, default=str)


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    (fetch if sys.argv[1] == "fetch" else main)(*sys.argv[2 if sys.argv[1] == "fetch" else 1:])
