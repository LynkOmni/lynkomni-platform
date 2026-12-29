# LynkBet

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| bet:shops.read | Reads only |
| bet:bets.read | Reads only |
| bet:tickets.read | Reads only |
| bet:payouts.read | Reads only |
| bet:referrals.read | Reads only |
| bet:settlements.read | Reads only |
| bet:webhooks | Reads only |
| bet:tracking.read | Reads only |
| bet:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/bet/shops | bet:shops.read |
| GET /v1/bet/shops/{record} | bet:shops.read |
| GET /v1/bet/bets | bet:bets.read |
| GET /v1/bet/bets/{record} | bet:bets.read |
| GET /v1/bet/tickets | bet:tickets.read |
| GET /v1/bet/tickets/{record} | bet:tickets.read |
| GET /v1/bet/payouts | bet:payouts.read |
| GET /v1/bet/payouts/{record} | bet:payouts.read |
| GET /v1/bet/referrals | bet:referrals.read |
| GET /v1/bet/referrals/{record} | bet:referrals.read |
| GET /v1/bet/settlements | bet:settlements.read |
| GET /v1/bet/settlements/{record} | bet:settlements.read |

```
curl "https://api.lynkomni.com/v1/bet/shops" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Make a list shorter

| Field | Request |
|---|---|
| state | GET /v1/bet/bets?state= |
| after | GET /v1/bet/shops?after= |
| only | GET /v1/bet/shops?only= |

## bet:shops.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| state | text | No |
| most_minor | money | No |
| currency | text | No |

## bet:bets.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| operator | text | No |
| kind | text | No |
| selections | whole | No |
| stake_minor | money | No |
| currency | text | No |
| state | text | No |
| reason | text | Yes |
| ticket_end | text | Yes |
| possible_win_minor | money | Yes |
| paid_minor | money | Yes |
| offline | yesno | No |
| made_at | time | No |

## bet:tickets.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| ticket_end | text | No |
| answer | text | No |
| day | day | No |

## bet:payouts.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| ticket_end | text | No |
| paid_minor | money | No |
| currency | text | No |
| paid_from | text | No |
| day | day | No |

## bet:referrals.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| operator | text | No |
| ticket_end | text | No |
| way | text | No |
| state | text | No |
| payable_minor | money | No |
| currency | text | No |

## bet:settlements.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| operator | text | No |
| last_day | day | No |
| stakes_minor | money | No |
| payouts_minor | money | No |
| commission_minor | money | No |
| net_minor | money | No |
| currency | text | No |
| agrees | yesno | No |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
