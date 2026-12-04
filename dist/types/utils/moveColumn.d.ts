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
export declare function moveColumn(grid: import("../data-grid.js").default, columnId: string, targetId: string): boolean;
//# sourceMappingURL=moveColumn.d.ts.map