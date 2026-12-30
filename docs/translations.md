# Translations

All UI labels are plain strings and should normally be configured before grids
are created. Labels are
expressed as full phrases: `pageRange` uses `{from}`, `{to}` and `{total}`,
`pageStatus` uses `{page}` and `{pages}`, `resultCount` and `selectedCount` use
`{count}`, `allSelectedExcept` uses `{count}` for exclusions, and `selectAllResults` uses `{total}`.

## Visible and accessible UI

The footer shows the results window, `pageRange`, as the face of the page size
select: what is shown, out of how many, and the control to change how many per
page. In a narrow footer the select falls back to its own page-size value and
the optional window is hidden. Navigation stays symbolic: arrows and a page
number input, which `showPageInput: false` can omit. The global search
placeholder uses the translated `search` label followed by an ellipsis. When
`showPageSize` is false, the results window stays visible as plain text in the footer.

```text
[1–10 of 198 ⌄]                              |< <  [1]  > >|
```

```text
[☑ 3 | Archive  Delete | ×]
```

Labels describe visible content and the accessibility layer (`aria-label`,
`title` and live regions):

- `pageRange` — visible results window on the page size select (`1–10 of 198`)
- `resultCount` — result count announced after a load (`Total: 198`)
- `pageStatus` — accessible page context (`Page 1 of 20`) of the navigation group
- `selectedCount` — the selected count announced by the live badge
- `selectionActions`, `clearSelection` — accessible names of the floating bar
  and its clear button
- `selectAllResults` (`{total}`), `selectAllMatching`, `allSelected` — visible
  text of the opt-in `selectMatching` prompt and of an all-results count
- `allSelectedExcept` (`{count}`) — all-results selection with exclusions and an unknown total
- `search` — accessible name and default search placeholder (with an ellipsis)
- `gotoPage`, `gotoFirstPage`, ... — accessible names

`setLabels()` changes the shared labels used by new grids. It does not track or
refresh connected instances.

An override can name what the grid holds:

```js
DataGrid.setLabels({
    pageRange: "{from}–{to} of {total} customers",
});
```

## Labels for one grid

A direct child JSON script overrides shared labels for one grid, without application JavaScript:

```html
<data-grid searchable>
    <script type="application/json" data-labels>
        {
            "search": "Find a customer",
            "noData": "No customers",
            "pageRange": "{from}–{to} of {total} customers"
        }
    </script>
</data-grid>
```

The declaration is read once during initial connection. Editing or adding the script later,
including after reconnection, does not reload it. Missing keys use the current shared labels;
after `setLabels()`, call `grid.updateLabels()` to refresh the UI while preserving local overrides.

The JSON must be an object. Only known label keys with string values are retained, including
empty strings. Invalid JSON or a non-object falls back to shared labels with a console warning;
invalid values are ignored with a warning. Unknown keys are ignored.

When generating this script on the server, use JSON encoding safe for an HTML script element.
Escape `<` as `\u003C` so a label containing `</script>` cannot terminate the element.
In PHP/Twig, use the `JSON_HEX_TAG`, `JSON_HEX_AMP`, `JSON_HEX_APOS` and `JSON_HEX_QUOT`
flags with `json_encode`, and apply `raw` only to that encoded output.

## Placeholders are not labels

The default `searchPlaceholder: null` resolves to the current `search` label plus
an ellipsis, for both grid-skinned and host-classed inputs. An explicit string
provides a business hint ("Name, email or user ID"); `search-placeholder=""`
clears it. Removing the attribute restores the translated default.

Generic text and number filters use the translated `filterColumn` label as
their placeholder. It is an action hint, not their accessible name: accessible
names always come from the column header. A column can provide a
language-neutral or business hint ("≥ 100") with `filterPlaceholder`, or clear
the hint with an empty string. `updateLabels()` refreshes the default search
and filter hints without replacing the inputs and preserves explicit hints,
including an empty string.

## Application labels (JSON)

`loadLabels()` fetches a flat JSON file with the same keys and applies it:

```js
await DataGrid.loadLabels("/i18n/data-grid.fr.json");
```

```json
{
  "itemsPerPage": "Éléments par page",
  "pageStatus": "Page {page} sur {pages}",
  "noData": "Aucune donnée"
}
```

## Official locales (modules)

Ready-made, self-applying locales ship in the package. Importing one calls
`setLabels()` for you; import it before creating grids:

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/data-grid-component@3/locales/fr.js"></script>
```

```js
import "data-grid-component/locales/fr";
```

For a dynamic switch, the application chooses which connected grids to refresh:

```js
const { default: labels } = await import("data-grid-component/locales/fr");
DataGrid.setLabels(labels);
for (const grid of document.querySelectorAll("data-grid")) {
    grid.updateLabels();
}
```

Available locales: `en`, `fr`, `nl`, `de`, `es`, `it`, `pt-BR`, `pt-PT`,
`zh-CN`, `ja`, `ko`, `ar`, `hi`, `ru`, `tr`, `id`, `pl`.

Available labels: `itemsPerPage`, `gotoPage`, `gotoFirstPage`, `gotoPrevPage`,
`gotoNextPage`, `gotoLastPage`, `pageRange`, `pageStatus`, `resultCount`,
`loadMore`, `loadedCount`, `loadedCountUnknown`, `selectedCount`, `selectAll`,
`selectRow`, `selectionActions`, `selectAllResults`, `selectAllMatching`,
`allSelected`, `allSelectedExcept`, `clearSelection`, `toggleActions`,
`showDetails`, `hideDetails`, `closeDialog`, `showHiddenColumns`,
`hideHiddenColumns`, `resizeColumn`, `columnActions`, `sortAscending`,
`sortDescending`, `clearSort`, `clearFilter`, `hideColumn`, `moveColumnLeft`,
`moveColumnRight`, `fitColumn`, `columns`, `columnFolded`, `filters`,
`filterColumn`, `filterChip`, `filterEmpty`, `filterNotEmpty`, `activeFilters`,
`removeFilter`, `clearFilters`, `search`, `noData`, `noResults`, `loading`,
`areYouSure`, `networkError`, `booleanTrue`, `booleanFalse`.

`noResults` (`No results for "{query}"`) replaces `noData` when a search is
active and yields nothing, unless `options.noData` overrides both.
