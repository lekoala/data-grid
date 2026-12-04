import BasePlugin from "../core/base-plugin.js";
import { measureColumnContent } from "../utils/columnWidth.js";

/**
 * Allows to resize columns
 */
class AutosizeColumn extends BasePlugin {
    /**
     * @param {import("../core/base-plugin.js").RenderContext} context
     */
    afterRender(context) {
        if (context !== "table" && context !== "body") {
            return;
        }
        const grid = this.grid;
        if (!grid.options.autosize) {
            return;
        }
        const availableWidth = grid.scrollEl.clientWidth;
        const colMaxWidth = Math.round((availableWidth / grid.columnsLength(true)) * 2);
        const columns = new Map();
        for (const column of grid.getColumns()) {
            columns.set(grid.getColumnId(column), column);
        }
        const ths = /** @type {NodeListOf<HTMLTableCellElement>} */ (
            grid.querySelectorAll("thead tr.dg-head-columns th[data-column-id]:not([hidden])")
        );
        let totalWidth = 0;
        for (const th of ths) {
            const column = columns.get(th.getAttribute("data-column-id") ?? "");
            if (!column) {
                continue;
            }
            const colAvailableWidth = Math.min(availableWidth - totalWidth, colMaxWidth);
            const w = this.computeSize(
                /** @type {HTMLTableCellElement} */ (th),
                column,
                Number.parseInt(th.dataset.minWidth ?? ""),
                colAvailableWidth,
            );
            totalWidth += Number(w) || 0;
        }
    }

    /**
     * Autosize col based on column data
     * @param {HTMLTableCellElement} th
     * @param {import("../data-grid.js").Column} column
     * @param {Number} min
     * @param {Number} max
     * @returns {Number|undefined}
     */
    computeSize(th, column, min, max) {
        const grid = this.grid;
        if (th.hasAttribute("width")) {
            const width = th.getAttribute("width");
            if (width !== null) {
                return Number(width);
            }
        }
        const width = measureColumnContent(grid, column, min, max);
        if (width === undefined) {
            return;
        }
        th.setAttribute("width", String(width));
        return width;
    }
}

export default AutosizeColumn;
