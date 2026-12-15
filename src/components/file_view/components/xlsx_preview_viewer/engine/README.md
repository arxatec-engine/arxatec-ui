# Arxatec XLSX core

Private, portable workbook engine shared by the browser worker and Lawyer Service.
The source of truth is this directory in arxatec-ui; Service consumes its reviewed
vendor tarball, not a second implementation. Build with `pnpm xlsx:build` from
the library root and pack this directory. The package exposes ESM and CommonJS
with declarations; production dependencies are declared in its own manifest.
Node 22.12 or newer is required; Service and CI use Node 24.

## Contract

```ts
import { openSpreadsheet } from "@arxatec/xlsx-core";

const engine = await openSpreadsheet(bytes);
try {
  const sheet = engine.sheets[0];
  const operation = engine.prepareOperation({
    kind: "cell",
    address: engine.address(sheet.id, 1, 1),
    input: "=SUM(C2:C4)",
  });
  engine.apply({ id: crypto.randomUUID(), operations: [operation] });
  await engine.calculate();
  const saved = await engine.export();
} finally {
  engine.destroy();
}
```

`prepareOperation` captures identities and formula references at the time an
intent is created. Keep that operation unchanged through retries and remote
structural changes. Cells use stable sheet, row and column IDs; ranges carry
endpoint anchors, paste carries each destination ID, pivots carry field IDs and
sort carries its column ID. A deleted target rejects the transaction.
`apply` is atomic, validates aggregate work and deduplicates transaction IDs.
Mutation and calculation share one workbook checkpoint/journal restoration path.
Reusing an ID with different content fails. Calculation is explicit and separate
from mutation so Service's interactive lane can validate without recalculating.

`captureView()` returns a complete projection after structural changes and cell
patches otherwise. This projection cannot replace the native workbook. `snapshot`
and `restoreSpreadsheet` replay the source and accepted transactions; native
exports also carry identity metadata. An application that removes this custom
metadata can still reopen the standard OOXML objects with newly assigned IDs.

`confirm` replaces a local transaction's calculation context with the canonical
server context. Replay uses the accepted timestamp, seed and UTC time zone for
supported volatile functions. `export({ calculate: false })` is a recovery copy:
it keeps the last successful pivot report/cache if current source growth would
overwrite another cell. It does not claim that pending calculation succeeded.

## Implementation and supported scope

| Directory  | Responsibility                                                    |
| ---------- | ----------------------------------------------------------------- |
| `domain`   | Portable types, validation, resource budgets and protocol         |
| `workbook` | Identity, transactional journal, workbook state and view patches  |
| `commands` | Cell, sheet, axis, object and range intent operations             |
| `formulas` | Formula reference transformations and headless Univer runtime     |
| `charts`   | Six supported native chart types and their source caches          |
| `pivots`   | Aggregation, output ownership, native caches and recovery reports |
| `package`  | Bounded ZIP/XML import, native OOXML objects and preserved parts  |

ExcelJS owns the workbook representation, Univer provides formula calculation,
and the Arxatec layer owns stable commands, replay, browser views and native
chart/pivot serialization. The engine imports no React, HTTP client or user
authentication. Some dependencies have optional React peers transitively.

Supported native charts are column, bar, line, pie, area and scatter with
contiguous rectangular sources. Pivots support row/column groups, multiple
sum/count/average/min/max measures and value-list filters. PNG/JPEG images,
hyperlinks, named references, hidden sheets, basic formatting, safe merges,
sort, dimensions and sheet creation/duplication/reordering are supported.
Data connections and query tables remain opaque and are not refreshed. Native
structured tables are rejected before editing because their criteria and structural
references cannot yet be preserved; this does not reject supported pivot tables.

The owned `NativeWorkbook` adapter includes empty row visibility, outline and style
metadata in the workbook model without adding height or cells. Journal rollback,
duplication and export consume that same model. It wraps only the instances the
engine creates and leaves ExcelJS prototypes unchanged. Export uses its own workbook
snapshot before awaiting ZIP work so concurrent edits cannot change its native caches.

Unsupported protection, macros, embedded objects, VML, slicers/timelines,
advanced pivot filters/grouping, native structured tables, unsupported chart layouts and native autofilter
criteria reject editing. Empty autofilter ranges and frozen view metadata are
preserved, including structural shifts. Browser filtering and frozen-pane
rendering are not implemented by the grid. This is not full Microsoft Excel
feature or visual compatibility.

## Bounds and verification

The core bounds input to 20 MiB, ZIP expansion to 64 MiB, each part to 8 MiB and
2,000 entries. A workbook has at most 50 sheets, 20,000 rows, 512 columns and
100,000 initialized cells including styled empty cells. Transactions have at most
1,000 operations and an aggregate 100,000-cell budget. Pivot source rectangles
share another 100,000-cell budget. Each object category has at most 100 objects;
each PNG/JPEG is at most 5 MiB, 16 million pixels and 16,384 pixels per side.
Exported images share at most 40 distinct parts and 32 MiB of bytes, independent
of the 100 placements. Imported packages count every original media part,
including unreferenced ones. A replacement transaction can release and add a part
atomically. History media remain available for replay until checkpoint rebasing.
Displayed object dimensions are bounded separately. Service can apply stricter
upload and extraction limits before this engine runs.

The UI runs `engine/test/{workbook,roundtrip,convergence}.test.ts` and
`engine/test/media_budget.test.ts`,
`worker/session.test.ts` in JSDOM and Node. They check atomic rollback,
idempotence, structural intent, formula replay, native relationships and pivot
recovery. Platform's synthetic core/LibreOffice fixtures independently inspect
ZIP CRCs, native objects and recalculated caches. Those checks do not certify
universal Excel fidelity or production throughput.

## Compatibility profiles and external calculation

`inspectSpreadsheetCapabilities` reports package profiles; full opening also
validates the native model and objects. Corruption and resource limits remain
errors. `SpreadsheetFeatureError` carries a closed capability report without
paths, URLs, XML or cell contents. New support belongs in a compiled profile
with inspection, operation policy and preservation hooks. Profiles never fetch
code or external resources.

The location profile admits only workbook-level MC Choice blocks containing
Microsoft `absPath`. Namespace aliases and multiple siblings keep their bindings
and relative position. Unknown Choice/Fallback content remains unsupported.

External links preserve ordered externalReferences, remapped relationship IDs,
externalBook parts/relationships/content types and every original defined name
with its attributes and sheet scope. Targets remain opaque and are never opened.
Names stay outside ExcelJS's lossy name model. Formulas depending on those names,
links or downstream references retain typed cached results and expose
`cached_external` and pending status. Missing results remain missing. Dynamic or
3D dependencies use conservative freezing; independent local formulas can still
calculate. This status survives replay/export/reopen and is separate from
calculation progress/errors, durable ACK and checkpoint materialization.

Opaque name expressions/extensions, formula sort/duplication and transitions of
existing formulas into externally pending calculation are rejected atomically
where deterministic replay cannot be guaranteed. Safe local edits and isolated
new external formulas remain available. Cached external values cannot regenerate
chart/pivot reports until their calculation is supported. Rejections prevent
browser-only intermediate results from differing after Service replay.

The drawing profile preserves simple native shape/picture groups, including
stacking order, IDs, crop, offsets and image relationships. It checks the native
objects against identity metadata and does not resurrect orphan images. Shapes
are retained in downloads but are not drawn or edited by the grid; a visible
notice explains this. Supported original pictures can move within their sheet,
resize, change description/media and be removed. The profile preserves native
one/two-cell anchors and editAs, crop, offsets, unaffected properties and stacking
order. Native XML supersedes old placeholder dimensions in metadata. Ambiguous
identity, rotation/mirroring and cross-sheet picture moves remain protected.
The optional `requireExisting: true` on image set/remove rejects a missing object
even after checkpoint rebasing; legacy upsert remains available without it. New
offsets/crop serialize to standard drawing parts without depending on metadata.
Private core 0.1.4 permits within-cell offset changes on supported source pictures;
movement and corner resizing update the native markers and transform together.
Unchanged properties, crop and neighboring shapes remain intact. A move without
a physical change need not create an operation in the browser.
Geometry uses the grid's declared metrics, including hidden axes and its minimum
displayed size; exact native font metrics are not certified.
Transforming affected axes/dimensions, changing sheets, and adding charts to those
drawings is rejected. Unsupported
groups, dynamic shapes and ambiguous relationships remain blocked.
