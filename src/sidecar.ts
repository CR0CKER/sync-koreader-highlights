import { parse as luaparse } from 'luaparse'
import { DeviceStatus, mapKoreaderStatus } from './status'

export interface KoreaderHighlight {
  /** Highlight text. May be empty for page bookmarks. */
  text: string
  /** Personal note attached to the highlight, if any. */
  note?: string
  page?: number | string
  chapter?: string
  /** ISO-ish KOReader datetime: "YYYY-MM-DD HH:MM:SS" (local time on device). */
  datetime?: string
  /** When KOReader has edited the highlight after creation. */
  datetimeUpdated?: string
  /** Stable-ish per-highlight key derived from KOReader fields, used for dedup. */
  id: string
}

export interface KoreaderSidecar {
  title: string
  /** Each entry is one author. KOReader separates authors with "\n" in the
   *  raw Lua string; individual author names may themselves contain commas
   *  ("Last, First"), so callers must not naively split on commas. */
  authors?: string[]
  language?: string
  description?: string
  /** Tag-like values from the source file (EPUB <dc:subject> or PDF
   *  Keywords). Each entry is one tag. KOReader/Calibre separate them
   *  with `;` or `,` in the raw doc_props string. */
  keywords?: string[]
  /** Series name (e.g. "Foundation Trilogy") if the source file
   *  carried <calibre:series> or equivalent. */
  series?: string
  /**
   * KOReader's content-derived fingerprint. Stable across file moves and Calibre id changes.
   * Falls back to docPath when absent on legacy sidecars.
   */
  partialMd5?: string
  /** Identifies the book when there is no partialMd5; see sidecarKey. */
  metaKey: string
  /** Absolute path KOReader thinks the document lives at. */
  docPath?: string
  /** Reading / On hold / Finished, as set on the device. */
  readingStatus?: DeviceStatus
  highlights: KoreaderHighlight[]
}

/** Walk a FileSystemDirectoryHandle yielding `metadata.*.lua` file handles. */
export async function* walkSidecars(handle: any): AsyncGenerator<any> {
  if (handle.kind === 'file') {
    if (handle.name && /metadata\..+\.lua$/i.test(handle.name)) {
      yield handle
    }
    return
  }
  if (handle.kind === 'directory') {
    for await (const child of handle.values()) {
      yield* walkSidecars(child)
    }
  }
}

/**
 * Parse a Lua sidecar text into a typed object. Returns null when the sidecar
 * is a stub (e.g. opened-but-never-annotated; doc_props missing/empty).
 */
export function parseSidecar(text: string): KoreaderSidecar | null {
  let raw: any
  try {
    raw = luaToObject(text)
  } catch (e) {
    console.warn('sync-koreader-highlights: lua parse failure', e)
    return null
  }

  const docProps = raw?.doc_props
  if (!docProps || typeof docProps !== 'object' || Object.keys(docProps).length === 0) {
    return null
  }

  const title = textOrUndefined(docProps.title)
  if (!title) return null

  const highlights = extractHighlights(raw)

  return {
    title,
    authors: splitList(docProps.authors, /\n+/),
    language: textOrUndefined(docProps.language),
    description: textOrUndefined(docProps.description),
    // KOReader separates tags with newlines, EPUB/PDF metadata also with ; or ,
    keywords: splitList(docProps.keywords ?? docProps.subject, /[;,\n]+/),
    series: textOrUndefined(docProps.series),
    partialMd5: textOrUndefined(raw.partial_md5_checksum),
    metaKey: deriveMetaKey(docProps),
    docPath: textOrUndefined(raw.doc_path),
    readingStatus: mapKoreaderStatus(raw.summary?.status),
    highlights,
  }
}

const LUA_ESCAPES: Record<string, string> = {
  a: '\x07', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v',
}

/**
 * Decode the escapes in a quoted Lua string (without its quotes). KOReader
 * writes `\"`, `\\`, a backslash before a line break, and `\13`-style codes for
 * control characters. Numeric codes are UTF-8 bytes. Line breaks become `\n`.
 */
export function unescapeLua(raw: string): string {
  return raw
    .replace(
      /((?:\\(?:\d{1,3}|x[0-9a-fA-F]{2}))+)|\\z\s*|\\u\{([0-9a-fA-F]+)\}|\\([^])/g,
      (match: string, bytes?: string, codePoint?: string, char?: string) => {
        if (bytes) {
          const codes = bytes.split('\\').slice(1).map((c) => (c[0] === 'x' ? parseInt(c.slice(1), 16) : Number(c)))
          return new TextDecoder().decode(new Uint8Array(codes))
        }
        if (codePoint) return String.fromCodePoint(parseInt(codePoint, 16))
        return match.startsWith('\\z') ? '' : LUA_ESCAPES[char!] ?? char!
      },
    )
    .replace(/\r\n?/g, '\n')
}

/** Split a string holding several authors or tags. */
function splitList(value: any, separator: RegExp): string[] | undefined {
  const parts = (textOrUndefined(value) ?? '')
    .split(separator)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
  return parts.length > 0 ? parts : undefined
}

/** A string from the sidecar as plain text; undefined when blank or not a string. */
function textOrUndefined(value: any): string | undefined {
  if (typeof value !== 'string') return undefined
  return unescapeLua(value).trim() || undefined
}

function extractHighlights(raw: any): KoreaderHighlight[] {
  const out: KoreaderHighlight[] = []

  // Modern KOReader: top-level `annotations` array, each with text/note/datetime/pageno/chapter/pos0/pos1.
  const annotations = raw.annotations
  if (Array.isArray(annotations)) {
    for (const a of annotations) {
      if (!a) continue
      out.push({
        text: isRibbonBookmark(a) ? '' : textOrUndefined(a.text) ?? '',
        note: textOrUndefined(a.note),
        page: a.pageno ?? a.page,
        chapter: textOrUndefined(a.chapter),
        datetime: textOrUndefined(a.datetime),
        datetimeUpdated: textOrUndefined(a.datetime_updated),
        id: deriveHighlightId(a),
      })
    }
    return out
  }

  // Legacy: `bookmarks` array with notes/text fields.
  const bookmarks = raw.bookmarks
  if (Array.isArray(bookmarks)) {
    for (const b of bookmarks) {
      if (!b) continue
      out.push({
        text: isRibbonBookmark(b) ? '' : textOrUndefined(b.text) ?? '',
        note: undefined,
        page: b.page,
        chapter: textOrUndefined(b.chapter),
        datetime: textOrUndefined(b.datetime),
        id: deriveHighlightId(b),
      })
    }
  }
  return out
}

/**
 * KOReader's ribbon page-bookmarks live alongside text highlights in
 * the `annotations` (modern) and `bookmarks` (legacy) arrays. They have
 * no `pos0`/`pos1` selection range and no `drawer` (highlight style) —
 * KOReader's own test for a page bookmark is `not item.drawer` — and
 * KOReader auto-fills `text` with "in <chapter>" so the row renders as
 * something in its own UI. We detect the shape and discard the auto-text
 * so the renderer's "empty text → page bookmark" path can produce
 * `> Bookmarked`.
 */
function isRibbonBookmark(a: any): boolean {
  return !hasPosition(a?.pos0) && !hasPosition(a?.pos1) && !textOrUndefined(a?.drawer)
}

/**
 * A selection position: an xpointer string in reflowable documents
 * (EPUB), a `{ page, x, y, zoom, rotation }` table in paged ones (PDF, DjVu).
 */
function hasPosition(pos: any): boolean {
  return textOrUndefined(pos) !== undefined || (typeof pos === 'object' && pos !== null)
}

/** A position as a stable string: the xpointer, or the table's page and coordinates. */
function positionKey(pos: any): any {
  if (typeof pos !== 'object' || pos === null) return pos
  return [pos.page, pos.x, pos.y].join(':')
}

function deriveHighlightId(a: any): string {
  // Compose a stable per-highlight key. KOReader doesn't ship a UUID, but
  // the (datetime, pos0, pos1) tuple is unique within a sidecar; falling back
  // to the highlight text covers older bookmark-style entries.
  // The strings stay escaped: earlier versions saved the ids that way, and a
  // changed id makes the next sync rebuild the page's highlights section.
  const parts = [a.datetime, positionKey(a.pos0), positionKey(a.pos1), a.notes, a.text]
    .filter((p) => p !== undefined && p !== null && p !== '')
    .map(String)
  return parts.join('|') || crypto.randomUUID()
}

/**
 * Convert a Lua return-table source into a JS object via luaparse.
 * Handles nested tables and array-style sequences.
 *
 * Strings stay as written in the file, escapes included, because saved ids
 * contain them. Read text with `textOrUndefined` or `unescapeLua`.
 */
function luaToObject(text: string): any {
  const ast = luaparse(text, {
    comments: false,
    locations: false,
    ranges: false,
    luaVersion: 'LuaJIT',
  })
  const ret = (ast.body[0] as any)?.arguments?.[0]
  if (!ret || ret.type !== 'TableConstructorExpression') {
    return {}
  }
  return readTable(ret)
}

function readTable(node: any): any {
  const fields = node.fields ?? []
  if (fields.length === 0) return {}

  // Implicit-sequence form: `{ a, b, c }` → fields are all TableValue.
  const allArrayStyle = fields.every((f: any) => f.type === 'TableValue')
  if (allArrayStyle) {
    return fields.map((f: any) => readValue(f.value))
  }

  // Read into a keyed object first, then convert to an array if the kept
  // keys are 1..N integers (KOReader writes annotations as
  // `["1"] = {…}, ["2"] = {…}`, which is a sequence semantically but
  // doesn't show up as Lua's implicit-sequence parse shape).
  const obj: Record<string, any> = {}
  for (const f of fields) {
    const key = readKey(f)
    if (key === undefined) continue
    if (key === 'stats') continue
    obj[String(key)] = readValue(f.value)
  }
  const keys = Object.keys(obj)
  if (keys.length > 0 && keys.every((k) => /^\d+$/.test(k))) {
    const intKeys = keys.map(Number).sort((a, b) => a - b)
    if (intKeys[0] === 1 && intKeys[intKeys.length - 1] === intKeys.length) {
      return intKeys.map((i) => obj[String(i)])
    }
  }
  return obj
}

function readKey(f: any): string | number | undefined {
  if (f.type === 'TableKeyString') return f.key.name
  if (f.type === 'TableKey') {
    const k = f.key
    if (k.type === 'StringLiteral') return stripQuotes(k.raw)
    if (k.type === 'NumericLiteral') return k.value
  }
  return undefined
}

function readValue(v: any): any {
  if (!v) return undefined
  // luaparse only fills `value` when told how the file's bytes were decoded, and
  // has no mode for UTF-8, so take the source text.
  if (v.type === 'StringLiteral') return stripQuotes(v.raw)
  if (v.type === 'NumericLiteral') return v.value
  if (v.type === 'BooleanLiteral') return v.value
  if (v.type === 'NilLiteral') return undefined
  if (v.type === 'TableConstructorExpression') return readTable(v)
  if (v.type === 'UnaryExpression' && v.operator === '-' && v.argument?.type === 'NumericLiteral') {
    return -v.argument.value
  }
  return undefined
}

function stripQuotes(raw: string): string {
  if (typeof raw !== 'string') return raw
  if (raw.length >= 2 && (raw.startsWith('"') || raw.startsWith("'")) && raw.endsWith(raw[0])) {
    return raw.slice(1, -1)
  }
  return raw
}

/** Author and title, still escaped: saved keys look like that (see luaToObject). */
function deriveMetaKey(docProps: any): string {
  const authors = String(docProps.authors ?? '').split(/\\?\n/).map((s) => s.trim()).filter(Boolean)
  return `meta:${authors}|||${String(docProps.title).trim()}`
}

/** Sidecar key used for dedup in `bookIdsMap`. Stable across file moves when md5 is present. */
export function sidecarKey(sidecar: KoreaderSidecar): string {
  return sidecar.partialMd5 ? `md5:${sidecar.partialMd5}` : sidecar.metaKey
}
