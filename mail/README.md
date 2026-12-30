# The mail engine

One engine makes two apps: the group's own private mail, and the same system for LynkOmni's customers.
What belongs to the group's own app alone stands in `cruxmail/`, never here: the engine and the customers' app take nothing from that folder.
The plan is EMAIL, locked by the owner on 27 December 2026. `plan.v1.json` holds its 164 functions and how far each one is.
`RECORD.md` holds what was improved on the way and which of the 50 tests have passed.

| Folder | What it is |
|---|---|
| `src/` | The engine. It never knows which machine it runs on and needs nothing else of LynkOmni. |
| `hosts/cloudflare/` | Runs it on Cloudflare: Email Routing, Durable Objects, R2. |
| `hosts/node/` | Runs it on an ordinary server, with our own small mail server. For customers' own domains, and for a move to another provider. |
| `private/` | Never in the repository: a company's own list of mailboxes and who forwards to whom. The tests use a made-up group (`test/sample.ts`). |
| `test/` | The tests, with made-up mail only. |

## How an email travels
1. `post.ts` finds who it is for, reads it (`mime.ts`), judges it (`guard.ts`) and keeps the original (`store.ts`).
2. Each mailbox (`mailbox.ts`) keeps its copy and writes down what must happen next, both in one step. Only then is the email accepted.
3. The post room does the jobs: copies up the ladder (`company.ts`), one automatic answer, alerts. Any job can stop half way and run again.

4. What a person writes is a draft (`letter.ts`) until its time comes. Colleagues get it at once; for everybody else the sending office (`office.ts`) writes it down in the way out (`outbox.ts`), seals it at the door (`dkim.ts`) and carries it. On a server that seals by itself the keys live in `keyroom.ts`: a customer's domain only points to two names of ours, so a key is changed without the customer.

Who may send for whom is checked in `proof.ts`. Every email has one name, made from what it says. That is why trying again never makes a second copy.

## Try it
```
tsc -p mail && node --test "mail/dist/mail/test/*.test.js"
```

## A client's own look
Only in the app that is sold, from the Pro plan: `src/sold.ts` holds these calls, and the group's own app doesn't know them. A company adds a logo for a light and a dark screen, and one web address below a domain that already works here.
On Cloudflare the address needs the setting `PLACES`, a JSON text with `target` (the name their record points to), `zone` and `key` (a key that may only change web addresses of that zone). Without it the page says that own addresses can't be set up yet. Cloudflare may charge for each address, so the owner says yes before it is switched on.

## Lists of dangerous places
`LINK_LISTS` names lists that answer over the name service, with commas between. Left out, nobody outside is asked and the rest of the check still works. Most of these lists want a contract from a company that asks a lot, so one is chosen with the owner before the app goes live.
