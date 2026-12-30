# ThreatLens

AI-Powered Threat Intelligence Platform. Final year project, Beaconhouse National University, 2026–27.

This is the **vertical slice** from Month 1 of the build plan: one indicator goes in, seven threat intelligence services are asked at the same time, and one JSON verdict comes back. Every later module plugs into this pipeline. Many indicators at once can come from a CSV file, a text or a STIX 2.1 file (see [Bulk import](#bulk-import)). Threat reports are also collected from open sources on a schedule (see [OSINT collection](#osint-collection)).

```
POST /api/v1/lookup {"ioc": "185.220.101[.]1"}
  → detect type and refang          (app/ioc.py)
  → seven services                   (app/providers/, called concurrently)
  → Redis cache for repeat lookups   (app/enrich.py, NFR-12)
  → reports in our own OSINT feed    (app/osint/reports.py, never cached)
  → verdict and score                (app/scoring.py, app/known_safe.py)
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

The OSINT sources need one more free key, `ABUSECH_AUTH_KEY` (see [OSINT collection](#osint-collection)).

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
  src/features/         one folder per feature: lookup, import, osint, history, overview, providers, health, graph, mitre
  src/lib/              api/ (typed client, Zod schemas, generated types), domain.ts, format.ts, ioc-hint.ts
  test/                 MSW mock API, fixtures, test setup
  e2e/                  Playwright smoke test
  nginx.conf            static files, /api proxy, caching, security headers
```

**Theme.** All colours live in `src/styles/theme.css`. They match the Deliverable 4 prototype: navy surfaces (`#0B1622`, `#0D1B2A`, `#132235`), a teal accent (`#00D9A3`), blue for indicator types, and verdict colours used only for verdict badges, gauges, score bars and status dots. Tailwind's default palette is switched off, so nothing outside these can be used by accident. Labels, icons and copy for verdicts, statuses and providers live in `src/lib/domain.ts`.

**Add a page.** Build it in `src/features/<name>/<Name>Page.tsx`, export a loader from that folder's `index.ts` (`export const loadNamePage = () => import('./NamePage')`), then add an entry to `appRoutes` in `src/app/routes.tsx`. The router, sidebar, breadcrumb and Ctrl+K palette all read that list. The roadmap entries (Knowledge Graph, ATT&CK Heatmap, Reports, Asset Alerts, Export) are already there with `enabled: false`; set it to `true` once the page exists.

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
  "explanation": "Flagged by VirusTotal, AbuseIPDB and AlienVault OTX.",
  "reasons": [
    "osint: reported by ThreatFox as: Cobalt Strike, control server (2 reports)",
    "virustotal: 12 of 94 engines flag it as malicious, 2 as suspicious",
    "abuseipdb: abuse confidence 100% from 4210 reports in the last 90 days",
    "otx: appears in 3 OTX pulses"
  ],
  "providers": [
    {"provider": "virustotal", "status": "ok", "score": 100, "label": "malicious", "cached": false, "reason": "...", "data": {"country": "DE", "...": "..."}},
    {"provider": "abuseipdb", "status": "ok", "score": 100, "label": "malicious", "...": "..."},
    {"provider": "otx", "status": "ok", "score": 30, "label": "suspicious", "...": "..."}
  ],
  "osint": [
    {"source": "ThreatFox", "what": "Cobalt Strike, control server", "count": 2, "url": "https://threatfox.abuse.ch/ioc/...", "reported_at": "2026-11-28T09:00:00Z"}
  ],
  "created_at": "2026-11-29T08:52:34Z"
}
```

`GET /api/v1/lookups/{id}` returns a stored lookup, or 404 if there is none with that id.

`osint` lists who reported the indicator in our own [OSINT feed](#osint-collection). It is empty when nobody did.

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

## OSINT collection

Open **OSINT Feed** in the app. The API asks each source for new entries every 30 minutes (`OSINT_INTERVAL_MINUTES`, at least 5) while it is running, and once when it starts if the last time was longer ago. **Collect now** does not wait for the timer, but asks a source at most every 5 minutes. `OSINT_SCHEDULE=false` stops the timer.

Three of the ten sources in Deliverable 4 (Table 15) are built. All three belong to abuse.ch and share **one free key**: sign in at [auth.abuse.ch](https://auth.abuse.ch), create an Auth-Key and put it in `.env` as `ABUSECH_AUTH_KEY`. Without it, nothing is collected and the rest of the app works as before.

| Source | What is collected | How much each time |
|---|---|---|
| ThreatFox | indicators, with the malware family and a confidence | the last day; up to 7 days if the app was off |
| URLhaus | addresses that spread malware | the newest 1,000, at most 3 days old |
| MalwareBazaar | hashes and details of malware files, never the files | the last 60 minutes or the newest 100, whichever is more |

What happens in one run (`app/osint/`):

1. The three sources are asked at the same time, each for at most 60 seconds, so a cycle stays under 2 minutes (NFR-03). One that fails is shown as failing and asked again in the next cycle; the others continue.
2. Control characters and broken letters are removed. An entry without the expected fields is left out and counted as unreadable.
3. An entry whose text or address is already stored is a duplicate and is not stored again (FR-10). The page shows how many there were.
4. New entries go to `osint_items`, their indicators to `indicators` with origin `osint`, and malware names, CVEs and indicators to `entities`. The result of the run goes to `collection_runs`.

The names come from the sources' own fields. Finding names inside free text needs the entity model (Module 4), which is not built yet. URLhaus mixes malware names with file types in its tags, so those stay in the text only. Collected indicators are not looked up in the seven services by themselves, because that would use up the free limits; press **Enrich** on an item.

**Terms** (checked 28 December 2026): abuse.ch is free for non-commercial use. Its [terms of use](https://abuse.ch/terms-of-use/), section 7.3, do not allow its data to be used to train an AI model without written consent from Spamhaus. Get that consent before using these entries as training data.

**Add a source.** Write a class in a new file in `app/osint/` with its number from Table 15, name, address and key, a `_rows()` that downloads the list and an `_entry()` that turns one row into an `Entry`. Then add it to `COLLECTORS` in `app/osint/__init__.py`. The timer, storage, duplicates, health and the page need no change.

| Endpoint | What it does |
|---|---|
| `GET /api/v1/osint/sources` | Each source with its health, last run and next run |
| `POST /api/v1/osint/collect` | Collects now |
| `GET /api/v1/osint/items` | The collected items, newest first. Filters: `source_id`, `entity_type`. Send `next` back as `after` for the next page |

Not built yet: emptying the text of items after 90 days (Deliverable 4, Table 16), and Celery. Deliverable 4 names Celery as the timer; for now a timer inside the API does the same job without two more containers.

## How the verdict is decided

The verdict rule is Table 13 of Deliverable 4 (Section 5.3). An indicator gets the first row that fits:

| Verdict | Rule |
|---|---|
| **Malicious** | the score is 60 or more, and at least 2 services flag it |
| **Suspicious** | the score is 30 or more, or at least 1 service flags it, or it is in our own OSINT feed |
| **Clean** | at least 2 services answered, none flags it, and the score is below 30 |
| **Unknown** | fewer than 2 services answered, and none flags it |

A service **flags** an indicator when it gives a strong warning: 5 or more malicious engines on VirusTotal, 75% or more on AbuseIPDB, any OTX pulse, or a malicious verdict from URLScan.io. The result page says which services flagged it, and only a service that flags it can show Malicious on its own card.

Only services that can flag count as "answered". Shodan, WHOIS and ipinfo.io do not, "no record" does not, and URLScan.io does not for IP addresses. Otherwise a brand new domain would be Clean because WHOIS knows who registered it.

The score is the highest score of any service. It is a placeholder until Module 4's severity scorer replaces it. Each provider turns its answer into a 0–100 score, where higher is worse:

| Provider | Score |
|---|---|
| VirusTotal | 20 per malicious engine + 10 per suspicious engine, capped at 100 |
| AbuseIPDB | its abuse confidence score |
| OTX | 10 per pulse, capped at 50; 0 if OTX lists it as known good. Tor exit nodes do not count as known good and are scored on their pulses |
| URLScan.io | for domains and URLs, the worst urlscan.io verdict in the 3 newest scans; no score if none is malicious |
| Shodan, WHOIS, ipinfo.io | never a score: they are background information (Deliverable 4, Section 5.3) |

OTX is capped at 50 because being in a pulse only means someone shared the indicator, not that it is bad.

URLScan.io lists the pages seen on an IP address but does not score it, because one address can host thousands of unrelated sites.

**Our own OSINT feed counts too.** Every lookup and every import also checks the reports we collected ourselves. If the indicator is there, it scores 30, so it is at least **suspicious** and never clean, even when all seven services say it is clean. It is not a flag, so it never helps to make an indicator malicious, however many reports there are, because reports can be wrong or out of date. The result shows who reported it and as what.

- The feed is read from the database each time and never cached, so a new report counts on the next lookup. Results saved earlier do not change; run the lookup again.
- Only the exact indicator counts. ThreatFox's `1.2.3.4:443` counts for `1.2.3.4`. The host of a reported URL does not count, because it can be a shared site.
- MalwareBazaar files are found by their SHA-256 hash only, not by SHA-1 or MD5.
- An old report counts as much as a new one. The result shows its date.

### Known safe addresses

Anyone can put an address in an OTX pulse, and people do it with ChatGPT and Google DNS too. `backend/app/known_safe.py` lists popular sites and public DNS servers. For these, a score below 60 does not count, and neither does OTX. A strong warning still counts, and so does a report in our own OSINT feed, so a listed address can still be suspicious or malicious.

- Only the listed domain (with or without `www.`) and its home page are covered. `sites.google.com` and `https://github.com/someone/file.exe` are not, because attackers use them.
- The list is written by hand. The Cisco Umbrella Top 1M is not used here: it states no licence, so we do not republish it, and being popular does not make a site safe.
- This step is our own addition. Deliverable 4 does not describe it.

## Database

The tables come from Deliverable 4, Section 5.3. They are written in `backend/app/models.py`, one class per entity, and each table name is the plural of its entity: `INDICATOR` is `indicators`.

| Group | Tables |
|---|---|
| Lookups (built in Month 1) | `lookups` |
| Threat intelligence | `submission_batches`, `batch_indicators`, `indicators`, `enrichment_results`, `assessments`, `osint_sources`, `collection_runs`, `osint_items`, `entities`, `item_entities`, `attack_techniques`, `technique_mappings`, `indicator_links`, `clusters`, `cluster_members` |
| Generated outputs | `reports`, `report_evidence`, `hunting_leads`, `detection_rules`, `rule_validations` |
| Monitoring and cases | `watched_assets`, `asset_alerts`, `cases`, `case_items`, `case_events` |

**Eleven tables are filled today.** Single lookups and imports fill six: `lookups` (the full answer the app shows), `submission_batches`, `batch_indicators`, `indicators`, `enrichment_results` and `assessments`. OSINT collection fills `osint_sources`, `collection_runs`, `osint_items`, `entities` and `item_entities`, and adds to `indicators`. The others are empty until the features that use them are built. Lookups made before this change are only in `lookups`. Until Module 4 is built, every assessment has the category `unclassified` and `model_version` is `placeholder-rules-2` (`placeholder-rules-1` for lookups made before the OSINT feed counted).

**Users and roles are not here yet**, because the roles are not confirmed. Columns that will point to a user, such as `cases.owner_id`, already exist but stay empty.

**The database refuses bad data by itself**: values outside a fixed list, a confidence above 1, the same indicator twice, a case closed without its status being `closed`, and so on. Three rules need more than one table, so the code that saves the row must check them: a detection rule needs a malicious verdict, and `report_evidence.evidence_id` and `case_items.item_ref` must point to a row that exists.

**Differences from Table 12:**

| Where | Change | Why |
|---|---|---|
| `batch_indicators` | new table: which indicators each submission contains | an indicator is stored once but can be in many submissions |
| `collection_runs` | new table: the result of each run of each source | the number of duplicates in each cycle had no place (US-22) |
| `osint_items.url` | must be unique | an item with the same address is a duplicate (US-22) |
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
docker compose run --rm --user root -v ./backend:/app api alembic revision --autogenerate --rev-id 0005 -m "what changed"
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

The tests mock all seven services and the OSINT sources, so they need no keys and no network. The database tests are skipped unless `TEST_DATABASE_URL` points to a PostgreSQL server; they make their own temporary database there and delete it afterwards:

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
backend/app/known_safe.py popular sites and DNS servers where weak warnings do not count
backend/app/extract.py    finds the indicators in CSV, text and STIX input
backend/app/batches.py    looks up an import in the background
backend/app/osint/        OSINT collectors: one file per source, the timer and the feed's endpoints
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
