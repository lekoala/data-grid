# Plugins

The core knows `Plugin`, never a specific plugin name. Plugins are optional and
decoupled: register them once, the core instantiates one per grid.

## The plugin contract

Any object exposing one of these methods is a plugin (duck typing):

| Hook                         | Called when                                  |
|------------------------------|----------------------------------------------|
| `connected()`                | the grid connects (`_connected`)             |
| `disconnected()`             | the grid disconnects                         |
| `extendColumns(columns)`     | before the table structure renders           |
| `updateLabels()`             | the grid refreshes its translated labels     |
| `beforeRender()`             | before a render cycle                        |
| `afterRender(context)`       | after a render (`"table"` or `"body"`)       |
| `responsiveChanged(enabled)` | the `responsive` option changes              |
| `saveStateChanged(enabled)`  | the `saveState` option changes               |

```js
import { DataGrid } from "data-grid-component";
import BasePlugin from "data-grid-component/plugin";

class MyPlugin extends BasePlugin {
    afterRender(context) {
        if (context === "body") {
            console.log("rows rendered", this.grid.rows.length);
        }
    }
}

DataGrid.registerPlugins({ MyPlugin });
```

`registerPlugins` merges a map of constructors keyed by name into the current
registry; an existing name is overwritten. The core calls `new Plugin(grid)`
for every grid instance. `registeredPlugins()` returns a snapshot, so changing
the returned object does not alter future grids.

## Plugin-facing grid API

Built-in and third-party plugins may use the following stable grid operations:

- `grid.ownsControl(element)` checks that an event target belongs to this grid
  rather than to a nested grid.
- `grid.getColumns()` reads the normalized columns for the current render cycle.
- `grid.getPlugin(name)` reads another instantiated plugin when composing features.
- `grid.syncColumnVisibility()` reconciles header, filter and body cells after a
  plugin changes column visibility.
- `grid.query` reads a snapshot of the current query state.
- `grid.restoreQuery(query)` replaces the runtime query before the first load
  without triggering a refresh.

Third-party plugins can also use the public DataGrid methods documented in the
README. The source marks additional helpers used by built-in plugins with
`@plugin`. For example, column reordering calls `renderTable()` and
`renderBody()` to redraw the loaded data, row details calls
`renderDefaultCell(element, context)` to reuse cell formatting, and bulk actions
calls `ensureTopbar()` to reuse the topbar layout.

After the grid replaces or appends body rows, `afterRender("body")` runs with the
updated rows, pagination and aggregates in the DOM. The grid then dispatches
`bodyRendered`.

## Virtual columns

A plugin can inject columns through `extendColumns`. Columns added by plugins
use `virtual: true`, a stable `id` prefixed with `$`, a `position`
(`"start"` or `"end"`) and their own renderers:

```js
extendColumns(columns) {
    columns.unshift({
        id: "$myColumn",
        virtual: true,
        position: "start",
        sortable: false,
        renderHeaderCell: (th) => (th.textContent = ""),
        renderCell: (ctx) => document.createTextNode(String(ctx.rowIndex + 1)),
    });
}
```

The core creates the `<th>`/`<td>` and their structural attributes
(`data-column-id`, `scope`); renderers only fill them.

## Built-in plugins

| Plugin             | Option                        | What it does                                                               |
|--------------------|-------------------------------|----------------------------------------------------------------------------|
| `SelectableRows`   | `selectable` / `singleSelect` | checkbox/radio selection column                                            |
| `BulkActions`      | `bulkActions`                 | floating (or inline) bulk action bar for the selection                     |
| `RowActions`       | `actions`                     | inline actions; native popover menu when supported                         |
| `ResponsiveGrid`   | `responsive`                  | hide/show columns by priority when the grid runs out of room               |
| `RowDetails`       | `rowDetails`                  | expandable application-rendered content below a row                        |
| `ColumnResizer`    | `resizable`                   | drag-to-resize column handlers                                             |
| `DraggableHeaders` | `reorder`                     | drag-and-drop column reordering                                            |
| `ContextMenu`      | `menu`                        | column menus from the header or a right click; needs Popover               |
| `EditableColumn`   | `editable` columns            | inline editing (see `docs/editing.md`)                                     |
| `FixedHeight`      | `autoheight`                  | fills the table height on the last page                                    |
| `AutosizeColumn`   | `autosize`                    | sizes widthless columns to the widest cell of the loaded page              |
| `SaveState`        | `saveState`                   | persists query + column order, explicit visibility and user-resized widths |

`SaveState` requires an explicit, stable `id` on the `<data-grid>` element (or
the constructor `id` option). State persistence is disabled with a warning when
the component has only its automatically generated runtime id.

The persisted column array keeps the current order and a `hidden` flag for every
base column; `width` is stored per column only once the user actually resized it
(the array order is the column order). Columns added to the schema later are
kept in their authored position on restore.

`columnResized` includes the stable column `id`, the legacy `col` field name
and the `width` string. SaveState tracks resized widths by `id`, including
columns rendered with an `id` and no `field`.

The batteries-included entry (`data-grid.js`) registers them all and defines the
`<data-grid>` element.

`ContextMenu` keeps column actions and column visibility apart.

Column actions: a header right click opens a menu listing what the column can do
in the current state, through the public grid API:

- sort ascending / descending, and clear the sort when the column is sorted
  (sortable columns only; a header click still sorts directly);
- filter, when the grid shows filters through the Filters panel
  (`filterDisplay: "menu"`): opens the panel for that column;
- clear the filter, when the column is filterable and filtered;
- move left / right (`reorder`) and fit to content (`resizable`): the
  keyboard and touch alternatives to the header drags;
- hide the column (never the last one the user has not hidden).

One interaction per header. A header that only sorts keeps sorting on click.
When the column has an action no other control offers (today filtering without
a filter row, moving and fitting), the header's own button opens the menu
instead, marked with a caret, and sorting moves into that menu: there is never
a second button in the header, nothing revealed on hover, and the same header
works on touch. Virtual columns (selection, actions) never get a menu. A header
rendered by `renderHeaderCell`, or whose declarative title holds a link or a
control, is never restructured: it keeps its content and its menu opens on
right click only.

Column visibility: a Columns icon button in the topbar (its label is the
tooltip and its hidden text) opening a checkbox list of every base column, on
every pointer type. Columns folded by `ResponsiveGrid` stay checked and read
"(in details)" (`columnFolded` label).

The popovers are native `popover="auto"` lists: the browser owns light
dismissal and Escape; the shared popover wiring positions them, moves the focus
in on a keyboard opening and returns it to their button. A shared menu follows
the native toggle: another column's button closes it, a second activation opens
it there. Browsers without Popover keep sorting headers and get no Columns button,
and do not receive `preventDefault()` on right click, so they keep their
ordinary browser context menu.

`RowActions` uses a native Popover, kept aligned by `@lekoala/floating`, for its
compact `⋯` presentation. Unsupported browsers keep every action inline,
including when `collapseActions` is requested; no business action depends on
floating UI.

`ColumnResizer` tracks Pointer Events with pointer capture, so mouse and touch
both resize (coarse pointers get a wider hit area). The drag interactions
themselves stay deliberately pointer-driven; with `menu` enabled, the column
menu's move and fit actions are their keyboard and touch alternative. Without
`menu`, set widths through `column.width` and order through the
`options.columns` array followed by `renderTable()` instead — both are
persisted by `SaveState`.

## Row details

`rowDetails` receives `{ row, rowKey, grid }` and may return the same content
types as a cell renderer. Its detail row is separate from `.dg-data-row`, so it
does not participate in pagination, sorting or selection.

```js
const grid = new DataGrid({
    rowDetails: ({ row }) => {
        const details = document.createElement("dl");
        details.textContent = `Notes: ${row.notes}`;
        return details;
    },
});

const details = grid.getPlugin("RowDetails");
details.expand("customer-42");
details.collapse("customer-42");
details.toggle("customer-42");
details.collapseAll();
```

Use `rowDetailsStartOpen: true` to seed rows open. A toggle dispatches
`rowDetailsToggle` with `{ row, rowKey, expanded }`.

Use `rowDetailsAvailable: ({ row }) => Boolean(row.notes)` to disable the detail button for rows without notes.
With the default `null`, details stay available for every row. The predicate receives the same context as
`rowDetails` and should be side-effect free. The grid evaluates it on render and when an opening is requested.
Unavailable rows are skipped by `rowDetailsStartOpen`, `expand()` and `toggle()`. Responsive columns have their
own disclosure button when a predicate is configured, so their values stay reachable on every row.

### Dialog display

`detailsDisplay: "dialog"` (attribute `details-display="dialog"`) opens the
same feature in a modal `<dialog>` instead of an inline row. It is one of two
values, `"inline"` (default) or `"dialog"`, and it is initial-only like
`loading`: set it before the grid connects or from the constructor. A later
change is ignored, with a debug warning.

```html
<data-grid src="/api/users" responsive details-display="dialog"></data-grid>
```

`rowDetails` is optional in dialog mode. Without it, the grid composes a
**record sheet** from its own columns, in `grid.getColumns()` order:

- included: columns with a `field`, not `virtual`, not `attr`, and not
  `hidden: true` — so visible and responsive-hidden columns;
- excluded: `hidden: true` columns (even when editable), virtual columns such as
  `$actions`, `attr` columns, and columns without a `field` — even when they
  define a `renderCell`, since a computed display column is not row data;
- label: `column.title || column.field`;
- value: `column.renderCell` when present, otherwise the default renderer
  (transform, format and declarative cell templates included).

The sheet reuses the table renderers, so keep `renderCell` pure as for any body
rerender. A renderer that returns a node already attached to the table gets a
clone in the sheet; the row keeps its own cell. The sheet context has no `tr`
(unlike a body cell), so a renderer or formatter that reads `ctx.tr` must handle
its absence.

When `rowDetails` is also configured, it is **appended after** the sheet in the
same scrollable body (`.dg-details-app`). It complements the sheet: do not repeat
fields the sheet already displays. When the renderer returns nothing, only the
sheet remains.

In dialog mode, `rowDetailsAvailable` controls access to the whole dialog, including the record sheet.
With `responsiveToggle: false`, use `responsiveStartOpen: true` to display hidden columns inline.
Override `--dg-icon-details` to customize the dialog icon. See `demo/details.html` for a document icon and
disabled buttons in the same grid.

Behavior and limits:

- one dialog per grid and one session at a time: `expand()` on another row
  closes the previous one, then opens the new one; `expand()` on the row already
  open is a no-op and does not refresh the snapshot;
- the row control shows a consultation (eye) icon instead of the inline chevron.
  It keeps the same cell, size and focus ring, exposes `aria-haspopup="dialog"`
  and `aria-controls`, and has no `aria-expanded` (the row itself does not
  expand);
- `expand(rowKey)`, `collapse(rowKey)`, `toggle(rowKey)`, `isExpanded(rowKey)` and
  `collapseAll()` keep working; there is no `openDialog()` method;
- `rowDetailsToggle` fires `{ row, rowKey, expanded }` on open and on close
  (button, Escape or `collapse()`); disconnecting closes silently;
- `Escape` and the close button end the session. The backdrop does not close the
  dialog in this version;
- a body rerender (sort, filter, page change) does not close it: the content is
  a snapshot taken at open time. The same holds for `refresh()` or a replaced
  `dataSource`, even when the row disappears; `isExpanded()` keeps reporting the
  session until it closes;
- the dialog is a direct child of `<data-grid>`, outside `.dg-scroll`, so it
  inherits the grid theme tokens even in the top layer;
- a grid without a stable `rowKey` falls back to the row index for the sheet; a
  stable key is strongly recommended;
- the grid does not stack dialogs. If the application opens its own dialog (a
  full edit form, for example), close the grid one first.

`detailsDisplay: "dialog"` requires the `RowDetails` plugin; the
batteries-included entry registers it. Without the plugin the option is inert
and responsive keeps its own toggle.

### Customer inspector recipe

The [Customers demo](../demo/customers.html) styles this native modal as a side
drawer and adds Previous/Next buttons through application-owned `rowDetails`
content. The buttons call `expand(rowKey)` and traverse `grid.rows` by stable
keys: positions describe the current page, or loaded results with `pager="more"`.
They never load another page or change row selection.

The demo keeps its original return-focus target while moving between records.
It closes inspection on query changes, reloads, accepted body renders, and
disconnection. Detached navigation buttons cannot reopen an obsolete session.
This cleanup is application policy; the plugin's default snapshot behavior
described above still applies to other grids.

### Combining responsive columns and a dialog

With the default `rowDetailsAvailable: null`, each row has one dialog button and
the sheet displays its responsive-hidden values. `ResponsiveGrid` leaves the
responsive child row closed even with `responsiveStartOpen: true`, and
`responsiveToggle: false` still leaves the dialog button available.

With a `rowDetailsAvailable` predicate, responsive columns use a separate
chevron. If `responsiveToggle` is `false`, `responsiveStartOpen: true` makes
those columns visible inline, including on rows with a disabled dialog button.

`rowDetailsStartOpen` is ignored in dialog mode. The display mode is set before
connection and stays fixed for the lifetime of the grid.

### Application content

Application content is responsible for its own typography and colors. The grid
draws the sheet labels (`.dg-details-list dt`) and keeps the value cells quiet,
so a `renderCell` badge (or a declarative cell template) looks the same in the
table and in the sheet.


### Combining responsive columns and row details

Responsive columns and row details have different roles: responsive columns
adapt the table representation to the available width, while row details reveal
additional application content. By default, they share the row-details
disclosure: one control opens or closes both sections.

To keep responsive values visible while application details remain independently
collapsible, use the start-open presentation without a responsive toggle:

```js
const grid = new DataGrid({
    responsive: true,
    responsiveStartOpen: true,
    responsiveToggle: false,
    rowDetails: ({ row }) => renderCustomerActivity(row),
});
```

On narrow grids, hidden column values remain visible in a stacked child row and
the row-details chevron controls only the application details. This is useful
when responsive values are part of the baseline record presentation rather than
optional content.
