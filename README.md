# ThreatLens

AI-Powered Threat Intelligence Platform. Final year project, Beaconhouse National University, 2026–27.

This is the **vertical slice** from Month 1 of the build plan: one indicator goes in, three threat intelligence APIs are asked at the same time, and one JSON verdict comes back. Every later module plugs into this pipeline.

```
POST /api/v1/lookup {"ioc": "185.220.101[.]1"}
  → detect type and refang          (app/ioc.py)
  → VirusTotal + AbuseIPDB + OTX     (app/providers/, called concurrently)
  → Redis cache for repeat lookups   (app/enrich.py, NFR-12)
  → verdict and score                (app/scoring.py)
  → stored in Postgres               (app/db.py)
```

## Run it

You need Docker. API keys are optional: a provider without a key is skipped and the lookup still works with the rest.

```bash
cp .env.example .env          # then paste your keys into .env
docker compose up --build
```

Look up an indicator:

```bash
curl -s -X POST http://localhost:8000/api/v1/lookup \
  -H 'Content-Type: application/json' -d '{"ioc": "185.220.101.1"}'
```

Interactive API docs: http://localhost:8000/docs

### API keys (all free)

| Provider | Covers | Free limit | Get a key |
|---|---|---|---|
| VirusTotal | IPs, domains, URLs, hashes | 4 requests/min, 500/day | virustotal.com → sign up → profile → API key |
| AbuseIPDB | IPs only | 1,000 checks/day | abuseipdb.com → sign up → Account → API |
| AlienVault OTX | IPs, domains, URLs, hashes | free with an account | otx.alienvault.com → sign up → Settings → API key |

Keys live in `.env`, which git ignores. Never commit them.

## What a response looks like

```json
{
  "id": 1,
  "ioc": "185.220.101.1",
  "ioc_type": "ipv4",
  "verdict": "malicious",
  "score": 100,
  "reasons": [
    "virustotal: 12 of 94 engines flag it as malicious, 2 as suspicious",
    "abuseipdb: abuse confidence 100% from 4210 reports in the last 90 days",
    "otx: appears in 3 OTX pulses"
  ],
  "providers": [
    {"provider": "virustotal", "status": "ok", "score": 100, "label": "malicious", "cached": false, "reason": "...", "data": {"country": "DE", "...": "..."}},
    {"provider": "abuseipdb", "status": "ok", "score": 100, "label": "malicious", "...": "..."},
    {"provider": "otx", "status": "ok", "score": 30, "label": "suspicious", "...": "..."}
  ],
  "created_at": "2026-11-29T08:52:34Z"
}
```

`GET /api/v1/lookups/{id}` returns a stored lookup.

Each provider's `status` is one of: `ok`, `not_found` (it has no record), `skipped` (no API key), `unsupported` (for example AbuseIPDB with a domain), or `error` (the call failed; the other providers still answer).

## How the verdict is decided

These are placeholder rules until Module 4's severity scorer replaces them. They are deliberately simple so they can be explained.

Each provider turns its answer into a 0–100 score, where higher is worse:

| Provider | Score |
|---|---|
| VirusTotal | 20 per malicious engine + 10 per suspicious engine, capped at 100 |
| AbuseIPDB | its abuse confidence score |
| OTX | 10 per pulse, capped at 50; 0 if OTX lists it as known good |

OTX is capped at 50 because being in a pulse only means someone shared the indicator, not that it is bad.

The overall score is the highest provider score. Labels use one set of thresholds: **60+ malicious**, **10–59 suspicious**, **0–9 clean**, and **unknown** when no provider had data.

## Develop

```bash
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/pytest -q
```

The tests mock all three APIs, so they need no keys and no network. CI (`.github/workflows/ci.yml`) runs them on every push and also starts the full Compose stack.

## Layout

```
docker-compose.yml        api + Postgres 16 + Redis 7
backend/app/main.py       FastAPI app and routes
backend/app/ioc.py        type detection and refanging (IPv4/6, domain, URL, MD5/SHA1/SHA256)
backend/app/providers/    one file per API
backend/app/enrich.py     concurrent calls and Redis cache
backend/app/scoring.py    verdict rules
backend/app/db.py         lookups table
backend/tests/            pytest suite
```

## Next, from the build plan

- M1: CSV upload, free-text extraction (iocextract) and STIX 2.1 import
- M2: the other four enrichment APIs (Shodan, WHOIS, URLScan.io, ipinfo.io), backoff and key rotation
- Benchmark NFR-01: 10 indicators enriched in under 20 seconds
- Auth and the 6 RBAC roles
- Dashboard v0: a React lookup page on top of this API
