import BasePlugin from "../core/base-plugin.js";
import { off, on } from "../utils/events.js";
import { moveColumn } from "../utils/moveColumn.js";

const DRAG_EVENTS = ["dragstart", "dragover", "drop"];

/**
 * Allows to move headers
 */
class DraggableHeaders extends BasePlugin {
    connected() {
        on(this.grid, DRAG_EVENTS, this);
    }

    disconnected() {
        off(this.grid, DRAG_EVENTS, this);
    }

    /**
     * @param {import("../core/base-plugin.js").RenderContext} context
     */
    afterRender(context) {
        if (context !== "table") {
            return;
        }
        const headers = /** @type {NodeListOf<HTMLTableCellElement>} */ (
            this.grid.querySelectorAll('thead tr.dg-head-columns th[data-column-id]:not([data-column-id^="$"])')
        );
        for (const th of headers) {
            th.draggable = Boolean(this.grid.options.reorder);
        }
    }

    /**
     * The header th that owns a delegated drag event, or null. Virtual
     * columns (ids starting with `$`) are pinned and never draggable.
     * @param {Event} event
     * @returns {HTMLTableCellElement|null}
     */
    #draggableHeader(event) {
        if (!this.grid.options.reorder) {
            return null;
        }
        const target = event.target;
        if (!(target instanceof Element) || !this.grid.ownsControl(target)) {
            return null;
        }
        return /** @type {HTMLTableCellElement|null} */ (
            target.closest('thead tr.dg-head-columns th[data-column-id]:not([data-column-id^="$"])')
        );
    }

    /**
     * @param {DragEvent} event
     */
    ondragstart(event) {
        const th = this.#draggableHeader(event);
        if (!th) {
            return;
        }
        this.grid.log("reorder col");
        const dt = event.dataTransfer;
        if (!dt) {
            return;
        }
        dt.effectAllowed = "move";
        dt.setData("text/plain", th.getAttribute("data-column-id") ?? "");
    }

    /**
     * @param {DragEvent} event
     */
    ondragover(event) {
        if (!this.#draggableHeader(event)) {
            return;
        }
        event.preventDefault();
        if (event.dataTransfer) {
            event.dataTransfer.dropEffect = "move";
        }
    }

    /**
     * @param {DragEvent} event
     */
    ondrop(event) {
        const target = this.#draggableHeader(event);
        if (!target) {
            return;
        }
        event.stopPropagation();
        const dt = event.dataTransfer;
        if (!dt) {
            return;
        }
        const draggedId = dt.getData("text/plain");
        const targetId = target.getAttribute("data-column-id") ?? "";
        if (!moveColumn(this.grid, draggedId, targetId)) {
            this.grid.log("reordered col stayed the same");
        }
    }
}

export default DraggableHeaders;
