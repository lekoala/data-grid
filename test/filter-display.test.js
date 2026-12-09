import { afterEach, beforeEach, expect, test } from "bun:test";
import DataGrid from "../data-grid.js";
import { ArrayDataSource } from "../src/data-source.js";
import { change, input } from "./helpers.js";

const grids = [];
/** @type {HTMLElement[]} */
let opened = [];

// Shared baseline from test/_setup-browser-env.js: restore it after each test
// instead of deleting the prototype methods for every later test file.
const baselinePopover = {
    show: HTMLElement.prototype.showPopover,
    hide: HTMLElement.prototype.hidePopover,
};

/** A toggle event as the browser fires it, with its new state. */
function toggleEvent(type, newState) {
    return Object.assign(new Event(type), { newState });
}

// The test DOM knows the popover attribute but not its methods: fire the
// toggle events the way the browser does (beforetoggle synchronously).
beforeEach(() => {
    opened = [];
    HTMLElement.prototype.showPopover = function () {
        opened.push(this);
        this.dispatchEvent(toggleEvent("beforetoggle", "open"));
        this.dispatchEvent(toggleEvent("toggle", "open"));
    };
    HTMLElement.prototype.hidePopover = function () {
        if (!opened.includes(this)) {
            return;
        }
        opened = opened.filter((surface) => surface !== this);
        this.dispatchEvent(toggleEvent("beforetoggle", "closed"));
        this.dispatchEvent(toggleEvent("toggle", "closed"));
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
    { id: 1, name: "Ada", status: "active", paid: true, amount: 10 },
    { id: 2, name: "Grace", status: "blocked", paid: false, amount: 20 },
    { id: 3, name: "Alan", status: "active", paid: true, amount: 30 },
];

async function makeGrid(options = {}) {
    DataGrid.unregisterPlugins();
    const grid = new DataGrid({
        columns: [
            { field: "name", title: "Name" },
            {
                field: "status",
                title: "Status",
                filterType: "select",
                filterList: [
                    { value: "active", text: "Active" },
                    { value: "blocked", text: "Blocked" },
                ],
            },
            { field: "paid", title: "Paid", filterType: "boolean" },
            { field: "amount", title: "Amount", filterType: "number" },
        ],
        dataSource: new ArrayDataSource(rows),
        filterable: true,
        filterDelay: 20,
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

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const filterRow = (grid) => grid.querySelector("tr.dg-head-filters");
const rowControl = (grid, field) => grid.querySelector(`tr.dg-head-filters [data-name="${field}"]`);
const panel = (grid) => grid.querySelector(".dg-filter-panel");
const panelControl = (grid, field) => panel(grid).querySelector(`[data-name="${field}"]`);
const panelLabels = (grid) => [...panel(grid).querySelectorAll("label")].map((label) => label.textContent);
const chips = (grid) => [...grid.querySelectorAll(".dg-filter-chip")].map((chip) => chip.textContent);
const filtersToggle = (grid) => grid.querySelector(".dg-filters-toggle");
const click = (el, detail = 1) => el.dispatchEvent(new MouseEvent("click", { bubbles: true, detail }));

test("the filter row stays the default: no Filters button, no chip for a filter it shows", async () => {
    const grid = await makeGrid({ initialQuery: { filters: { name: "a" } } });
    expect(filterRow(grid).hidden).toBe(false);
    expect(filtersToggle(grid)).toBeNull();
    expect(chips(grid)).toEqual([]);
    expect(grid.hasFilterPanel()).toBe(false);
    expect(grid.showFilters("name")).toBe(false);
    expect(panel(grid)).toBeNull();
});

test("row mode keeps chips for filters its visible controls cannot represent", async () => {
    class SelectColumn {
        extendColumns(columns) {
            columns.push({
                field: "kind",
                title: "Kind",
                filterType: "select",
                filterList: [{ value: "a", text: "Alpha" }],
            });
        }
    }
    DataGrid.unregisterPlugins();
    DataGrid.registerPlugins({ SelectColumn });
    const grid = new DataGrid({
        columns: [
            { field: "name", title: "Name" },
            {
                field: "status",
                title: "Status",
                filterType: "select",
                filterList: [{ value: "active", text: "Active" }],
            },
            { field: "state", title: "State", attr: "data-state" },
        ],
        dataSource: new ArrayDataSource(rows),
        filterable: true,
        initialQuery: {
            filters: {
                name: { operator: "empty" },
                status: { operator: "eq", value: "missing" },
                state: { operator: "contains", value: "x" },
                kind: { operator: "neq", value: "a" },
            },
        },
    });
    DataGrid.unregisterPlugins();
    grids.push(grid);
    document.body.appendChild(grid);
    await new Promise((resolve) => grid.addEventListener("connected", resolve, { once: true }));

    expect(rowControl(grid, "name").value).toBe("");
    expect(chips(grid)).toEqual(["Name: empty", "Status: missing", "State: x", "Kind: !=Alpha"]);
});

test("with the filter row, a hidden column's filter shows as a chip until it is visible again", async () => {
    const grid = await makeGrid({ initialQuery: { filters: { status: { operator: "eq", value: "active" } } } });
    grid.hideColumn("status");
    expect(chips(grid)).toEqual(["Status: Active"]);
    // Nothing to edit it with: a label, not a button.
    expect(grid.querySelector(".dg-filter-chip-label").tagName).toBe("SPAN");

    grid.showColumn("status");
    expect(chips(grid)).toEqual([]);

    grid.hideColumn("status");
    click(grid.querySelector(".dg-filter-chip-remove"));
    expect(grid.query.filters).toEqual({});
    expect(chips(grid)).toEqual([]);
    expect(rowControl(grid, "status").value).toBe("");
});

test("menu display hides the row and lists every active filter with readable values", async () => {
    const grid = await makeGrid({
        filterDisplay: "menu",
        initialQuery: {
            filters: {
                status: { operator: "eq", value: "blocked" },
                paid: { operator: "eq", value: true },
                amount: { operator: "gte", value: 15 },
            },
        },
    });
    expect(grid.hasFilterPanel()).toBe(true);
    expect(filterRow(grid).hidden).toBe(true);
    expect(filtersToggle(grid).textContent).toBe("Filters 3");
    expect(chips(grid)).toEqual(["Status: Blocked", "Paid: Yes", "Amount: >=15"]);
    expect(grid.querySelector(".dg-filter-chips").getAttribute("aria-label")).toBe("Active filters");
    expect(grid.querySelector(".dg-filter-chip-remove").getAttribute("aria-label")).toBe(
        "Remove filter Status: Blocked",
    );

    click(grid.querySelector('.dg-filter-chip-remove[data-name="paid"]'));
    expect(Object.keys(grid.query.filters)).toEqual(["status", "amount"]);
    expect(filtersToggle(grid).textContent).toBe("Filters 2");

    click(grid.querySelector(".dg-filters-clear"));
    expect(grid.query.filters).toEqual({});
    expect(chips(grid)).toEqual([]);
    expect(grid.querySelector(".dg-filter-chips")).toBeNull();
    expect(filtersToggle(grid).textContent).toBe("Filters");
});

test("select and boolean chips keep non-default operators visible", async () => {
    const grid = await makeGrid({
        filterDisplay: "menu",
        initialQuery: {
            filters: {
                status: { operator: "neq", value: "active" },
                paid: { operator: "neq", value: true },
            },
        },
    });
    expect(chips(grid)).toEqual(["Status: !=Active", "Paid: !=Yes"]);
});

test("the Filters button fills the panel from the query, before its native opening", async () => {
    const grid = await makeGrid({
        filterDisplay: "menu",
        columns: [
            { field: "name", title: "Name" },
            { field: "status", title: "Status", filterType: "select" },
            { field: "paid", title: "Paid", filterable: false },
            { field: "amount", title: "Amount", hidden: true },
            { field: "id", title: "Id", hidden: true },
        ],
        initialQuery: {
            filters: { status: { operator: "eq", value: "active" }, amount: { operator: "gt", value: 5 } },
        },
    });
    expect(panel(grid).id.startsWith("dg-filter")).toBe(false);
    expect(filtersToggle(grid).getAttribute("popovertarget")).toBe(panel(grid).id);

    click(filtersToggle(grid));
    // Hidden columns only when filtered; no custom filter cell, no opt-out.
    expect(panelLabels(grid)).toEqual(["Name", "Status", "Amount"]);
    expect(panelControl(grid, "status").value).toBe("active");
    expect(panelControl(grid, "amount").value).toBe(">5");
    const label = panel(grid).querySelector("label");
    expect(label.htmlFor).toBe(panelControl(grid, "name").id);
    expect(panelControl(grid, "name").getAttribute("aria-labelledby")).toBe(label.id);
});

test("string column definitions are normalized before the first response fills the panel", async () => {
    DataGrid.unregisterPlugins();
    const grid = new DataGrid({
        columns: ["name"],
        dataSource: new ArrayDataSource(rows),
        filterable: true,
        filterDisplay: "menu",
    });
    grids.push(grid);
    document.body.appendChild(grid);

    grid.showFilters("name");
    expect(panelLabels(grid)).toEqual(["name"]);
    expect(panelControl(grid, "name")).not.toBeNull();
});

test("a custom filter cell keeps the accessible row instead of the menu presentation", async () => {
    const grid = await makeGrid({
        filterDisplay: "menu",
        columns: [
            { field: "name", title: "Name" },
            {
                field: "status",
                title: "Status",
                renderFilterCell(th) {
                    const input = document.createElement("input");
                    input.id = "dg-filter-custom-status";
                    input.dataset.name = "status";
                    th.appendChild(input);
                },
            },
        ],
    });
    expect(grid.hasFilterPanel()).toBe(false);
    expect(filterRow(grid).hidden).toBe(false);
    expect(filtersToggle(grid)).toBeNull();
    expect(grid.querySelector("#dg-filter-custom-status")).not.toBeNull();
});

test("a plugin custom filter cell keeps the accessible row instead of the menu presentation", async () => {
    class CustomFilterColumns {
        constructor(grid) {
            this.grid = grid;
        }

        extendColumns(columns) {
            columns.push({
                field: "extra",
                title: "Extra",
                renderFilterCell(th) {
                    const input = document.createElement("input");
                    input.id = "dg-filter-plugin-extra";
                    input.dataset.name = "extra";
                    th.appendChild(input);
                },
            });
        }
    }
    DataGrid.unregisterPlugins();
    DataGrid.registerPlugins({ CustomFilterColumns });
    const grid = new DataGrid({
        columns: [{ field: "name", title: "Name" }],
        dataSource: new ArrayDataSource(rows),
        filterable: true,
        filterDisplay: "menu",
    });
    DataGrid.unregisterPlugins();
    grids.push(grid);
    document.body.appendChild(grid);
    await new Promise((resolve) => grid.addEventListener("connected", resolve, { once: true }));

    expect(grid.hasFilterPanel()).toBe(false);
    expect(filterRow(grid).hidden).toBe(false);
    expect(filtersToggle(grid)).toBeNull();
    expect(grid.querySelector("#dg-filter-plugin-extra")).not.toBeNull();
});

test("panel and chips resolve plugin columns from the rendered projection without extending them again", async () => {
    let extensions = 0;
    class ProjectedColumns {
        constructor(grid) {
            this.grid = grid;
        }

        extendColumns(columns) {
            extensions++;
            columns.push({
                field: "kind",
                title: "Kind",
                filterType: "select",
                filterList: [{ value: "a", text: "Alpha" }],
            });
        }
    }
    DataGrid.unregisterPlugins();
    DataGrid.registerPlugins({ ProjectedColumns });
    const grid = new DataGrid({
        columns: [{ field: "name", title: "Name" }],
        dataSource: new ArrayDataSource(rows),
        filterable: true,
        filterDisplay: "menu",
        initialQuery: { filters: { kind: { operator: "eq", value: "a" } } },
    });
    DataGrid.unregisterPlugins();
    grids.push(grid);
    document.body.appendChild(grid);
    await new Promise((resolve) => grid.addEventListener("connected", resolve, { once: true }));

    expect(chips(grid)).toEqual(["Kind: Alpha"]);
    const renderedExtensions = extensions;
    await grid.refresh();
    expect(extensions).toBe(renderedExtensions);
    grid.showFilters();
    expect(panelLabels(grid)).toEqual(["Name", "Kind"]);
    expect(extensions).toBe(renderedExtensions);
});

test("an early filter projection does not freeze inferred columns", async () => {
    class EarlyVirtualColumn {
        extendColumns(columns) {
            columns.push({
                id: "$early",
                virtual: true,
                position: "end",
                title: "",
                renderCell: () => "virtual",
            });
        }
    }
    DataGrid.unregisterPlugins();
    DataGrid.registerPlugins({ EarlyVirtualColumn });
    const grid = new DataGrid({
        columns: [],
        dataSource: new ArrayDataSource(rows),
        filterable: true,
        filterDisplay: "menu",
    });
    DataGrid.unregisterPlugins();
    grids.push(grid);
    document.body.appendChild(grid);
    grid.hasFilterPanel();
    await new Promise((resolve) => grid.addEventListener("connected", resolve, { once: true }));

    expect(grid.querySelector('thead th[data-column-id="name"]')).not.toBeNull();
    expect(grid.querySelector('tbody td[data-column-id="name"]')).not.toBeNull();
});

test("a custom filter control joins filterData() and clearFilters() only through the id contract", async () => {
    const grid = await makeGrid({
        columns: [
            {
                field: "name",
                title: "Name",
                renderFilterCell(th) {
                    const control = document.createElement("input");
                    control.id = "dg-filter-custom-name";
                    control.dataset.name = "name";
                    th.appendChild(control);
                },
            },
            {
                field: "status",
                title: "Status",
                renderFilterCell(th) {
                    const control = document.createElement("input");
                    control.className = "app-status";
                    th.appendChild(control);
                },
            },
        ],
    });
    const named = /** @type {HTMLInputElement} */ (grid.querySelector("#dg-filter-custom-name"));
    const owned = /** @type {HTMLInputElement} */ (grid.querySelector(".app-status"));
    named.value = "Ad";
    owned.value = "blocked";
    await grid.filterData();
    expect(grid.query.filters).toEqual({ name: { operator: "contains", value: "Ad" } });

    // The application-owned control applies its own filter and keeps its value.
    await grid.setQuery({ filters: { ...grid.query.filters, status: { operator: "eq", value: "blocked" } } });
    await grid.clearFilters();
    expect(grid.query.filters).toEqual({});
    expect(named.value).toBe("");
    expect(owned.value).toBe("blocked");
});

test("the menu presentation renders no filter row control: the panel builds them from the query", async () => {
    const grid = await makeGrid({ filterDisplay: "menu", initialQuery: { filters: { name: "Ad" } } });
    expect(filterRow(grid).hidden).toBe(true);
    expect(filterRow(grid).querySelector("[data-name]")).toBeNull();
    expect(grid.querySelectorAll('[data-name="name"]:is(input, select, .dg-multiselect)')).toHaveLength(0);

    grid.showFilters();
    expect(panelControl(grid, "name").value).toBe("Ad");
    expect(grid.querySelectorAll('input[data-name="name"]')).toHaveLength(1);
});

test("a panel control drives the query; the chips follow", async () => {
    const grid = await makeGrid({ filterDisplay: "menu", initialQuery: { filters: { name: "Ad" } } });
    grid.showFilters();
    input(panelControl(grid, "name"), "Al");
    await wait(60);
    expect(grid.query.filters).toEqual({ name: { operator: "contains", value: "Al" } });
    expect(chips(grid)).toEqual(["Name: Al"]);

    input(panelControl(grid, "name"), "");
    await wait(60);
    expect(grid.query.filters).toEqual({});

    panelControl(grid, "status").value = "blocked";
    change(panelControl(grid, "status"));
    expect(grid.query.filters).toEqual({ status: { operator: "eq", value: "blocked" } });
    expect(chips(grid)).toEqual(["Status: Blocked"]);
});

test("filterData() commits the rendered controls and keeps the filters without one", async () => {
    const grid = await makeGrid({
        filterDisplay: "menu",
        initialQuery: { filters: { name: "Ad", status: { operator: "neq", value: "blocked" } } },
    });
    const query = JSON.stringify(grid.query.filters);
    // The panel is closed: nothing is rendered, nothing is lost.
    await grid.filterData();
    expect(JSON.stringify(grid.query.filters)).toBe(query);

    // Only the open field is committed.
    grid.showFilters("name");
    panelControl(grid, "name").value = "Gr";
    await grid.filterData();
    expect(grid.query.filters).toEqual({
        name: { operator: "contains", value: "Gr" },
        status: { operator: "neq", value: "blocked" },
    });
    panelControl(grid, "name").value = "";
    await grid.filterData();
    expect(grid.query.filters).toEqual({ status: { operator: "neq", value: "blocked" } });
});

test("filterData() with the row keeps a filter that no control shows", async () => {
    const grid = await makeGrid({
        columns: [
            { field: "name", title: "Name" },
            { field: "status", title: "Status", filterable: false },
        ],
        initialQuery: { filters: { status: "active" } },
    });
    rowControl(grid, "name").value = "Al";
    await grid.filterData();
    expect(grid.query.filters).toEqual({
        name: { operator: "contains", value: "Al" },
        status: { operator: "contains", value: "active" },
    });
});

test("clearFilters() clears the query, the open panel and its pending typing", async () => {
    const grid = await makeGrid({
        filterDisplay: "menu",
        filterDelay: 30,
        initialQuery: { filters: { status: { operator: "eq", value: "active" } } },
    });
    grid.showFilters();
    input(panelControl(grid, "name"), "Gr");
    await grid.clearFilters();
    expect(grid.query.filters).toEqual({});
    expect(panelControl(grid, "name").value).toBe("");
    expect(panelControl(grid, "status").value).toBe("");
    expect(chips(grid)).toEqual([]);
    // The debounced typing never restores a filter.
    await wait(60);
    expect(grid.query.filters).toEqual({});

    // Panel closed: the query alone holds the filters.
    await grid.setQuery({ filters: { name: "a" } });
    panel(grid).hidePopover();
    await grid.clearFilters();
    expect(grid.query.filters).toEqual({});
});

test("closing the panel applies the pending typing, then releases its controls", async () => {
    const grid = await makeGrid({ filterDisplay: "menu", filterDelay: 5000 });
    grid.showFilters("name");
    expect(panelLabels(grid)).toEqual(["Name"]);
    input(panelControl(grid, "name"), "Gr");
    expect(grid.query.filters).toEqual({});
    panel(grid).hidePopover();
    expect(grid.query.filters).toEqual({ name: { operator: "contains", value: "Gr" } });
    expect(panel(grid).children.length).toBe(0);
    expect(chips(grid)).toEqual(["Name: Gr"]);
});

test("Escape in a panel field closes the panel but keeps the filter", async () => {
    const grid = await makeGrid({ filterDisplay: "menu", initialQuery: { filters: { name: "Ad" } } });
    grid.showFilters("name");
    const control = panelControl(grid, "name");
    control.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(control.value).toBe("Ad");
    expect(grid.query.filters).toEqual({ name: { operator: "contains", value: "Ad" } });

    // The row keeps its clearing Escape.
    grid.setAttribute("filter-display", "row");
    rowControl(grid, "name").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(grid.query.filters).toEqual({});
});

test("one filter opens on its own, focused; a pointer opening of every filter keeps the focus", async () => {
    const grid = await makeGrid({
        filterDisplay: "menu",
        initialQuery: { filters: { status: { operator: "eq", value: "active" } } },
    });
    click(grid.querySelector(".dg-filter-chip-label"));
    expect(panelLabels(grid)).toEqual(["Status"]);
    expect(document.activeElement).toBe(panelControl(grid, "status"));
    panel(grid).hidePopover();

    filtersToggle(grid).focus();
    click(filtersToggle(grid));
    grid.querySelector(".dg-filter-panel").showPopover();
    expect(document.activeElement).toBe(filtersToggle(grid));
    panel(grid).hidePopover();

    click(filtersToggle(grid), 0);
    panel(grid).showPopover();
    expect(document.activeElement).toBe(panelControl(grid, "name"));
});

test("removing chips keeps the focus in the group, then hands it to the Filters button", async () => {
    const grid = await makeGrid({
        filterDisplay: "menu",
        initialQuery: { filters: { name: "a", status: { operator: "eq", value: "active" } } },
    });
    const first = grid.querySelector('.dg-filter-chip-remove[data-name="name"]');
    first.focus();
    click(first);
    expect(document.activeElement.className).toBe("dg-filter-chip-remove");
    expect(document.activeElement.dataset.name).toBe("status");
    click(document.activeElement);
    expect(chips(grid)).toEqual([]);
    expect(document.activeElement).toBe(filtersToggle(grid));
});

test("switching the presentation at runtime keeps the query and swaps the chrome", async () => {
    const grid = await makeGrid({ initialQuery: { filters: { name: "a" } } });
    const query = JSON.stringify(grid.query);

    grid.setAttribute("filter-display", "menu");
    expect(filterRow(grid).hidden).toBe(true);
    expect(filtersToggle(grid)).not.toBeNull();
    expect(chips(grid)).toEqual(["Name: a"]);
    grid.showFilters("name");
    expect(opened).toContain(panel(grid));

    grid.setAttribute("filter-display", "row");
    expect(filterRow(grid).hidden).toBe(false);
    expect(filtersToggle(grid)).toBeNull();
    expect(chips(grid)).toEqual([]);
    expect(opened).not.toContain(panel(grid));
    expect(JSON.stringify(grid.query)).toBe(query);
});

test("without Popover the menu display keeps the filter row", async () => {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "popover");
    delete HTMLElement.prototype.popover;
    try {
        const grid = await makeGrid({ filterDisplay: "menu", initialQuery: { filters: { name: "a" } } });
        expect(grid.hasFilterPanel()).toBe(false);
        expect(filterRow(grid).hidden).toBe(false);
        expect(filtersToggle(grid)).toBeNull();
        expect(chips(grid)).toEqual([]);
    } finally {
        Object.defineProperty(HTMLElement.prototype, "popover", descriptor);
    }
});

test("removing an open panel releases it without committing pending typing", async () => {
    const grid = await makeGrid({ filterDisplay: "menu" });
    grid.showFilters("name");
    const surface = panel(grid);
    input(panelControl(grid, "name"), "Ada");

    grid.remove();
    await wait(0);
    expect(opened).not.toContain(surface);
    expect(surface.children).toHaveLength(0);
    await wait(50);
    expect(grid.query.filters?.name).toBeUndefined();

    document.body.appendChild(grid);
    await wait(50);
    grid.showFilters("name");
    expect(panelControl(grid, "name")).not.toBeNull();
});

test("a reconnected grid keeps one Filters button, one panel and one chips row", async () => {
    const grid = await makeGrid({ filterDisplay: "menu", initialQuery: { filters: { name: "a" } } });
    grid.showFilters();
    grid.remove();
    document.body.appendChild(grid);
    await wait(50);
    grid.renderTable();
    expect(grid.querySelectorAll(".dg-filters-toggle").length).toBe(1);
    expect(grid.querySelectorAll(".dg-filter-panel").length).toBe(1);
    expect(grid.querySelectorAll(".dg-filter-chips").length).toBe(1);
    expect(chips(grid)).toEqual(["Name: a"]);
});

test("a global filter collection keeps a state its control cannot show; an explicit edit replaces it", async () => {
    const grid = await makeGrid({
        initialQuery: { filters: { status: { operator: "neq", value: "active" } } },
    });
    const select = /** @type {HTMLSelectElement} */ (rowControl(grid, "status"));
    // The select can only show "Active" for `neq active`: it must not rewrite
    // the query when it was not the thing that changed.
    await grid.filterData();
    expect(grid.query.filters.status).toEqual({ operator: "neq", value: "active" });

    select.value = "blocked";
    change(select);
    expect(grid.query.filters.status).toEqual({ operator: "eq", value: "blocked" });
});

test("a chip is editable only when the panel can represent its filter", async () => {
    const grid = await makeGrid({
        filterDisplay: "menu",
        initialQuery: {
            filters: {
                name: { operator: "eq", value: "Ada" },
                status: { operator: "neq", value: "active" },
                ghost: { operator: "eq", value: "x" },
            },
        },
    });
    const label = (field) => grid.querySelector(`.dg-filter-chip[data-field="${field}"] .dg-filter-chip-label`);
    expect(label("name").tagName).toBe("BUTTON");
    // Not representable by a select, and no filterable column at all: both
    // stay removable, not editable.
    expect(label("status").tagName).toBe("SPAN");
    expect(label("ghost").tagName).toBe("SPAN");
    expect(grid.querySelectorAll(".dg-filter-chip .dg-filter-chip-remove")).toHaveLength(3);
});

test("opening a filter the panel has no control for opens nothing", async () => {
    const grid = await makeGrid({ filterDisplay: "menu" });
    opened.length = 0;
    expect(grid.showFilters("ghost")).toBe(false);
    expect(opened).not.toContain(panel(grid));
});

test("closing the panel applies every pending input as one query mutation", async () => {
    const grid = await makeGrid({ filterDisplay: "menu" });
    grid.showFilters();
    input(panelControl(grid, "name"), "Ada");
    input(panelControl(grid, "amount"), ">10");
    let events = 0;
    grid.addEventListener("querychange", () => events++);

    panel(grid).hidePopover();
    expect(events).toBe(1);
    expect(grid.query.filters.name).toEqual({ operator: "contains", value: "Ada" });
    expect(grid.query.filters.amount).toEqual({ operator: "gt", value: 10 });
    // The per-field debounces were dropped with the collected typing.
    await wait(60);
    expect(events).toBe(1);
});

test("a chip becomes editable when the response supplies the options its control lacked", async () => {
    /** @type {(value: any) => void} */
    let respond = () => {};
    let loads = 0;
    const grid = await makeGrid({
        filterDisplay: "menu",
        // A remote select has no filterList: its options can only come from
        // the response, so the chip starts without a representation.
        columns: [{ field: "status", title: "Status", filterType: "select" }],
        initialQuery: { filters: { status: { operator: "eq", value: "active" } } },
        dataSource: {
            load: () => {
                loads++;
                return loads === 1
                    ? Promise.resolve({ rows: [{ status: "active" }], total: 1 })
                    : new Promise((resolve) => (respond = resolve));
            },
        },
    });
    const label = () => grid.querySelector('.dg-filter-chip[data-field="status"] .dg-filter-chip-label');
    expect(grid.rows).toHaveLength(1);
    expect(label().tagName).toBe("SPAN");

    const refresh = grid.refresh();
    await wait(10);
    respond({
        rows: [{ status: "active" }],
        total: 1,
        meta: { filters: { status: [{ value: "active", text: "Active" }] } },
    });
    await refresh;
    // The same filter, now representable: no structural render happened.
    expect(label().tagName).toBe("BUTTON");
    click(label());
    expect(panelLabels(grid)).toEqual(["Status"]);
    expect(/** @type {HTMLSelectElement} */ (panelControl(grid, "status")).value).toBe("active");
});

test("with the filter row, a filter stays visible until its rendered select can show it", async () => {
    /** @type {(value: any) => void} */
    let respond = () => {};
    let loads = 0;
    const grid = await makeGrid({
        columns: [{ field: "status", title: "Status", filterType: "select" }],
        initialQuery: { filters: { status: { operator: "eq", value: "active" } } },
        dataSource: {
            load: () => {
                loads++;
                return loads === 1
                    ? Promise.resolve({ rows: [{ status: "active" }], total: 1 })
                    : new Promise((resolve) => (respond = resolve));
            },
        },
    });
    const chip = () => grid.querySelector('.dg-filter-chip[data-field="status"]');
    const select = () => /** @type {HTMLSelectElement} */ (rowControl(grid, "status"));
    // The select has no "active" option yet: the chip carries the filter.
    expect([...select().options].some((option) => option.value === "active")).toBe(false);
    expect(chip()).not.toBeNull();

    const refresh = grid.refresh();
    await wait(10);
    respond({
        rows: [{ status: "active" }],
        total: 1,
        meta: { filters: { status: [{ value: "active", text: "Active" }] } },
    });
    await refresh;
    // The response supplies the option, but the declared column's select was
    // not rebuilt: removing the chip now would hide the filter entirely.
    expect([...select().options].some((option) => option.value === "active")).toBe(false);
    expect(chip()).not.toBeNull();

    // A structural render rebuilds the select; the chip is then redundant.
    grid.renderTable();
    expect([...select().options].some((option) => option.value === "active")).toBe(true);
    expect(select().value).toBe("active");
    expect(chip()).toBeNull();
});
