import BasePlugin from "../core/base-plugin.js";
export type Labels = import("../data-grid.js").Labels;
/**
 * Column menus. With `menu` on and Popover support, every data column header
 * gets an actions button, and a right click on a header opens the same menu
 * at the pointer. The menu only lists what the column can do in the current
 * state: sort (direct header sorting stays the primary interaction), clear
 * its active filter, hide it, and a Columns submenu toggling the visibility
 * of every column. Each item goes through the public grid API, so the
 * headers, the filter row and `grid.query` stay the single source of truth.
 *
 * Both surfaces are native `popover="auto"` lists: the browser owns the top
 * layer, light dismissal, Escape and the nesting of the Columns submenu under
 * its invoker; this plugin only fills and positions them. They are action
 * lists, not ARIA menus (Tab / Enter / Space / Escape), like the collapsed row
 * actions. Without Popover the headers stay as they are and the right click
 * keeps the browser's own context menu.
 */
declare class ContextMenu extends BasePlugin {
    #private;
    /** @type {HTMLUListElement|null} Column actions */
    menu: HTMLUListElement | null;
    /** @type {HTMLUListElement|null} Column visibility submenu */
    columnsMenu: HTMLUListElement | null;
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