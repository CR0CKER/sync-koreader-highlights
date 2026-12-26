import { describe, expect, it } from 'vitest'
import {
  CONFLICT_CHOICES,
  combineStatuses,
  conflictPolicy,
  findStatusTarget,
  hasNewConflict,
  mapKoreaderStatus,
  parsePageStatus,
  resolveStatus,
} from './status'

describe('mapKoreaderStatus', () => {
  it.each([
    ['reading', 'reading'],
    ['abandoned', 'on-hold'],
    ['complete', 'read'],
  ])('maps %s to %s', (raw, expected) => {
    expect(mapKoreaderStatus(raw)).toBe(expected)
  })

  it.each([undefined, null, '', 'new', 'constructor', 3, {}])('ignores %s', (raw) => {
    expect(mapKoreaderStatus(raw)).toBeUndefined()
  })
})

describe('parsePageStatus', () => {
  it('accepts the reading-list values, whatever the case', () => {
    expect(parsePageStatus('to-read')).toBe('to-read')
    expect(parsePageStatus(' Reading ')).toBe('reading')
    expect(parsePageStatus(['on-hold'])).toBe('on-hold')
  })

  it('ignores anything else', () => {
    expect(parsePageStatus('done')).toBeUndefined()
    expect(parsePageStatus('')).toBeUndefined()
    expect(parsePageStatus(undefined)).toBeUndefined()
  })
})

describe('resolveStatus', () => {
  // Every combination of page status × KOReader status × record.
  // a = apply KOReader's, k = keep Logseq's, c = conflict.
  const PAGE = ['to-read', 'reading', 'on-hold', 'read'] as const
  const DEVICE = ['reading', 'on-hold', 'read'] as const
  const RECORD = [undefined, 'reading', 'on-hold', 'read'] as const
  const WORD = { a: 'apply', k: 'keep', c: 'conflict' } as const
  // Rows: page status. Groups: KOReader status. Letters: record, as in RECORD.
  const TABLE: Record<(typeof PAGE)[number], [string, string, string]> = {
    'to-read': ['akcc', 'ackc', 'acck'],
    reading: ['kkkk', 'cakc', 'cack'],
    'on-hold': ['ckac', 'kkkk', 'ccak'],
    read: ['ckca', 'ccka', 'kkkk'],
  }
  for (const page of PAGE)
    DEVICE.forEach((device, d) =>
      RECORD.forEach((record, r) => {
        const expected = WORD[TABLE[page][d][r] as keyof typeof WORD]
        it(`page ${page}, KOReader ${device}, record ${record ?? 'none'} → ${expected}`, () => {
          expect(resolveStatus(page, device, record)).toBe(expected)
        })
      }),
    )
})

describe('combineStatuses', () => {
  it('lets Finished win over On hold, and On hold over Reading', () => {
    expect(combineStatuses('reading', 'on-hold')).toBe('on-hold')
    expect(combineStatuses('read', 'on-hold')).toBe('read')
    expect(combineStatuses('reading', 'reading')).toBe('reading')
  })
})

describe('conflictPolicy', () => {
  it('maps each setting label', () => {
    expect(CONFLICT_CHOICES.map(conflictPolicy)).toEqual(['ask', 'koreader', 'logseq'])
  })

  it('asks when the setting is missing or unknown', () => {
    expect(conflictPolicy(undefined)).toBe('ask')
    expect(conflictPolicy('whatever')).toBe('ask')
  })
})

describe('hasNewConflict', () => {
  const a = { pageName: 'A', current: 'read', device: 'reading' } as const
  const b = { pageName: 'B', current: 'reading', device: 'read' } as const

  it('reports each conflict once', () => {
    const seen = new Set<string>()
    expect(hasNewConflict([a], seen)).toBe(true)
    expect(hasNewConflict([a], seen)).toBe(false)
    expect(hasNewConflict([a, b], seen)).toBe(true)
    expect(hasNewConflict([a, b], seen)).toBe(false)
  })

  it('reports a book again when one of its statuses changed', () => {
    const seen = new Set<string>()
    hasNewConflict([a], seen)
    expect(hasNewConflict([{ ...a, device: 'on-hold' }], seen)).toBe(true)
  })

  it('reports a conflict again after it went away', () => {
    const seen = new Set<string>()
    hasNewConflict([a], seen)
    hasNewConflict([], seen)
    expect(hasNewConflict([a], seen)).toBe(true)
  })

  it('has nothing to report without conflicts', () => {
    expect(hasNewConflict([], new Set())).toBe(false)
  })
})

describe('findStatusTarget', () => {
  it('finds a status on a properties block below the cover', () => {
    const blocks = [
      { uuid: 'cover', properties: {} },
      { uuid: 'props', properties: { status: 'reading', koreaderStatus: 'read' } },
    ]
    expect(findStatusTarget(blocks, null)).toEqual({ uuids: ['props'], status: 'reading', recorded: 'read' })
  })

  it('reads the record under its kebab-case name too', () => {
    const blocks = [{ uuid: 'p', properties: { status: 'read', 'koreader-status': 'on-hold' } }]
    expect(findStatusTarget(blocks, null)?.recorded).toBe('on-hold')
  })

  it('includes the page itself when the status is in its page-level properties', () => {
    const blocks = [{ uuid: 'pre', 'preBlock?': true, properties: { status: 'read' } }]
    expect(findStatusTarget(blocks, { uuid: 'page', properties: { status: 'read' } }))
      .toEqual({ uuids: ['pre', 'page'], status: 'read', recorded: undefined })
  })

  it('falls back to page-level properties', () => {
    expect(findStatusTarget([{ uuid: 'x' }], { uuid: 'page', properties: { status: 'to-read' } }))
      .toEqual({ uuids: ['page'], status: 'to-read', recorded: undefined })
  })

  it('returns undefined without a recognised status', () => {
    expect(findStatusTarget([{ uuid: 'x', properties: { status: 'done' } }], { uuid: 'page' })).toBeUndefined()
    expect(findStatusTarget([], null)).toBeUndefined()
  })
})
