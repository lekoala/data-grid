import DataGrid from "../data-grid.js";

const labels = {
    itemsPerPage: "1ページあたりの件数",
    gotoPage: "ページへ移動",
    gotoFirstPage: "最初のページ",
    gotoPrevPage: "前のページ",
    gotoNextPage: "次のページ",
    gotoLastPage: "最後のページ",
    pageRange: "{from}–{to} / {total} 件",
    pageStatus: "{page} / {pages} ページ",
    resultCount: "合計: {count}",
    loadMore: "さらに読み込む",
    loadedCount: "{count} / {total} 件",
    loadedCountUnknown: "読み込み済み: {count} 件",
    selectedCount: "選択中: {count} 件",
    selectAll: "すべての行を選択",
    selectRow: "{row} を選択",
    selectionActions: "選択項目の操作",
    selectAllResults: "{total} 件すべてを選択",
    selectAllMatching: "一致する項目をすべて選択",
    allSelected: "すべて選択済み",
    allSelectedExcept: "{count} 件を除いてすべて選択済み",
    clearSelection: "選択を解除",
    toggleActions: "行のアクションを表示",
    showDetails: "{row} の詳細を表示",
    hideDetails: "{row} の詳細を非表示",
    closeDialog: "ダイアログを閉じる",
    showHiddenColumns: "{row} の追加列を表示",
    hideHiddenColumns: "{row} の追加列を非表示",
    resizeColumn: "列の幅を変更",
    search: "検索",
    noData: "データがありません",
    noResults: '"{query}" に一致する結果がありません',
    loading: "読み込み中…",
    areYouSure: "よろしいですか？",
    networkError: "読み込みに失敗しました",
    booleanTrue: "はい",
    booleanFalse: "いいえ",
};

DataGrid.setLabels(labels);

export default labels;
