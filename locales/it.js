import DataGrid from "../data-grid.js";

const labels = {
    itemsPerPage: "Elementi per pagina",
    gotoPage: "Vai alla pagina",
    gotoFirstPage: "Prima pagina",
    gotoPrevPage: "Pagina precedente",
    gotoNextPage: "Pagina successiva",
    gotoLastPage: "Ultima pagina",
    pageRange: "{from}–{to} di {total}",
    pageStatus: "Pagina {page} di {pages}",
    resultCount: "Totale: {count}",
    loadMore: "Carica altri",
    loadedCount: "{count} di {total}",
    loadedCountUnknown: "Caricati: {count}",
    selectedCount: "Selezionati: {count}",
    selectAll: "Seleziona tutte le righe",
    selectRow: "Seleziona {row}",
    selectionActions: "Azioni sulla selezione",
    selectAllResults: "Seleziona tutti i {total}",
    selectAllMatching: "Seleziona tutti i risultati",
    allSelected: "Tutto selezionato",
    allSelectedExcept: "Tutto selezionato tranne {count}",
    clearSelection: "Cancella selezione",
    toggleActions: "Mostra le azioni della riga",
    showDetails: "Mostra i dettagli di {row}",
    hideDetails: "Nascondi i dettagli di {row}",
    closeDialog: "Chiudi la finestra di dialogo",
    showHiddenColumns: "Mostra colonne aggiuntive per {row}",
    hideHiddenColumns: "Nascondi colonne aggiuntive per {row}",
    resizeColumn: "Ridimensiona colonna",
    search: "Cerca",
    noData: "Nessun dato",
    noResults: 'Nessun risultato per "{query}"',
    loading: "Caricamento…",
    areYouSure: "Sei sicuro?",
    networkError: "Errore durante il caricamento",
    booleanTrue: "Sì",
    booleanFalse: "No",
};

DataGrid.setLabels(labels);

export default labels;
