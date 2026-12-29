# A software helper's proof

More and more often it is not a person who asks a shop, a hotel or an office for something, but a program that acts for a person or a business. This proof says for whom it acts, what it may do, up to which amount, how many times a day and until when. Anyone can check it, with or without LynkOmni, and without internet.

## Try it

1. Install Node.js 20 or newer.
2. Download `helper-check.mjs` and compare it with `sha256.txt`.
3. Run `node helper-check.mjs nonce` and give the number to the helper with your question.
4. Save what the helper shows and run `node helper-check.mjs check shown.txt keys.json --nonce … --to … --act …`.

## How it is safe

- The proof is signed by LynkOmni and tied to the helper's own key.
- The helper signs your number, your name, what it wants and the amount. A copied proof, or an answer meant for somebody else, proves nothing.
- An answer is good for five minutes.
- Whether the owner stopped the helper is news that only LynkOmni has. The tool says so and ends with 3; ask LynkOmni before you act.
- No helper may ever sign, vote, borrow, change a password or a payout account, or agree for a person's health.

## What the proof holds

| Part | What it is |
|---|---|
| `for` | the owner's username |
| `does` | `ask`, `book`, `order`, `change`, `cancel`, `receive` |
| `most` | the most for one order or booking, in whole minor units with its currency; missing when the helper may not spend |
| `a_day` | how many times a day |
| `since`, `until` | seconds since 1970 |
| `pub` | the helper's public key (P-256) |

What a helper shows is `proof~answer`. Both parts are `body.signature`: the body is JSON in base64url, the signature ECDSA with SHA-256 over `lynkcheck-helper|` or `lynkcheck-helper-use|` and the body.
