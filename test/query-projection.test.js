import { afterEach, expect, test } from "bun:test";
import DataGrid from "../data-grid.js";
import { ArrayDataSource } from "../src/data-source.js";
import { input } from "./helpers.js";

const rows = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: `row${i}`, team: i % 2 ? "A" : "B" }));
const grids = [];

afterEach(() => {
    for (const grid of grids) {
        grid.remove();
    }
    grids.length = 0;
});

async function makeGrid(options = {}) {
    DataGrid.unregisterPlugins();
    const grid = new DataGrid({
        columns: [{ field: "name" }, { field: "team", filterType: "select" }],
        dataSource: new ArrayDataSource(rows),
        sortable: true,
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

const sortOf = (grid) => [...grid.headerRow.children].map((th) => th.getAttribute("aria-sort"));
const control = (grid, field) => grid.querySelector(`tr.dg-head-filters [data-name="${field}"]`);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("the headers follow the query sort, whichever API changed it", async () => {
    const grid = await makeGrid();
    await grid.sortDesc("team");
    expect(sortOf(grid)).toEqual([null, "descending"]);
    await grid.setQuery({ sort: [{ field: "name", direction: "asc" }] });
    expect(sortOf(grid)).toEqual(["ascending", null]);
    await grid.resetQuery();
    expect(sortOf(grid)).toEqual([null, null]);
});

test("filter controls follow filters set through the query", async () => {
    const grid = await makeGrid();
    await grid.setQuery({ filters: { name: "row1", team: { operator: "eq", value: "A" } } });
    expect(control(grid, "name").value).toBe("row1");
    expect(control(grid, "team").value).toBe("A");

    await grid.setQuery({ filters: { team: { operator: "eq", value: "A" } } });
    expect(control(grid, "name").value).toBe("");
    expect(control(grid, "team").value).toBe("A");

    await grid.resetQuery();
    expect(control(grid, "team").value).toBe("");
});

test("text being typed survives unrelated query changes, a newer filter wins over it", async () => {
    const grid = await makeGrid();
    // Pending debounce: the query does not hold the typed text yet.
    input(control(grid, "name"), "row2");
    await grid.setQuery({ page: 2 });
    expect(control(grid, "name").value).toBe("row2");
    await wait(60);
    expect(grid.query.filters).toEqual({ name: { operator: "contains", value: "row2" } });
    expect(control(grid, "name").value).toBe("row2");

    // A filter changed elsewhere while new text waits: the query wins and the
    // stale debounce does not restore the typed text.
    input(control(grid, "name"), "row3");
    await grid.setQuery({ filters: {} });
    expect(control(grid, "name").value).toBe("");
    await wait(60);
    expect(grid.query.filters).toEqual({});
});

test("the search input follows query.search, whichever API changed it", async () => {
    const grid = await makeGrid({ searchable: true });
    await grid.setQuery({ search: "row1" });
    expect(grid.searchInput.value).toBe("row1");

    await grid.setSearch("row2");
    expect(grid.searchInput.value).toBe("row2");

    await grid.clearSearch();
    expect(grid.searchInput.value).toBe("");

    await grid.setSearch("row3");
    await grid.resetQuery();
    expect(grid.searchInput.value).toBe("");
});

test("a sort change does not overwrite a search being typed", async () => {
    const grid = await makeGrid({ searchable: true, searchDelay: 20 });
    input(grid.searchInput, "row2");
    await grid.sortAsc("name");
    expect(grid.searchInput.value).toBe("row2");
    await wait(60);
    expect(grid.query.search).toBe("row2");
});

test("an explicit search call wins over pending typing, even for the same value", async () => {
    const grid = await makeGrid({ searchable: true, searchDelay: 20 });
    input(grid.searchInput, "row2");
    // The query still has no search: the API value equals it, and the pending
    // debounce must not commit the stale text afterwards.
    await grid.setSearch("");
    expect(grid.searchInput.value).toBe("");
    await wait(60);
    expect(grid.query.search).toBe("");
});

test("setQuery with an unchanged search replaces pending typing", async () => {
    const grid = await makeGrid({ searchable: true, searchDelay: 20 });
    input(grid.searchInput, "row2");
    // Same intent, expressed through the common mutation path.
    await grid.setQuery({ search: "" });
    expect(grid.searchInput.value).toBe("");
    await wait(60);
    expect(grid.query.search).toBe("");
});

test("resetQuery drops pending search typing", async () => {
    const grid = await makeGrid({ searchable: true, searchDelay: 20 });
    input(grid.searchInput, "row2");
    await grid.resetQuery();
    expect(grid.searchInput.value).toBe("");
    await wait(60);
    expect(grid.query.search).toBe("");
});

test("restoreQuery projects the restored search without emitting or loading", async () => {
    const grid = await makeGrid({ searchable: true });
    let changes = 0;
    grid.addEventListener("querychange", () => changes++);
    grid.restoreQuery({ ...grid.query, search: "row1" });
    expect(grid.searchInput.value).toBe("row1");
    expect(changes).toBe(0);
});
