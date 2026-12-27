import { describe, expect, it, vi } from 'vitest'
import { Decision, conflictCardHtml, createConflictCard } from './conflictCard'
import type { StatusConflict } from './status'

const a: StatusConflict = { pageName: 'Book A', current: 'read', device: 'reading' }
const b: StatusConflict = { pageName: 'Book B', current: 'on-hold', device: 'read' }
const saved: Decision = { settled: true, message: 'saved' }

describe('conflictCardHtml', () => {
  it('asks about one book, without a choice for all', () => {
    const html = conflictCardHtml([a], [])
    expect(html).toContain('Which status is right?')
    expect(html).toContain('aria-label="Book A: Read, from Logseq"')
    expect(html).toContain('aria-label="Book A: Reading, from KOReader"')
    expect(html).not.toContain('Use for all')
    expect(html).toContain('Decide later')
  })

  it('adds a choice for all books when there are several', () => {
    const html = conflictCardHtml([a, b], [])
    expect(html).toContain('Which statuses are right?')
    expect(html).toContain('Use for all 2')
  })

  it('escapes page names and messages, in text and in attributes', () => {
    const pageName = `<img src=x onerror="alert(1)"> & 'q'`
    const html = conflictCardHtml([{ ...a, pageName }], [`${pageName}: failed`])
    expect(html).not.toContain('<img')
    expect(html).toContain('data-book="&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &#39;q&#39;"')
    expect(html).toContain('&#39;q&#39;: failed')
  })

  it('shows only the message once no book is left', () => {
    const html = conflictCardHtml([], ['Book A: nothing was written.'])
    expect(html).toContain('Book A: nothing was written.')
    expect(html).not.toContain('Decide later')
    expect(html).toContain('skhCardClose')
  })
})

describe('createConflictCard', () => {
  function setup(decide = vi.fn(async (_c: StatusConflict, _u: string): Promise<Decision> => saved)) {
    const render = vi.fn<(html: string | null) => void>()
    return { card: createConflictCard(render, decide), render, decide, last: () => render.mock.lastCall?.[0] }
  }

  it('drops a settled book and closes after the last one', async () => {
    const { card, decide, last } = setup()
    card.update([a, b])
    await card.choose('Book A', 'logseq')
    expect(decide.mock.calls).toEqual([[a, 'logseq']])
    expect(last()).not.toContain('Book A')
    expect(last()).toContain('Book B')
    await card.choose('Book B', 'koreader')
    expect(last()).toBeNull()
  })

  it('settles every book when none is named', async () => {
    const { card, decide, last } = setup()
    card.update([a, b])
    await card.choose(undefined, 'koreader')
    expect(decide.mock.calls).toEqual([[a, 'koreader'], [b, 'koreader']])
    expect(last()).toBeNull()
  })

  it('keeps a book that could not be saved, with the reason', async () => {
    const { card, last } = setup(vi.fn(async () => ({ settled: false, problem: true, message: 'Book A: no' })))
    card.update([a])
    await card.choose('Book A', 'logseq')
    expect(last()).toContain('Book A: no')
    expect(last()).toContain('Decide later')
  })

  it('stays open to say that nothing was written', async () => {
    const { card, last } = setup(vi.fn(async () => ({ settled: true, problem: true, message: 'Book A: changed' })))
    card.update([a])
    await card.choose('Book A', 'logseq')
    expect(last()).toContain('Book A: changed')
    expect(last()).not.toContain('Decide later')
  })

  it('stays closed for conflicts it already asked about', () => {
    const { card, render, last } = setup()
    card.update([a])
    card.hide()
    render.mockClear()
    card.update([a])
    expect(render).not.toHaveBeenCalled()
    card.update([a, b])
    expect(last()).toContain('Book A')
    expect(last()).toContain('Book B')
  })

  it("doesn't ask about conflicts the sync panel already listed", () => {
    const { card, render } = setup()
    card.askedElsewhere([a])
    card.update([a])
    expect(render).not.toHaveBeenCalled()
  })

  it('leaves an open card alone when nothing changed, and closes it when nothing is left', () => {
    const { card, render, last } = setup()
    card.update([a])
    card.update([{ ...a }])
    expect(render).toHaveBeenCalledTimes(1)
    card.update([])
    expect(last()).toBeNull()
  })

  it('ignores clicks while saving, and stays closed if hidden meanwhile', async () => {
    let finish!: (d: Decision) => void
    const { card, decide, last } = setup(vi.fn(() => new Promise<Decision>((r) => { finish = r })))
    card.update([a, b])
    const saving = card.choose('Book A', 'logseq')
    expect(card.busy).toBe(true)
    await card.choose('Book B', 'logseq')
    expect(decide).toHaveBeenCalledTimes(1)
    card.hide()
    finish(saved)
    await saving
    expect(card.busy).toBe(false)
    expect(last()).toBeNull()
  })

  it('removes a book settled in the sync panel', () => {
    const { card, last } = setup()
    card.update([a, b])
    card.drop('Book A')
    expect(last()).not.toContain('Book A')
    card.drop('Book B')
    expect(last()).toBeNull()
  })
})
