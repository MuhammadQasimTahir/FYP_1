import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, CornerDownLeft, Info, Search, TriangleAlert } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import * as z from 'zod/mini'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EXAMPLE_IOCS, IOC_TYPE_META } from '@/lib/domain'
import { guessIocType } from '@/lib/ioc-hint'
import { cn } from '@/lib/utils'

export const IOC_MAX_LENGTH = 2048
const COUNTER_FROM = 1800

const formSchema = z.object({
  ioc: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, 'Enter an indicator to look up.'),
      z.maxLength(IOC_MAX_LENGTH, 'An indicator can be at most 2,048 characters.'),
    ),
})
type FormInput = z.input<typeof formSchema>
type FormOutput = z.output<typeof formSchema>

interface LookupFormProps {
  onSubmit: (ioc: string) => void
  busy?: boolean
  /** Messages from the backend (422) for the value that was last submitted. */
  serverErrors?: string[]
  defaultValue?: string
  autoFocus?: boolean
  /** Hero: large analyzer field with examples. Compact: quick lookup on other pages. */
  variant?: 'hero' | 'compact'
}

export function LookupForm({
  onSubmit,
  busy = false,
  serverErrors = [],
  defaultValue = '',
  autoFocus = false,
  variant = 'hero',
}: LookupFormProps) {
  const ids = useId()
  const helpId = `${ids}-help`
  const errorId = `${ids}-error`
  const hintId = `${ids}-hint`
  const [submitted, setSubmitted] = useState<string | null>(defaultValue || null)

  const { register, handleSubmit, control, setValue, setFocus, formState } = useForm<
    FormInput,
    unknown,
    FormOutput
  >({
    resolver: zodResolver(formSchema),
    defaultValues: { ioc: defaultValue },
  })
  const value = useWatch({ control, name: 'ioc' })
  const hint = useMemo(() => guessIocType(value), [value])

  const clientError = formState.errors.ioc?.message
  // Backend errors belong to the value that produced them; editing the input hides them.
  const showServer = serverErrors.length > 0 && submitted === value.trim()
  const messages = clientError ? [clientError] : showServer ? serverErrors : []
  const invalid = messages.length > 0
  const hero = variant === 'hero'

  const submit = handleSubmit(({ ioc }) => {
    setSubmitted(ioc)
    onSubmit(ioc)
  })

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label="Look up an indicator" className="space-y-3">
      <div
        className={cn(
          'glass group relative flex items-center gap-3 rounded-2xl pr-2 pl-4 transition-[border-color,box-shadow] duration-200 focus-within:border-glass-border-hover focus-within:shadow-glow',
          hero ? 'h-16 sm:h-[72px]' : 'h-14',
          invalid && 'border-brand-200/60',
        )}
      >
        <Search className={cn('shrink-0 text-brand-300', hero ? 'size-5' : 'size-[18px]')} aria-hidden />
        <label htmlFor={`${ids}-ioc`} className="sr-only">
          Indicator of compromise
        </label>
        <input
          id={`${ids}-ioc`}
          {...register('ioc')}
          autoFocus={autoFocus}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={IOC_MAX_LENGTH}
          placeholder="Paste an IP, domain, URL, file hash or email"
          aria-invalid={invalid}
          aria-describedby={cn(hintId, invalid ? errorId : helpId)}
          className={cn(
            'h-full min-w-0 flex-1 bg-transparent font-mono text-fg outline-none placeholder:font-sans placeholder:text-fg-muted',
            hero ? 'text-base sm:text-lg' : 'text-[15px]',
          )}
        />
        <span id={hintId} aria-live="polite" className="hidden shrink-0 sm:inline-flex">
          <TypeChip hint={hint} hasValue={value.trim().length > 0} />
        </span>
        <Button
          type="submit"
          variant="primary"
          size={hero ? 'lg' : 'md'}
          disabled={busy}
          className={cn(hero && 'h-12 sm:h-[52px]')}
          aria-label="Analyze indicator"
        >
          <span className="hidden sm:inline">{busy ? 'Analyzing' : 'Analyze'}</span>
          {hero ? <CornerDownLeft className="hidden opacity-70 sm:block" aria-hidden /> : null}
          <ArrowRight className="sm:hidden" aria-hidden />
        </Button>
      </div>

      <div className="flex min-h-5 flex-wrap items-start justify-between gap-x-4 gap-y-2 px-1">
        {invalid ? (
          <div id={errorId} role="alert">
            <ul className="space-y-1 text-sm text-fg">
              {messages.map((m) => (
                <li key={m} className="flex items-start gap-2">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-brand-200" aria-hidden />
                  <span>{m}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p id={helpId} className="flex items-center gap-1.5 text-xs text-fg-muted">
            <Info className="size-3.5 shrink-0" aria-hidden />
            <span>
              Defanged input is fine: <span className="font-mono text-fg-secondary">hxxp://</span> and{' '}
              <span className="font-mono text-fg-secondary">[.]</span> are accepted.
            </span>
          </p>
        )}
        <span className="sm:hidden">
          <TypeChip hint={hint} hasValue={value.trim().length > 0} />
        </span>
        {value.length >= COUNTER_FROM ? (
          <span className="ml-auto font-mono text-xs text-fg-secondary" aria-live="polite">
            {value.length.toLocaleString()} / {IOC_MAX_LENGTH.toLocaleString()}
          </span>
        ) : null}
      </div>

      {hero ? (
        <div className="-mx-1 flex items-center gap-2 overflow-x-auto px-2 pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          <span className="shrink-0 text-xs text-fg-muted">Try</span>
          {EXAMPLE_IOCS.map((ex) => (
            <button
              key={ex.value}
              type="button"
              onClick={() => {
                setValue('ioc', ex.value, { shouldDirty: true })
                setFocus('ioc')
              }}
              className="glass-flat group/chip flex h-7 max-w-full shrink-0 items-center gap-1.5 rounded-full px-3 text-xs text-fg-secondary transition-colors hover:border-glass-border-hover hover:text-fg"
            >
              <span className="text-fg-muted group-hover/chip:text-fg-secondary">{ex.label}</span>
              <span className="truncate font-mono">{ex.value}</span>
            </button>
          ))}
        </div>
      ) : null}
    </form>
  )
}

function TypeChip({ hint, hasValue }: { hint: ReturnType<typeof guessIocType>; hasValue: boolean }) {
  if (!hasValue) return null
  if (hint.type === null) {
    return (
      <Badge variant="outline" title="This does not look like an IP, domain, URL, hash or email yet">
        Unrecognised
      </Badge>
    )
  }
  const meta = IOC_TYPE_META[hint.type]
  const Icon = meta.icon
  if (hint.privateIp) {
    return (
      <Badge variant="outline" title="Private and reserved addresses are rejected by the API">
        <Icon aria-hidden />
        Private {meta.label}
      </Badge>
    )
  }
  return (
    <Badge variant="info" title="A guess from the format. The API decides.">
      <Icon aria-hidden />
      <span className="sr-only">Looks like </span>
      {meta.label}
      {hint.wasDefanged ? <span className="text-fg-muted">· refanged</span> : null}
    </Badge>
  )
}
