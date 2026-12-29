# LynkHR

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| hr:staff.read | Reads only |
| hr:staff.write | Makes changes |
| hr:leave.read | Reads only |
| hr:leave.write | Makes changes |
| hr:webhooks | Reads only |
| hr:tracking.read | Reads only |
| hr:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/hr/staff | hr:staff.read |
| GET /v1/hr/staff/{record} | hr:staff.read |
| POST /v1/hr/staff | hr:staff.write |
| GET /v1/hr/leave | hr:leave.read |
| GET /v1/hr/leave/{record} | hr:leave.read |
| POST /v1/hr/leave | hr:leave.write |

```
curl "https://api.lynkomni.com/v1/hr/staff" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Answer

```json
{
  "records": [
    {
      "id": "sample-9",
      "kind": "permanent",
      "role": "cashier",
      "start_date": "2027-01-15",
      "branch": null,
      "department": null,
      "left": false
    }
  ],
  "next": null
}
```

```
curl -X POST "https://api.lynkomni.com/v1/hr/staff" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"kind":"part_time","start_day":"2027-02-01","name":"Sample person","role":"cashier"}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/hr/staff?after= |
| only | GET /v1/hr/staff?only= |

## hr:staff.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| kind | text | No |
| role | text | No |
| start_date | day | No |
| branch | text | Yes |
| department | text | Yes |
| left | yesno | No |

## hr:staff.write

| Field | Type | Optional |
|---|---|---|
| kind | text | No |
| start_day | day | No |
| name | text | No |
| role | text | Yes |
| branch | text | Yes |
| department | text | Yes |

## hr:leave.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| staff | text | No |
| kind | text | No |
| half_days | whole | No |
| first_day | day | No |
| last_day | day | No |
| state | text | No |

## hr:leave.write

| Field | Type | Optional |
|---|---|---|
| staff | text | No |
| kind | text | No |
| half_days | whole | No |
| first_day | day | No |
| last_day | day | No |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
