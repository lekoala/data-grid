import DataGrid from "../data-grid.js";

const labels = {
    itemsPerPage: "Itens por página",
    gotoPage: "Ir para a página",
    gotoFirstPage: "Primeira página",
    gotoPrevPage: "Página anterior",
    gotoNextPage: "Página seguinte",
    gotoLastPage: "Última página",
    pageRange: "{from}–{to} de {total}",
    pageStatus: "Página {page} de {pages}",
    resultCount: "Total: {count}",
    loadMore: "Carregar mais",
    loadedCount: "{count} de {total}",
    loadedCountUnknown: "Carregados: {count}",
    selectedCount: "Selecionados: {count}",
    selectAll: "Selecionar todas as linhas",
    selectRow: "Selecionar {row}",
    selectionActions: "Ações da seleção",
    selectAllResults: "Selecionar todos os {total}",
    selectAllMatching: "Selecionar todos os resultados",
    allSelected: "Tudo selecionado",
    allSelectedExcept: "Tudo selecionado exceto {count}",
    clearSelection: "Limpar seleção",
    toggleActions: "Mostrar ações da linha",
    showDetails: "Mostrar detalhes de {row}",
    hideDetails: "Ocultar detalhes de {row}",
    closeDialog: "Fechar diálogo",
    showHiddenColumns: "Mostrar colunas adicionais de {row}",
    hideHiddenColumns: "Ocultar colunas adicionais de {row}",
    resizeColumn: "Redimensionar coluna",
    search: "Pesquisar",
    noData: "Sem dados",
    noResults: 'Sem resultados para "{query}"',
    loading: "A carregar…",
    areYouSure: "Tem a certeza?",
    networkError: "Erro ao carregar",
    booleanTrue: "Sim",
    booleanFalse: "Não",
};

DataGrid.setLabels(labels);

export default labels;
