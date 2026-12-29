# LynkBooking

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| bookings:availability.read | Reads only |
| bookings:bookings.write | Makes changes |
| bookings:layouts.read | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/bookings/availability | bookings:availability.read |
| GET /v1/bookings/availability/{record} | bookings:availability.read |
| POST /v1/bookings/bookings | bookings:bookings.write |
| PATCH /v1/bookings/bookings/{record} | bookings:bookings.write |
| GET /v1/bookings/layouts | bookings:layouts.read |
| GET /v1/bookings/layouts/{record} | bookings:layouts.read |

```
curl "https://api.lynkomni.com/v1/bookings/availability" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Answer

```json
{
  "records": [
    {
      "id": "sample-16",
      "name": "Sample haircut",
      "kind": "appointment",
      "way": "time",
      "minutes": 60,
      "price_minor": 5000,
      "currency": "USD",
      "place": "Sample shop",
      "times": null
    }
  ],
  "next": null
}
```

```
curl -X POST "https://api.lynkomni.com/v1/bookings/bookings" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"service":"sample-16","start":1800252000,"guests":1,"customer":"Practice person"}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/bookings/availability?after= |
| only | GET /v1/bookings/availability?only= |

## bookings:availability.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| name | text | No |
| kind | text | No |
| way | text | No |
| minutes | whole | Yes |
| price_minor | money | No |
| currency | text | No |
| place | text | No |
| times | list | Yes |

## bookings:bookings.write

| Field | Type | Optional |
|---|---|---|
| service | text | No |
| start | whole | No |
| guests | whole | No |
| customer | text | No |

## bookings:layouts.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| service | text | No |
| name | text | No |
| set_by | text | Yes |
| version | whole | No |
| places | whole | No |
| layout | object | No |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
