import { expect, test } from "bun:test";
import {
    filterControlCanRepresent,
    filterControlText,
    filterDisplayText,
    formatDateFilterQuery,
    formatTextFilterQuery,
    parseDateFilterQuery,
    parseTextFilterQuery,
} from "../src/filter-query.js";

const labels = { booleanTrue: "Yes", booleanFalse: "No", filterEmpty: "empty", filterNotEmpty: "not empty" };
const options = [
    { value: "active", text: "Active" },
    { value: "blocked", text: "Blocked" },
];
/** @param {Partial<Parameters<typeof filterDisplayText>[1]>} [context] */
const context = (context = {}) => ({ type: "text", percent: false, options: [], labels, ...context });

test("a control shows the filter in the filter row syntax", () => {
    expect(filterControlText("text", false, { operator: "contains", value: "Ad" })).toBe("Ad");
    expect(filterControlText("number", false, { operator: "gte", value: 10 })).toBe(">=10");
    // Percents are stored as fractions and shown on their visible scale.
    expect(filterControlText("number", true, { operator: "lt", value: 0.25 })).toBe("<25");
    expect(filterControlText("select", true, { operator: "eq", value: 0.5 })).toBe("50");
    expect(filterControlText("select", false, { operator: "eq", value: "active" })).toBe("active");
});

test("a chip shows option labels, never raw values", () => {
    expect(filterDisplayText({ operator: "eq", value: "active" }, context({ type: "select", options }))).toBe("Active");
    expect(
        filterDisplayText(
            { operator: "in", value: ["active", "blocked", "gone"] },
            context({ type: "select", options }),
        ),
    ).toBe("Active, Blocked, gone");
    expect(filterDisplayText({ operator: "eq", value: true }, context({ type: "boolean" }))).toBe("Yes");
    expect(filterDisplayText({ operator: "eq", value: "false" }, context({ type: "boolean" }))).toBe("No");
});

test("a chip keeps a non-default operator explicit instead of presenting it as equality", () => {
    expect(filterDisplayText({ operator: "neq", value: "active" }, context({ type: "select", options }))).toBe(
        "!=Active",
    );
    expect(filterDisplayText({ operator: "gt", value: true }, context({ type: "boolean" }))).toBe(">Yes");
    expect(filterDisplayText({ operator: "contains", value: "act" }, context({ type: "select", options }))).toBe(
        "contains act",
    );
});

test("a grid-owned control only represents the filter states it can emit", () => {
    expect(filterControlCanRepresent("text", false, { operator: "contains", value: "Ad" })).toBe(true);
    expect(filterControlCanRepresent("text", false, { operator: "empty" })).toBe(false);
    expect(filterControlCanRepresent("text", false, { operator: "in", value: ["a"] })).toBe(false);
    expect(filterControlCanRepresent("select", false, { operator: "eq", value: "active" }, options)).toBe(true);
    expect(filterControlCanRepresent("select", false, { operator: "eq", value: "missing" }, options)).toBe(false);
    expect(filterControlCanRepresent("select", false, { operator: "neq", value: "active" }, options)).toBe(false);
    expect(filterControlCanRepresent("boolean", false, { operator: "eq", value: true })).toBe(true);
    expect(filterControlCanRepresent("boolean", false, { operator: "eq", value: "yes" })).toBe(false);
    expect(filterControlCanRepresent("multi", false, { operator: "in", value: ["active"] }, options)).toBe(true);
    expect(filterControlCanRepresent("multi", false, { operator: "in", value: ["active", "missing"] }, options)).toBe(
        false,
    );
    expect(filterControlCanRepresent("multi", false, { operator: "eq", value: "active" }, options)).toBe(false);
    expect(filterControlCanRepresent("date", false, { operator: "contains", value: "-08-" })).toBe(false);
    expect(filterControlCanRepresent("date", false, { operator: "between", value: ["2024-01-01", "2024-12-31"] })).toBe(
        true,
    );
    expect(filterControlCanRepresent("date", false, { operator: "between", value: ["2024-01-02", "2024-12-30"] })).toBe(
        false,
    );
});

test("a chip shows ranges and emptiness, and the row syntax for the other types", () => {
    expect(filterDisplayText({ operator: "between", value: [1, 5] }, context({ type: "number" }))).toBe("1–5");
    expect(filterDisplayText({ operator: "empty", value: null }, context())).toBe("empty");
    expect(filterDisplayText({ operator: "notEmpty", value: null }, context())).toBe("not empty");
    expect(filterDisplayText({ operator: "gte", value: 0.1 }, context({ type: "number", percent: true }))).toBe(">=10");
    // A percent range shows both ends on the visible scale, like a scalar.
    expect(
        filterDisplayText({ operator: "between", value: [0.1, 0.5] }, context({ type: "number", percent: true })),
    ).toBe("10–50");
    // Binary rounding never reaches the chip: 0.29 * 100 is 28.999999999999996.
    expect(
        filterDisplayText({ operator: "between", value: [0.29, 0.575] }, context({ type: "number", percent: true })),
    ).toBe("29–57.5");
    expect(filterControlText("number", true, { operator: "gt", value: 0.29 })).toBe(">29");
});

test("a date that does not exist stays a literal prefix, never a range", () => {
    const invalid = ["2026-00", "2026-13", "2026-01-00", "2026-02-29", "2026-04-31", "2026-13-01"];
    for (const text of [...invalid, "abc", "x2026", "2026x", "2026-1"]) {
        expect(parseDateFilterQuery(text)).toEqual({ operator: "startsWith", value: text });
        expect(parseDateFilterQuery(`>${text}`)).toEqual({ operator: "gt", value: text });
    }
    // An operator still being typed is not a comparison yet.
    expect(parseDateFilterQuery(">=")).toEqual({ operator: "startsWith", value: ">=" });
});

test("the first and last valid months and days are dates", () => {
    expect(parseDateFilterQuery("2026-01")).toEqual({ operator: "between", value: ["2026-01-01", "2026-01-31"] });
    expect(parseDateFilterQuery("2026-12")).toEqual({ operator: "between", value: ["2026-12-01", "2026-12-31"] });
    // Leap years move the end of February.
    expect(parseDateFilterQuery("2024-02")).toEqual({ operator: "between", value: ["2024-02-01", "2024-02-29"] });
    expect(parseDateFilterQuery("2026-02")).toEqual({ operator: "between", value: ["2026-02-01", "2026-02-28"] });
    for (const day of ["2026-01-01", "2026-12-31", "2024-02-29"]) {
        expect(parseDateFilterQuery(day)).toEqual({ operator: "eq", value: day });
    }
});

test("a date control shows the shortest query for a filter", () => {
    const show = (operator, value) => formatDateFilterQuery({ operator, value });
    expect(show("between", ["2026-01-01", "2026-12-31"])).toBe("2026");
    expect(show("between", ["2026-02-01", "2026-02-28"])).toBe("2026-02");
    expect(show("between", ["2026-02-03", "2026-02-03"])).toBe("2026-02-03");
    // No short form selects exactly these days.
    expect(show("between", ["2026-02-01", "2026-02-27"])).toBe("");
    expect(show("between", ["2026", "2026"])).toBe("");
    expect(show("gt", "2026-02-28")).toBe(">2026-02");
    expect(show("gte", "2026-02-01")).toBe(">=2026-02");
    expect(show("lt", "2026-02-02")).toBe("<2026-02-02");
    expect(show("lte", "soon")).toBe("<=soon");
    expect(show("eq", "2026-02-03")).toBe("2026-02-03");
    expect(show("eq", "2026-02")).toBe("=2026-02");
    expect(show("neq", "2026-02-03")).toBe("!=2026-02-03");
    expect(show("notStartsWith", "2026-02")).toBe("!=2026-02");
    expect(show("startsWith", "abc")).toBe("abc");
});

test("a control without a filter value is empty", () => {
    for (const format of [formatTextFilterQuery, formatDateFilterQuery]) {
        expect(format(undefined)).toBe("");
        expect(format({ operator: "eq" })).toBe("");
        expect(format({ operator: "eq", value: null })).toBe("");
    }
});

test("only the syntax characters of a literal value are escaped", () => {
    const text = (value) => formatTextFilterQuery({ operator: "contains", value });
    expect(text("=a")).toBe("\\=a");
    expect(text("a=b")).toBe("a=b");
    expect(text("50%")).toBe("50\\%");
    expect(text("5%0")).toBe("5%0");
    expect(text("a\\b")).toBe("a\\\\b");
    // A backslash with nothing to escape is a character like any other.
    expect(parseTextFilterQuery("a\\")).toEqual({ operator: "contains", value: "a\\" });
});

test("a grid-owned control represents every operator its syntax can write", () => {
    const text = ["eq", "neq", "contains", "notContains", "startsWith", "notStartsWith", "endsWith", "notEndsWith"];
    for (const operator of [...text, "lt", "lte", "gt", "gte"]) {
        expect(filterControlCanRepresent("text", false, { operator, value: "a" })).toBe(true);
        for (const value of [undefined, null, "", ["a"]]) {
            expect(filterControlCanRepresent("text", false, { operator, value })).toBe(false);
        }
    }
    for (const operator of ["eq", "neq", "startsWith", "notStartsWith", "lt", "lte", "gt", "gte"]) {
        expect(filterControlCanRepresent("date", false, { operator, value: "2026-02-03" })).toBe(true);
    }
    expect(filterControlCanRepresent("boolean", false, { operator: "neq", value: true })).toBe(false);
    expect(filterControlCanRepresent("boolean", false, { operator: "eq", value: false })).toBe(true);
    expect(filterControlCanRepresent("multi", false, { operator: "in", value: [] }, options)).toBe(false);
    expect(filterControlCanRepresent("multi", false, { operator: "eq", value: ["active"] }, options)).toBe(false);
});

test("a chip writes each comparison with its own sign", () => {
    for (const [operator, sign] of Object.entries({ neq: "!=", lt: "<", lte: "<=", gt: ">", gte: ">=" })) {
        expect(filterDisplayText({ operator, value: "active" }, context({ type: "select", options }))).toBe(
            `${sign}Active`,
        );
    }
});
