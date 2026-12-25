# LynkQueue

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| queue:places.read | Reads only |
| queue:tickets.read | Reads only |
| queue:tickets.write | Makes changes |
| queue:waits.read | Reads only |
| queue:webhooks | Reads only |
| queue:tracking.read | Reads only |
| queue:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/queue/places | queue:places.read |
| GET /v1/queue/places/{record} | queue:places.read |
| GET /v1/queue/tickets | queue:tickets.read |
| GET /v1/queue/tickets/{record} | queue:tickets.read |
| POST /v1/queue/tickets | queue:tickets.write |
| PATCH /v1/queue/tickets/{record} | queue:tickets.write |
| GET /v1/queue/waits | queue:waits.read |
| GET /v1/queue/waits/{record} | queue:waits.read |

```
curl "https://api.lynkomni.com/v1/queue/places" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## queue:places.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| sections | list | No |

## queue:tickets.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| number | text | No |
| section | text | No |
| state | text | No |
| place | whole | Yes |
| about_minutes | whole | Yes |
| counter | text | Yes |

## queue:waits.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| sections | list | No |

## What your server can hear about

| Notice | Record |
|---|---|
| TicketIssued | ticket_id |
| TicketCalled | ticket_id |
| TicketServed | ticket_id |
| TicketLeft | ticket_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
