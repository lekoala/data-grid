import DataGrid from "../data-grid.js";

const labels = {
    itemsPerPage: "Elemente pro Seite",
    gotoPage: "Zur Seite",
    gotoFirstPage: "Erste Seite",
    gotoPrevPage: "Vorherige Seite",
    gotoNextPage: "Nächste Seite",
    gotoLastPage: "Letzte Seite",
    pageRange: "{from}–{to} von {total}",
    pageStatus: "Seite {page} von {pages}",
    resultCount: "Gesamt: {count}",
    loadMore: "Mehr laden",
    loadedCount: "{count} von {total}",
    loadedCountUnknown: "Geladen: {count}",
    selectedCount: "Ausgewählt: {count}",
    selectAll: "Alle Zeilen auswählen",
    selectRow: "{row} auswählen",
    selectionActions: "Aktionen für Auswahl",
    selectAllResults: "Alle {total} auswählen",
    selectAllMatching: "Alle Treffer auswählen",
    allSelected: "Alles ausgewählt",
    allSelectedExcept: "Alles ausgewählt außer {count}",
    clearSelection: "Auswahl aufheben",
    toggleActions: "Zeilenaktionen anzeigen",
    showDetails: "Details für {row} anzeigen",
    hideDetails: "Details für {row} ausblenden",
    closeDialog: "Dialog schließen",
    showHiddenColumns: "Zusätzliche Spalten für {row} anzeigen",
    hideHiddenColumns: "Zusätzliche Spalten für {row} ausblenden",
    resizeColumn: "Spalte vergrößern",
    search: "Suchen",
    noData: "Keine Daten",
    noResults: 'Keine Ergebnisse für "{query}"',
    loading: "Wird geladen…",
    areYouSure: "Sind Sie sicher?",
    networkError: "Fehler beim Laden",
    booleanTrue: "Ja",
    booleanFalse: "Nein",
};

DataGrid.setLabels(labels);

export default labels;
