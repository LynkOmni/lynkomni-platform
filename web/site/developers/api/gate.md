# LynkGate

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| gate:lanes.read | Reads only |
| gate:passages.read | Reads only |
| gate:passes.write | Makes changes |
| gate:passes.read | Reads only |
| gate:tracking.read | Reads only |
| gate:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/gate/lanes | gate:lanes.read |
| GET /v1/gate/lanes/{record} | gate:lanes.read |
| GET /v1/gate/passages | gate:passages.read |
| GET /v1/gate/passages/{record} | gate:passages.read |
| POST /v1/gate/passes | gate:passes.write |
| PATCH /v1/gate/passes/{record} | gate:passes.write |
| GET /v1/gate/passes | gate:passes.read |
| GET /v1/gate/passes/{record} | gate:passes.read |

```
curl "https://api.lynkomni.com/v1/gate/lanes" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## gate:lanes.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| site | text | No |
| name | text | No |
| way | text | No |
| turns | yesno | No |
| on_foot | yesno | No |
| shut | yesno | No |
| urgent | yesno | No |

## gate:passages.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| lane | text | No |
| site | text | No |
| way | text | No |
| at | time | No |
| how | text | No |
| kind | text | No |
| flags | list | No |
| price_minor | money | No |
| paid_minor | money | No |
| currency | text | No |

## gate:passes.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| kind | text | No |
| site | text | No |
| starts | time | No |
| until | time | No |
| entries | whole | Yes |
| used | whole | No |
| cancelled | yesno | No |

## What your server can hear about

| Notice | Record |
|---|---|
| GatePassageRecorded | passage_id |
| TollCharged | passage_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
