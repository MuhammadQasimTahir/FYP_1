import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { VerdictBadge } from './VerdictBadge'

describe('VerdictBadge', () => {
  it.each([
    ['malicious', 'Malicious', 'text-malicious'],
    ['suspicious', 'Suspicious', 'text-suspicious'],
    ['clean', 'Clean', 'text-clean'],
    ['unknown', 'Unknown', 'text-unknown'],
  ] as const)('labels %s with text and colour, never colour alone', (verdict, label, colour) => {
    render(<VerdictBadge verdict={verdict} />)
    const badge = screen.getByRole('img', { name: `Verdict: ${label}` })
    expect(badge).toHaveTextContent(label)
    expect(badge).toHaveClass(colour)
    expect(badge.querySelector('svg')).not.toBeNull()
  })
})
