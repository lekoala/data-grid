import { autoUpdate, reposition, repositionAt } from "@lekoala/floating";
import { isColumnFolded } from "../columns.js";
import BasePlugin from "../core/base-plugin.js";
import { commitColumnWidth, getColumnMinWidth, measureColumnContent } from "../utils/columnWidth.js";
import { styleControl } from "../utils/controlClasses.js";
import { moveColumn } from "../utils/moveColumn.js";
import { closePopover, supportsPopover } from "../utils/popover.js";
import randstr from "../utils/randstr.js";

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
        /** @type {HTMLSpanElement|null} Topbar Columns control: button + native select */
        this.control = null;
        /** @type {String|null} Field of the column the actions menu was opened for */
        this.field = null;
        /** @type {HTMLElement|{x: Number, y: Number}|null} Header button or pointer position */
        this.anchor = null;
        /** @type {Boolean} */
        this.keyboardOpen = false;
        /** @type {Map<HTMLElement, () => void>} */
        this.positioning = new Map();
        /** @type {Boolean} */
        this.menuFocusInside = false;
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
            surface.addEventListener("beforetoggle", this);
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
        const grid = this.grid;
        for (const th of grid.headerRow?.children ?? []) {
            const column = this.#columnOf(th);
            // Direct action first: the header button only appears for a
            // column that can do something its header, its filter or the
            // Columns control cannot. The right click still opens the menu.
            if (
                !column ||
                !this.#exclusiveActions(column, th).length ||
                th.querySelector(":scope > .dg-column-menu-toggle")
            ) {
                continue;
            }
            const toggle = grid.ownerDocument.createElement("button");
            toggle.type = "button";
            toggle.className = "dg-column-menu-toggle";
            toggle.setAttribute("popovertarget", menu.id);
            // "show" rather than the toggle default: activating another
            // column's button must not close the shared menu. The click
            // handler supplies toggle-to-close for the same button.
            toggle.setAttribute("popovertargetaction", "show");
            toggle.setAttribute("aria-expanded", "false");
            this.#labelToggle(toggle, column);
            th.classList.add("dg-has-menu");
            th.appendChild(toggle);
        }
    }

    /**
     * Add, refresh or remove the topbar Columns control. The native select
     * needs no Popover; the button does.
     */
    #renderControl() {
        const grid = this.grid;
        if (!grid.options.menu || !grid.isConnected) {
            this.control?.remove();
            this.control = null;
            return;
        }
        if (!this.control?.isConnected) {
            const doc = grid.ownerDocument;
            const control = doc.createElement("span");
            control.className = "dg-columns-control";
            const columnsMenu = this.#ensureMenus() && this.columnsMenu;
            control.classList.toggle("dg-no-popover", !columnsMenu);
            const button = doc.createElement("button");
            button.type = "button";
            button.className = "dg-columns-toggle";
            if (columnsMenu) {
                button.setAttribute("popovertarget", columnsMenu.id);
                button.setAttribute("aria-expanded", "false");
            } else {
                // Presentation only: without Popover it sizes the native
                // fallback on coarse pointers, but is not a control itself.
                button.setAttribute("aria-hidden", "true");
                button.tabIndex = -1;
            }
            styleControl(grid, button, "action");
            control.appendChild(button);
            const select = doc.createElement("select");
            select.multiple = true;
            select.className = "dg-columns-select";
            select.addEventListener("change", this);
            select.addEventListener("focus", this);
            select.addEventListener("pointerdown", this);
            styleControl(grid, select, "select");
            control.appendChild(select);
            const end = grid.ensureTopbar().querySelector(":scope > .dg-topbar-end");
            end?.appendChild(control);
            this.control = control;
        }
        this.#labelControl();
        this.#renderSelect();
    }

    #labelControl() {
        const label = this.grid.labels.columns;
        const button = /** @type {HTMLButtonElement|null|undefined} */ (
            this.control?.querySelector(".dg-columns-toggle")
        );
        if (button) {
            // An icon button: the label is its tooltip and its hidden text.
            const doc = this.grid.ownerDocument;
            const icon = doc.createElement("span");
            icon.className = "dg-control-icon";
            icon.setAttribute("aria-hidden", "true");
            const text = doc.createElement("span");
            text.className = "dg-visually-hidden";
            text.textContent = label;
            button.replaceChildren(icon, text);
            button.title = label;
        }
        this.control?.querySelector("select")?.setAttribute("aria-label", label);
        this.columnsMenu?.setAttribute("aria-label", label);
    }

    /**
     * The visibility choices: every base column, folded ones marked so the
     * user knows where they went.
     * @returns {{ field: String, label: String, visible: Boolean }[]}
     */
    #choices() {
        const grid = this.grid;
        return grid.options.columns
            .filter((column) => !column.attr && column.field)
            .map((column) => {
                const title = column.title || column.field || "";
                return {
                    field: column.field ?? "",
                    label: isColumnFolded(column)
                        ? grid.formatLabel(grid.labels.columnFolded, { column: title })
                        : title,
                    visible: !column.hidden,
                };
            });
    }

    /** Rebuild the native select options from the current column state. */
    #renderSelect() {
        const select = this.control?.querySelector("select");
        if (!select) {
            return;
        }
        const options = this.#choices().map(({ field, label, visible }) => {
            const option = this.grid.ownerDocument.createElement("option");
            option.value = field;
            option.textContent = label;
            option.selected = visible;
            return option;
        });
        select.replaceChildren(...options);
    }

    /**
     * Apply the native select: show what is selected, hide the rest. An
     * empty selection keeps the first column, since a grid always shows one.
     * @param {HTMLSelectElement} select
     */
    #applySelect(select) {
        const grid = this.grid;
        const wanted = new Set([...select.selectedOptions].map((option) => option.value));
        if (!wanted.size && select.options[0]) {
            wanted.add(select.options[0].value);
        }
        for (const { field, visible } of this.#choices()) {
            if (wanted.has(field) && !visible) {
                grid.showColumn(field);
            } else if (!wanted.has(field) && visible) {
                grid.hideColumn(field);
            }
        }
        this.#renderSelect();
    }

    /** Visibility changed (any API): keep both controls truthful. */
    oncolumnVisibility() {
        this.#renderSelect();
        // Update the open list in place: rebuilding it would drop the focus
        // of the checkbox the user just toggled.
        for (const { field, visible } of this.#choices()) {
            for (const input of this.columnsMenu?.querySelectorAll("input[data-name]") ?? []) {
                if (/** @type {HTMLInputElement} */ (input).dataset.name === field) {
                    /** @type {HTMLInputElement} */ (input).checked = visible;
                }
            }
        }
    }

    /**
     * Refresh the native select right before its picker opens: responsive
     * folding changes with the width and does not announce itself.
     * @param {Event} event
     */
    onfocus(event) {
        if (event.target instanceof HTMLSelectElement) {
            this.#renderSelect();
        }
    }

    /** @param {Event} event */
    onpointerdown(event) {
        this.onfocus(event);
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
     * @param {HTMLElement} toggle
     * @param {import("../data-grid.js").Column} column
     */
    #labelToggle(toggle, column) {
        const label = this.grid.formatLabel(this.grid.labels.columnActions, {
            column: column.title || column.field || "",
        });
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
                const button = /** @type {HTMLElement} */ (toggle);
                if (this.anchor === button && this.#isOpen(this.menu)) {
                    // popovertargetaction="show" cannot close the menu: same
                    // invoker toggling is the one transition driven here.
                    event.preventDefault();
                    closePopover(this.menu);
                    return;
                }
                // A keyboard activation reports detail 0: only then does the
                // focus move into the menu, a mouse opening keeps it here.
                this.#openColumnMenu(button, column.field ?? "", event.detail === 0, true);
            }
            return;
        }
        if (target.closest(".dg-columns-toggle")) {
            this.keyboardOpen = event.detail === 0;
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
        event.preventDefault();
        this.#openColumnMenu({ x: event.clientX, y: event.clientY }, column.field ?? "", false);
    }

    /**
     * @param {HTMLElement|null|undefined} surface
     * @returns {Boolean}
     */
    #isOpen(surface) {
        try {
            return Boolean(surface?.matches(":popover-open"));
        } catch {
            return false;
        }
    }

    /**
     * Open the shared actions menu for a new invoker, or move it while it is
     * already open. Never close and reopen synchronously: the browser coalesces
     * that pair and the open handler would keep the previous positioning.
     * @param {HTMLElement|{x: Number, y: Number}} anchor
     * @param {String} field
     * @param {Boolean} keyboardOpen
     * @param {Boolean} nativeOpen The invoker activation opens a closed menu after this click
     */
    #openColumnMenu(anchor, field, keyboardOpen, nativeOpen = false) {
        const menu = this.#ensureMenus();
        if (!menu) {
            return;
        }
        const previous = this.anchor instanceof HTMLElement && this.anchor !== anchor ? this.anchor : null;
        previous?.setAttribute("aria-expanded", "false");
        this.anchor = anchor;
        this.keyboardOpen = keyboardOpen;
        this.#renderMenu(field);
        if (this.#isOpen(menu)) {
            this.#positionSurface(menu);
            if (keyboardOpen) {
                this.keyboardOpen = false;
                /** @type {HTMLElement|null} */ (menu.querySelector("button:not(:disabled)"))?.focus();
            }
        } else if (!nativeOpen) {
            menu.showPopover();
        }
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
    }

    /**
     * @param {String} action
     */
    #run(action) {
        const grid = this.grid;
        const field = this.field;
        if (!field) {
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
        } else if (action === "filterColumn") {
            // The header button, or the header itself after a right click.
            const column = grid.getCol(field);
            if (grid.showFilters(field, anchor ?? (column ? this.#headerOf(column) : null))) {
                return;
            }
        } else if (action === "moveColumnLeft" || action === "moveColumnRight") {
            const column = grid.getCol(field);
            const target = column ? this.#moveTarget(column, action) : null;
            const refocus = anchor === grid.ownerDocument.activeElement;
            if (column && target && moveColumn(grid, grid.getColumnId(column), target)) {
                // The header was rebuilt: follow the moved column.
                if (refocus) {
                    /** @type {HTMLElement|null|undefined} */ (
                        this.#headerOf(column)?.querySelector(":scope > .dg-column-menu-toggle")
                    )?.focus();
                }
                return;
            }
        } else if (action === "fitColumn") {
            const column = grid.getCol(field);
            const th = column ? this.#headerOf(column) : null;
            if (column && th) {
                const width = measureColumnContent(grid, column, getColumnMinWidth(th), grid.scrollEl.clientWidth);
                if (width !== undefined) {
                    commitColumnWidth(grid, th, Math.round(width));
                }
            }
        } else if (action === "hideColumn" && this.#shownCount() > 1) {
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
        // The RTL contract is the dir attribute on the grid itself.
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
     * Position a surface against its current invoker and follow that invoker
     * while open. Any previous subscription is replaced first: a close and an
     * open can coalesce into a single open toggle.
     * @param {HTMLElement} surface
     */
    #positionSurface(surface) {
        this.positioning.get(surface)?.();
        this.positioning.delete(surface);
        const columns = surface === this.columnsMenu;
        const invoker = columns ? this.control?.querySelector(".dg-columns-toggle") : this.anchor;
        if (invoker instanceof HTMLElement) {
            invoker.setAttribute("aria-expanded", "true");
            const update = () => {
                if (!invoker.isConnected) {
                    closePopover(surface);
                    return false;
                }
                return reposition(invoker, surface, { placement: "bottom-end", distance: 2 });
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
    }

    /**
     * Remember whether the focus is inside the column menu before the browser
     * closes it: native focus restoration can otherwise move it back to the
     * first invoker before `toggle`, hiding the loss from the close repair.
     * @param {Event & { newState?: "open" | "closed" }} event
     */
    onbeforetoggle(event) {
        const menu = this.menu;
        if (menu && event.target === menu) {
            this.menuFocusInside = event.newState === "closed" && menu.contains(this.grid.ownerDocument.activeElement);
        }
    }

    /**
     * Position a surface as it opens and follow its anchor while open; move
     * the focus in on keyboard openings and repair it on closing.
     * @param {Event & { newState?: "open" | "closed" }} event
     */
    ontoggle(event) {
        const surface = /** @type {HTMLElement} */ (event.target);
        const columns = surface === this.columnsMenu;
        const invoker = columns ? this.control?.querySelector(".dg-columns-toggle") : this.anchor;
        if (event.newState !== "open") {
            this.positioning.get(surface)?.();
            this.positioning.delete(surface);
            if (invoker instanceof HTMLElement) {
                const toggle = invoker;
                toggle.setAttribute("aria-expanded", "false");
                // Repair the focus when it is lost or still inside the closed
                // surface, never when another element received it after the hide.
                const active = this.grid.ownerDocument.activeElement;
                const restoredInvoker =
                    active instanceof HTMLElement &&
                    active.classList.contains("dg-column-menu-toggle") &&
                    active.getAttribute("popovertarget") === surface.id;
                const lost =
                    active === null ||
                    active === this.grid.ownerDocument.body ||
                    surface.contains(active) ||
                    (surface === this.menu && this.menuFocusInside && restoredInvoker);
                if (toggle.isConnected && lost) {
                    toggle.focus();
                }
            }
            if (surface === this.menu) {
                this.menuFocusInside = false;
            }
            return;
        }
        this.#positionSurface(surface);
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
        if (target instanceof HTMLSelectElement && target === this.control?.querySelector("select")) {
            this.#applySelect(target);
            return;
        }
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
        } else if (this.#shownCount() <= 1) {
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
        for (const { field, label: text, visible } of this.#choices()) {
            const li = grid.ownerDocument.createElement("li");
            const label = grid.ownerDocument.createElement("label");
            const checkbox = grid.ownerDocument.createElement("input");
            checkbox.type = "checkbox";
            checkbox.dataset.name = field;
            styleControl(grid, checkbox, "check");
            checkbox.checked = visible;
            label.append(checkbox, text);
            li.appendChild(label);
            menu.appendChild(li);
        }
    }
}

export default ContextMenu;
