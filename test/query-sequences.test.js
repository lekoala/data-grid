import { expect, test } from "bun:test";
import * as fc from "fast-check";
import DataGrid from "../data-grid.js";

// Random query changes against a source that ignores the abort signal and
// answers, or fails, in any order, including during the initial load. On
// failure fast-check prints the shortest sequence and the seed to replay it.

const TOTAL = 50;
const LAST_PAGE = 5;

const step = fc.oneof(
    fc.record({ type: fc.constant("page"), page: fc.integer({ min: 1, max: LAST_PAGE + 2 }) }),
    fc.record({ type: fc.constant("search"), search: fc.constantFrom("a", "b", "") }),
    fc.record({ type: fc.constant("sort"), direction: fc.constantFrom("asc", "desc") }),
    fc.record({ type: fc.constant("refresh") }),
    fc.record({ type: fc.constant("resolve"), index: fc.nat(5) }),
    fc.record({ type: fc.constant("reject"), index: fc.nat(5) }),
);

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const identity = (query) => JSON.stringify([query.page, query.search, query.sort]);

async function until(condition) {
    for (let i = 0; i < 50 && !condition(); i++) {
        await tick();
    }
    expect(condition()).toBe(true);
}

test("the last query wins whatever order the responses arrive in", async () => {
    await fc.assert(
        fc.asyncProperty(
            fc.array(step, { maxLength: 10 }),
            fc.array(fc.nat(5), { maxLength: 10 }),
            async (steps, order) => {
                const pending = [];
                const expected = { page: 1, search: "", sort: [] };
                let latest = 0;
                const grid = new DataGrid({
                    columns: [{ field: "name" }],
                    dataSource: {
                        load: (query) =>
                            new Promise((resolve, reject) => {
                                const request = ++latest;
                                pending.push({
                                    resolve: () => {
                                        // Only the response to the latest request corrects a page past the
                                        // end. The model says so itself, it never asks the grid.
                                        if (request === latest) {
                                            expected.page = Math.min(expected.page, LAST_PAGE);
                                        }
                                        resolve({ rows: [{ name: identity(query) }], total: TOTAL });
                                    },
                                    reject: () => reject(new Error("Unavailable")),
                                });
                            }),
                    },
                });
                const settle = (index, outcome) => pending.splice(index % pending.length, 1)[0]?.[outcome]();
                document.body.append(grid);
                try {
                    await until(() => pending.length > 0);
                    for (const { type, ...args } of steps) {
                        if (type === "page") {
                            expected.page = args.page;
                            grid.setQuery({ page: args.page });
                        } else if (type === "search") {
                            Object.assign(expected, { page: 1, search: args.search });
                            grid.setQuery({ search: args.search });
                        } else if (type === "sort") {
                            const sort = [{ field: "name", direction: args.direction }];
                            Object.assign(expected, { page: 1, sort });
                            grid.setQuery({ sort });
                        } else if (type === "refresh") {
                            grid.refresh();
                        } else {
                            settle(args.index, type);
                        }
                        await tick();
                    }
                    for (let i = 0; pending.length > 0; i++) {
                        settle(order[i] ?? 0, "resolve");
                        await tick();
                    }
                    await until(() => grid.classList.contains("dg-initialized") && !grid.loading);

                    expect(grid.hasAttribute("data-loading")).toBe(false);
                    expect(identity(grid.query)).toBe(identity(expected));
                    if (!grid.error) {
                        expect(grid.rows).toEqual([{ name: identity(expected) }]);
                        expect(grid.querySelector("tbody td").textContent).toBe(identity(expected));
                        expect(grid.inputPage.value).toBe(String(expected.page));
                    }
                } finally {
                    grid.remove();
                }
            },
        ),
        {
            numRuns: 60,
            // Too rare to rely on chance: a page past the end whose own request
            // fails, once the total is known. Nothing may correct that page.
            examples: [
                [
                    [
                        { type: "resolve", index: 0 },
                        { type: "page", page: LAST_PAGE + 2 },
                        { type: "reject", index: 0 },
                    ],
                    [],
                ],
            ],
        },
    );
}, 30000);
