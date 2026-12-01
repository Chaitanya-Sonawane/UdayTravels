import { describe, it, expect } from 'vitest'
import { formatTitleCaseWhileTyping, formatTitleCaseClean } from '@/lib/format/text'

describe('Title Case Information Formatting', () => {
  it('capitalizes first letter of each word with lowercase remaining letters while typing', () => {
    expect(formatTitleCaseWhileTyping('c')).toBe('C')
    expect(formatTitleCaseWhileTyping('chaitanya')).toBe('Chaitanya')
    expect(formatTitleCaseWhileTyping('chaitanya ')).toBe('Chaitanya ')
    expect(formatTitleCaseWhileTyping('chaitanya sonawane')).toBe('Chaitanya Sonawane')
    expect(formatTitleCaseWhileTyping('CHAITANYA R. SONAWANE')).toBe('Chaitanya R. Sonawane')
    expect(formatTitleCaseWhileTyping('aditya p. jadhav')).toBe('Aditya P. Jadhav')
  })

  it('trims and collapses whitespace on clean blur formatting', () => {
    expect(formatTitleCaseClean('  chaitanya   SONAWANE  ')).toBe('Chaitanya Sonawane')
    expect(formatTitleCaseClean('  POOjA shArmA ')).toBe('Pooja Sharma')
  })
})
