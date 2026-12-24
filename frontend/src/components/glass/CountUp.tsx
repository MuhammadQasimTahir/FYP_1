import { useReducedMotion } from 'motion/react'
import { type CSSProperties, useEffect, useState } from 'react'

interface CountUpProps {
  value: number
  durationMs?: number
  className?: string
  style?: CSSProperties
}

/** Counts from 0 up to `value`. Shows the final number straight away for reduced motion. */
export function CountUp({ value, durationMs = 900, className, style }: CountUpProps) {
  const reduce = useReducedMotion() ?? false
  const [shown, setShown] = useState(reduce ? value : 0)

  useEffect(() => {
    if (reduce) {
      const id = requestAnimationFrame(() => {
        setShown(value)
      })
      return () => {
        cancelAnimationFrame(id)
      }
    }
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs)
      const eased = 1 - Math.pow(1 - t, 3)
      setShown(Math.round(value * eased))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [value, durationMs, reduce])

  return (
    <span className={className} style={style}>
      {shown.toLocaleString()}
    </span>
  )
}
