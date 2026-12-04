import DataGrid from "../data-grid.js";

const labels = {
    itemsPerPage: "페이지당 항목 수",
    gotoPage: "페이지 이동",
    gotoFirstPage: "첫 페이지",
    gotoPrevPage: "이전 페이지",
    gotoNextPage: "다음 페이지",
    gotoLastPage: "마지막 페이지",
    pageRange: "{from}–{to} / {total}",
    pageStatus: "{page} / {pages} 페이지",
    resultCount: "합계: {count}",
    loadMore: "더 불러오기",
    loadedCount: "{count} / {total}개",
    loadedCountUnknown: "불러옴: {count}개",
    selectedCount: "선택됨: {count}",
    selectAll: "모든 행 선택",
    selectRow: "{row} 선택",
    selectionActions: "선택 항목 작업",
    selectAllResults: "{total}개 모두 선택",
    selectAllMatching: "일치하는 항목 모두 선택",
    allSelected: "모두 선택됨",
    allSelectedExcept: "{count}개를 제외하고 모두 선택됨",
    clearSelection: "선택 해제",
    toggleActions: "행 작업 표시",
    showDetails: "{row} 세부 정보 표시",
    hideDetails: "{row} 세부 정보 숨기기",
    closeDialog: "대화 상자 닫기",
    showHiddenColumns: "{row}의 추가 열 표시",
    hideHiddenColumns: "{row}의 추가 열 숨기기",
    resizeColumn: "열 너비 조정",
    search: "검색",
    noData: "데이터 없음",
    noResults: '"{query}"에 대한 결과 없음',
    loading: "로딩 중…",
    areYouSure: "확실합니까?",
    networkError: "불러오기 실패",
    booleanTrue: "예",
    booleanFalse: "아니오",
};

DataGrid.setLabels(labels);

export default labels;
