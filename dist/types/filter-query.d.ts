/** @typedef {import("./data-source.js").FilterOperator} FilterOperator */
/** @typedef {import("./data-source.js").FilterState} FilterState */
export type FilterOperator = import("./data-source.js").FilterOperator;
export type FilterState = import("./data-source.js").FilterState;
/**
 * Parse the minimal text-filter syntax into a canonical FilterState.
 * Incomplete operator-only inputs stay literal so typing `>` or `%` does not
 * silently clear the filter.
 * @param {string} value
 * @returns {FilterState}
 */
export declare function parseTextFilterQuery(value: string): FilterState;
/**
 * Parse a canonical date query into an explicit, server-friendly FilterState.
 * Bare year/month inputs become inclusive ranges; comparisons on partial dates
 * resolve to the matching lower/upper bound.
 * @param {string} value
 * @returns {FilterState}
 */
export declare function parseDateFilterQuery(value: string): FilterState;
/**
 * Format a text-compatible FilterState back into the minimal input syntax.
 * Operators without a text representation fall back to the raw value.
 * @param {FilterState|undefined} filter
 * @returns {string}
 */
export declare function formatTextFilterQuery(filter: FilterState | undefined): string;
/**
 * Format a canonical date FilterState back into a concise date query string.
 * @param {FilterState|undefined} filter
 * @returns {string}
 */
export declare function formatDateFilterQuery(filter: FilterState | undefined): string;
/**
 * The text a filter control shows for a query filter: the filter row syntax
 * (operators, partial dates), percents on their visible scale.
 * @param {String} mode The control's resolved filter mode
 * @param {Boolean} percent
 * @param {FilterState} filter
 * @returns {String}
 */
export declare function filterControlText(mode: string, percent: boolean, filter: FilterState): string;
/**
 * Whether the grid-owned control for a mode can faithfully show a canonical
 * filter. Custom renderers are the caller's contract, not part of this rule.
 * @param {String} mode The control's resolved filter mode
 * @param {Boolean} percent
 * @param {FilterState} filter
 * @param {Array<import("./data-source.js").FilterOption>} [options]
 * @returns {Boolean}
 */
export declare function filterControlCanRepresent(mode: string, percent: boolean, filter: FilterState, options?: Array<import("./data-source.js").FilterOption>): boolean;
/**
 * The readable value of a filter, as an active filter chip shows it: option
 * labels for selects and booleans, the filter row syntax for the others.
 * Non-default operators keep their compact prefix ("!=Active"), so a `neq`
 * is never presented as an `eq`.
 * @param {FilterState} filter
 * @param {Object} context
 * @param {String} context.type The column's filter type
 * @param {Boolean} context.percent
 * @param {Array<import("./data-source.js").FilterOption>} context.options Select options
 * @param {{ booleanTrue: String, booleanFalse: String, filterEmpty: String, filterNotEmpty: String }} context.labels
 * @returns {String}
 */
export declare function filterDisplayText(filter: FilterState, { type, percent, options, labels }: {
    type: string;
    percent: boolean;
    options: Array<import("./data-source.js").FilterOption>;
    labels: {
        booleanTrue: string;
        booleanFalse: string;
        filterEmpty: string;
        filterNotEmpty: string;
    };
}): string;
//# sourceMappingURL=filter-query.d.ts.map