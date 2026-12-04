import { afterEach, beforeEach, expect, test } from "bun:test";
import DataGrid from "../data-grid.js";
import { ArrayDataSource } from "../src/data-source.js";
import ContextMenu from "../src/plugins/context-menu.js";
import SelectableRows from "../src/plugins/selectable-rows.js";
import { change } from "./helpers.js";

const grids = [];
/** @type {String[]} */
let opened = [];
/** @type {String[]} */
let closed = [];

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
    Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
    Reflect.deleteProperty(HTMLElement.prototype, "hidePopover");
});

const rows = [
    { id: 1, first_name: "Ada", last_name: "Lovelace" },
    { id: 2, first_name: "Grace", last_name: "Hopper" },
];

async function makeGrid(options = {}) {
    DataGrid.unregisterPlugins();
    DataGrid.registerPlugins({ ContextMenu, SelectableRows });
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

/** Open the actions menu of a column as the header button does. */
function openMenu(grid, field) {
    toggle(grid, field).dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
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
        const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
        header(grid, "first_name").dispatchEvent(event);
        expect(event.defaultPrevented).toBe(false);
    } finally {
        if (descriptor) {
            Object.defineProperty(HTMLElement.prototype, "popover", descriptor);
        }
    }
});

test("only data columns get a named menu button, and the menu option toggles them", async () => {
    const grid = await makeGrid({ menu: false, selectable: true });
    expect(grid.querySelector(".dg-column-menu-toggle")).toBeNull();

    grid.setAttribute("menu", "");
    const toggles = [...grid.querySelectorAll(".dg-column-menu-toggle")];
    expect(toggles.map((button) => button.closest("th").getAttribute("field"))).toEqual(["first_name", "last_name"]);
    expect(toggles[0].getAttribute("aria-label")).toBe("Actions for First");
    expect(toggles[0].getAttribute("popovertarget")).toBe(grid.querySelector(".dg-column-menu").id);
    expect(header(grid, "first_name").classList.contains("dg-has-menu")).toBe(true);

    grid.removeAttribute("menu");
    expect(grid.querySelector(".dg-column-menu-toggle")).toBeNull();
});

test("the menu lists what the column can do in the current state", async () => {
    const grid = await makeGrid();
    expect(openMenu(grid, "first_name")).toEqual(["hideColumn", "columns"]);

    grid.setAttribute("sortable", "");
    grid.setAttribute("filterable", "");
    expect(openMenu(grid, "first_name")).toEqual(["sortAscending", "sortDescending", "hideColumn", "columns"]);

    await grid.setQuery({ sort: [{ field: "first_name", direction: "desc" }], filters: { first_name: "a" } });
    expect(openMenu(grid, "first_name")).toEqual([
        "sortAscending",
        "sortDescending*",
        "clearSort",
        "clearFilter",
        "hideColumn",
        "columns",
    ]);
    // Another column: its own state, not the sorted / filtered one.
    expect(openMenu(grid, "last_name")).toEqual(["sortAscending", "sortDescending", "hideColumn", "columns"]);

    grid.setColProp("last_name", "sortable", false);
    grid.setColProp("last_name", "filterable", false);
    expect(openMenu(grid, "last_name")).toEqual(["hideColumn", "columns"]);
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

test("the Columns submenu nests under its item and toggles visibility", async () => {
    const grid = await makeGrid();
    openMenu(grid, "first_name");
    const item = grid.querySelector('.dg-column-menu button[data-action="columns"]');
    const columnsMenu = grid.querySelector(".dg-columns-menu");
    // A native invoker inside the menu: the browser opens the submenu nested.
    expect(item.getAttribute("popovertarget")).toBe(columnsMenu.id);

    grid.getPlugin("ContextMenu").renderColumnsMenu();
    const boxes = () => [...columnsMenu.querySelectorAll("input[data-name]")];
    expect(boxes().map((box) => [box.dataset.name, box.checked])).toEqual([
        ["first_name", true],
        ["last_name", true],
    ]);
    boxes()[1].checked = false;
    change(boxes()[1]);
    expect(grid.hiddenColumns().map((column) => column.field)).toEqual(["last_name"]);
    boxes()[0].checked = false;
    change(boxes()[0]);
    expect(boxes()[0].checked).toBe(true);
    expect(grid.hiddenColumns()).toHaveLength(1);
    boxes()[1].checked = true;
    change(boxes()[1]);
    expect(grid.hiddenColumns()).toEqual([]);
});

test("a right click on a column header opens its menu, other header areas stay native", async () => {
    const grid = await makeGrid({ sortable: true, filterable: true });
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 10, clientY: 10 });
    header(grid, "last_name").dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(opened).toEqual(["dg-menu dg-column-menu"]);
    expect(grid.getPlugin("ContextMenu").field).toBe("last_name");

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
    const grid = await makeGrid();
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
