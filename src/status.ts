/**
 * Reading status: how KOReader's Reading / On hold / Finished maps to the
 * `status::` property the Reading List plugin uses, and which side counts
 * when the two differ. Pure functions only; sync.ts does the graph work.
 */

/** A `status::` value that KOReader can set. */
export type DeviceStatus = 'reading' | 'on-hold' | 'read'
/** Any `status::` value the Reading List plugin recognises. */
export type PageStatus = 'to-read' | DeviceStatus

export const STATUS_PROPERTY = 'status'
/** KOReader's status when the sync last handled it, kept next to `status::`.
 *  On the page rather than in the settings, so every computer sees it. */
export const RECORD_PROPERTY = 'koreader-status'

export const STATUS_LABEL: Record<PageStatus, string> = {
  'to-read': 'To Read',
  reading: 'Reading',
  'on-hold': 'On Hold',
  read: 'Read',
}

/** KOReader's `summary.status` as a `status::` value. */
export function mapKoreaderStatus(raw: unknown): DeviceStatus | undefined {
  switch (raw) {
    case 'reading': return 'reading'
    case 'abandoned': return 'on-hold'
    case 'complete': return 'read'
    default: return undefined
  }
}

/** A `status::` property value, if it's one the Reading List recognises. */
export function parsePageStatus(value: unknown): PageStatus | undefined {
  const s = String(value ?? '').trim().toLowerCase()
  return Object.prototype.hasOwnProperty.call(STATUS_LABEL, s) ? (s as PageStatus) : undefined
}

/**
 * Decide what a sync does with one book.
 *  - `keep`: they agree, or KOReader hasn't changed since the record.
 *  - `apply`: only KOReader changed, or the book was still to-read at first sync.
 *  - `conflict`: both changed, or they disagree at first sync.
 */
export function resolveStatus(
  current: PageStatus,
  device: DeviceStatus,
  recorded: PageStatus | undefined,
): 'apply' | 'keep' | 'conflict' {
  if (current === device || device === recorded) return 'keep'
  if (current === (recorded ?? 'to-read')) return 'apply'
  return 'conflict'
}

const RANK: DeviceStatus[] = ['reading', 'on-hold', 'read']

/** One status for a book with several sidecars, e.g. an EPUB and a PDF. */
export function combineStatuses(a: DeviceStatus, b: DeviceStatus): DeviceStatus {
  return RANK.indexOf(a) >= RANK.indexOf(b) ? a : b
}

/** A book whose status differs in KOReader and Logseq, waiting for the user. */
export interface StatusConflict {
  pageName: string
  current: PageStatus
  device: DeviceStatus
}

/**
 * Whether any of these conflicts isn't in `seen` yet. Afterwards `seen` holds
 * exactly these, so one that goes away and comes back counts as new. Keeps
 * automatic syncs from repeating a question the user has already had.
 */
export function hasNewConflict(conflicts: StatusConflict[], seen: Set<string>): boolean {
  const keys = conflicts.map((c) => JSON.stringify([c.pageName, c.current, c.device]))
  const isNew = keys.some((k) => !seen.has(k))
  seen.clear()
  for (const k of keys) seen.add(k)
  return isNew
}

export type ConflictPolicy = 'ask' | 'koreader' | 'logseq'

/** Choices of the `statusConflict` setting; the first is the default. */
export const CONFLICT_CHOICES = ['Ask me', "Use KOReader's status", "Keep Logseq's status"]

export function conflictPolicy(setting: unknown): ConflictPolicy {
  if (setting === CONFLICT_CHOICES[1]) return 'koreader'
  if (setting === CONFLICT_CHOICES[2]) return 'logseq'
  return 'ask'
}

/** Where a book's `status::` lives, and what it says. */
export interface StatusTarget {
  /** Everything to write. Logseq keeps page-level properties twice: on the
   *  page's first block, which it saves to the file, and on the page itself,
   *  which the Reading List grid reads. Writing one doesn't update the other. */
  uuids: string[]
  status: PageStatus
  recorded: PageStatus | undefined
}

/**
 * Find a book page's status: on a top-level block (the Reading List's
 * properties block sits below the cover) or in the page's own properties.
 */
export function findStatusTarget(blocks: any[], page: any): StatusTarget | undefined {
  for (const entity of [...blocks, page]) {
    const props = entity?.properties
    const status = parsePageStatus(props?.[STATUS_PROPERTY])
    if (!status) continue
    // Logseq's plugin API camel-cases property names in some results.
    const recorded = parsePageStatus(props[RECORD_PROPERTY] ?? props.koreaderStatus)
    const isPageLevel = entity !== page && page && (entity.preBlock || entity['preBlock?'])
    return { uuids: isPageLevel ? [entity.uuid, page.uuid] : [entity.uuid], status, recorded }
  }
  return undefined
}
