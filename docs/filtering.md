# Filtering

Set `filterable` on the grid to show a filter row under the headers. Text-based
inputs accept a minimal operator syntax, while select inputs use `eq`. Text
matching is case- and accent-insensitive by default. Change a column's input
mode with `filterType`.

Generic text and number filters use the translated `filterColumn` label
(`Filter…`) as their placeholder. The hint makes the row discoverable without
repeating the column title; accessible names still come from the header.
`date` (`YYYY-MM-DD`) and percent (`%`) keep their contract placeholders. Any
column can set `filterPlaceholder` (or `data-filter-placeholder`
declaratively) for a business hint, or set it to an empty string to suppress
the hint. With an explicitly empty placeholder, an unfocused field shows a
small I-beam glyph at the inline-end — the text-entry counterpart to the
select caret. Focus or a value restores the normal field.

## Preferred filter modes

The effective mode of a column resolves as:

```text
column.filterType explicit
    > formatter-derived hint (when format is set)
    > "text"
```

| Mode      | Control                            | Applied operator                                                  |
|-----------|------------------------------------|-------------------------------------------------------------------|
| `text`    | text input                         | `contains` by default; see text query syntax below                |
| `select`  | select (see options below)         | `eq`                                                              |
| `boolean` | tri-state select: empty / Yes / No | `eq` on normalized booleans (`true` matches `1`, `"1"`, `"true"`) |
| `number`  | numeric text input                 | `contains` by default; explicit operators like `>100`             |
| `date`    | text input accepting partial dates | exact period matching or explicit comparisons like `>2025`        |

Notes:

- A `format: "boolean"` column gets the tri-state select automatically; a
  boolean formatter value and its filter share the same normalization, so what
  displays as ✓ is exactly what "Yes" matches.
- `filterMultiple: true` on a `select` column swaps the native control for a
  checkbox panel emitting an `in` filter - see "Multiple select" below. It is
  ignored for other modes (a multi boolean would degenerate into no filter).
- The `date` mode uses canonical ISO fragments with real date semantics:
  `2026` means any date in 2026, `2026-08` means any date in August 2026, and
  `2026-08-26` means that exact day. Explicit comparisons resolve to real
  bounds, so `>2025` becomes `gt 2025-12-31` and `>=2025` becomes
  `gte 2025-01-01`. The placeholder is `YYYY-MM-DD` unless
  `filterPlaceholder` is set.
- `datetime` deliberately keeps a plain text filter: prefixing the raw instant
  can disagree with the displayed local date, and that semantics is not defined
  yet.
- A `format: "number"` column with `formatOptions.style: "percent"` is the only
  numeric case whose displayed scale differs from the raw value. The filter still
  runs in number mode as a substring match, but the typed value is divided by 100
  before the query: typing `20` matches the raw `0.2`. The control shows the
  visible scale (placeholder `%`), and a restored query multiplies back by 100
  (`0.2` displays as `20`).
- An explicit `filterType` always wins; custom `renderFilterCell` implementations
  remain the top escape hatch.
- A `renderFilterCell` element joins the grid's filter controls when its id
  starts with `dg-filter` and its `data-name` is the column field, whatever its
  tag: a `<select>` applies `eq` on change, any other element applies
  `contains` from its `value` after `filterDelay`, and `filterData()` /
  `clearFilters()` read and empty it. An application-owned control avoids that
  id prefix (or omits `data-name`): it applies its filter with `setQuery()` and
  keeps itself in sync with the query; `clearFilters()` does not reset it.

## Text query syntax

Plain text keeps the existing `contains` behavior. Text-based inputs, including
`number` filters, also accept a small expression syntax that maps directly to
`FilterState`:

| Input     | Operator        |
|-----------|-----------------|
| `alice`   | `contains`      |
| `!alice`  | `notContains`   |
| `=alice`  | `eq`            |
| `!=alice` | `neq`           |
| `>30`     | `gt`            |
| `>=30`    | `gte`           |
| `<30`     | `lt`            |
| `<=30`    | `lte`           |
| `ali%`    | `startsWith`    |
| `!ali%`   | `notStartsWith` |
| `%ice`    | `endsWith`      |
| `!%ice`   | `notEndsWith`   |
| `%lic%`   | `contains`      |
| `!%lic%`  | `notContains`   |

Operator prefixes win over `%` matching. For example, `=%ice` means an exact
match on the literal `%ice`, not `endsWith("ice")`.

Use `\` to keep the mini-language literal when a value starts with an operator
or ends with `%`: `\!jean`, `foo\%`, `\=foo`.

## Date query syntax

Date filters expect canonical ISO fragments and normalize them into explicit
date bounds that serialize cleanly for a server data source:

| Input        | Canonical filter state                 |
|--------------|----------------------------------------|
| `2025`       | `between ["2025-01-01", "2025-12-31"]` |
| `2025-08`    | `between ["2025-08-01", "2025-08-31"]` |
| `2025-08-26` | `eq "2025-08-26"`                      |
| `>2025`      | `gt "2025-12-31"`                      |
| `>=2025`     | `gte "2025-01-01"`                     |
| `<2025`      | `lt "2025-01-01"`                      |
| `<=2025`     | `lte "2025-12-31"`                     |

`datetime` is still excluded from this syntax: its display value is localized,
so comparing the raw instant as a date would still be misleading.

## Filter state

Filters accept two forms. A scalar value is a shorthand for the default
`contains` operator; the structured form lets you choose the operator
(`empty`/`notEmpty` have no value):

```js
// shorthand (contains)
filters: {
    name: "alice",
    active: true,
}

// explicit
filters: {
    name: { operator: "startsWith", value: "ali" },
    deletedAt: { operator: "empty" },
}
```

The public API accepts `FilterValue | FilterState`; internally the query state
is always normalized to the structured `FilterState`, including `grid.query`:

```js
grid.query.filters
// { status: { operator: "eq", value: "active" } }
```

Operators:

> Text comparisons are case- and accent-insensitive for `eq`, `neq`, `contains`,
> `notContains`, `startsWith`, `notStartsWith`, `endsWith`, `notEndsWith`, and
> `in`. Boolean `eq` also normalizes values like `true`, `1`, `"1"`, and
> `"true"`.

| Operator        | Behavior                                                       |
|-----------------|----------------------------------------------------------------|
| `eq`            | equality; booleans compare after normalization                 |
| `neq`           | negation of `eq`                                               |
| `contains`      | substring match                                                |
| `notContains`   | negation of `contains`                                         |
| `startsWith`    | prefix match                                                   |
| `notStartsWith` | negation of `startsWith`                                       |
| `endsWith`      | suffix match                                                   |
| `notEndsWith`   | negation of `endsWith`                                         |
| `lt` / `lte`    | numeric if both operands are finite, otherwise lexical compare |
| `gt` / `gte`    | numeric if both operands are finite, otherwise lexical compare |
| `between`       | inclusive range, requires a 2-value array                      |
| `in`            | matches any value in a list                                    |
| `empty`         | `null`, `undefined`, or empty string                           |
| `notEmpty`      | negation of `empty`                                            |

`0` and `false` are real values: they are preserved and only `empty`/`notEmpty`
match against missing values. Invalid or empty filter values are ignored, not
treated as "match nothing".

Server data sources should apply equivalent case- and accent-insensitive
semantics for textual operators (`eq`, `contains`, `startsWith`, `endsWith`,
`in` and their negations).

You can set filters programmatically:

```js
grid.setQuery({
    filters: { status: { operator: "eq", value: "active" }, name: "alice" },
});
```

Any change to `filters` (via `setQuery`) resets the page to 1.

A column can opt out of filtering with `filterable: false` (it keeps its empty
filter cell so the row stays aligned, but renders no control). A column without
`filterable` inherits the grid-wide `filterable` option.

## Filter options for select columns

`getFilterOptions(column)` resolves the options of a select filter, in this order:

1. `column.filterList` - an explicit list of `{ value, text }` (authoritative).
2. `meta.filters[field]` - options provided by the server (server-first).
3. `ArrayDataSource` rows - the unique values of the column.

It never derives options from the currently loaded page, so a server grid must
either set `filterList` or return `meta.filters`.

Locally derived options are deduplicated on the stringified value (`1` and
`"1"` share one option) and sorted locale-aware, case- and accent-insensitive,
with numeric substrings ordered numerically.

## Multiple select

A select column can accept several values with `filterMultiple: true` when the
browser supports the native Popover API. The native `<select>` is then replaced
by a compact control summarizing the selection ("Belgium, France +1") that
opens a checkbox panel:

```js
{
    field: "country",
    filterType: "select",
    filterMultiple: true,
}
```

The contract follows the mode, not the cardinality:

- Checked boxes emit `{ operator: "in", value: ["BE", "FR"] }` - always `in`,
  even when a single value is checked.
- An empty selection means no filter at all: the entry is dropped from the
  query instead of matching nothing.
- Each change applies immediately, like single selects, and resets the page to
  1. The native Popover closes on `Escape`, outside click, or another auto
  popover, and restores focus to its trigger; `@lekoala/floating` keeps the
  panel aligned with the trigger while the grid or page scrolls.
- Options resolve through `getFilterOptions()` like single selects, but
  empty-valued options ("All", placeholders) are never rendered: an empty
  value cannot participate in a set.
- Restore works both ways: an `in` initial query checks the matching boxes,
  and `clearFilters()` unchecks them.

Server grids receive the array through the standard bracket encoding
(`filters[country][value][0]=BE`), and `ArrayDataSource` matches it natively.

On browsers without the Popover API, `filterMultiple` deliberately degrades to
the ordinary native single select. It emits the normal `eq` query operator and
remains filterable one value at a time; no `in` query should be assumed for
every browser.

## Live filtering

Text filters apply live, debounced by `filterDelay` (default 300 ms) so rapid
typing triggers a single request. The `input` event drives the debounce; the
value is only committed to the query (and the page reset to 1) when the filter
is actually applied.

```js
new DataGrid({
    filterable: true,
    filterDelay: 300, // 0 = apply on every keystroke
});
```

Shortcuts and special cases:

- `Enter` applies the filter immediately, cancelling any pending debounce.
- `Escape` clears the field and applies immediately (in the filter row; in the
  Filters panel it closes the panel).
- Select filters apply immediately on `change`.
- IME composition (CJK…) is ignored until `compositionend`, so no filter runs on
  intermediate fragments.

## Filter presentation

`filterDisplay` (attribute `filter-display`) chooses how the same filters are
shown. It never changes what can be filtered: `filterable` and the column
options decide that.

| `filterDisplay` | Presentation | Suits |
|-----------------|--------------|-------|
| `"row"` (default) | A filter row under the headers | Working tables, intensive filtering |
| `"menu"` | A Filters button, column menu entries, chips | Back-office screens, phones, light chrome |

With `"menu"`:

- the filter row is not shown. A Filters icon button in the topbar (its label is the
  tooltip), with a badge counting the active filters, opens a panel holding one labelled field per filterable column
  (a hidden column only when it is filtered);
- with `menu`, each filterable column menu gets "Filter…", which opens the panel
  for that column only. It is an action the header offers nothing else for, so
  the header opens the column menu;
- the active filters show as chips on a row of their own under the topbar
  controls: "Status: Active", with option labels rather than raw values.
  Non-default structured operators keep their compact query prefix ("Status:
  !=Active"), so a programmatic `neq` is not presented as an `eq`. A chip the
  panel can represent opens its field; a programmatic state it cannot (a
  `neq` on a select, a field without a filterable column) stays removable only.
  Its × removes the filter; with more than one active filter, "Clear filters"
  removes them all.

The panel fields are the filter row controls: same filter types, query syntax,
debounce, select options and multiple select. They are built from `grid.query`
when the panel opens and released when it closes, after applying any pending
typing. The filter row then renders no control at all: `grid.query` is the only
state, and a filter is rendered by at most one control at a time. Escape closes the panel and keeps the filter (in the filter row it clears
the field). `showFilters(field?, anchor?)` opens the panel from code.

The panel needs the Popover API: older browsers keep the filter row. A custom
`renderFilterCell` has no panel equivalent, so a grid using one keeps the filter
row as well instead of hiding the application's only control.

With the filter row, chips still show the filters it cannot: those of hidden or
folded (`responsive`) columns, so the data is never filtered by something the user
cannot see. These chips only offer their ×.

## Global search vs column filters

The global `search` is a separate concept from column `filters`: they combine
with `AND`. The server decides which fields the search covers (see
`docs/server-data.md`), while column filters constrain explicit fields. The
search input is shown with `searchable: true` and gated by `minSearchLength`
(an empty value clears the search, a non-empty value below the minimum keeps the
current results).

For `ArrayDataSource` the search has one convention, not a query language:
`|` separates OR alternatives (`info|warn` matches rows with "info" or
"warn"), each alternative a literal substring — spaces have no syntactic role.
Matching stays case- and accent-insensitive; `FetchDataSource` sends the raw
string and the server applies its own convention.

Clearing works precisely:

- `clearSearch()` - global search only.
- `clearFilters()` - column filters only.
- `resetQuery()` - search + filters + sort + page.

## API

- `clearFilters()` - removes every column filter from the query, empties the rendered controls and drops their
  pending typing.
- `filterData()` - commits the rendered filter controls into the query and reloads. A filter without a rendered
  control (Filters panel closed, column without a filter) is kept, and so is a programmatic state a control cannot
  represent (an `empty` operator, a `neq` on a select): a global collection never rewrites it. Editing that control
  through the UI (or the panel) still replaces it. Setting a control's DOM value from code and calling
  `filterData()` therefore no longer replaces such a state; use `setQuery({ filters })` for programmatic filters.
  Built-in controls commit their own field precisely, so editing one filter preserves structured operators set
  programmatically on the others; keep `filterData()` for custom filter controls and compatibility.
- `showFilters(field?, anchor?)` - opens the Filters panel (`filterDisplay: "menu"`) for one column or all;
  returns `false` when there is no panel.
- `setSearch(value)` / `clearSearch()` - set / clear the global search.
- `resetQuery()` - restores the initial query state.

## Events

```js
grid.addEventListener("querychange", (ev) => {
    console.log(ev.detail.query);
});
```

`setQuery()` and `resetQuery()` emit `querychange` with a normalized snapshot
when the state changes, before the reload - including in lazy mode, where no
load runs yet. A patch that leaves the normalized query identical still
reloads but stays silent. Mutating `event.detail.query` never affects the grid.
`restoreQuery()` (bootstrap rehydration for stateful plugins) stays silent.
`refresh()` and `load()` emit only when a result corrects an out-of-range page;
the corrected snapshot keeps URL adapters in sync with the displayed page.
Switching to `pager="more"` also emits when it resets the query page to 1.

## External query builder

An advanced filter UI (chips, column → operator → value) lives outside
`<data-grid>` and drives it through the public query contract only. See
`demo/advanced-search.html`:

```js
// Read: canonical state plus column metadata and select options.
const filters = grid.query.filters;
const columns = grid.getColumns();
const options = grid.getFilterOptions(column);

// Write: structured filters through the single funnel.
grid.setQuery({ filters: { ...grid.query.filters, status: { operator: "eq", value: "active" } } });

// Sync: chips, URL adapters, and anything else listen to querychange.
grid.addEventListener("querychange", (ev) => renderChips(ev.detail.query));
```

The internal filter row stays independent: both interfaces converge on the same
`QueryState`, one field → one `FilterState`.

## Shareable URLs

`querychange` also feeds a URL adapter that stays entirely application-owned:
the grid never touches the router. See `demo/url-state.js` and
`demo/url-state.html`:

```js
import { paramsToQuery, replaceQueryParams } from "./url-state.js";

const DEFAULT_QUERY = { page: 1, pageSize: 25, search: "", sort: [], filters: {} };

// Restore once, as the initial query: absence in the URL resets to the
// default instead of preserving a stale state.
const grid = new DataGrid({
    initialQuery: paramsToQuery(new URLSearchParams(location.search), DEFAULT_QUERY),
    dataSource,
});

// Every mutation rewrites the address bar with the same bracket notation as
// FetchDataSource, so the URL stays readable by the server protocol.
grid.addEventListener("querychange", (ev) => {
    history.replaceState(null, "", replaceQueryParams(new URL(location.href), ev.detail.query));
});

// Back/forward restores a complete state through the same reader.
window.addEventListener("popstate", () => {
    grid.setQuery(paramsToQuery(new URLSearchParams(location.search), DEFAULT_QUERY));
});
```

Conventions of the recipe:

- Values travel as strings: the query string is a textual transport
  compatible with the server protocol, not a type-preserving serialization.
- `replaceState`, not `pushState`: typing a search must not create one
  history entry per keystroke. Back returns to a real previous navigation.
- Only grid-owned params (`page`, `pageSize`, `search`, `sort`, `filters`)
  are rewritten; foreign params, the pathname, and the hash survive.
- The bracket decoder rejects prototype-chain segments and foreign roots:
  the URL is untrusted input.
