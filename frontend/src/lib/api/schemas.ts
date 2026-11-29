import { z } from 'zod'

import type { components } from './schema'

/**
 * Runtime checks for every API response. The generated types in schema.d.ts say what
 * the backend promises; these schemas make sure that is what actually arrived.
 * Regenerate schema.d.ts with `npm run gen:api` when the backend changes, and the
 * compile-time checks at the bottom of this file fail if the two drift apart.
 */

export const IOC_TYPES = ['ipv4', 'ipv6', 'domain', 'url', 'md5', 'sha1', 'sha256'] as const
export const VERDICTS = ['malicious', 'suspicious', 'clean', 'unknown'] as const
export const PROVIDER_STATUSES = ['ok', 'not_found', 'skipped', 'unsupported', 'error'] as const

const score = z.number().min(0).max(100)

export const providerResultSchema = z.object({
  /** Open string, so a new provider on the backend shows up without a frontend change. */
  provider: z.string().min(1),
  status: z.enum(PROVIDER_STATUSES),
  score: score.nullish().transform((v) => v ?? null),
  reason: z.string().default(''),
  /** Free-form details. Keys differ per provider and values can be nested. */
  data: z.record(z.string(), z.unknown()).default({}),
  cached: z.boolean().default(false),
  label: z.enum(VERDICTS),
})

export const lookupResponseSchema = z.object({
  id: z.number().int().positive(),
  ioc: z.string(),
  ioc_type: z.enum(IOC_TYPES),
  verdict: z.enum(VERDICTS),
  score: score.nullable(),
  reasons: z.array(z.string()),
  providers: z.array(providerResultSchema),
  created_at: z.iso.datetime({ offset: true }),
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
        loc: z.array(z.union([z.string(), z.number()])).optional(),
        msg: z.string(),
        type: z.string().optional(),
      }),
    ),
  ]),
})

export type IocType = (typeof IOC_TYPES)[number]
export type Verdict = (typeof VERDICTS)[number]
export type ProviderStatus = (typeof PROVIDER_STATUSES)[number]
export type ProviderResult = z.infer<typeof providerResultSchema>
export type LookupResponse = z.infer<typeof lookupResponseSchema>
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
]
