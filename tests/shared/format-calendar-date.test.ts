import { describe, expect, it } from 'vitest'
import { formatCalendarDate } from '../../src/shared/format-calendar-date'

describe('formatCalendarDate', () => {
  it('formats YYYY-MM-DD in UTC without shifting calendar day', () => {
    expect(formatCalendarDate('2026-08-11', 'en-US', { dateStyle: 'medium' })).toBe(
      'Aug 11, 2026',
    )
  })

  it('ignores caller timeZone so calendar day cannot shift off-by-one', () => {
    expect(
      formatCalendarDate('2026-08-11', 'en-US', {
        timeZone: 'America/Los_Angeles',
        dateStyle: 'medium',
      }),
    ).toBe('Aug 11, 2026')
  })

  it('uses abbreviated English months and numeric Chinese dates by default', () => {
    expect(formatCalendarDate('2026-12-28', 'en-US')).toBe('Dec 28, 2026')
    expect(formatCalendarDate('2026-12-28', 'zh-CN')).toBe('2026年12月28日')
  })

  it('returns input for invalid calendar strings', () => {
    expect(formatCalendarDate('not-a-date', 'en-US')).toBe('not-a-date')
  })
})
