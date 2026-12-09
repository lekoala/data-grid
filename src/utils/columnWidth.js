import { dispatch } from "./dispatch.js";
import getTextWidth from "./getTextWidth.js";

/** Minimum usable width for every column, including its resize handle. */
export const MIN_COLUMN_WIDTH = 40;

/**
 * Read the sizing invariant rendered on a header cell.
 * @param {HTMLTableCellElement} th
 * @returns {number}
 */
export function getColumnMinWidth(th) {
    const renderedMin = Number.parseFloat(th.dataset.minWidth ?? "");
    return Math.max(MIN_COLUMN_WIDTH, Number.isFinite(renderedMin) ? renderedMin : 0);
}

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
export function measureColumnContent(grid, column, min, max) {
    // No usable room (closed dialog, inactive tab, zero-width container):
    // there is nothing to measure against, so the action stays unavailable
    // instead of committing the minimum width as a user choice.
    if (max <= 0 || !column.field || !grid.rows.length) {
        return;
    }
    const id = grid.getColumnId(column);
    const cells = /** @type {HTMLTableCellElement[]} */ ([
        ...(grid.tbody?.querySelectorAll(":scope > tr.dg-data-row:not([hidden]) > td[data-column-id]") ?? []),
    ]).filter((cell) => cell.getAttribute("data-column-id") === id);
    if (!cells.length) {
        return;
    }
    let width = 0;
    for (const td of cells) {
        // Some extra room keeps a spare space after the widest value.
        width = Math.max(width, getTextWidth(`${td.textContent}0000`, td, true));
    }
    return Math.max(min, Math.min(max, width));
}

/**
 * Commit a user-chosen width: the base column model holds it so later renders
 * derive the DOM width from the definition, then `columnResized` notifies
 * (SaveState persists it).
 * @param {import("../data-grid.js").default} grid
 * @param {HTMLTableCellElement} th
 * @param {number} width
 */
export function commitColumnWidth(grid, th, width) {
    if (!Number.isFinite(width)) {
        return;
    }
    th.setAttribute("width", String(width));
    const id = th.getAttribute("data-column-id");
    const column = grid.options.columns.find((c) => grid.getColumnId(c) === id);
    if (column) {
        column.width = width;
    }
    grid.queueFrozenSync();
    dispatch(grid, "columnResized", { id, col: th.getAttribute("field"), width: th.getAttribute("width") });
}
