import { afterEach, expect, spyOn, test } from "bun:test";
import DataGrid from "../data-grid.js";
import SaveState from "../src/plugins/save-state.js";
import { readStateBlock } from "../src/state-block.js";

const gridId = "state-block-test";

const TABLE = `
<table>
    <caption>Customers</caption>
    <thead><tr><th data-field="id">ID</th><th data-field="name" data-sort="desc">Name</th></tr></thead>
    <tbody><tr><td>21</td><td>Acme Studio</td></tr></tbody>
</table>`;

const QUERY = { page: 2, pageSize: 20, search: "", sort: [{ field: "name", direction: "asc" }], filters: {} };
const RESULT = { rows: [{ id: 21, name: "Acme Studio" }], total: 21 };

/** Source recording every query it receives. */
function countingSource() {
    const source = {
        /** @type {any[]} */
        queries: [],
        /** @param {any} query */
        load(query) {
            source.queries.push(query);
            return Promise.resolve({ rows: [{ id: 99, name: "Fetched" }], total: 99 });
        },
    };
    return source;
}

/**
 * @param {any} state Serialized as the block content unless already a string
 * @returns {String}
 */
function block(state) {
    const json = typeof state === "string" ? state : JSON.stringify(state);
    return `<script type="application/json" data-state>${json}</script>`;
}

/**
 * Connect a grid built from markup, like a server-rendered page.
 * @param {String} markup
 * @param {Record<string, any>} [options]
 * @param {Record<string, string>} [attributes]
 */
async function mount(markup, options = {}, attributes = {}) {
    const source = countingSource();
    const grid = new DataGrid({ id: gridId, dataSource: source, ...options });
    for (const [name, value] of Object.entries(attributes)) {
        grid.setAttribute(name, value);
    }
    grid.innerHTML = markup;
    const connected = new Promise((resolve) => grid.addEventListener("connected", resolve, { once: true }));
    document.body.append(grid);
    await connected;
    return { grid, source };
}

/** Silence and record console warnings for one test. */
function captureWarnings() {
    /** @type {string[]} */
    const messages = [];
    const spy = spyOn(console, "warn").mockImplementation((...args) => {
        messages.push(args.join(" "));
    });
    return { messages, restore: () => spy.mockRestore() };
}

afterEach(() => {
    document.querySelector(`data-grid#${gridId}`)?.remove();
    sessionStorage.removeItem(`gridSaveState_${gridId}`);
    DataGrid.unregisterPlugins();
});

test("a valid block renders its page without a load and becomes the reset query", async () => {
    const { grid, source } = await mount(block({ initialQuery: QUERY, initialResult: RESULT }) + TABLE);
    expect(source.queries).toHaveLength(0);
    expect(grid.rows).toEqual(RESULT.rows);
    expect(grid.total).toBe(21);
    expect(grid.query).toEqual(QUERY);
    expect(grid.querySelector("tbody tr.dg-data-row")?.textContent).toContain("Acme Studio");

    await grid.setQuery({ search: "x" });
    await grid.resetQuery();
    expect(source.queries.map((query) => query.page)).toEqual([1, 2]);
    expect(source.queries[1].sort).toEqual(QUERY.sort);
});

test("the block query wins over the declarative sort and page attributes", async () => {
    const { grid, source } = await mount(
        block({ initialQuery: QUERY, initialResult: RESULT }) + TABLE,
        {},
        { page: "5", "page-size": "50" },
    );
    expect(source.queries).toHaveLength(0);
    expect(grid.query.page).toBe(2);
    expect(grid.query.pageSize).toBe(20);
    expect(grid.query.sort).toEqual(QUERY.sort);
});

test("a result without a query describes the declarative query", async () => {
    const { grid, source } = await mount(block({ initialResult: RESULT }) + TABLE, {}, { page: "2" });
    expect(source.queries).toHaveLength(0);
    expect(grid.query.page).toBe(2);
    expect(grid.query.sort).toEqual([{ field: "name", direction: "desc" }]);
    expect(grid.rows).toEqual(RESULT.rows);
});

test("a query without a result loads that query", async () => {
    const { grid, source } = await mount(block({ initialQuery: QUERY }) + TABLE);
    expect(source.queries).toHaveLength(1);
    expect(source.queries[0]).toEqual(QUERY);
    expect(grid.rows[0].name).toBe("Fetched");
});

test("an empty result is a valid page", async () => {
    const { grid, source } = await mount(block({ initialQuery: QUERY, initialResult: { rows: [], total: 0 } }) + TABLE);
    expect(source.queries).toHaveLength(0);
    expect(grid.rows).toEqual([]);
    expect(grid.total).toBe(0);
});

test("result metadata goes through the usual result path", async () => {
    const result = { ...RESULT, total: "21", meta: { unfilteredTotal: 998 } };
    const { grid } = await mount(block({ initialQuery: QUERY, initialResult: result }) + TABLE);
    expect(grid.total).toBe(21);
    expect(grid.meta.unfilteredTotal).toBe(998);
});

test("the block can carry the first page without server-rendered rows", async () => {
    const head = '<table><thead><tr><th data-field="id">ID</th><th data-field="name">Name</th></tr></thead></table>';
    const { grid, source } = await mount(block({ initialQuery: QUERY, initialResult: RESULT }) + head);
    expect(source.queries).toHaveLength(0);
    expect(grid.querySelector("tbody tr.dg-data-row")?.textContent).toContain("Acme Studio");
});

test("an escaped closing script tag stays JSON text", async () => {
    const json = JSON.stringify({
        initialQuery: { ...QUERY, search: "</script>" },
        initialResult: { rows: [{ id: 1, name: "</script><b>x</b>" }], total: 21 },
    }).replace(/</g, "\\u003c");
    const { grid, source } = await mount(block(json) + TABLE);
    expect(source.queries).toHaveLength(0);
    expect(grid.query.search).toBe("</script>");
    expect(grid.rows[0].name).toBe("</script><b>x</b>");
    expect(grid.querySelector("tbody b")).toBeNull();
});

test.each([
    ["invalid JSON", block("{ nope")],
    ["a non-object", block([1, 2])],
    ["duplicated blocks", block({ initialResult: RESULT }) + block({ initialResult: RESULT })],
    ["a malformed query", block({ initialQuery: { page: 0 }, initialResult: RESULT })],
    ["filters encoded as an array", block({ initialQuery: { ...QUERY, filters: [] }, initialResult: RESULT })],
    [
        "a scalar filter shorthand",
        block({ initialQuery: { ...QUERY, filters: { name: "Acme" } }, initialResult: RESULT }),
    ],
])("%s falls back to the ordinary load with a warning", async (_label, markup) => {
    const warnings = captureWarnings();
    try {
        const { grid, source } = await mount(markup + TABLE);
        expect(source.queries).toHaveLength(1);
        expect(grid.rows[0].name).toBe("Fetched");
        expect(warnings.messages.some((message) => message.includes("data-state"))).toBe(true);
    } finally {
        warnings.restore();
    }
});

test("a block nested deeper than a direct child is ignored", async () => {
    const { source } = await mount(`<div>${block({ initialResult: RESULT })}</div>${TABLE}`);
    expect(source.queries).toHaveLength(1);
});

test("a malformed result keeps the valid query and loads it", async () => {
    const warnings = captureWarnings();
    try {
        const { source } = await mount(block({ initialQuery: QUERY, initialResult: { total: 1 } }) + TABLE);
        expect(source.queries).toEqual([QUERY]);
        expect(warnings.messages.join(" ")).toContain("initialResult is malformed");
    } finally {
        warnings.restore();
    }
});

test("diagnostics never echo the payload", async () => {
    const warnings = captureWarnings();
    try {
        await mount(block('{"initialResult": {"rows": ["secret-value"]}}') + TABLE);
        expect(warnings.messages.length).toBeGreaterThan(0);
        expect(warnings.messages.join(" ")).not.toContain("secret-value");
    } finally {
        warnings.restore();
    }
});

test("JavaScript initial state wins and the whole block is ignored", async () => {
    const warnings = captureWarnings();
    try {
        const { grid, source } = await mount(block({ initialQuery: QUERY, initialResult: RESULT }) + TABLE, {
            initialResult: { rows: [{ id: 7, name: "From JS" }], total: 1 },
        });
        expect(source.queries).toHaveLength(0);
        expect(grid.rows[0].name).toBe("From JS");
        expect(grid.query.page).toBe(1);
        expect(warnings.messages.join(" ")).toContain("data-state ignored");
    } finally {
        warnings.restore();
    }
});

test("a query restored by SaveState loads instead of showing the server page", async () => {
    sessionStorage.setItem(`gridSaveState_${gridId}`, JSON.stringify({ query: { ...QUERY, search: "Ada" } }));
    DataGrid.registerPlugins({ SaveState });
    const { grid, source } = await mount(block({ initialQuery: QUERY, initialResult: RESULT }) + TABLE, {
        saveState: true,
    });
    expect(source.queries).toHaveLength(1);
    expect(source.queries[0].search).toBe("Ada");
    expect(grid.rows[0].name).toBe("Fetched");
});

test("lazy grids show a valid block at once and defer an unusable one", async () => {
    const valid = await mount(block({ initialQuery: QUERY, initialResult: RESULT }) + TABLE, { loading: "lazy" });
    expect(valid.source.queries).toHaveLength(0);
    expect(valid.grid.rows).toEqual(RESULT.rows);
    valid.grid.remove();

    const warnings = captureWarnings();
    try {
        const deferred = await mount(block("{ nope") + TABLE, { loading: "lazy" });
        expect(deferred.source.queries).toHaveLength(0);
        await deferred.grid.load();
        expect(deferred.source.queries).toHaveLength(1);
    } finally {
        warnings.restore();
    }
});

test("pager more refuses a block declared for a later page", async () => {
    const { grid, source } = await mount(block({ initialQuery: QUERY, initialResult: RESULT }) + TABLE, {
        pager: "more",
    });
    expect(source.queries.map((query) => query.page)).toEqual([1]);
    expect(grid.rows[0].name).toBe("Fetched");
});

test("a reconnect neither rereads the block nor replays its rows", async () => {
    const { grid, source } = await mount(block({ initialQuery: QUERY, initialResult: RESULT }) + TABLE);
    await grid.setQuery({ page: 3 });

    const disconnected = new Promise((resolve) => grid.addEventListener("disconnected", resolve, { once: true }));
    grid.remove();
    await disconnected;
    const connected = new Promise((resolve) => grid.addEventListener("connected", resolve, { once: true }));
    document.body.append(grid);
    await connected;

    expect(grid.query.page).toBe(3);
    expect(grid.rows[0].name).toBe("Fetched");
    expect(source.queries.map((query) => query.page)).toEqual([3, 3]);
});

test("readStateBlock returns null without a block", () => {
    expect(readStateBlock(document.createElement("div"))).toBeNull();
});
