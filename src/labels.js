/**
 * Canonical default labels for DataGrid.
 * Single source of truth for the runtime defaults and the locale gate
 * (`scripts/check-locales.js`). Pure module: no DOM access on import.
 * @typedef {import("./data-grid.js").Labels} Labels
 */

/**
 * @type {Labels}
 */
export const DEFAULT_LABELS = {
    itemsPerPage: "Items per page",
    gotoPage: "Go to page",
    gotoFirstPage: "Go to first page",
    gotoPrevPage: "Go to previous page",
    gotoNextPage: "Go to next page",
    gotoLastPage: "Go to last page",
    pageRange: "{from}–{to} of {total}",
    pageStatus: "Page {page} of {pages}",
    resultCount: "Total: {count}",
    loadMore: "Load more",
    loadedCount: "{count} of {total}",
    loadedCountUnknown: "{count} loaded",
    selectedCount: "{count} selected",
    selectAll: "Select all rows",
    selectRow: "Select {row}",
    selectionActions: "Selection actions",
    selectAllResults: "Select all {total}",
    selectAllMatching: "Select all matching",
    allSelected: "All selected",
    allSelectedExcept: "All selected except {count}",
    clearSelection: "Clear selection",
    toggleActions: "Toggle row actions",
    showDetails: "Show details for {row}",
    hideDetails: "Hide details for {row}",
    closeDialog: "Close dialog",
    showHiddenColumns: "Show additional columns for {row}",
    hideHiddenColumns: "Hide additional columns for {row}",
    resizeColumn: "Resize column",
    columnActions: "Actions for {column}",
    sortAscending: "Sort ascending",
    sortDescending: "Sort descending",
    clearSort: "Clear sorting",
    clearFilter: "Clear filter",
    hideColumn: "Hide column",
    moveColumnLeft: "Move left",
    moveColumnRight: "Move right",
    fitColumn: "Fit to content",
    columns: "Columns",
    columnFolded: "{column} (in details)",
    search: "Search",
    noData: "No data",
    noResults: 'No results for "{query}"',
    loading: "Loading…",
    areYouSure: "Are you sure?",
    networkError: "Network response error",
    booleanTrue: "Yes",
    booleanFalse: "No",
};
