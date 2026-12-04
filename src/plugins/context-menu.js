import { autoUpdate, reposition, repositionAt } from "@lekoala/floating";
import BasePlugin from "../core/base-plugin.js";
import { styleControl } from "../utils/controlClasses.js";
import { supportsPopover } from "../utils/popover.js";
import randstr from "../utils/randstr.js";

/** @typedef {import("../data-grid.js").Labels} Labels */

/**
 * Close a popover that may already be closed: the first Popover
 * implementations threw on a closed one instead of ignoring the call.
 * @param {HTMLElement|null} surface
 */
function closePopover(surface) {
    try {
        surface?.hidePopover();
    } catch {
        // Already closed.
    }
}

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
class ContextMenu extends BasePlugin {
    /**
     * @param {import("../data-grid.js").default} grid
     */
    constructor(grid) {
        super(grid);
        /** @type {HTMLUListElement|null} Column actions */
        this.menu = null;
        /** @type {HTMLUListElement|null} Column visibility submenu */
        this.columnsMenu = null;
        /** @type {String|null} Field of the column the actions menu was opened for */
        this.field = null;
        /** @type {HTMLElement|{x: Number, y: Number}|null} Header button or pointer position */
        this.anchor = null;
        /** @type {Boolean} */
        this.keyboardOpen = false;
        /** @type {Map<HTMLElement, () => void>} */
        this.positioning = new Map();
    }

    connected() {
        if (supportsPopover()) {
            this.grid.addEventListener("contextmenu", this);
            this.grid.addEventListener("click", this);
        }
    }

    disconnected() {
        this.grid.removeEventListener("contextmenu", this);
        this.grid.removeEventListener("click", this);
        for (const stop of this.positioning.values()) {
            stop();
        }
        this.positioning.clear();
        this.menu?.remove();
        this.columnsMenu?.remove();
        this.menu = null;
        this.columnsMenu = null;
        this.field = null;
        this.anchor = null;
    }

    /**
     * @returns {Boolean}
     */
    get enabled() {
        return Boolean(this.grid.options.menu) && supportsPopover();
    }

    /**
     * Create both popover lists once, inside the grid so they inherit its
     * theme scope, and listen to their own events.
     * @returns {HTMLUListElement|null}
     */
    #ensureMenus() {
        if (this.menu || !this.grid.isConnected || !supportsPopover()) {
            return this.menu;
        }
        const doc = this.grid.ownerDocument;
        const menu = doc.createElement("ul");
        menu.id = randstr("dg-column-menu-");
        menu.className = "dg-menu dg-column-menu";
        menu.popover = "auto";
        const columnsMenu = doc.createElement("ul");
        columnsMenu.id = randstr("dg-columns-menu-");
        columnsMenu.className = "dg-menu dg-columns-menu";
        columnsMenu.popover = "auto";
        for (const surface of [menu, columnsMenu]) {
            surface.addEventListener("toggle", this);
            surface.addEventListener("change", this);
            this.grid.appendChild(surface);
        }
        this.menu = menu;
        this.columnsMenu = columnsMenu;
        return menu;
    }

    /**
     * The header is rebuilt by every table render: close a menu anchored to
     * a removed header and decorate the new data column headers.
     * @param {import("../core/base-plugin.js").RenderContext} context
     */
    afterRender(context) {
        if (context !== "table") {
            return;
        }
        if (this.anchor instanceof HTMLElement && !this.anchor.isConnected) {
            closePopover(this.menu);
        }
        if (!this.enabled) {
            closePopover(this.menu);
            return;
        }
        const menu = this.#ensureMenus();
        if (!menu) {
            return;
        }
        const grid = this.grid;
        for (const th of grid.headerRow?.children ?? []) {
            const column = this.#columnOf(th);
            if (!column || th.querySelector(":scope > .dg-column-menu-toggle")) {
                continue;
            }
            const toggle = grid.ownerDocument.createElement("button");
            toggle.type = "button";
            toggle.className = "dg-column-menu-toggle";
            toggle.setAttribute("popovertarget", menu.id);
            toggle.setAttribute("aria-expanded", "false");
            this.#labelToggle(toggle, column);
            th.classList.add("dg-has-menu");
            th.appendChild(toggle);
        }
    }

    updateLabels() {
        for (const toggle of this.grid.querySelectorAll(".dg-column-menu-toggle")) {
            const column = this.#columnOf(toggle.closest("th"));
            if (column && this.grid.ownsControl(toggle)) {
                this.#labelToggle(/** @type {HTMLElement} */ (toggle), column);
            }
        }
    }

    /**
     * @param {HTMLElement} toggle
     * @param {import("../data-grid.js").Column} column
     */
    #labelToggle(toggle, column) {
        const label = this.grid.formatLabel(this.grid.labels.columnActions, { column: column.title || column.field || "" });
        toggle.setAttribute("aria-label", label);
        toggle.title = label;
    }

    /**
     * The data column a header cell belongs to; virtual columns (selection,
     * actions, responsive toggle) have no column menu.
     * @param {Element|null} th
     * @returns {import("../data-grid.js").Column|null}
     */
    #columnOf(th) {
        const id = th?.getAttribute("data-column-id");
        const column = id ? this.grid.getColumnById(id) : null;
        return column && !column.virtual && column.field ? column : null;
    }

    /**
     * Header button: fill the menu before the button's native popover
     * activation opens it. Menu item: run the matching grid API.
     * @param {MouseEvent} event
     */
    onclick(event) {
        const target = event.target;
        if (!(target instanceof Element) || !this.grid.ownsControl(target)) {
            return;
        }
        const toggle = target.closest(".dg-column-menu-toggle");
        if (toggle) {
            const column = this.#columnOf(toggle.closest("th"));
            if (column) {
                this.anchor = /** @type {HTMLElement} */ (toggle);
                // A keyboard activation reports detail 0: only then does the
                // focus move into the menu, a mouse opening keeps it here.
                this.keyboardOpen = event.detail === 0;
                this.#renderMenu(column.field ?? "");
            }
            return;
        }
        const item = /** @type {HTMLButtonElement|null} */ (target.closest(".dg-column-menu button[data-action]"));
        if (item?.dataset.action === "columns") {
            this.keyboardOpen = event.detail === 0;
            this.renderColumnsMenu();
        } else if (item && !item.disabled) {
            this.#run(item.dataset.action ?? "");
        }
    }

    /**
     * Right click on a column header: the same menu, at the pointer.
     * @param {MouseEvent} event
     */
    oncontextmenu(event) {
        const target = event.target;
        if (!this.enabled || !(target instanceof Element) || !this.grid.ownsControl(target)) {
            return;
        }
        const column = this.#columnOf(target.closest("thead tr.dg-head-columns th"));
        const menu = this.#ensureMenus();
        if (!column || !menu) {
            return;
        }
        event.preventDefault();
        closePopover(menu);
        this.anchor = { x: event.clientX, y: event.clientY };
        this.keyboardOpen = false;
        this.#renderMenu(column.field ?? "");
        menu.showPopover();
    }

    /**
     * Fill the actions menu from the column capabilities and current state.
     * @param {String} field
     */
    #renderMenu(field) {
        const grid = this.grid;
        const menu = this.menu;
        const column = grid.getCol(field);
        if (!menu || !column) {
            return;
        }
        this.field = field;
        const labels = grid.labels;
        /** @type {HTMLLIElement[]} */
        const items = [];
        /**
         * @param {keyof Labels} action
         * @param {{ pressed?: Boolean, disabled?: Boolean, separated?: Boolean }} [state]
         */
        const add = (action, { pressed, disabled, separated } = {}) => {
            const li = grid.ownerDocument.createElement("li");
            const button = grid.ownerDocument.createElement("button");
            button.type = "button";
            button.dataset.action = action;
            button.textContent = labels[action];
            if (pressed !== undefined) {
                button.setAttribute("aria-pressed", String(pressed));
            }
            button.disabled = Boolean(disabled);
            if (separated && items.length) {
                li.className = "dg-menu-separated";
            }
            li.appendChild(button);
            items.push(li);
            return button;
        };
        if (grid.isColumnSortable(column)) {
            const direction = grid.getColumnSortDirection(field);
            add("sortAscending", { pressed: direction === "asc" });
            add("sortDescending", { pressed: direction === "desc" });
            if (direction) {
                add("clearSort");
            }
        }
        if (grid.isColumnFilterable(column) && grid.query.filters?.[field] !== undefined) {
            add("clearFilter", { separated: true });
        }
        add("hideColumn", { separated: true, disabled: grid.visibleColumns().length <= 1 });
        const columns = add("columns");
        if (this.columnsMenu) {
            columns.setAttribute("popovertarget", this.columnsMenu.id);
            columns.setAttribute("aria-expanded", "false");
        }
        menu.replaceChildren(...items);
    }

    /**
     * @param {String} action
     */
    #run(action) {
        const grid = this.grid;
        const field = this.field;
        if (!field || action === "columns") {
            return;
        }
        const anchor = this.anchor instanceof HTMLElement ? this.anchor : null;
        closePopover(this.menu);
        if (action === "sortAscending") {
            grid.sortAsc(field);
        } else if (action === "sortDescending") {
            grid.sortDesc(field);
        } else if (action === "clearSort") {
            grid.sortNone(field);
        } else if (action === "clearFilter") {
            const { [field]: _removed, ...filters } = grid.query.filters ?? {};
            grid.setQuery({ filters });
        } else if (action === "hideColumn" && grid.visibleColumns().length > 1) {
            const th = anchor?.closest("th");
            grid.hideColumn(field);
            // The header button disappears with its column: hand the focus to
            // the next visible column menu, or the previous one.
            if (th && anchor === grid.ownerDocument.activeElement) {
                this.#nearestToggle(th)?.focus();
            }
            return;
        }
        anchor?.focus();
    }

    /**
     * @param {Element} th
     * @returns {HTMLElement|null}
     */
    #nearestToggle(th) {
        /** @type {(cell: Element|null) => HTMLElement|null} */
        const toggleOf = (cell) =>
            cell && !cell.hasAttribute("hidden") ? cell.querySelector(":scope > .dg-column-menu-toggle") : null;
        for (const step of ["nextElementSibling", "previousElementSibling"]) {
            let cell = /** @type {Record<string, any>} */ (th)[step];
            while (cell) {
                const toggle = toggleOf(cell);
                if (toggle) {
                    return toggle;
                }
                cell = cell[step];
            }
        }
        return null;
    }

    /**
     * Position a surface as it opens and follow its anchor while open; move
     * the focus in on keyboard openings and repair it on closing.
     * @param {Event & { newState?: "open" | "closed" }} event
     */
    ontoggle(event) {
        const surface = /** @type {HTMLElement} */ (event.target);
        const columns = surface === this.columnsMenu;
        const invoker = columns ? this.menu?.querySelector("[data-action='columns']") : this.anchor;
        if (event.newState !== "open") {
            this.positioning.get(surface)?.();
            this.positioning.delete(surface);
            const toggle = columns ? invoker : this.anchor;
            if (toggle instanceof HTMLElement) {
                toggle.setAttribute("aria-expanded", "false");
                // Native restoration is not reliable for a nested popover:
                // repair the focus when it is lost or still inside the closed
                // surface, never when the user moved it elsewhere.
                const active = this.grid.ownerDocument.activeElement;
                const lost = active === null || active === this.grid.ownerDocument.body || surface.contains(active);
                if (toggle.isConnected && lost) {
                    toggle.focus();
                }
            }
            return;
        }
        if (invoker instanceof HTMLElement) {
            invoker.setAttribute("aria-expanded", "true");
            const rtl = getComputedStyle(this.grid).direction === "rtl";
            const placement = columns ? (rtl ? "left-start" : "right-start") : "bottom-end";
            const update = () => {
                if (!invoker.isConnected) {
                    closePopover(surface);
                    return false;
                }
                return reposition(invoker, surface, { placement, distance: columns ? 0 : 2 });
            };
            if (update()) {
                this.positioning.set(surface, autoUpdate(invoker, surface, update));
            }
        } else if (invoker && !(invoker instanceof Element)) {
            // Opened by a right click: down from the pointer, flipping above
            // when there is no room below, clamped inside the viewport.
            repositionAt(invoker.x, invoker.y, surface, {
                placement: "bottom-start",
                distance: 0,
                shift: true,
                shiftPadding: 0,
            });
        }
        if (this.keyboardOpen) {
            this.keyboardOpen = false;
            /** @type {HTMLElement|null} */ (surface.querySelector("button:not(:disabled), input"))?.focus();
        }
    }

    /**
     * Column visibility checkboxes; the last visible column cannot be hidden.
     * @param {Event} event
     */
    onchange(event) {
        const target = event.target;
        if (!(target instanceof HTMLInputElement) || !this.grid.ownsControl(target)) {
            return;
        }
        const field = target.dataset.name;
        if (!field || !target.closest(".dg-columns-menu")) {
            return;
        }
        const grid = this.grid;
        if (target.checked) {
            grid.showColumn(field);
        } else if (grid.visibleColumns().length <= 1) {
            target.checked = true;
        } else {
            grid.hideColumn(field);
        }
    }

    /**
     * Rebuild the visibility list from the current column state.
     */
    renderColumnsMenu() {
        const grid = this.grid;
        const menu = this.columnsMenu;
        if (!menu) {
            return;
        }
        menu.setAttribute("aria-label", grid.labels.columns);
        menu.replaceChildren();
        for (const col of grid.options.columns) {
            if (col.attr) {
                continue;
            }
            const li = grid.ownerDocument.createElement("li");
            const label = grid.ownerDocument.createElement("label");
            const checkbox = grid.ownerDocument.createElement("input");
            checkbox.type = "checkbox";
            checkbox.dataset.name = col.field ?? "";
            styleControl(grid, checkbox, "check");
            checkbox.checked = !col.hidden;
            label.append(checkbox, col.title ?? "");
            li.appendChild(label);
            menu.appendChild(li);
        }
    }
}

export default ContextMenu;
