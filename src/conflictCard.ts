/**
 * The card in Logseq's bottom-right corner that asks about reading-status
 * conflicts found by an automatic sync. It lives in Logseq's own page, not in
 * the plugin's iframe, so it can't use DOM calls: every change is new HTML
 * handed to `render`, and clicks come back through `logseq.provideModel`.
 */
import { esc } from './html'
import { STATUS_LABEL, StatusConflict, hasNewConflict } from './status'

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

function choices(forWhat: string, pageName?: string): string {
  const book = pageName === undefined ? '' : ` data-book="${esc(pageName)}"`
  const button = (use: Side, label: string) =>
    `<button type="button" class="skh-card-btn" data-on-click="skhCardChoose" data-use="${use}"${book}` +
    ` aria-label="${label} status for ${esc(forWhat)}">${label}</button>`
  return `<div class="skh-card-actions">${button('logseq', "Keep Logseq's")}${button('koreader', "Use KOReader's")}</div>`
}

/** The card's HTML. Page names come from book files, so everything is escaped. */
export function conflictCardHtml(conflicts: StatusConflict[], problems: string[]): string {
  const n = conflicts.length
  const title = n === 0
    ? 'Reading status'
    : `${n} book${n === 1 ? ' has' : 's have'} a different status in KOReader`
  const books = conflicts.map((c) => `
    <div class="skh-card-book">
      <div class="skh-card-name">${esc(c.pageName)}</div>
      <div class="skh-card-muted">Logseq: ${STATUS_LABEL[c.current]} · KOReader: ${STATUS_LABEL[c.device]}</div>
      ${choices(c.pageName, c.pageName)}
    </div>`).join('')
  const all = n > 1 ? `<div class="skh-card-all"><div>For all books</div>${choices('all books')}</div>` : ''
  const later = n > 0
    ? '<button type="button" class="skh-card-later" data-on-click="skhCardClose">Decide later</button>'
    : ''
  return `
    <div class="skh-card-head">
      <div class="skh-card-title">${title}</div>
      <button type="button" class="skh-card-close" data-on-click="skhCardClose" aria-label="Close">✕</button>
    </div>
    <div class="skh-card-problems" role="status">${problems.map((p) => `<div>${esc(p)}</div>`).join('')}</div>
    <div class="skh-card-books">${books}</div>
    ${all}
    ${later}`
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

/** Styles for Logseq's page. Logseq's theme variables apply there directly. */
export const CARD_STYLE = `
[data-injected-ui$="--${CARD_KEY}"] {
  position: fixed;
  right: 20px;
  bottom: 64px;
  z-index: 90;
  box-sizing: border-box;
  width: 340px;
  max-width: calc(100vw - 40px);
  max-height: min(420px, calc(100vh - 140px));
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px;
  border: 1px solid var(--ls-border-color, #d8d8d8);
  border-radius: 10px;
  background: var(--ls-primary-background-color, #fff);
  color: var(--ls-primary-text-color, #1c1c1e);
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.22);
  font-size: 14px;
  line-height: 1.4;
}
.skh-card-head { display: flex; align-items: flex-start; gap: 8px; }
.skh-card-title { flex: 1; font-weight: 600; }
.skh-card-books { overflow-y: auto; min-height: 0; }
.skh-card-book + .skh-card-book { margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--ls-border-color, #d8d8d8); }
.skh-card-name { font-weight: 500; overflow-wrap: anywhere; }
.skh-card-muted { font-size: 12px; opacity: 0.75; }
.skh-card-problems { max-height: 90px; overflow-y: auto; flex-shrink: 0; font-size: 12px; overflow-wrap: anywhere; }
.skh-card-problems:empty { display: none; }
.skh-card-actions { display: flex; gap: 6px; margin-top: 6px; }
.skh-card-all { padding-top: 8px; border-top: 1px solid var(--ls-border-color, #d8d8d8); }
.skh-card-btn {
  flex: 1;
  padding: 5px 8px;
  border: 1px solid var(--ls-border-color, #d8d8d8) !important;
  border-radius: 6px;
  background: var(--ls-secondary-background-color, #f7f7f7) !important;
  color: inherit;
  font-size: 13px;
  cursor: pointer;
}
.skh-card-btn:hover { background: var(--ls-quaternary-background-color, #e4e4e4) !important; }
.skh-card-close { padding: 0 4px; opacity: 0.7; cursor: pointer; }
.skh-card-close:hover { opacity: 1; }
.skh-card-later { align-self: flex-end; font-size: 13px; color: var(--ls-link-text-color, #2563eb); cursor: pointer; }
.skh-card-later:hover { text-decoration: underline; }
.skh-card-btn:focus-visible, .skh-card-close:focus-visible, .skh-card-later:focus-visible {
  outline: 2px solid var(--ls-link-text-color, #2563eb);
  outline-offset: 1px;
}
`
