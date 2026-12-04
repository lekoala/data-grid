import DataGrid from "../data-grid.js";

const labels = {
    itemsPerPage: "عدد العناصر في الصفحة",
    gotoPage: "الانتقال إلى صفحة",
    gotoFirstPage: "الصفحة الأولى",
    gotoPrevPage: "الصفحة السابقة",
    gotoNextPage: "الصفحة التالية",
    gotoLastPage: "الصفحة الأخيرة",
    pageRange: "{from}–{to} من {total}",
    pageStatus: "صفحة {page} من {pages}",
    resultCount: "الإجمالي: {count}",
    loadMore: "تحميل المزيد",
    loadedCount: "{count} من {total}",
    loadedCountUnknown: "المحمّل: {count}",
    selectedCount: "المحدد: {count}",
    selectAll: "تحديد كل الصفوف",
    selectRow: "تحديد {row}",
    selectionActions: "إجراءات التحديد",
    selectAllResults: "تحديد كل النتائج ({total})",
    selectAllMatching: "تحديد كل النتائج المطابقة",
    allSelected: "تم تحديد الكل",
    allSelectedExcept: "تم تحديد الكل باستثناء {count}",
    clearSelection: "مسح التحديد",
    toggleActions: "إظهار إجراءات الصف",
    showDetails: "إظهار تفاصيل {row}",
    hideDetails: "إخفاء تفاصيل {row}",
    closeDialog: "إغلاق مربع الحوار",
    showHiddenColumns: "إظهار الأعمدة الإضافية لـ {row}",
    hideHiddenColumns: "إخفاء الأعمدة الإضافية لـ {row}",
    resizeColumn: "تغيير حجم العمود",
    search: "بحث",
    noData: "لا توجد بيانات",
    noResults: 'لا توجد نتائج لـ "{query}"',
    loading: "جارٍ التحميل…",
    areYouSure: "هل أنت متأكد؟",
    networkError: "خطأ في التحميل",
    booleanTrue: "نعم",
    booleanFalse: "لا",
};

DataGrid.setLabels(labels);

export default labels;
