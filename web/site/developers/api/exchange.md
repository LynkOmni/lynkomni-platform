# LynkExchange

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| exchange:rates.read | Reads only |
| exchange:quotes.write | Makes changes |
| exchange:requests.read | Reads only |
| exchange:requests.write | Makes changes |
| exchange:transfers.read | Reads only |
| exchange:transfers.write | Makes changes |
| exchange:recipients.read | Reads only |
| exchange:webhooks | Reads only |
| exchange:tracking.read | Reads only |
| exchange:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/exchange/rates | exchange:rates.read |
| GET /v1/exchange/rates/{record} | exchange:rates.read |
| POST /v1/exchange/quotes | exchange:quotes.write |
| GET /v1/exchange/requests | exchange:requests.read |
| GET /v1/exchange/requests/{record} | exchange:requests.read |
| POST /v1/exchange/requests | exchange:requests.write |
| PATCH /v1/exchange/requests/{record} | exchange:requests.write |
| GET /v1/exchange/transfers | exchange:transfers.read |
| GET /v1/exchange/transfers/{record} | exchange:transfers.read |
| POST /v1/exchange/transfers | exchange:transfers.write |
| PATCH /v1/exchange/transfers/{record} | exchange:transfers.write |
| GET /v1/exchange/recipients | exchange:recipients.read |
| GET /v1/exchange/recipients/{record} | exchange:recipients.read |

```
curl "https://api.lynkomni.com/v1/exchange/rates" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Answer

```json
{
  "records": [
    {
      "id": "sample-15",
      "from_currency": "USD",
      "to_currency": "EUR",
      "rate_top": 92,
      "rate_bottom": 100,
      "at": 1800000000
    }
  ],
  "next": null
}
```

```
curl -X POST "https://api.lynkomni.com/v1/exchange/quotes" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"from_currency":"USD","to_currency":"EUR","amount_minor":10000}'
```

## Make a list shorter

| Field | Request |
|---|---|
| state | GET /v1/exchange/requests?state= |
| after | GET /v1/exchange/rates?after= |
| only | GET /v1/exchange/rates?only= |

## exchange:rates.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| from_currency | text | No |
| to_currency | text | No |
| rate_top | whole | No |
| rate_bottom | whole | No |
| at | time | No |

## exchange:quotes.write

| Field | Type | Optional |
|---|---|---|
| from_currency | text | No |
| to_currency | text | No |
| amount_minor | money | No |

## exchange:requests.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| state | text | No |
| amount_minor | money | No |
| currency | text | No |
| until | time | No |

## exchange:requests.write

| Field | Type | Optional |
|---|---|---|
| amount_minor | money | No |
| currency | text | No |
| days | whole | No |

## exchange:transfers.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| kind | text | No |
| state | text | No |
| amount_minor | money | No |
| currency | text | No |
| to_amount_minor | money | No |
| to_currency | text | No |
| part_minor | money | No |
| practice | yesno | No |

## exchange:recipients.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |

## What your server can hear about

| Notice | Record |
|---|---|
| ExchangeAskStepped | ask_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
