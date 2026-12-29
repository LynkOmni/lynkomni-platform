# LynkSupport

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| support:tickets.read | Reads only |
| support:tickets.write | Makes changes |
| support:articles.read | Reads only |
| support:articles.write | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/support/tickets | support:tickets.read |
| GET /v1/support/tickets/{record} | support:tickets.read |
| POST /v1/support/tickets | support:tickets.write |
| PATCH /v1/support/tickets/{record} | support:tickets.write |
| GET /v1/support/articles | support:articles.read |
| GET /v1/support/articles/{record} | support:articles.read |
| POST /v1/support/articles | support:articles.write |
| PATCH /v1/support/articles/{record} | support:articles.write |

```
curl "https://api.lynkomni.com/v1/support/tickets" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

```
curl -X POST "https://api.lynkomni.com/v1/support/tickets" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"customer":"sample-4","text":"Where is my order?"}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/support/tickets?after= |
| only | GET /v1/support/tickets?only= |

## support:tickets.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| state | text | No |
| kind | text | Yes |
| team | text | No |
| channel | text | No |
| lang | text | No |
| customer | text | Yes |
| urgent | yesno | No |
| with_person | yesno | No |
| asked_at | time | No |
| promised_at | time | No |
| answered_at | time | Yes |
| solved_at | time | Yes |
| in_time | yesno | Yes |
| passed | whole | No |
| stars | whole | Yes |
| messages | list | Yes |

## support:tickets.write

| Field | Type | Optional |
|---|---|---|
| customer | text | No |
| text | text | No |
| lang | text | Yes |
| kind | text | Yes |
| ref | text | Yes |

## support:articles.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| title | object | No |
| text | object | No |
| live | yesno | No |
| helped | whole | No |
| did_not_help | whole | No |

## support:articles.write

| Field | Type | Optional |
|---|---|---|
| title | object | No |
| text | object | No |
| live | yesno | Yes |

## What your server can hear about

| Notice | Record |
|---|---|
| OwnTicketMoved | ticket |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
