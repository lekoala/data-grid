import BasePlugin from "../core/base-plugin.js";
export type Labels = import("../data-grid.js").Labels;
/** @typedef {import("../data-grid.js").Labels} Labels */
/**
 * Column menus and the Columns control, two separate concerns:
 *
 * - column actions: with Popover support, every data column header gets a
 *   menu button (and a right click opens the same menu at the pointer). It
 *   lists what that column can do now: sort (direct header sorting stays the
 *   primary interaction), filter it through the grid's Filters panel when
 *   there is no filter row, clear its active filter, move or fit it, hide it;
 * - column visibility: a Columns control in the topbar. A fine pointer gets a
 *   button opening a checkbox list; a coarse pointer gets a native
 *   `<select multiple>`, which phones present as their own full-screen picker.
 *   CSS picks one by pointer type, so both stay in the DOM and in sync.
 *
 * Every change goes through the public grid API, so the headers, the filter
 * row and `grid.query` stay the single source of truth. The popovers are
 * native `popover="auto"` lists: the browser owns the top layer, light
 * dismissal and Escape; this plugin fills and positions them. They are action
 * lists, not ARIA menus (Tab / Enter / Space / Escape), like the collapsed row
 * actions. Without Popover there is no header button and the right click
 * keeps the browser's own context menu.
 */
declare class ContextMenu extends BasePlugin {
    #private;
    /** @type {HTMLUListElement|null} Column actions */
    menu: HTMLUListElement | null;
    /** @type {HTMLUListElement|null} Column visibility list */
    columnsMenu: HTMLUListElement | null;
    /** @type {HTMLSpanElement|null} Topbar Columns control: button + native select */
    control: HTMLSpanElement | null;
    /** @type {String|null} Field of the column the actions menu was opened for */
    field: string | null;
    /** @type {HTMLElement|{x: Number, y: Number}|null} Header button or pointer position */
    anchor: HTMLElement | {
        x: number;
        y: number;
    } | null;
    /** @type {Boolean} */
    keyboardOpen: boolean;
    /** @type {Map<HTMLElement, () => void>} */
    positioning: Map<HTMLElement, () => void>;
    /** @type {Boolean} */
    menuFocusInside: boolean;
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
    /**
     * Refresh the native select right before its picker opens: responsive
     * folding changes with the width and does not announce itself.
     * @param {Event} event
     */
    onfocus(event: Event): void;
    /** @param {Event} event */
    onpointerdown(event: Event): void;
    updateLabels(): void;
    /**
     * Header button: fill the menu before the button's native popover
     * activation opens it. Menu item: run the matching grid API.
     * @param {MouseEvent} event
     */
    onclick(event: MouseEvent): void;
    /**
     * Right click on a column header: the same menu, at the pointer.
     * @param {MouseEvent} event
     */
    oncontextmenu(event: MouseEvent): void;
    /**
     * Remember whether the focus is inside the column menu before the browser
     * closes it: native focus restoration can otherwise move it back to the
     * first invoker before `toggle`, hiding the loss from the close repair.
     * @param {Event & { newState?: "open" | "closed" }} event
     */
    onbeforetoggle(event: Event & {
        newState?: "open" | "closed";
    }): void;
    /**
     * Position a surface as it opens and follow its anchor while open; move
     * the focus in on keyboard openings and repair it on closing.
     * @param {Event & { newState?: "open" | "closed" }} event
     */
    ontoggle(event: Event & {
        newState?: "open" | "closed";
    }): void;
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