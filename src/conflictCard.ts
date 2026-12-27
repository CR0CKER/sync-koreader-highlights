/**
 * The card in Logseq's bottom-right corner that asks about reading-status
 * conflicts found by an automatic sync. It lives in Logseq's own page, not in
 * the plugin's iframe, so it can't use DOM calls: every change is new HTML
 * handed to `render`, and clicks come back through `logseq.provideModel`.
 */
import { esc } from './html'
import { PageStatus, STATUS_LABEL, StatusConflict, hasNewConflict } from './status'

export type Side = 'koreader' | 'logseq'

/** What came of one choice. */
export interface Decision {
  /** The book needs no more input. */
  settled: boolean
  /** The choice wasn't written, so the user should see `message`. */
  problem?: boolean
  message: string
}

export const CARD_KEY = 'status-conflicts'

/** Tabler outlines (MIT), inline because the plugin's iframe has no icon font. */
const ICON = {
  bookmark: 'M18 7v14l-6-4l-6 4v-14a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4z',
  book: 'M3 19a9 9 0 0 1 9 0a9 9 0 0 1 9 0M3 6a9 9 0 0 1 9 0a9 9 0 0 1 9 0M3 6v13M12 6v13M21 6v13',
  pause: 'M6 6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1zM14 6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1z',
  check: 'M5 12l5 5l10-10',
  x: 'M18 6l-12 12M6 6l12 12',
}

const STATUS_ICON: Record<PageStatus, keyof typeof ICON> = {
  'to-read': 'bookmark',
  reading: 'book',
  'on-hold': 'pause',
  read: 'check',
}

const icon = (name: keyof typeof ICON) =>
  '<svg class="skh-card-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"' +
  ` stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[name]}"/></svg>`

/** One side's status as a button: pressing it makes that status count. */
function option(use: Side, status: PageStatus, pageName: string): string {
  const source = use === 'logseq' ? 'Logseq' : 'KOReader'
  const label = STATUS_LABEL[status]
  const name = esc(pageName)
  return `
      <button type="button" class="skh-card-option" data-on-click="skhCardChoose" data-use="${use}" data-book="${name}"
        aria-label="${name}: ${label}, from ${source}">
        <span class="skh-card-source">${source}</span>
        <span class="skh-card-status">${icon(STATUS_ICON[status])}${label}</span>
      </button>`
}

/**
 * The question as HTML, for the card and the sync panel. Page names come from
 * book files, so everything is escaped.
 */
export function conflictCardHtml(conflicts: StatusConflict[], problems: string[]): string {
  const n = conflicts.length
  const title = n === 0 ? (problems.length === 1 ? 'Status not changed' : 'Some statuses not changed') : n === 1 ? 'Which status is right?' : 'Which statuses are right?'
  const books = conflicts.map((c) => `
    <div class="skh-card-book">
      <div class="skh-card-name" title="${esc(c.pageName)}">${esc(c.pageName)}</div>
      <div class="skh-card-options">${option('logseq', c.current, c.pageName)}${option('koreader', c.device, c.pageName)}
      </div>
    </div>`).join('')
  const forAll = (use: Side, label: string) =>
    `<button type="button" class="skh-card-all-btn" data-on-click="skhCardChoose" data-use="${use}"` +
    ` aria-label="Use ${label} for all ${n} books">${label}</button>`
  const all = n > 1
    ? `<div class="skh-card-all"><span>Use for all ${n}</span>${forAll('logseq', 'Logseq')}${forAll('koreader', 'KOReader')}</div>`
    : ''
  const notes = problems.length > 0
    ? `<div class="skh-card-problems" role="status">${problems.map((p) => `<div>${esc(p)}</div>`).join('')}</div>`
    : ''
  const close = n > 0 ? 'Decide later' : 'Close'
  return `
    <div class="skh-card-head">
      <div class="skh-card-title" role="heading" aria-level="2">${title}</div>
      <button type="button" class="skh-card-close" data-on-click="skhCardClose" title="${close}" aria-label="${close}">${icon('x')}</button>
    </div>
    ${notes}
    <div class="skh-card-books">${books}</div>
    ${all}`
}

export interface ConflictCard {
  /** True while a choice is being written. */
  readonly busy: boolean
  /** Take over an automatic sync's result. A closed card opens only for something new. */
  update(conflicts: StatusConflict[]): void
  /** The sync panel is asking about these, so the card needn't. */
  askedElsewhere(conflicts: StatusConflict[]): void
  /** A button was pressed: for one book, or for all when no page is named. */
  choose(pageName: string | undefined, use: Side): Promise<void>
  /** This book was settled in the sync panel. */
  drop(pageName: string): void
  hide(): void
}

/**
 * @param render shows this HTML as the card, or removes the card on null
 * @param decide writes one choice
 */
export function createConflictCard(
  render: (html: string | null) => void,
  decide: (conflict: StatusConflict, use: Side) => Promise<Decision>,
): ConflictCard {
  const asked = new Set<string>()
  let open: StatusConflict[] = []
  let shown = false
  let busy = false

  const show = (conflicts: StatusConflict[], problems: string[] = []) => {
    if (conflicts.length === 0 && problems.length === 0) return hide()
    open = conflicts
    shown = true
    render(conflictCardHtml(conflicts, problems))
  }
  const hide = () => {
    open = []
    if (shown) render(null)
    shown = false
  }

  return {
    get busy() { return busy },
    update(conflicts) {
      const isNew = hasNewConflict(conflicts, asked)
      if (!shown && !isNew) return
      // Redrawing would lose the scroll position and keyboard focus.
      if (shown && JSON.stringify(conflicts) === JSON.stringify(open)) return
      show(conflicts)
    },
    askedElsewhere(conflicts) { hasNewConflict(conflicts, asked) },
    async choose(pageName, use) {
      if (busy) return
      busy = true
      try {
        const settled = new Set<string>()
        const problems: string[] = []
        for (const c of open.filter((o) => pageName === undefined || o.pageName === pageName)) {
          const result = await decide(c, use)
          if (result.settled) settled.add(c.pageName)
          if (result.problem) problems.push(result.message)
        }
        // Closed meanwhile, e.g. because the graph was switched.
        if (shown) show(open.filter((c) => !settled.has(c.pageName)), problems)
      } finally {
        busy = false
      }
    },
    drop(pageName) {
      if (open.some((c) => c.pageName === pageName)) show(open.filter((c) => c.pageName !== pageName))
    },
    hide,
  }
}

/**
 * Styles for the question itself, wherever it is shown. Fills and lines are
 * tints of the text colour, so they fit any theme, light or dark. Logseq and
 * themes style bare buttons, hence the class pairs and !important.
 */
export const QUESTION_STYLE = `
[data-injected-ui$="--${CARD_KEY}"], .skh-conflicts {
  --skh-tint: color-mix(in srgb, currentColor 7%, transparent);
  --skh-tint-strong: color-mix(in srgb, currentColor 13%, transparent);
  --skh-accent: var(--ls-active-primary-color, var(--ls-link-text-color, #3584e4));
}
.skh-card-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.skh-card-title { font-size: 15px; font-weight: 700; }
.skh-card-head .skh-card-close {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  margin: -4px -4px -4px 8px;
  padding: 0;
  border: 0 !important;
  border-radius: 50%;
  background: var(--skh-tint) !important;
  color: inherit;
  cursor: pointer;
}
.skh-card-problems {
  max-height: 90px;
  overflow-y: auto;
  flex-shrink: 0;
  margin-bottom: 10px;
  padding: 8px 10px;
  border-radius: 9px;
  background: var(--skh-tint);
  font-size: 12.5px;
  overflow-wrap: anywhere;
}
.skh-card-problems:has(+ .skh-card-books:empty) { margin-bottom: 0; }
.skh-card-books { overflow-y: auto; min-height: 0; scrollbar-width: thin; scrollbar-color: var(--skh-tint-strong) transparent; }
.skh-card-book + .skh-card-book { margin-top: 14px; }
.skh-card-name {
  margin-bottom: 6px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.skh-card-options { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.skh-card-options .skh-card-option {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  min-width: 0;
  height: auto;
  padding: 8px 12px;
  border: 0 !important;
  border-radius: 10px;
  background: var(--skh-tint) !important;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.skh-card-source { font-size: 12px; opacity: 0.7; }
.skh-card-status { display: flex; align-items: center; gap: 6px; font-size: 14px; font-weight: 600; }
.skh-card-status .skh-card-icon { color: var(--skh-accent); flex-shrink: 0; }
.skh-card-all {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--skh-tint-strong);
  font-size: 13px;
}
.skh-card-all span { flex: 1; opacity: 0.7; }
.skh-card-all .skh-card-all-btn {
  height: auto;
  padding: 5px 12px;
  border: 0 !important;
  border-radius: 8px;
  background: var(--skh-tint) !important;
  color: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}
.skh-card-head .skh-card-close:hover, .skh-card-options .skh-card-option:hover, .skh-card-all .skh-card-all-btn:hover {
  background: var(--skh-tint-strong) !important;
}
.skh-card-options .skh-card-option:active, .skh-card-all .skh-card-all-btn:active { transform: scale(0.98); }
.skh-card-close:focus-visible, .skh-card-option:focus-visible, .skh-card-all-btn:focus-visible {
  outline: 2px solid var(--skh-accent) !important;
  outline-offset: 1px;
}
`

/** Styles for the card in Logseq's page, where the theme's variables apply. */
export const CARD_STYLE = `${QUESTION_STYLE}
[data-injected-ui$="--${CARD_KEY}"] {
  position: fixed;
  right: 20px;
  bottom: 64px;
  z-index: 90;
  box-sizing: border-box;
  width: 320px;
  max-width: calc(100vw - 40px);
  max-height: min(440px, calc(100vh - 140px));
  display: flex;
  flex-direction: column;
  padding: 14px;
  border-radius: 14px;
  background: var(--ls-secondary-background-color, #fff);
  color: var(--ls-primary-text-color, #1c1c1e);
  box-shadow: 0 0 0 1px color-mix(in srgb, currentColor 10%, transparent), 0 2px 6px rgba(0, 0, 0, 0.12), 0 12px 32px rgba(0, 0, 0, 0.24);
  font-size: 14px;
  line-height: 1.35;
  animation: skh-card-in 180ms ease-out;
}
html[data-theme="dark"] [data-injected-ui$="--${CARD_KEY}"] {
  background: color-mix(in srgb, var(--ls-secondary-background-color, #222) 93%, white);
}
@keyframes skh-card-in { from { opacity: 0; transform: translateY(8px); } }
@media (prefers-reduced-motion: reduce) { [data-injected-ui$="--${CARD_KEY}"] { animation: none; } }
`
