import { test } from "bun:test";
import * as fc from "fast-check";
import {
    filterControlCanRepresent,
    formatDateFilterQuery,
    formatTextFilterQuery,
    parseDateFilterQuery,
    parseTextFilterQuery,
} from "../src/filter-query.js";

// The control rereads the text it shows: a filter it claims to represent must
// survive format -> parse, or `filterData()` silently changes the query.

const TEXT_OPERATORS = [
    "eq",
    "neq",
    "contains",
    "notContains",
    "startsWith",
    "notStartsWith",
    "endsWith",
    "notEndsWith",
    "lt",
    "lte",
    "gt",
    "gte",
];
const DATE_OPERATORS = ["eq", "neq", "lt", "lte", "gt", "gte"];

// Mostly syntax characters: that is where the mini-language can go wrong.
const syntaxText = fc.string({
    unit: fc.constantFrom("a", "b", " ", "%", "!", "=", "<", ">", "\\"),
    minLength: 1,
    maxLength: 6,
});
const day = fc
    .date({ min: new Date("1000-01-01"), max: new Date("9999-12-31"), noInvalidDate: true })
    .map((date) => date.toISOString().slice(0, 10));

/**
 * @param {Object} filter
 * @param {String} mode
 * @param {(filter: Object) => String} format
 * @param {(text: String) => Object} parse
 */
function roundTrips(filter, mode, format, parse) {
    return !filterControlCanRepresent(mode, false, filter) || Bun.deepEquals(parse(format(filter)), filter);
}

test("a text filter shown by its control reads back unchanged", async () => {
    await fc.assert(
        fc.property(fc.constantFrom(...TEXT_OPERATORS), syntaxText, (operator, value) => {
            // Known limit of the syntax: `<` followed by `=a` is `<=a`. Typing
            // cannot produce that state, only a programmatic filter can.
            fc.pre(!((operator === "lt" || operator === "gt") && value.startsWith("=")));
            return roundTrips({ operator, value }, "text", formatTextFilterQuery, parseTextFilterQuery);
        }),
        { numRuns: 2000 },
    );
});

test("any typed text settles on one filter", async () => {
    await fc.assert(
        fc.property(syntaxText, (typed) =>
            roundTrips(parseTextFilterQuery(typed), "text", formatTextFilterQuery, parseTextFilterQuery),
        ),
        { numRuns: 2000 },
    );
});

test("a date filter shown by its control reads back unchanged", async () => {
    await fc.assert(
        fc.property(fc.constantFrom(...DATE_OPERATORS), day, (operator, value) =>
            roundTrips({ operator, value }, "date", formatDateFilterQuery, parseDateFilterQuery),
        ),
        { numRuns: 2000 },
    );
});

test("a date range shown by its control reads back unchanged", async () => {
    const pad = (value) => String(value).padStart(2, "0");
    const lastDay = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();
    // Random days almost never form a range the control can show: whole months
    // and years are the ones it compresses.
    const range = fc.oneof(
        fc.integer({ min: 1000, max: 9999 }).map((year) => [`${year}-01-01`, `${year}-12-31`]),
        fc
            .tuple(fc.integer({ min: 1000, max: 9999 }), fc.integer({ min: 1, max: 12 }))
            .map(([year, month]) => [`${year}-${pad(month)}-01`, `${year}-${pad(month)}-${pad(lastDay(year, month))}`]),
        // A single day reads back as `eq`, which selects the same rows.
        fc.tuple(day, day).filter(([start, end]) => start !== end),
    );
    await fc.assert(
        fc.property(range, (value) =>
            roundTrips({ operator: "between", value }, "date", formatDateFilterQuery, parseDateFilterQuery),
        ),
        { numRuns: 2000 },
    );
});
