import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ScoreGauge } from './ScoreGauge'

describe('ScoreGauge', () => {
  it('shows "No data" when the score is null', () => {
    render(<ScoreGauge score={null} verdict="unknown" />)
    expect(screen.getByRole('img', { name: 'Threat score: no data' })).toBeInTheDocument()
    expect(screen.getByText('No data')).toBeInTheDocument()
    expect(screen.queryByRole('meter')).not.toBeInTheDocument()
  })

  it('describes a low score as clean', () => {
    render(<ScoreGauge score={5} verdict="clean" />)
    const meter = screen.getByRole('meter', { name: 'Threat score' })
    expect(meter).toHaveAttribute('aria-valuenow', '5')
    expect(meter).toHaveAttribute('aria-valuetext', '5 out of 100, clean')
  })

  it('describes a high score as malicious', () => {
    render(<ScoreGauge score={92} verdict="malicious" />)
    const meter = screen.getByRole('meter', { name: 'Threat score' })
    expect(meter).toHaveAttribute('aria-valuenow', '92')
    expect(meter).toHaveAttribute('aria-valuetext', '92 out of 100, malicious')
    expect(screen.getByText('out of 100')).toBeInTheDocument()
  })
})
