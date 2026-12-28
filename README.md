# ThreatLens

AI-Powered Threat Intelligence Platform. Final year project, Beaconhouse National University, 2026–27.

This is the **vertical slice** from Month 1 of the build plan: one indicator goes in, seven threat intelligence services are asked at the same time, and one JSON verdict comes back. Every later module plugs into this pipeline. Many indicators at once can come from a CSV file, a text or a STIX 2.1 file (see [Bulk import](#bulk-import)).

```
POST /api/v1/lookup {"ioc": "185.220.101[.]1"}
  → detect type and refang          (app/ioc.py)
  → seven services                   (app/providers/, called concurrently)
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

Open the app at **http://localhost:3000**. Compose starts four containers: `web` (the frontend), `api`, `db` and `redis`.

Or call the API directly:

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
| URLScan.io | domains, URLs, IPs | limits per minute, hour and day; see yours at urlscan.io/user/quotas | urlscan.io → sign up → Settings & API |
| ipinfo.io | IPs only | IPinfo Lite: unlimited | ipinfo.io → sign up → Token |
| Shodan | IPs only | InternetDB: free for non-commercial use, updated weekly | no key needed |
| WHOIS | domains, IPs | rdap.org: 10 requests in 10 seconds | no key needed |

Keys live in `.env`, which git ignores. Never commit them. The names are in `.env.example`.

Limits and terms were last checked on 28 December 2026.

- **Shodan:** host lookups in the main API need a paid Membership, so we use the free InternetDB service. It gives open ports and possible CVEs, guessed from software versions. It must not be used in a product that is sold.
- **WHOIS:** we use RDAP, which replaced WHOIS and answers in JSON. rdap.org sends each request on to the right registry. Some country registries have no RDAP service; their domains show as "Not applicable". For `mail.example.co.uk` the registry is asked about `example.co.uk`.
- **URLScan.io:** we only search scans that already exist, and never submit a new one, because a public scan would show everyone what we are investigating. A free account can only search the last 30 days.
- **ipinfo.io:** the free data has a CC BY-SA 4.0 licence, so the app shows a credit to IPinfo. Keep it.

## Frontend

A React app in `frontend/`: the IOC Analyzer, a shareable page per lookup, an Overview, local History and a Providers page. In Docker, nginx serves it on port 3000 and forwards `/api` and `/health` to the `api` container, so the browser only talks to one origin and the backend needs no CORS setup. API keys stay in the backend `.env`; the frontend never sees them.

Run it for development, with hot reload:

```bash
docker compose up -d api      # backend on :8000
cd frontend
npm install
npm run dev                   # http://localhost:5173, forwards /api to :8000
```

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Typecheck and build to `dist/` |
| `npm run lint`, `npm run format` | ESLint and Prettier |
| `npm test` | Unit and component tests (Vitest, Testing Library, MSW) |
| `npm run e2e` | Playwright smoke test against the built app (run `npm run build` first) |
| `npm run gen:api` | Regenerate API types from the running backend's `/openapi.json` |

Stack: Vite, React 19, TypeScript (strict), Tailwind CSS v4, Radix primitives, Motion, React Router, TanStack Query, Zustand, React Hook Form, Zod, Recharts, cmdk, sonner.

```
frontend/
  src/app/              router, providers, route registry (routes.tsx), app shell
  src/styles/theme.css  design tokens: colours, surfaces, animations
  src/components/       ui/ (buttons, dialogs…), glass/ (GlassCard, ScoreGauge, VerdictBadge…), layout/
  src/features/         one folder per feature: lookup, history, overview, providers, health, graph, mitre
  src/lib/              api/ (typed client, Zod schemas, generated types), domain.ts, format.ts, ioc-hint.ts
  test/                 MSW mock API, fixtures, test setup
  e2e/                  Playwright smoke test
  nginx.conf            static files, /api proxy, caching, security headers
```

**Theme.** All colours live in `src/styles/theme.css`. They match the Deliverable 4 prototype: navy surfaces (`#0B1622`, `#0D1B2A`, `#132235`), a teal accent (`#00D9A3`), blue for indicator types, and verdict colours used only for verdict badges, gauges, score bars and status dots. Tailwind's default palette is switched off, so nothing outside these can be used by accident. Labels, icons and copy for verdicts, statuses and providers live in `src/lib/domain.ts`.

**Add a page.** Build it in `src/features/<name>/<Name>Page.tsx`, export a loader from that folder's `index.ts` (`export const loadNamePage = () => import('./NamePage')`), then add an entry to `appRoutes` in `src/app/routes.tsx`. The router, sidebar, breadcrumb and Ctrl+K palette all read that list. The roadmap entries (OSINT Feed, Knowledge Graph, ATT&CK Heatmap, Reports, Asset Alerts, Export) are already there with `enabled: false`; set it to `true` once the page exists.

**Add an endpoint.** Put the call in `src/features/<name>/api.ts` using `apiRequest()` with a Zod schema, then run `npm run gen:api` so the generated types match the backend.

History is kept in the browser (up to 200 lookups) because the backend has no list endpoint for lookups yet; the app labels it "Local history". Lookups made by a bulk import are listed on that import's page instead.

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

`GET /api/v1/lookups/{id}` returns a stored lookup, or 404 if there is none with that id.

Private and reserved addresses are refused with a 422 and never sent to a provider. The same goes for internal names (`db.corp.local`) and for a URL whose host is a private address or an internal name (`http://10.0.0.5/`, `http://localhost/`). Only a URL's host is checked, not the rest of it.

An indicator can be at most 2,048 bytes, because the database cannot index a much longer one. Letters outside English take 2 to 4 bytes each, so a long URL in Urdu, Arabic or Chinese reaches the limit sooner. A longer one is refused with a 422.

Each provider's `status` is one of: `ok`, `not_found` (it has no record), `skipped` (no API key; Shodan and WHOIS need none), `unsupported` (for example AbuseIPDB with a domain), `rate_limited` (its free limit is used up for now), or `error` (the call failed; the other providers still answer).

Email addresses are accepted and saved, but none of the seven services covers them, so their verdict is `unknown`.

### Time limits

All providers are asked at once. Each call has a 10-second timeout, and URLScan.io and WHOIS, which need several calls, stop after 20 seconds in total. OTX is often slower, so it gets 15 seconds per try and one retry if it times out, with a hard stop at 25 seconds for both tries together. That keeps a slow OTX inside the 30 seconds the dashboard waits. The API sends one combined answer, so when OTX is slow the whole lookup waits for it. Change the limits with `HTTP_TIMEOUT_SECONDS`, `OTX_TIMEOUT_SECONDS` and `OTX_TOTAL_SECONDS` in `.env`.

## Bulk import

Open **Bulk Import** in the app, choose a CSV file, a text or a STIX 2.1 file, check the preview, then press **Enrich**. Nothing is saved or sent anywhere before that. One import can have up to 1,000 rows and 2 MB.

| Input | What is read |
|---|---|
| CSV | The column named `ioc`, `indicator`, `value`, `observable` or similar. If there is none, the column with the most indicators. Comma, semicolon, tab and `\|` separators work. |
| Text | Every IP, domain, URL, hash and email address, also defanged ones. Repeats are listed once. A plain name counts as a domain only if its ending is real, so `invoice.pdf` does not. |
| STIX 2.1 | The `indicator` objects in a bundle: values compared with `=` or `IN` in their pattern. |

Every value goes through the same checks as a single lookup, so private addresses and internal names are rejected with a reason. A file that is not valid CSV or not a valid STIX 2.1 bundle is refused whole.

The lookups run in the background, 3 indicators at a time (`IMPORT_CONCURRENCY`). When a service runs out of free requests, the other services still answer, and the import asks that one again every 61 seconds (`IMPORT_RETRY_SECONDS`). With VirusTotal's 4 requests a minute, 10 indicators take about 2 minutes to finish and 100 take about 25. After 3 waits with no new answer, the import stops. It also stops if the API restarts. **Continue** then looks up only what is missing.

| Endpoint | What it does |
|---|---|
| `POST /api/v1/import/preview` | Lists valid and rejected rows. Saves nothing. Body: `{"method": "csv", "content": "..."}`; the method is `csv`, `text` or `stix` |
| `POST /api/v1/import` | Same body. Saves the valid rows, starts the lookups and returns a `batch_id` |
| `GET /api/v1/batches/{batch_id}` | Progress and results so far |
| `GET /api/v1/batches` | The 10 newest imports |
| `POST /api/v1/batches/{batch_id}/enrich` | Continues an import that stopped |

## How the verdict is decided

These are placeholder rules until Module 4's severity scorer replaces them. They are deliberately simple so they can be explained.

Each provider turns its answer into a 0–100 score, where higher is worse:

| Provider | Score |
|---|---|
| VirusTotal | 20 per malicious engine + 10 per suspicious engine, capped at 100 |
| AbuseIPDB | its abuse confidence score |
| OTX | 10 per pulse, capped at 50; 0 if OTX lists it as known good. Tor exit nodes do not count as known good and are scored on their pulses |
| URLScan.io | for domains and URLs, the worst urlscan.io verdict in the 3 newest scans; no score if none is malicious |
| Shodan, WHOIS, ipinfo.io | never a score: they are background information (Deliverable 4, Section 5.3) |

OTX is capped at 50 because being in a pulse only means someone shared the indicator, not that it is bad.

URLScan.io lists the pages seen on an IP address but does not score it, because one address can host thousands of unrelated sites.

The overall score is the highest provider score. Labels use one set of thresholds: **60+ malicious**, **10–59 suspicious**, **0–9 clean**, and **unknown** when no provider had data.

## Database

The tables come from Deliverable 4, Section 5.3. They are written in `backend/app/models.py`, one class per entity, and each table name is the plural of its entity: `INDICATOR` is `indicators`.

| Group | Tables |
|---|---|
| Lookups (built in Month 1) | `lookups` |
| Threat intelligence | `submission_batches`, `batch_indicators`, `indicators`, `enrichment_results`, `assessments`, `osint_sources`, `osint_items`, `entities`, `item_entities`, `attack_techniques`, `technique_mappings`, `indicator_links`, `clusters`, `cluster_members` |
| Generated outputs | `reports`, `report_evidence`, `hunting_leads`, `detection_rules`, `rule_validations` |
| Monitoring and cases | `watched_assets`, `asset_alerts`, `cases`, `case_items`, `case_events` |

**Six tables are filled today**, by single lookups and by imports: `lookups` (the full answer the app shows), `submission_batches`, `batch_indicators`, `indicators`, `enrichment_results` and `assessments`. The others are empty until the features that use them are built. Lookups made before this change are only in `lookups`. Until Module 4 is built, every assessment has the category `unclassified` and `model_version` is `placeholder-rules-1`.

**Users and roles are not here yet**, because the roles are not confirmed. Columns that will point to a user, such as `cases.owner_id`, already exist but stay empty.

**The database refuses bad data by itself**: values outside a fixed list, a confidence above 1, the same indicator twice, a case closed without its status being `closed`, and so on. Three rules need more than one table, so the code that saves the row must check them: a detection rule needs a malicious verdict, and `report_evidence.evidence_id` and `case_items.item_ref` must point to a row that exists.

**Differences from Table 12:**

| Where | Change | Why |
|---|---|---|
| `batch_indicators` | new table: which indicators each submission contains | an indicator is stored once but can be in many submissions |
| `indicators.ioc_type` | also `ipv6` and `sha1` | the lookup already accepts them |
| `enrichment_results.status` | also `not_found` | "has no record" is different from an error |
| `enrichment_results.asn` | `BIGINT`, not `INTEGER` | large AS numbers do not fit in `INTEGER` |
| `entities.canonical_name` | 2048 characters, not 200 | an entity can be a URL |
| `created_at` | added to `entities`, `technique_mappings`, `indicator_links`, `reports`, `hunting_leads`, `detection_rules`, `rule_validations`, `watched_assets`, `asset_alerts`, `case_events` | they had no time, and case history and the retention rules need one |

### Changing a table

The tables are created and changed by [Alembic](https://alembic.sqlalchemy.org) migrations: small numbered files in `backend/migrations/versions/`. The `api` container runs any new ones each time it starts, before the API opens. Saved lookups are kept.

After editing `models.py`, make the next migration, read the file it writes, then rebuild:

```bash
docker compose up -d db
docker compose run --rm --user root -v ./backend:/app api alembic revision --autogenerate --rev-id 0004 -m "what changed"
docker compose up --build
```

Alembic does not notice changed check rules or changed lists of allowed values, so write those by hand.

See the tables with `docker compose exec db psql -U threatlens -c '\dt'`, or one table with `-c '\d indicators'`.

## Develop

```bash
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/pytest -q
```

The tests mock all seven services, so they need no keys and no network. The database tests are skipped unless `TEST_DATABASE_URL` points to a PostgreSQL server; they make their own temporary database there and delete it afterwards:

```bash
docker run --rm -d -p 5433:5432 -e POSTGRES_PASSWORD=test postgres:16-alpine
TEST_DATABASE_URL=postgresql+asyncpg://postgres:test@localhost:5433/postgres .venv/bin/pytest -q
```

CI (`.github/workflows/ci.yml`) runs the backend tests, starts the full Compose stack, and runs the frontend's lint, typecheck, tests, build, Playwright smoke test and image build on every push.

## Layout

```
docker-compose.yml        web (nginx) + api + Postgres 16 + Redis 7
frontend/                 React app (see Frontend above)
backend/app/main.py       FastAPI app and routes
backend/app/ioc.py        type detection and refanging (IPv4/6, domain, URL, email, MD5/SHA1/SHA256)
backend/app/providers/    one file per API
backend/app/enrich.py     concurrent calls and Redis cache
backend/app/scoring.py    verdict rules
backend/app/extract.py    finds the indicators in CSV, text and STIX input
backend/app/batches.py    looks up an import in the background
backend/app/store.py      saves submissions, indicators and results
backend/app/tlds.txt      real domain endings, for text input
backend/app/db.py         lookups table
backend/app/models.py     the other tables, from Deliverable 4
backend/migrations/       Alembic migrations that create and change the tables
backend/tests/            pytest suite
```

## Next, from the build plan

- M2: backoff and key rotation
- Benchmark NFR-01: 10 indicators enriched in under 20 seconds
- Auth and the 6 RBAC roles
- A list endpoint for lookups, so History can come from the server instead of the browser
