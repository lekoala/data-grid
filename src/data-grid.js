/**
 * Data Grid Web component
 * https://github.com/lekoala/data-grid
 */

import {
    applyColumnDefinition,
    getColumnAlign,
    getColumnFilterType,
    getFirstFilterOption,
    isColumnFolded,
    isColumnHidden,
    isPercentColumn,
    orderColumns,
    sanitizeRowAttribute,
} from "./columns.js";
import BaseElement from "./core/base-element.js";
import { ArrayDataSource, FetchDataSource, normalizeTotal } from "./data-source.js";
import {
    declarativeCells,
    declarativeHeaderContent,
    parseDeclarativeTable,
    rowsFromTable,
} from "./declarative-table.js";
import {
    filterControlCanRepresent,
    filterControlText,
    filterDisplayText,
    parseDateFilterQuery,
    parseTextFilterQuery,
} from "./filter-query.js";
import { DEFAULT_LABELS } from "./labels.js";
import { normalizeQuery, sameQuery } from "./query-state.js";
import { readStateBlock } from "./state-block.js";
import addSelectOption from "./utils/addSelectOption.js";
import applyContent from "./utils/applyContent.js";
import { parseEnumAttribute, parseIntegerListAttribute } from "./utils/attributes.js";
import camelize from "./utils/camelize.js";
import { applyCellTemplate, collectCellTemplates } from "./utils/cellTemplate.js";
import { MIN_COLUMN_WIDTH } from "./utils/columnWidth.js";
import { normalizeControlClasses, refreshControlClasses, setIconLabel, styleControl } from "./utils/controlClasses.js";
import debounce from "./utils/debounce.js";
import { dispatch } from "./utils/dispatch.js";
import { off, on } from "./utils/events.js";
import formatValue, { getFormatDefaults } from "./utils/formatValue.js";
import getTextWidth from "./utils/getTextWidth.js";
import {
    clearMultiSelect,
    createMultiSelect,
    readMultiSelect,
    setMultiSelectValues,
    updateMultiSelectSummary,
} from "./utils/multiSelectFilter.js";
import { closePopover, supportsPopover } from "./utils/popover.js";
import { anchorPopover, attachPopoverPositioning, releasePopovers } from "./utils/positionPopover.js";
import randstr from "./utils/randstr.js";
import { createSpanningRow } from "./utils/spanningRow.js";
import { markGeneratedId } from "./utils/stableElementId.js";
import transformValue from "./utils/transformValue.js";

/** @typedef {import("./data-source.js").DataSource} DataSource */
/** @typedef {import("./data-source.js").QueryState} QueryState */
/** @typedef {import("./data-source.js").PageResult} PageResult */
/** @typedef {import("./data-source.js").FilterState} FilterState */
/** @typedef {import("./data-source.js").FilterOption} FilterOption */

/** @typedef {Record<string, any>} Row */

/**
 * Host classes by control role. Empty strings retain the grid skin.
 * @typedef {Object} ControlClasses
 * @property {string} button Pagination, bulk actions and load more
 * @property {string} action Row actions (buttons and links)
 * @property {string} input Search and page number
 * @property {string} select Page size
 * @property {string} check Selection, select all, checkbox editors, column and multi-value filter menus
 * @property {string} radio Single row selection
 */

/** @type {ControlClasses} */
const defaultControlClasses = { button: "", action: "", input: "", select: "", check: "", radio: "" };

/**
 * Content accepted from render callbacks.
 * @typedef {string|number|boolean|Node|{html: string}|null|undefined} RenderContent
 */

/**
 * Options of the `date`/`datetime` formatters: native `Intl.DateTimeFormatOptions`
 * plus the `style` shortcut that maps to `dateStyle`/`timeStyle`. Explicit Intl
 * options win over the shortcut; granular component options suppress the
 * automatic default style.
 * @typedef {Intl.DateTimeFormatOptions & {
 *   style?: "full"|"long"|"medium"|"short"
 * }} DateFormatOptions
 */

/**
 * Options of the `number` formatter: native `Intl.NumberFormatOptions`. The
 * `currency`/`unit` shortcuts imply `style` unless it is set explicitly.
 * @typedef {Intl.NumberFormatOptions} NumberFormatOptions
 */

/**
 * Column definition
 * @typedef Column
 * @property {String} [field] - the key in the data, unique across columns (sorting, filtering, `getCol` and state persistence rely on it)
 * @property {String} [id] - stable identifier (defaults to field). Plugin columns use "$..." ids.
 * @property {Boolean} [virtual] - injected by a plugin
 * @property {"start"|"end"} [position] - order group for plugin columns
 * @property {"start"|"end"|null} [frozen] - keep the column pinned to the inline start or end edge while scrolling (pair with position "start"/"end")
 * @property {String} [title] - the title to display in the header (defaults to "field" if not set)
 * @property {Number} [width] - the preferred width of the column (auto otherwise); a user resize commits back into this value at runtime (SaveState module)
 * @property {Number} [minWidth] - the column is never compressed below this width
 * @property {"start"|"center"|"end"|null} [align] - horizontal alignment of header, body, aggregate and filter cells, defaults to the formatter default when `format` is set (e.g. `number` -> `end`, `boolean` -> `center`)
 * @property {"boolean"|"date"|"datetime"|"number"|null} [format] - built-in value formatter (boolean | date | datetime | number). Use renderCell for custom DOM rendering.
 * @property {DateFormatOptions|NumberFormatOptions} [formatOptions] - Intl options for the `format` formatter, after applying the formatter defaults and convenience inferences
 * @property {"sum"|"avg"} [summary] - display a numeric aggregate from meta.aggregates[field] in a generated tfoot; the source calculates it over all matching results before pagination
 * @property {String} [class] - class to set on the column (target body or header with th.class or td.class)
 * @property {String|((ctx: CellContext) => String|null|undefined)} [cellClass] - class(es) for body cells only, evaluated per row at render time. Unlike `class`, never applied to header or filter cells
 * @property {String} [attr] - don't render the column and set a matching attribute on the row with the value of the field. The attribute name is developer-controlled but the value comes from row data, so event-handler names (e.g. `attr: "onclick"`) and non-string values are refused during column normalization
 * @property {Boolean} [hidden] - hide the column
 * @property {Boolean} [sortable] - disable sorting for this column (defaults to the grid-wide `sortable`)
 * @property {Boolean} [filterable] - disable filtering for this column (defaults to the grid-wide `filterable`)
 * @property {Boolean} [wrap] - allow this column's data cells to wrap (defaults to the grid-wide `wrap`)
 * @property {"uppercase"|"lowercase"|"array"|ValueTransform|null} [transform] - transforms the value displayed by the default cell renderer. Use renderCell for custom DOM/content rendering.
 * @property {Boolean} [editable] - replace with input (EditableColumn module)
 * @property {String} [editableType] - type of input, "select" for a select editor fed by editableOptions, or "checkbox" for booleans (EditableColumn module)
 * @property {Array<String|{value: (String|Number), label: (String|Number)}>} [editableOptions] - options of the select editor; the current value is reflected as data-value on the control (EditableColumn module)
 * @property {(value: *, ctx: EditContext) => (Boolean | String)} [validate] - (value, { row, column, grid }) => Boolean | error message (EditableColumn module)
 * @property {Number} [responsive] - the higher the value, the sooner it will be hidden, disable with 0 (ResponsiveGrid module)
 * @property {Boolean} [responsiveHidden] - hidden through responsive module (ResponsiveGrid module)
 * @property {"text"|"select"|"boolean"|"number"|"date"|null} [filterType] - filter control mode, defaults to the formatter hint when `format` is set (boolean: tri-state select, number: numeric input with typed equality, date: partial YYYY-MM-DD prefix match), otherwise "text"
 * @property {String|null} [filterPlaceholder] - a visible hint for the filter control (defaults to the translated generic filter placeholder; an empty string clears it)
 * @property {Array<any>} [filterList] - defines the business options of a select filter. An empty option is prepended automatically unless the list already contains one. When defined, it overrides the default behaviour where the filter select elements are populated by the unique values from the corresponding column records.
 * @property {FilterOption} [firstFilterOption] - defines the empty first option of a select filter. defaults to {value: "", text: ""}
 * @property {Boolean} [filterMultiple] - supported select filters use a checkbox popover and emit `in`; older
 * browsers fall back to a single select emitting `eq`
 * @property {(th: HTMLTableCellElement, ctx: CellContext) => void} [renderHeaderCell] - optional custom header cell renderer (the core creates the <th>)
 * @property {(th: HTMLTableCellElement, ctx: CellContext) => void} [renderFilterCell] - optional custom filter cell renderer
 * (the core creates the <th>). Any element whose id starts with `dg-filter` and whose `data-name` is the column field
 * is a grid filter control, whatever its tag: a `<select>` applies `eq` on change, any other element `contains` from
 * its `value` after `filterDelay`, and `filterData()` / `clearFilters()` read and empty it. An application-owned
 * control avoids that id prefix (or omits `data-name`): it applies its filter through `setQuery()` and follows the
 * query on its own, `clearFilters()` does not reset it
 * @property {(ctx: CellContext) => RenderContent} [renderCell] - optional custom cell renderer returning content (primitive -> textContent, Node -> append, { html } -> innerHTML)
 * @property {(ctx: EditorContext) => RenderContent} [renderEditor] - replace the built-in editable controls with an application-owned editor for this column (EditableColumn module). Only used when the column is `editable`; display stays `format`/`renderCell`. Content follows the same RenderContent protocol.
 */

/**
 * Context passed to an application-owned custom editor (`column.renderEditor`).
 * The plugin keeps ownership of coercion, validation and the cancelable
 * `edit` event; the editor owns its presentation and decides when to commit
 * or cancel.
 * @typedef {Object} EditorContext
 * @property {DataGrid} grid
 * @property {Column} column
 * @property {Row} row
 * @property {String} value - the current field value rendered like the built-in editors (empty string when absent or null)
 * @property {(value: *) => boolean} commit - validate and commit the given value; resolves to `true` when accepted (mutation + `edit` event), `false` when a validation failed or an `edit` listener called `preventDefault()` (the row is reverted)
 * @property {() => void} cancel - abandon the edit without mutating the row
 */

/**
 * Render context passed to header/filter/cell renderers. Only `grid` and
 * `column` are always present.
 * @typedef {Object} CellContext
 * @property {DataGrid} grid
 * @property {Column} column
 * @property {Row} [row]
 * @property {Number} [rowIndex]
 * @property {any} [value]
 * @property {HTMLTableRowElement} [tr] - the rendered row; absent when the row details dialog reuses a cell renderer for its record sheet
 * @property {HTMLTableCellElement} [sampleTh]
 * @property {Number} [availableWidth]
 * @property {Number} [colMaxWidth]
 */

/**
 * Context passed to column and grid-level editor validators.
 * @typedef {Object} EditContext
 * @property {DataGrid} grid
 * @property {Column} column
 * @property {Row} row
 */

/**
 * Custom cell value transformer: `(value, ctx) => *`. Returns the value to
 * display in the default cell renderer.
 * @typedef {(value: *, ctx: CellContext) => *} ValueTransform
 */

/**
 * Row action context passed to `visible`, `disabled`, `href` and `confirm`.
 * @typedef {Object} ActionContext
 * @property {DataGrid} grid
 * @property {Action} action
 * @property {String} rowKey
 */

/**
 * Context passed to an action content renderer.
 * @typedef {Object} ActionRenderContext
 * @property {DataGrid} grid
 * @property {Action} action
 * @property {Row} row
 */

/**
 * Row action
 * @typedef Action
 * @property {String} name - the name of the action (button[data-action])
 * @property {String} [label] - the button label and accessible name
 * @property {"default"|"primary"|"danger"} [intent] - visual intent (defaults to "default")
 * @property {String | ((row: Row, ctx: ActionContext) => String)} [href] - link for the action (string with {field} interpolation or a resolver)
 * @property {(row: Row, ctx: ActionContext) => Boolean} [visible] - hides the action when falsy
 * @property {Boolean | ((row: Row, ctx: ActionContext) => Boolean)} [disabled] - disables the action when truthy (blocks the click)
 * @property {(ctx: ActionRenderContext) => RenderContent} [render] - replaces the button content (label stays the accessible name)
 * @property {Boolean | String | ((row: Row, ctx: ActionContext) => Boolean | String)} [confirm] - boolean (generic label), message string, or resolver
 * @property {Boolean} [default] - is the default row action (only the first resolved default per row applies)
 * @property {String} [class] - the class for the button
 */

/**
 * Context passed to bulk-action confirmation resolvers.
 * @typedef {Object} BulkActionContext
 * @property {DataGrid} grid
 * @property {BulkAction} action
 */

/**
 * Bulk action applied to the whole selection, server-first.
 * @typedef BulkAction
 * @property {String} name - the name of the action
 * @property {String} [class] - additional host classes for the button
 * @property {String} label - the label of the button
 * @property {"default"|"primary"|"danger"} [intent] - visual intent (defaults to "default")
 * @property {Boolean | String | ((selection: SelectionState, ctx: BulkActionContext) => Boolean | String)} [confirm] - boolean (generic label), message string, or resolver
 */

/**
 * Row selection state. Single source of truth, lives in the core.
 * - "explicit": the selected row keys are in `ids`
 * - "all": every matching row is selected except the ones in `except` (server-first)
 * @typedef {Object} SelectionState
 * @property {"explicit"|"all"} mode
 * @property {Set<String>} ids - selected row keys (mode "explicit")
 * @property {Set<String>} except - unselected row keys (mode "all")
 */

/**
 * Context passed to the row-details renderer and availability predicate.
 * @typedef {Object} RowDetailsContext
 * @property {DataGrid} grid
 * @property {Row} row
 * @property {String} rowKey
 */

/** @typedef {import("./core/base-plugin.js").Plugin} Plugin */
/** @typedef {import("./core/base-plugin.js").PluginConstructor} PluginConstructor */
/** @typedef {import("./core/base-plugin.js").PluginRegistry} PluginRegistry */
/** @typedef {import("./core/base-plugin.js").PluginInstances} PluginInstances */

/**
 * Available data grid options, plugins included
 * @typedef Options
 * @property {Partial<ControlClasses>|null} [controlClasses] Host control classes; null follows global defaults
 * @property {?String} id Custom id for the grid
 * @property {?String} src An URL to a server-side endpoint (FetchDataSource)
 * @property {Record<string, any>} params Extra constant HTTP params passed to FetchDataSource
 * @property {DataSource|Row[]|null} [dataSource] Custom data source or local rows (defaults to FetchDataSource or ArrayDataSource)
 * @property {"eager"|"lazy"} [loading] Load immediately on connect ("eager") or defer the first data source load until the grid is near the viewport ("lazy"; only affects async sources)
 * @property {Boolean} debug Log actions in DevTools console
 * @property {Boolean} sortable Allows a sort by column functionality
 * @property {Boolean} filterable Allows a filtering functionality
 * @property {"row"|"menu"} [filterDisplay] Filter presentation: a filter row under the headers ("row", default) or a Filters panel opened from the topbar and the column menus, active filters shown as chips ("menu"; needs Popover, older browsers and custom `renderFilterCell` columns keep the row)
 * @property {String} dir Dir
 * @property {"compact"|"default"|"comfortable"} [density] Row density (maps to --dg-padding-* tokens)
 * @property {Number[]} pageSizes Available page size options
 * @property {Boolean} showPageSize Shows the page size select element
 * @property {Boolean} showPageInput Shows the active page jump field
 * @property {Column[]} columns Available columns
 * @property {Action[]} actions Row actions (RowActions module)
 * @property {Boolean} rowActions Activate the row actions column even without static `actions` (server/HTML driven $actions)
 * @property {(ctx: ActionRenderContext) => RenderContent} [actionRenderer] - global action renderer, applied when an action has no render
 * @property {Boolean} collapseActions Group actions in a native anchored popover when supported (RowActions module)
 * @property {Boolean} wrap Allow data cells to wrap over multiple lines
 * @property {Boolean} snapColumns Snap horizontal scrolling near column starts
 * @property {Boolean} resizable Make columns resizable (ColumnResizer module)
 * @property {Boolean} selectable Allow multi-selecting rows with a checkboxes (SelectableRows module)
 * @property {Boolean} selectVisibleOnly Select all only selects visible rows (SelectableRows module)
 * @property {Boolean} selectMatching Offer "select all matching" in the floating bulk bar once the whole page is selected; the resulting `mode: "all"` selection must be supported by the bulk action handler (BulkActions module)
 * @property {Boolean} singleSelect Enables single row select with radio buttons - no need to set selectable (SelectableRows module)
 * @property {"action"|"select"|"none"} [rowClick] What a click on a data row does: "action" runs the row's default action (RowActions), "select" toggles the row selection, "none" disables row clicks
 * @property {String | ((row: Row) => String | Number)} [rowKey] The field name or a function resolving a stable row key (defaults to "id")
 * @property {String | ((row: Row, index: Number) => String) | null} [rowLabel] Field name or a resolver for the human-readable label of a row, used for accessible control names (falls back to rowKey, then index)
 * @property {BulkAction[]} [bulkActions] Bulk actions applied to the current selection (BulkActions module)
 * @property {"floating"|"inline"} [bulkActionsDisplay] Show bulk actions in a bar floating over the grid while a selection exists ("floating", default) or in the topbar ("inline", BulkActions module). Initial-only.
 * @property {Boolean} autosize Compute column sizes based on given data (Autosize module)
 * @property {Boolean} enterMovesDown Enter commits and moves the editing focus one row down in the same column (EditableColumn module)
 * @property {Boolean} autoheight Adjust height so that it matches table size (FixedHeight module)
 * @property {Boolean} autohidePager auto-hides the pager when number of records falls below the selected page size
 * @property {"pages"|"more"} [pager] Result navigation mode: "pages" replaces rows on page change, "more" appends transport chunks through loadMore() while query.page stays 1
 * @property {Boolean} menu Column menus: a header button (and right click) opens the column actions and visibility, when Popover is supported (ContextMenu module)
 * @property {Boolean} reorder Allows a column reordering functionality (DraggableHeaders module)
 * @property {Boolean} responsive Change display mode on small screens (ResponsiveGrid module)
 * @property {Boolean} responsiveToggle Show toggle column (ResponsiveGrid module)
 * @property {Boolean} responsiveStartOpen Open responsive detail rows by default when columns are hidden (ResponsiveGrid module)
 * @property {((ctx: RowDetailsContext) => RenderContent)|null} [rowDetails] Render expanded row content (RowDetails module)
 * @property {((ctx: RowDetailsContext) => boolean)|null} [rowDetailsAvailable] Enable the detail control for this row (RowDetails module)
 * @property {Boolean} rowDetailsStartOpen Open row details by default (RowDetails module)
 * @property {"inline"|"dialog"} [detailsDisplay] Render row details below the row ("inline") or in a modal dialog ("dialog", RowDetails module). Initial-only.
 * @property {Number} filterDelay Debounce delay in milliseconds before a text filter is applied (0 = immediate). Enter and select changes apply immediately.
 * @property {Boolean} searchable Show the global search input (core, not a plugin)
 * @property {?String} searchPlaceholder Visible search hint (null uses the translated search label with an ellipsis)
 * @property {Number} searchDelay Debounce delay in milliseconds before the global search is applied (0 = immediate)
 * @property {Number} minSearchLength Minimum number of characters before a search is applied (0 = always)
 * @property {Boolean} saveState Persist the query, column order, explicit visibility and user-resized column widths (SaveState module)
 * @property {?String} errorMessage A generic text to be displayed in footer when error occurs.
 * @property {?String} noData A custom text to be displayed when no data is loaded. This is different from the generic labels.noData that applies for data-grid as a component.
 * @property {?String} caption A table caption, providing the accessible name of the table (falls back to aria-labelledby, then aria-label)
 * @property {?QueryState} [initialQuery] Initial runtime query state
 * @property {?PageResult} [initialResult] Initial result to display without loading the data source
 * @property {(value: *, ctx: EditContext) => (Boolean | String)} [validate] Grid-level editor validator, fallback when a column has no validate (EditableColumn module)
 */

/**
 * Available labels that can be translated
 * @typedef Labels
 * @property {String} itemsPerPage
 * @property {String} gotoPage
 * @property {String} gotoFirstPage
 * @property {String} gotoPrevPage
 * @property {String} gotoNextPage
 * @property {String} gotoLastPage
 * @property {String} pageRange - visible results window, the face of the page size control, with {from}, {to} and {total}
 * @property {String} pageStatus
 * @property {String} resultCount
 * @property {String} loadMore - progressive pager button ("more" mode)
 * @property {String} loadedCount - progressive pager status ("more" mode), with {count} and {total}
 * @property {String} loadedCountUnknown - progressive pager status without COUNT(*) ("more" mode), with {count}
 * @property {String} selectedCount
 * @property {String} selectAll
 * @property {String} selectRow
 * @property {String} selectionActions - accessible name of the floating bulk actions bar
 * @property {String} selectAllResults - floating bar prompt extending a full page to every match, with {total}
 * @property {String} selectAllMatching - same prompt when the total is unknown
 * @property {String} allSelected - floating bar count for an all-results selection without a known total
 * @property {String} allSelectedExcept - all-results selection with {count} excluded rows and no known total
 * @property {String} clearSelection - accessible name of the floating bar clear button
 * @property {String} toggleActions
 * @property {String} showDetails
 * @property {String} hideDetails
 * @property {String} closeDialog - accessible name of the details dialog close button
 * @property {String} showHiddenColumns
 * @property {String} hideHiddenColumns
 * @property {String} resizeColumn
 * @property {String} columnActions - header button opening the column menu, with {column}
 * @property {String} sortAscending
 * @property {String} sortDescending
 * @property {String} clearSort
 * @property {String} clearFilter
 * @property {String} hideColumn
 * @property {String} moveColumnLeft - column menu, moves towards the visual left (direction aware)
 * @property {String} moveColumnRight
 * @property {String} fitColumn - column menu, sizes the column to its loaded content
 * @property {String} columns - column visibility control
 * @property {String} columnFolded - a column folded into the row details by the responsive plugin, with {column}
 * @property {String} filters - Filters panel and its topbar button (`filterDisplay: "menu"`)
 * @property {String} filterColumn - column menu item opening the Filters panel, and default text-filter placeholder
 * @property {String} filterChip - active filter chip, with {column} and {value}
 * @property {String} filterEmpty - readable value of an `empty` filter
 * @property {String} filterNotEmpty - readable value of a `notEmpty` filter
 * @property {String} activeFilters - accessible name of the active filter chips group
 * @property {String} removeFilter - chip remove button, with {filter} (the chip text)
 * @property {String} clearFilters - removes every active filter
 * @property {String} search
 * @property {String} noData
 * @property {String} noResults - empty state when a search yields nothing, with {query}
 * @property {String} loading
 * @property {String} areYouSure
 * @property {String} networkError
 * @property {String} booleanTrue - accessible label of a `format: "boolean"` cell with a true value
 * @property {String} booleanFalse - accessible label of a `format: "boolean"` cell with a false value
 */

/**
 * List of registered plugin constructors
 * @type {PluginRegistry}
 */
let plugins = {};

/**
 * Transient per-input state (IME composition flag + debounce instance) for the
 * core text controls (global search + text column filters). Keyed weakly by the
 * input element so it never roots detached nodes.
 * @typedef {Object} TextInputState
 * @property {Boolean} composing
 * @property {((...args: any[]) => void) & { cancel: () => void, flush: () => void, pending: () => Boolean }} apply The debounced update, with cancel()/flush()/pending() control
 */

/**
 * @type {WeakMap<HTMLInputElement, TextInputState>}
 */
const textInputState = new WeakMap();

/**
 * @type {Labels}
 */
let labels = { ...DEFAULT_LABELS };

const LABEL_PLACEHOLDER_PATTERN = /\{(\w+)\}/g;
const CORE_EVENTS = [
    "click",
    "change",
    "input",
    "keydown",
    "mouseover",
    "compositionstart",
    "compositionend",
    "columnResized",
    "columnReordered",
    "columnVisibility",
];

/**
 * @param {string} template
 * @param {Record<string, string | number>} values
 * @returns {string}
 */
function formatLabel(template, values) {
    return template.replace(LABEL_PLACEHOLDER_PATTERN, (_, key) => String(values[key] ?? ""));
}

/**
 * Enforce the row attribute contract on one column: refuse event-handler names
 * and non-string values so a row value can never become code.
 * @param {Column} column
 */
function normalizeRowAttribute(column) {
    if (!column.attr) {
        return;
    }
    const attr = sanitizeRowAttribute(column.attr);
    if (!attr) {
        // Never interpolate: a Symbol or a null-prototype object throws on
        // string conversion, and refusing the value must not fail the render.
        console.error("Refused column attr", column.attr, "must be a non-event-handler string");
    }
    column.attr = attr;
}

/**
 * Whether a column displays a source aggregate in the generated footer.
 * Virtual and row-attribute columns never do.
 * @param {Column} column
 * @returns {boolean}
 */
function isSummaryColumn(column) {
    return Boolean(
        !column.virtual && !column.attr && column.field && (column.summary === "sum" || column.summary === "avg"),
    );
}

/**
 * Defaults shared by the instance getter and the static inspection API.
 * Mutable collection values are copied by createDefaultOptions().
 * @type {Record<string, any>}
 */
const DEFAULT_OPTIONS = {
    controlClasses: null,
    id: null,
    src: "",
    params: {},
    loading: "eager",
    debug: false,
    sortable: false,
    filterable: false,
    menu: false,
    reorder: false,
    dir: "ltr",
    density: "default",
    pageSizes: [10, 25, 50, 100, 250],
    showPageSize: true,
    showPageInput: true,
    columns: [],
    actions: [],
    rowActions: false,
    collapseActions: false,
    selectable: false,
    selectVisibleOnly: true,
    selectMatching: false,
    singleSelect: false,
    rowClick: "action",
    rowKey: "id",
    rowLabel: null,
    bulkActions: [],
    bulkActionsDisplay: "floating",
    resizable: false,
    autosize: false,
    enterMovesDown: false,
    wrap: false,
    snapColumns: false,
    autoheight: true,
    autohidePager: false,
    pager: "pages",
    responsive: false,
    responsiveToggle: true,
    responsiveStartOpen: false,
    rowDetails: null,
    rowDetailsAvailable: null,
    rowDetailsStartOpen: false,
    detailsDisplay: "inline",
    filterDelay: 300,
    filterDisplay: "row",
    searchable: false,
    searchPlaceholder: null,
    searchDelay: 300,
    minSearchLength: 0,
    saveState: false,
    errorMessage: "",
    noData: "",
    caption: "",
    initialQuery: null,
    initialResult: null,
    dataSource: null,
};

/**
 * The serializable HTML option surface of DataGrid: attribute name, option
 * name and parsing only. Runtime reactions belong to #optionChanged().
 * @type {Record<string, {type?: "boolean"|"integer"|"number"|"string", option?: string, parse?: (value: string) => any}>}
 */
const OPTION_ATTRIBUTES = {
    src: { type: "string" },
    loading: { parse: (value) => parseEnumAttribute(value, ["eager", "lazy"], "eager") },
    sortable: { type: "boolean" },
    filterable: { type: "boolean" },
    "filter-delay": { option: "filterDelay", type: "integer" },
    "filter-display": {
        option: "filterDisplay",
        parse: (value) => parseEnumAttribute(value, ["row", "menu"], "row"),
    },
    searchable: { type: "boolean" },
    "search-placeholder": { option: "searchPlaceholder", type: "string" },
    "search-delay": { option: "searchDelay", type: "integer" },
    "min-search-length": { option: "minSearchLength", type: "integer" },
    responsive: { type: "boolean" },
    "responsive-toggle": { option: "responsiveToggle", type: "boolean" },
    "responsive-start-open": { option: "responsiveStartOpen", type: "boolean" },
    "row-details-start-open": { option: "rowDetailsStartOpen", type: "boolean" },
    "details-display": {
        option: "detailsDisplay",
        parse: (value) => parseEnumAttribute(value, ["inline", "dialog"], "inline"),
    },
    selectable: { type: "boolean" },
    "single-select": { option: "singleSelect", type: "boolean" },
    "select-visible-only": { option: "selectVisibleOnly", type: "boolean" },
    "select-matching": { option: "selectMatching", type: "boolean" },
    "row-click": {
        option: "rowClick",
        parse: (value) => parseEnumAttribute(value, ["action", "select", "none"], "action"),
    },
    "row-key": { option: "rowKey", type: "string" },
    "row-label": { option: "rowLabel", type: "string" },
    "collapse-actions": { option: "collapseActions", type: "boolean" },
    "save-state": { option: "saveState", type: "boolean" },
    "no-data": { option: "noData", type: "string" },
    "error-message": { option: "errorMessage", type: "string" },
    "page-sizes": { option: "pageSizes", parse: parseIntegerListAttribute },
    "row-actions": { option: "rowActions", type: "boolean" },
    reorder: { type: "boolean" },
    menu: { type: "boolean" },
    wrap: { type: "boolean" },
    "snap-columns": { option: "snapColumns", type: "boolean" },
    autosize: { type: "boolean" },
    "enter-moves-down": { option: "enterMovesDown", type: "boolean" },
    resizable: { type: "boolean" },
    autoheight: { type: "boolean" },
    "autohide-pager": { option: "autohidePager", type: "boolean" },
    pager: { parse: (value) => parseEnumAttribute(value, ["pages", "more"], "pages") },
    "bulk-actions-display": {
        option: "bulkActionsDisplay",
        parse: (value) => parseEnumAttribute(value, ["floating", "inline"], "floating"),
    },
    "show-page-size": { option: "showPageSize", type: "boolean" },
    "show-page-input": { option: "showPageInput", type: "boolean" },
    debug: { type: "boolean" },
    dir: { type: "string" },
    density: { parse: (value) => parseEnumAttribute(value, ["compact", "default", "comfortable"], "default") },
};

/** Initial QueryState attributes, consumed directly by setupInitialState(). @type {Record<string, {type: "integer"}>} */
const INITIAL_ATTRIBUTES = {
    page: { type: "integer" },
    "page-size": { type: "integer" },
};

/** Option attributes that become immutable at the first connection. */
const INITIAL_ONLY_ATTRIBUTES = new Set(["loading", "details-display", "bulk-actions-display"]);

/**
 * @returns {Record<string, any>}
 */
function createDefaultOptions() {
    return {
        ...DEFAULT_OPTIONS,
        params: { ...DEFAULT_OPTIONS.params },
        pageSizes: [...DEFAULT_OPTIONS.pageSizes],
        columns: [],
        actions: [],
        bulkActions: [],
    };
}

/**
 * Parse an option boolean. Presence is true, except for the explicit string
 * "false", which makes server-rendered boolean configuration practical.
 * @param {string} value
 * @returns {boolean}
 */
function parseBooleanOption(value) {
    return value !== "false";
}

/**
 * Parse a numeric option without ever returning NaN or a truncated value.
 * @param {string} value
 * @param {"integer"|"number"} type
 * @returns {number|undefined}
 */
function parseNumberAttribute(value, type) {
    if (value.trim() === "") {
        return undefined;
    }
    const number = Number(value);
    if (!Number.isFinite(number)) {
        return undefined;
    }
    return type === "integer" && !Number.isInteger(number) ? undefined : number;
}

/**
 * @param {string} name
 * @param {string|null} value
 * @returns {{option: string, value: any}|null}
 */
function parseOptionAttribute(name, value) {
    const config = OPTION_ATTRIBUTES[name];
    if (!config || value === null) {
        return null;
    }

    const option = config.option ?? camelize(name);
    let parsed;
    if (config.parse) {
        parsed = config.parse(value);
    } else {
        switch (config.type) {
            case "boolean":
                parsed = parseBooleanOption(value);
                break;
            case "integer":
            case "number":
                parsed = parseNumberAttribute(value, config.type);
                break;
            default:
                parsed = value;
        }
    }

    // Invalid numeric input leaves the previous/default value active.
    return parsed === undefined ? null : { option, value: parsed };
}

/**
 * Enforce the option invariant needed before the DataGrid private brand exists.
 * BaseElement invokes `_ready()` from `super()`, so that first call cannot use
 * a private method on the subclass.
 * @param {Options} options
 */
function normalizeSelectionOptions(options) {
    if (options.singleSelect) {
        options.selectable = true;
    }
}

/**
 */
class DataGrid extends BaseElement {
    /** Undefined until the initial declarative labels have been read.
     * @type {Partial<Labels>|null|undefined} */
    #instanceLabels;
    /** @type {Record<string, any>} */
    #optionDefaults;
    /** @type {String} */
    #filterSelector;
    /** Filters panel (`filterDisplay: "menu"`), created on first use.
     * @type {HTMLDivElement|null} */
    #filterPanel;
    /** Rendered chips, to skip rebuilds (and focus loss) when nothing changed.
     * @type {String} */
    #chipsSignature;
    /** @type {String} */
    #excludedRowElementSelector;
    /** @type {PluginInstances} */
    #plugins;
    /** @type {QueryState} */
    #initialQuery;
    /** @type {QueryState} */
    #query;
    /** Last transport page loaded in pager "more" mode, or 0 before success (query.page stays 1).
     * @type {Number} */
    #loadedPage;
    /** Whether another chunk may exist in pager "more" mode: the only
     * exhaustion signal the footer and loadMore() read.
     * @type {Boolean} */
    #hasMore;
    /** @type {SelectionState} */
    #selection;
    /** @type {Number} */
    #requestSeq;
    /** @type {AbortController|null} */
    #controller;
    /** Result describing the page of the resolved initial query. Read once
     * on the first connect, taken by the first init() and discarded by any
     * explicit load(): it never outlives the intent it was rendered for.
     * @type {PageResult|null} */
    #initialResult;
    /** Whether the first connect already seeded the initial state.
     * @type {Boolean} */
    #seeded;
    /** Connection cycle, bumped by _disconnected(): setup work awaited
     * across a disconnect belongs to a stale cycle and stops there.
     * @type {Number} */
    #cycle;
    /** @type {Column[]} */
    #columns;
    /** @type {Map<String, HTMLTemplateElement>} */
    #cellTemplates;
    /** @type {WeakSet<HTMLTemplateElement>} */
    #warnedTemplates;
    /** @type {Set<String>} */
    #warnedUnmatchedTemplates;
    /** @type {Set<String>} */
    #warnedDuplicateTemplates;
    /** @type {IntersectionObserver|null} */
    #loadObserver;
    /** @type {Boolean} */
    #lazyPending;

    /** @type {ResizeObserver|null} */
    #scrollObserver;
    /** Number of records the current body DOM renders, or null when the body
     * shows an empty or error state that an append cannot sit on. Progressive
     * chunks append only when the projection still matches the model.
     * @type {Number|null} */
    #renderedCount;
    /** @type {Number|null} */
    #frozenFrame;

    /**
     * Create a grid with JavaScript options. Use `rowDetailsAvailable` to control per-row access to details.
     * @public
     * @param {Partial<Options>} [options]
     */
    constructor(options = {}) {
        super(options);
        if (this.options.controlClasses != null) {
            this.options.controlClasses = normalizeControlClasses(this.options.controlClasses);
        }

        // Attribute removal returns to the documented default value. While an
        // attribute is present it still overrides constructor options.
        this.#optionDefaults = createDefaultOptions();

        this.#filterSelector = "[id^=dg-filter]";
        this.#filterPanel = null;
        this.#chipsSignature = "";
        this.#excludedRowElementSelector =
            "a,button,input,select,textarea,[contenteditable]:not([contenteditable='false']),[data-row-click-ignore]";

        /**
         * Instantiated plugins, keyed by their registration name.
         * @type {PluginInstances}
         */
        this.#plugins = this.#initPlugins();

        /**
         * Initial query used by resetQuery()
         * @type {QueryState}
         */
        this.#initialQuery = normalizeQuery(this.options.initialQuery);

        /**
         * Runtime query state, single source of truth
         * @type {QueryState}
         */
        this.#query = this.#normalizeRuntimeQuery(this.#initialQuery);

        /**
         * Selection state, single source of truth for row selection
         * @type {SelectionState}
         */
        this.#selection = { mode: "explicit", ids: new Set(), except: new Set() };

        /** @type {Number} */
        this.#requestSeq = 0;

        /**
         * Progressive transport state for pager "more": the last chunk page
         * loaded (#loadedPage) and whether a sequel may exist (#hasMore).
         * The public query always stays on page 1; only these two fields know
         * how many chunks were appended.
         */
        /** @type {Number} */
        this.#loadedPage = 0;

        /** @type {Boolean} */
        this.#hasMore = true;

        /** @type {?AbortController} */
        this.#controller = null;

        /**
         * Initial result, settable as a property before connection. A child
         * script[data-state] declares the initial query and result in HTML.
         * @public
         * @type {PageResult|null}
         */
        this.initialResult = Object.getOwnPropertyDescriptor(this, "initialResult")?.value ?? null;

        this.#initialResult = null;
        this.#seeded = false;
        this.#cycle = 0;

        /**
         * Rows of the current page
         * @public
         * @type {Array<Record<string, any>>}
         */
        this.rows = [];

        /**
         * Total number of rows matching the current query. Null in pager
         * "more" mode when the backend skipped COUNT(*).
         * @public
         * @type {Number|null}
         */
        this.total = 0;

        /**
         * Meta information returned by the data source. `meta.aggregates` maps
         * data fields to numeric values for columns configured with `summary`.
         * @public
         * @type {Record<string, any>}
         */
        this.meta = {};

        /** @type {Number} */
        this.pages = 0;

        /**
         * Whether a data request is in flight
         * @public
         * @type {Boolean}
         */
        this.loading = false;

        /**
         * Error from the latest failed load
         * @public
         * @type {?Error}
         */
        this.error = null;

        /**
         * Normalized columns of the current render cycle
         * @type {Column[]}
         */
        this.#columns = [];

        /**
         * Declarative cell templates, keyed by column field.
         * @type {Map<String, HTMLTemplateElement>}
         */
        this.#cellTemplates = new Map();

        /** @type {WeakSet<HTMLTemplateElement>} */
        this.#warnedTemplates = new WeakSet();

        /** @type {Set<String>} */
        this.#warnedUnmatchedTemplates = new Set();

        /** @type {Set<String>} */
        this.#warnedDuplicateTemplates = new Set();

        /**
         * The active data source, set by setupDataSource().
         * @type {DataSource|null}
         */
        this.dataSource = null;

        /**
         * DOM refs set on connect from the rendered template.
         * @type {HTMLTableElement|null}
         */
        this.table = null;

        /**
         * The table viewport: the scrollable pane inside `.dg-frame` that owns
         * the scroll and is the sticky containing block for thead. Guaranteed
         * to exist as `.dg-frame > .dg-scroll` after `_connected()`.
         * @type {HTMLDivElement}
         */
        this.scrollEl = /** @type {HTMLDivElement} */ (document.createElement("div"));

        /** @type {HTMLInputElement|null} */
        this.btnFirst = null;

        /** @type {HTMLInputElement|null} */
        this.btnPrev = null;

        /** @type {HTMLInputElement|null} */
        this.btnNext = null;

        /** @type {HTMLInputElement|null} */
        this.btnLast = null;

        /** @type {HTMLButtonElement|null} */
        this.btnMore = null;

        /** @type {HTMLSelectElement|null} */
        this.selectPerPage = null;

        /** @type {HTMLInputElement|null} */
        this.inputPage = null;

        /** @type {HTMLInputElement|null} */
        this.searchInput = null;

        /** @type {HTMLTableRowElement|null} */
        this.headerRow = null;

        /** @type {IntersectionObserver|null} */
        this.#loadObserver = null;

        /** @type {ResizeObserver|null} */
        this.#scrollObserver = null;

        /** @type {Boolean} */
        this.#lazyPending = false;

        /**
         * Number of records the current body DOM renders, or null when the
         * body shows an empty or error row. See renderBody.
         * @type {Number|null}
         */
        this.#renderedCount = null;

        /** @type {Number|null} */
        this.#frozenFrame = null;
        // Replay own properties assigned before customElements.define().
        if (Object.hasOwn(this, "controlClasses")) {
            const value = this.controlClasses;
            Reflect.deleteProperty(this, "controlClasses");
            this.controlClasses = value;
        }
    }

    _ready() {
        this.fireEvents = false;
        if (!this.hasAttribute("id")) {
            const id = this.options.id ?? randstr("el-");
            this.setAttribute("id", id);
            if (!this.options.id) {
                markGeneratedId(this, id);
            }
        }
        normalizeSelectionOptions(this.options);
    }

    /**
     * Instantiate the registered plugin constructors.
     * @returns {PluginInstances}
     */
    #initPlugins() {
        const instances = /** @type {PluginInstances} */ ({});
        for (const [pluginName, pluginClass] of Object.entries(plugins)) {
            instances[pluginName] = new pluginClass(this);
        }
        return instances;
    }

    /**
     * Effective host classes, resolved against the current global defaults.
     * Set null to follow defaults; empty role strings opt back into the grid skin.
     * @public
     * @returns {ControlClasses}
     */
    get controlClasses() {
        return { ...defaultControlClasses, ...normalizeControlClasses(this.options.controlClasses ?? null) };
    }

    /** @param {Partial<ControlClasses>|null} value */
    set controlClasses(value) {
        this.options.controlClasses = value == null ? null : normalizeControlClasses(value);
        refreshControlClasses(this);
    }

    /**
     * Update role defaults, including existing connected controls.
     * @public
     * @param {Partial<ControlClasses>} partial
     */
    static setDefaultControlClasses(partial) {
        Object.assign(defaultControlClasses, normalizeControlClasses(partial));
        for (const grid of document.querySelectorAll("data-grid")) {
            if (grid instanceof DataGrid) refreshControlClasses(grid);
        }
    }

    /**
     * Return a copy of the current role defaults.
     * @public
     * @returns {ControlClasses}
     */
    static getDefaultControlClasses() {
        return { ...defaultControlClasses };
    }

    static template() {
        return `
<div class="dg-frame">
<table data-dg-generated-table>
    <thead>
        <tr class="dg-head-columns"><th><!-- keep for getTextWidth --></th></tr>
        <tr class="dg-head-filters"></tr>
    </thead>
    <tbody data-empty-message=""></tbody>
</table>
<div class="dg-footer" hidden>
    <div class="dg-footer-controls">
    <div class="dg-page-nav">
      <span class="dg-select-field">
        <span class="dg-page-range"></span>
        <select class="dg-select-per-page"></select>
      </span>
    </div>
    <div class="dg-pagination" role="group">
      <button type="button" class="dg-btn-first dg-rotate" disabled>
        <i class="dg-skip-icon"></i>
      </button>
      <button type="button" class="dg-btn-prev dg-rotate" disabled>
        <i class="dg-nav-icon"></i>
      </button>
      <input type="number" class="dg-input-page" min="1" step="1" value="1">
      <button type="button" class="dg-btn-next" disabled>
        <i class="dg-nav-icon"></i>
      </button>
      <button type="button" class="dg-btn-last" disabled>
        <i class="dg-skip-icon"></i>
      </button>
    </div>
    </div>
    <div class="dg-meta"></div>
    <button type="button" class="dg-load-more" hidden></button>
</div>
</div>
<div class="dg-status" role="status" aria-atomic="true"></div>
`;
    }

    /**
     * UI labels, with initial child script[data-labels] overrides over shared labels.
     * @public
     * @returns {Labels}
     */
    get labels() {
        return this.#instanceLabels ? { ...labels, ...this.#instanceLabels } : labels;
    }

    /** Read the initial declaration once, including when it is absent or invalid. */
    #readInstanceLabels() {
        if (this.#instanceLabels !== undefined) {
            return;
        }
        this.#instanceLabels = null;
        const script = this.querySelector(':scope > script[type="application/json"][data-labels]');
        if (!script) {
            return;
        }
        try {
            const value = JSON.parse(script.textContent || "");
            if (!value || typeof value !== "object" || Array.isArray(value)) {
                throw new Error("Expected a labels object");
            }
            const entries = Object.entries(value).filter(([key]) => Object.hasOwn(labels, key));
            if (entries.some(([, text]) => typeof text !== "string")) {
                console.warn("data-grid: data-labels values must be strings; invalid values ignored");
            }
            this.#instanceLabels = Object.fromEntries(entries.filter(([, text]) => typeof text === "string"));
        } catch {
            console.warn("data-grid: data-labels must contain a JSON object; using shared labels");
        }
    }

    /**
     * @public
     * @returns {Labels}
     */
    static getLabels() {
        return labels;
    }

    /**
     * @public
     * @param {Partial<Labels>} v
     */
    static setLabels(v) {
        labels = { ...labels, ...v };
    }

    /**
     * @public
     * @param {String} url
     * @returns {Promise<Partial<Labels>>}
     */
    static async loadLabels(url) {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Unable to load labels: ${response.status}`);
        }
        const nextLabels = /** @type {Partial<Labels>} */ (await response.json());
        DataGrid.setLabels(nextLabels);
        return nextLabels;
    }

    /**
     * @plugin
     * @param {string} template
     * @param {Record<string, string | number>} values
     * @returns {string}
     */
    formatLabel(template, values) {
        return formatLabel(template, values);
    }

    /** Gets the text to be displayed when no data is loaded.
     * @public */
    get noData() {
        if (this.options.noData) {
            return this.options.noData;
        }
        if (this.#query.search) {
            return this.formatLabel(this.labels.noResults, { query: this.#query.search });
        }
        return this.labels.noData;
    }

    /**
     * @param {HTMLTableSectionElement} tbody
     */
    #setNoData(tbody) {
        if (!this.hasDataError && tbody.getAttribute("data-empty-message") !== this.noData) {
            tbody.setAttribute("data-empty-message", this.noData);
        }
    }

    /**
     * Update the persistent status live region.
     * @param {String} text
     */
    #updateStatus(text) {
        const status = this.querySelector(".dg-status");
        if (status) {
            status.textContent = text;
        }
    }

    /** @public */
    updateLabels() {
        if (this.selectPerPage) {
            this.selectPerPage.setAttribute("aria-label", this.labels.itemsPerPage);
        }
        if (this.inputPage) {
            this.inputPage.setAttribute("aria-label", this.labels.gotoPage);
        }
        if (this.searchInput) {
            this.searchInput.setAttribute("aria-label", this.labels.search);
            this.searchInput.setAttribute("placeholder", this.options.searchPlaceholder ?? `${this.labels.search}…`);
        }
        for (const control of this.#filterControls()) {
            if (control instanceof HTMLInputElement && control.dataset.placeholderKind === "generic") {
                control.setAttribute("placeholder", this.labels.filterColumn);
            }
        }
        /** @type {Array<[HTMLInputElement | null, String]>} */
        const buttonLabels = [
            [this.btnFirst, this.labels.gotoFirstPage],
            [this.btnPrev, this.labels.gotoPrevPage],
            [this.btnNext, this.labels.gotoNextPage],
            [this.btnLast, this.labels.gotoLastPage],
        ];
        for (const [button, label] of buttonLabels) {
            if (!button) {
                continue;
            }
            button.setAttribute("aria-label", label);
            button.setAttribute("title", label);
        }
        if (this.tbody) {
            this.#setNoData(this.tbody);
        }
        this.updateMetaLabel();
        this.updatePageStatus();
        this.#updateMoreButton();
        if (this.loading) {
            this.#updateStatus(this.labels.loading);
        } else if (this.hasDataError) {
            this.#updateStatus(this.tbody?.getAttribute("data-empty-message") || this.labels.networkError);
        } else if (this.options.pager === "more") {
            this.#updateStatus(this.#moreStatusText());
        } else {
            this.#updateStatus(
                this.rows.length ? this.formatLabel(this.labels.resultCount, { count: this.total ?? 0 }) : this.noData,
            );
        }
        this.#chipsSignature = "";
        this.#renderFilterChrome();
        this.runPlugins("updateLabels");
    }

    /**
     * Status text for a loaded progressive list: bare count when the backend
     * skipped COUNT(*), count of total otherwise, noData when empty.
     * @returns {String}
     */
    #moreStatusText() {
        return this.rows.length ? this.#loadedCountText() : this.noData;
    }

    /** @returns {String} */
    #loadedCountText() {
        return this.total == null
            ? this.formatLabel(this.labels.loadedCountUnknown, { count: this.rows.length })
            : this.formatLabel(this.labels.loadedCount, { count: this.rows.length, total: this.total });
    }

    updateMetaLabel() {
        const meta = this.querySelector(".dg-meta");
        if (!meta) {
            return;
        }
        if (this.options.pager === "more") {
            meta.textContent = this.#loadedCountText();
            return;
        }
        // Classic pagination always carries a finite total (see applyResult);
        // the fallback only satisfies the type checker. Keep the results
        // window visible as plain text when the page size control is hidden.
        const total = this.total ?? 0;
        // A page past the end is only corrected by its response: until then, show
        // the last window instead of "61–50 of 50".
        const page = Math.min(this.#query.page || 1, this.totalPages());
        const high = Math.min(page * this.#query.pageSize, total);
        const low = total ? (page - 1) * this.#query.pageSize + 1 : 0;
        const text = this.formatLabel(this.labels.pageRange, { from: low, to: high, total });
        meta.textContent = this.options.showPageSize ? "" : text;
        const range = this.querySelector(".dg-page-range");
        if (range) {
            range.textContent = text;
        }
    }

    /**
     * Reflect the current page and page count on the pagination group label.
     * The page context stays accessible-only: the visible footer shows the
     * results window and the page input itself.
     */
    updatePageStatus() {
        const pagination = this.querySelector(".dg-pagination");
        if (!pagination) {
            return;
        }
        const page = this.#query.page || 1;
        // Before a response confirms it, the requested page can exceed the
        // known count: never announce "page 3 of 1".
        const pages = Math.max(page, this.totalPages());
        pagination.setAttribute("aria-label", this.formatLabel(this.labels.pageStatus, { page, pages }));
    }

    /**
     * @returns {Column}
     */
    get defaultColumn() {
        return {
            field: "",
            title: "",
            width: 0,
            class: "",
            attr: "",
            hidden: false,
            editable: false,
            responsive: 1,
            responsiveHidden: false,
            frozen: null,
            transform: null,
            format: null,
            align: null,
            // Null means "no explicit choice": the effective mode resolves as
            // explicit filterType > formatter hint > "text".
            filterType: null,
            // Null means "no explicit choice": text filters use the translated
            // generic placeholder, while date and percent filters keep their
            // input contract. An empty string is an explicit opt-out.
            filterPlaceholder: null,
            firstFilterOption: { value: "", text: "" },
            filterMultiple: false,
        };
    }

    /**
     * @returns {Options}
     */
    get defaultOptions() {
        return /** @type {Options} */ (createDefaultOptions());
    }

    /**
     * Inspect the default option values without instantiating a grid.
     * @returns {Options}
     */
    static get defaultOptions() {
        return /** @type {Options} */ (createDefaultOptions());
    }

    /**
     * Determines if the grid is initialized.
     * @returns {Boolean}
     */
    get isInit() {
        return this.classList.contains("dg-initialized");
    }

    /**
     * Determines if data load has failed.
     * @returns {Boolean}
     */
    get hasDataError() {
        return Boolean(this.error);
    }

    /**
     * Snapshot of the current query state.
     * @public
     * @returns {QueryState}
     */
    get query() {
        return normalizeQuery(this.#query);
    }

    /**
     * Convenience read-only accessor for the current page.
     * @public
     * @returns {Number}
     */
    get page() {
        return this.#query.page;
    }

    /**
     * Register plugin constructors, keyed by name. New registrations extend the
     * current registry and replace constructors that use the same name. The core
     * instantiates them on each DataGrid construction. Names are not limited to
     * built-in plugins.
     * @public
     * @param {PluginRegistry} list
     */
    static registerPlugins(list) {
        plugins = { ...plugins, ...list };
    }

    /**
     * @public
     * @param {?String} [plugin]
     */
    static unregisterPlugins(plugin = null) {
        if (plugin === null) {
            plugins = {};
        } else {
            delete plugins[plugin];
        }
    }

    /**
     * @public
     * @returns {PluginRegistry}
     */
    static registeredPlugins() {
        return { ...plugins };
    }

    /**
     * Run a lifecycle hook on all registered plugins, in registration order.
     * @param {String} hook
     * @param {...any} args
     */
    runPlugins(hook, ...args) {
        for (const plugin of Object.values(this.#plugins)) {
            const fn = /** @type {Record<string, any>} */ (plugin)[hook];
            if (typeof fn === "function") {
                fn.call(plugin, ...args);
            }
        }
    }

    /**
     * Build the normalized column list: base columns + plugin columns, ordered.
     * @returns {Column[]}
     */
    buildColumns() {
        const columns = this.convertColumns(this.options.columns);
        this.runPlugins("extendColumns", columns);
        // Plugins add columns after the config boundary: gate them too, so the
        // header/filter skip and the row render agree on what `attr` means.
        for (const column of columns) {
            normalizeRowAttribute(column);
        }
        return orderColumns(columns);
    }

    /**
     * The normalized column list of the current render cycle, for inspection.
     * Read-only: mutating the returned objects is not a supported way to
     * configure the grid (a rerender rebuilds columns from the options).
     * @public
     * @returns {Column[]}
     */
    getColumns() {
        return this.#columns;
    }

    /**
     * Normalized column projection shared by the rows and the filter row,
     * panel and chips. Structural renders refresh `#columns`; other consumers
     * reuse it. When the initial rows render before the chrome, the first use
     * creates the projection; later row renders and panel openings reuse it.
     * @returns {Column[]}
     */
    #ensureColumnProjection() {
        if (!this.#columns.length) {
            this.#columns = this.buildColumns();
        }
        return this.#columns;
    }

    /**
     * Return an instantiated plugin by its registration name.
     * @public
     * @param {String} name
     * @returns {Plugin|undefined}
     */
    getPlugin(name) {
        return this.#plugins[name];
    }

    /**
     * @param {Record<string, any>|Array<any>} columns
     * @returns {Column[]}
     */
    convertColumns(columns) {
        const cols = [];
        // Convert key:value objects to actual columns
        if (typeof columns === "object" && !Array.isArray(columns)) {
            for (const key of Object.keys(columns)) {
                const col = Object.assign({}, this.defaultColumn);
                col.title = columns[key];
                col.field = key;
                cols.push(col);
            }
        } else {
            for (const item of columns) {
                let col = Object.assign({}, this.defaultColumn);
                if (typeof item === "string") {
                    col.title = item;
                    col.field = item;
                } else if (typeof item === "object") {
                    col = Object.assign(col, item);
                    // `attr` is the only place where row data becomes an
                    // attribute name chosen by the developer.
                    normalizeRowAttribute(col);
                    if (!col.field && !col.id) {
                        console.error("Invalid column definition", item);
                    }
                    if (!col.title) {
                        col.title = col.field;
                    }
                } else {
                    console.error("Column definition must be a string or an object");
                }
                cols.push(col);
            }
        }
        return cols;
    }

    /**
     * @link https://gist.github.com/WebReflection/ec9f6687842aa385477c4afca625bbf4#reflected-dom-attributes
     * @returns {Array<any>}
     */
    static get observedAttributes() {
        return Object.keys(OPTION_ATTRIBUTES);
    }

    /**
     * Resolve a declarative attribute into an option and apply its runtime
     * reaction when the grid has completed initialization.
     * @param {String} name
     * @param {String|null} value
     * @param {String|null} oldValue
     */
    attributeChanged(name, value, oldValue) {
        const config = OPTION_ATTRIBUTES[name];
        if (!config) {
            return;
        }

        // Initial-only means before the first connection, not merely before
        // the first asynchronous load finishes. rendered stays true across a
        // disconnect/reconnect cycle, so the boundary remains deterministic.
        if (INITIAL_ONLY_ATTRIBUTES.has(name) && (this.setup || this.rendered)) {
            if (this.options.debug) {
                console.warn(`${name} can only be configured before connection`);
            }
            return;
        }

        const option = config.option ?? camelize(name);
        const options = /** @type {Record<string, any>} */ (this.options);
        if (value === null) {
            options[option] = this.#optionDefaults[option];
        } else {
            const resolved = parseOptionAttribute(name, value);
            if (!resolved) {
                return;
            }
            options[resolved.option] = resolved.value;
        }

        if (this.fireEvents) {
            this.#optionChanged(name);
        } else if (name === "src" && this.dataSource) {
            // Other hooks wait for the first render; the source cannot. Once
            // built, a src change replaces it right away and supersedes any
            // initial result or first load still describing the old one.
            this.srcChanged();
        }
    }

    /** @returns {HTMLTableSectionElement} */
    get thead() {
        return /** @type {HTMLTableSectionElement} */ (this.table?.tHead);
    }

    /** @returns {HTMLTableSectionElement} */
    get tbody() {
        return /** @type {HTMLTableSectionElement} */ (this.table?.tBodies[0]);
    }

    /** @returns {HTMLDivElement|null} */
    get footerEl() {
        return /** @type {HTMLDivElement|null} */ (this.querySelector(".dg-footer"));
    }

    /**
     * Pick the data source based on configuration.
     */
    setupDataSource() {
        const source = this.options.dataSource;
        if (Array.isArray(source)) {
            this.dataSource = new ArrayDataSource(source);
        } else if (source) {
            this.dataSource = source;
        } else if (this.options.src) {
            this.dataSource = new FetchDataSource(this.options.src, { params: this.options.params });
        } else {
            this.dataSource = new ArrayDataSource([]);
        }
    }

    /**
     * Seed the initial query from optional page / page-size attributes and
     * pick the initial result, on the first connect only: a reconnect resumes
     * the live query and never replays the initial page.
     */
    setupInitialState() {
        if (this.#seeded) {
            return;
        }
        this.#seeded = true;
        this.#initialResult = this.options.initialResult || this.initialResult || null;
        if (!this.options.initialQuery) {
            this.#seedQueryAttributes();
        }
        // Every seeded state goes through the same invariant as other runtime
        // query assignments (e.g. page forced to 1 by a declarative pager="more").
        this.#query = this.#normalizeRuntimeQuery(this.#query);
    }

    /**
     * Declarative twin of the `initialQuery` / `initialResult` options: a
     * server-rendered child `<script type="application/json" data-state>`.
     * Read on the first connect, before the table's sort declaration, so the
     * block's query wins over attributes exactly like the JS option does.
     * JavaScript configuration and the block never mix: when either option or
     * the `initialResult` property is set, the whole block is ignored.
     */
    #applyStateBlock() {
        const state = readStateBlock(this);
        if (!state) {
            return;
        }
        if (this.options.initialQuery || this.options.initialResult || this.initialResult) {
            console.warn("data-grid: data-state ignored; initialQuery/initialResult are set in JavaScript");
            return;
        }
        if (state.initialQuery) {
            this.options.initialQuery = /** @type {QueryState} */ (state.initialQuery);
            this.#initialQuery = normalizeQuery(this.options.initialQuery);
            this.#query = this.#normalizeRuntimeQuery(this.#initialQuery);
        }
        if (state.initialResult) {
            this.options.initialResult = state.initialResult;
        }
    }

    /** Seed page and page size from the `page` / `page-size` attributes. */
    #seedQueryAttributes() {
        if (this.hasAttribute("page-size")) {
            const pageSize = parseNumberAttribute(
                this.getAttribute("page-size") ?? "",
                INITIAL_ATTRIBUTES["page-size"].type,
            );
            if (pageSize) {
                this.#query.pageSize = pageSize;
                this.#initialQuery.pageSize = pageSize;
            }
        }
        if (this.hasAttribute("page")) {
            const page = parseNumberAttribute(this.getAttribute("page") ?? "", INITIAL_ATTRIBUTES.page.type);
            if (page) {
                this.#query.page = page;
                this.#initialQuery.page = page;
            }
        }
    }

    /**
     * Normalize a runtime query and enforce the progressive-pager invariant:
     * in pager "more" mode the public query always stays on page 1, no matter
     * whether the page arrived through setQuery(), initialQuery, the `page`
     * attribute or a restored state. The loaded chunks live in #loadedPage.
     * @param {?QueryState} query
     * @returns {QueryState}
     */
    #normalizeRuntimeQuery(query) {
        const next = normalizeQuery(query);
        if (this.options.pager === "more") {
            next.page = 1;
        }
        return next;
    }

    /**
     * Normalize and store a query mutation, emitting `querychange` only when
     * the normalized state actually differs: the event means "the query
     * changed", so re-assigning the same state stays silent.
     * @param {?QueryState} query
     * @param {Boolean} [projectSearch] The mutation explicitly sets the search:
     * the input follows it even when the value does not change. Sort, page and
     * filter changes never touch pending typing.
     */
    #assignQuery(query, projectSearch = false) {
        const previous = this.#query;
        this.#query = this.#normalizeRuntimeQuery(query);
        // The projection follows the mutation's intent, not the value delta:
        // `setQuery({ search: <same value> })` still replaces pending typing.
        if (projectSearch) {
            this.#projectSearch();
        }
        if (JSON.stringify(this.#query) !== JSON.stringify(previous)) {
            if (previous?.pageSize !== this.#query.pageSize) {
                this.populatePageSizes();
            }
            this.#syncSortHeaders();
            this.#syncFilterControls(previous?.filters ?? {});
            this.#renderFilterChrome();
            dispatch(this, "querychange", { query: this.query });
        }
    }

    /**
     * Project `query.search` into the rendered search input and drop pending
     * typing: the input is a view of the query, never a second authority.
     */
    #projectSearch() {
        const input = this.searchInput;
        if (!input) {
            return;
        }
        textInputState.get(input)?.apply.cancel();
        const search = this.#query.search ?? "";
        if (input.value !== search) {
            input.value = search;
        }
    }

    /**
     * Project the query sort onto the rendered headers, whichever control or
     * API changed it: the headers never hold sort state of their own.
     */
    #syncSortHeaders() {
        for (const th of this.headerRow?.children ?? []) {
            const direction = this.getColumnSortDirection(th.getAttribute("field") ?? "");
            if (direction) {
                th.setAttribute("aria-sort", direction === "asc" ? "ascending" : "descending");
                th.setAttribute("data-sort", direction);
            } else {
                th.removeAttribute("aria-sort");
                th.removeAttribute("data-sort");
            }
        }
    }

    /**
     * Project query filters that changed onto their filter-row controls. A
     * control already reading the new state is left alone, so the control the
     * user is typing in (the origin of the change) keeps its text and caret;
     * a filter changed elsewhere (API, column menu) cancels any pending
     * debounced input that would otherwise restore the old value.
     * @param {Record<string, unknown>} previous
     */
    #syncFilterControls(previous) {
        const filters = this.#query.filters ?? {};
        for (const input of this.#filterControls()) {
            const name = /** @type {String} */ (input.dataset.name);
            const next = JSON.stringify(filters[name]);
            if (next === JSON.stringify(previous[name]) || next === JSON.stringify(this.#readFilterControl(input))) {
                continue;
            }
            textInputState.get(/** @type {HTMLInputElement} */ (input))?.apply.cancel();
            // Normalized: every stored filter is a structured FilterState.
            const state = /** @type {FilterState|undefined} */ (filters[name]);
            if (state) {
                this.#writeFilterControl(input, state);
            } else if (input.dataset.filterMode === "multi") {
                clearMultiSelect(input);
            } else {
                /** @type {HTMLInputElement|HTMLSelectElement} */ (input).value = "";
            }
        }
    }

    /**
     * Restart the progressive list from its first chunk. Called whenever the
     * population, the chunk size, or the data source changes; the following
     * refresh then replaces the rows instead of appending to them.
     */
    #resetProgressiveState() {
        this.#loadedPage = 0;
        this.#hasMore = true;
    }

    /**
     * Resolve whether another chunk may exist after (re)placing rows. An
     * empty chunk always terminates the list (defensively, even against a
     * contradictory hasMore: true, so a buggy backend cannot offer Load more
     * forever); an explicit hasMore wins otherwise; then the known total;
     * then the chunk-size heuristic (a full chunk may continue, a short one
     * ends the list, at the cost of one possibly empty extra click).
     * @param {PageResult} result
     * @param {Number} chunkLength Rows placed by this response
     * @returns {Boolean}
     */
    #resolveHasMore(result, chunkLength) {
        if (chunkLength === 0) {
            return false;
        }
        if (typeof result?.hasMore === "boolean") {
            return result.hasMore;
        }
        if (this.total != null) {
            return this.rows.length < this.total;
        }
        return chunkLength === this.#query.pageSize;
    }

    /**
     * Merge a patch into the query state and reload.
     * Changing search, filters, sort or pageSize resets the page to 1 unless an
     * explicit page is provided in the patch. Changing search or filters
     * (population changes) also clears the selection, since a `mode: "all"`
     * selection only means something for the population it was created on.
     * Emits `querychange` with a normalized snapshot when the state changes,
     * before the reload (including in lazy mode, where no load runs
     * yet). Mutating `event.detail.query` never affects the grid. In pager
     * "more" mode the page is always coerced back to 1: chunks accumulate
     * through loadMore(), never through the query.
     * @public
     * @param {Partial<QueryState>} patch
     * @returns {Promise<void>}
     */
    setQuery(patch) {
        const next = normalizeQuery(this.#query);
        const resetsPage =
            patch.search !== undefined ||
            patch.filters !== undefined ||
            patch.sort !== undefined ||
            patch.pageSize !== undefined;
        const changesPopulation = patch.search !== undefined || patch.filters !== undefined;
        if (patch.pageSize !== undefined) next.pageSize = patch.pageSize;
        if (patch.search !== undefined) next.search = patch.search;
        if (patch.sort !== undefined) next.sort = patch.sort;
        if (patch.filters !== undefined) next.filters = patch.filters;
        if (resetsPage && patch.page === undefined) next.page = 1;
        if (patch.page !== undefined) next.page = patch.page;
        this.#assignQuery(next, patch.search !== undefined);
        if (changesPopulation) {
            this.#clearSelectionIfNeeded();
        }
        // While lazy and not yet first-loaded, only accumulate the query
        // state. The first load (when the grid becomes visible) uses it.
        if (this.#lazyPending) {
            return Promise.resolve();
        }
        return this.refresh();
    }

    /**
     * Restore the runtime query before the first load without triggering a
     * refresh. This is intended for stateful plugins connected during setup.
     * @public
     * @plugin
     * @param {?QueryState} query
     */
    restoreQuery(query) {
        const previous = this.#query;
        this.#query = this.#normalizeRuntimeQuery(query);
        if (previous.pageSize !== this.#query.pageSize) {
            this.populatePageSizes();
        }
        // Silent (no event, no load), but the rendered search still reflects
        // the restored query once the input exists.
        this.#projectSearch();
    }

    /**
     * Reset the query to its initial state and reload. Emits `querychange`
     * like setQuery does (only when the query differs from the initial one).
     * `restoreQuery()` (bootstrap rehydration) stays silent. A load emits only
     * when its result corrects an out-of-range page.
     * @public
     * @returns {Promise<void>}
     */
    resetQuery() {
        this.#assignQuery(this.#initialQuery, true);
        this.#clearSelectionIfNeeded();
        return this.refresh();
    }

    /**
     * Reload the result matching the current query.
     * @public
     * @returns {Promise<void>}
     */
    refresh() {
        return this.load();
    }

    /**
     * Fetch one query page from the data source. Sequence, abort, stale and
     * loading guards stay with the caller — load() and loadMore() mirror the
     * same guard shape around their different result handling (replace vs
     * append). Only the data-source access is shared.
     * @param {QueryState} query
     * @param {AbortController} controller
     * @returns {Promise<PageResult>}
     */
    async #fetchPage(query, controller) {
        const ds = this.dataSource;
        if (!ds) {
            throw new Error("No data source");
        }
        return ds.load(query, { signal: controller.signal });
    }

    /**
     * Single load path: abort previous request, load the current query,
     * protect against stale responses, then render.
     * @public
     * @returns {Promise<void>}
     */
    load() {
        // An explicit load asks the source for the current intent: an initial
        // result not yet taken by init() can no longer stand for it.
        this.#initialResult = null;
        return this.#load(null);
    }

    /**
     * Hand the initial result to the first init() exactly once. It describes
     * the page of the resolved initial query only: when a plugin restored
     * another query (e.g. SaveState), the first load fetches that one instead.
     * @returns {PageResult|null}
     */
    #takeInitialResult() {
        const result = this.#initialResult;
        this.#initialResult = null;
        return result && sameQuery(this.#query, this.#initialQuery) ? result : null;
    }

    /**
     * @param {PageResult|null} seed Result to apply instead of fetching
     * @returns {Promise<void>}
     */
    async #load(seed) {
        this.#resetProgressiveState();
        // An explicit load is a request for data now: bypass any pending lazy
        // deferral so the observer is disarmed and the fetch proceeds.
        if (this.#lazyPending) {
            this.#lazyPending = false;
            this.#loadObserver?.disconnect();
            this.#loadObserver = null;
        }
        const requestId = ++this.#requestSeq;
        this.#controller?.abort();
        const controller = new AbortController();
        this.#controller = controller;

        this.loading = true;
        this.error = null;
        this.setAttribute("data-loading", "");
        this.removeAttribute("data-error");
        this.#updateStatus(this.labels.loading);
        this.#updateMoreButton();

        try {
            const result = seed ?? (await this.#fetchPage(this.query, controller));
            if (requestId !== this.#requestSeq) return;
            const focusMore = document.activeElement === this.btnMore;
            if (this.applyResult(result)) {
                // The requested page does not exist anymore (e.g. the dataset
                // shrank after a deletion): refetch on the last valid page.
                return this.refresh();
            }
            if (focusMore && this.btnMore?.hidden) {
                this.#focusLoadedRow(0);
            }
            this.#updateStatus(
                this.options.pager === "more"
                    ? this.#moreStatusText()
                    : this.rows.length
                      ? this.formatLabel(this.labels.resultCount, { count: this.total ?? 0 })
                      : this.noData,
            );
        } catch (err) {
            if (requestId !== this.#requestSeq) return;
            const e = /** @type {any} */ (err);
            if (e?.name === "AbortError" || controller.signal.aborted) return;
            this.#fail(e, true);
        } finally {
            if (requestId === this.#requestSeq) {
                this.loading = false;
                this.removeAttribute("data-loading");
                // renderBody() above refreshed the button while still busy.
                this.#updateMoreButton();
            }
        }
    }

    /**
     * Reflect a load failure, replacing the body only for a full load.
     * @param {any} error
     * @param {Boolean} [replaceBody]
     */
    #fail(error, replaceBody = false) {
        const message =
            this.options.errorMessage ||
            error?.message?.trim().replace(/\s*\r?\n\s*/g, " ") ||
            this.labels.networkError;
        this.error = error;
        this.setAttribute("data-error", "");
        this.tbody?.setAttribute("data-empty-message", message);
        this.#updateStatus(message);
        if (replaceBody) {
            this.renderBody();
        }
        dispatch(this, "loadError", error);
    }

    /**
     * Append the next transport chunk in pager "more" mode, then render the
     * new rows into the existing body. No-op unless the pager is "more", no
     * load is running, and the list is not exhausted yet. A concurrent
     * setQuery() supersedes the flight: its late response is dropped and its
     * cleanup never touches the newer load. Errors keep the loaded rows and
     * leave the button available for a retry. Before the first successful
     * chunk, it loads or retries page 1 through load(). Progress is already
     * observable through rows.length, total and loading — no boolean needed.
     * @public
     * @returns {Promise<void>}
     */
    async loadMore() {
        if (this.options.pager !== "more" || this.loading) {
            return;
        }
        if (!this.#hasMore) {
            return;
        }
        // Before a successful first chunk, replace through the normal load
        // path. This also activates lazy grids and retries failed resets
        // without appending a new population onto previously loaded rows.
        if (this.#loadedPage === 0) {
            return this.load();
        }
        const requestId = ++this.#requestSeq;
        this.#controller?.abort();
        const controller = new AbortController();
        this.#controller = controller;
        this.loading = true;
        this.error = null;
        this.setAttribute("data-loading", "");
        this.removeAttribute("data-error");
        this.#updateStatus(this.labels.loading);
        this.#updateMoreButton();

        try {
            const result = await this.#fetchPage({ ...this.query, page: this.#loadedPage + 1 }, controller);
            if (requestId !== this.#requestSeq || controller.signal.aborted) return;
            const focusMore = document.activeElement === this.btnMore;
            const firstNewRow = this.#appendResult(result);
            if (focusMore && this.btnMore?.hidden) {
                this.#focusLoadedRow(firstNewRow);
            }
            this.#updateStatus(this.#moreStatusText());
        } catch (err) {
            if (requestId !== this.#requestSeq) return;
            const e = /** @type {any} */ (err);
            if (e?.name === "AbortError" || controller.signal.aborted) return;
            this.#fail(e);
        } finally {
            // Exactly load()'s guard: a superseded flight must not clear the
            // newer load's flags, attributes or button state.
            if (requestId === this.#requestSeq) {
                this.loading = false;
                this.removeAttribute("data-loading");
                this.#updateMoreButton();
            }
        }
    }

    /**
     * Keep keyboard focus in the results when their pager button disappears.
     * Rows stay outside the Tab sequence; temporary focusability ends on blur.
     * An empty final chunk falls back to the existing scroll viewport.
     * @param {Number} index
     */
    #focusLoadedRow(index) {
        const row = /** @type {HTMLElement|undefined} */ (
            this.tbody?.querySelectorAll(":scope > tr.dg-data-row")[index]
        );
        if (!row) {
            this.scrollEl.focus();
            return;
        }
        if (!row.hasAttribute("tabindex")) {
            row.tabIndex = -1;
            row.addEventListener("blur", () => row.removeAttribute("tabindex"), { once: true });
        }
        row.focus();
    }

    /**
     * Append one progressive chunk ("more" mode): rows only grow, the query
     * stays on page 1, columns are never re-inferred and the page is never
     * re-clamped. An empty chunk also terminates the list, for backends whose
     * total lags behind the actually available rows.
     * @param {PageResult} result
     * @returns {Number} index of the first appended row
     */
    #appendResult(result) {
        const appended = Array.isArray(result?.rows) ? result.rows : [];
        const firstNewRow = this.rows.length;
        this.rows = [...this.rows, ...appended];
        // An absent total keeps the previous one; a present but invalid total
        // normalizes to null (unknown) rather than a fabricated count.
        this.total = result?.total === undefined ? this.total : normalizeTotal(result.total);
        this.meta = result?.meta || {};
        this.#loadedPage += 1;
        this.#hasMore = this.#resolveHasMore(result, appended.length);
        this.#appendRows(firstNewRow);
        return firstNewRow;
    }

    /**
     * Render a progressive chunk by appending only the new rows. Rows already
     * in the DOM keep their elements, so an in-progress edit, focus or an open
     * detail row survives "load more" instead of being rebuilt. The same body
     * lifecycle runs afterwards, so plugins resynchronize their own state
     * (spacer row, open details, selection, action widths...).
     * Falls back to a full renderBody() when the projection no longer matches
     * the model (detached tbody, external DOM change, empty or error row
     * rendered while the model already holds records).
     * @param {Number} firstNewRow
     */
    #appendRows(firstNewRow) {
        const tbody = this.tbody;
        if (!tbody || this.#renderedCount !== firstNewRow) {
            this.renderBody();
            return;
        }
        this.log("append rows");
        this.runPlugins("beforeRender");

        const fragment = document.createDocumentFragment();
        for (let rowIndex = firstNewRow; rowIndex < this.rows.length; rowIndex++) {
            fragment.appendChild(this.#renderDataRow(this.rows[rowIndex], rowIndex));
        }
        tbody.appendChild(fragment);
        this.#renderedCount = this.rows.length;

        this.#finishBodyRender(true);
    }

    /**
     * Reflect the progressive state on the footer button: hidden once the
     * list is exhausted, busy while a chunk loads, actionable otherwise.
     */
    #updateMoreButton() {
        const button = this.btnMore;
        if (!button) {
            return;
        }
        if (this.options.pager !== "more") {
            button.hidden = true;
            return;
        }
        button.hidden = !this.#hasMore;
        const busy = this.loading;
        if (busy) {
            button.setAttribute("aria-disabled", "true");
            button.setAttribute("aria-busy", "true");
        } else {
            button.removeAttribute("aria-disabled");
            button.removeAttribute("aria-busy");
        }
        button.textContent = busy ? this.labels.loading : this.labels.loadMore;
        button.setAttribute("aria-label", busy ? this.labels.loading : this.labels.loadMore);
    }

    /**
     * Apply a PageResult and render.
     * @param {PageResult} result
     */
    applyResult(result) {
        // A replacement starts a new progressive sequence, even when it comes
        // from a bare refresh(): the next loadMore() restarts at chunk 2.
        this.#loadedPage = 1;
        this.rows = result.rows || [];
        // Classic pagination keeps its historic default; pager "more" preserves
        // the absence of a total so the chunk heuristic can apply. Totals are
        // normalized at this boundary so a custom data source returning "142"
        // behaves like parseResult() and keeps the public Number|null type.
        this.total = normalizeTotal(result.total) ?? (this.options.pager === "more" ? null : this.rows.length);
        this.meta = result.meta || {};
        this.#hasMore = this.#resolveHasMore(result, this.rows.length);

        // When the grid was created without declared columns, the first loaded
        // row infers the schema. Rebuild the structural part (header, footer,
        // plugin columns) once, so it matches the freshly inferred columns.
        const inferredColumns = this.options.columns.length === 0 && this.rows.length > 0;
        if (inferredColumns) {
            // `$actions` is reserved for per-row actions, never a data column.
            const fields = Object.keys(this.rows[0]).filter((field) => field !== "$actions");
            this.options.columns = this.convertColumns(fields);
            // Inference is a structural change: even a projection opened early
            // for the Filters panel must not keep the pre-schema column list.
            this.#columns = [];
        } else {
            this.options.columns = this.convertColumns(this.options.columns);
        }

        // Only a response knows which pages exist: this is the single place that
        // corrects the requested page. Rendering never does, or it would clamp
        // it against the total of no response at all.
        const requestedPage = this.#query.page;
        this.pages = this.totalPages();
        if (requestedPage > this.pages) {
            this.#assignQuery({ ...this.#query, page: this.pages });
        }
        this.#syncPageInput();
        if ((this.total ?? 0) > 0 && requestedPage > this.pages) {
            // The requested page does not exist anymore: the caller refetches
            // on the last valid page instead of showing an empty page.
            return true;
        }
        if (inferredColumns) {
            this.renderTable();
        }
        this.renderBody();
        // A response can supply the filter options a chip needs (meta.filters):
        // recompute the chips so a newly representable filter becomes editable.
        // The signature guard keeps it a no-op otherwise, and the toggle (whose
        // focus must survive a load) is left alone.
        this.#renderFilterChips();
        return false;
    }

    /**
     * Apply only the runtime synchronization that an option actually needs.
     * Reading an option at interaction/render time does not need a hook here.
     * @param {String} name
     */
    #optionChanged(name) {
        switch (name) {
            case "src":
                this.srcChanged();
                break;
            case "sortable":
            case "filterable":
            case "filter-delay":
            case "filter-display":
            case "reorder":
            case "autosize":
            case "resizable":
            case "menu":
            case "autohide-pager":
                this.renderTable();
                break;
            case "row-click":
            case "row-label":
            case "no-data":
            case "error-message":
            case "wrap":
            case "autoheight":
            case "responsive-start-open":
            case "row-details-start-open":
                this.renderBody();
                break;
            case "responsive-toggle":
            case "collapse-actions":
            case "row-actions":
                this.renderTable();
                this.renderBody();
                break;
            case "searchable":
                this.renderSearch();
                break;
            case "search-placeholder":
                this.searchPlaceholderChanged();
                break;
            case "search-delay": {
                const input = this.searchInput;
                if (!input) {
                    break;
                }
                const state = textInputState.get(input);
                state?.apply.cancel();
                textInputState.set(input, {
                    composing: state?.composing ?? false,
                    apply: debounce(() => this.commitSearch(), this.options.searchDelay),
                });
                break;
            }
            case "responsive":
                this.responsiveChanged();
                break;
            case "selectable":
                this.selectableChanged();
                break;
            case "single-select":
                this.singleSelectChanged();
                break;
            case "row-key":
                this.#clearSelectionIfNeeded();
                this.renderBody();
                break;
            case "save-state":
                this.runPlugins("saveStateChanged", this.options.saveState);
                break;
            case "page-sizes":
                this.populatePageSizes();
                break;
            case "pager":
                // Switching navigation mode restarts from the first chunk so
                // the rows always match the freshly normalized query.
                this.#assignQuery(this.#query);
                this.renderTable();
                return this.refresh();
            case "snap-columns":
                this.snapColumnsChanged();
                break;
            case "show-page-size":
                this.showPageSizeChanged();
                break;
            case "show-page-input":
                this.showPageInputChanged();
                break;
        }
    }

    /**
     * Pick the data source based on configuration.
     */
    srcChanged() {
        this.setupDataSource();
        this.#clearSelectionIfNeeded();
        return this.refresh();
    }

    showPageSizeChanged() {
        const hidden = !this.options.showPageSize;
        this.selectPerPage?.toggleAttribute("hidden", hidden);
        this.selectPerPage?.closest(".dg-select-field")?.toggleAttribute("hidden", hidden);
        // The page nav only holds that field: an empty but displayed nav would
        // keep the leading slot and push the range text to the middle.
        this.selectPerPage?.closest(".dg-page-nav")?.toggleAttribute("hidden", hidden);
        this.updateMetaLabel();
    }

    showPageInputChanged() {
        this.inputPage?.toggleAttribute("hidden", !this.options.showPageInput);
    }

    responsiveChanged() {
        this.runPlugins("responsiveChanged", this.options.responsive);
        this.renderTable();
        this.renderBody();
    }

    snapColumnsChanged() {
        this.classList.toggle("dg-snap-columns", Boolean(this.options.snapColumns));
    }

    selectableChanged() {
        this.renderTable();
        this.renderBody();
    }

    /**
     * singleSelect implies selectable: enforce the invariant without clobbering
     * an explicit selectable option when singleSelect is turned back off.
     */
    #syncSelectionOptions() {
        normalizeSelectionOptions(this.options);
    }

    singleSelectChanged() {
        this.#syncSelectionOptions();

        // Switching from multi to single select restarts from an empty
        // selection, so the "singleSelect implies at most one selected row"
        // invariant always holds without an arbitrary pick among the previous
        // ids (which may also be a mode "all" selection).
        if (this.options.singleSelect) {
            this.#clearSelectionIfNeeded();
        }

        this.selectableChanged();
    }

    searchPlaceholderChanged() {
        if (this.searchInput) {
            this.searchInput.setAttribute("placeholder", this.options.searchPlaceholder ?? `${this.labels.search}…`);
        }
    }

    /**
     * Populate the page size select according to options. The current size is
     * included even when absent from the configured choices, so the control
     * can always represent the canonical query state.
     */
    populatePageSizes() {
        if (!this.selectPerPage) {
            return;
        }
        while (this.selectPerPage.lastChild) {
            this.selectPerPage.removeChild(this.selectPerPage.lastChild);
        }
        const current = this.#query.pageSize;
        const sizes = [...this.options.pageSizes];
        if (!sizes.includes(current)) {
            const before = sizes.findIndex((value) => value > current);
            sizes.splice(before === -1 ? sizes.length : before, 0, current);
        }
        for (const v of sizes) {
            addSelectOption(this.selectPerPage, v, v, v === current);
        }
    }

    /**
     * Lazily create the shared top bar: `.dg-topbar > .dg-topbar-start +
     * .dg-topbar-end`, a direct child of the host placed right before
     * `.dg-frame`. The bar is detached from the table card: it carries no
     * border or surface of its own. Both the bulk actions plugin and the core
     * search control use it. A declarative `.dg-topbar` is reused: missing
     * zones are created and free children (including text nodes) move into
     * `start` around its existing content, so the author's order is
     * preserved. Idempotent: an already-canonical topbar is left untouched.
     * Grids without search, bulk actions or a declarative topbar never get one.
     * @plugin
     * @returns {HTMLDivElement}
     */
    ensureTopbar() {
        const frame = /** @type {HTMLDivElement|null} */ (this.querySelector(":scope > .dg-frame"));
        let topbar = /** @type {HTMLDivElement|null} */ (this.querySelector(":scope > .dg-topbar"));
        if (!topbar) {
            topbar = document.createElement("div");
            topbar.className = "dg-topbar";
            const start = document.createElement("div");
            start.className = "dg-topbar-start";
            const end = document.createElement("div");
            end.className = "dg-topbar-end";
            topbar.append(start, end);
        }
        // The topbar sits right before the frame. Before connection (direct
        // external calls) it goes first; #wrapScroll() places it later.
        if (frame) {
            if (frame.previousElementSibling !== topbar) {
                frame.before(topbar);
            }
        } else if (!topbar.parentNode) {
            this.prepend(topbar);
        }
        let start = /** @type {HTMLDivElement|null} */ (topbar.querySelector(":scope > .dg-topbar-start"));
        let end = /** @type {HTMLDivElement|null} */ (topbar.querySelector(":scope > .dg-topbar-end"));
        if (!start) {
            start = document.createElement("div");
            start.className = "dg-topbar-start";
            topbar.insertBefore(start, end ?? null);
        }
        if (!end) {
            end = document.createElement("div");
            end.className = "dg-topbar-end";
            topbar.appendChild(end);
        }
        // Free declarative content (elements and significant text) belongs to
        // start. Nodes originally before start are prepended, nodes after it
        // are appended, so the author's order survives the regrouping: with
        // A, start(B), C the start zone keeps A before B and C after it.
        // Whitespace-only text and comments stay put: they are
        // layout-invisible in the flex topbar, and parking them in a zone
        // would defeat the :empty rule that hides unused zones.
        const siblings = [...topbar.childNodes];
        const startIndex = siblings.indexOf(start);
        const before = /** @type {ChildNode[]} */ ([]);
        const after = /** @type {ChildNode[]} */ ([]);
        // The filter chips are the grid's own third zone, after the controls.
        const chips = topbar.querySelector(":scope > .dg-filter-chips");
        for (const [index, node] of siblings.entries()) {
            if (node === start || node === end || node === chips) {
                continue;
            }
            if (
                (node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim() === "") ||
                node.nodeType === Node.COMMENT_NODE
            ) {
                continue;
            }
            (index < startIndex ? before : after).push(node);
        }
        if (before.length) {
            start.prepend(...before);
        }
        if (after.length) {
            start.append(...after);
        }
        // Canonical order is start, end, then the chips row; move only when
        // out of place so a reconnect never shuffles an already-correct topbar.
        if (topbar.firstElementChild !== start) {
            topbar.insertBefore(start, topbar.firstChild);
        }
        if (topbar.lastElementChild !== (chips ?? end)) {
            topbar.append(end, ...(chips ? [chips] : []));
        }
        return topbar;
    }

    /**
     * Create (once) or remove the global search input based on the `searchable`
     * option. The control is kept stable across renders to avoid focus loss.
     */
    renderSearch() {
        if (!this.options.searchable) {
            this.searchInput?.closest(".dg-search-field")?.remove();
            this.searchInput = null;
            return;
        }
        if (this.searchInput) {
            // An input moved outside the grid is no longer ours: rebuild it.
            if (!this.contains(this.searchInput)) {
                this.searchInput = null;
            } else {
                this.searchInput.setAttribute("aria-label", this.labels.search);
                this.searchInput.setAttribute(
                    "placeholder",
                    this.options.searchPlaceholder ?? `${this.labels.search}…`,
                );
                this.ensureTopbar();
                return;
            }
        }
        const input = document.createElement("input");
        input.type = "search";
        input.name = "search";
        input.className = "dg-search";
        input.setAttribute("placeholder", this.options.searchPlaceholder ?? `${this.labels.search}…`);
        input.setAttribute("aria-label", this.labels.search);
        input.value = this.#query.search;

        const field = document.createElement("span");
        field.className = "dg-search-field";
        const icon = document.createElement("span");
        icon.className = "dg-search-icon";
        icon.setAttribute("aria-hidden", "true");
        field.append(icon, input);
        styleControl(this, input, "input");

        // The visible value can temporarily diverge from query.search: it is
        // only committed when it becomes valid (see commitSearch). The
        // selection is invalidated as soon as the value changes, so a bulk
        // action never targets the population of a previous search. Events are
        // delegated to the host; only the per-input IME/debounce state lives
        // here.
        textInputState.set(input, {
            composing: false,
            apply: debounce(() => this.commitSearch(), this.options.searchDelay),
        });

        // ensureTopbar() guarantees the canonical start/end structure.
        // The search leads the grid's own controls: [search] [Filters] ...
        const end = /** @type {HTMLDivElement} */ (this.ensureTopbar().querySelector(":scope > .dg-topbar-end"));
        end.insertBefore(field, end.querySelector(":scope > .dg-filters-toggle"));
        this.searchInput = input;
    }

    /**
     * Whether filters are presented through the Filters panel and chips
     * instead of the filter row: `filterDisplay: "menu"` on a filterable grid,
     * in a browser with Popover. Older browsers keep the row, so filtering is
     * never lost to a presentation choice.
     * @plugin
     * @returns {Boolean}
     */
    hasFilterPanel() {
        if (!this.options.filterable || this.options.filterDisplay !== "menu" || !supportsPopover()) {
            return false;
        }
        const columns = this.#ensureColumnProjection();
        // A custom filter renderer owns a filter-row cell. The panel has no
        // equivalent cell contract for it, so that combination keeps the row
        // instead of hiding the application's only control.
        if (columns.some((column) => column.field && column.renderFilterCell && this.isColumnFilterable(column))) {
            return false;
        }
        // A panel with no control is not worth a button (no columns yet, or
        // nothing filterable): the query may still hold filters, but they are
        // shown as removable chips only.
        return columns.some((column) => this.#showsInFilterPanel(column));
    }

    /**
     * Whether the Filters panel builds a control for this column. Hidden and
     * folded columns qualify when they carry an active filter; the panel asks
     * per opening.
     * @param {Column} column
     * @returns {Boolean}
     */
    #showsInFilterPanel(column) {
        return Boolean(column.field && !column.attr && !column.renderFilterCell && this.isColumnFilterable(column));
    }

    /**
     * Open the Filters panel for one column, or for every filterable column,
     * anchored to `anchor` (the topbar Filters button by default). The panel
     * holds the same controls as the filter row, created on opening from the
     * current query and released on closing.
     * @public
     * @param {String|null} [field]
     * @param {HTMLElement|null} [anchor]
     * @returns {Boolean} Whether the panel opened
     */
    showFilters(field = null, anchor = null) {
        if (!this.hasFilterPanel() || !this.isConnected) {
            return false;
        }
        const panel = this.#ensureFilterPanel();
        closePopover(panel);
        this.#fillFilterPanel(field);
        // No control to show (unknown field, non-filterable column): do not
        // open an empty dialog. The chip of such a filter stays removable.
        if (!panel.querySelector(".dg-filter-panel-field")) {
            return false;
        }
        // A chip opens its filter right under itself; the topbar button and
        // the column headers sit at the end of their row.
        anchorPopover(panel, anchor, {
            focus: true,
            placement: anchor?.closest(".dg-filter-chips") ? "bottom-start" : undefined,
        });
        panel.showPopover();
        return true;
    }

    /** The topbar Filters button and the active filter chips. */
    #renderFilterChrome() {
        // Before the first header render there is no projection to present:
        // renderTable() creates it and draws the chrome once, instead of
        // extending plugins early only to rebuild the same columns at once.
        if (!this.thead || !this.isConnected || !this.headerRow) {
            return;
        }
        const toggle = this.querySelector(":scope > .dg-topbar .dg-filters-toggle");
        if (this.hasFilterPanel()) {
            this.#renderFiltersToggle(/** @type {HTMLButtonElement|null} */ (toggle));
        } else {
            toggle?.remove();
            closePopover(this.#filterPanel);
        }
        this.#renderFilterChips();
    }

    /**
     * @param {HTMLButtonElement|null} toggle
     */
    #renderFiltersToggle(toggle) {
        let button = toggle;
        if (!button) {
            button = document.createElement("button");
            button.type = "button";
            button.className = "dg-filters-toggle";
            button.setAttribute("aria-expanded", "false");
            styleControl(this, button, "action");
            const end = /** @type {HTMLDivElement} */ (this.ensureTopbar().querySelector(":scope > .dg-topbar-end"));
            const search = end.querySelector(":scope > .dg-search-field");
            if (search) {
                search.after(button);
            } else {
                end.prepend(button);
            }
        }
        button.setAttribute("popovertarget", this.#ensureFilterPanel().id);
        // The accessible name still carries the count ("Filters 2").
        const count = Object.keys(this.#query.filters ?? {}).length;
        if (count) {
            const badge = document.createElement("span");
            badge.className = "dg-filters-count";
            badge.textContent = String(count);
            setIconLabel(button, this.labels.filters, " ", badge);
        } else {
            setIconLabel(button, this.labels.filters);
        }
    }

    /**
     * Chips for the active filters the grid does not show otherwise: every
     * filter with the Filters panel, only those of hidden or folded columns
     * (or with no filter control) with the filter row. Derived from the query
     * alone, with the readable option labels.
     */
    #renderFilterChips() {
        const existing = /** @type {HTMLDivElement|null} */ (
            this.querySelector(":scope > .dg-topbar .dg-filter-chips")
        );
        const editable = this.hasFilterPanel();
        const items = this.#filterChipItems(editable);
        const signature = JSON.stringify([editable, items]);
        if (signature === this.#chipsSignature && (existing || !items.length)) {
            return;
        }
        this.#chipsSignature = signature;
        const group = existing ?? document.createElement("div");
        const active = document.activeElement;
        const buttons = [...group.querySelectorAll("button")];
        const focused = buttons.indexOf(/** @type {HTMLButtonElement} */ (active));
        const focusInGroup = active instanceof Element && group.contains(active);
        if (!items.length) {
            group.remove();
            // The last chip went with the focus: hand it to the Filters
            // button, or the search.
            if (focusInGroup) {
                /** @type {HTMLElement|null} */ (
                    this.querySelector(":scope > .dg-topbar .dg-filters-toggle") ?? this.searchInput
                )?.focus();
            }
            return;
        }
        group.className = "dg-filter-chips";
        group.setAttribute("role", "group");
        group.setAttribute("aria-label", this.labels.activeFilters);

        /** @type {Map<String, HTMLElement>} */
        const previous = new Map();
        for (const child of [...group.children]) {
            if (!(child instanceof HTMLElement) || !child.classList.contains("dg-filter-chip")) {
                continue;
            }
            const field = child.dataset.field;
            if (field) {
                previous.set(field, child);
            } else {
                child.remove();
            }
        }

        /** @type {Array<HTMLElement>} */
        const ordered = [];
        for (const { field, text, editable: chipEditable } of items) {
            let chip = previous.get(field);
            previous.delete(field);
            const labelTag = chipEditable ? "button" : "span";
            if (chip?.querySelector(".dg-filter-chip-label")?.tagName.toLowerCase() !== labelTag) {
                chip?.remove();
                chip = undefined;
            }
            if (!chip) {
                chip = document.createElement("span");
                chip.className = "dg-filter-chip";
                chip.dataset.field = field;
                const label = document.createElement(labelTag);
                label.className = "dg-filter-chip-label";
                const remove = document.createElement("button");
                remove.type = "button";
                remove.className = "dg-filter-chip-remove";
                chip.append(label, remove);
            }
            const label = /** @type {HTMLElement} */ (chip.querySelector(".dg-filter-chip-label"));
            if (label instanceof HTMLButtonElement) {
                label.type = "button";
                label.dataset.name = field;
                label.setAttribute("aria-haspopup", "dialog");
            }
            label.textContent = text;
            const remove = /** @type {HTMLButtonElement} */ (chip.querySelector(".dg-filter-chip-remove"));
            remove.dataset.name = field;
            const name = this.formatLabel(this.labels.removeFilter, { filter: text });
            remove.setAttribute("aria-label", name);
            remove.title = name;
            ordered.push(chip);
        }
        for (let index = 0; index < ordered.length; index++) {
            const chip = ordered[index];
            if (group.children[index] !== chip) {
                group.insertBefore(chip, group.children[index] ?? null);
            }
        }
        for (const chip of previous.values()) {
            chip.remove();
        }

        let clear = /** @type {HTMLButtonElement|null} */ (group.querySelector(":scope > .dg-filters-clear"));
        if (items.length > 1) {
            if (!clear) {
                clear = document.createElement("button");
                clear.type = "button";
                clear.className = "dg-filters-clear";
            }
            clear.textContent = this.labels.clearFilters;
            group.appendChild(clear);
        } else {
            clear?.remove();
        }
        if (!existing) {
            // Its own row, under the controls and right above the table.
            this.ensureTopbar().appendChild(group);
        }
        // The ordered insertion above leaves correctly placed chips untouched.
        // A necessary move can still drop focus, so restore it there; when its
        // chip is removed, keep the focus on the button now at the same place.
        if (focusInGroup && active instanceof HTMLElement && document.activeElement !== active) {
            if (group.contains(active)) {
                active.focus();
            } else {
                const next = [...group.querySelectorAll("button")];
                next[Math.min(Math.max(focused, 0), next.length - 1)]?.focus();
            }
        }
    }

    /**
     * Whether the visible filter row can represent this query filter. Custom
     * renderers own their representation contract; grid-owned controls only
     * cover the operators and values they can emit. The rendered control is
     * the authority when it exists: a response can add options to the query
     * without the already-built select being rebuilt, and the row must keep
     * showing the filter (as a chip) until its control catches up.
     * @param {Column} column
     * @param {FilterState} state
     * @returns {Boolean}
     */
    #rowControlRepresentsFilter(column, state) {
        if (column.attr || !this.isColumnFilterable(column) || isColumnHidden(column)) {
            return false;
        }
        if (column.renderFilterCell) {
            return true;
        }
        const rendered = this.#filterControls().find(
            (input) => input.closest("tr.dg-head-filters") && input.dataset.name === column.field,
        );
        if (rendered) {
            return this.#controlRepresentsFilter(rendered, state);
        }
        return this.#columnControlRepresentsFilter(column, state);
    }

    /**
     * Whether the grid-owned control of a filterable column can show a filter
     * faithfully: the same rule as `filterControlCanRepresent()`, resolved
     * with the column's control mode and options.
     * @param {Column} column
     * @param {FilterState} state
     * @returns {Boolean}
     */
    #columnControlRepresentsFilter(column, state) {
        const type = getColumnFilterType(column);
        const mode = type === "select" && column.filterMultiple && supportsPopover() ? "multi" : type;
        const options = type === "select" ? this.getFilterOptions(column) : [];
        return filterControlCanRepresent(mode, Boolean(isPercentColumn(column)), state, options);
    }

    /**
     * @param {Boolean} all Every active filter, or only those the row cannot show
     * @returns {Array<{ field: String, text: String, editable: Boolean }>}
     */
    #filterChipItems(all) {
        if (!this.options.filterable) {
            return [];
        }
        const items = [];
        /** @type {Map<String, Column>} */
        const columnsByField = new Map();
        for (const column of this.#ensureColumnProjection()) {
            if (column.field && !columnsByField.has(column.field)) {
                columnsByField.set(column.field, column);
            }
        }
        for (const [field, state] of Object.entries(this.#query.filters ?? {})) {
            const column = columnsByField.get(field) ?? null;
            const filter = /** @type {FilterState} */ (state);
            if (!all && column && this.#rowControlRepresentsFilter(column, filter)) {
                continue;
            }
            // A chip is editable only when the panel can show a control for
            // it. A programmatic state the control cannot represent (a `neq`
            // on a select, an unknown field) stays removable, not editable.
            const editable = Boolean(
                all &&
                    column &&
                    this.#showsInFilterPanel(column) &&
                    this.#columnControlRepresentsFilter(column, filter),
            );
            const type = column ? getColumnFilterType(column) : "text";
            const text = this.formatLabel(this.labels.filterChip, {
                column: column?.title || field,
                value: filterDisplayText(filter, {
                    type,
                    percent: Boolean(column && isPercentColumn(column)),
                    options: column && type === "select" ? this.getFilterOptions(column) : [],
                    labels: this.labels,
                }),
            });
            items.push({ field, text, editable });
        }
        return items;
    }

    /** @returns {HTMLDivElement} */
    #ensureFilterPanel() {
        if (this.#filterPanel) {
            if (this.#filterPanel.parentNode !== this) {
                this.appendChild(this.#filterPanel);
            }
            return this.#filterPanel;
        }
        const panel = document.createElement("div");
        // Not a dg-filter-* id: that prefix marks the filter controls.
        panel.id = randstr("dg-panel-");
        panel.className = "dg-filter-panel";
        panel.popover = "auto";
        panel.setAttribute("role", "dialog");
        panel.addEventListener("beforetoggle", (event) => this.#filterPanelToggling(event));
        attachPopoverPositioning(this, { selector: ".dg-filter-panel", placement: "bottom-end", distance: 2 });
        this.appendChild(panel);
        this.#filterPanel = panel;
        return panel;
    }

    /**
     * Build one labelled control per column, from the current query.
     * @param {String|null} field One column, or every filterable one
     */
    #fillFilterPanel(field) {
        const panel = this.#ensureFilterPanel();
        this.#releaseFilterPanel();
        panel.setAttribute("aria-label", this.labels.filters);
        const filters = this.#query.filters ?? {};
        const columns = this.#ensureColumnProjection().filter(
            (column) =>
                this.#showsInFilterPanel(column) &&
                column.field &&
                (field ? column.field === field : !column.hidden || filters[column.field] !== undefined),
        );
        for (const column of columns) {
            const row = document.createElement("div");
            row.className = "dg-filter-panel-field";
            const label = document.createElement("label");
            label.id = randstr("dg-label-");
            label.textContent = column.title || column.field || "";
            const control = this.createFilterElement(column, label);
            if (!(control instanceof HTMLDivElement)) {
                label.htmlFor = control.id;
                styleControl(this, control, control instanceof HTMLSelectElement ? "select" : "input");
            }
            row.append(label, this.#prepareFilterControl(control, column));
            panel.appendChild(row);
        }
        this.#registerFilterInputs(panel);
    }

    /**
     * Apply the typing still waiting in the panel as one query mutation, then
     * forget its controls: once closed, the filter row alone holds the filter
     * controls again. Closing several edited fields costs one request, not one
     * per field.
     */
    #releaseFilterPanel() {
        const panel = this.#filterPanel;
        if (!panel) {
            return;
        }
        const filters = { ...(this.#query.filters ?? {}) };
        let changed = false;
        for (const input of panel.querySelectorAll("input")) {
            const state = textInputState.get(input);
            if (!state?.apply.pending()) {
                continue;
            }
            state.apply.cancel();
            const name = input.dataset.name;
            if (!name) {
                continue;
            }
            const filter = this.#readFilterControl(input);
            if (JSON.stringify(filter) === JSON.stringify(filters[name])) {
                continue;
            }
            if (filter) {
                filters[name] = filter;
            } else {
                delete filters[name];
            }
            changed = true;
        }
        this.#cancelTextInputs(panel);
        panel.replaceChildren();
        // A multi-select left open in the panel closes on a detached node.
        releasePopovers(this);
        if (changed) {
            this.setQuery({ filters });
        }
    }

    /**
     * The panel is about to close: apply and release its controls while they
     * are still connected (beforetoggle fires synchronously).
     * @param {Event & { newState?: String }} event
     */
    #filterPanelToggling(event) {
        if (event.newState === "closed") {
            this.#releaseFilterPanel();
        }
    }

    /**
     * Chips and the Filters button. The button's native popovertarget opens
     * the panel: fill it first.
     * @param {Element} target
     * @returns {Boolean} Whether the click was handled
     */
    #handleFilterChromeClick(target) {
        const button = target.closest(
            ".dg-filters-toggle, .dg-filter-chip-label, .dg-filter-chip-remove, .dg-filters-clear",
        );
        if (!(button instanceof HTMLButtonElement) || !this.ownsControl(button)) {
            return false;
        }
        const field = button.dataset.name ?? "";
        if (button.classList.contains("dg-filters-toggle")) {
            this.#fillFilterPanel(null);
        } else if (button.classList.contains("dg-filter-chip-label")) {
            this.showFilters(field, button);
        } else if (button.classList.contains("dg-filter-chip-remove")) {
            const { [field]: _removed, ...filters } = this.#query.filters ?? {};
            this.setQuery({ filters });
        } else {
            // The same guarantees as the API: pending typing never restores a filter.
            this.clearFilters();
        }
        return true;
    }

    /**
     * Commit the current search input value to the query. An empty value clears
     * the search; a non-empty value below `minSearchLength` is ignored so the
     * current results stay in place.
     * @returns {Promise<void>|undefined}
     */
    commitSearch() {
        const input = this.searchInput;
        if (!input) {
            return;
        }
        const value = input.value;
        if (value !== "" && value.length < this.options.minSearchLength) {
            return;
        }
        if (value === this.#query.search) {
            return;
        }
        return this.setQuery({ search: value });
    }

    /**
     * Adopt a supplied `<table>` (a direct child that is not the generated
     * template table). The supplied table keeps its own attributes, caption
     * and colgroup; the grid installs its generated tbody. A declarative
     * `<th data-field>` row defines the columns (it wins over
     * `options.columns`); when no explicit data source exists, the
     * declarative `<tbody>` becomes the local ArrayDataSource dataset.
     * Any author-provided `<tfoot>` is discarded: aggregate footers are generated
     * from result metadata; the pager lives outside the table. Idempotent: the adopted
     * table is marked `data-dg-table` and is never re-parsed or re-seeded.
     */
    #adoptDeclarativeTable() {
        // Only structural tables belong to the grid. Cell renderers and
        // plugins may contain their own tables, including on reconnect.
        const tables = /** @type {HTMLTableElement[]} */ ([
            ...this.querySelectorAll(
                ":scope > table, :scope > .dg-frame > table, :scope > .dg-frame > .dg-scroll > table",
            ),
        ]);
        const adopted = tables.find((table) => table.hasAttribute("data-dg-table"));
        const generated = tables.find((table) => table.hasAttribute("data-dg-generated-table"));
        if (adopted) {
            // Already adopted on a previous connect: a re-injected generated
            // table is redundant.
            generated?.remove();
            return;
        }
        if (!generated) {
            return;
        }
        const supplied = tables.find((table) => table !== generated);
        if (!supplied) {
            return;
        }

        // The supplied table is author-owned for attributes, caption and
        // colgroup: keep an existing caption as the accessible name instead of
        // letting updateTableLabel remove it.
        const caption = supplied.querySelector("caption");
        if (caption && !this.options.caption) {
            this.options.caption = caption.textContent.trim();
        }

        const { columns, sort } = parseDeclarativeTable(supplied);
        if (columns.length) {
            this.options.columns = columns;
        }
        if (supplied.querySelector("thead th[data-actions]")) {
            this.options.rowActions = true;
        }
        if (!this.options.initialQuery && sort.length) {
            this.#initialQuery.sort = sort;
            this.#query.sort = sort;
        }

        // Local dataset: declarative body rows become the data when no source
        // is configured. A `<tr data-row-key>` is the authoritative row id.
        const effectiveColumns = columns.length ? columns : this.convertColumns(this.options.columns);
        if (!this.options.dataSource && !this.options.src && effectiveColumns.length) {
            this.options.dataSource = new ArrayDataSource(
                rowsFromTable(supplied, effectiveColumns, this.options.rowKey),
            );
        }

        // Ownership: the declarative header row is consumed once, the grid
        // installs its own tbody (replacing any user-provided one). Author
        // tfoot is discarded; only result metadata owns aggregate cells.
        supplied.querySelector("thead > tr:first-child")?.remove();
        if (generated) {
            const tbody = generated.querySelector("tbody");
            supplied.querySelector("tbody")?.remove();
            supplied.querySelector("tfoot")?.remove();
            if (tbody) {
                supplied.appendChild(tbody);
            }
            generated.remove();
        }
        supplied.setAttribute("data-dg-table", "");
    }

    /**
     * Make the frame an explicit structural invariant: a direct `.dg-frame`
     * child of the host owning the outer border and radius, with a `.dg-scroll`
     * viewport for the table and a `.dg-footer` pager bar after it. Idempotent
     * and reconnect-safe.
     */
    #wrapScroll() {
        let frame = /** @type {HTMLDivElement|null} */ (this.querySelector(":scope > .dg-frame"));
        if (!frame) {
            frame = document.createElement("div");
            frame.className = "dg-frame";
            // Move the generated table and footer (or a supplied table) in.
            const table = /** @type {HTMLTableElement|null} */ (this.querySelector(":scope > table"));
            const footer = /** @type {HTMLDivElement|null} */ (this.querySelector(":scope > .dg-footer"));
            this.insertBefore(frame, table ?? footer ?? null);
            if (table) {
                frame.appendChild(table);
            }
            if (footer) {
                frame.appendChild(footer);
            } else {
                const fallback = document.createElement("div");
                fallback.className = "dg-footer";
                fallback.setAttribute("hidden", "");
                frame.appendChild(fallback);
            }
        }
        let scroll = /** @type {HTMLDivElement|null} */ (frame.querySelector(":scope > .dg-scroll"));
        if (!scroll) {
            scroll = document.createElement("div");
            scroll.className = "dg-scroll";
            // After adoption the supplied table is still a direct host child.
            const table = /** @type {HTMLTableElement|null} */ (
                frame.querySelector(":scope > table") ?? this.querySelector(":scope > table")
            );
            const footer = /** @type {HTMLDivElement|null} */ (frame.querySelector(":scope > .dg-footer"));
            frame.insertBefore(scroll, footer ?? frame.firstChild);
            if (table) {
                scroll.appendChild(table);
            }
        } else {
            scroll.className = "dg-scroll";
        }
        // A declarative topbar sits right before the frame: normalize its
        // zones even when nothing else needs the topbar. Grids without any
        // topbar create none.
        if (this.querySelector(":scope > .dg-topbar")) {
            this.ensureTopbar();
        }
        // The footer always sits after the viewport, never inside the table.
        const footer = /** @type {HTMLDivElement|null} */ (frame.querySelector(":scope > .dg-footer"));
        if (footer && footer.previousElementSibling !== scroll) {
            frame.appendChild(footer);
        }
        this.scrollEl = scroll;
        const table = /** @type {HTMLTableElement|null} */ (scroll.querySelector(":scope > table"));
        if (table) {
            this.table = table;
        }
    }

    /**
     * The viewport is a Tab stop only while it can actually scroll: a focus
     * ring around a region with nothing to scroll is noise. `-1` keeps the
     * programmatic focus used when a progressive chunk ends. Layout changes
     * that no render causes are observed separately.
     */
    #syncScrollTabStop() {
        const scroll = this.scrollEl;
        if (!scroll) {
            return;
        }
        const scrollable = scroll.scrollHeight > scroll.clientHeight || scroll.scrollWidth > scroll.clientWidth;
        scroll.tabIndex = scrollable ? 0 : -1;
    }

    /**
     * Watch the viewport and the table: the viewport box follows the frame
     * (topbar wrap, footer, window resize), the table box follows rows,
     * columns and column resizing.
     */
    #observeScrollability() {
        this.#scrollObserver?.disconnect();
        this.#scrollObserver = new ResizeObserver(() => this.#syncScrollTabStop());
        this.#scrollObserver.observe(this.scrollEl);
        if (this.table) {
            this.#scrollObserver.observe(this.table);
        }
        this.#syncScrollTabStop();
    }

    async _connected() {
        this.#readInstanceLabels();
        if (!this.#seeded) {
            this.#applyStateBlock();
        }
        this.#adoptDeclarativeTable();
        this.#collectCellTemplates();
        this.table = this.querySelector("table");
        this.#wrapScroll();
        this.#observeScrollability();
        this.btnFirst = this.querySelector(".dg-btn-first");
        this.btnPrev = this.querySelector(".dg-btn-prev");
        this.btnNext = this.querySelector(".dg-btn-next");
        this.btnLast = this.querySelector(".dg-btn-last");
        this.btnMore = this.querySelector(".dg-load-more");
        this.selectPerPage = this.querySelector(".dg-select-per-page");
        this.inputPage = this.querySelector(".dg-input-page");
        refreshControlClasses(this);
        for (const control of [this.btnFirst, this.btnPrev, this.btnNext, this.btnLast, this.btnMore]) {
            if (control) styleControl(this, control, "button");
        }
        if (this.inputPage) styleControl(this, this.inputPage, "input");
        if (this.selectPerPage) styleControl(this, this.selectPerPage, "select");

        // Declarative attributes are reflected into options before this hook
        // runs, but the upgrade-time attributeChangedCallback never fires the
        // *Changed handlers (fireEvents is still false). Restore the option
        // invariants here so the first render sees them.
        this.#syncSelectionOptions();

        // Core UI is delegated to the host: the instance is its own event
        // listener and routes bubbled events to the matching control. This
        // keeps rerendered chrome (filters, sort headers) working without
        // reinstalling per-element listeners.
        on(this, CORE_EVENTS, this);
        this.showPageSizeChanged();
        this.showPageInputChanged();

        this.setupDataSource();
        this.setupInitialState();

        const cycle = this.#cycle;
        for (const plugin of Object.values(this.#plugins)) {
            await plugin.connected?.();
            // Removed while a plugin was connecting: this setup is stale. The
            // untaken initial result stays for the next connection's init().
            if (cycle !== this.#cycle) {
                return;
            }
        }

        // Display even if we don't have data
        this.setAttribute("dir", this.options.dir);
        this.snapColumnsChanged();
        this.populatePageSizes();
        this.updateLabels();
        this.renderSearch();

        await this.init();
    }

    _disconnected() {
        this.#cycle++;
        this.#loadObserver?.disconnect();
        this.#loadObserver = null;
        this.#scrollObserver?.disconnect();
        this.#scrollObserver = null;
        this.#controller?.abort();
        // A custom source may ignore AbortSignal and resolve after removal.
        // Invalidate the whole intent, including its commit and finally paths.
        this.#requestSeq++;
        this.loading = false;
        this.removeAttribute("data-loading");
        // Cancel any pending per-input debounce before it can fire on a
        // detached element. The state itself survives: a debounced function
        // is reusable after cancel(), so a reconnected input keeps working
        // with no recreation. A composition cut off mid-flight is reset.
        for (const input of this.querySelectorAll("input")) {
            const state = textInputState.get(input);
            state?.apply.cancel();
            if (state) {
                state.composing = false;
            }
        }

        // Removing the host closes its open panels without the close toggle
        // that normally stops their positioning and releases their controls.
        releasePopovers(this);
        if (this.#filterPanel) {
            this.#cancelTextInputs(this.#filterPanel);
            closePopover(this.#filterPanel);
            this.#filterPanel.replaceChildren();
        }
        this.querySelector(":scope > .dg-topbar .dg-filters-toggle")?.setAttribute("aria-expanded", "false");

        off(this, CORE_EVENTS, this);
        if (this.#frozenFrame !== null) {
            cancelAnimationFrame(this.#frozenFrame);
            this.#frozenFrame = null;
        }

        for (const plugin of Object.values(this.#plugins)) {
            plugin.disconnected?.();
        }
    }

    /**
     * Route delegated core UI events to the matching handler. This overrides
     * BaseElement's generic routing because the host (not a cached control) is
     * now the listener target.
     * @param {Event} event
     * @returns {void}
     */
    handleEvent(event) {
        const target = event.target;
        if (!(target instanceof Element)) {
            return;
        }
        switch (event.type) {
            case "click":
                this.#handleClick(event, target);
                break;
            case "change":
                this.#handleChange(event, target);
                break;
            case "input":
                this.#handleInput(target);
                break;
            case "keydown":
                this.#handleKeydown(/** @type {KeyboardEvent} */ (event), target);
                break;
            case "mouseover":
                this.#handleMouseover(target);
                break;
            case "compositionstart":
                this.#handleComposition(target, true);
                break;
            case "compositionend":
                this.#handleComposition(target, false);
                break;
            default:
                super.handleEvent(event);
        }
    }

    /**
     * A control is owned by this grid when it lives inside this host (not a
     * nested grid), so bubbled events from an inner grid never affect the outer
     * one.
     * @public
     * @plugin
     * @param {Element|null|undefined} element
     * @returns {Boolean}
     */
    ownsControl(element) {
        return Boolean(element && element.closest("data-grid") === this);
    }

    /**
     * Expose the full text through the native tooltip when a data cell is
     * visually truncated. Resolve this on hover so the measurement always
     * reflects the current column width, including user resizing.
     * @param {Element} target
     */
    #handleMouseover(target) {
        const cell = /** @type {HTMLTableCellElement|null} */ (target.closest("tbody td"));
        if (!cell || !this.ownsControl(cell)) {
            return;
        }
        const generated = cell.hasAttribute("data-dg-overflow-title");
        if (cell.hasAttribute("title") && !generated) {
            return;
        }
        const truncated = !cell.classList.contains("dg-wrap") && cell.scrollWidth > cell.clientWidth;
        const text = cell.textContent.trim();
        if (truncated && text) {
            cell.title = text;
            cell.setAttribute("data-dg-overflow-title", "");
        } else if (generated) {
            cell.removeAttribute("title");
            cell.removeAttribute("data-dg-overflow-title");
        }
    }

    /**
     * Cancel the pending text-input debounces of inputs within `root` and drop
     * their state. Used before replacing a filter row so a stale update never
     * fires on a detached element.
     * @param {Element} root
     */
    #cancelTextInputs(root) {
        for (const input of root.querySelectorAll("input")) {
            textInputState.get(input)?.apply.cancel();
            textInputState.delete(input);
        }
    }

    /**
     * @param {Event} event
     * @param {Element} target
     * @returns {*}
     */
    #handleClick(event, target) {
        const pager = target.closest(".dg-btn-first, .dg-btn-prev, .dg-btn-next, .dg-btn-last");
        if (pager && this.ownsControl(pager)) {
            if (pager.classList.contains("dg-btn-first")) return this.getFirst();
            if (pager.classList.contains("dg-btn-prev")) return this.getPrev();
            if (pager.classList.contains("dg-btn-next")) return this.getNext();
            if (pager.classList.contains("dg-btn-last")) return this.getLast();
            return;
        }

        const more = target.closest(".dg-load-more");
        if (more && this.ownsControl(more)) {
            return this.loadMore();
        }

        if (this.#handleFilterChromeClick(target)) {
            return;
        }

        // Only the sort button itself delegates sorting, so a click on any other
        // header control (resize handle, ...) never triggers a sort.
        const sortButton = target.closest(".dg-sort");
        if (sortButton && this.ownsControl(sortButton)) {
            const th = /** @type {HTMLTableCellElement} */ (sortButton.closest("th.dg-sortable"));
            if (th) {
                return this.sortData(th);
            }
        }

        // Data row clicks follow the delegated rowClick policy. Responsive and
        // detail rows are not dg-data-row and never match.
        const tr = /** @type {HTMLTableRowElement|null} */ (target.closest("tr.dg-data-row"));
        if (tr && this.ownsControl(tr) && this.options.rowClick !== "none") {
            const rowIndex = Number(tr.dataset.rowIndex);
            const row = this.rows[rowIndex];
            if (row) {
                return this.#handleRowClick(event, row, rowIndex);
            }
        }
    }

    /**
     * A click inside a row is excluded when it originates from an interactive
     * element or a subtree explicitly opting out. The whole composed path is
     * inspected so a control living in a shadow root still counts.
     * @param {Event} event
     * @returns {Boolean}
     */
    #isRowClickExcluded(event) {
        const selector = this.#excludedRowElementSelector;
        const path = typeof event.composedPath === "function" ? event.composedPath() : [event.target];
        for (const node of path) {
            if (node instanceof Element && node.matches(selector)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Apply the configured row click policy to a data row click. The cancelable
     * `rowClick` event always fires first so business logic can veto the
     * automatic behavior with preventDefault().
     * @param {Event} event
     * @param {Record<string, any>} row
     * @param {Number} rowIndex
     * @returns {*}
     */
    #handleRowClick(event, row, rowIndex) {
        if (this.#isRowClickExcluded(event)) {
            return;
        }

        if (
            !dispatch(
                this,
                "rowClick",
                {
                    row,
                    rowKey: this.resolveRowKey(row, rowIndex),
                    rowIndex,
                    originalEvent: event,
                },
                { cancelable: true },
            )
        ) {
            return;
        }

        if (this.options.rowClick === "select") {
            if (this.options.selectable) {
                return this.toggleRow(row, rowIndex);
            }
            return;
        }

        if (this.options.rowClick === "action") {
            const rowActions = /** @type {import("./plugins/row-actions.js").default | undefined} */ (
                this.getPlugin("RowActions")
            );
            return rowActions?.activateDefaultAction(rowIndex);
        }
    }

    /**
     * @param {Event} event
     * @param {Element} target
     * @returns {*}
     */
    #handleChange(event, target) {
        const pageSize = target.closest(".dg-select-per-page");
        if (this.ownsControl(pageSize)) {
            return this.changePerPage();
        }

        const page = target.closest(".dg-input-page");
        if (this.ownsControl(page)) {
            return this.gotoPage();
        }

        // Select column filters apply on change; text filters run through input.
        const filter = /** @type {HTMLSelectElement|null} */ (target.closest(this.#filterSelector));
        if (filter && this.ownsControl(filter) && /select/i.test(filter.tagName)) {
            return this.#commitFilterControl(filter);
        }

        // Multi-select checkboxes apply on change like selects do
        const multi = target.closest(".dg-multiselect");
        if (multi && this.ownsControl(multi)) {
            updateMultiSelectSummary(/** @type {HTMLElement} */ (multi));
            return this.#commitFilterControl(/** @type {HTMLDivElement} */ (multi));
        }
    }

    /**
     * @param {Element} target
     * @returns {void}
     */
    #handleInput(target) {
        const search = target.closest(".dg-search");
        if (this.ownsControl(search)) {
            this.#clearSelectionIfNeeded();
            const state = textInputState.get(/** @type {HTMLInputElement} */ (search));
            if (state && !state.composing) {
                state.apply();
            }
            return;
        }

        const filter = target.closest(this.#filterSelector);
        if (this.ownsControl(filter)) {
            const state = textInputState.get(/** @type {HTMLInputElement} */ (filter));
            if (state && !state.composing) {
                state.apply();
            }
        }
    }

    /**
     * @param {KeyboardEvent} event
     * @param {Element} target
     * @returns {*}
     */
    #handleKeydown(event, target) {
        if (event.key === "Enter") {
            const page = target.closest(".dg-input-page");
            if (this.ownsControl(page)) {
                event.preventDefault();
                return this.gotoPage();
            }
            const state = textInputState.get(/** @type {HTMLInputElement} */ (target));
            if (this.ownsControl(target) && state && !state.composing && !event.isComposing) {
                event.preventDefault();
                state.apply.flush();
                return;
            }
        }

        if (event.key === "Escape") {
            const input = /** @type {HTMLInputElement} */ (target);
            const state = textInputState.get(input);
            if (this.ownsControl(target.closest(".dg-search")) && state && input.value) {
                input.value = "";
                state.apply.cancel();
                return this.commitSearch();
            }
            const filter = /** @type {HTMLInputElement|null} */ (target.closest(this.#filterSelector));
            // In the Filters panel, Escape closes the panel (native light
            // dismissal) and keeps the filter: clearing it too would be a
            // destructive surprise.
            if (this.ownsControl(filter) && state && input.value && !filter?.closest(".dg-filter-panel")) {
                input.value = "";
                state.apply.cancel();
                return this.#commitFilterControl(/** @type {HTMLInputElement} */ (filter));
            }
        }
    }

    /**
     * @param {Element} target
     * @param {Boolean} composing
     * @returns {void}
     */
    #handleComposition(target, composing) {
        const input = /** @type {HTMLInputElement} */ (target.closest(`.dg-search, ${this.#filterSelector}`));
        if (!input || !this.ownsControl(input)) {
            return;
        }
        const state = textInputState.get(input);
        if (!state) {
            return;
        }
        state.composing = composing;
        if (!composing) {
            state.apply();
        }
    }

    init() {
        const seed = this.#takeInitialResult();
        if (!seed && this.#deferInitialLoad()) {
            // Build the chrome and mark the grid initialized now; only the
            // first async data source load is deferred until it's near the
            // viewport (or an explicit load/refresh is requested).
            this.configureUi();
            this.classList.add("dg-initialized"); //acts as a flag to prevent unnecessary server calls down the chain.
            this.fireEvents = true;
            this.#lazyPending = true;
            this.#observeInitialLoad();
            this.log("initialized (lazy)");
            return;
        }
        return this.#load(seed).finally(() => {
            if (!this.isConnected) return;
            this.configureUi();

            this.classList.add("dg-initialized"); //acts as a flag to prevent unnecessary server calls down the chain.

            this.fireEvents = true; // We can now fire attributeChangedCallback events

            this.log("initialized");
        });
    }

    /**
     * Whether the initial data source load should be deferred until the grid
     * is near the viewport. Only async sources benefit: a purely declarative
     * local table has no fetch worth deferring, and init() never defers a
     * usable initial result.
     * @returns {Boolean}
     */
    #deferInitialLoad() {
        return this.options.loading === "lazy" && (Boolean(this.options.src) || Boolean(this.options.dataSource));
    }

    /**
     * Watch the grid and trigger the first load once it is near the viewport.
     * The observer is intended to be one-shot and is disconnected on the first
     * intersection.
     */
    #observeInitialLoad() {
        this.#loadObserver = new IntersectionObserver(
            (entries) => {
                if (!entries.some((entry) => entry.isIntersecting)) {
                    return;
                }
                this.#loadObserver?.disconnect();
                this.#loadObserver = null;
                this.#lazyPending = false;
                this.load().finally(() => this.configureUi());
            },
            { rootMargin: "200px 0px" },
        );
        this.#loadObserver.observe(this);
    }

    /**
     * Find a configured column by field before virtual columns are added.
     * @plugin
     * @param {String} field
     * @returns {Column|null}
     */
    getCol(field) {
        for (const col of this.options.columns) {
            if (col.field === field) {
                return col;
            }
        }
        return null;
    }

    /**
     * @param {String} field
     * @param {String} prop
     * @returns {any}
     */
    getColProp(field, prop) {
        const c = this.getCol(field);
        return c ? /** @type {Record<string, any>} */ (c)[prop] : null;
    }

    /**
     * Update a configured column property before rebuilding the table.
     * @plugin
     * @param {String|Column} field A field, or a column (from `getColumns()` or
     * the configuration) targeted by its stable id.
     * @param {String} prop
     * @param {any} val
     */
    setColProp(field, prop, val) {
        const c = this.#configuredColumn(field);
        if (c) {
            /** @type {Record<string, any>} */ (c)[prop] = val;
        }
    }

    /**
     * Resolve a field or a column to the configured column renders rebuild
     * from. A column object may come from the rendered projection
     * (`getColumns()`): mutating that copy would be lost on the next render,
     * so it is resolved back to `options.columns` by its stable id.
     * @param {String|Column} field
     * @returns {Column|null}
     */
    #configuredColumn(field) {
        if (typeof field === "string") {
            return this.getCol(field);
        }
        const id = this.getColumnId(field);
        return this.options.columns.find((column) => this.getColumnId(column) === id) ?? null;
    }

    /**
     * Stable structural identity of a column, used for the `data-column-id`
     * DOM convention shared by the core and the plugins.
     * @plugin
     * @param {Column} column
     * @returns {String}
     */
    getColumnId(column) {
        return column.id ?? column.field ?? "";
    }

    /**
     * Find a column by its stable structural id (`column.id ?? column.field`).
     * @plugin
     * @param {String} id
     * @returns {Column|null}
     */
    getColumnById(id) {
        return this.getColumns().find((column) => this.getColumnId(column) === id) ?? null;
    }

    /**
     * Create a column cell (<th> or <td>) tagged with its stable column id and
     * styled by the column definition.
     * @param {"th"|"td"} tag
     * @param {Column} column
     * @returns {HTMLTableCellElement}
     */
    #createColumnCell(tag, column) {
        const cell = document.createElement(tag);
        cell.dataset.columnId = this.getColumnId(column);
        applyColumnDefinition(cell, column);
        // Alignment is shared by header, body, aggregate, and filter cells;
        // `data-format` identifies formatted data cells; aggregate cells
        // override it with their own numeric format.
        const align = getColumnAlign(column);
        if (align) {
            cell.dataset.align = align;
        }
        if (tag === "td" && column.format) {
            cell.dataset.format = column.format;
        }
        return cell;
    }

    /**
     * Configured columns that are currently visible.
     * @plugin
     */
    visibleColumns() {
        return this.options.columns.filter((col) => {
            return !isColumnHidden(col);
        });
    }

    /**
     * Whether a column can be sorted: the grid-wide option must be on and the
     * column must not explicitly opt out with `sortable: false`.
     * @param {Column} column
     * @returns {Boolean}
     */
    isColumnSortable(column) {
        return Boolean(this.options.sortable && column.sortable !== false);
    }

    /**
     * Whether a column can be filtered: the grid-wide option must be on and the
     * column must not explicitly opt out with `filterable: false`.
     * @param {Column} column
     * @returns {Boolean}
     */
    isColumnFilterable(column) {
        return Boolean(this.options.filterable && column.filterable !== false);
    }

    hiddenColumns() {
        return this.options.columns.filter((col) => {
            return isColumnHidden(col);
        });
    }

    /**
     * Reconcile the rendered cells (header, filters and body) with the current
     * column visibility without rebuilding the DOM. Used whenever only the
     * visibility changed: showColumn/hideColumn and ResponsiveGrid adaptations.
     * The column list is rebuilt so plugin columns (ex: the responsive toggle)
     * reflect their fresh hidden state.
     * @public
     * @plugin
     */
    syncColumnVisibility() {
        this.#columns = this.buildColumns();
        for (const column of this.getColumns()) {
            const id = this.getColumnId(column);
            const hidden = isColumnHidden(column);
            for (const cell of this.querySelectorAll("[data-column-id]")) {
                if (cell.getAttribute("data-column-id") !== id || cell.closest("data-grid") !== this) {
                    continue;
                }
                cell.toggleAttribute("hidden", hidden);
                cell.classList.toggle("dg-responsive-hidden", isColumnFolded(column));
            }
        }
        this.#syncSpanningCells();
        this.#syncAggregateVisibility();
        this.#renderFilterChips();
        this.renderFooter();
        this.queueFrozenSync();
    }

    /** A footer without a visible summary carries no data: hide it with its columns. */
    #syncAggregateVisibility() {
        const footer = this.table?.tFoot;
        if (footer) {
            footer.hidden = !this.getColumns().some((column) => isSummaryColumn(column) && !isColumnHidden(column));
        }
    }

    /** Keep auxiliary full-width rows aligned with the visible column list. */
    #syncSpanningCells() {
        const colspan = Math.max(1, this.columnsLength(true));
        for (const cell of this.querySelectorAll("[data-dg-span-columns]")) {
            cell.setAttribute("colspan", String(colspan));
        }
    }

    /**
     * Queue one frozen-column geometry pass for the next frame.
     * @plugin
     */
    queueFrozenSync() {
        if (this.#frozenFrame !== null) {
            return;
        }
        this.#frozenFrame = requestAnimationFrame(() => {
            this.#frozenFrame = null;
            this.syncFrozenColumns();
        });
    }

    /**
     * Measure visible frozen columns and assign their logical sticky offsets.
     * @public
     */
    syncFrozenColumns() {
        if (!this.headerRow || !this.scrollEl) {
            return;
        }
        for (const cell of this.querySelectorAll("[data-frozen-edge]")) {
            cell.removeAttribute("data-frozen-edge");
        }
        this.#syncFrozenSide("start");
        this.#syncFrozenSide("end");
    }

    /**
     * Measure one frozen side and assign its sticky offsets. The start pass
     * walks columns in display order, the end pass in reverse; in both cases
     * the last visited group column owns the boundary separator, so adjacent
     * frozen columns never draw dividers between them.
     * @param {"start"|"end"} side
     */
    #syncFrozenSide(side) {
        const ordered = this.getColumns().filter(
            (column) => column.frozen === side && !isColumnHidden(column) && !column.attr,
        );
        if (side === "end") {
            ordered.reverse();
        }
        let offset = 0;
        let edgeCells = /** @type {HTMLElement[]} */ ([]);
        for (const column of ordered) {
            const id = this.getColumnId(column);
            const cells = /** @type {HTMLElement[]} */ ([...this.querySelectorAll("[data-column-id]")]).filter(
                (cell) => cell.getAttribute("data-column-id") === id && cell.closest("data-grid") === this,
            );
            const header = /** @type {HTMLElement|undefined} */ (
                cells.find((cell) => cell.parentElement?.classList.contains("dg-head-columns"))
            );
            if (!header) {
                continue;
            }
            for (const cell of cells) {
                cell.style.setProperty("--dg-frozen-offset", `${offset}px`);
            }
            edgeCells = cells;
            offset += header.offsetWidth;
        }
        for (const cell of edgeCells) {
            cell.setAttribute("data-frozen-edge", "");
        }
        this.scrollEl.style.setProperty(
            side === "start" ? "--dg-frozen-start-width" : "--dg-frozen-end-width",
            `${offset}px`,
        );
    }

    oncolumnResized() {
        this.queueFrozenSync();
    }

    oncolumnReordered() {
        this.queueFrozenSync();
    }

    oncolumnVisibility() {
        this.queueFrozenSync();
    }

    /**
     * @public
     * @param {String|Column} field A field, or a column targeted by its id.
     * @param {Boolean} [render]
     */
    showColumn(field, render = true) {
        const column = this.#configuredColumn(field);
        this.setColProp(field, "hidden", false);

        if (render) this.syncColumnVisibility();

        dispatch(this, "columnVisibility", {
            ...this.#columnVisibilityDetail(field, column),
            visibility: "visible",
        });
    }

    /**
     * @public
     * @param {String|Column} field A field, or a column targeted by its id.
     * @param {Boolean} [render]
     */
    hideColumn(field, render = true) {
        const column = this.#configuredColumn(field);
        this.setColProp(field, "hidden", true);

        if (render) this.syncColumnVisibility();

        dispatch(this, "columnVisibility", {
            ...this.#columnVisibilityDetail(field, column),
            visibility: "hidden",
        });
    }

    /**
     * The identity a visibility event carries: the query-facing `col` field
     * (compatibility) and the structural `id`, so consumers can tell two
     * columns sharing one field apart (like `columnResized`).
     * @param {String|Column} field
     * @param {Column|null} column The configured column, when resolved
     * @returns {{ col: String, id: String }}
     */
    #columnVisibilityDetail(field, column) {
        return {
            col: typeof field === "string" ? field : (column?.field ?? field.field ?? ""),
            id: column ? this.getColumnId(column) : typeof field === "string" ? field : this.getColumnId(field),
        };
    }

    /**
     * Number of rendered columns of the current column list.
     * @plugin
     * @param {Boolean} visibleOnly
     * @returns {Number}
     */
    columnsLength(visibleOnly = false) {
        let len = 0;
        for (const col of this.getColumns()) {
            if (visibleOnly && isColumnHidden(col)) {
                continue;
            }
            if (!col.attr) {
                len++;
            }
        }
        return len;
    }

    /**
     * Global configuration and renderTable
     * This should be called after your data has been loaded
     */
    configureUi() {
        if (!this.table) return this;
        this.table.style.visibility = "hidden";
        this.renderTable();
        if (!this.options.responsive) {
            this.table.style.visibility = "visible";
        }

        this.#setNoData(this.tbody);
        this.#syncPageInput();
        return this;
    }

    /**
     * Resolve the stable key of a row.
     * @plugin
     * @param {Record<string, any>} row
     * @param {Number} [index] Fallback index (current page) when the row has no key
     * @returns {String}
     */
    resolveRowKey(row, index = 0) {
        const rowKey = this.options.rowKey;
        let key;
        if (typeof rowKey === "function") {
            key = rowKey(row);
        } else if (rowKey) {
            key = row[rowKey];
        }
        return key === undefined || key === null ? String(index) : String(key);
    }

    /**
     * Human-readable label of a row, used for accessible control names.
     * Resolved from `options.rowLabel` (field or function), falling back to
     * the row key, then the row index.
     * @public
     * @param {Record<string, any>} row
     * @param {Number} [index]
     * @returns {String}
     */
    getRowLabel(row, index = 0) {
        const resolver = this.options.rowLabel;
        if (typeof resolver === "function") {
            return String(resolver(row, index));
        }
        if (typeof resolver === "string" && resolver) {
            const v = row?.[resolver];
            if (v !== undefined && v !== null && v !== "") {
                return String(v);
            }
        }
        return this.resolveRowKey(row, index);
    }

    /**
     * Whether a row is part of the current selection.
     * @public
     * @param {Record<string, any>} row
     * @param {Number} [index]
     * @returns {Boolean}
     */
    isRowSelected(row, index = 0) {
        const key = this.resolveRowKey(row, index);
        const sel = this.#selection;
        return sel.mode === "all" ? !sel.except.has(key) : sel.ids.has(key);
    }

    /**
     * Find the row of the current page matching a row key.
     * @param {String} rowKey
     * @returns {Record<string, any>|undefined}
     */
    findRowByKey(rowKey) {
        const wanted = String(rowKey);
        return this.rows.find((row, index) => this.resolveRowKey(row, index) === wanted);
    }

    /**
     * Mutate a row of the current page in place and re-render the body.
     * Works with any data source: it never reloads, so a server grid reflects
     * a business mutation without a second request. With an ArrayDataSource the
     * paginated rows are references to the source objects, so the source is
     * updated too.
     * @public
     * @param {String} rowKey
     * @param {Record<string, any>} patch
     * @returns {Boolean} Whether a matching row was found
     */
    updateRow(rowKey, patch) {
        const row = this.findRowByKey(rowKey);
        if (!row) {
            return false;
        }
        Object.assign(row, patch);
        this.renderBody();
        return true;
    }

    /**
     * Remove a row from the local dataset. Only applies when the data source
     * owns a mutable local collection (ArrayDataSource): the row is removed
     * from the source and the query is re-applied. With a remote data source
     * this returns false — refresh after a server-side deletion instead.
     * @public
     * @param {String} rowKey
     * @returns {Boolean} Whether the row was removed
     */
    removeRow(rowKey) {
        const ds = /** @type {any} */ (this.dataSource);
        if (!ds || !Array.isArray(ds.rows)) {
            return false;
        }
        const wanted = String(rowKey);
        // Index-based fallback keys belong to the displayed page, which may be
        // sorted or filtered differently from the source collection.
        const row = this.findRowByKey(wanted);
        const index = row
            ? ds.rows.indexOf(row)
            : ds.rows.findIndex((/** @type {Record<string, any>} */ row) => {
                  const key =
                      typeof this.options.rowKey === "function"
                          ? this.options.rowKey(row)
                          : this.options.rowKey
                            ? row[this.options.rowKey]
                            : undefined;
                  return key != null && String(key) === wanted;
              });
        if (index === -1) {
            return false;
        }
        ds.rows.splice(index, 1);
        this.refresh();
        return true;
    }

    /**
     * Resolve the actions to render for a row. A `row.$actions` array is
     * authoritative: it lists which actions are available and can override
     * their descriptors (strings are looked up by name in the definitions,
     * objects are merged over them). Without `$actions`, the static
     * `options.actions` are used. Definitions combine `meta.actions` (server
     * base) overridden by `options.actions` (client).
     * @param {Record<string, any>} row
     * @returns {Action[]}
     */
    getActionsForRow(row) {
        if (row.$actions === undefined) {
            return this.options.actions;
        }
        /** @type {Record<string, Action>} */
        const definitions = {};
        for (const [name, definition] of Object.entries(this.meta?.actions ?? {})) {
            definitions[name] = { name, ...definition };
        }
        for (const action of this.options.actions) {
            definitions[action.name] = { ...definitions[action.name], ...action };
        }
        const resolved = [];
        for (const item of row.$actions) {
            if (typeof item === "string") {
                const definition = definitions[item];
                if (definition) {
                    resolved.push(definition);
                }
            } else if (item && typeof item === "object") {
                const base = definitions[item.name];
                resolved.push(base ? { ...base, ...item } : item);
            }
        }
        return resolved;
    }

    /**
     * Snapshot of the current selection state.
     * @public
     * @returns {SelectionState}
     */
    getSelectionState() {
        return {
            mode: this.#selection.mode,
            ids: new Set(this.#selection.ids),
            except: new Set(this.#selection.except),
        };
    }

    /**
     * Select a row (single select keeps at most one key).
     * @public
     * @param {Record<string, any>} row
     * @param {Number} [index]
     */
    selectRow(row, index = 0) {
        const key = this.resolveRowKey(row, index);
        const sel = this.#selection;
        if (this.options.singleSelect) {
            sel.mode = "explicit";
            sel.ids.clear();
            sel.except.clear();
            sel.ids.add(key);
        } else if (sel.mode === "all") {
            sel.except.delete(key);
        } else {
            sel.ids.add(key);
        }
        this.#selectionChanged();
    }

    /**
     * Deselect a row.
     * @public
     * @param {Record<string, any>} row
     * @param {Number} [index]
     */
    deselectRow(row, index = 0) {
        const key = this.resolveRowKey(row, index);
        const sel = this.#selection;
        if (sel.mode === "all") {
            sel.except.add(key);
        } else {
            sel.ids.delete(key);
        }
        this.#selectionChanged();
    }

    /**
     * Toggle the selection state of a row.
     * @public
     * @param {Record<string, any>} row
     * @param {Number} [index]
     */
    toggleRow(row, index = 0) {
        if (this.isRowSelected(row, index)) {
            this.deselectRow(row, index);
        } else {
            this.selectRow(row, index);
        }
    }

    /**
     * Select all visible rows (or everything when selectVisibleOnly is false).
     * @public
     */
    selectAll() {
        if (this.options.selectVisibleOnly) {
            const ids = new Set(this.rows.map((row, i) => this.resolveRowKey(row, i)));
            this.#selection = { mode: "explicit", ids, except: new Set() };
        } else {
            this.#selection = { mode: "all", ids: new Set(), except: new Set() };
        }
        this.#selectionChanged();
    }

    /**
     * Select every row matching the current search and filters, without fetching
     * off-page rows. Clears exclusions; does nothing in single-select mode.
     * @public
     */
    selectAllMatching() {
        if (this.options.singleSelect) {
            return;
        }
        this.#selection = { mode: "all", ids: new Set(), except: new Set() };
        this.#selectionChanged();
    }

    /**
     * Reset the selection and refresh the UI.
     * @public
     */
    clearSelection() {
        this.#selection = { mode: "explicit", ids: new Set(), except: new Set() };
        this.#selectionChanged();
    }

    /**
     * Clear the selection only when it is not already empty, to avoid firing a
     * `selectionChange` on every population change once nothing is selected.
     */
    #clearSelectionIfNeeded() {
        const selection = this.#selection;
        if (selection.mode === "explicit" && selection.ids.size === 0) {
            return;
        }
        this.clearSelection();
    }

    /**
     * Get selected rows or specific fields from selected rows.
     * Only reflects the currently loaded page.
     * For cross-page/server-side selection, use getSelectionState().
     * If no keys are provided, returns the full row objects.
     * If one key is provided, returns an array of values for that key.
     * If multiple keys are provided, returns an array of objects with those keys and values.
     * In single select mode, returns a single object or value.
     * @public
     * @param {...String} keys - Field names to select from each row.
     * @returns {Array<any>|Object} Selected rows, values, or objects depending on selection and keys.
     */
    getSelection(...keys) {
        const selected = [];
        for (let i = 0; i < this.rows.length; i++) {
            const row = this.rows[i];
            if (!this.isRowSelected(row, i)) {
                continue;
            }
            if (keys.length === 0) {
                selected.push(row);
            } else if (keys.length === 1) {
                selected.push(row[keys[0]]);
            } else {
                selected.push(Object.fromEntries(keys.map((k) => [k, row[k]])));
            }
        }
        return this.options.singleSelect ? (selected[0] ?? {}) : selected;
    }

    /**
     * Reflect the selection on the DOM and notify listeners.
     * The core owns the tr[data-selected] state attribute.
     */
    #selectionChanged() {
        const tbody = this.tbody;
        if (tbody) {
            const trs = Array.from(tbody.querySelectorAll("tr.dg-data-row"));
            for (let i = 0; i < this.rows.length; i++) {
                const tr = trs[i];
                if (!tr) {
                    continue;
                }
                if (this.isRowSelected(this.rows[i], i)) {
                    tr.setAttribute("data-selected", "");
                } else {
                    tr.removeAttribute("data-selected");
                }
            }
        }
        dispatch(this, "selectionChange", { selectionState: this.getSelectionState() });
    }

    /**
     * @public
     * @returns {Promise<void>|undefined}
     */
    getFirst() {
        if (this.loading) {
            return;
        }
        return this.setQuery({ page: 1 });
    }

    /**
     * @public
     * @returns {Promise<void>|undefined}
     */
    getLast() {
        if (this.loading) {
            return;
        }
        return this.setQuery({ page: this.pages });
    }

    /**
     * @public
     * @returns {Promise<void>|undefined}
     */
    getPrev() {
        if (this.loading) {
            return;
        }
        return this.setQuery({ page: Math.max(1, this.#query.page - 1) });
    }

    /**
     * @public
     * @returns {Promise<void>|undefined}
     */
    getNext() {
        if (this.loading) {
            return;
        }
        return this.setQuery({ page: this.#query.page + 1 });
    }

    /**
     * @returns {Promise<void>|undefined}
     */
    gotoPage() {
        if (!this.inputPage) {
            return;
        }
        const pages = this.totalPages();
        const page = Number.parseInt(this.inputPage.value);
        const clamped = Number.isFinite(page) ? Math.min(Math.max(1, page), pages) : this.#query.page;
        if (clamped === this.#query.page) {
            this.#syncPageInput();
            return;
        }
        return this.setQuery({ page: clamped });
    }

    /**
     * This is the callback for the select control
     * @returns {Promise<void>|undefined}
     */
    changePerPage() {
        const select = this.selectPerPage;
        if (!select) {
            return;
        }
        const pageSize = Number.parseInt(select.options[select.selectedIndex].value);
        return this.setQuery({ pageSize });
    }

    /**
     * Sort direction of a column based on the current query.
     * @plugin
     * @param {String} field
     * @returns {"asc"|"desc"|null}
     */
    getColumnSortDirection(field) {
        const s = (this.#query.sort || []).find((x) => x.field === field);
        return s?.direction ?? null;
    }

    /**
     * Trigger sort based on the current header state.
     * @param {?Element} [baseCol] The column that was clicked or null to use current sort
     * @returns {Promise<void>|undefined}
     */
    sortData(baseCol = null) {
        this.log("sort data");

        let col = baseCol;

        // Early exit
        if (col) {
            const field = col.getAttribute("field");
            const column = field ? this.getCol(field) : null;
            if (column && !this.isColumnSortable(column)) {
                this.log("sorting prevented because column is not sortable");
                return;
            }
        }

        // We clicked on a column, update sort state
        if (col === null) {
            // Or fetch current sort
            col = this.querySelector("thead tr.dg-head-columns th[aria-sort]");
        }
        if (!col) {
            return;
        }

        const current = col.getAttribute("aria-sort");
        let next;
        if (!current) {
            next = "ascending";
        } else if (current === "ascending") {
            next = "descending";
        } else {
            next = null;
        }

        const sort =
            next === null
                ? []
                : [
                      {
                          field: col.getAttribute("field") ?? "",
                          direction: /** @type {"asc"|"desc"} */ (next === "ascending" ? "asc" : "desc"),
                      },
                  ];

        // The headers follow the query synchronously (see #syncSortHeaders).
        return this.setQuery({ sort });
    }

    /**
     * @param {String} columnName
     * @param {"asc"|"desc"|"none"} direction
     * @returns {Promise<void>}
     */
    #sort(columnName, direction) {
        // The capability is enforced on the programmatic API too: sorting can
        // not bypass a column-level `sortable: false`. sortNone stays allowed.
        if (direction !== "none") {
            const column = this.getCol(columnName);
            if (column && !this.isColumnSortable(column)) {
                this.log("sorting prevented because column is not sortable");
                return Promise.resolve();
            }
        }
        return this.setQuery({ sort: direction === "none" ? [] : [{ field: columnName, direction }] });
    }

    /**
     * @public
     * @param {String} columnName
     * @returns {Promise<void>}
     */
    sortAsc(columnName) {
        return this.#sort(columnName, "asc");
    }

    /**
     * @public
     * @param {String} columnName
     * @returns {Promise<void>}
     */
    sortDesc(columnName) {
        return this.#sort(columnName, "desc");
    }

    /**
     * @public
     * @param {String} columnName
     * @returns {Promise<void>}
     */
    sortNone(columnName) {
        return this.#sort(columnName, "none");
    }

    /**
     * Remove every column filter from the query. The rendered controls are
     * emptied and their pending typing dropped, so a late debounce cannot
     * restore a filter. A `renderFilterCell` control is one of them only with
     * an id starting with `dg-filter` and a `data-name` (see Column).
     * @public
     * @returns {Promise<void>}
     */
    clearFilters() {
        for (const input of this.#filterControls()) {
            textInputState.get(/** @type {HTMLInputElement} */ (input))?.apply.cancel();
            if (input.dataset.filterMode === "multi") {
                clearMultiSelect(input);
            } else {
                /** @type {HTMLInputElement|HTMLSelectElement} */ (input).value = "";
            }
        }
        return this.setQuery({ filters: {} });
    }

    /**
     * The filter controls rendered right now, in the filter row, an open
     * Filters panel or a custom filter cell: projections of the query.
     * @returns {Array<HTMLInputElement|HTMLSelectElement|HTMLDivElement>}
     */
    #filterControls() {
        return /** @type {Array<HTMLInputElement|HTMLSelectElement|HTMLDivElement>} */ (
            [...this.querySelectorAll(this.#filterSelector)].filter(
                (input) => input instanceof HTMLElement && input.dataset.name && input.closest("data-grid") === this,
            )
        );
    }

    /**
     * Set the global search and reload. The server decides which fields the
     * search covers; `ArrayDataSource` applies a generic scalar match.
     * @public
     * @param {String} search
     * @returns {Promise<void>}
     */
    setSearch(search) {
        return this.setQuery({ search: typeof search === "string" ? search : `${search ?? ""}` });
    }

    /**
     * Clear the global search and reload.
     * @public
     * @returns {Promise<void>}
     */
    clearSearch() {
        return this.setSearch("");
    }

    /**
     * Commit the rendered filter controls into the query and reload. Each
     * control's resolved mode (data-filter-mode) decides how its value maps
     * onto a query operator. The query stays the authority: a filter without
     * a rendered control (the Filters panel closed, a column without a
     * filter) is kept as it is. A `renderFilterCell` control is read only
     * with an id starting with `dg-filter` and a `data-name` (see Column).
     * @public
     * @returns {Promise<void>}
     */
    filterData() {
        this.log("filter data");
        const filters = { ...(this.#query.filters ?? {}) };
        for (const input of this.#filterControls()) {
            const name = /** @type {String} */ (input.dataset.name);
            // A global collection is not an edit: a control that cannot show
            // the current filter (a `neq` on a select, an `empty` on a text
            // field) leaves that programmatic state alone. An explicit edit
            // goes through #commitFilterControl() and still replaces it.
            const state = /** @type {FilterState|undefined} */ (filters[name]);
            if (state && !this.#controlRepresentsFilter(input, state)) {
                continue;
            }
            const filter = this.#readFilterControl(input);
            if (filter) {
                filters[name] = filter;
            } else {
                delete filters[name];
            }
        }
        return this.setQuery({ filters });
    }

    /**
     * Whether a rendered control can faithfully show a filter. Grid-owned
     * controls answer from their own DOM contract (mode, percent, options);
     * a custom renderer owns its semantics, as in filterData()'s compatibility
     * path.
     * @param {HTMLInputElement|HTMLSelectElement|HTMLDivElement} input
     * @param {FilterState} filter
     * @returns {Boolean}
     */
    #controlRepresentsFilter(input, filter) {
        if (!input.classList.contains("dg-filter-control")) {
            return true;
        }
        const mode = input.dataset.filterMode ?? "";
        /** @type {Array<{ value: String, text: String }>} */
        let options = [];
        if (mode === "multi") {
            options = [...input.querySelectorAll(".dg-multiselect-panel input[data-value]")].map((box) => ({
                value: /** @type {HTMLInputElement} */ (box).dataset.value ?? "",
                text: "",
            }));
        } else if (input instanceof HTMLSelectElement) {
            options = [...input.options].map((option) => ({ value: option.value, text: option.text }));
        }
        return filterControlCanRepresent(mode, input.dataset.percent === "true", filter, options);
    }

    /**
     * Commit one grid-owned filter control without rereading the others. Unlike
     * the filterData() compatibility path, this preserves programmatic states
     * that a control cannot represent faithfully (for example `neq` on a
     * select) while the user edits another column.
     * @param {HTMLInputElement|HTMLSelectElement|HTMLDivElement} input
     * @returns {Promise<void>|undefined}
     */
    #commitFilterControl(input) {
        const name = input.dataset.name;
        if (!name || !input.classList.contains("dg-filter-control")) {
            return this.filterData();
        }
        const filter = this.#readFilterControl(input);
        const filters = { ...(this.#query.filters ?? {}) };
        if (filter) {
            filters[name] = filter;
        } else {
            delete filters[name];
        }
        return this.setQuery({ filters });
    }

    /**
     * Translate one filter control into canonical query state.
     * @param {HTMLInputElement|HTMLSelectElement|HTMLDivElement} input
     * @returns {FilterState|undefined}
     */
    #readFilterControl(input) {
        if (input.dataset.filterMode === "multi") {
            const values = readMultiSelect(input);
            return values.length ? { operator: "in", value: values } : undefined;
        }
        const value = /** @type {HTMLInputElement|HTMLSelectElement} */ (input).value;
        if (!value) {
            return undefined;
        }
        const mode = input.dataset.filterMode;
        if (mode === "text") {
            return parseTextFilterQuery(value);
        }
        if (mode === "boolean") {
            return { operator: "eq", value: value === "true" };
        }
        if (mode === "number") {
            const parsed = parseTextFilterQuery(value);
            const number = Number(parsed.value);
            const isPercent = input.dataset.percent === "true";
            return {
                operator: parsed.operator,
                value: Number.isFinite(number) ? (isPercent ? number / 100 : number) : parsed.value,
            };
        }
        if (mode === "date") {
            return parseDateFilterQuery(value);
        }
        return { operator: /select/i.test(input.tagName) ? "eq" : "contains", value };
    }

    /**
     * Rebuild the header and footer after a structural change.
     * @plugin
     */
    renderTable() {
        this.log("render table");

        this.#collectCellTemplates();
        this.#columns = this.buildColumns();
        this.#warnUnmatchedCellTemplates();
        this.runPlugins("beforeRender");
        this.updateTableLabel();
        this.renderHeader();
        this.renderFooter();
        this.#renderAggregates();
        this.#renderFilterChrome();
        this.runPlugins("afterRender", "table");
        this.queueFrozenSync();
        this.#syncScrollTabStop();
    }

    /**
     * Give the table an accessible name: a real <caption> when options.caption
     * is set, otherwise propagate the host aria-labelledby / aria-label.
     */
    updateTableLabel() {
        const table = this.table;
        if (!table) {
            return;
        }
        const caption = this.options.caption;
        let cap = table.querySelector("caption");
        if (caption) {
            if (!cap) {
                cap = document.createElement("caption");
                table.insertBefore(cap, table.firstChild);
            }
            cap.textContent = caption;
            table.removeAttribute("aria-labelledby");
            table.removeAttribute("aria-label");
            this.scrollEl.setAttribute("role", "region");
            this.scrollEl.setAttribute("aria-label", caption);
            this.scrollEl.removeAttribute("aria-labelledby");
        } else {
            cap?.remove();
            const labelledby = this.getAttribute("aria-labelledby");
            const ariaLabel = this.getAttribute("aria-label");
            if (labelledby) {
                table.setAttribute("aria-labelledby", labelledby);
                table.removeAttribute("aria-label");
                this.scrollEl.setAttribute("role", "region");
                this.scrollEl.setAttribute("aria-labelledby", labelledby);
                this.scrollEl.removeAttribute("aria-label");
            } else if (ariaLabel) {
                table.setAttribute("aria-label", ariaLabel);
                table.removeAttribute("aria-labelledby");
                this.scrollEl.setAttribute("role", "region");
                this.scrollEl.setAttribute("aria-label", ariaLabel);
                this.scrollEl.removeAttribute("aria-labelledby");
            } else {
                table.removeAttribute("aria-labelledby");
                table.removeAttribute("aria-label");
                this.scrollEl.removeAttribute("role");
                this.scrollEl.removeAttribute("aria-labelledby");
                this.scrollEl.removeAttribute("aria-label");
            }
        }
    }

    /**
     * Create table header
     * - One row for the column headers
     * - One row for the filters
     */
    renderHeader() {
        this.log("render header");

        const thead = this.thead;
        this.createColumnHeaders(thead);
        this.createColumnFilters(thead);

        dispatch(this, "headerRendered");
    }

    renderFooter() {
        this.log("render footer");

        const footer = this.footerEl;
        if (!footer) return;
        // In "more" mode the footer is a status line: autohidePager only hides
        // it when there is nothing to count.
        const hide =
            this.options.pager === "more"
                ? this.options.autohidePager && this.total === 0
                : this.options.autohidePager && this.totalPages() <= 1;
        footer.toggleAttribute("hidden", hide);
    }

    /**
     * Create the column headers based on the normalized column list.
     * The core creates the <th> and its structural attributes, then a column
     * renderHeaderCell (or the default renderer) fills it.
     * @param {HTMLTableSectionElement} thead
     */
    createColumnHeaders(thead) {
        // @link https://stackoverflow.com/questions/21064101/understanding-offsetwidth-clientwidth-scrollwidth-and-height-respectively
        // The table fits in the scroll viewport, not the host.
        const availableWidth = this.scrollEl.clientWidth;
        const colMaxWidth = Math.round((availableWidth / this.columnsLength(true)) * 2);

        // Create row
        const tr = document.createElement("tr");
        this.headerRow = tr;
        tr.setAttribute("class", "dg-head-columns");

        // We need a real th from the dom to compute the size
        const oldRow = /** @type {HTMLTableRowElement|null} */ (thead?.querySelector("tr.dg-head-columns") ?? null);
        let sampleTh = /** @type {HTMLTableCellElement | null} */ (oldRow?.querySelector("th") ?? null);
        this.log("createColumnHeaders - sampleTh", sampleTh);
        let seededSample = false;
        if (!sampleTh) {
            sampleTh = document.createElement("th");
            if (oldRow) {
                // Keep the measurement cell in the row that will be replaced,
                // so it is laid out while the new row is built.
                oldRow.appendChild(sampleTh);
            } else {
                // Declarative table without the standard header row: seed the
                // new row and attach it now; the cell is removed once measured.
                seededSample = true;
                tr.appendChild(sampleTh);
                thead?.appendChild(tr);
            }
        }

        // Create columns
        this.log("createColumnHeaders - columns", this.getColumns());

        for (const column of this.getColumns()) {
            if (column.attr) {
                continue;
            }
            tr.appendChild(
                this.#createHeaderColumn(column, {
                    sampleTh: /** @type {HTMLTableCellElement} */ (sampleTh),
                    availableWidth,
                    colMaxWidth,
                }),
            );
        }

        // The measurement cell seeded for a declarative table is not a column.
        if (seededSample) {
            sampleTh.remove();
        }

        if (thead && oldRow) {
            thead.replaceChild(tr, oldRow);
        }
        // When there was no standard header row, the row was already attached
        // before the column cells were created.

        this.#fitHeaderWidths(thead, tr, availableWidth);
    }

    /**
     * @param {Column} column
     * @param {{ sampleTh: HTMLTableCellElement, availableWidth: Number, colMaxWidth: Number }} layout
     * @returns {HTMLTableCellElement}
     */
    #createHeaderColumn(column, { sampleTh, availableWidth, colMaxWidth }) {
        const th = document.createElement("th");
        th.setAttribute("scope", "col");
        th.setAttribute("data-column-id", this.getColumnId(column));
        if (!column.virtual) {
            th.setAttribute("id", randstr("dg-col-"));
            th.setAttribute("field", column.field ?? "");
        }

        const ctx = { grid: this, column, sampleTh, availableWidth, colMaxWidth };
        if (column.renderHeaderCell) {
            column.renderHeaderCell(th, ctx);
        } else {
            this.renderDefaultHeaderCell(th, ctx);
        }
        // Plugin renderers only add structure; every column still receives the
        // same geometry, visibility and alignment contract.
        applyColumnDefinition(th, column);
        const align = getColumnAlign(column);
        if (align) {
            th.dataset.align = align;
        }
        return th;
    }

    /**
     * Compress explicit header widths when they overflow the viewport.
     * @param {HTMLTableSectionElement} thead
     * @param {HTMLTableRowElement} tr
     * @param {Number} availableWidth
     */
    #fitHeaderWidths(thead, tr, availableWidth) {
        if (!thead || thead.offsetWidth <= availableWidth) {
            return;
        }
        this.log(`adjust width to fix size, ${thead.offsetWidth} > ${availableWidth}`);
        const scrollbarWidth = this.scrollEl.offsetWidth - this.scrollEl.clientWidth;
        let diff = thead.offsetWidth - availableWidth - scrollbarWidth;
        if (this.options.responsive) {
            diff += scrollbarWidth;
        }
        const thWithWidth = /** @type {NodeListOf<HTMLTableCellElement>} */ (tr.querySelectorAll("th[width]"));
        for (const th of thWithWidth) {
            if (th.classList.contains("dg-not-resizable") || diff <= 0) {
                continue;
            }
            const actualWidth = Number.parseInt(th.getAttribute("width") ?? "");
            const minWidth = Number.parseInt(th.dataset.minWidth ?? "") || 0;
            if (actualWidth > minWidth) {
                const newWidth = Math.max(minWidth, actualWidth - diff);
                diff -= actualWidth - newWidth;
                th.setAttribute("width", String(newWidth));
            }
        }
    }

    /**
     * Default header cell renderer for base columns.
     * @param {HTMLTableCellElement} th
     * @param {CellContext} ctx
     */
    renderDefaultHeaderCell(th, ctx) {
        const { column, sampleTh } = ctx;
        const sortable = this.isColumnSortable(column);
        if (this.options.responsive) {
            th.setAttribute("data-responsive", String(column.responsive || ""));
        }
        this.#applyHeaderSizing(th, column, sampleTh);
        this.#renderHeaderContent(th, column, sortable);
    }

    /**
     * Apply the intrinsic minimum and optional preferred width of a header.
     * @param {HTMLTableCellElement} th
     * @param {Column} column
     * @param {HTMLTableCellElement|undefined} sampleTh
     */
    #applyHeaderSizing(th, column, sampleTh) {
        // Column sizing contract: the minimum is the largest of the intrinsic
        // header width, an explicit minWidth and the formatter floor; the
        // preferred width is the explicit `width` or the formatter suggestion;
        // without a preferred width the column stays flexible and absorbs the
        // remaining space. Never emit an invalid width: no attribute at all.
        const defaults = getFormatDefaults(column.format, column.formatOptions);
        const intrinsicWidth = getTextWidth(column.title ?? "", sampleTh ?? document.body, true) + 20;
        const effectiveMin = Math.max(MIN_COLUMN_WIDTH, intrinsicWidth, column.minWidth ?? 0, defaults?.minWidth ?? 0);
        th.dataset.minWidth = `${effectiveMin}`;

        // `column.width` is 0 when unset (defaultColumn), so the falsy check is
        // intentional: 0 means "no preferred width".
        const preferredWidth = column.width || defaults?.width;
        if (preferredWidth !== undefined && Number.isFinite(preferredWidth)) {
            const width = Math.max(effectiveMin, preferredWidth);
            th.setAttribute("width", String(width));
            // Preferred width before the compression phase: ResponsiveGrid
            // reasons on this value instead of the post-compression width.
            th.dataset.preferredWidth = String(width);
        } else {
            th.removeAttribute("width");
            delete th.dataset.preferredWidth;
        }
    }

    /**
     * Render a plain title or the sortable header control.
     * @param {HTMLTableCellElement} th
     * @param {Column} column
     * @param {Boolean} sortable
     */
    #renderHeaderContent(th, column, sortable) {
        if (sortable) {
            th.classList.add("dg-sortable");
            const direction = this.getColumnSortDirection(column.field ?? "");
            if (direction) {
                th.setAttribute("aria-sort", direction === "asc" ? "ascending" : "descending");
                th.setAttribute("data-sort", direction);
            }
            const button = document.createElement("button");
            button.type = "button";
            button.classList.add("dg-sort");

            const label = document.createElement("span");
            label.classList.add("dg-sort-label");
            this.#appendDeclarativeHeaderContent(label, column);
            if (!label.childNodes.length) {
                label.textContent = column.title ?? "";
            }

            // Always-visible affordance: neutral glyph when unsorted, the
            // direction glyph when active. Kept out of the accessibility tree
            // (aria-hidden) so the accessible name stays just the column title.
            const indicator = document.createElement("span");
            indicator.classList.add("dg-sort-indicator");
            indicator.setAttribute("aria-hidden", "true");

            button.append(label, indicator);
            th.appendChild(button);
        } else {
            this.#appendDeclarativeHeaderContent(th, column);
            if (!th.childNodes.length) {
                th.textContent = column.title ?? "";
            }
        }
    }

    /**
     * Recreate authored declarative header content without moving the source
     * nodes that were captured before the supplied table was adopted.
     * @param {HTMLElement} target
     * @param {Column} column
     */
    #appendDeclarativeHeaderContent(target, column) {
        const content = declarativeHeaderContent(column);
        if (!content?.length) {
            return;
        }
        for (const node of content) {
            target.appendChild(node.cloneNode(true));
        }
    }

    /**
     * @param {HTMLTableSectionElement} thead
     */
    createColumnFilters(thead) {
        let idx = 0;

        // Create row for filters
        const tr = document.createElement("tr");
        tr.setAttribute("class", "dg-head-filters");
        // The Filters panel builds its controls on demand from the query: the
        // row then stays as without filtering, hidden and without controls,
        // so a column never has two projections of its filter.
        const controls = this.options.filterable && !this.hasFilterPanel();
        if (!controls) {
            tr.setAttribute("hidden", "");
        }

        // The header cells are indexed the same way (same column iteration order)
        const headerThs = /** @type {HTMLTableCellElement[]} */ (
            Array.from(thead?.querySelectorAll("tr.dg-head-columns th") ?? [])
        );
        this.log("createColumnFilters - columns", this.getColumns());
        for (const column of this.getColumns()) {
            if (column.attr) {
                continue;
            }
            const relatedTh = headerThs[idx];
            if (!relatedTh) {
                console.warn("Related th not found", idx);
                continue;
            }
            const th = this.#createColumnCell("th", column);

            // A non-filterable column keeps its <th> so the filter row stays
            // aligned with the header, but renders no control.
            if (controls && this.isColumnFilterable(column)) {
                th.classList.add("dg-filter-cell");
                const ctx = { grid: this, column };
                if (column.renderFilterCell) {
                    column.renderFilterCell(th, ctx);
                } else {
                    this.renderDefaultFilterCell(th, column, relatedTh);
                }
            }

            if (isColumnHidden(column)) {
                th.setAttribute("hidden", "");
            }

            tr.appendChild(th);
            idx++;
        }

        const oldRow = thead?.querySelector("tr.dg-head-filters");
        // A replaced filter row must have its pending text-input debounces
        // cancelled, or a stale update could fire on a detached element.
        if (oldRow) {
            this.#cancelTextInputs(oldRow);
        }
        if (thead && oldRow) {
            thead.replaceChild(tr, oldRow);
            // An open multi-select panel left with the old row.
            releasePopovers(this);
        } else if (thead && !tr.parentNode) {
            thead.appendChild(tr);
        }

        this.#registerFilterInputs(tr);
    }

    /**
     * Register the transient IME/debounce state of text filter inputs. Event
     * handling itself remains delegated to the host.
     * @param {Element} tr The filter row or the Filters panel
     */
    #registerFilterInputs(tr) {
        for (const el of tr.querySelectorAll(this.#filterSelector)) {
            // Native selects apply on change; the multi select is not a text
            // input either, only plain inputs need a debounced state here.
            if (/select/i.test(el.tagName) || el.classList.contains("dg-multiselect")) {
                continue;
            }
            const input = /** @type {HTMLInputElement} */ (el);
            textInputState.set(input, {
                composing: false,
                apply: debounce(() => this.#commitFilterControl(input), this.options.filterDelay),
            });
        }
    }

    /**
     * Default filter cell renderer for base columns.
     * @param {HTMLTableCellElement} th
     * @param {Column} column
     * @param {HTMLTableCellElement} relatedTh
     */
    renderDefaultFilterCell(th, column, relatedTh) {
        th.appendChild(this.#prepareFilterControl(this.createFilterElement(column, relatedTh), column));
    }

    /**
     * Reflect the current query filter into a new control and wrap it in its
     * field: the filter row and the Filters panel share this presentation.
     * @param {HTMLInputElement|HTMLSelectElement|HTMLDivElement} filter
     * @param {Column} column
     * @returns {HTMLElement}
     */
    #prepareFilterControl(filter, column) {
        const filterState = /** @type {FilterState|undefined} */ (
            column.field ? this.#query.filters?.[column.field] : undefined
        );
        if (filterState) {
            this.#writeFilterControl(filter, filterState);
        }
        if (filter instanceof HTMLDivElement) {
            // The multi-select root brings its own chrome.
            return filter;
        }
        // Text filters sit in the same field wrapper as selects. A visible
        // placeholder provides the affordance; explicitly empty placeholders
        // fall back to the wrapper's I-beam mask (see _core.css).
        const field = document.createElement("span");
        field.className = filter instanceof HTMLSelectElement ? "dg-select-field" : "dg-text-field";
        field.appendChild(filter);
        return field;
    }

    /**
     * Reflect canonical query state into one filter control.
     * @param {HTMLInputElement|HTMLSelectElement|HTMLDivElement} filter
     * @param {FilterState} filterState
     */
    #writeFilterControl(filter, filterState) {
        const mode = filter.dataset.filterMode ?? "";
        if (mode === "multi") {
            setMultiSelectValues(filter, Array.isArray(filterState.value) ? filterState.value : []);
            return;
        }
        /** @type {HTMLInputElement|HTMLSelectElement} */ (filter).value = filterControlText(
            mode,
            filter.dataset.percent === "true",
            filterState,
        );
    }

    /**
     * @param {Column} column
     * @param {HTMLElement} relatedTh The element naming the control: its header, or its label in the Filters panel
     * @returns {HTMLInputElement|HTMLSelectElement|HTMLDivElement}
     */
    createFilterElement(column, relatedTh) {
        const type = getColumnFilterType(column);
        // A capable browser gets a checkbox panel instead of a native control:
        // Ctrl-click listboxes are unusable in a narrow column. Older browsers
        // keep the ordinary select as the intentional degradation.
        if (type === "select" && column.filterMultiple && supportsPopover()) {
            return createMultiSelect(this, column, this.getFilterOptions(column), relatedTh);
        }
        const isSelect = type === "select" || type === "boolean";
        const filter = isSelect
            ? this.#createSelectFilter(column, type)
            : this.#configureTextFilter(document.createElement("input"), column, type);
        filter.classList.add("dg-filter");
        filter.classList.add("dg-filter-control");
        // Grid-owned skin and focus marker. An application filter rendered by
        // renderFilterCell keeps its own classes unless it opts in with dg-skin.
        filter.classList.add("dg-skin");
        // The resolved mode travels on the control: filterData() reads it to
        // map the input value onto the matching query operator.
        filter.dataset.filterMode = type;
        if (isPercentColumn(column)) {
            // The typed value is the visible percent; the query expects the raw
            // fraction, so filterData() divides by 100.
            filter.dataset.percent = "true";
        }
        // Allows binding filter to this column
        filter.dataset.name = column.field ?? "";
        filter.id = randstr("dg-filter-");
        // Don't use aria-label as it triggers autocomplete
        filter.setAttribute("aria-labelledby", relatedTh.getAttribute("id") ?? "");
        return filter;
    }

    /**
     * @param {Column} column
     * @param {"select"|"boolean"} type
     * @returns {HTMLSelectElement}
     */
    #createSelectFilter(column, type) {
        const filter = document.createElement("select");
        if (type === "boolean") {
            // Tri-state select sharing the boolean formatter semantics: the
            // empty option filters nothing, "true"/"false" compare through
            // normalizeBoolean (raw 1 / "1" cells match like the ✓ display).
            // Keep option labels start-aligned even when the boolean column
            // itself is centered.
            filter.dataset.align = "start";
            const first = getFirstFilterOption(column, this.defaultColumn);
            const options = [
                first,
                { value: "true", text: this.labels?.booleanTrue ?? "Yes" },
                { value: "false", text: this.labels?.booleanFalse ?? "No" },
            ];
            for (const option of options) {
                addSelectOption(filter, String(option.value), option.text);
            }
        } else {
            for (const option of this.getFilterOptions(column)) {
                addSelectOption(filter, String(option.value), option.text);
            }
        }
        return filter;
    }

    /**
     * @param {HTMLInputElement} input
     * @param {Column} column
     * @param {"text"|"number"|"date"} type
     * @returns {HTMLInputElement}
     */
    #configureTextFilter(input, column, type) {
        input.type = "text";
        // Numeric keyboard for number, standard keyboard for date: partial
        // values need the "-" separator, which numeric pads often hide.
        input.inputMode = type === "number" ? "decimal" : "search";
        input.autocomplete = "off";
        if (column.filterPlaceholder === undefined || column.filterPlaceholder === null) {
            // No explicit placeholder: use the column contract (partial ISO
            // date, visible percent scale) or the translated generic action.
            if (type === "date") {
                input.placeholder = "YYYY-MM-DD";
            } else if (isPercentColumn(column)) {
                input.placeholder = "%";
            } else {
                input.placeholder = this.labels.filterColumn;
                input.dataset.placeholderKind = "generic";
            }
        } else {
            input.placeholder = column.filterPlaceholder;
        }
        input.spellcheck = false;
        return input;
    }

    /**
     * Resolve the options of a select filter, directly consumable by the
     * <select>. Never derives from the currently loaded page: for a server
     * grid the options must come from meta.filters or an explicit list.
     * @public
     * @param {Column} column
     * @returns {Array<import("./data-source.js").FilterOption>}
     */
    getFilterOptions(column) {
        const field = column.field;
        const firstFilterOption = getFirstFilterOption(column, this.defaultColumn);
        // An explicit list owns the business options, while the grid always
        // keeps a way to clear the filter. Do not mutate the caller's list.
        if (Array.isArray(column.filterList)) {
            const hasEmptyOption = column.filterList.some((option) => `${option.value}` === "");
            return hasEmptyOption ? column.filterList : [firstFilterOption, ...column.filterList];
        }
        // Server-provided options for server-first grids
        const metaOptions = field ? this.meta?.filters?.[field] : undefined;
        if (Array.isArray(metaOptions)) {
            return [firstFilterOption, ...metaOptions];
        }
        // A local data source owns the full collection and can derive options
        if (this.dataSource instanceof ArrayDataSource) {
            // Declarative cells provide a user-facing label (e.g. "Paid") for
            // the machine value (e.g. "paid"); the first non-empty label wins
            // when several rows share a value. Raw local values fall back to
            // value === label. Deduplication runs on the stringified value so
            // 1 and "1" share one option.
            /** @type {Map<string, {value: any, text: any}>} */
            const labels = new Map();
            for (const row of this.dataSource.rows ?? []) {
                if (!field) {
                    continue;
                }
                const v = row[field];
                if (v === undefined || v === null || v === "") {
                    continue;
                }
                const key = String(v);
                if (labels.has(key)) {
                    continue;
                }
                const meta = declarativeCells(row)?.[field];
                const text = meta?.label || v;
                labels.set(key, { value: v, text });
            }
            const options = [...labels.values()]
                .map(({ value, text }) => ({ value, text }))
                .sort((a, b) =>
                    String(a.text).localeCompare(String(b.text), undefined, { sensitivity: "base", numeric: true }),
                );
            return [firstFilterOption, ...options];
        }
        return [firstFilterOption];
    }

    /**
     * Rebuild the body from the currently loaded rows.
     * @plugin
     */
    renderBody() {
        this.log("render body");
        this.#ensureColumnProjection();
        this.runPlugins("beforeRender");

        const tbody = document.createElement("tbody");
        const prev = this.tbody;
        const message = prev?.getAttribute("data-empty-message") ?? "";

        for (let rowIndex = 0; rowIndex < this.rows.length; rowIndex++) {
            tbody.appendChild(this.#renderDataRow(this.rows[rowIndex], rowIndex));
        }

        // Real rows for the empty/error states: no CSS-generated content.
        if (this.hasDataError) {
            const { row, cell } = createSpanningRow(this, { className: "dg-error-row" });
            cell.textContent = message || this.labels.networkError;
            tbody.appendChild(row);
        } else if (this.rows.length === 0) {
            const { row, cell } = createSpanningRow(this, { className: "dg-empty-row" });
            cell.textContent = this.noData;
            tbody.appendChild(row);
        }

        // Keep data empty message
        tbody.setAttribute("data-empty-message", message);
        if (prev) {
            this.table?.replaceChild(tbody, prev);
        } else {
            this.table?.appendChild(tbody);
        }
        // An append can only extend a body made of data rows: an error or empty
        // row would otherwise stay in the middle of the list.
        this.#renderedCount = this.hasDataError || !this.rows.length ? null : this.rows.length;
        this.#finishBodyRender();
    }

    /** @param {Boolean} [appended] The body kept its existing data rows. */
    #finishBodyRender(appended = false) {
        this.paginate();
        this.#renderAggregates();
        this.runPlugins("afterRender", "body");
        this.queueFrozenSync();
        if (appended || this.hasDataError || this.rows.length) {
            this.removeAttribute("data-empty");
        } else {
            this.setAttribute("data-empty", "");
        }

        this.#syncScrollTabStop();
        dispatch(this, "bodyRendered");
    }

    /** Render source-provided aggregates; never derive them from the page's rows. */
    #renderAggregates() {
        const table = this.table;
        if (!table) return;
        const aggregates = this.meta?.aggregates;
        const columns = this.getColumns().filter((column) => !column.attr);
        const summaries = new Set(columns.filter(isSummaryColumn));
        if (
            this.hasDataError ||
            !aggregates ||
            typeof aggregates !== "object" ||
            Array.isArray(aggregates) ||
            !summaries.size
        ) {
            table.tFoot?.remove();
            return;
        }

        const headers = new Map([...(this.headerRow?.cells ?? [])].map((cell) => [cell.dataset.columnId, cell.id]));
        const footer = document.createElement("tfoot");
        const row = footer.insertRow();
        for (const column of columns) {
            const cell = this.#createColumnCell("td", column);
            const headerId = headers.get(this.getColumnId(column));
            if (headerId) cell.setAttribute("headers", headerId);
            // Aggregates are always formatted as numbers, whatever the column format.
            delete cell.dataset.format;
            if (summaries.has(column)) {
                cell.dataset.format = "number";
                const field = /** @type {string} */ (column.field);
                const value = Object.hasOwn(aggregates, field) ? aggregates[field] : null;
                // Missing, nonnumeric and nonfinite values are unavailable, never zero.
                cell.textContent =
                    typeof value === "number" && Number.isFinite(value)
                        ? formatValue(value, "number", column.format === "number" ? column.formatOptions : undefined, {
                              grid: this,
                              column,
                          })
                        : "—";
            }
            row.appendChild(cell);
        }
        if (table.tFoot) table.replaceChild(footer, table.tFoot);
        else table.appendChild(footer);
        this.#syncAggregateVisibility();
    }

    /**
     * Render one record row and its cells.
     * @param {Record<string, any>} item
     * @param {Number} rowIndex
     * @returns {HTMLTableRowElement}
     */
    #renderDataRow(item, rowIndex) {
        const tr = document.createElement("tr");
        // Explicit marker lets selection, fixed-height and responsive logic
        // ignore detail rows.
        tr.classList.add("dg-data-row");
        tr.dataset.rowIndex = String(rowIndex);
        if (this.options.rowClick === "select" && this.options.selectable) {
            tr.classList.add("dg-clickable-row");
        }

        for (const column of this.getColumns()) {
            if (!column) {
                console.error("Empty column found!", this.getColumns());
                continue;
            }
            const field = column.field;
            if (column.attr) {
                if (field && item[field] != null) {
                    if (column.attr === "class") {
                        const classes = String(item[field] ?? "").trim();
                        if (classes) {
                            tr.classList.add(...classes.split(/\s+/));
                        }
                    } else {
                        tr.setAttribute(column.attr, item[field]);
                    }
                }
                continue;
            }

            const td = this.#createColumnCell("td", column);
            if (column.wrap ?? this.options.wrap) {
                td.classList.add("dg-wrap");
            }
            td.setAttribute("data-name", column.title ?? "");
            if (column.editable) {
                td.classList.add("dg-editable-col");
                td.dataset.field = field ?? "";
                td.dataset.rowIndex = `${rowIndex}`;
            }

            const ctx = {
                grid: this,
                column,
                row: item,
                rowIndex,
                value: field ? item[field] : undefined,
                tr,
            };
            const cellClass = typeof column.cellClass === "function" ? column.cellClass(ctx) : column.cellClass;
            const classes = String(cellClass ?? "").trim();
            if (classes) {
                td.classList.add(...classes.split(/\s+/));
            }
            if (column.renderCell) {
                applyContent(td, column.renderCell(ctx));
            } else {
                this.renderDefaultCell(td, ctx);
            }
            tr.appendChild(td);
        }

        dispatch(this, "rowRendered", { rowData: item, tr });
        return tr;
    }

    /**
     * Register the direct-child cell templates, independent from the column
     * schema, and report rejected or duplicate declarations once.
     */
    #collectCellTemplates() {
        const { templates, rejected, duplicates } = collectCellTemplates(this);
        this.#cellTemplates = templates;
        for (const { field, template } of rejected) {
            if (this.#warnedTemplates.has(template)) {
                continue;
            }
            this.#warnedTemplates.add(template);
            console.warn(`data-grid: ignoring unsafe template[data-cell="${field}"]`);
        }
        for (const field of duplicates) {
            if (this.#warnedDuplicateTemplates.has(field)) {
                continue;
            }
            this.#warnedDuplicateTemplates.add(field);
            this.log(`duplicate template for "${field}"; the last one wins`);
        }
    }

    /**
     * Warn once for a template that does not match a known column field. The
     * check waits for the schema: AJAX grids may infer their columns after the
     * templates are registered.
     */
    #warnUnmatchedCellTemplates() {
        if (!this.#columns.length) {
            return;
        }
        const fields = new Set();
        for (const column of this.#columns) {
            if (column.field && !column.attr && !column.virtual) {
                fields.add(column.field);
            }
        }
        for (const field of this.#cellTemplates.keys()) {
            if (fields.has(field) || this.#warnedUnmatchedTemplates.has(field)) {
                continue;
            }
            this.#warnedUnmatchedTemplates.add(field);
            console.warn(`data-grid: no column found for template[data-cell="${field}"]`);
        }
    }

    /**
     * Default cell renderer for base columns (templates, transform, format).
     * Editable cells are marked for the EditableColumn plugin.
     * @plugin
     * @param {HTMLElement} td
     * @param {CellContext} ctx
     */
    renderDefaultCell(td, ctx) {
        const { column, row: item } = ctx;
        const field = column.field;
        if (!field || !item) {
            return;
        }

        // A declarative template owns the presentation for this column and is
        // replayed on every render, including after a value update. It wins
        // over the authored blueprint and over format/transform.
        const template = this.#cellTemplates.get(field);
        if (template) {
            applyCellTemplate(td, template, item[field]);
            return;
        }

        const value = item[field] ?? "";

        // Declarative blueprint: preserve the authored presentation while the
        // current value still matches the value it was authored for. As soon as
        // the value changes programmatically, fall back to plain text rendering.
        const meta = declarativeCells(item)?.[field];
        if (meta?.content.length && Object.is(value, meta.value)) {
            const fragment = document.createDocumentFragment();
            for (const node of meta.content) {
                fragment.appendChild(node.cloneNode(true));
            }
            applyContent(td, fragment);
            return;
        }

        const transformed = transformValue(value, column.transform, ctx);
        if (column.format) {
            applyContent(td, formatValue(transformed, column.format, column.formatOptions, ctx));
        } else {
            td.textContent = transformed;
        }
    }

    paginate() {
        this.log("paginate");

        const footer = this.footerEl;
        if (!footer) return;

        this.renderFooter();
        this.classList.toggle("dg-pager-more", this.options.pager === "more");
        if (this.options.pager === "more") {
            // Cumulative presentation: no page buttons, no per-page select,
            // just the loaded count and the progressive button.
            this.pages = this.totalPages();
            this.updateMetaLabel();
            this.#updateMoreButton();
            return;
        }

        // Refresh page count in case we added/removed a page
        this.pages = this.totalPages();

        // Enable/disable buttons if shown
        if (this.btnFirst) this.btnFirst.disabled = this.#query.page <= 1;
        if (this.btnPrev) this.btnPrev.disabled = this.#query.page <= 1;
        if (this.btnNext) this.btnNext.disabled = this.#query.page >= this.pages;
        if (this.btnLast) this.btnLast.disabled = this.#query.page >= this.pages;
        this.updateMetaLabel();
        this.updatePageStatus();
    }

    /**
     * @public
     * @returns {number}
     */
    totalPages() {
        // At least one page: zero results is the logical page 1/1, never 1/0.
        // An unknown total (pager "more" without COUNT(*)) is the current
        // chunk: still page 1/1, never NaN.
        if (this.total == null) {
            return 1;
        }
        return Math.max(1, Math.ceil(this.total / (this.#query.pageSize || 1)));
    }

    /**
     * Project the query page and the page count onto the page input.
     */
    #syncPageInput() {
        if (!this.inputPage) return;
        this.pages = this.totalPages();
        this.inputPage.max = `${this.pages}`;
        this.inputPage.value = `${this.#query.page}`;
        // Sizes the field to the widest page number it can hold (see CSS).
        this.inputPage.style.setProperty("--dg-page-digits", `${String(this.pages).length}`);
        this.inputPage.disabled = this.pages < 2;
        this.updatePageStatus();
    }
}

export { DataGrid };
export default DataGrid;
