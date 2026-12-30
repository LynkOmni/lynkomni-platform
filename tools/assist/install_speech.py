#!/usr/bin/env python3
"""Fetches a speech model of catalog/rian-speech.v1.json for testing, once, into a folder: refuses it unless its maker's licence is the one the
register names and it is open to everybody, and writes model.json with the exact version and fingerprint. A model that its maker gives only in
the training form is turned into whisper.cpp's own and made smaller. Only build machines run this.
  python3 tools/assist/install_speech.py FOLDER [MODEL_ID WHISPER_CPP_FOLDER]"""
import hashlib, json, os, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def made(m, sha, out, cpp):
    """The maker's files turned into one file of whisper.cpp; the vocabulary files are Whisper's own when the maker left them out."""
    from huggingface_hub import hf_hub_download, snapshot_download
    at = snapshot_download(m["repo"], revision=sha, local_dir=os.path.join(out, "maker"), allow_patterns=["*.json", "*.safetensors", "*.txt"])
    with open(os.path.join(at, "config.json"), encoding="utf-8") as f:
        size = json.load(f)["vocab_size"]
    way = os.path.join(at, "generation_config.json")
    if os.path.isfile(way):
        with open(way, encoding="utf-8") as f:
            g = json.load(f)
        print("its mark:", g.get("language"), g.get("forced_decoder_ids"), "vocabulary", size, flush=True)
    if size != 51866:
        return own_list(at, out)                                              # a word list of its own, which whisper.cpp cannot read
    for name in ("vocab.json", "added_tokens.json"):
        if not os.path.isfile(os.path.join(at, name)):
            hf_hub_download("openai/whisper-large-v3", name, local_dir=at)
    filters = os.path.join(out, "openai")
    subprocess.run(["git", "clone", "-q", "--depth", "1", "https://github.com/openai/whisper", filters], check=True)
    subprocess.run([sys.executable, os.path.join(cpp, "models", "convert-h5-to-ggml.py"), at, filters, out], check=True)
    shutil.rmtree(at)
    small = shutil.which("whisper-quantize") or shutil.which("quantize")
    subprocess.run([small, os.path.join(out, "ggml-model.bin"), os.path.join(out, "small.bin"), "q5_0"], check=True)
    os.remove(os.path.join(out, "ggml-model.bin"))
    return os.path.join(out, "small.bin")


def own_list(at, out):
    """A folder for CTranslate2 (MIT), which takes the model's own word list with it."""
    from huggingface_hub import hf_hub_download
    for name in ("preprocessor_config.json",):
        if not os.path.isfile(os.path.join(at, name)):
            hf_hub_download("openai/whisper-large-v3", name, local_dir=at)
    if not os.path.isfile(os.path.join(at, "tokenizer.json")):
        from transformers import WhisperTokenizerFast
        WhisperTokenizerFast.from_pretrained(at).save_pretrained(at)
    to = os.path.join(out, "own-list")
    subprocess.run(["ct2-transformers-converter", "--model", at, "--output_dir", to, "--quantization", "int8", "--copy_files", "tokenizer.json", "preprocessor_config.json"], check=True)
    shutil.rmtree(at)
    return to


def main(out, which=None, cpp=None):
    from huggingface_hub import HfApi, hf_hub_download
    with open(os.path.join(ROOT, "catalog", "rian-speech.v1.json"), encoding="utf-8") as f:
        d = json.load(f)
    m = next(x for x in [d["model"], *d["others"]] if which in (None, x["id"]))
    api = HfApi()
    base = api.model_info(m["repo"])
    licence = getattr(base.card_data, "license", None)
    if licence != m["licence"]:
        sys.exit(f"refused: {m['repo']} licence is {licence!r}, the register says {m['licence']!r}")
    if base.gated:
        sys.exit(f"refused: {m['repo']} asks for an account and a yes first ({base.gated})")
    os.makedirs(out, exist_ok=True)
    if "file" in m:
        info = api.model_info(m["file_repo"])
        path, source, version = hf_hub_download(m["file_repo"], m["file"], revision=info.sha, local_dir=out), f"{m['file_repo']}/{m['file']}", info.sha
    else:
        path, source, version = made(m, base.sha, out, cpp), m["repo"], base.sha
    h = hashlib.sha256()
    for file in [path] if os.path.isfile(path) else sorted(os.path.join(path, x) for x in os.listdir(path)):
        with open(file, "rb") as f:
            for block in iter(lambda: f.read(1 << 20), b""):
                h.update(block)
    os.replace(path, os.path.join(out, "model.bin"))                          # a file, or a folder when it has a word list of its own
    with open(os.path.join(out, "model.json"), "w", encoding="utf-8") as f:
        json.dump({"id": m["id"], "maker": m["repo"], "maker_version": base.sha, "licence": licence, "file": source, "file_version": version, "sha256": h.hexdigest()}, f, indent=1)


if __name__ == "__main__":
    if len(sys.argv) not in (2, 4):
        sys.exit(__doc__)
    main(os.path.abspath(sys.argv[1]), *sys.argv[2:])
