import { afterEach, expect, test } from "bun:test";
import DataGrid from "../data-grid.js";
import SaveState from "../src/plugins/save-state.js";
import { sameQuery } from "../src/query-state.js";

const gridId = "initial-result-test";
const INITIAL = { rows: [{ id: 1, name: "Initial" }], total: 30 };

/** Source recording every query it receives. */
function countingSource(name = "Fetched") {
    const source = {
        /** @type {any[]} */
        queries: [],
        /** @param {any} query */
        load(query) {
            source.queries.push(query);
            return Promise.resolve({ rows: [{ id: 2, name }], total: 30 });
        },
    };
    return source;
}

/** @param {DataGrid} grid */
async function mount(grid) {
    const connected = new Promise((resolve) => grid.addEventListener("connected", resolve, { once: true }));
    document.body.append(grid);
    await connected;
    return grid;
}

/** @param {DataGrid} grid */
async function unmount(grid) {
    const disconnected = new Promise((resolve) => grid.addEventListener("disconnected", resolve, { once: true }));
    grid.remove();
    await disconnected;
}

afterEach(() => {
    document.querySelector(`data-grid#${gridId}`)?.remove();
    sessionStorage.removeItem(`gridSaveState_${gridId}`);
    DataGrid.unregisterPlugins();
});

test("sameQuery ignores filter key order but not sort order", () => {
    const base = {
        page: 2,
        pageSize: 20,
        sort: [
            { field: "name", direction: /** @type {const} */ ("asc") },
            { field: "id", direction: /** @type {const} */ ("desc") },
        ],
        filters: { a: { operator: "eq", value: 1 }, b: { operator: "eq", value: 2 } },
    };
    const reordered = { ...base, filters: { b: base.filters.b, a: base.filters.a } };
    expect(sameQuery(base, reordered)).toBe(true);
    expect(sameQuery(base, { ...base, page: /** @type {any} */ ("2") })).toBe(true);
    expect(sameQuery(base, { ...base, sort: [...base.sort].reverse() })).toBe(false);
    expect(sameQuery(base, { ...base, search: "x" })).toBe(false);
});

test("an initial result matching the initial query renders without a load", async () => {
    const source = countingSource();
    const grid = await mount(
        new DataGrid({
            dataSource: source,
            columns: [{ field: "name" }],
            initialQuery: { page: 2, pageSize: 20 },
            initialResult: INITIAL,
        }),
    );
    expect(source.queries).toHaveLength(0);
    expect(grid.rows[0].name).toBe("Initial");
    expect(grid.query.page).toBe(2);
    grid.remove();
});

test("a query restored by SaveState discards a result rendered for another query", async () => {
    sessionStorage.setItem(`gridSaveState_${gridId}`, JSON.stringify({ query: { page: 1, search: "Ada" } }));
    DataGrid.registerPlugins({ SaveState });
    const source = countingSource();
    const grid = await mount(
        new DataGrid({
            id: gridId,
            saveState: true,
            dataSource: source,
            columns: [{ field: "name" }],
            initialResult: INITIAL,
        }),
    );
    expect(source.queries).toHaveLength(1);
    expect(source.queries[0].search).toBe("Ada");
    expect(grid.rows[0].name).toBe("Fetched");
});

test("a query restored by SaveState with reordered filters keeps the initial result", async () => {
    const filters = { a: { operator: "eq", value: "1" }, b: { operator: "eq", value: "2" } };
    sessionStorage.setItem(
        `gridSaveState_${gridId}`,
        JSON.stringify({ query: { filters: { b: filters.b, a: filters.a } } }),
    );
    DataGrid.registerPlugins({ SaveState });
    const source = countingSource();
    const grid = await mount(
        new DataGrid({
            id: gridId,
            saveState: true,
            dataSource: source,
            columns: [{ field: "name" }],
            initialQuery: { filters },
            initialResult: INITIAL,
        }),
    );
    expect(source.queries).toHaveLength(0);
    expect(grid.rows[0].name).toBe("Initial");
});

test("a reconnect reloads the live query and never replays the initial result", async () => {
    const source = countingSource();
    const grid = await mount(
        new DataGrid({ dataSource: source, columns: [{ field: "name" }], initialResult: INITIAL }),
    );
    await grid.setQuery({ page: 3 });
    expect(grid.rows[0].name).toBe("Fetched");

    await unmount(grid);
    await mount(grid);
    expect(grid.rows[0].name).toBe("Fetched");
    expect(grid.query.page).toBe(3);
    expect(source.queries.map((query) => query.page)).toEqual([3, 3]);
    grid.remove();
});

test("a reconnect keeps the live page over the page attribute", async () => {
    const source = countingSource();
    const grid = new DataGrid({ dataSource: source, columns: [{ field: "name" }] });
    grid.setAttribute("page", "2");
    await mount(grid);
    await grid.setQuery({ page: 3 });

    await unmount(grid);
    await mount(grid);
    expect(grid.query.page).toBe(3);
    expect(source.queries.map((query) => query.page)).toEqual([2, 3, 3]);
    grid.remove();
});

/**
 * Register a plugin whose first async connected() holds setup open before
 * init(); later connections pass through.
 * @returns {{ started: Promise<void>, release: () => void }}
 */
function slowSetup() {
    /** @type {() => void} */
    let release = () => {};
    /** @type {() => void} */
    let markStarted = () => {};
    const started = new Promise((resolve) => {
        markStarted = () => resolve(undefined);
    });
    DataGrid.registerPlugins({
        SlowSetup: class {
            connected() {
                if (this.held) {
                    return undefined;
                }
                this.held = true;
                markStarted();
                return new Promise((resolve) => {
                    release = () => resolve(undefined);
                });
            }
        },
    });
    return { started, release: () => release() };
}

test("an explicit refresh during setup discards the initial result", async () => {
    const setup = slowSetup();
    const source = countingSource();
    const grid = new DataGrid({ dataSource: source, columns: [{ field: "name" }], initialResult: INITIAL });
    const connected = new Promise((resolve) => grid.addEventListener("connected", resolve, { once: true }));
    document.body.append(grid);
    await setup.started;
    const refreshed = grid.refresh();
    setup.release();
    await refreshed;
    await connected;
    expect(source.queries).toHaveLength(2);
    expect(grid.rows[0].name).toBe("Fetched");
    grid.remove();
});

test("a src change during setup replaces the source and discards the initial result", async () => {
    const originalFetch = globalThis.fetch;
    /** @type {string[]} */
    const urls = [];
    globalThis.fetch = /** @type {any} */ (
        async (/** @type {string} */ url) => {
            urls.push(String(url));
            const name = String(url).includes("source-b") ? "B" : "A";
            return { ok: true, json: async () => ({ rows: [{ id: 2, name }], total: 1 }) };
        }
    );
    try {
        const setup = slowSetup();
        const grid = new DataGrid({ src: "/source-a", columns: [{ field: "name" }], initialResult: INITIAL });
        const connected = new Promise((resolve) => grid.addEventListener("connected", resolve, { once: true }));
        document.body.append(grid);
        await setup.started;
        grid.setAttribute("src", "/source-b");
        setup.release();
        await connected;
        expect(grid.rows[0].name).toBe("B");
        await grid.refresh();
        expect(grid.rows[0].name).toBe("B");
        expect(urls.some((url) => url.includes("source-a"))).toBe(false);
        grid.remove();
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test("a disconnect during setup publishes nothing and the next connect uses the initial result", async () => {
    const setup = slowSetup();
    const source = countingSource();
    const grid = new DataGrid({ dataSource: source, columns: [{ field: "name" }], initialResult: INITIAL });
    let commits = 0;
    grid.addEventListener("bodyRendered", () => commits++);
    document.body.append(grid);
    await setup.started;
    await unmount(grid);
    setup.release();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(grid.rows).toEqual([]);
    expect(commits).toBe(0);

    await mount(grid);
    expect(source.queries).toHaveLength(0);
    expect(grid.rows[0].name).toBe("Initial");
    grid.remove();
});

test("a pager attribute set after construction still refuses a later-page result", async () => {
    const source = countingSource();
    const grid = new DataGrid({
        dataSource: source,
        columns: [{ field: "name" }],
        initialQuery: { page: 2, pageSize: 20 },
        initialResult: INITIAL,
    });
    grid.setAttribute("pager", "more");
    await mount(grid);
    expect(grid.query.page).toBe(1);
    expect(source.queries.map((query) => query.page)).toEqual([1]);
    expect(grid.rows[0].name).toBe("Fetched");
    grid.remove();
});

test("a filter value JSON cannot compare discards the initial result instead of failing", async () => {
    const source = countingSource();
    const filters = { id: { operator: "eq", value: 1n } };
    expect(sameQuery({ filters }, { filters })).toBe(false);
    const grid = await mount(
        new DataGrid({
            dataSource: source,
            columns: [{ field: "name" }],
            initialQuery: { filters },
            initialResult: INITIAL,
        }),
    );
    expect(source.queries).toHaveLength(1);
    expect(grid.rows[0].name).toBe("Fetched");
    grid.remove();
});

test("pager more ignores an initial result declared for a later page", async () => {
    const source = countingSource();
    const grid = await mount(
        new DataGrid({
            pager: "more",
            dataSource: source,
            columns: [{ field: "name" }],
            initialQuery: { page: 2, pageSize: 20 },
            initialResult: INITIAL,
        }),
    );
    expect(source.queries).toHaveLength(1);
    expect(source.queries[0].page).toBe(1);
    expect(grid.rows[0].name).toBe("Fetched");
    grid.remove();
});

test("pager more loads chunk 2 after a first-chunk initial result", async () => {
    const source = countingSource();
    const grid = await mount(
        new DataGrid({
            pager: "more",
            dataSource: source,
            columns: [{ field: "name" }],
            initialQuery: { pageSize: 1 },
            initialResult: INITIAL,
        }),
    );
    expect(source.queries).toHaveLength(0);
    await grid.loadMore();
    expect(source.queries.map((query) => query.page)).toEqual([2]);
    expect(grid.rows.map((row) => row.name)).toEqual(["Initial", "Fetched"]);
    grid.remove();
});
