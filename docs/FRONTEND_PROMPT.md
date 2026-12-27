# ThreatLens Frontend: Master Prompt

Prepared 29 Nov 2026 for the FYP_1 repository. Follow everything below.

---

## 1. Your role and the goal

You are a senior frontend engineer with a cybersecurity-product design eye. You are working in the monorepo FYP_1 (project name: ThreatLens, an AI-powered threat intelligence platform, final year project at Beaconhouse National University, 2026–27).

The repo currently has a working backend vertical slice and no frontend at all. The only UI today is the auto-generated FastAPI Swagger page at `http://localhost:8000/docs`. Your job is to build a complete, professional, modern React frontend in a new `frontend/` folder, integrate it fully with the existing API and Docker Compose setup, and make it look like a commercial SOC / threat-intel product (think the polish of Linear, Vercel and CrowdStrike Falcon, in a dark glassmorphism style).

Do not change backend logic. Details are in section 3.

## 2. What the backend does today (the ground truth)

Read `backend/app/main.py`, `schemas.py`, `ioc.py`, `scoring.py` and `enrich.py` before writing any code, and confirm the contract below. If anything differs from this section, the code wins; tell me about the difference.

Stack: FastAPI + Uvicorn, httpx, SQLAlchemy + asyncpg (Postgres 16), Redis 7 cache (6 h TTL), Python 3.12. Docker Compose services: `api` (port 8000), `db`, `redis`. Keys for VirusTotal, AbuseIPDB and OTX are optional; a provider with no key is skipped.

Endpoints (these are the only ones; do not invent others):

- `GET /health` returns `{"status": "ok"}`.
- `POST /api/v1/lookup` takes `{"ioc": "<string, max 2048 chars>"}` and returns a LookupResponse. Defanged input such as `hxxp://evil[.]com` and `185.220.101[.]1` is accepted. Private IPs and nonsense return 422 with `{"detail": [{"loc": [...], "msg": "...", "type": "..."}]}`.
- `GET /api/v1/lookups/{lookup_id}` (integer id) returns a stored LookupResponse. Handle 404 and 422.

**LookupResponse:** `id` (int), `ioc` (cleaned string), `ioc_type` (`ipv4` | `ipv6` | `domain` | `url` | `md5` | `sha1` | `sha256`), `verdict` (`malicious` | `suspicious` | `clean` | `unknown`), `score` (0–100 or null when no provider had data), `reasons` (string[], one sentence per answering provider, prefixed like `virustotal: ...`), `providers` (ProviderResult[]), `created_at` (ISO UTC).

**ProviderResult:** `provider` (`virustotal` | `abuseipdb` | `otx`, treat as an open string so new providers appear automatically), `status` (`ok` | `not_found` | `skipped` | `unsupported` | `error`), `score` (0–100 or null), `label` (same four values as verdict), `reason` (string, for errors e.g. `ReadTimeout` or `HTTP 429 (rate limited...)`), `cached` (bool), `data` (free-form object: country, ISP, totalReports, isWhitelisted, lastReportedAt, domain and so on; its keys differ per provider, so render it generically).

Verdict rules (display only, never reimplement): 60–100 malicious, 10–59 suspicious, 0–9 clean, null score means unknown. The overall score is the highest provider score.

Realities the UI must handle gracefully:

- A lookup can take up to roughly 10–15 s (provider timeout is 10 s each, run concurrently). The API returns everything at once, so show an honest in-progress state; never fake results.
- One provider can fail (e.g. OTX `ReadTimeout`, VirusTotal HTTP 429 on the free tier at 4 req/min) while the others succeed. Show a partial-result banner, not an error page.
- `cached: true` means Redis served it; show a small badge.
- AbuseIPDB is IP-only, so `unsupported` is normal for domains, URLs and hashes.
- There is no list/search endpoint yet, and no auth yet.

## 3. Hard constraints

1. Do not modify anything under `backend/app/` (`main.py`, `ioc.py`, `enrich.py`, `scoring.py`, `db.py`, `schemas.py`, `providers/`), `backend/tests/`, `requirements*.txt`, or the Dockerfile for the api. No CORS changes, no new endpoints.
2. Avoid CORS entirely by proxying. In development, use the Vite dev-server proxy for `/api` and `/health` to `http://localhost:8000`. In Docker, use an nginx reverse proxy (see section 10). The browser only ever talks to its own origin, so the backend stays untouched.
3. You may add: the `frontend/` folder, a `web` service in `docker-compose.yml`, a frontend job in `.github/workflows/ci.yml`, and frontend notes in `README.md`. Keep existing services, ports (api on 8000 stays exposed so `/docs` keeps working), healthchecks and the `.env` flow intact.
4. Never put API keys in the frontend, in `VITE_*` variables, in localStorage or in the repo. Keys stay in the backend `.env`.
5. Teammates will add features later (graphs, OSINT, reports), so the code must be modular, typed and easy to extend. No throwaway hacks.
6. Ask me before adding any dependency not listed in section 4.

## 4. Tech stack (use these, latest stable versions)

| Area | Choice | Why |
|---|---|---|
| Build / runtime | Vite + React 19 + TypeScript (strict), Node 22 LTS, npm | Fast, simple on Windows, no SSR needed for a dashboard |
| Styling | Tailwind CSS v4 (CSS-first `@theme` tokens, `@tailwindcss/vite`) | Design tokens live in one CSS file, easy theming |
| Components | shadcn/ui (Radix primitives) restyled to the glass theme, `class-variance-authority`, `tailwind-merge`, `clsx` | Accessible, owned code, fully restylable |
| Animation | Motion (the `motion` package, formerly Framer Motion) | Page transitions, layout animations, spring physics, stagger |
| Routing | React Router (data router, lazy routes) | Standard, supports code splitting |
| Server state | TanStack Query | Caching, retries, mutation state for lookups |
| Client state | Zustand with `persist` | Local lookup history, UI prefs |
| Forms / validation | React Hook Form + Zod | Typed forms; Zod also validates API responses at runtime |
| API types | `openapi-typescript` generated from `/openapi.json` plus a thin fetch client | Types stay in sync with FastAPI automatically |
| Charts | Recharts (verdict distribution, score bars, timelines) | Simple, themeable, React-native |
| Graphs (later) | `react-force-graph-2d` or Cytoscape.js behind a wrapper component; visx or D3 for the MITRE heatmap | Needed for the campaign graph, knowledge graph and ATT&CK heatmap |
| Icons / fonts | lucide-react; Inter Variable for UI and JetBrains Mono for IOCs, hashes and JSON, self-hosted with `@fontsource-variable` | Clean, no external CDN calls |
| Toasts / palette | sonner; cmdk for a Ctrl+K command palette | Polished interactions |
| Quality | ESLint, Prettier, Vitest + Testing Library, MSW for API mocks, Playwright smoke test | Safe for a team to extend |

## 5. Design system

> **Superseded:** the app now uses the colours of the Deliverable 4 prototype. The current palette is in `frontend/src/styles/theme.css`; the colours below are the original brief.

The product identity is a dark, three-colour, glassy, gradient cybersecurity look. The three brand colours are fixed. Everything else must be a tint, shade or alpha of them, plus the small semantic set below.

**Brand colours**

- `#CCCCFF` (light periwinkle): primary text, highlights, glows, active states
- `#5C5C99` (mid indigo): borders, secondary UI, icons, gradient middle
- `#292966` (deep indigo): panels, gradient base, brand surfaces

**Derived tokens** (define in `src/styles/theme.css` under `@theme`)

- `--color-ink-950: #0A0A1F` app background (a darkened `#292966`)
- `--color-ink-900: #10102E` raised background
- `--color-brand-900: #292966`, `--color-brand-700: #3D3D80`, `--color-brand-500: #5C5C99`, `--color-brand-300: #A3A3D6`, `--color-brand-200: #CCCCFF`
- Text: primary `#CCCCFF` (headings may use a white-to-`#CCCCFF` gradient), secondary `#A3A3D6`, muted `#7C7CB0`
- Glass surface: `rgba(204,204,255,0.06)`; glass border: `rgba(204,204,255,0.14)`; hover border: `rgba(204,204,255,0.28)`
- Gradients: brand `linear-gradient(135deg, #5C5C99, #292966)`; glow `radial-gradient(circle at 30% 0%, rgba(204,204,255,0.18), transparent 60%)`; accent text `linear-gradient(90deg, #FFFFFF, #CCCCFF 60%, #5C5C99)`
- Verdict semantics (only for verdict badges, gauges and score bars): malicious `#FF5C7A`, suspicious `#FFB454`, clean `#4ADE9F`, unknown uses brand-300. Each gets a soft matching glow. Do not use these colours for general decoration. Never rely on colour alone: always pair with an icon and a text label.

**Glass recipe** (`.glass` utility plus a `<GlassCard>` component): translucent surface, 1 px translucent border, `backdrop-filter: blur(16px) saturate(140%)`, a 1 px inner top highlight, and a soft deep shadow such as `0 8px 32px rgba(10,10,31,0.55)`. Add a `@supports not (backdrop-filter: blur(1px))` fallback with a more opaque surface. Limit stacked blur layers to keep scrolling smooth.

**Background:** layered, fixed, non-distracting: ink-950 base, a very faint grid or dot pattern, two slow-drifting blurred gradient blobs in `#5C5C99` and `#292966`, and a subtle noise texture. Pure CSS or light canvas, paused when the tab is hidden.

**Motion language** (with Motion):

- Page transitions: fade plus 8 px rise, 250 ms, with `AnimatePresence` between routes.
- Lists and cards: staggered entrance (40–60 ms steps). Hover: slight lift, border brightens, soft glow. Buttons: spring press feedback.
- Numbers (score, counters): animated count-up. Score gauge: animated arc sweep.
- Loading: a scanning-line / radar pulse on the lookup panel and skeleton shimmers; never a bare spinner.
- Shared-element transitions between a history row and its detail page where practical.
- Respect `prefers-reduced-motion`: disable parallax, drifting blobs and large movement, keep simple fades.

**Accessibility and polish:** WCAG AA contrast (note that `#5C5C99` is too low-contrast for body text on dark backgrounds; use it for borders, icons and fills, and use `#CCCCFF` / `#A3A3D6` for text). Visible focus rings in `#CCCCFF`, full keyboard navigation, ARIA labels on gauges and badges, responsive from 360 px to 1920 px, custom scrollbars, selection colour in brand tones. Dark theme only for now, but build every colour through CSS variables so a light theme could be added later.

## 6. Information architecture and pages

**App shell:** collapsible glass sidebar (logo, nav groups, API status), top bar (breadcrumb, Ctrl+K command palette, live health indicator that polls `GET /health` every 15 s and shows Online / Offline with a pulsing dot), main content area with animated route transitions.

**Routes** (central registry in `src/app/routes.tsx` with an `enabled` flag and `module` tag, so future features appear by flipping a flag):

1. `/` **Overview dashboard:** hero with product tagline, quick lookup box, stat tiles (lookups this session, malicious / suspicious / clean counts, average response time), a Recharts verdict-distribution donut and a recent-lookups list. All data comes from the local history store; label it "Local history" honestly, since the backend has no list endpoint yet.
2. `/lookup` **IOC Analyzer** (the main screen): see section 7.
3. `/lookups/:id` **Lookup detail:** loads `GET /api/v1/lookups/{id}` and renders the same result view as the analyzer. Shareable URL; handles 404.
4. `/history` **History:** searchable, filterable (verdict, type) table of locally stored lookups with sort, row click to detail, "clear history" with confirm.
5. `/providers` **Provider status:** a card per provider (VirusTotal, AbuseIPDB, OTX) showing what it covers, free-tier limit, and last observed status from recent lookups (ok / skipped / error counts). Include a short "how to add API keys" guide that points to the backend `.env`. The frontend never handles keys.
6. **Coming soon** (visible but disabled, each with a module badge and tooltip): Bulk Import (M1: CSV, text paste, STIX), OSINT Feed (M3), Knowledge Graph (M5), MITRE ATT&CK Heatmap (M6), Reports (M7), Asset Alerts (M8), Export (M9). These come from the project proposal and show the roadmap in demos.
7. `*` styled 404 page.

## 7. The IOC Analyzer in detail

**Input:** a large glass command-style field in monospace, with a client-side type-detection chip that previews the guessed type (IPv4, IPv6, domain, URL, MD5, SHA1, SHA256) as the user types. This is only a hint; the backend result is the source of truth. Show a defanging hint (`hxxp://`, `[.]` are accepted). Example chips (e.g. `185.220.101.1`, `example.com`, the EICAR hash `44d88612fea8a8f36de82e1278abb02f`) fill the input. Enter submits, Shift+Enter is not needed. Max length 2048 with a counter near the limit.

**While waiting:** radar/scan animation, three provider chips (VirusTotal, AbuseIPDB, OTX) pulsing as "querying", an elapsed-time counter, and a 30 s client timeout with a friendly retry. Allow cancel through `AbortController`.

**Result view** (`<LookupResult>`, reused by the detail page):

- **Verdict hero:** large verdict badge, animated radial score gauge (0–100, null shows "No data"), the cleaned IOC with its type chip and copy button, `created_at` in local time, a "served from cache" indicator if every responding provider was cached, and the client-measured response time (valuable evidence for the team's NFR-01 benchmark).
- **Reasons:** a timeline list, one row per reason, with the provider logo/initial.
- **Provider cards** in a responsive grid: status badge, score bar, label, cached chip, reason text, and a collapsible key/value view of `data` (pretty-print dates, booleans, numbers; unknown keys shown generically). Error and skipped states use calm, explanatory copy (for example "No API key configured on the server" for `skipped`, "This provider only supports IP addresses" for `unsupported`, "Rate limited, try again in a minute" for HTTP 429).
- **Partial-failure banner** when some providers errored but at least one answered.
- **Actions:** copy JSON, copy as `curl`, download JSON, re-run lookup, open permalink `/lookups/:id`, and a raw-JSON drawer with syntax highlighting.

**Errors:** 422 shows the `detail[].msg` inline under the input (e.g. private IP rejected); network or 5xx shows a retry card. Map errors to friendly text in one `normalizeError()` function.

**Security hygiene** (this is a security product): render IOCs and any provider text strictly as text. Never turn a malicious URL into an `<a href>`; never inject HTML; never use `dangerouslySetInnerHTML`. Show URLs defanged in lists with a "copy original" button.

## 8. Data layer and integration

- `src/lib/api/client.ts`: a typed fetch wrapper using base URL `import.meta.env.VITE_API_BASE ?? ""` (empty means same origin through the proxy), JSON handling, `AbortSignal` support, timeout and normalised `ApiError`.
- `npm run gen:api` runs `openapi-typescript http://localhost:8000/openapi.json -o src/lib/api/schema.d.ts`. Commit the generated file. Add Zod schemas for LookupResponse and ProviderResult that parse every response at runtime; on mismatch show a clear "unexpected response" state and log details in dev.
- TanStack Query: `useLookupMutation()` (POST), `useLookupQuery(id)` (GET), `useHealthQuery()` (poll). Retry only on network errors, never on 4xx.
- `useHistoryStore` (Zustand + `persist`, key `threatlens.history.v1`): store `id, ioc, ioc_type, verdict, score, created_at, durationMs`, cap 200 entries, newest first, with a migration-friendly versioned key. Full results are re-fetched by id when a row is opened.
- Put all domain constants (verdict labels, colours, icons, status copy, type labels) in `src/lib/domain.ts` so the UI never hard-codes them.

## 9. Suggested structure

```
frontend/
  index.html
  package.json  vite.config.ts  tsconfig.json  eslint.config.js
  Dockerfile  nginx.conf  .dockerignore  .env.example
  src/
    main.tsx
    app/             router, providers, routes registry, layouts (AppShell)
    styles/          theme.css (tokens, glass, gradients, keyframes), globals.css
    components/
      ui/            shadcn primitives restyled (button, input, badge, dialog, tooltip, tabs, sheet, skeleton)
      glass/         GlassCard, GradientText, AnimatedBackground, ScoreGauge, VerdictBadge, StatusDot, CountUp
      layout/        Sidebar, Topbar, CommandPalette, PageTransition
    features/
      lookup/        LookupForm, LookupResult, ProviderCard, ReasonsTimeline, RawJsonDrawer, hooks, api
      history/       HistoryTable, store
      overview/      StatTiles, VerdictDonut, RecentLookups
      providers/     ProviderStatusGrid
      graph/         (empty, reserved: GraphCanvas wrapper for later)
      mitre/         (empty, reserved: heatmap)
    lib/             api/, domain.ts, format.ts, ioc-hint.ts, utils.ts
  test/              msw handlers, fixtures (copy the sample response shape from the README)
```

Prefer feature folders. Each feature exports its pages and hooks through an `index.ts`. Lazy-load heavy routes (charts, graph libraries) so the first paint stays fast.

## 10. Docker, nginx and CI integration

- `frontend/Dockerfile`: multi-stage, `node:22-alpine` builds with `npm ci && npm run build`, then `nginx:alpine` serves `dist/`.
- `frontend/nginx.conf`: SPA fallback (`try_files $uri /index.html`), `location /api/ { proxy_pass http://api:8000; }` and `location = /health { proxy_pass http://api:8000/health; }` with forwarded headers, a generous `proxy_read_timeout 60s`, gzip, long-cache for hashed assets, no-cache for `index.html`, and security headers (`X-Content-Type-Options`, `Referrer-Policy`, a CSP that allows only self, inline styles needed by the build, and `data:` images).
- `docker-compose.yml`: add a `web` service (build `./frontend`, ports `3000:80`, `depends_on` the `api` service with `condition: service_healthy`). Do not alter `api`, `db`, `redis`.
- Dev workflow: `docker compose up -d` for the backend, then `cd frontend && npm install && npm run dev` (Vite on 5173 with the proxy). Full stack in Docker: `docker compose up --build`, then open `http://localhost:3000`.
- CI: add a `frontend` job to `.github/workflows/ci.yml` (Node 22, `npm ci`, lint, typecheck, test, build), plus a step that builds the web image. Keep the existing backend job unchanged.
- Update `README.md` with a short Frontend section: how to run, folder map, theme tokens location, how to add a route.

## 11. Quality bar

- TypeScript strict, no `any`, ESLint and Prettier clean, no console errors or warnings.
- Vitest + Testing Library tests for: IOC hint util, `normalizeError`, ScoreGauge states (null, low, high), VerdictBadge, ProviderCard for each status, and the lookup form flow (success, 422, partial failure) using MSW with the response shapes above.
- One Playwright smoke test against the built app with mocked API routes: load, submit an IOC, see the verdict.
- Lighthouse targets on the built app: Performance 90+, Accessibility 95+. Initial JS under about 250 KB gzipped, with charts and graph code lazy-loaded.
- Works at 360 px, 768 px and 1440 px. Keyboard-only usable. Reduced-motion honoured.

## 12. Extensibility for the next features

The proposal adds a campaign graph (NetworkX / PyVis), an OSINT knowledge graph (Neo4j), a MITRE ATT&CK heatmap, reports and alerts. Prepare for them now without building them:

- Chart colours come from theme tokens (a `chartPalette` derived from the three brand colours plus the verdict semantics) so every future chart matches.
- Create empty, documented wrappers: `features/graph/GraphCanvas.tsx` (props: nodes, edges, onNodeClick, theme-aware) and `features/mitre/AttackHeatmap.tsx` (props: techniques with scores). Both render a tasteful "coming soon" placeholder using the glass style.
- The API client is organised per feature (`features/<name>/api.ts`) so new endpoints slot in without touching the lookup code.
- A single `AuthProvider` stub and a request-interceptor hook point exist, ready for login and the six roles (NFR-09) later. No fake login UI now.

## 13. How to work: phases with checkpoints

Work in these phases. After each one, run lint, typecheck and build, fix issues, and give me a short summary before continuing.

1. **Scaffold:** Vite, TypeScript, Tailwind v4 tokens, shadcn setup, fonts, `theme.css`, AnimatedBackground, GlassCard, base layout with routing and transitions.
2. **Data layer:** generated API types, Zod schemas, client, Query hooks, history store, proxy config, health polling. Verify against the running backend.
3. **Analyzer:** form, scanning state, ScoreGauge, VerdictBadge, provider cards, reasons, errors, actions.
4. **Other pages:** Overview, Detail, History, Providers, coming-soon nav items, 404, command palette.
5. **Polish:** animation tuning, responsive pass, accessibility pass, reduced motion, empty and loading states.
6. **Ship:** Dockerfile, nginx, compose service, CI job, README, tests, final end-to-end check through `http://localhost:3000`.

**Acceptance test for the whole task:** `docker compose up --build` starts four containers; `http://localhost:3000` shows the app; looking up `185.220.101.1`, `example.com`, `hxxp://example[.]com/test` and a private IP all behave correctly (the last shows a friendly 422 message); with no API keys the providers show "skipped" gracefully; `git status` shows no changes under `backend/app/`.

## 14. Do not

- Do not touch backend logic, add endpoints, or add CORS middleware.
- Do not fabricate data or call external threat-intel APIs from the browser.
- Do not use mock data in production code paths (mocks only in tests and storybook-style fixtures).
- Do not add heavy UI kits (MUI, Ant, Chakra) or a second styling system.
- Do not use emojis as UI icons, stock-photo imagery, or colours outside the palette and semantic set.
- Do not commit `.env`, keys, `node_modules` or `dist`. Add frontend entries to `.gitignore` if missing.
- If a requirement here conflicts with the code you find, stop and ask me instead of guessing.

Begin with phase 1.
