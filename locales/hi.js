import DataGrid from "../data-grid.js";

const labels = {
    itemsPerPage: "प्रति पृष्ठ आइटम",
    gotoPage: "पृष्ठ पर जाएँ",
    gotoFirstPage: "पहला पृष्ठ",
    gotoPrevPage: "पिछला पृष्ठ",
    gotoNextPage: "अगला पृष्ठ",
    gotoLastPage: "अंतिम पृष्ठ",
    pageRange: "{from}–{to} / {total}",
    pageStatus: "पृष्ठ {page} / {pages}",
    resultCount: "कुल: {count}",
    loadMore: "और लोड करें",
    loadedCount: "{count} / {total}",
    loadedCountUnknown: "लोड किए गए: {count}",
    selectedCount: "चयनित: {count}",
    selectAll: "सभी पंक्तियाँ चुनें",
    selectRow: "{row} चुनें",
    selectionActions: "चयन पर कार्रवाइयाँ",
    selectAllResults: "सभी {total} चुनें",
    selectAllMatching: "सभी मेल खाते परिणाम चुनें",
    allSelected: "सभी चयनित",
    allSelectedExcept: "{count} को छोड़कर सभी चयनित",
    clearSelection: "चयन हटाएँ",
    toggleActions: "पंक्ति क्रियाएँ दिखाएँ",
    showDetails: "{row} का विवरण दिखाएँ",
    hideDetails: "{row} का विवरण छिपाएँ",
    closeDialog: "संवाद बंद करें",
    showHiddenColumns: "{row} के लिए अतिरिक्त कॉलम दिखाएँ",
    hideHiddenColumns: "{row} के लिए अतिरिक्त कॉलम छिपाएँ",
    resizeColumn: "कॉलम का आकार बदलें",
    search: "खोजें",
    noData: "कोई डेटा नहीं",
    noResults: '"{query}" के लिए कोई परिणाम नहीं',
    loading: "लोड हो रहा है…",
    areYouSure: "क्या आप सुनिश्चित हैं?",
    networkError: "लोड करने में त्रुटि",
    booleanTrue: "हाँ",
    booleanFalse: "नहीं",
};

DataGrid.setLabels(labels);

export default labels;
