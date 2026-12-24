# Check a vote yourself

LynkVote publishes the full record of a counted vote. With this tool, anyone can check it on their own computer, without an account and without trusting LynkOmni.

## Run it

1. Install Node.js 20 or newer.
2. Download `check-vote.mjs` and compare it with `sha256.txt`.
3. Get the vote's record (`record.jsonl`) from the organiser, or through the API: `GET /v1/voting/proofs/{vote}?with=record`.
4. Run `node check-vote.mjs record.jsonl`.

## What it checks

- The rules are the ones locked before voting opened.
- Every trustee proved their part of the key.
- The list of ballots is an unbroken chain.
- Every ballot holds only a choice the rules allow, without opening it.
- No more ballots count than there are people on the roll.
- Where ballots are read one by one, they were mixed first and none was changed.
- The trustees' openings are proved, and the published figures are what was locked.
- Counting again by the vote's own rules gives the same result.

## What it cannot tell you

- Whether the right people were on the roll. The organiser and the observers check that.
- Whether a voter's own device was honest. A voter tests that with "Check my ballot" before casting.
- How anyone voted. The record never holds that.
- In a weighted vote, the size of each ballot. Weights are not published, because they could tell who voted.

## The record

One JSON object on each line, in this order. Large numbers are written as hexadecimal text.

| `line` | Holds |
|---|---|
| `vote` | the rules and their fingerprint, how many people are on the roll, and the trustees' public parts with their proofs |
| `ballot` | a locked ballot, its tracking code and whether it counts (`false` when the voter replaced it); in the order of the list |
| `rows`, `round` | only where ballots are read one by one: the mixed ballots and the rounds of the proof |
| `opening` | one trustee's part of opening each figure, with its proof |
| `result` | the opened figures, the result and the certificate's fingerprint |

You can write your own checker from this and from the source inside `check-vote.mjs`.
