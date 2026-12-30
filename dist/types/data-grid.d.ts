/**
 * Data Grid Web component
 * https://github.com/lekoala/data-grid
 */
import BaseElement from "./core/base-element.js";
export type DataSource = import("./data-source.js").DataSource;
export type QueryState = import("./data-source.js").QueryState;
export type PageResult = import("./data-source.js").PageResult;
export type FilterState = import("./data-source.js").FilterState;
export type FilterOption = import("./data-source.js").FilterOption;
export type Row = Record<string, any>;
export type ControlClasses = {
    /**
     * Pagination, bulk actions and load more
     */
    button: string;
    /**
     * Row actions (buttons and links)
     */
    action: string;
    /**
     * Search and page number
     */
    input: string;
    /**
     * Page size
     */
    select: string;
    /**
     * Selection, select all, checkbox editors, column and multi-value filter menus
     */
    check: string;
    /**
     * Single row selection
     */
    radio: string;
};
export type RenderContent = string | number | boolean | Node | {
    html: string;
} | null | undefined;
export type DateFormatOptions = Intl.DateTimeFormatOptions & {
    style?: "full" | "long" | "medium" | "short";
};
export type NumberFormatOptions = Intl.NumberFormatOptions;
export type Column = {
    /**
     * - the key in the data, unique across columns (sorting, filtering, `getCol` and state persistence rely on it)
     */
    field?: string;
    /**
     * - stable identifier (defaults to field). Plugin columns use "$..." ids.
     */
    id?: string;
    /**
     * - injected by a plugin
     */
    virtual?: boolean;
    /**
     * - order group for plugin columns
     */
    position?: "start" | "end";
    /**
     * - keep the column pinned to the inline start or end edge while scrolling (pair with position "start"/"end")
     */
    frozen?: "start" | "end" | null;
    /**
     * - the title to display in the header (defaults to "field" if not set)
     */
    title?: string;
    /**
     * - the preferred width of the column (auto otherwise); a user resize commits back into this value at runtime (SaveState module)
     */
    width?: number;
    /**
     * - the column is never compressed below this width
     */
    minWidth?: number;
    /**
     * - horizontal alignment of header, body, aggregate and filter cells, defaults to the formatter default when `format` is set (e.g. `number` -> `end`, `boolean` -> `center`)
     */
    align?: "start" | "center" | "end" | null;
    /**
     * - built-in value formatter (boolean | date | datetime | number). Use renderCell for custom DOM rendering.
     */
    format?: "boolean" | "date" | "datetime" | "number" | null;
    /**
     * - Intl options for the `format` formatter, after applying the formatter defaults and convenience inferences
     */
    formatOptions?: DateFormatOptions | NumberFormatOptions;
    /**
     * - display a numeric aggregate from meta.aggregates[field] in a generated tfoot; the source calculates it over all matching results before pagination
     */
    summary?: "sum" | "avg";
    /**
     * - class to set on the column (target body or header with th.class or td.class)
     */
    class?: string;
    /**
     * - class(es) for body cells only, evaluated per row at render time. Unlike `class`, never applied to header or filter cells
     */
    cellClass?: string | ((ctx: CellContext) => string | null | undefined);
    /**
     * - don't render the column and set a matching attribute on the row with the value of the field. The attribute name is developer-controlled but the value comes from row data, so event-handler names (e.g. `attr: "onclick"`) and non-string values are refused during column normalization
     */
    attr?: string;
    /**
     * - hide the column
     */
    hidden?: boolean;
    /**
     * - disable sorting for this column (defaults to the grid-wide `sortable`)
     */
    sortable?: boolean;
    /**
     * - disable filtering for this column (defaults to the grid-wide `filterable`)
     */
    filterable?: boolean;
    /**
     * - allow this column's data cells to wrap (defaults to the grid-wide `wrap`)
     */
    wrap?: boolean;
    /**
     * - transforms the value displayed by the default cell renderer. Use renderCell for custom DOM/content rendering.
     */
    transform?: "uppercase" | "lowercase" | "array" | ValueTransform | null;
    /**
     * - replace with input (EditableColumn module)
     */
    editable?: boolean;
    /**
     * - type of input, "select" for a select editor fed by editableOptions, or "checkbox" for booleans (EditableColumn module)
     */
    editableType?: string;
    /**
     * - options of the select editor; the current value is reflected as data-value on the control (EditableColumn module)
     */
    editableOptions?: Array<string | {
        value: (string | number);
        label: (string | number);
    }>;
    /**
     * - (value, { row, column, grid }) => Boolean | error message (EditableColumn module)
     */
    validate?: (value: any, ctx: EditContext) => (boolean | string);
    /**
     * - the higher the value, the sooner it will be hidden, disable with 0 (ResponsiveGrid module)
     */
    responsive?: number;
    /**
     * - hidden through responsive module (ResponsiveGrid module)
     */
    responsiveHidden?: boolean;
    /**
     * - filter control mode, defaults to the formatter hint when `format` is set (boolean: tri-state select, number: numeric input with typed equality, date: partial YYYY-MM-DD prefix match), otherwise "text"
     */
    filterType?: "text" | "select" | "boolean" | "number" | "date" | null;
    /**
     * - a visible hint for the filter control (defaults to the translated generic filter placeholder; an empty string clears it)
     */
    filterPlaceholder?: string | null;
    /**
     * - defines the business options of a select filter. An empty option is prepended automatically unless the list already contains one. When defined, it overrides the default behaviour where the filter select elements are populated by the unique values from the corresponding column records.
     */
    filterList?: Array<any>;
    /**
     * - defines the empty first option of a select filter. defaults to {value: "", text: ""}
     */
    firstFilterOption?: FilterOption;
    /**
     * - supported select filters use a checkbox popover and emit `in`; older
     * browsers fall back to a single select emitting `eq`
     */
    filterMultiple?: boolean;
    /**
     * - optional custom header cell renderer (the core creates the <th>)
     */
    renderHeaderCell?: (th: HTMLTableCellElement, ctx: CellContext) => void;
    /**
     * - optional custom filter cell renderer
     * (the core creates the <th>). Any element whose id starts with `dg-filter` and whose `data-name` is the column field
     * is a grid filter control, whatever its tag: a `<select>` applies `eq` on change, any other element `contains` from
     * its `value` after `filterDelay`, and `filterData()` / `clearFilters()` read and empty it. An application-owned
     * control avoids that id prefix (or omits `data-name`): it applies its filter through `setQuery()` and follows the
     * query on its own, `clearFilters()` does not reset it
     */
    renderFilterCell?: (th: HTMLTableCellElement, ctx: CellContext) => void;
    /**
     * - optional custom cell renderer returning content (primitive -> textContent, Node -> append, { html } -> innerHTML)
     */
    renderCell?: (ctx: CellContext) => RenderContent;
    /**
     * - replace the built-in editable controls with an application-owned editor for this column (EditableColumn module). Only used when the column is `editable`; display stays `format`/`renderCell`. Content follows the same RenderContent protocol.
     */
    renderEditor?: (ctx: EditorContext) => RenderContent;
};
export type EditorContext = {
    grid: DataGrid;
    column: Column;
    row: Row;
    /**
     * - the current field value rendered like the built-in editors (empty string when absent or null)
     */
    value: string;
    /**
     * - validate and commit the given value; resolves to `true` when accepted (mutation + `edit` event), `false` when a validation failed or an `edit` listener called `preventDefault()` (the row is reverted)
     */
    commit: (value: any) => boolean;
    /**
     * - abandon the edit without mutating the row
     */
    cancel: () => void;
};
export type CellContext = {
    grid: DataGrid;
    column: Column;
    row?: Row;
    rowIndex?: number;
    value?: any;
    /**
     * - the rendered row; absent when the row details dialog reuses a cell renderer for its record sheet
     */
    tr?: HTMLTableRowElement;
    sampleTh?: HTMLTableCellElement;
    availableWidth?: number;
    colMaxWidth?: number;
};
export type EditContext = {
    grid: DataGrid;
    column: Column;
    row: Row;
};
export type ValueTransform = (value: any, ctx: CellContext) => any;
export type ActionContext = {
    grid: DataGrid;
    action: Action;
    rowKey: string;
};
export type ActionRenderContext = {
    grid: DataGrid;
    action: Action;
    row: Row;
};
export type Action = {
    /**
     * - the name of the action (button[data-action])
     */
    name: string;
    /**
     * - the button label and accessible name
     */
    label?: string;
    /**
     * - visual intent (defaults to "default")
     */
    intent?: "default" | "primary" | "danger";
    /**
     * - link for the action (string with {field} interpolation or a resolver)
     */
    href?: string | ((row: Row, ctx: ActionContext) => string);
    /**
     * - hides the action when falsy
     */
    visible?: (row: Row, ctx: ActionContext) => boolean;
    /**
     * - disables the action when truthy (blocks the click)
     */
    disabled?: boolean | ((row: Row, ctx: ActionContext) => boolean);
    /**
     * - replaces the button content (label stays the accessible name)
     */
    render?: (ctx: ActionRenderContext) => RenderContent;
    /**
     * - boolean (generic label), message string, or resolver
     */
    confirm?: boolean | string | ((row: Row, ctx: ActionContext) => boolean | string);
    /**
     * - is the default row action (only the first resolved default per row applies)
     */
    default?: boolean;
    /**
     * - the class for the button
     */
    class?: string;
};
export type BulkActionContext = {
    grid: DataGrid;
    action: BulkAction;
};
export type BulkAction = {
    /**
     * - the name of the action
     */
    name: string;
    /**
     * - additional host classes for the button
     */
    class?: string;
    /**
     * - the label of the button
     */
    label: string;
    /**
     * - visual intent (defaults to "default")
     */
    intent?: "default" | "primary" | "danger";
    /**
     * - boolean (generic label), message string, or resolver
     */
    confirm?: boolean | string | ((selection: SelectionState, ctx: BulkActionContext) => boolean | string);
};
export type SelectionState = {
    mode: "explicit" | "all";
    /**
     * - selected row keys (mode "explicit")
     */
    ids: Set<string>;
    /**
     * - unselected row keys (mode "all")
     */
    except: Set<string>;
};
export type RowDetailsContext = {
    grid: DataGrid;
    row: Row;
    rowKey: string;
};
export type Plugin = import("./core/base-plugin.js").Plugin;
export type PluginConstructor = import("./core/base-plugin.js").PluginConstructor;
export type PluginRegistry = import("./core/base-plugin.js").PluginRegistry;
export type PluginInstances = import("./core/base-plugin.js").PluginInstances;
export type Options = {
    /**
     * Host control classes; null follows global defaults
     */
    controlClasses?: Partial<ControlClasses> | null;
    /**
     * Custom id for the grid
     */
    id: string | null;
    /**
     * An URL to a server-side endpoint (FetchDataSource)
     */
    src: string | null;
    /**
     * Extra constant HTTP params passed to FetchDataSource
     */
    params: Record<string, any>;
    /**
     * Custom data source or local rows (defaults to FetchDataSource or ArrayDataSource)
     */
    dataSource?: DataSource | Row[] | null;
    /**
     * Load immediately on connect ("eager") or defer the first data source load until the grid is near the viewport ("lazy"; only affects async sources)
     */
    loading?: "eager" | "lazy";
    /**
     * Log actions in DevTools console
     */
    debug: boolean;
    /**
     * Allows a sort by column functionality
     */
    sortable: boolean;
    /**
     * Allows a filtering functionality
     */
    filterable: boolean;
    /**
     * Filter presentation: a filter row under the headers ("row", default) or a Filters panel opened from the topbar and the column menus, active filters shown as chips ("menu"; needs Popover, older browsers and custom `renderFilterCell` columns keep the row)
     */
    filterDisplay?: "row" | "menu";
    /**
     * Dir
     */
    dir: string;
    /**
     * Row density (maps to --dg-padding-* tokens)
     */
    density?: "compact" | "default" | "comfortable";
    /**
     * Available page size options
     */
    pageSizes: number[];
    /**
     * Shows the page size select element
     */
    showPageSize: boolean;
    /**
     * Shows the active page jump field
     */
    showPageInput: boolean;
    /**
     * Available columns
     */
    columns: Column[];
    /**
     * Row actions (RowActions module)
     */
    actions: Action[];
    /**
     * Activate the row actions column even without static `actions` (server/HTML driven $actions)
     */
    rowActions: boolean;
    /**
     * - global action renderer, applied when an action has no render
     */
    actionRenderer?: (ctx: ActionRenderContext) => RenderContent;
    /**
     * Group actions in a native anchored popover when supported (RowActions module)
     */
    collapseActions: boolean;
    /**
     * Allow data cells to wrap over multiple lines
     */
    wrap: boolean;
    /**
     * Snap horizontal scrolling near column starts
     */
    snapColumns: boolean;
    /**
     * Make columns resizable (ColumnResizer module)
     */
    resizable: boolean;
    /**
     * Allow multi-selecting rows with a checkboxes (SelectableRows module)
     */
    selectable: boolean;
    /**
     * Select all only selects visible rows (SelectableRows module)
     */
    selectVisibleOnly: boolean;
    /**
     * Offer "select all matching" in the floating bulk bar once the whole page is selected; the resulting `mode: "all"` selection must be supported by the bulk action handler (BulkActions module)
     */
    selectMatching: boolean;
    /**
     * Enables single row select with radio buttons - no need to set selectable (SelectableRows module)
     */
    singleSelect: boolean;
    /**
     * What a click on a data row does: "action" runs the row's default action (RowActions), "select" toggles the row selection, "none" disables row clicks
     */
    rowClick?: "action" | "select" | "none";
    /**
     * The field name or a function resolving a stable row key (defaults to "id")
     */
    rowKey?: string | ((row: Row) => string | number);
    /**
     * Field name or a resolver for the human-readable label of a row, used for accessible control names (falls back to rowKey, then index)
     */
    rowLabel?: string | ((row: Row, index: number) => string) | null;
    /**
     * Bulk actions applied to the current selection (BulkActions module)
     */
    bulkActions?: BulkAction[];
    /**
     * Show bulk actions in a bar floating over the grid while a selection exists ("floating", default) or in the topbar ("inline", BulkActions module). Initial-only.
     */
    bulkActionsDisplay?: "floating" | "inline";
    /**
     * Compute column sizes based on given data (Autosize module)
     */
    autosize: boolean;
    /**
     * Enter commits and moves the editing focus one row down in the same column (EditableColumn module)
     */
    enterMovesDown: boolean;
    /**
     * Adjust height so that it matches table size (FixedHeight module)
     */
    autoheight: boolean;
    /**
     * auto-hides the pager when number of records falls below the selected page size
     */
    autohidePager: boolean;
    /**
     * Result navigation mode: "pages" replaces rows on page change, "more" appends transport chunks through loadMore() while query.page stays 1
     */
    pager?: "pages" | "more";
    /**
     * Column menus: a header button (and right click) opens the column actions and visibility, when Popover is supported (ContextMenu module)
     */
    menu: boolean;
    /**
     * Allows a column reordering functionality (DraggableHeaders module)
     */
    reorder: boolean;
    /**
     * Change display mode on small screens (ResponsiveGrid module)
     */
    responsive: boolean;
    /**
     * Show toggle column (ResponsiveGrid module)
     */
    responsiveToggle: boolean;
    /**
     * Open responsive detail rows by default when columns are hidden (ResponsiveGrid module)
     */
    responsiveStartOpen: boolean;
    /**
     * Render expanded row content (RowDetails module)
     */
    rowDetails?: ((ctx: RowDetailsContext) => RenderContent) | null;
    /**
     * Enable the detail control for this row (RowDetails module)
     */
    rowDetailsAvailable?: ((ctx: RowDetailsContext) => boolean) | null;
    /**
     * Open row details by default (RowDetails module)
     */
    rowDetailsStartOpen: boolean;
    /**
     * Render row details below the row ("inline") or in a modal dialog ("dialog", RowDetails module). Initial-only.
     */
    detailsDisplay?: "inline" | "dialog";
    /**
     * Debounce delay in milliseconds before a text filter is applied (0 = immediate). Enter and select changes apply immediately.
     */
    filterDelay: number;
    /**
     * Show the global search input (core, not a plugin)
     */
    searchable: boolean;
    /**
     * Visible search hint (null uses the translated search label with an ellipsis)
     */
    searchPlaceholder: string | null;
    /**
     * Debounce delay in milliseconds before the global search is applied (0 = immediate)
     */
    searchDelay: number;
    /**
     * Minimum number of characters before a search is applied (0 = always)
     */
    minSearchLength: number;
    /**
     * Persist the query, column order, explicit visibility and user-resized column widths (SaveState module)
     */
    saveState: boolean;
    /**
     * A generic text to be displayed in footer when error occurs.
     */
    errorMessage: string | null;
    /**
     * A custom text to be displayed when no data is loaded. This is different from the generic labels.noData that applies for data-grid as a component.
     */
    noData: string | null;
    /**
     * A table caption, providing the accessible name of the table (falls back to aria-labelledby, then aria-label)
     */
    caption: string | null;
    /**
     * Initial runtime query state
     */
    initialQuery?: QueryState | null;
    /**
     * Initial result to display without loading the data source
     */
    initialResult?: PageResult | null;
    /**
     * Grid-level editor validator, fallback when a column has no validate (EditableColumn module)
     */
    validate?: (value: any, ctx: EditContext) => (boolean | string);
};
export type Labels = {
    itemsPerPage: string;
    gotoPage: string;
    gotoFirstPage: string;
    gotoPrevPage: string;
    gotoNextPage: string;
    gotoLastPage: string;
    /**
     * - visible results window, the face of the page size control, with {from}, {to} and {total}
     */
    pageRange: string;
    pageStatus: string;
    resultCount: string;
    /**
     * - progressive pager button ("more" mode)
     */
    loadMore: string;
    /**
     * - progressive pager status ("more" mode), with {count} and {total}
     */
    loadedCount: string;
    /**
     * - progressive pager status without COUNT(*) ("more" mode), with {count}
     */
    loadedCountUnknown: string;
    selectedCount: string;
    selectAll: string;
    selectRow: string;
    /**
     * - accessible name of the floating bulk actions bar
     */
    selectionActions: string;
    /**
     * - floating bar prompt extending a full page to every match, with {total}
     */
    selectAllResults: string;
    /**
     * - same prompt when the total is unknown
     */
    selectAllMatching: string;
    /**
     * - floating bar count for an all-results selection without a known total
     */
    allSelected: string;
    /**
     * - all-results selection with {count} excluded rows and no known total
     */
    allSelectedExcept: string;
    /**
     * - accessible name of the floating bar clear button
     */
    clearSelection: string;
    toggleActions: string;
    showDetails: string;
    hideDetails: string;
    /**
     * - accessible name of the details dialog close button
     */
    closeDialog: string;
    showHiddenColumns: string;
    hideHiddenColumns: string;
    resizeColumn: string;
    /**
     * - header button opening the column menu, with {column}
     */
    columnActions: string;
    sortAscending: string;
    sortDescending: string;
    clearSort: string;
    clearFilter: string;
    hideColumn: string;
    /**
     * - column menu, moves towards the visual left (direction aware)
     */
    moveColumnLeft: string;
    moveColumnRight: string;
    /**
     * - column menu, sizes the column to its loaded content
     */
    fitColumn: string;
    /**
     * - column visibility control
     */
    columns: string;
    /**
     * - a column folded into the row details by the responsive plugin, with {column}
     */
    columnFolded: string;
    /**
     * - Filters panel and its topbar button (`filterDisplay: "menu"`)
     */
    filters: string;
    /**
     * - column menu item opening the Filters panel, and default text-filter placeholder
     */
    filterColumn: string;
    /**
     * - active filter chip, with {column} and {value}
     */
    filterChip: string;
    /**
     * - readable value of an `empty` filter
     */
    filterEmpty: string;
    /**
     * - readable value of a `notEmpty` filter
     */
    filterNotEmpty: string;
    /**
     * - accessible name of the active filter chips group
     */
    activeFilters: string;
    /**
     * - chip remove button, with {filter} (the chip text)
     */
    removeFilter: string;
    /**
     * - removes every active filter
     */
    clearFilters: string;
    search: string;
    noData: string;
    /**
     * - empty state when a search yields nothing, with {query}
     */
    noResults: string;
    loading: string;
    areYouSure: string;
    networkError: string;
    /**
     * - accessible label of a `format: "boolean"` cell with a true value
     */
    booleanTrue: string;
    /**
     * - accessible label of a `format: "boolean"` cell with a false value
     */
    booleanFalse: string;
};
export type TextInputState = {
    composing: boolean;
    /**
     * The debounced update, with cancel()/flush()/pending() control
     */
    apply: ((...args: any[]) => void) & {
        cancel: () => void;
        flush: () => void;
        pending: () => boolean;
    };
};
/**
 */
declare class DataGrid extends BaseElement {
    #private;
    /**
     * Initial result, settable as a property before connection. A child
     * script[data-state] declares the initial query and result in HTML.
     * @public
     * @type {PageResult|null}
     */
    initialResult: PageResult | null;
    /**
     * Rows of the current page
     * @public
     * @type {Array<Record<string, any>>}
     */
    rows: Array<Record<string, any>>;
    /**
     * Total number of rows matching the current query. Null in pager
     * "more" mode when the backend skipped COUNT(*).
     * @public
     * @type {Number|null}
     */
    total: number | null;
    /**
     * Meta information returned by the data source. `meta.aggregates` maps
     * data fields to numeric values for columns configured with `summary`.
     * @public
     * @type {Record<string, any>}
     */
    meta: Record<string, any>;
    /** @type {Number} */
    pages: number;
    /**
     * Whether a data request is in flight
     * @public
     * @type {Boolean}
     */
    loading: boolean;
    /**
     * Error from the latest failed load
     * @public
     * @type {?Error}
     */
    error: Error | null;
    /**
     * The active data source, set by setupDataSource().
     * @type {DataSource|null}
     */
    dataSource: DataSource | null;
    /**
     * DOM refs set on connect from the rendered template.
     * @type {HTMLTableElement|null}
     */
    table: HTMLTableElement | null;
    /**
     * The table viewport: the scrollable pane inside `.dg-frame` that owns
     * the scroll and is the sticky containing block for thead. Guaranteed
     * to exist as `.dg-frame > .dg-scroll` after `_connected()`.
     * @type {HTMLDivElement}
     */
    scrollEl: HTMLDivElement;
    /** @type {HTMLInputElement|null} */
    btnFirst: HTMLInputElement | null;
    /** @type {HTMLInputElement|null} */
    btnPrev: HTMLInputElement | null;
    /** @type {HTMLInputElement|null} */
    btnNext: HTMLInputElement | null;
    /** @type {HTMLInputElement|null} */
    btnLast: HTMLInputElement | null;
    /** @type {HTMLButtonElement|null} */
    btnMore: HTMLButtonElement | null;
    /** @type {HTMLSelectElement|null} */
    selectPerPage: HTMLSelectElement | null;
    /** @type {HTMLInputElement|null} */
    inputPage: HTMLInputElement | null;
    /** @type {HTMLInputElement|null} */
    searchInput: HTMLInputElement | null;
    /** @type {HTMLTableRowElement|null} */
    headerRow: HTMLTableRowElement | null;
    /**
     * Create a grid with JavaScript options. Use `rowDetailsAvailable` to control per-row access to details.
     * @public
     * @param {Partial<Options>} [options]
     */
    constructor(options?: Partial<Options>);
    _ready(): void;
    /**
     * Effective host classes, resolved against the current global defaults.
     * Set null to follow defaults; empty role strings opt back into the grid skin.
     * @public
     * @returns {ControlClasses}
     */
    get controlClasses(): ControlClasses;
    /** @param {Partial<ControlClasses>|null} value */
    set controlClasses(value: Partial<ControlClasses> | null);
    /**
     * Update role defaults, including existing connected controls.
     * @public
     * @param {Partial<ControlClasses>} partial
     */
    static setDefaultControlClasses(partial: Partial<ControlClasses>): void;
    /**
     * Return a copy of the current role defaults.
     * @public
     * @returns {ControlClasses}
     */
    static getDefaultControlClasses(): ControlClasses;
    static template(): string;
    /**
     * UI labels, with initial child script[data-labels] overrides over shared labels.
     * @public
     * @returns {Labels}
     */
    get labels(): Labels;
    /**
     * @public
     * @returns {Labels}
     */
    static getLabels(): Labels;
    /**
     * @public
     * @param {Partial<Labels>} v
     */
    static setLabels(v: Partial<Labels>): void;
    /**
     * @public
     * @param {String} url
     * @returns {Promise<Partial<Labels>>}
     */
    static loadLabels(url: string): Promise<Partial<Labels>>;
    /**
     * @plugin
     * @param {string} template
     * @param {Record<string, string | number>} values
     * @returns {string}
     */
    formatLabel(template: string, values: Record<string, string | number>): string;
    /** Gets the text to be displayed when no data is loaded.
     * @public */
    get noData(): string;
    /** @public */
    updateLabels(): void;
    updateMetaLabel(): void;
    /**
     * Reflect the current page and page count on the pagination group label.
     * The page context stays accessible-only: the visible footer shows the
     * results window and the page input itself.
     */
    updatePageStatus(): void;
    /**
     * @returns {Column}
     */
    get defaultColumn(): Column;
    /**
     * @returns {Options}
     */
    get defaultOptions(): Options;
    /**
     * Inspect the default option values without instantiating a grid.
     * @returns {Options}
     */
    static get defaultOptions(): Options;
    /**
     * Determines if the grid is initialized.
     * @returns {Boolean}
     */
    get isInit(): boolean;
    /**
     * Determines if data load has failed.
     * @returns {Boolean}
     */
    get hasDataError(): boolean;
    /**
     * Snapshot of the current query state.
     * @public
     * @returns {QueryState}
     */
    get query(): QueryState;
    /**
     * Convenience read-only accessor for the current page.
     * @public
     * @returns {Number}
     */
    get page(): number;
    /**
     * Register plugin constructors, keyed by name. New registrations extend the
     * current registry and replace constructors that use the same name. The core
     * instantiates them on each DataGrid construction. Names are not limited to
     * built-in plugins.
     * @public
     * @param {PluginRegistry} list
     */
    static registerPlugins(list: PluginRegistry): void;
    /**
     * @public
     * @param {?String} [plugin]
     */
    static unregisterPlugins(plugin?: string | null): void;
    /**
     * @public
     * @returns {PluginRegistry}
     */
    static registeredPlugins(): PluginRegistry;
    /**
     * Run a lifecycle hook on all registered plugins, in registration order.
     * @param {String} hook
     * @param {...any} args
     */
    runPlugins(hook: string, ...args: any[]): void;
    /**
     * Build the normalized column list: base columns + plugin columns, ordered.
     * @returns {Column[]}
     */
    buildColumns(): Column[];
    /**
     * The normalized column list of the current render cycle, for inspection.
     * Read-only: mutating the returned objects is not a supported way to
     * configure the grid (a rerender rebuilds columns from the options).
     * @public
     * @returns {Column[]}
     */
    getColumns(): Column[];
    /**
     * Return an instantiated plugin by its registration name.
     * @public
     * @param {String} name
     * @returns {Plugin|undefined}
     */
    getPlugin(name: string): Plugin | undefined;
    /**
     * @param {Record<string, any>|Array<any>} columns
     * @returns {Column[]}
     */
    convertColumns(columns: Record<string, any> | Array<any>): Column[];
    /**
     * @link https://gist.github.com/WebReflection/ec9f6687842aa385477c4afca625bbf4#reflected-dom-attributes
     * @returns {Array<any>}
     */
    static get observedAttributes(): Array<any>;
    /**
     * Resolve a declarative attribute into an option and apply its runtime
     * reaction when the grid has completed initialization.
     * @param {String} name
     * @param {String|null} value
     * @param {String|null} oldValue
     */
    attributeChanged(name: string, value: string | null, oldValue: string | null): void;
    /** @returns {HTMLTableSectionElement} */
    get thead(): HTMLTableSectionElement;
    /** @returns {HTMLTableSectionElement} */
    get tbody(): HTMLTableSectionElement;
    /** @returns {HTMLDivElement|null} */
    get footerEl(): HTMLDivElement | null;
    /**
     * Pick the data source based on configuration.
     */
    setupDataSource(): void;
    /**
     * Seed the initial query from optional page / page-size attributes and
     * pick the initial result, on the first connect only: a reconnect resumes
     * the live query and never replays the initial page.
     */
    setupInitialState(): void;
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
    setQuery(patch: Partial<QueryState>): Promise<void>;
    /**
     * Restore the runtime query before the first load without triggering a
     * refresh. This is intended for stateful plugins connected during setup.
     * @public
     * @plugin
     * @param {?QueryState} query
     */
    restoreQuery(query: QueryState | null): void;
    /**
     * Reset the query to its initial state and reload. Emits `querychange`
     * like setQuery does (only when the query differs from the initial one).
     * `restoreQuery()` (bootstrap rehydration) stays silent. A load emits only
     * when its result corrects an out-of-range page.
     * @public
     * @returns {Promise<void>}
     */
    resetQuery(): Promise<void>;
    /**
     * Reload the result matching the current query.
     * @public
     * @returns {Promise<void>}
     */
    refresh(): Promise<void>;
    /**
     * Single load path: abort previous request, load the current query,
     * protect against stale responses, then render.
     * @public
     * @returns {Promise<void>}
     */
    load(): Promise<void>;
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
    loadMore(): Promise<void>;
    /**
     * Apply a PageResult and render.
     * @param {PageResult} result
     */
    applyResult(result: PageResult): boolean;
    /**
     * Pick the data source based on configuration.
     */
    srcChanged(): Promise<void>;
    showPageSizeChanged(): void;
    showPageInputChanged(): void;
    responsiveChanged(): void;
    snapColumnsChanged(): void;
    selectableChanged(): void;
    singleSelectChanged(): void;
    searchPlaceholderChanged(): void;
    /**
     * Populate the page size select according to options. The current size is
     * included even when absent from the configured choices, so the control
     * can always represent the canonical query state.
     */
    populatePageSizes(): void;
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
    ensureTopbar(): HTMLDivElement;
    /**
     * Create (once) or remove the global search input based on the `searchable`
     * option. The control is kept stable across renders to avoid focus loss.
     */
    renderSearch(): void;
    /**
     * Whether filters are presented through the Filters panel and chips
     * instead of the filter row: `filterDisplay: "menu"` on a filterable grid,
     * in a browser with Popover. Older browsers keep the row, so filtering is
     * never lost to a presentation choice.
     * @plugin
     * @returns {Boolean}
     */
    hasFilterPanel(): boolean;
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
    showFilters(field?: string | null, anchor?: HTMLElement | null): boolean;
    /**
     * Commit the current search input value to the query. An empty value clears
     * the search; a non-empty value below `minSearchLength` is ignored so the
     * current results stay in place.
     * @returns {Promise<void>|undefined}
     */
    commitSearch(): Promise<void> | undefined;
    _connected(): Promise<void>;
    _disconnected(): void;
    /**
     * Route delegated core UI events to the matching handler. This overrides
     * BaseElement's generic routing because the host (not a cached control) is
     * now the listener target.
     * @param {Event} event
     * @returns {void}
     */
    handleEvent(event: Event): void;
    /**
     * A control is owned by this grid when it lives inside this host (not a
     * nested grid), so bubbled events from an inner grid never affect the outer
     * one.
     * @public
     * @plugin
     * @param {Element|null|undefined} element
     * @returns {Boolean}
     */
    ownsControl(element: Element | null | undefined): boolean;
    init(): Promise<void> | undefined;
    /**
     * Find a configured column by field before virtual columns are added.
     * @plugin
     * @param {String} field
     * @returns {Column|null}
     */
    getCol(field: string): Column | null;
    /**
     * @param {String} field
     * @param {String} prop
     * @returns {any}
     */
    getColProp(field: string, prop: string): any;
    /**
     * Update a configured column property before rebuilding the table.
     * @plugin
     * @param {String|Column} field A field, or a column (from `getColumns()` or
     * the configuration) targeted by its stable id.
     * @param {String} prop
     * @param {any} val
     */
    setColProp(field: string | Column, prop: string, val: any): void;
    /**
     * Stable structural identity of a column, used for the `data-column-id`
     * DOM convention shared by the core and the plugins.
     * @plugin
     * @param {Column} column
     * @returns {String}
     */
    getColumnId(column: Column): string;
    /**
     * Find a column by its stable structural id (`column.id ?? column.field`).
     * @plugin
     * @param {String} id
     * @returns {Column|null}
     */
    getColumnById(id: string): Column | null;
    /**
     * Configured columns that are currently visible.
     * @plugin
     */
    visibleColumns(): Column[];
    /**
     * Whether a column can be sorted: the grid-wide option must be on and the
     * column must not explicitly opt out with `sortable: false`.
     * @param {Column} column
     * @returns {Boolean}
     */
    isColumnSortable(column: Column): boolean;
    /**
     * Whether a column can be filtered: the grid-wide option must be on and the
     * column must not explicitly opt out with `filterable: false`.
     * @param {Column} column
     * @returns {Boolean}
     */
    isColumnFilterable(column: Column): boolean;
    hiddenColumns(): Column[];
    /**
     * Reconcile the rendered cells (header, filters and body) with the current
     * column visibility without rebuilding the DOM. Used whenever only the
     * visibility changed: showColumn/hideColumn and ResponsiveGrid adaptations.
     * The column list is rebuilt so plugin columns (ex: the responsive toggle)
     * reflect their fresh hidden state.
     * @public
     * @plugin
     */
    syncColumnVisibility(): void;
    /**
     * Queue one frozen-column geometry pass for the next frame.
     * @plugin
     */
    queueFrozenSync(): void;
    /**
     * Measure visible frozen columns and assign their logical sticky offsets.
     * @public
     */
    syncFrozenColumns(): void;
    oncolumnResized(): void;
    oncolumnReordered(): void;
    oncolumnVisibility(): void;
    /**
     * @public
     * @param {String|Column} field A field, or a column targeted by its id.
     * @param {Boolean} [render]
     */
    showColumn(field: string | Column, render?: boolean): void;
    /**
     * @public
     * @param {String|Column} field A field, or a column targeted by its id.
     * @param {Boolean} [render]
     */
    hideColumn(field: string | Column, render?: boolean): void;
    /**
     * Number of rendered columns of the current column list.
     * @plugin
     * @param {Boolean} visibleOnly
     * @returns {Number}
     */
    columnsLength(visibleOnly?: boolean): number;
    /**
     * Global configuration and renderTable
     * This should be called after your data has been loaded
     */
    configureUi(): this;
    /**
     * Resolve the stable key of a row.
     * @plugin
     * @param {Record<string, any>} row
     * @param {Number} [index] Fallback index (current page) when the row has no key
     * @returns {String}
     */
    resolveRowKey(row: Record<string, any>, index?: number): string;
    /**
     * Human-readable label of a row, used for accessible control names.
     * Resolved from `options.rowLabel` (field or function), falling back to
     * the row key, then the row index.
     * @public
     * @param {Record<string, any>} row
     * @param {Number} [index]
     * @returns {String}
     */
    getRowLabel(row: Record<string, any>, index?: number): string;
    /**
     * Whether a row is part of the current selection.
     * @public
     * @param {Record<string, any>} row
     * @param {Number} [index]
     * @returns {Boolean}
     */
    isRowSelected(row: Record<string, any>, index?: number): boolean;
    /**
     * Find the row of the current page matching a row key.
     * @param {String} rowKey
     * @returns {Record<string, any>|undefined}
     */
    findRowByKey(rowKey: string): Record<string, any> | undefined;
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
    updateRow(rowKey: string, patch: Record<string, any>): boolean;
    /**
     * Remove a row from the local dataset. Only applies when the data source
     * owns a mutable local collection (ArrayDataSource): the row is removed
     * from the source and the query is re-applied. With a remote data source
     * this returns false — refresh after a server-side deletion instead.
     * @public
     * @param {String} rowKey
     * @returns {Boolean} Whether the row was removed
     */
    removeRow(rowKey: string): boolean;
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
    getActionsForRow(row: Record<string, any>): Action[];
    /**
     * Snapshot of the current selection state.
     * @public
     * @returns {SelectionState}
     */
    getSelectionState(): SelectionState;
    /**
     * Select a row (single select keeps at most one key).
     * @public
     * @param {Record<string, any>} row
     * @param {Number} [index]
     */
    selectRow(row: Record<string, any>, index?: number): void;
    /**
     * Deselect a row.
     * @public
     * @param {Record<string, any>} row
     * @param {Number} [index]
     */
    deselectRow(row: Record<string, any>, index?: number): void;
    /**
     * Toggle the selection state of a row.
     * @public
     * @param {Record<string, any>} row
     * @param {Number} [index]
     */
    toggleRow(row: Record<string, any>, index?: number): void;
    /**
     * Select all visible rows (or everything when selectVisibleOnly is false).
     * @public
     */
    selectAll(): void;
    /**
     * Select every row matching the current search and filters, without fetching
     * off-page rows. Clears exclusions; does nothing in single-select mode.
     * @public
     */
    selectAllMatching(): void;
    /**
     * Reset the selection and refresh the UI.
     * @public
     */
    clearSelection(): void;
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
    getSelection(...keys: string[]): Array<any> | Object;
    /**
     * @public
     * @returns {Promise<void>|undefined}
     */
    getFirst(): Promise<void> | undefined;
    /**
     * @public
     * @returns {Promise<void>|undefined}
     */
    getLast(): Promise<void> | undefined;
    /**
     * @public
     * @returns {Promise<void>|undefined}
     */
    getPrev(): Promise<void> | undefined;
    /**
     * @public
     * @returns {Promise<void>|undefined}
     */
    getNext(): Promise<void> | undefined;
    /**
     * @returns {Promise<void>|undefined}
     */
    gotoPage(): Promise<void> | undefined;
    /**
     * This is the callback for the select control
     * @returns {Promise<void>|undefined}
     */
    changePerPage(): Promise<void> | undefined;
    /**
     * Sort direction of a column based on the current query.
     * @plugin
     * @param {String} field
     * @returns {"asc"|"desc"|null}
     */
    getColumnSortDirection(field: string): "asc" | "desc" | null;
    /**
     * Trigger sort based on the current header state.
     * @param {?Element} [baseCol] The column that was clicked or null to use current sort
     * @returns {Promise<void>|undefined}
     */
    sortData(baseCol?: Element | null): Promise<void> | undefined;
    /**
     * @public
     * @param {String} columnName
     * @returns {Promise<void>}
     */
    sortAsc(columnName: string): Promise<void>;
    /**
     * @public
     * @param {String} columnName
     * @returns {Promise<void>}
     */
    sortDesc(columnName: string): Promise<void>;
    /**
     * @public
     * @param {String} columnName
     * @returns {Promise<void>}
     */
    sortNone(columnName: string): Promise<void>;
    /**
     * Remove every column filter from the query. The rendered controls are
     * emptied and their pending typing dropped, so a late debounce cannot
     * restore a filter. A `renderFilterCell` control is one of them only with
     * an id starting with `dg-filter` and a `data-name` (see Column).
     * @public
     * @returns {Promise<void>}
     */
    clearFilters(): Promise<void>;
    /**
     * Set the global search and reload. The server decides which fields the
     * search covers; `ArrayDataSource` applies a generic scalar match.
     * @public
     * @param {String} search
     * @returns {Promise<void>}
     */
    setSearch(search: string): Promise<void>;
    /**
     * Clear the global search and reload.
     * @public
     * @returns {Promise<void>}
     */
    clearSearch(): Promise<void>;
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
    filterData(): Promise<void>;
    /**
     * Rebuild the header and footer after a structural change.
     * @plugin
     */
    renderTable(): void;
    /**
     * Give the table an accessible name: a real <caption> when options.caption
     * is set, otherwise propagate the host aria-labelledby / aria-label.
     */
    updateTableLabel(): void;
    /**
     * Create table header
     * - One row for the column headers
     * - One row for the filters
     */
    renderHeader(): void;
    renderFooter(): void;
    /**
     * Create the column headers based on the normalized column list.
     * The core creates the <th> and its structural attributes, then a column
     * renderHeaderCell (or the default renderer) fills it.
     * @param {HTMLTableSectionElement} thead
     */
    createColumnHeaders(thead: HTMLTableSectionElement): void;
    /**
     * Default header cell renderer for base columns.
     * @param {HTMLTableCellElement} th
     * @param {CellContext} ctx
     */
    renderDefaultHeaderCell(th: HTMLTableCellElement, ctx: CellContext): void;
    /**
     * @param {HTMLTableSectionElement} thead
     */
    createColumnFilters(thead: HTMLTableSectionElement): void;
    /**
     * Default filter cell renderer for base columns.
     * @param {HTMLTableCellElement} th
     * @param {Column} column
     * @param {HTMLTableCellElement} relatedTh
     */
    renderDefaultFilterCell(th: HTMLTableCellElement, column: Column, relatedTh: HTMLTableCellElement): void;
    /**
     * @param {Column} column
     * @param {HTMLElement} relatedTh The element naming the control: its header, or its label in the Filters panel
     * @returns {HTMLInputElement|HTMLSelectElement|HTMLDivElement}
     */
    createFilterElement(column: Column, relatedTh: HTMLElement): HTMLInputElement | HTMLSelectElement | HTMLDivElement;
    /**
     * Resolve the options of a select filter, directly consumable by the
     * <select>. Never derives from the currently loaded page: for a server
     * grid the options must come from meta.filters or an explicit list.
     * @public
     * @param {Column} column
     * @returns {Array<import("./data-source.js").FilterOption>}
     */
    getFilterOptions(column: Column): Array<import("./data-source.js").FilterOption>;
    /**
     * Rebuild the body from the currently loaded rows.
     * @plugin
     */
    renderBody(): void;
    /**
     * Default cell renderer for base columns (templates, transform, format).
     * Editable cells are marked for the EditableColumn plugin.
     * @plugin
     * @param {HTMLElement} td
     * @param {CellContext} ctx
     */
    renderDefaultCell(td: HTMLElement, ctx: CellContext): void;
    paginate(): void;
    /**
     * @public
     * @returns {number}
     */
    totalPages(): number;
    /**
     * Make sure the current page is still valid
     */
    fixPage(): this;
}
export { DataGrid };
export default DataGrid;
//# sourceMappingURL=data-grid.d.ts.map