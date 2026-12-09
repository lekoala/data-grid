import { afterEach, beforeEach, expect, test } from "bun:test";
import DataGrid from "../data-grid.js";
import { ArrayDataSource } from "../src/data-source.js";
import ColumnResizer from "../src/plugins/column-resizer.js";
import ContextMenu from "../src/plugins/context-menu.js";
import SelectableRows from "../src/plugins/selectable-rows.js";
import { change } from "./helpers.js";

const grids = [];
/** @type {String[]} */
let opened = [];
/** @type {String[]} */
let closed = [];

// Shared baseline from test/_setup-browser-env.js: restore it after each test
// instead of deleting the prototype methods for every later test file.
const baselinePopover = {
    show: HTMLElement.prototype.showPopover,
    hide: HTMLElement.prototype.hidePopover,
};

// The test DOM knows the popover attribute but not its methods: record the
// requests, the browser owns the real behavior (see test/browser/ui.test.js).
beforeEach(() => {
    opened = [];
    closed = [];
    HTMLElement.prototype.showPopover = function () {
        opened.push(this.className);
    };
    HTMLElement.prototype.hidePopover = function () {
        closed.push(this.className);
    };
});

afterEach(() => {
    for (const grid of grids) {
        grid.remove();
    }
    grids.length = 0;
    HTMLElement.prototype.showPopover = baselinePopover.show;
    HTMLElement.prototype.hidePopover = baselinePopover.hide;
});

const rows = [
    { id: 1, first_name: "Ada", last_name: "Lovelace" },
    { id: 2, first_name: "Grace", last_name: "Hopper" },
];

async function makeGrid(options = {}, plugins = { ContextMenu, SelectableRows }) {
    DataGrid.unregisterPlugins();
    DataGrid.registerPlugins(plugins);
    const grid = new DataGrid({
        columns: [
            { field: "first_name", title: "First" },
            { field: "last_name", title: "Last" },
        ],
        dataSource: new ArrayDataSource(rows),
        menu: true,
        ...options,
    });
    grids.push(grid);
    document.body.appendChild(grid);
    await new Promise((resolve) => {
        grid.addEventListener("connected", resolve, { once: true });
        setTimeout(resolve, 2000);
    });
    return grid;
}

const header = (grid, field) => grid.querySelector(`thead tr.dg-head-columns th[field="${field}"]`);
const toggle = (grid, field) => header(grid, field).querySelector(".dg-column-menu-toggle");

/** Open the actions menu of a column, through its header right click. */
function openMenu(grid, field) {
    header(grid, field).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    return [...grid.querySelectorAll(".dg-column-menu button")].map(
        (button) =>
            button.dataset.action +
            (button.getAttribute("aria-pressed") === "true" ? "*" : "") +
            (button.disabled ? "!" : ""),
    );
}

function clickItem(grid, action) {
    grid.querySelector(`.dg-column-menu button[data-action="${action}"]`).dispatchEvent(
        new MouseEvent("click", { bubbles: true, detail: 1 }),
    );
}

test("without Popover the headers stay plain and the right click stays native", async () => {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "popover");
    delete HTMLElement.prototype.popover;
    try {
        const grid = await makeGrid();
        expect(grid.querySelector(".dg-column-menu-toggle")).toBeNull();
        expect(grid.querySelector(".dg-column-menu")).toBeNull();
        // The Columns list is optional floating UI: no Popover, no control.
        expect(grid.querySelector(".dg-columns-toggle")).toBeNull();
        const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
        header(grid, "first_name").dispatchEvent(event);
        expect(event.defaultPrevented).toBe(false);
    } finally {
        if (descriptor) {
            Object.defineProperty(HTMLElement.prototype, "popover", descriptor);
        }
    }
});

test("a header keeps one interaction: sorting, or the menu when the column offers more", async () => {
    const grid = await makeGrid({ selectable: true, sortable: true, filterable: true });
    // Sort, filter and hide all have a direct control: the header sorts.
    expect(grid.querySelector(".dg-column-menu-toggle")).toBeNull();
    expect(header(grid, "first_name").querySelectorAll("button")).toHaveLength(1);
    expect(header(grid, "first_name").querySelector(".dg-sort")).not.toBeNull();

    grid.setAttribute("reorder", "");
    const toggles = [...grid.querySelectorAll(".dg-column-menu-toggle")];
    expect(toggles.map((button) => button.closest("th").getAttribute("field"))).toEqual(["first_name", "last_name"]);
    // The sort button itself became the menu button: still one button, still
    // named by the title, the tooltip saying what it opens.
    expect(header(grid, "first_name").querySelectorAll("button")).toHaveLength(1);
    expect(header(grid, "first_name").querySelector(".dg-sort")).toBeNull();
    expect(toggles[0].textContent).toBe("First");
    expect(toggles[0].hasAttribute("aria-label")).toBe(false);
    expect(toggles[0].title).toBe("Actions for First");
    expect(toggles[0].getAttribute("popovertarget")).toBe(grid.querySelector(".dg-column-menu").id);
    // The native toggle action: activating another column's button closes
    // the shared menu first, a second activation opens it there.
    expect(toggles[0].hasAttribute("popovertargetaction")).toBe(false);
    expect(header(grid, "first_name").classList.contains("dg-has-menu")).toBe(true);
    // The button opens the same menu as the right click, and no longer sorts:
    // sorting moved into the menu.
    toggle(grid, "first_name").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    expect(grid.getPlugin("ContextMenu").columnId).toBe("first_name");
    expect(grid.query.sort ?? []).toEqual([]);
    clickItem(grid, "sortDescending");
    expect(header(grid, "first_name").getAttribute("aria-sort")).toBe("descending");

    grid.removeAttribute("reorder");
    expect(grid.querySelector(".dg-column-menu-toggle")).toBeNull();
    expect(header(grid, "first_name").querySelector(".dg-sort")).not.toBeNull();
    grid.setAttribute("resizable", "");
    expect(grid.querySelectorAll(".dg-column-menu-toggle")).toHaveLength(2);

    grid.options.menu = false;
    grid.renderTable();
    expect(grid.querySelector(".dg-column-menu-toggle")).toBeNull();
});

test("a header that does not sort wraps its title in the menu button, its resize handle outside", async () => {
    // The bundle's order: the resize handle is in the cell before the menu.
    const grid = await makeGrid({ sortable: false, resizable: true }, { ColumnResizer, ContextMenu });
    const th = header(grid, "first_name");
    const button = th.querySelector(":scope > .dg-column-menu-toggle");
    expect(button.textContent).toBe("First");
    expect(th.querySelectorAll("button")).toHaveLength(1);
    // Other plugins' chrome is not part of the title.
    expect(th.querySelector(":scope > .dg-resizer")).not.toBeNull();
    expect(button.querySelector(".dg-resizer")).toBeNull();
});

test("a header the application renders or fills with a control is never restructured", async () => {
    const grid = await makeGrid({
        reorder: true,
        columns: [
            {
                field: "first_name",
                title: "First",
                renderHeaderCell(th) {
                    const link = document.createElement("a");
                    link.href = "#first";
                    link.textContent = "First";
                    th.appendChild(link);
                },
            },
            { field: "last_name", title: "Last" },
        ],
    });
    const custom = header(grid, "first_name");
    expect(custom.querySelector(".dg-column-menu-toggle")).toBeNull();
    expect(custom.querySelector(":scope > a[href]")).not.toBeNull();
    expect(custom.classList.contains("dg-has-menu")).toBe(false);
    // The menu stays one right click away.
    expect(openMenu(grid, "first_name")).toContain("moveColumnRight");
    expect(toggle(grid, "last_name")).not.toBeNull();
});

test.each([false, true])(
    "a declarative title holding a link keeps it out of a header button (sortable: %p)",
    async (sortable) => {
        DataGrid.unregisterPlugins();
        DataGrid.registerPlugins({ ContextMenu });
        const grid = new DataGrid({ menu: true, reorder: true, sortable });
        grid.innerHTML = `<table><thead><tr>
        <th data-field="doc"><a href="#doc">Doc</a></th>
        <th data-field="status"><span class="status-label">Status</span></th>
    </tr></thead><tbody><tr><td>a</td><td>b</td></tr></tbody></table>`;
        grids.push(grid);
        document.body.appendChild(grid);
        await new Promise((resolve) => {
            grid.addEventListener("connected", resolve, { once: true });
            setTimeout(resolve, 2000);
        });
        const doc = grid.querySelector('th[data-column-id="doc"]');
        // Not even the sort button becomes a menu button around the link.
        expect(doc.querySelector(".dg-column-menu-toggle")).toBeNull();
        expect(doc.classList.contains("dg-has-menu")).toBe(false);
        expect(doc.querySelector("a[href]")).not.toBeNull();
        // A plain declarative title is wrapped, its markup kept.
        const status = grid.querySelector('th[data-column-id="status"] > .dg-column-menu-toggle');
        expect(status.querySelector(".dg-sort-label > .status-label")).not.toBeNull();
    },
);

test("move and fit replace the header drags, from the menu", async () => {
    const grid = await makeGrid({ reorder: true, resizable: true });
    const order = () => [...grid.headerRow.children].map((th) => th.getAttribute("field"));
    const reordered = [];
    grid.addEventListener("columnReordered", (event) => reordered.push(event.detail.col));
    expect(openMenu(grid, "first_name")).toEqual(["moveColumnLeft!", "moveColumnRight", "fitColumn", "hideColumn"]);

    clickItem(grid, "moveColumnRight");
    expect(order()).toEqual(["last_name", "first_name"]);
    expect(reordered).toEqual(["first_name"]);
    expect(openMenu(grid, "first_name")).toEqual(["moveColumnLeft", "moveColumnRight!", "fitColumn", "hideColumn"]);
    clickItem(grid, "moveColumnLeft");
    expect(order()).toEqual(["first_name", "last_name"]);

    // Right to left: left is the next column in the DOM.
    grid.setAttribute("dir", "rtl");
    expect(openMenu(grid, "first_name")).toEqual(["moveColumnLeft", "moveColumnRight!", "fitColumn", "hideColumn"]);
    clickItem(grid, "moveColumnLeft");
    expect(order()).toEqual(["last_name", "first_name"]);
    grid.setAttribute("dir", "ltr");

    const resized = [];
    grid.addEventListener("columnResized", (event) => resized.push(event.detail));
    // happy-dom reports a zero width: a zero-width grid is not fitted, so give
    // it room, like an on-screen table.
    Object.defineProperty(grid.scrollEl, "clientWidth", { value: 800, configurable: true });
    openMenu(grid, "last_name");
    clickItem(grid, "fitColumn");
    expect(resized).toHaveLength(1);
    expect(resized[0].col).toBe("last_name");
    expect(Number(header(grid, "last_name").getAttribute("width"))).toBeGreaterThan(0);
    // The model holds the width, so a later render keeps it.
    expect(grid.getCol("last_name").width).toBe(Number(resized[0].width));
});

test("without a filter row, filtering a column is a header action that opens the Filters panel", async () => {
    const grid = await makeGrid({
        filterable: true,
        filterDisplay: "menu",
        columns: [
            { field: "first_name", title: "First" },
            { field: "last_name", title: "Last", filterable: false },
        ],
    });
    const toggles = [...grid.querySelectorAll(".dg-column-menu-toggle")];
    expect(toggles.map((button) => button.closest("th").getAttribute("field"))).toEqual(["first_name"]);
    expect(openMenu(grid, "first_name")).toEqual(["filterColumn", "hideColumn"]);
    expect(openMenu(grid, "last_name")).toEqual(["hideColumn"]);

    // From the header button: the panel opens for that column, anchored there.
    toggle(grid, "first_name").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    opened.length = 0;
    clickItem(grid, "filterColumn");
    expect(opened).toEqual(["dg-filter-panel"]);
    const panel = grid.querySelector(".dg-filter-panel");
    expect([...panel.querySelectorAll("label")].map((label) => label.textContent)).toEqual(["First"]);

    // With the filter row the control is right there: no header action.
    grid.setAttribute("filter-display", "row");
    expect(grid.querySelector(".dg-column-menu-toggle")).toBeNull();
    expect(openMenu(grid, "first_name")).toEqual(["hideColumn"]);
});

test("the menu lists what the column can do in the current state", async () => {
    const grid = await makeGrid();
    expect(openMenu(grid, "first_name")).toEqual(["hideColumn"]);

    grid.setAttribute("sortable", "");
    grid.setAttribute("filterable", "");
    expect(openMenu(grid, "first_name")).toEqual(["sortAscending", "sortDescending", "hideColumn"]);

    await grid.setQuery({ sort: [{ field: "first_name", direction: "desc" }], filters: { first_name: "a" } });
    expect(openMenu(grid, "first_name")).toEqual([
        "sortAscending",
        "sortDescending*",
        "clearSort",
        "clearFilter",
        "hideColumn",
    ]);
    // Another column: its own state, not the sorted / filtered one.
    expect(openMenu(grid, "last_name")).toEqual(["sortAscending", "sortDescending", "hideColumn"]);

    grid.setColProp("last_name", "sortable", false);
    grid.setColProp("last_name", "filterable", false);
    expect(openMenu(grid, "last_name")).toEqual(["hideColumn"]);
});

test("menu items drive the query and the headers, filter row and visibility follow", async () => {
    const grid = await makeGrid({ sortable: true, filterable: true });
    await grid.setQuery({ filters: { last_name: "o" } });
    const filter = () => grid.querySelector('tr.dg-head-filters [data-name="last_name"]');
    expect(filter().value).toBe("o");

    openMenu(grid, "first_name");
    clickItem(grid, "sortDescending");
    expect(grid.query.sort).toEqual([{ field: "first_name", direction: "desc" }]);
    expect(header(grid, "first_name").getAttribute("aria-sort")).toBe("descending");
    expect(closed).toContain("dg-menu dg-column-menu");

    openMenu(grid, "first_name");
    clickItem(grid, "clearSort");
    expect(grid.query.sort).toEqual([]);
    expect(header(grid, "first_name").hasAttribute("aria-sort")).toBe(false);

    openMenu(grid, "last_name");
    clickItem(grid, "clearFilter");
    expect(grid.query.filters).toEqual({});
    expect(filter().value).toBe("");

    openMenu(grid, "last_name");
    clickItem(grid, "hideColumn");
    expect(grid.hiddenColumns().map((column) => column.field)).toEqual(["last_name"]);
    expect(header(grid, "last_name").hidden).toBe(true);

    // The last visible column cannot be hidden.
    expect(openMenu(grid, "first_name")).toContain("hideColumn!");
    clickItem(grid, "hideColumn");
    expect(grid.hiddenColumns()).toHaveLength(1);
});

test("the topbar Columns button opens a checkbox list", async () => {
    const grid = await makeGrid();
    const button = grid.querySelector("data-grid > .dg-topbar .dg-topbar-end > button.dg-columns-toggle");
    expect(button.textContent).toBe("Columns");
    expect(button.title).toBe("Columns");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("popovertarget")).toBe(grid.querySelector(".dg-columns-menu").id);

    // The list is filled when its button is used.
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    const boxes = () => [...grid.querySelectorAll(".dg-columns-menu input[data-name]")];
    expect(boxes().map((box) => box.checked)).toEqual([true, true]);
    boxes()[1].checked = false;
    change(boxes()[1]);
    expect(grid.hiddenColumns().map((column) => column.field)).toEqual(["last_name"]);
    // The last visible column stays.
    boxes()[0].checked = false;
    change(boxes()[0]);
    expect(boxes()[0].checked).toBe(true);
    expect(grid.hiddenColumns()).toHaveLength(1);
    // The open list follows a change made elsewhere.
    grid.showColumn("last_name");
    expect(boxes().map((box) => box.checked)).toEqual([true, true]);

    grid.options.menu = false;
    grid.renderTable();
    expect(grid.querySelector(".dg-columns-toggle")).toBeNull();
});

test("columns folded by the responsive layout are marked, never counted as hidden", async () => {
    const grid = await makeGrid();
    grid.setColProp("last_name", "responsiveHidden", true);
    grid.getPlugin("ContextMenu").renderColumnsMenu();
    grid.renderTable();
    grid.querySelector(".dg-columns-toggle").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    const items = [...grid.querySelectorAll(".dg-columns-menu label")];
    expect(items.map((label) => [label.textContent, label.querySelector("input").checked])).toEqual([
        ["First", true],
        ["Last (in details)", true],
    ]);
    // Folded is not hidden: hiding the only on-screen column is still allowed.
    expect(openMenu(grid, "first_name")).toEqual(["hideColumn"]);
});

test("a right click on a column header opens its menu, other header areas stay native", async () => {
    const grid = await makeGrid({ sortable: true, filterable: true });
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 10, clientY: 10 });
    header(grid, "last_name").dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(opened).toEqual(["dg-menu dg-column-menu"]);
    expect(grid.getPlugin("ContextMenu").columnId).toBe("last_name");

    const inFilter = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    grid.querySelector('tr.dg-head-filters [data-name="last_name"]').dispatchEvent(inFilter);
    expect(inFilter.defaultPrevented).toBe(false);

    // A live option read: no render is needed to stop the right click.
    grid.options.menu = false;
    const disabled = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    header(grid, "last_name").dispatchEvent(disabled);
    expect(disabled.defaultPrevented).toBe(false);
});

test("disconnecting removes both menus and a reconnect rebuilds them once", async () => {
    const grid = await makeGrid({ reorder: true });
    expect(grid.querySelectorAll(".dg-column-menu, .dg-columns-menu")).toHaveLength(2);
    const disconnected = new Promise((resolve) => grid.addEventListener("disconnected", resolve, { once: true }));
    grid.remove();
    await disconnected;
    expect(grid.querySelectorAll(".dg-column-menu, .dg-columns-menu")).toHaveLength(0);

    document.body.appendChild(grid);
    await new Promise((resolve) => setTimeout(resolve, 50));
    grid.renderTable();
    expect(grid.querySelectorAll(".dg-column-menu, .dg-columns-menu")).toHaveLength(2);
    expect(header(grid, "first_name").querySelectorAll(".dg-column-menu-toggle")).toHaveLength(1);
});

test("structural actions target the column id, not a shared field", async () => {
    const grid = await makeGrid({
        columns: [
            { id: "amount", field: "amount", title: "Amount" },
            { id: "amount-raw", field: "amount", title: "Raw" },
        ],
    });
    const byId = (id) => grid.querySelector(`thead th[data-column-id="${id}"]`);
    /** @type {any[]} */
    const events = [];
    grid.addEventListener("columnVisibility", (event) => events.push(event.detail));
    byId("amount-raw").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    expect(grid.getPlugin("ContextMenu").columnId).toBe("amount-raw");
    clickItem(grid, "hideColumn");

    expect(byId("amount").hasAttribute("hidden")).toBe(false);
    expect(byId("amount-raw").hasAttribute("hidden")).toBe(true);
    expect(grid.options.columns.find((column) => column.id === "amount-raw").hidden).toBe(true);
    // Consumers keep the field and gain the structural id.
    expect(events).toEqual([{ col: "amount", id: "amount-raw", visibility: "hidden" }]);
});

test("an action run from a focused menu item returns the focus to the column header", async () => {
    const grid = await makeGrid({ reorder: true });
    openMenu(grid, "first_name");
    const item = /** @type {HTMLButtonElement} */ (
        grid.querySelector('.dg-column-menu button[data-action="moveColumnRight"]')
    );
    item.focus();
    expect(document.activeElement).toBe(item);
    item.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));

    expect([...grid.headerRow.children].map((th) => th.getAttribute("field")).slice(0, 2)).toEqual([
        "last_name",
        "first_name",
    ]);
    expect(document.activeElement).toBe(toggle(grid, "first_name"));
});

test("a column the menu cannot act on keeps the native right click and opens nothing", async () => {
    class ExtraColumn {
        extendColumns(columns) {
            columns.push({ field: "extra", title: "Extra" });
        }
    }
    const grid = await makeGrid({ reorder: true }, { ContextMenu, ExtraColumn });
    const headerEl = grid.querySelector('thead th[data-column-id="extra"]');
    expect(headerEl).not.toBeNull();
    expect(headerEl.querySelector(".dg-column-menu-toggle")).toBeNull();

    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    headerEl.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(opened).toEqual([]);
});

test("the menu offers sorting only when the sort API would accept it", async () => {
    const grid = await makeGrid({
        sortable: true,
        reorder: true,
        columns: [
            { id: "amount", field: "amount", title: "Amount", sortable: false },
            { id: "amount-raw", field: "amount", title: "Raw", sortable: true },
        ],
    });
    // Sorting is a field operation: the API resolves the first column of the
    // field, which opted out. The menu must not offer what the API rejects.
    grid.querySelector('thead th[data-column-id="amount-raw"]').dispatchEvent(
        new MouseEvent("contextmenu", { bubbles: true, cancelable: true }),
    );
    expect(
        [...grid.querySelectorAll(".dg-column-menu button")].map(
            (button) =>
                button.dataset.action +
                (button.getAttribute("aria-pressed") === "true" ? "*" : "") +
                (button.disabled ? "!" : ""),
        ),
    ).toEqual(["moveColumnLeft", "moveColumnRight!", "hideColumn"]);
});
