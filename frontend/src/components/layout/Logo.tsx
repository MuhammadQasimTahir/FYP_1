import { cn } from '@/lib/utils'

/** The ThreatLens mark: a lens over a target. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn('size-9 shrink-0', className)}>
      <defs>
        <linearGradient id="tl-logo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5C5C99" />
          <stop offset="1" stopColor="#292966" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#tl-logo)" />
      <rect
        x="0.5"
        y="0.5"
        width="63"
        height="63"
        rx="15.5"
        fill="none"
        stroke="#CCCCFF"
        strokeOpacity="0.25"
      />
      <circle cx="29" cy="29" r="13" fill="none" stroke="#CCCCFF" strokeWidth="4" />
      <circle cx="29" cy="29" r="4.5" fill="#CCCCFF" />
      <path d="M38.5 38.5 L49 49" stroke="#CCCCFF" strokeWidth="5" strokeLinecap="round" />
    </svg>
  )
}
