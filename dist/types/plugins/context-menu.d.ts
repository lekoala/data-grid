import BasePlugin from "../core/base-plugin.js";
export type Labels = import("../data-grid.js").Labels;
/** @typedef {import("../data-grid.js").Labels} Labels */
/**
 * Column menus and the Columns control, two separate concerns:
 *
 * - column actions: with Popover support, a right click on a data column
 *   header opens its menu at the pointer. It lists what that column can do
 *   now: sort, filter it through the grid's Filters panel when there is no
 *   filter row, clear its active filter, move or fit it, hide it. A header
 *   keeps one interaction: a sort-only header sorts on click; a header with
 *   an action nothing else offers becomes the menu button, with a caret;
 * - column visibility: a Columns button in the topbar opening a checkbox
 *   list, on every pointer type.
 *
 * Every change goes through the public grid API, so the headers, the filter
 * row and `grid.query` stay the single source of truth. The popovers are
 * native `popover="auto"` lists: the browser owns the top layer, light
 * dismissal and Escape; this plugin fills and positions them. They are action
 * lists, not ARIA menus (Tab / Enter / Space / Escape), like the collapsed row
 * actions. Without Popover the headers keep sorting directly, there is no
 * Columns button, and the right click keeps the browser's own context menu.
 */
declare class ContextMenu extends BasePlugin {
    #private;
    /** @type {HTMLUListElement|null} Column actions */
    menu: HTMLUListElement | null;
    /** @type {HTMLUListElement|null} Column visibility list */
    columnsMenu: HTMLUListElement | null;
    /** @type {HTMLButtonElement|null} Topbar Columns button */
    control: HTMLButtonElement | null;
    /** @type {String|null} Field of the column the actions menu was opened for */
    field: string | null;
    /** @type {HTMLElement|null} Header button the actions menu was opened from, null after a right click */
    anchor: HTMLElement | null;
    /**
     * @param {import("../data-grid.js").default} grid
     */
    constructor(grid: import("../data-grid.js").default);
    connected(): void;
    disconnected(): void;
    /**
     * @returns {Boolean}
     */
    get enabled(): boolean;
    /**
     * The header is rebuilt by every table render: close a menu anchored to
     * a removed header and decorate the new data column headers.
     * @param {import("../core/base-plugin.js").RenderContext} context
     */
    afterRender(context: import("../core/base-plugin.js").RenderContext): void;
    /** Visibility changed (any API): keep both controls truthful. */
    oncolumnVisibility(): void;
    updateLabels(): void;
    /**
     * Header button: fill the menu before the button's native popover
     * activation toggles it. Menu item: run the matching grid API.
     * @param {MouseEvent} event
     */
    onclick(event: MouseEvent): void;
    /**
     * Right click on a column header: the same menu, at the pointer.
     * @param {MouseEvent} event
     */
    oncontextmenu(event: MouseEvent): void;
    /**
     * Column visibility checkboxes; the last visible column cannot be hidden.
     * @param {Event} event
     */
    onchange(event: Event): void;
    /**
     * Rebuild the visibility list from the current column state.
     */
    renderColumnsMenu(): void;
}
export default ContextMenu;
//# sourceMappingURL=context-menu.d.ts.map