# Live-test fixture

Made-up data for [`scripts/live-sync.mjs`](../live-sync.mjs): a KOReader
library (`books/`) and a small Logseq graph (`graph/`). Nothing here comes
from a real library or graph.

| Book | What it exercises |
|---|---|
| The Lantern Archive: A Novel | new page; colon in the title; series, keywords, a note; a ribbon bookmark |
| The Odyssey | a page with that name already exists; the user's note on it must survive |
| Field Notes (PDF) | PDF positions as page-coordinate tables (#24) |
| Slow Reading/Fast Thinking | the graph has `Slow Reading, Fast Thinking`; since #45 the highlights go onto that page (v0.1.8 and earlier made a second page) |
| The "Quiet" Hour | quotes, a backslash and a line break in the title, highlight, note and chapter; must land on the existing page, without stray backslashes, and set it to reading |
| Unopened | a stub sidecar with no `doc_props`; skipped |

Reading status. These books have no highlights; "record" is `koreader-status::`:

| Book | Page before | KOReader | Page after |
|---|---|---|---|
| The Quiet Ledger | to-read, no record | Reading | reading |
| Paper Boats (page-level properties) | to-read, no record | On hold | on-hold |
| Harbour Lights | on-hold, record on-hold | Reading | reading |
| Once More | read, record read | Reading | reading |
| Kept by Hand | read, record reading | Reading | unchanged |
| Split Opinion | read, no record | Reading | conflict: the setting decides |
| Two Minds | on-hold, record reading | Finished | conflict: the setting decides |
| Two Formats (EPUB and PDF) | to-read, no record | Reading and Finished | read |
| No Status Here | no `status::` | Finished | unchanged |
| Not in the Graph | no page | Finished | no page made |

Each sidecar has its own `partial_md5_checksum`, so the plugin tells the
books apart. To cover a new case, add a book folder with a
`<name>.sdr/metadata.<ext>.lua` sidecar, and a page under `graph/` if it
needs one.
