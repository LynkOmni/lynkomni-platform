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
| GET /v1/queue/waits | queue:waits.read |
| GET /v1/queue/waits/{record} | queue:waits.read |

```
curl "https://api.lynkomni.com/v1/queue/places" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Answer

```json
{
  "records": [
    {
      "id": "sample-12",
      "sections": [
        "GEN"
      ]
    }
  ],
  "next": null
}
```

```
curl -X POST "https://api.lynkomni.com/v1/queue/tickets" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"place":"sample-12","section":"GEN","contact":"person@example.com"}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/queue/places?after= |
| only | GET /v1/queue/places?only= |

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
| position | whole | Yes |
| about_minutes | whole | Yes |
| counter | text | Yes |

## queue:tickets.write

| Field | Type | Optional |
|---|---|---|
| place | text | No |
| section | text | No |
| contact | text | No |
| language | text | Yes |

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
