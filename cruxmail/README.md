# CruxMail

The group's own mail. It is private: it never shows in LynkOmni's website, menus, prices or search.

The engine in `mail/` does the work and doesn't know this folder exists. Here stands only what belongs to CruxMail.

| File | What it is |
|---|---|
| `app.ts` | Its name, which of the two apps it is, and the functions only CruxMail has |
| `worker.ts` | The program that runs on Cloudflare |
| `build.mjs` | Makes its page and the files beside it |
| `vendor/` | Its logo and colours: exact copies from the group's logo repository, checked by `vendor/lock.v1.json` |
| `test/` | Its own tests, with made-up mail only |
| `private/` | Never in the repository: the real mailboxes, who forwards to whom, private addresses |

## Rules
- One way only: this folder uses `mail/`; nothing outside it uses this folder (`tests/test_cruxmail.py`). So the customers' app can't take anything from here, not even by mistake.
- It works with the rest of LynkOmni switched off.
- It has no plans, no prices and no sign-up.

## Try it
```
node cruxmail/build.mjs
ts/node_modules/.bin/tsc -p cruxmail && node --test "cruxmail/dist/cruxmail/test/*.test.js"
python3 -m unittest tests.test_cruxmail
```
