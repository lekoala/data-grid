/** Minimum usable width for every column, including its resize handle. */
export declare const MIN_COLUMN_WIDTH = 40;
/**
 * Read the sizing invariant rendered on a header cell.
 * @param {HTMLTableCellElement} th
 * @returns {number}
 */
export declare function getColumnMinWidth(th: HTMLTableCellElement): number;
/**
 * Width of the widest rendered cell of a column on the loaded page, clamped
 * to [min, max]: the rendered text reflects formatters, transforms and custom
 * renderers, and the td carries the real cell font. Other pages are out of
 * scope by design: this fits the loaded sample, not the whole dataset.
 * @param {import("../data-grid.js").default} grid
 * @param {import("../data-grid.js").Column} column
 * @param {number} min
 * @param {number} max
 * @returns {number|undefined} undefined when no cell is rendered
 */
export declare function measureColumnContent(grid: import("../data-grid.js").default, column: import("../data-grid.js").Column, min: number, max: number): number | undefined;
/**
 * Commit a user-chosen width: the base column model holds it so later renders
 * derive the DOM width from the definition, then `columnResized` notifies
 * (SaveState persists it).
 * @param {import("../data-grid.js").default} grid
 * @param {HTMLTableCellElement} th
 * @param {number} width
 */
export declare function commitColumnWidth(grid: import("../data-grid.js").default, th: HTMLTableCellElement, width: number): void;
//# sourceMappingURL=columnWidth.d.ts.map