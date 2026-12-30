import * as z from 'zod/mini'

import type { components } from './schema'

/**
 * Runtime checks for every API response. The generated types in schema.d.ts say what
 * the backend promises; these schemas make sure that is what actually arrived.
 * Regenerate schema.d.ts with `npm run gen:api` when the backend changes, and the
 * compile-time checks at the bottom of this file fail if the two drift apart.
 */

export const IOC_TYPES = ['ipv4', 'ipv6', 'domain', 'url', 'md5', 'sha1', 'sha256', 'email'] as const
export const VERDICTS = ['malicious', 'suspicious', 'clean', 'unknown'] as const
export const PROVIDER_STATUSES = [
  'ok',
  'not_found',
  'skipped',
  'unsupported',
  'rate_limited',
  'error',
] as const
export const IMPORT_METHODS = ['csv', 'text', 'stix'] as const
export const BATCH_STATES = ['running', 'done', 'stopped'] as const
export const SOURCE_STATES = ['no_key', 'waiting', 'healthy', 'rate_limited', 'failing'] as const
export const ENTITY_TYPES = ['threat_actor', 'malware', 'cve', 'indicator'] as const

const score = z.number().check(z.minimum(0), z.maximum(100))

export const providerResultSchema = z.object({
  /** Open string, so a new provider on the backend shows up without a frontend change. */
  provider: z.string().check(z.minLength(1)),
  status: z.enum(PROVIDER_STATUSES),
  score: z.pipe(
    z.nullish(score),
    z.transform((v) => v ?? null),
  ),
  reason: z._default(z.string(), ''),
  /** Free-form details. Keys differ per provider and values can be nested. */
  data: z._default(z.record(z.string(), z.unknown()), {}),
  cached: z._default(z.boolean(), false),
  label: z.enum(VERDICTS),
})

/** What one source in our own OSINT feed reported the indicator as. */
export const osintReportSchema = z.object({
  source: z.string(),
  what: z.string(),
  /** How many times this source reported it as this. */
  count: z.int().check(z.positive()),
  /** The source's page about the newest of these reports. */
  url: z.string(),
  reported_at: z.iso.datetime({ offset: true }),
})

export const lookupResponseSchema = z.object({
  id: z.int().check(z.positive()),
  ioc: z.string(),
  ioc_type: z.enum(IOC_TYPES),
  verdict: z.enum(VERDICTS),
  score: z.nullable(score),
  /** Why this verdict. Empty for lookups saved before the backend gave a reason. */
  explanation: z._default(z.string(), ''),
  reasons: z.array(z.string()),
  providers: z.array(providerResultSchema),
  /** What our own OSINT feed says. Empty when the indicator is not in it. */
  osint: z._default(z.array(osintReportSchema), []),
  created_at: z.iso.datetime({ offset: true }),
})

const count = z.int().check(z.nonnegative())

export const importPreviewSchema = z.object({
  method: z.enum(IMPORT_METHODS),
  /** The CSV column the indicators came from, when it has a name. */
  column: z.nullable(z.string()),
  valid_count: count,
  rejected_count: count,
  rows: z.array(
    z.object({
      row: count,
      raw: z.string(),
      /** Both null when the row is rejected; `reason` then says why. */
      ioc: z.nullable(z.string()),
      ioc_type: z.nullable(z.enum(IOC_TYPES)),
      reason: z.string(),
    }),
  ),
})

export const batchSummarySchema = z.object({
  batch_id: z.uuid(),
  method: z.enum(IMPORT_METHODS),
  submitted_at: z.iso.datetime({ offset: true }),
  valid_count: count,
  rejected_count: count,
  finished_count: count,
  state: z.enum(BATCH_STATES),
})

export const batchListSchema = z.array(batchSummarySchema)

export const batchDetailSchema = z.extend(batchSummarySchema, {
  rows: z.array(
    z.object({
      row: count,
      ioc: z.string(),
      ioc_type: z.enum(IOC_TYPES),
      /** Null until the indicator has been looked up. */
      lookup_id: z.nullable(z.int()),
      verdict: z.nullable(z.enum(VERDICTS)),
      score: z.nullable(score),
      /** Providers that are out of free requests and will be asked again. */
      waiting_for: z.array(z.string()),
    }),
  ),
})

const time = z.iso.datetime({ offset: true })

export const osintSourceSchema = z.object({
  source_id: z.int(),
  name: z.string(),
  state: z.enum(SOURCE_STATES),
  running: z.boolean(),
  /** The name of its key in the backend .env, or null when it needs none. */
  key_name: z.nullable(z.string()),
  interval_minutes: count,
  next_run_at: z.nullable(time),
  item_count: count,
  last_run: z.nullable(
    z.object({
      started_at: time,
      seconds: z.number(),
      received: count,
      added: count,
      duplicates: count,
      unreadable: count,
      /** Why it failed. */
      detail: z.nullable(z.string()),
    }),
  ),
})

export const osintSourceListSchema = z.array(osintSourceSchema)

export const osintPageSchema = z.object({
  items: z.array(
    z.object({
      item_id: z.uuid(),
      source: z.string(),
      title: z.string(),
      url: z.string(),
      body: z.nullable(z.string()),
      published_at: z.nullable(time),
      collected_at: time,
      entities: z.array(
        z.object({
          type: z.enum(ENTITY_TYPES),
          name: z.string(),
          ioc_type: z.nullable(z.enum(IOC_TYPES)),
          confidence: z.number(),
        }),
      ),
    }),
  ),
  /** Send it as `after` to get the next page. Null on the last page. */
  next: z.nullable(z.string()),
})

export const healthSchema = z.object({ status: z.string() })

/**
 * FastAPI's own validation errors use a list; the backend's IOC checks (private IP,
 * unrecognised input) and 404s use a plain string. Both arrive as `detail`.
 */
export const errorBodySchema = z.object({
  detail: z.union([
    z.string(),
    z.array(
      z.object({
        loc: z.optional(z.array(z.union([z.string(), z.number()]))),
        msg: z.string(),
        type: z.optional(z.string()),
      }),
    ),
  ]),
})

export type IocType = (typeof IOC_TYPES)[number]
export type Verdict = (typeof VERDICTS)[number]
export type ProviderStatus = (typeof PROVIDER_STATUSES)[number]
export type ProviderResult = z.infer<typeof providerResultSchema>
export type OsintReport = z.infer<typeof osintReportSchema>
export type LookupResponse = z.infer<typeof lookupResponseSchema>
export type ImportMethod = (typeof IMPORT_METHODS)[number]
export type ImportPreview = z.infer<typeof importPreviewSchema>
export type PreviewRow = ImportPreview['rows'][number]
export type BatchSummary = z.infer<typeof batchSummarySchema>
export type BatchDetail = z.infer<typeof batchDetailSchema>
export type BatchRow = BatchDetail['rows'][number]
export type OsintSource = z.infer<typeof osintSourceSchema>
export type OsintPageData = z.infer<typeof osintPageSchema>
export type OsintItem = OsintPageData['items'][number]
export type OsintEntity = OsintItem['entities'][number]
export type EntityType = (typeof ENTITY_TYPES)[number]
export type Health = z.infer<typeof healthSchema>

// Compile-time checks: these fail to type-check if the backend contract changes.
type Api = components['schemas']
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- the standard exact type-equality check
type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Assert<T extends true> = T
export type SchemasMatchOpenApi = [
  Assert<Equals<IocType, Api['IOCType']>>,
  Assert<Equals<Verdict, Api['LookupResponse']['verdict']>>,
  Assert<Equals<Verdict, Api['ProviderResult']['label']>>,
  Assert<Equals<ProviderStatus, Api['ProviderResult']['status']>>,
  Assert<Equals<keyof LookupResponse, keyof Api['LookupResponse']>>,
  Assert<Equals<keyof ProviderResult, keyof Api['ProviderResult']>>,
  Assert<Equals<keyof OsintReport, keyof Api['OsintReport']>>,
  Assert<Equals<ImportMethod, Api['ImportRequest']['method']>>,
  Assert<Equals<BatchSummary['state'], Api['BatchSummary']['state']>>,
  Assert<Equals<keyof ImportPreview, keyof Api['ImportPreview']>>,
  Assert<Equals<keyof PreviewRow, keyof Api['PreviewRow']>>,
  Assert<Equals<keyof BatchDetail, keyof Api['BatchDetail']>>,
  Assert<Equals<keyof BatchRow, keyof Api['BatchRow']>>,
  Assert<Equals<OsintSource['state'], Api['OsintSourceStatus']['state']>>,
  Assert<Equals<keyof OsintSource, keyof Api['OsintSourceStatus']>>,
  Assert<Equals<keyof NonNullable<OsintSource['last_run']>, keyof Api['RunSummary']>>,
  Assert<Equals<keyof OsintItem, keyof Api['OsintItemOut']>>,
  Assert<Equals<EntityType, Api['OsintEntity']['type']>>,
  Assert<Equals<keyof OsintEntity, keyof Api['OsintEntity']>>,
]
