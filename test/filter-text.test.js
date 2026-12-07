import { expect, test } from "bun:test";
import { filterControlCanRepresent, filterControlText, filterDisplayText } from "../src/filter-query.js";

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
