# LynkVote

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| voting:votes.read | Reads only |
| voting:votes.write | Makes changes |
| voting:rolls.write | Makes changes |
| voting:results.read | Reads only |
| voting:proofs.read | Reads only |
| voting:webhooks | Reads only |
| voting:tracking.read | Reads only |
| voting:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/voting/votes | voting:votes.read |
| GET /v1/voting/votes/{record} | voting:votes.read |
| POST /v1/voting/votes | voting:votes.write |
| POST /v1/voting/rolls | voting:rolls.write |
| PATCH /v1/voting/rolls/{record} | voting:rolls.write |
| GET /v1/voting/results | voting:results.read |
| GET /v1/voting/results/{record} | voting:results.read |
| GET /v1/voting/proofs | voting:proofs.read |
| GET /v1/voting/proofs/{record} | voting:proofs.read |

```
curl "https://api.lynkomni.com/v1/voting/votes" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

```
curl -X POST "https://api.lynkomni.com/v1/voting/votes" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"kind":"resolution","method":"yes_no","choices":["Yes","No"]}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/voting/votes?after= |
| only | GET /v1/voting/votes?only= |

## voting:votes.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| kind | text | No |
| state | text | No |

## voting:votes.write

| Field | Type | Optional |
|---|---|---|
| kind | text | No |
| method | text | No |
| choices | list | No |

## What your server can hear about

| Notice | Record |
|---|---|
| VoteOpened | vote_id |
| VoteClosed | vote_id |
| TallyPublished | vote_id |
| VoteResultCertified | vote_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
