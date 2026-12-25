# The open tracking pass

Goods often pass through several companies, and each one keeps its own record. The tracking pass is one small file that goes with the goods. Every company adds its own lines, signs them, and gives the file on. Anyone can check it, with or without LynkOmni, and without internet.

## Try it

1. Install Node.js 20 or newer.
2. Download `track-pass.mjs` and compare it with `sha256.txt`.
3. Run `node track-pass.mjs check pass.json`.

The first lines of the file explain how to make your own key, start a pass, add a line and join two copies.

## In LynkOmni

- `POST /v1/trace/passes` starts a pass, or takes one another company gave you (`record`).
- `PATCH /v1/trace/passes/{id}` adds a step, or brings in what another tracking system reported (`epcis`).
- `GET /v1/trace/passes/{id}` gives the pass, what the check says and which keys belong to a LynkOmni business. Add `?as=epcis` for the open standard.

## What the file holds

| Field | Holds |
|---|---|
| `format` | `lynk-tracking-pass/1` |
| `id` | the goods' own address: a web address (`https://...`) or a `urn:`, such as an SSCC |
| `goods` | `pieces`, `weight_g`, and `cold_low_tenths` with `cold_high_tenths` (tenths of a degree Celsius); each is optional |
| `lines` | what happened, oldest first |

Each line holds:

| Field | Holds |
|---|---|
| `n` | 1, 2, 3 and so on |
| `step` | `created`, `picked_up`, `at_hub`, `on_the_way`, `out_for_delivery`, `at_pickup_point`, `customs`, `held`, `handed_over`, `damaged`, `delivered`, `returned` or `lost` |
| `at` | the time in UTC, such as `2026-12-24T10:00:00Z` |
| `by` | the company's `name` and its public `key` (Ed25519, base64) |
| `country`, `place` | optional: two capital letters, and a hub, port or town |
| `to` | only with `handed_over`: the key of the company that takes the goods |
| `source` | only `epcis`: another tracking system reported this line |
| `prev` | SHA-256 of the line before; for line 1, of `format`, `goods` and `id` together |
| `sig` | the company's signature over the line without `sig` |

Before it is sealed or signed, a line is written as JSON in one fixed way: keys in alphabetical order, no spaces, every sign outside plain letters as a small `\u` code. Numbers are whole.

A pass never holds a person's name, address, phone number or position.

## What the check says

- **Whole:** every line is signed, and none was changed, added in the middle or taken out.
- **Look:** the pass is whole, but another company went on without a hand-over, or a time is earlier than the one before it or in the future. This is not an accusation.
- **Broken:** a line was changed, added or taken out, or a signature is wrong.

## What it cannot tell you

- Whether a newer copy exists. The check shows when this one ends.
- Whether a company is who it says it is. Compare its key with the one it gave you, or look it up in LynkOmni.
- Whether the goods in the box are the right ones.

## Other tracking systems

A pass is also written and read as EPCIS 2.0, the open standard of GS1 for supply chain events. When a system reports a time without its zone, or a step the pass does not know, that event is counted and left out, never guessed.
