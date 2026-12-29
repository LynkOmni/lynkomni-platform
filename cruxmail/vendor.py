"""Copies CruxMail's logo files and colours out of the group's logo repository and writes down what each one is.
python3 cruxmail/vendor.py <folder of that repository>          the files named in vendor/lock.v1.json are copied anew."""
import hashlib, json, pathlib, subprocess, sys
HERE = pathlib.Path(__file__).resolve().parent / "vendor"; LOCK = HERE / "lock.v1.json"
src = pathlib.Path(sys.argv[1]); lock = json.loads(LOCK.read_text(encoding="utf-8"))
for name in lock["files"]:
    b = (src / name).read_bytes(); (HERE / name).write_bytes(b); lock["files"][name] = hashlib.sha256(b).hexdigest()
lock["commit"] = subprocess.run(["git", "-C", str(src), "rev-parse", "HEAD"], check=True, capture_output=True, text=True).stdout.strip()
LOCK.write_text(json.dumps(lock, indent=1) + "\n", encoding="utf-8"); print(len(lock["files"]), "files from", lock["commit"][:9])
