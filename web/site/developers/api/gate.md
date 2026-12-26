# LynkGate

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| gate:sites.read | Reads only |
| gate:lanes.read | Reads only |
| gate:passages.read | Reads only |
| gate:passes.write | Makes changes |
| gate:passes.read | Reads only |
| gate:tracking.read | Reads only |
| gate:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/gate/sites | gate:sites.read |
| GET /v1/gate/sites/{record} | gate:sites.read |
| GET /v1/gate/lanes | gate:lanes.read |
| GET /v1/gate/lanes/{record} | gate:lanes.read |
| GET /v1/gate/passages | gate:passages.read |
| GET /v1/gate/passages/{record} | gate:passages.read |
| POST /v1/gate/passes | gate:passes.write |
| PATCH /v1/gate/passes/{record} | gate:passes.write |
| GET /v1/gate/passes | gate:passes.read |
| GET /v1/gate/passes/{record} | gate:passes.read |

```
curl "https://api.lynkomni.com/v1/gate/sites" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Answer

```json
{
  "records": [
    {
      "id": "sample-14",
      "heard_at": null,
      "quiet": false
    }
  ],
  "next": null
}
```

```
curl -X POST "https://api.lynkomni.com/v1/gate/passes" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"site":"sample-14","kind":"visitor","days":1}'
```

## gate:sites.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| heard_at | time | Yes |
| quiet | yesno | No |

## gate:lanes.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| state | text | No |
| direction | text | Yes |
| closed_until | time | Yes |
| passages | whole | No |
| last_at | time | Yes |

## gate:passages.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| lane | text | No |
| direction | text | No |
| opened_by | text | No |
| flags | list | No |
| at | time | No |
| charged_minor | money | Yes |
| currency | text | Yes |

## gate:passes.write

| Field | Type | Optional |
|---|---|---|
| site | text | No |
| kind | text | No |
| days | whole | No |

## gate:passes.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| site | text | Yes |
| kind | text | Yes |
| state | text | No |
| ends_at | time | Yes |
| made_at | time | No |

## What your server can hear about

| Notice | Record |
|---|---|
| GatePassageRecorded | passage_id |
| TollCharged | passage_id |
| PassIssued | pass_id |
| LaneClosed | lane_id |
| LaneOpened | lane_id |
| LaneDirectionChanged | lane_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
