import { dispatch } from "./dispatch.js";

/**
 * Move a base column to the position of another one, as a header drop does:
 * a column moved forward lands after the target, backward before it. Virtual
 * columns (ids starting with `$`) are pinned. Re-renders and emits
 * `columnReordered` only when something moved.
 * @param {import("../data-grid.js").default} grid
 * @param {String} columnId
 * @param {String} targetId
 * @returns {Boolean} whether the column moved
 */
export function moveColumn(grid, columnId, targetId) {
    if (!columnId || !targetId || columnId === targetId || columnId.startsWith("$") || targetId.startsWith("$")) {
        return false;
    }
    const cols = grid.options.columns;
    const from = cols.findIndex((c) => grid.getColumnId(c) === columnId);
    const to = cols.findIndex((c) => grid.getColumnId(c) === targetId);
    if (from === -1 || to === -1) {
        return false;
    }
    cols.splice(to, 0, ...cols.splice(from, 1));
    grid.renderTable();
    grid.renderBody();
    dispatch(grid, "columnReordered", { col: columnId, from, to });
    return true;
}
