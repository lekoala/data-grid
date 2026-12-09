import { isColumnFolded } from "../columns.js";
import BasePlugin from "../core/base-plugin.js";
import { commitColumnWidth, getColumnMinWidth, measureColumnContent } from "../utils/columnWidth.js";
import { setIconLabel, styleControl } from "../utils/controlClasses.js";
import { moveColumn } from "../utils/moveColumn.js";
import { closePopover, supportsPopover } from "../utils/popover.js";
import { anchorPopover, attachPopoverPositioning } from "../utils/positionPopover.js";
import randstr from "../utils/randstr.js";

/** @typedef {import("../data-grid.js").Labels} Labels */

/** Elements a header title may hold that a button must not wrap. */
const INTERACTIVE = "a[href], button, input, select, textarea, [tabindex], [contenteditable]";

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
class ContextMenu extends BasePlugin {
    /**
     * @param {import("../data-grid.js").default} grid
     */
    constructor(grid) {
        super(grid);
        /** @type {HTMLUListElement|null} Column actions */
        this.menu = null;
        /** @type {HTMLUListElement|null} Column visibility list */
        this.columnsMenu = null;
        /** @type {HTMLButtonElement|null} Topbar Columns button */
        this.control = null;
        /** @type {String|null} Stable id of the column the actions menu was opened for */
        this.columnId = null;
        /** @type {HTMLElement|null} Header button the actions menu was opened from, null after a right click */
        this.anchor = null;
    }

    connected() {
        if (supportsPopover()) {
            this.grid.addEventListener("contextmenu", this);
            this.grid.addEventListener("click", this);
        }
        this.grid.addEventListener("columnVisibility", this);
    }

    disconnected() {
        this.grid.removeEventListener("contextmenu", this);
        this.grid.removeEventListener("click", this);
        this.grid.removeEventListener("columnVisibility", this);
        this.control?.remove();
        this.control = null;
        this.menu?.remove();
        this.columnsMenu?.remove();
        this.menu = null;
        this.columnsMenu = null;
        this.columnId = null;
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
     * theme scope. The shared popover wiring positions them and handles the
     * focus; the plugin fills them and runs their actions.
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
            surface.addEventListener("change", this);
            this.grid.appendChild(surface);
        }
        attachPopoverPositioning(this.grid, {
            selector: ".dg-column-menu, .dg-columns-menu",
            placement: "bottom-end",
            distance: 2,
        });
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
        if (this.anchor && !this.anchor.isConnected) {
            closePopover(this.menu);
        }
        this.#renderControl();
        if (!this.enabled) {
            closePopover(this.menu);
            closePopover(this.columnsMenu);
            return;
        }
        const menu = this.#ensureMenus();
        if (!menu) {
            return;
        }
        for (const th of this.grid.headerRow?.children ?? []) {
            const column = this.#columnOf(th);
            // One interaction per header. Sorting alone stays the direct
            // header click; a column that can also do something its filter or
            // the Columns control cannot gets its header turned into the menu
            // button instead, sorting included. The right click opens the
            // menu on every data column.
            if (
                !column ||
                !this.#configuredColumn(this.grid.getColumnId(column)) ||
                !this.#exclusiveActions(column, th).length ||
                th.querySelector(":scope > .dg-column-menu-toggle")
            ) {
                continue;
            }
            const toggle = this.#headerButton(th, column);
            if (!toggle) {
                continue;
            }
            toggle.setAttribute("popovertarget", menu.id);
            toggle.setAttribute("aria-expanded", "false");
            // The surface is a popover list of actions, not an ARIA menu:
            // aria-controls identifies it without promising arrow-key
            // navigation the list does not implement.
            toggle.setAttribute("aria-controls", menu.id);
            this.#labelToggle(toggle, column);
            th.classList.add("dg-has-menu");
        }
    }

    /**
     * The header's own button, made the menu button: the sort button when
     * the column sorts (it then sorts through the menu), else a button
     * wrapping the title. Chrome other plugins added to the cell (the resize
     * handle) stays outside: it is not part of the title. A header the
     * application renders (`renderHeaderCell`) or whose title holds its own
     * control is never restructured: it gets no menu button, which would nest
     * interactive elements, and keeps the right click.
     * @param {Element} th
     * @param {import("../data-grid.js").Column} column
     * @returns {HTMLElement|null}
     */
    #headerButton(th, column) {
        if (column.renderHeaderCell) {
            return null;
        }
        const sort = /** @type {HTMLElement|null} */ (th.querySelector(":scope > .dg-sort"));
        const title = [...th.childNodes].filter(
            (node) => !(node instanceof Element && [...node.classList].some((name) => name.startsWith("dg-"))),
        );
        // The title sits in the sort button when the column sorts.
        const interactive = sort
            ? sort.querySelector(INTERACTIVE)
            : title.some(
                  (node) => node instanceof Element && (node.matches(INTERACTIVE) || node.querySelector(INTERACTIVE)),
              );
        if (interactive) {
            return null;
        }
        if (sort) {
            sort.classList.replace("dg-sort", "dg-column-menu-toggle");
            return sort;
        }
        const doc = this.grid.ownerDocument;
        const button = doc.createElement("button");
        button.type = "button";
        button.className = "dg-column-menu-toggle";
        const label = doc.createElement("span");
        label.className = "dg-sort-label";
        label.append(...title);
        button.appendChild(label);
        th.prepend(button);
        return button;
    }

    /** Add, refresh or remove the topbar Columns button. */
    #renderControl() {
        const grid = this.grid;
        const columnsMenu = this.enabled && grid.isConnected ? this.#ensureMenus() && this.columnsMenu : null;
        if (!columnsMenu) {
            this.control?.remove();
            this.control = null;
            return;
        }
        if (!this.control?.isConnected) {
            const button = grid.ownerDocument.createElement("button");
            button.type = "button";
            button.className = "dg-columns-toggle";
            button.setAttribute("popovertarget", columnsMenu.id);
            button.setAttribute("aria-expanded", "false");
            button.setAttribute("aria-controls", columnsMenu.id);
            styleControl(grid, button, "action");
            grid.ensureTopbar().querySelector(":scope > .dg-topbar-end")?.appendChild(button);
            this.control = button;
        }
        this.#labelControl();
    }

    #labelControl() {
        const label = this.grid.labels.columns;
        if (this.control) {
            setIconLabel(this.control, label);
        }
        this.columnsMenu?.setAttribute("aria-label", label);
    }

    /**
     * The visibility choices: every base column, folded ones marked so the
     * user knows where they went. The choice carries the column itself: two
     * columns may share one field, and only their id tells them apart.
     * @returns {{ id: String, column: import("../data-grid.js").Column, label: String, visible: Boolean }[]}
     */
    #choices() {
        const grid = this.grid;
        return grid.options.columns
            .filter((column) => !column.attr && column.field)
            .map((column) => {
                const title = column.title || column.field || "";
                return {
                    id: grid.getColumnId(column),
                    column,
                    label: isColumnFolded(column)
                        ? grid.formatLabel(grid.labels.columnFolded, { column: title })
                        : title,
                    visible: !column.hidden,
                };
            });
    }

    /** Visibility changed (any API): keep both controls truthful. */
    oncolumnVisibility() {
        // Update the open list in place: rebuilding it would drop the focus
        // of the checkbox the user just toggled.
        for (const { id, visible } of this.#choices()) {
            for (const input of this.columnsMenu?.querySelectorAll("input[data-name]") ?? []) {
                if (/** @type {HTMLInputElement} */ (input).dataset.name === id) {
                    /** @type {HTMLInputElement} */ (input).checked = visible;
                }
            }
        }
    }

    updateLabels() {
        this.#labelControl();
        for (const toggle of this.grid.querySelectorAll(".dg-column-menu-toggle")) {
            const column = this.#columnOf(toggle.closest("th"));
            if (column && this.grid.ownsControl(toggle)) {
                this.#labelToggle(/** @type {HTMLElement} */ (toggle), column);
            }
        }
    }

    /**
     * The title stays the button's name, so the column header keeps its own
     * name too; the tooltip tells what the button opens.
     * @param {HTMLElement} toggle
     * @param {import("../data-grid.js").Column} column
     */
    #labelToggle(toggle, column) {
        toggle.title = this.grid.formatLabel(this.grid.labels.columnActions, {
            column: column.title || column.field || "",
        });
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
     * activation toggles it. Menu item: run the matching grid API.
     * @param {MouseEvent} event
     */
    onclick(event) {
        // A live option change (menu: false in JS) must stop the actions at
        // once, like a render would.
        if (!this.enabled) {
            return;
        }
        const target = event.target;
        if (!(target instanceof Element) || !this.grid.ownsControl(target)) {
            return;
        }
        const toggle = /** @type {HTMLElement|null} */ (target.closest(".dg-column-menu-toggle"));
        if (toggle) {
            const column = this.#columnOf(toggle.closest("th"));
            if (column) {
                this.anchor = toggle;
                if (!this.#renderMenu(this.grid.getColumnId(column))) {
                    this.anchor = null;
                }
            }
            return;
        }
        if (target.closest(".dg-columns-toggle")) {
            this.renderColumnsMenu();
            return;
        }
        const item = /** @type {HTMLButtonElement|null} */ (target.closest(".dg-column-menu button[data-action]"));
        if (item && !item.disabled) {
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
        // Only intercept the native menu when a menu could actually be built:
        // a column the plugin cannot act on keeps the browser context menu
        // instead of opening the previous column's actions.
        const columnId = this.grid.getColumnId(column);
        this.anchor = null;
        if (!this.#renderMenu(columnId)) {
            return;
        }
        event.preventDefault();
        // An open menu moves to the pointer at once; a closed one opens there.
        if (!anchorPopover(menu, { x: event.clientX, y: event.clientY })) {
            menu.showPopover();
        }
    }

    /**
     * Fill the actions menu from the column capabilities and current state.
     * The menu remembers the column id: structural actions target that exact
     * column even when another one shares its field.
     * @param {String} columnId
     * @returns {Boolean} Whether the menu was rebuilt
     */
    #renderMenu(columnId) {
        const grid = this.grid;
        const column = this.#configuredColumn(columnId);
        const menu = this.menu;
        if (!menu || !column) {
            return false;
        }
        this.columnId = columnId;
        const field = column.field ?? "";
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
        // Sorting is a query operation identified by the field, not by one
        // column: resolve its capability the same way the sort API does, so a
        // menu never offers a sort the API would reject.
        const queryColumn = grid.getCol(field) ?? column;
        if (grid.isColumnSortable(queryColumn)) {
            const direction = grid.getColumnSortDirection(field);
            add("sortAscending", { pressed: direction === "asc" });
            add("sortDescending", { pressed: direction === "desc" });
            if (direction) {
                add("clearSort");
            }
        }
        if (grid.isColumnFilterable(queryColumn) && grid.query.filters?.[field] !== undefined) {
            add("clearFilter", { separated: true });
        }
        const th = this.#headerOf(column);
        let separated = true;
        for (const action of th ? this.#exclusiveActions(column, th) : []) {
            add(action, {
                separated,
                disabled: action.startsWith("moveColumn") && !this.#moveTarget(column, action),
            });
            separated = false;
        }
        add("hideColumn", { separated: true, disabled: this.#shownCount() <= 1 });
        menu.replaceChildren(...items);
        return true;
    }

    /**
     * The configured column with this stable id: structural actions (move,
     * fit, hide) mutate it, so it must be the object renders rebuild from,
     * not a projection copy. Two columns may share one field.
     * @param {String} id
     * @returns {import("../data-grid.js").Column|null}
     */
    #configuredColumn(id) {
        const grid = this.grid;
        return grid.options.columns.find((column) => grid.getColumnId(column) === id) ?? null;
    }

    /**
     * @param {String} action
     */
    #run(action) {
        const grid = this.grid;
        const column = this.columnId ? this.#configuredColumn(this.columnId) : null;
        if (!column) {
            return;
        }
        const field = column.field ?? "";
        const anchor = this.anchor;
        const doc = grid.ownerDocument;
        // Capture the intent before closing and mutating: hiding the header
        // already drops the focus, and a rerender replaces the button. A
        // keyboard opening puts the focus inside the menu, not on its anchor,
        // so the menu is part of the interaction just like the anchor.
        const active = doc.activeElement;
        const hadFocus = (anchor instanceof HTMLElement && anchor === active) || Boolean(this.menu?.contains(active));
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
        } else if (action === "filterColumn") {
            // The header button, or the header itself after a right click.
            if (grid.showFilters(field, anchor ?? this.#headerOf(column))) {
                return;
            }
        } else if (action === "moveColumnLeft" || action === "moveColumnRight") {
            const target = this.#moveTarget(column, action);
            if (target && moveColumn(grid, grid.getColumnId(column), target)) {
                // The header was rebuilt: follow the moved column.
                if (hadFocus) {
                    this.#focusColumn(grid.getColumnId(column));
                }
                return;
            }
        } else if (action === "fitColumn") {
            const th = this.#headerOf(column);
            if (th) {
                const width = measureColumnContent(grid, column, getColumnMinWidth(th), grid.scrollEl.clientWidth);
                if (width !== undefined) {
                    commitColumnWidth(grid, th, Math.round(width));
                }
            }
        } else if (action === "hideColumn" && this.#shownCount() > 1) {
            // Resolve the replacement before the cell is hidden: the hidden
            // header cannot report it.
            const next = this.#nearestToggle(this.#headerOf(column));
            grid.hideColumn(column);
            if (hadFocus) {
                next?.focus();
            }
            return;
        }
        if (hadFocus) {
            // After a right click there is no anchor: the column header itself
            // is the logical place the focus returns to.
            if (anchor?.isConnected) {
                anchor.focus();
            } else {
                this.#focusColumn(grid.getColumnId(column));
            }
        }
    }

    /**
     * Move the focus to the header control of a column after a rerender.
     * @param {String} id
     */
    #focusColumn(id) {
        const column = this.#configuredColumn(id);
        const th = column ? this.#headerOf(column) : null;
        /** @type {HTMLElement|null} */ (
            th?.querySelector(":scope > .dg-column-menu-toggle, :scope > .dg-sort")
        )?.focus();
    }

    /**
     * Actions with no direct equivalent elsewhere in the grid: they are what
     * justifies a header button. Filtering when no filter row shows the
     * column's control; moving replaces the header drag, fitting the resize
     * drag, for keyboard and touch users alike.
     * @param {import("../data-grid.js").Column} column
     * @param {Element} th
     * @returns {(keyof Labels)[]}
     */
    #exclusiveActions(column, th) {
        const options = this.grid.options;
        /** @type {(keyof Labels)[]} */
        const actions = [];
        if (this.grid.hasFilterPanel() && this.grid.isColumnFilterable(column) && !column.renderFilterCell) {
            actions.push("filterColumn");
        }
        if (options.reorder && !column.virtual) {
            actions.push("moveColumnLeft", "moveColumnRight");
        }
        if (options.resizable && !th.classList.contains("dg-not-resizable")) {
            actions.push("fitColumn");
        }
        return actions;
    }

    /**
     * @param {import("../data-grid.js").Column} column
     * @returns {HTMLTableCellElement|null}
     */
    #headerOf(column) {
        const id = this.grid.getColumnId(column);
        for (const th of this.grid.headerRow?.children ?? []) {
            if (th.getAttribute("data-column-id") === id) {
                return /** @type {HTMLTableCellElement} */ (th);
            }
        }
        return null;
    }

    /**
     * The visible data column a move would swap with, on the visual side the
     * action names: in a right-to-left grid, left is the next column.
     * @param {import("../data-grid.js").Column} column
     * @param {keyof Labels} action
     * @returns {String|null}
     */
    #moveTarget(column, action) {
        const headers = [...(this.grid.headerRow?.children ?? [])].filter(
            (th) => !th.hasAttribute("hidden") && this.#columnOf(th),
        );
        const index = headers.findIndex((th) => th.getAttribute("data-column-id") === this.grid.getColumnId(column));
        if (index === -1) {
            return null;
        }
        // The grid's `dir` attribute is the RTL contract (the core reflects
        // `options.dir` onto it on connect): read one authority, not the
        // option here and the attribute there.
        const rtl = this.grid.getAttribute("dir") === "rtl";
        const step = (action === "moveColumnLeft") !== rtl ? -1 : 1;
        return headers[index + step]?.getAttribute("data-column-id") ?? null;
    }

    /**
     * Columns the user has not hidden, folded ones included: the responsive
     * layout unfolds them as soon as the room exists.
     * @returns {Number}
     */
    #shownCount() {
        return this.#choices().filter((choice) => choice.visible).length;
    }

    /**
     * @param {Element|null} th
     * @returns {HTMLElement|null}
     */
    #nearestToggle(th) {
        if (!th) {
            return null;
        }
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
     * Column visibility checkboxes; the last visible column cannot be hidden.
     * @param {Event} event
     */
    onchange(event) {
        const target = event.target;
        if (!this.enabled || !(target instanceof HTMLInputElement) || !this.grid.ownsControl(target)) {
            return;
        }
        const id = target.dataset.name;
        const column = id ? this.#configuredColumn(id) : null;
        if (!column || !target.closest(".dg-columns-menu")) {
            return;
        }
        const grid = this.grid;
        if (target.checked) {
            grid.showColumn(column);
        } else if (this.#shownCount() <= 1) {
            target.checked = true;
        } else {
            grid.hideColumn(column);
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
        for (const { id, label: text, visible } of this.#choices()) {
            const li = grid.ownerDocument.createElement("li");
            const label = grid.ownerDocument.createElement("label");
            const checkbox = grid.ownerDocument.createElement("input");
            checkbox.type = "checkbox";
            checkbox.dataset.name = id;
            styleControl(grid, checkbox, "check");
            checkbox.checked = visible;
            label.append(checkbox, text);
            li.appendChild(label);
            menu.appendChild(li);
        }
    }
}

export default ContextMenu;
