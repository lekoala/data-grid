# Changelog

Notable changes to data-grid are documented here.

This changelog starts with the 3.x series. Earlier releases are intentionally
not documented.

## [3.14.0] - 2027-01-02

### Changed

- Generic text and number filters now use the translated `filterColumn` label (`Filter…`) as their placeholder, so
  the filter row is discoverable without repeating column titles. `date` (`YYYY-MM-DD`) and percent (`%`) filters
  keep their contract placeholders. A column can still override `filterPlaceholder`; setting it to an empty string
  restores the previous minimal presentation, including the I-beam affordance.

### Removed

- `fixPage()`, an undocumented method that corrected the page while rendering. Only a response corrects it now; use
  `setQuery({ page })` to change page.

### Fixed

- Only a response corrects an out-of-range page. Rendering did it too, before any total was known, and reset the
  query to page 1: a page set while the initial load was in flight showed its rows under page 1, `loading="lazy"`
  ignored the page of `initialQuery`, and a failed first load lost it for the retry.
- The results range is no longer inverted ("61–50 of 50") while a page past the end loads, or after it fails.
- A reopened panel (filters, column menu, row actions, multi-select) is no longer measured under the height limit of
  its previous opening, which could keep it squeezed on one side while the other had room.
- Updated the runtime dependency on `@lekoala/floating` to `^0.3.2`: a size change right after opening is no longer
  missed, and an anchor under a CSS `scale()` no longer flips a panel for a rounding error.
- The package no longer ships type declarations of removed modules: `bun run types` empties `dist/types` first.

## [3.13.0] - 2026-12-23

### Changed

- **Breaking DOM change:** the topbar is detached from the table card. `.dg-topbar` is now a direct child of
  `<data-grid>`, right before `.dg-frame`, with no surface, border or inline padding of its own; `.dg-frame` holds
  only `.dg-scroll` and `.dg-footer`. Class names and zones are unchanged. Retarget `.dg-frame > .dg-topbar`
  selectors to `data-grid > .dg-topbar`. Overrides that removed the frame chrome to fake a detached toolbar can go.
- The search field starts at 8rem next to the other topbar controls and grows up to 24rem, so a narrow grid keeps
  it on the same row more often. When it does not fit, it takes its own row whole.
- The compact footer applies to every grid through container queries: first / last page buttons are hidden below
  about 22rem, and the results window folds back to the page-size value below about 19rem. It no longer needs the
  `responsive` plugin, which drops its footer measurement. Browsers before container queries (the documented JS
  floor) ignore the queries: the footer keeps its controls and wraps.
- Chips are editable filter by filter: a chip opens the panel only when a control can represent its state. A
  programmatic filter the controls cannot show (`neq` on a select, a field without a filterable column) stays
  removable, not editable. With the filter row, a filter keeps its chip until the rendered control can actually
  show it: a response may add the option without the built select being rebuilt. "Clear filters" still appears only
  with more than one active filter.
- `filterData()` commits the rendered filter controls into the query and keeps the filters that no control shows,
  instead of rebuilding `query.filters` from the controls alone: a programmatic state a control cannot represent
  (an `empty` operator, a `neq` on a select) now survives a global collection, while an explicit edit of that
  control still replaces it. `clearFilters()` clears the query directly and drops the pending typing of the rendered
  controls.
- Column identity drives structural actions: the column menu remembers the column id, so moving, fitting and hiding
  target that exact column when two columns share one field. The rendered `dir` attribute stays the single RTL
  authority for both the menu and the resizer.
- `loadedCountUnknown` (`pager: "more"` without a total) now names what it counts: "20 loaded" instead of a bare
  "20", in the footer and in the status announcement. All locales are updated; apps that set this label keep theirs.
- The page input is sized to the digits of the last page (a square like the pager buttons up to 9 pages) and drops
  the native spinners, which shifted the number off-center. A narrow footer now stays on one line longer.

- `menu: true` now separates column actions from column visibility:
  - a header right click opens a column menu listing what the column can do now: sort, clear its filter, move it
    left or right (`reorder`), fit it to its content (`resizable`), hide it. Moving and fitting are the keyboard and
    touch alternatives to the header drags. A header keeps one interaction: it sorts on click, unless the column has
    such an action, which nothing else in the grid offers; then the header itself opens the menu, marked with a
    caret, and sorting moves into the menu. No second header button, nothing revealed on hover. A header rendered by
    `renderHeaderCell` or holding its own control keeps its content; its menu opens on right click;
  - visibility moves to a Columns icon button in the topbar, named by its tooltip, opening a checkbox list (it needs
    Popover). Columns folded by `responsive` are marked "(in details)".

  The right click no longer opens the visibility list directly. `.dg-context-menu` is replaced by `.dg-column-menu`
  and `.dg-columns-menu`.
- Row renders reuse the normalized column projection instead of extending plugin columns again; `extendColumns` is a
  structural-render hook. The header, rows, filter row, filter panel and chips now resolve the same column list.
- Hiding a filtered column no longer hides its filter: with the filter row, the filters of hidden or folded
  columns, and the filter states their visible control cannot represent, show as chips under the topbar controls,
  with a × to remove them.
- Header titles narrower than their column truncate with an ellipsis instead of overflowing from the start edge of
  end-aligned columns.
- Development tooling moves to Bun 1.5, and the CSS build explicitly targets the documented browser floor
  (`chrome99,firefox98,safari15.4`).

### Fixed

- Hiding a column while `responsive` showed it in an open row detail removed its cells from the row, and the column
  stayed listed in the details. Hidden columns now leave the details, their cells stay, and the freed room can
  unfold another column.
- `sortAsc()`, `sortDesc()`, `sortNone()`, `setQuery()` and `resetQuery()` did not update the header sort state, and
  filters set through `setQuery()` or `resetQuery()` did not update the filter row. Headers and filter controls now
  follow `grid.query`, whichever API changed it; text being typed in a filter is kept across unrelated changes.
- The search input is now a projection of `query.search`, driven by the mutation's intent: an explicit search
  mutation (`setQuery({ search })`, `setSearch()`, `clearSearch()`, `resetQuery()`) replaces pending typing even when
  the applied value equals the current query, and `restoreQuery()` projects silently. Sort, page and filter changes
  leave pending typing alone.
- Closing the Filters panel applies the inputs still waiting for their debounce as one query mutation: one request,
  not one per edited field. A per-field debounce is dropped with the panel.
- An open popover no longer stops following its anchor when the first positioning is unavailable (an anchor just
  outside the viewport, a hidden surface): the next scroll or resize retries. Only a removed anchor or a closed panel
  ends the tracking. An open panel that left the document also clears the `aria-expanded` of its former invoker.
- Column menu actions keep the focus on the column they acted on: hiding hands it to the neighbouring column menu
  instead of dropping it to the document, and moving follows the moved column. Fitting or autosizing a zero-width
  grid no longer commits the minimum width as a user choice.
- A right click on a column the menu cannot build actions for (a column the
  grid does not configure, such as a plugin-projected one) keeps the browser context menu instead of opening the
  previous column's actions.
- Menu checkboxes (the Columns list, the multi-value filter) use the grid's 16px size and focus ring; the header menu
  buttons expose `aria-controls` for the surface they open, and a live `menu: false` stops their clicks at once.
- `setColProp()`, `showColumn()` and `hideColumn()` accept a column as well as a field, resolved back to the
  configured column by its stable id: a projection object from `getColumns()` never replaces the configuration.
  `columnVisibility` now also carries `id` next to `col`, so consumers can tell two columns sharing a field apart.
- A response that supplies new `meta.filters` refreshes the filter chrome: a chip whose options just arrived becomes
  editable without a rerender.
- `showPageSize: false` hid the page size select only in the DOM: its field stayed visible, so the range was shown
  twice. The empty page navigation no longer pushes the range text to the middle of the footer either.
- An open `filterMultiple` panel removed by a header rerender, or by removing the grid, kept its positioning
  listeners alive; they are now released.

### Added

- `showPageInput` (attribute `show-page-input`) can omit the active-page jump field while keeping previous / next
  navigation.
- `filterDisplay: "menu"` (attribute `filter-display`) presents the filters without the filter row: a Filters
  icon button (tooltip, active count badge) opens a panel of the same filter controls (built from the query on
  opening; the filter row renders none), each filterable column menu
  gets "Filter…" for its own field, and the active filters show as chips (click to edit, × to remove, "Clear
  filters").
  It needs Popover; older browsers keep the row. `showFilters(field?, anchor?)` opens the panel from code. New
  labels: `filters`, `filterColumn`, `filterChip`, `filterEmpty`, `filterNotEmpty`, `activeFilters`, `removeFilter`,
  `clearFilters`.
- `demo/controls.html`, a lab page showing the controls of each capability set at several component widths,
  themes, densities and directions, with a mobile scenario (responsive priorities, column menus, selection).

## [3.12.0] - 2026-12-04

### Added

- A child `<script type="application/json" data-state>` declares `initialQuery` and `initialResult` in HTML.
  With a result, the grid starts without requesting that page. See `docs/server-data.md`.
- `demo/ssr.html`, served by `demo/server.js`, starts a grid from a server-rendered state.

### Fixed

- `initialResult` is only used by the first load, and only while the query is still the initial one: a query
  restored by `saveState`, an earlier `load()`/`refresh()` or a `src` change now loads the current query.
- A reconnect no longer replays the initial rows or resets the page to the `page` attribute.
- A `src` change before the first load completes replaces the source instead of being ignored.
- A grid removed while a plugin is connecting no longer renders after disconnection.
- A `pager` attribute set after construction now resets an `initialQuery` page to 1 in `pager="more"`.

### Removed

- `demo/demo-server.php`, outdated against the response contract. `docs/server-data.md` now has an example
  PHP endpoint.

## [3.11.0] - 2026-11-23

### Added

- `rowDetailsAvailable` controls which rows can open inline details or a details dialog. Unavailable rows show a
  disabled disclosure button. Responsive columns have their own chevron when the predicate is configured.
- The details demo shows disabled disclosure buttons and a custom document icon using `--dg-icon-details`.

### Changed

- The Basic demo gives the table a minimum width so columns stay readable. On narrow screens, the table scrolls
  horizontally inside the grid and the pager stays in place.
- The responsive demo uses narrower ID columns and places the resize hint below the grid, next to the handle.

### Fixed

- Responsive detail tables give labels a 120px column and leave the remaining width for values, even when the
  main table has a wide visible column.
- The grid frame and the resizable demo containers fit their parent at narrow widths.
- The responsive footer accounts for padding and gaps when switching to compact mode. Its smaller page input
  and tighter gap let the results window and page controls share a line at narrower widths.

## [3.10.3] - 2026-11-23

### Added

- `check` and `radio` control class roles: row selection, select all, checkbox editors, the column menu and the
  multi-value filter panel take host classes (`check: "check"` with Actual CSS), updated in place like the other roles.
- A rejected edit sets `aria-invalid="true"` on its control, cleared when editing starts again.

### Changed

- The native 16px size, accent color, focus ring and invalid paint of grid checkboxes apply only while they carry
  `dg-skin`; a host-classed checkbox owns them.

## [3.10.2] - 2026-11-20

### Added

- `data-first-filter-option` on a declarative `<th>` labels the empty option of its select filter
  (`firstFilterOption`), so a script-free table can show "All stages" instead of a blank choice.

### Fixed

- Responsive columns no longer collapse while the grid is not rendered: a zero-width observation (closed dialog,
  inactive tab) keeps the current state instead of hiding every hideable column.
- Restoring the last hidden responsive column no longer reserves the toggle width it removes, so growing back to a
  width shows the same columns as starting at that width.

## [3.10.1] - 2026-11-16

### Added

- Initial per-grid label overrides through a direct child
  `<script type="application/json" data-labels>`, with shared-label fallback and validated string values.

### Fixed

- `updateLabels()` can be called before the grid's first connection.

## [3.10.0] - 2026-11-11

### Added

- Column `summary: "sum" | "avg"` displays server-provided `meta.aggregates`
  in a generated semantic table footer, with numeric formatting, column
  visibility, reordering, and frozen columns. Sources own calculation and scope.
  The footer is hidden while no summary column is visible.
- `selectAllMatching()` selects all results matching search and filters without
  changing `selectVisibleOnly` or loading off-page rows. It clears exclusions and
  does nothing in single-select mode.
- Bulk actions float over the grid while a selection exists: a sticky bar,
  hidden when the selection is empty, that stays inside the grid, rests on the
  footer at the end of the rows (or below the table when the footer is absent
  or too narrow) and never covers a row. It shows the count with a
  `--dg-icon-selection` pictogram, a clear button and handles <kbd>Escape</kbd>,
  returning focus to an on-screen control in the grid.
- `selectMatching` (attribute `select-matching`) opts into a "Select all N"
  prompt once the whole page is selected; it emits a `mode: "all"` selection.
- `bulkActionsDisplay: "floating" | "inline"` (attribute
  `bulk-actions-display`, initial-only).
- Labels `selectionActions`, `selectAllResults`, `selectAllMatching`,
  `allSelected` and `clearSelection`, translated in every shipped locale.
- Bulk actions demo, with and without the "select all matching" prompt.
- Server aggregates demo with a financial-data endpoint illustrating filtered
  totals before pagination.
- Customers demo composing a compact card, status pills, display preferences,
  one search field with an inline `/` shortcut, value-first data bars, a modal
  record drawer with Previous/Next navigation among loaded records, and a dark
  theme of the built-in floating bulk bar with progressive selection and local
  CSV export/copy/delete actions, using public APIs only.

### Changed

- **Visual default change:** the footer groups the results window and the
  page size into one control, `[1–10 of 198 ⌄]`: `pageRange` (now worded with
  "of" in every locale) is the face of the native page size select, laid
  transparent over it. The pager keeps its buttons and page input; on narrow
  grids the window and the navigation wrap instead of overflowing.
- `resultCount` defaults to `Total: {count}` in every locale; it is the result
  count announced after a load.
- The compact responsive footer keeps the page input (`< [1] >`) and drops the
  first/last buttons, instead of hiding the page input.
- **Visual default change:** `bulkActions` now render the floating bar. Set
  `bulkActionsDisplay: "inline"` to keep the permanent topbar bar.
- Neutral sort indicators are quieter, with full visibility on hover, keyboard
  focus, active sort, touch devices, and in forced-colors mode.

### Fixed

- The compact footer keeps the results window visible when `showPageSize` is
  false, and preserves the loaded count in `pager: "more"` mode.
- The last page keeps the exact height of a full page: the spacer row is no
  longer rounded up, which grew the table by up to 1px when rows measure
  fractional pixels (zoom, display scaling, fonts).
- Pager arrows point along the reading direction in RTL grids.
- `autohidePager` hides the footer again: its display rule no longer overrides
  the `hidden` attribute.
- Responsive grids reprocess their width after reconnecting, so cancelled resize
  work cannot leave the table hidden at the same viewport width.
- A data source that ignores cancellation can no longer commit a late response
  after the grid disconnects. Pending loading state is cleared on disconnect.

## [3.9.0] - 2026-10-29

### Breaking / migration

- `--dg-focus-ring` is removed. It held a translucent halo color; replace it with
  the opaque `--dg-focus-color` (default `var(--dg-accent)`) and, when needed,
  `--dg-focus-width` (default `2px`). Focus is now a solid outline instead of a
  `box-shadow` halo, so it survives `forced-colors`. The default changes a 3px
  soft halo into a 2px solid line; set `--dg-focus-width: 3px` to keep the old
  thickness. `--dg-focus-color` must reach 3:1 against the grid surfaces and does
  not have to equal `--dg-accent`.
- `.dg-caret` is removed. It painted the select caret on a `datalist` editor,
  which presented a free-text field as a closed list. Drop
  `cellClass: "dg-caret"` and the reserved `padding-right`; the browser's native
  list indicator is no longer suppressed.

### Changed

- Focus follows one geometry across grid-owned controls: fields, filters and
  compact icon controls use an inset outline; discrete buttons with room around
  them use an outer outline offset by `2px`; editable checkboxes use an outer
  outline. The border keeps its shape and validation role and no longer turns
  accent on focus.
- Editable cells paint their focus with an outline instead of an inset
  `box-shadow`, keeping keyboard focus visible in forced colors. An invalid cell
  focuses in `--dg-danger-color` so the error signal stays at the point of
  correction.
- Sortable headers draw a full inset outline on `.dg-sort:focus-visible`. The
  bottom accent bar and the `th.dg-sortable:focus-within` rule are gone, so an
  application control in a custom header no longer lights up the column.
- `dg-skin` is the single skin and focus ownership marker. Built-in filter
  controls and native editors carry it; `.dg-filter-control` keeps its
  structural/behavioral role and `.dg-editable` keeps the editing lifecycle. An
  application control rendered by `renderFilterCell` that omits `dg-skin` keeps
  its own border, dimensions, focus and box-shadow, even when it reuses
  `.dg-filter-control`. `renderEditor` controls stay application-owned.
- Filter-cell sizing applies to the grid's own wrappers only; custom filter
  controls no longer inherit `width: 100%` / `margin: 0`.
- Pager arrows hover with the shared `--dg-row-hover-bg` wash and keep their
  neutral border. The accent outline is reserved for keyboard focus, so a
  hovered arrow no longer reads as focused or selected.
- The scroll viewport's focus ring is no longer segmented by row backgrounds.
  Body rows stay in normal flow, so an opaque row cannot paint over the inset
  outline; default, opaque-stripe and selected rows all show one continuous
  ring.
- The scroll viewport is a Tab stop only while it actually scrolls, vertically
  or horizontally. It stays programmatically focusable (`tabIndex = -1`) for the
  progressive-chunk fallback, and a grid that fits no longer adds an empty focus
  stop. Viewport and table resizes (window, column resize, late content) update
  the state.
- The scroll viewport focus ring is inset, so the frame's `overflow: hidden` no
  longer clips it.
- The Actual CSS theme maps `--dg-focus-color` to `--focus` and
  `--dg-focus-width` to `--focus-ring-width` (falling back to `2px`). The
  Bootstrap theme uses `--bs-primary` as its opaque focus color instead of the
  translucent `--bs-focus-ring-color`.

## [3.8.0] - 2026-10-28

### Added

- Declarative cell templates: a direct-child `<template data-cell="field">`
  renders a column's cells without a JavaScript renderer. `data-dg-text="value"`
  receives the raw scalar value through `textContent`, and the rendered cell
  exposes it as `data-value` for CSS. Templates replay on every render, including after
  `updateRow()`, and take precedence over the authored cell markup and
  `format`/`transform` (`renderCell` still wins). Unsafe templates (`script`,
  `style`, `on*`, executable URL protocols) are ignored and fall back to the
  default renderer; `data:` remains available for image/media `src`. Templates
  remain trusted application HTML: these checks are not a sanitizer.
- Row details dialog: `detailsDisplay: "dialog"` (attribute
  `details-display="dialog"`) opens row details in a modal `<dialog>` instead of
  an inline row. The grid composes a record sheet from its visible and
  responsive-hidden columns; `rowDetails` content, when present, is
  appended after it. The option is initial-only. `RowDetails.expand()`,
  `collapse()`, `toggle()`, `isExpanded()` and `collapseAll()` keep their
  contract, `rowDetailsToggle` reports open and close, and the dialog survives
  body rerenders, keeping the snapshot captured when opened. The `RowDetails`
  plugin is required; `rowDetailsStartOpen` is ignored in dialog mode.
  `closeDialog` is a new translatable label. Long row labels wrap in the dialog
  header instead of running under the close button, and the
  row control uses a consultation (eye) icon instead of the inline chevron.
- Icon tokens: `--dg-icon-search`, `--dg-icon-actions`, `--dg-icon-disclosure`,
  `--dg-icon-details`, `--dg-icon-filter-text` and `--dg-icon-close` expose the
  built-in pictograms as monochrome mask URLs. Override one on `data-grid` to
  swap a pictogram without a new JavaScript API.
- `dg-caret` draws the shared select caret on a positioned element, for custom
  editors or datalist inputs; the actions demo uses it to replace the native
  datalist glyph.
- Full-record editing example in `demo/full-edit.html`: an application-owned
  dialog loads a server-rendered form over AJAX, displays validation errors
  (HTTP 422), then refreshes the grid after a successful save. The application
  owns the form, endpoints and validation; no form-management API is added to
  the grid.

### Changed

- `loadMore()` appends only the new rows to the body instead of rebuilding every
  row: mounted rows keep their DOM elements and state, so an in-progress edit,
  keyboard focus or an open inline detail row survives a chunk. Plugins still
  run their body hooks to resynchronize their own state (spacer row, open
  details, selection, action widths). Search, filter, sort, page-size or
  data-source changes keep replacing the whole body.
- `action` is cancelable and its detail now includes `originalEvent`. Calling
  `preventDefault()` in the listener blocks the native link navigation, which
  lets an application take over a row action (a full edit, for example) while
  uncanceled clicks keep navigating. Applications can inspect `originalEvent`
  to leave modified clicks (including Ctrl/Cmd+click) to the browser, as shown
  in `demo/full-edit.html`.

### Fixed

- `loadMore()` stops at a retained total when later custom-source chunks omit
  `total`, while an explicit `hasMore` still takes priority.
- Progressive chunks resynchronize existing server-driven row action controls
  with the latest `meta.actions` without rebuilding other cells.
- Retrying `loadMore()` after an error-state body render replaces the error row
  with a clean body containing all loaded records instead of appending new rows
  below the stale error message.
- Canceled link actions in the collapsed row actions popover now return focus
  to the toggle instead of dropping it with the hidden menu; a navigating link
  still lets the browser follow it.
- Inline row action links share the button box model (`box-sizing: border-box`),
  so an action rendered as `<a>` has the same dimensions as a `<button>`.
- Sort indicators are vertically centered with the header label.
- Text filters no longer reserve inline-end space for the I-beam glyph shown on
  an empty field: filter text and placeholders keep the column's alignment edge,
  like header and body text.

## [3.7.1] - 2026-10-23

### Added

- Added migration guides from DataTables and ShadTable / TanStack Table.

### Changed

- Updated the runtime dependency on `@lekoala/floating` to `^0.3.1`.
- Completed the public API manifest and documentation for grid state, events,
  plugin label updates and progressive pagination labels.

### Fixed

- `column.attr` now refuses event-handler names (`on*`, case-insensitive) and
  non-string values at column normalization: the column renders normally and an
  error is logged, so a row value can no longer become executable code.
- Fixed column visibility, frozen positioning, autosizing and responsive cells
  with column IDs containing quotes or other CSS selector characters. Nested
  grids keep their own column visibility and frozen state.
- Fixed autosizing after body-only renders and measured available width from
  the scroll viewport.
- Fixed column resizing overwriting configured or user-set widths on following
  columns; canceled resizes now restore the original widths.
- Fixed row lookup and local removal with index-based fallback keys, including
  sorted and filtered pages, and action menus for repeated row objects.
- Fixed row details looking up their content outside the owning grid.
- Fixed JSON attribute parsing corrupting literal percent signs and
  percent-encoded text in otherwise valid JSON.

## [3.7.0] - 2026-10-18

### Breaking / migration

- The topbar (`.dg-topbar`) now lives inside `.dg-frame`, above the scroll
  viewport: frame = [topbar][scroll > table][footer] with a single shared
  border. Class names are unchanged; retarget `.dg-topbar` overrides to
  `.dg-frame > .dg-topbar`. Retargeting is required for specificity too, not
  just placement: the core selector changed from `data-grid .dg-topbar` to
  `data-grid > .dg-frame > .dg-topbar`, so a plain `data-grid .dg-topbar`
  override no longer wins. Only a `.dg-topbar` placed directly under
  `<data-grid>` (or already inside `.dg-frame`) is adopted; one nested in a
  wrapper is ignored and a second topbar is created when search or bulk
  actions mount.

### Added

- Added `normalizeTotal()`: numeric string totals (`"142"`) are coerced to
  `Number`, invalid ones become `null`, in `parseResult()` and at the grid
  boundary (`applyResult()`, progressive chunks).
- Added `labels.noResults` (`No results for "{query}"`), shown when a search
  yields nothing unless `options.noData` is set.

### Changed

- Update @lekoala/floating to ^0.3.1 without changing the picker integration API.
- The generic text filter placeholder is now empty instead of `"_"`: an empty,
  unfocused field shows a small I-beam glyph at the inline-end (the text-entry
  counterpart to the select caret) instead of reading as missing data. Focus
  or a value restores the normal field; explicit placeholders keep their hint
  text with no glyph (no wording, so no translation needed;
  browsers without `color-mix` show a plain empty field). `date`
  (`YYYY-MM-DD`), percent (`%`) and explicit per-column `filterPlaceholder`
  hints are unchanged.
- `ColumnResizer` tracks Pointer Events with pointer capture, so touch resizes
  like mouse (wider hit area on coarse pointers). Resize and reorder stay
  pointer-driven with no keyboard alternative; use `column.width` and the
  `options.columns` order instead.
- Toolchain (Bun ≥ 1.4.3): `bun run typecheck` uses `bun check`; the Biome
  script moves to `bun run check:lint` so bare `bun check` is the typechecker.
  tsc stays for `.d.ts` emit only.
- Documented `params` precedence over the runtime query, `fromUrl()`
  limitations, local single-sort, and the `column.attr` event-handler warning.
- Demo server binds `localhost` by default.

### Fixed

- Fixed multiline load errors collapsing without spacing (`"Line oneLine two"`).
- Fixed a declarative `.dg-topbar` without start/end zones silently dropping
  the search input and the bulk-actions bar: free content moves into
  `.dg-topbar-start` and both zones are always normalized.
- Fixed an empty topbar zone offsetting the remaining zone by the topbar gap:
  whitespace and comments are never parked in a zone and empty zones are
  hidden.
- Fixed search debounce lost after element disconnect/reconnect.
- Fixed local global search matching `"[object Object]"` on nested values:
  only scalars participate.
- Fixed locally derived select filter options: deduplicated on stringified
  values and sorted locale-aware with numeric ordering.

## [3.6.0] - 2026-10-04

### Breaking / migration
- `parseResult()` no longer fabricates `total` from `rows.length` when the payload has
  no `total`: it returns `null` (unknown total). `PageResult.total` is now
  `number | null | undefined`. The grid itself still falls back to `rows.length` in
  `pager="pages"`; only code reading `parseResult(...).total` directly is affected.
- The pager footer is no longer a `<tfoot>`: retarget `data-grid tfoot` /
  `tfoot .dg-*` overrides to `.dg-footer` / `.dg-footer .dg-*`.

### Added

- Added `pager="more"` and `loadMore()` for progressively loading and appending
  result chunks without exposing transport pages in `QueryState`. The Load more
  button keeps keyboard focus while busy and hands it to the first new row once
  the results are exhausted.
- Added optional `PageResult.hasMore` and support for unknown totals, allowing
  backends to skip expensive `COUNT(*)` queries. Bulk actions stay enabled for
  an all-results selection whose total is unknown.
- Added `querychange`, emitted when the runtime query changes, for integrations
  such as URL state and external query builders.
- Added `frozen: "end"` in addition to start-frozen columns.
- Added custom cell editors through `column.renderEditor`.
- Added `enterMovesDown` for spreadsheet-like editing flows.
- Added `|` alternatives to `ArrayDataSource` global search
  (`info|warn` matches either value).
- Added the stable column `id` to the `columnResized` event detail.
- Added advanced-search, URL-state, frozen-column and progressive logs demos.

### Changed

- `SaveState` now persists column order and user-resized widths in addition to
  query and visibility state, keyed by stable column id (states saved by 3.5,
  keyed by field, are still restored).
- Frozen-column geometry now handles start and end groups independently,
  including scroll snapping and RTL.
- Moved the grid footer outside the table scroll viewport so pagination remains
  fixed to the visible grid width instead of scrolling with wide tables.
- Improved editing lifecycle, typing and custom-editor integration.

### Fixed

- Improved context-menu positioning and browser geometry tests.

## [3.5.0] - 2026-09-16

### Added

- Added checkbox editing support.

### Changed

- Improved the editing lifecycle and validation behavior.
- Improved keyboard navigation for collapsed row actions.
- Improved grid geometry, sizing and visual consistency.

## [3.4.0] - 2026-09-09

### Added

- Added a standalone browser bundle.
- Added the Actual CSS theme and demo.
- Added support for authored table headers and `autohidePager`.

### Changed

- Popover positioning uses `@lekoala/floating`.
- Improved package metadata and bundler `sideEffects` declarations.
- Improved theming and demos.

## [3.3.0] - 2026-09-01

### Changed

- Clarified and tightened the public API and option lifecycle.
- Improved SaveState isolation and persistence behavior.
- Improved responsive/plugin plumbing and initial attribute handling.
- Improved package exports, generated types and custom-elements metadata.
- Added optional fetch cache busting.
- Removed the obsolete touch-support plugin.

## [3.2.1] - 2026-08-28

### Fixed

- Fixed scroll capture behavior.

## [3.2.0] - 2026-08-27

### Changed

- Refactored query, column, declarative-table and filter handling into clearer
  internal modules.
- Consolidated disclosure behavior across responsive rows and row details.
- Refactored row actions and responsive behavior.
- Improved pagination, event handling and fixed-height behavior.
- Improved themable icons and disclosure controls.

## [3.1.1] - 2026-08-27

### Fixed

- Fixed draggable-column behavior.
- Fixed boolean filter alignment and related layout issues.

## [3.1.0] - 2026-08-26

### Added

- Added clickable-row behavior and single-selection mode.
- Added value transforms, built-in formatters and per-cell classes.
- Added formatter-aware filtering, percent filters and richer filter syntax.
- Added multi-select filters using the native Popover API when available.

### Changed

- Context menus and collapsed row actions now use native popovers.
- Improved column sizing, alignment and resize limits.
- Improved action layout and filter presentation.

## [3.0.1] - 2026-08-25

### Added

- Added richer declarative tables, including declarative row actions,
  `data-value`, preserved authored cell presentation and minimum column widths.

### Changed

- Improved action and pagination control styling.

## [3.0.0] - 2026-08-23

Version 3 establishes the current data-grid architecture.

### Added

- Added the `DataSource` / `QueryState` model for local and server-backed data.
- Added the plugin-based architecture.
- Added server-first selection state and bulk actions.
- Added structured column filtering and global search.
- Added row actions, editable cells and row details.
- Added responsive behavior, frozen columns and lazy loading.
- Added declarative HTML-table support.
- Added translations, theming and accessibility contracts.
- Added generated TypeScript declarations and custom-elements metadata.

### Changed

- Migrated development, build and test tooling to Bun.
- Reworked packaging and the public API for the 3.x series.
