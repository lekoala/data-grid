import DataGrid from "../data-grid.js";

const labels = {
    itemsPerPage: "Elementos por página",
    gotoPage: "Ir a la página",
    gotoFirstPage: "Primera página",
    gotoPrevPage: "Página anterior",
    gotoNextPage: "Página siguiente",
    gotoLastPage: "Última página",
    pageRange: "{from}–{to} de {total}",
    pageStatus: "Página {page} de {pages}",
    resultCount: "Total: {count}",
    loadMore: "Cargar más",
    loadedCount: "{count} de {total}",
    loadedCountUnknown: "Cargados: {count}",
    selectedCount: "Seleccionados: {count}",
    selectAll: "Seleccionar todas las filas",
    selectRow: "Seleccionar {row}",
    selectionActions: "Acciones de la selección",
    selectAllResults: "Seleccionar los {total}",
    selectAllMatching: "Seleccionar todos los resultados",
    allSelected: "Todo seleccionado",
    allSelectedExcept: "Todo seleccionado excepto {count}",
    clearSelection: "Borrar selección",
    toggleActions: "Mostrar acciones de fila",
    showDetails: "Mostrar detalles de {row}",
    hideDetails: "Ocultar detalles de {row}",
    closeDialog: "Cerrar el diálogo",
    showHiddenColumns: "Mostrar columnas adicionales de {row}",
    hideHiddenColumns: "Ocultar columnas adicionales de {row}",
    resizeColumn: "Redimensionar columna",
    search: "Buscar",
    noData: "Sin datos",
    noResults: 'Sin resultados para "{query}"',
    loading: "Cargando…",
    areYouSure: "¿Estás seguro?",
    networkError: "Error al cargar",
    booleanTrue: "Sí",
    booleanFalse: "No",
};

DataGrid.setLabels(labels);

export default labels;
